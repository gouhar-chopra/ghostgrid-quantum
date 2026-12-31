import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ensureDefaultSettings,
  ensureUserProfile,
  logoutUser,
  updateUserDisplayName,
} from '@/src/services/auth/authService';
import { auth } from '@/src/services/firebase/config';
import type { UserProfile } from '@/src/types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  refreshDisplayName: (displayName: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const synced = await ensureUserProfile(nextUser);
          setProfile(synced);
          await ensureDefaultSettings(nextUser.uid);
        } catch (err) {
          console.error('Failed to sync user profile:', err);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshDisplayName = async (displayName: string) => {
    if (!user) return;
    await updateUserDisplayName(user.uid, displayName);
    setProfile((prev) => (prev ? { ...prev, displayName } : prev));
  };

  const logout = async () => {
    await logoutUser();
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, authReady, refreshDisplayName, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
