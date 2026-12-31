import { useState, type FormEvent } from 'react';
import { ExternalLink, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { APP_NAME, APP_SUBTITLE, APP_TAGLINE, SIMULATED_BANNER_TEXT } from '@/src/constants';
import { BrandMark } from '@/src/components/common/BrandMark';
import { FIREBASE_PROJECT_ID } from '@/src/services/firebase/config';
import {
  isProviderDisabledError,
  isValidEmailAddress,
  mapAuthErrorMessage,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '@/src/services/auth/authService';

interface LoginPageProps {
  onGoRegister: () => void;
}

export function LoginPage({ onGoRegister }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [emailAuthDisabled, setEmailAuthDisabled] = useState(false);

  const authProvidersUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setInfo('');
    setEmailAuthDisabled(false);
    if (!email.trim() || !password) {
      setError('Enter both email address and password.');
      return;
    }
    if (!isValidEmailAddress(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(email, password);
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
    setInfo('');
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

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Enter your account email to receive a password reset link.');
      return;
    }
    if (!isValidEmailAddress(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setInfo('If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F16] text-[#E7EDF5] flex flex-col lg:flex-row">
      {/* Left Enterprise Identity Column */}
      <div className="hidden lg:flex lg:w-[48%] bg-[#101722] border-r border-[#263345] p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <BrandMark size={32} />
          <div>
            <p className="font-semibold text-base tracking-tight text-[#E7EDF5]">{APP_NAME}</p>
            <p className="text-xs text-[#8996A8]">{APP_SUBTITLE}</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight text-[#E7EDF5] leading-tight">
            {APP_TAGLINE}
          </h1>
          <p className="text-sm text-[#8996A8] leading-relaxed">
            An interactive cybersecurity deception workspace demonstrating how suspicious signals are detected, diverted into an isolated decoy room, recorded in real time, and analyzed with structured intelligence reports.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#263345]">
            {[
              { step: '01. Detect', desc: 'Deterministic rule evaluation on simulated telemetry.' },
              { step: '02. Divert', desc: 'Containment inside an isolated virtual decoy node.' },
              { step: '03. Observe', desc: 'Real-time event logging synced to Cloud Firestore.' },
              { step: '04. Analyze', desc: 'Structured defensive reports via backend analysis.' },
            ].map((item) => (
              <div key={item.step} className="space-y-1">
                <p className="text-xs font-semibold text-[#20C997]">{item.step}</p>
                <p className="text-xs text-[#8996A8] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-[#657386]">
          <ShieldCheck className="w-4 h-4 text-[#20C997]" />
          <span>{SIMULATED_BANNER_TEXT}</span>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3 mb-2">
            <BrandMark size={28} />
            <div>
              <p className="font-semibold text-base text-[#E7EDF5]">{APP_NAME}</p>
              <p className="text-xs text-[#8996A8]">{APP_SUBTITLE}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold text-[#E7EDF5]">
              {mode === 'login' ? 'Sign in to console' : 'Reset password'}
            </h2>
            <p className="text-sm text-[#8996A8]">
              {mode === 'login'
                ? 'Access your isolated deception sessions and threat logs.'
                : 'Enter your registered email address to receive reset instructions.'}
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
            {info && (
              <div
                role="status"
                className="px-3.5 py-2.5 text-xs text-[#20C997] bg-[#20C997]/10 border border-[#20C997]/30 rounded-md leading-relaxed"
              >
                {info}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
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
                  Sign in with Google
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#263345]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-2 bg-[#151E2B] text-[#657386]">or sign in with email</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="block text-xs font-medium text-[#8996A8]">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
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
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-password" className="block text-xs font-medium text-[#8996A8]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError('');
                        setInfo('');
                        setEmailAuthDisabled(false);
                      }}
                      className="text-xs text-[#3B82F6] hover:text-[#60a5fa] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#657386] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] disabled:opacity-50 text-[#E7EDF5] rounded-md transition-colors cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign in with Email'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reset-email" className="block text-xs font-medium text-[#8996A8]">
                    Email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="analyst@organization.com"
                    className="w-full px-3 py-2.5 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] placeholder:text-[#657386] focus:outline-none focus:border-[#20C997]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md transition-colors cursor-pointer"
                >
                  {loading ? 'Sending...' : 'Send reset link'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setInfo('');
                  }}
                  className="w-full py-2 text-xs text-[#8996A8] hover:text-[#E7EDF5] cursor-pointer"
                >
                  Back to sign in
                </button>
              </form>
            )}
          </div>

          <p className="text-center text-sm text-[#8996A8]">
            New to GHOSTGRID?{' '}
            <button
              type="button"
              onClick={onGoRegister}
              className="text-[#20C997] hover:text-[#35dfb0] font-medium cursor-pointer"
            >
              Create an account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
