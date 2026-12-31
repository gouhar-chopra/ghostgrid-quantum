import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { FIELD_LIMITS } from '@/src/constants';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '@/src/services/firebase/config';
import type { SimulationSettings, UserProfile } from '@/src/types';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isProviderDisabledError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  return code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation';
}

export function mapAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact an administrator.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in request interrupted this pop-up. Please try again.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by the browser. Allow pop-ups for this site and retry.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication > Sign-in method > Email/Password, or use Google Sign-in.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few moments before retrying.';
    case 'auth/network-request-failed':
      return 'Network error communicating with authentication servers.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

const inFlightProfiles = new Map<string, Promise<UserProfile>>();
const inFlightSettings = new Map<string, Promise<SimulationSettings>>();
const pendingRegistrationNames = new Map<string, string>();

export async function ensureUserProfile(user: User, preferredName?: string): Promise<UserProfile> {
  const resolvedPreferred = preferredName || pendingRegistrationNames.get(user.uid);
  const existingPromise = inFlightProfiles.get(user.uid);
  if (existingPromise) {
    const first = await existingPromise;
    if (resolvedPreferred && first.displayName !== clampString(resolvedPreferred, FIELD_LIMITS.displayNameMax)) {
      const cleanName = clampString(resolvedPreferred, FIELD_LIMITS.displayNameMax);
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: cleanName,
        lastLoginAt: serverTimestamp(),
      });
      return { ...first, displayName: cleanName, lastLoginAt: new Date() };
    }
    return first;
  }

  const run = async (): Promise<UserProfile> => {
    const path = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const displayName = clampString(
      resolvedPreferred || user.displayName || user.email?.split('@')[0] || 'Security Analyst',
      FIELD_LIMITS.displayNameMax,
    );
    const email = clampString(user.email || 'unknown@example.com', FIELD_LIMITS.emailMax);
    const photoURL = clampString(user.photoURL || '', FIELD_LIMITS.photoUrlMax);

    let opType: OperationType = OperationType.GET;
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        opType = OperationType.CREATE;
        const payload = {
          uid: user.uid,
          displayName,
          email,
          photoURL,
          role: 'analyst' as const,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(userRef, payload);
        return {
          ...payload,
          createdAt: new Date(),
          lastLoginAt: new Date(),
        };
      }

      opType = OperationType.UPDATE;
      const existing = snap.data() as UserProfile;
      const nextDisplayName = clampString(
        resolvedPreferred || existing.displayName || displayName,
        FIELD_LIMITS.displayNameMax,
      );
      const nextPhotoURL = photoURL || existing.photoURL || '';
      await updateDoc(userRef, {
        displayName: nextDisplayName,
        photoURL: nextPhotoURL,
        lastLoginAt: serverTimestamp(),
      });
      return {
        ...existing,
        displayName: nextDisplayName,
        photoURL: nextPhotoURL,
        lastLoginAt: new Date(),
      };
    } catch (error) {
      // If a concurrent create won the race, retry once as an update
      if (opType === OperationType.CREATE) {
        try {
          const retrySnap = await getDoc(userRef);
          if (retrySnap.exists()) {
            const existing = retrySnap.data() as UserProfile;
            await updateDoc(userRef, {
              lastLoginAt: serverTimestamp(),
            });
            return { ...existing, lastLoginAt: new Date() };
          }
        } catch {
          // Fall through to structured error handler below
        }
      }
      handleFirestoreError(error, opType, path);
    }
  };

  const promise = run().finally(() => {
    inFlightProfiles.delete(user.uid);
  });
  inFlightProfiles.set(user.uid, promise);
  return promise;
}

export async function ensureDefaultSettings(uid: string): Promise<SimulationSettings> {
  const existingPromise = inFlightSettings.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = async (): Promise<SimulationSettings> => {
    const path = `simulationSettings/${uid}`;
    const ref = doc(db, 'simulationSettings', uid);
    let opType: OperationType = OperationType.GET;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return snap.data() as SimulationSettings;
      }
      opType = OperationType.CREATE;
      const defaults: Omit<SimulationSettings, 'updatedAt'> & {
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        ownerUid: uid,
        defaultSimulationMode: 'Interactive',
        autoAnalyzeHighRisk: false,
        recordVerboseCommands: true,
        notifyHighRisk: true,
        notifySessions: true,
        notifyReports: true,
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, defaults);
      return { ...defaults, updatedAt: new Date() };
    } catch (error) {
      handleFirestoreError(error, opType, path);
    }
  };

  const promise = run().finally(() => {
    inFlightSettings.delete(uid);
  });
  inFlightSettings.set(uid, promise);
  return promise;
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string,
): Promise<UserProfile> {
  const cleanName = clampString(fullName, FIELD_LIMITS.displayNameMax);
  const cleanEmail = email.trim();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  pendingRegistrationNames.set(cred.user.uid, cleanName);
  try {
    await updateProfile(cred.user, { displayName: cleanName });
    const profile = await ensureUserProfile(cred.user, cleanName);
    await ensureDefaultSettings(cred.user.uid);
    return profile;
  } finally {
    pendingRegistrationNames.delete(cred.user.uid);
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<void> {
  const cleanName = clampString(displayName, FIELD_LIMITS.displayNameMax);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const user = auth.currentUser;
  if (!user || user.uid !== uid) {
    throw new Error('Not authorized to modify this profile.');
  }
  await updateProfile(user, { displayName: cleanName });
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      lastLoginAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}
