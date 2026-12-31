import { useState, type FormEvent } from 'react';
import { ExternalLink, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { APP_NAME, APP_SUBTITLE } from '@/src/constants';
import { BrandMark } from '@/src/components/common/BrandMark';
import { FIREBASE_PROJECT_ID } from '@/src/services/firebase/config';
import {
  isProviderDisabledError,
  isValidEmailAddress,
  mapAuthErrorMessage,
  registerWithEmail,
  signInWithGoogle,
} from '@/src/services/auth/authService';

interface RegisterPageProps {
  onGoLogin: () => void;
}

export function RegisterPage({ onGoLogin }: RegisterPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailAuthDisabled, setEmailAuthDisabled] = useState(false);

  const authProvidersUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setEmailAuthDisabled(false);
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmailAddress(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await registerWithEmail(fullName, email, password);
    } catch (err) {
      setEmailAuthDisabled(isProviderDisabledError(err));
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (loading) return;
    setError('');
    setEmailAuthDisabled(false);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F16] text-[#E7EDF5] flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <BrandMark size={30} />
          <div>
            <p className="font-semibold text-base text-[#E7EDF5]">{APP_NAME}</p>
            <p className="text-xs text-[#8996A8]">{APP_SUBTITLE}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold text-[#E7EDF5]">Create analyst account</h1>
          <p className="text-sm text-[#8996A8]">
            Set up your private workspace for simulated decoy monitoring.
          </p>
        </div>

        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-3 text-xs text-[#EF6464] bg-[#EF6464]/10 border border-[#EF6464]/30 rounded-md leading-relaxed space-y-2.5"
            >
              <p>{error}</p>
              {emailAuthDisabled && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogle}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#20C997] hover:bg-[#1bb587] text-[#0B0F16] rounded transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Use Google Sign-in
                  </button>
                  <a
                    href={authProvidersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] text-[#E7EDF5] rounded transition-colors"
                  >
                    Enable in Firebase Console
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full py-2.5 px-4 text-sm font-semibold bg-[#20C997] hover:bg-[#1bb587] text-[#0B0F16] rounded-md transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.85-.07-1.68-.22-2.48H12v4.69h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.83Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.18 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#263345]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-2 bg-[#151E2B] text-[#657386]">or create with email</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="block text-xs font-medium text-[#8996A8]">
                Full name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#8996A8]">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="analyst@organization.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-password" className="block text-xs font-medium text-[#8996A8]">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#657386] hover:text-[#E7EDF5] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-[#8996A8]">
                Confirm password
              </label>
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full px-3 py-2.5 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] disabled:opacity-50 text-[#E7EDF5] rounded-md transition-colors cursor-pointer"
            >
              {loading ? 'Creating account...' : 'Create account with Email'}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-[#8996A8]">
          Already registered?{' '}
          <button
            type="button"
            onClick={onGoLogin}
            className="text-[#20C997] hover:text-[#35dfb0] font-medium cursor-pointer"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
