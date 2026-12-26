import React, { useState } from 'react';
import { ArrowRight, KeyRound, Mail, ShieldCheck, UserPlus, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractFriendlyError } from '../../services/firebase';
import { DEPARTMENTS, GENERATED_IMAGES, validateEmail } from '../../utils/helpers';
import { btnPrimaryCls, inputCls, InputField, ResilientImage } from '../../components/ui';

type AuthMode = 'login' | 'register' | 'reset';

export default function AuthPage() {
  const { loginWithGoogle, loginWithEmail, registerStudentEmail, resetPassword, loadingAuth } = useAuth();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleGoogle = async () => {
    setError('');
    try {
      await loginWithGoogle();
      pushToast('Signed in successfully', 'success', 'Redirecting to your workspace.');
    } catch (err) {
      setError(extractFriendlyError(err, 'Google sign-in failed.'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSent(false);

    if (!validateEmail(email)) {
      setError('Enter a valid university email address.');
      return;
    }

    try {
      if (mode === 'reset') {
        await resetPassword(email);
        setResetSent(true);
        pushToast('Reset link sent', 'success', 'Check your inbox for password reset instructions.');
        return;
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }

      if (mode === 'register') {
        if (name.trim().length < 2) {
          setError('Please enter your full name.');
          return;
        }
        await registerStudentEmail(name, email, password, department);
        pushToast(
          'Student account created',
          'success',
          'Verify your email via the link sent to unlock full access.'
        );
      } else {
        await loginWithEmail(email, password);
        pushToast('Welcome back', 'success');
      }
    } catch (err) {
      setError(extractFriendlyError(err));
    }
  };

  return (
    <div className="min-h-screen bg-[#0A101B] text-[#F4F7FB] flex flex-col lg:flex-row items-stretch">
      {/* Left Architectural Visual Panel */}
      <div className="relative lg:w-[54%] min-h-[280px] lg:min-h-screen overflow-hidden flex flex-col justify-between">
        <ResilientImage
          src={GENERATED_IMAGES.loginHero}
          alt="Modern university electronics and robotics laboratory"
          className="absolute inset-0 h-full w-full object-cover"
          fallbackTitle="LABTRACK Laboratory"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A101B] via-[#0A101B]/60 to-[#0A101B]/45" />

        <div className="relative z-10 p-8 sm:p-12">
          <div className="inline-flex items-center gap-3">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="28" height="28" rx="7" fill="#101827" stroke="#19D3C5" strokeWidth="1.75" />
              <circle cx="16" cy="16" r="7" stroke="#54E8F2" strokeWidth="1.5" strokeDasharray="3 3" />
              <circle cx="16" cy="16" r="2.75" fill="#19D3C5" />
            </svg>
            <span className="font-display text-xl font-bold tracking-tight text-[#F4F7FB]">
              LABTRACK
            </span>
          </div>
        </div>

        <div className="relative z-10 p-8 sm:p-12 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-[#54E8F2]">
            Precision · Intelligence · Control
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-5xl font-semibold leading-[1.08] tracking-tight text-[#F4F7FB] [text-wrap:balance]">
            Unified laboratory attendance and equipment control.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
            Software-only RFID badge simulation, role-governed check-outs, real-time stock
            conservation, and exportable compliance reports backed by Firebase.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-white/[0.14]">
            <div>
              <p className="font-display text-base font-semibold text-[#F4F7FB]">Simulated RFID</p>
              <p className="mt-1 text-xs text-[#94A3B8]">No physical reader hardware required</p>
            </div>
            <div>
              <p className="font-display text-base font-semibold text-[#F4F7FB]">Role Security</p>
              <p className="mt-1 text-xs text-[#94A3B8]">Admin, staff, and student rule isolation</p>
            </div>
            <div>
              <p className="font-display text-base font-semibold text-[#F4F7FB]">Atomic Stock</p>
              <p className="mt-1 text-xs text-[#94A3B8]">Conflict-free issues and returns</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:w-[46%] bg-[#101827] border-t lg:border-t-0 lg:border-l border-white/[0.07] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md animate-fade-in-up">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F4F7FB]">
              {mode === 'login' && 'Sign in to LABTRACK'}
              {mode === 'register' && 'Register Student Account'}
              {mode === 'reset' && 'Reset Password'}
            </h2>
            <p className="mt-1.5 text-sm text-[#8B9AAF]">
              {mode === 'login' && 'Access your assigned laboratory workspace.'}
              {mode === 'register' && 'New accounts receive student permissions until updated by an admin.'}
              {mode === 'reset' && 'We will send a secure password recovery link to your inbox.'}
            </p>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loadingAuth}
              className="w-full flex items-center justify-center gap-3 rounded-lg bg-[#172336] border border-white/[0.12] px-4 py-3 text-sm font-medium text-[#F4F7FB] hover:bg-[#1C2B40] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-[#64748B]">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span>or use email credentials</span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0A101B] border border-white/[0.07] mb-5">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setResetSent(false); }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF] hover:text-[#F4F7FB]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setResetSent(false); }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF] hover:text-[#F4F7FB]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => { setMode('reset'); setError(''); setResetSent(false); }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'reset' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF] hover:text-[#F4F7FB]'
              }`}
            >
              Forgot
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <InputField label="Full Name" required>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Jordan Rivera"
                    className={inputCls}
                    autoComplete="name"
                  />
                </InputField>
                <InputField label="Department" required>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className={inputCls}
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </InputField>
              </>
            )}

            <InputField label="Email Address" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@university.edu"
                  className={`${inputCls} pl-10`}
                  autoComplete="email"
                />
              </div>
            </InputField>

            {mode !== 'reset' && (
              <InputField label="Password" required>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={`${inputCls} pl-10`}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  />
                </div>
              </InputField>
            )}

            {error && (
              <div className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/25 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {resetSent && (
              <div className="rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/25 px-3.5 py-2.5 text-xs text-[#86EFAC]">
                Password reset email sent. Check your inbox and spam folder.
              </div>
            )}

            <button type="submit" disabled={loadingAuth} className={`${btnPrimaryCls} w-full py-3`}>
              {loadingAuth ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === 'register' ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              <span>
                {mode === 'login' && 'Sign In'}
                {mode === 'register' && 'Create Student Account'}
                {mode === 'reset' && 'Send Reset Link'}
              </span>
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2.5 text-xs text-[#8B9AAF]">
            <ShieldCheck className="h-4 w-4 text-[#19D3C5] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Role assignment is strictly admin-controlled in Firestore. Google Sign-In is
              enabled immediately; email/password requires enabling the provider in Firebase Console.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
