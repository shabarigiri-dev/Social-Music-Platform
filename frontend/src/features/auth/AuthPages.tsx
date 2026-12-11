import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Disc3,
  Headphones,
  KeyRound,
  Lock,
  MailCheck,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../core/api/client';
import { type AuthUser, useAuthStore } from '../../core/store/useAuthStore';
import { socketManager } from '../../core/realtime/socketClient';
import { ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-600 font-bold text-white shadow-lg shadow-indigo-500/20">
            S
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-white">SoundSync</span>
            <span className="block text-xs text-slate-400">Social Music &amp; Watch-Together</span>
          </div>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:bg-indigo-400"
          >
            Create account
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Real-time rooms built for licensed &amp; Creative Commons media
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Listen together, curate playlists, and share every beat in sync.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
              Host synchronized Creative Commons and Jamendo listening rooms, build collaborative playlists with friends,
              chat live with reactions, and respect artist licensing boundaries by design.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-400"
              >
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
              >
                Sign In to Workspace
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-400">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Late Night Lo-Fi &amp; Ambient Lounge</p>
                  <p className="text-xs text-slate-400">Public Room • Host clock-synced playback</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                SYNCED
              </span>
            </div>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-3">
                  <Disc3 className="h-9 w-9 animate-spin motion-reduce:animate-none text-indigo-400" style={{ animationDuration: '8s' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">Midnight Neon Skyline (CC-BY)</p>
                    <p className="truncate text-xs text-slate-400">Synthwave Commons • Demo Catalog</p>
                  </div>
                  <span className="text-xs font-mono text-slate-400">02:14 / 04:00</span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="font-semibold text-slate-200">Host &amp; Co-Host Roles</p>
                  <p className="mt-1 text-slate-400">Server-authoritative play/pause/seek, queue voting, and moderation.</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="font-semibold text-slate-200">Policy-Safe Providers</p>
                  <p className="mt-1 text-slate-400">Clear licensing guards separating Creative Commons sync from external links.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Radio,
              title: 'Synchronized Rooms',
              desc: 'Socket.IO server-authoritative clock offset & automatic drift correction within tight bounds.',
            },
            {
              icon: Headphones,
              title: 'Personal Queue & Player',
              desc: 'Seamless persistent player bar with shuffle, repeat, volume persistence, and track discovery.',
            },
            {
              icon: Users,
              title: 'Friends & Activity',
              desc: 'Connect with friends, accept room invites, manage privacy visibility, and block unwanted users.',
            },
            {
              icon: ShieldCheck,
              title: 'Security First',
              desc: 'Argon2id passwords, HTTP-only refresh rotation, optional TOTP MFA, CSRF guards, and DMCA workflows.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-white">{card.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{card.desc}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-slate-900 bg-slate-950/80 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>SoundSync • Licensed Social Music &amp; Watch-Together Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/legal/terms" className="hover:text-slate-300">
              Terms of Service
            </Link>
            <Link to="/legal/privacy" className="hover:text-slate-300">
              Privacy Policy
            </Link>
            <Link to="/legal/dmca" className="hover:text-slate-300">
              DMCA &amp; Licensing
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function RegisterPage() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [tosAccepted, setTosAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (!tosAccepted) {
      setError('You must accept the Terms of Service and Privacy Policy to register.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; verificationRequired: boolean }>('/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email: email.trim(),
          username: username.trim(),
          displayName: displayName.trim() || undefined,
          password,
          tosAccepted: true,
        }),
      });
      setSuccessMsg(res.message);
      pushToast('success', 'Registration submitted! Check your verification instructions.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to submit registration right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/75 p-6 shadow-2xl sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400 hover:text-indigo-300">
          ← Back to SoundSync
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-white">Create your account</h1>
        <p className="mt-1 text-sm text-slate-400">Join rooms, share playlists, and connect with listeners.</p>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {successMsg ? (
          <div className="mt-6 space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-sm text-emerald-100">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold">Account Request Received</p>
                <p className="mt-1 text-emerald-200/90">{successMsg}</p>
                <p className="mt-2 text-xs text-emerald-200/80">
                  Check your email inbox for your verification link or token, then enter it on the Verify Email screen.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                to="/login?tab=verify"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Verify Email Token
              </Link>
              <Link
                to="/login"
                className="rounded-xl border border-emerald-400/40 px-4 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/20"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
              {fieldErrors.email?.[0] && <p className="mt-1 text-xs text-rose-400">{fieldErrors.email[0]}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-username" className="block text-xs font-medium text-slate-300">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="listener_one"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
                {fieldErrors.username?.[0] && <p className="mt-1 text-xs text-rose-400">{fieldErrors.username[0]}</p>}
              </div>
              <div>
                <label htmlFor="reg-display" className="block text-xs font-medium text-slate-300">
                  Display name (optional)
                </label>
                <input
                  id="reg-display"
                  type="text"
                  maxLength={64}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters with letters & numbers"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
              {fieldErrors.password?.[0] && <p className="mt-1 text-xs text-rose-400">{fieldErrors.password[0]}</p>}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={tosAccepted}
                onChange={(e) => setTosAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500"
              />
              <span>
                I agree to the{' '}
                <Link to="/legal/terms" className="text-indigo-400 underline hover:text-indigo-300">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/legal/privacy" className="text-indigo-400 underline hover:text-indigo-300">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-400 hover:text-indigo-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

type AuthTab = 'login' | 'verify' | 'forgot';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AuthTab | null) ?? 'login';
  const initialToken = searchParams.get('token') ?? '';

  const [tab, setTab] = useState<AuthTab>(['login', 'verify', 'forgot'].includes(initialTab) ? initialTab : 'login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [verifyToken, setVerifyToken] = useState(initialTab === 'verify' ? initialToken : '');

  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState(initialTab === 'forgot' ? initialToken : '');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useAuthStore((s) => s.pushToast);
  const navigate = useNavigate();

  const completeLogin = (accessToken: string, user: AuthUser) => {
    setSession(accessToken, user);
    socketManager.connect();
    pushToast('success', `Welcome back, ${user.displayName}!`);
    const redirect = searchParams.get('redirect');
    navigate(redirect && redirect.startsWith('/') ? redirect : '/dashboard');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<
        | { mfaRequired: false; accessToken: string; user: AuthUser }
        | { mfaRequired: true; mfaChallengeToken: string }
      >('/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });

      if (res.mfaRequired) {
        setMfaChallengeToken(res.mfaChallengeToken);
        setNotice('Two-factor authentication is enabled. Enter the 6-digit code from your authenticator app.');
      } else {
        completeLogin(res.accessToken, res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ accessToken: string; user: AuthUser }>('/auth/mfa/verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ mfaChallengeToken, code: mfaCode.trim() }),
      });
      completeLogin(res.accessToken, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ verified: boolean }>('/auth/verify-email', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ token: verifyToken.trim() }),
      });
      if (res.verified) {
        setNotice('Email verified successfully! You can now sign in.');
        setTab('login');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/password/forgot', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ reset: boolean }>('/auth/password/reset', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      if (res.reset) {
        setNotice('Password updated! Please sign in with your new password.');
        setTab('login');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/75 p-6 shadow-2xl sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400 hover:text-indigo-300">
          ← Back to SoundSync
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-white">Account Access</h1>

        <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 text-xs">
          {[
            { id: 'login', label: 'Sign In', icon: Lock },
            { id: 'verify', label: 'Verify Email', icon: MailCheck },
            { id: 'forgot', label: 'Reset Pass', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as AuthTab);
                  setError(null);
                  setNotice(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
                  tab === item.id ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {tab === 'login' && !mfaChallengeToken && (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-id" className="block text-xs font-medium text-slate-300">
                Email or username
              </label>
              <input
                id="login-id"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or username"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {tab === 'login' && mfaChallengeToken && (
          <form onSubmit={handleMfaVerify} className="mt-6 space-y-4">
            <div>
              <label htmlFor="mfa-code" className="block text-xs font-medium text-slate-300">
                6-digit TOTP Authenticator Code
              </label>
              <input
                id="mfa-code"
                type="text"
                required
                inputMode="numeric"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                }}
                className="flex-1 rounded-xl border border-slate-700 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Verify MFA'}
              </button>
            </div>
          </form>
        )}

        {tab === 'verify' && (
          <div className="mt-6 space-y-5">
            <form onSubmit={handleVerifyEmail} className="space-y-3">
              <div>
                <label htmlFor="verify-token" className="block text-xs font-medium text-slate-300">
                  Verification token
                </label>
                <input
                  id="verify-token"
                  type="text"
                  required
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Paste verification token"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                Verify Email Address
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-300">
              <p className="font-semibold text-slate-200">Need a fresh verification email?</p>
              <p className="mt-1 leading-relaxed text-slate-400">
                Sign in to your account first, then open <strong>Settings → Resend Email</strong> (or select{' '}
                <strong>Verify Email</strong> in the top bar) to request a new verification token safely.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                  setNotice(null);
                }}
                className="mt-3 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                Go to Sign In
              </button>
            </div>
          </div>
        )}

        {tab === 'forgot' && (
          <div className="mt-6 space-y-5">
            <form onSubmit={handleRequestReset} className="space-y-3">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-300">
                  Account email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Send Password Reset Instructions
              </button>
            </form>

            <form onSubmit={handleConfirmReset} className="space-y-3 border-t border-slate-800 pt-4">
              <p className="text-xs font-medium text-slate-300">Already have a reset token?</p>
              <div>
                <label htmlFor="reset-token" className="block text-xs font-medium text-slate-300">
                  Password reset token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Reset token"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-medium text-slate-300">
                  New password
                </label>
                <input
                  id="reset-new-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                Confirm New Password
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          New to SoundSync?{' '}
          <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const { user, setUser, pushToast } = useAuthStore();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ verified: boolean }>('/auth/verify-email', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ token: token.trim() }),
      });
      if (res.verified) {
        setVerified(true);
        if (user) {
          setUser({ ...user, emailVerified: true });
        }
        pushToast('success', 'Email verified successfully!');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/75 p-6 shadow-2xl sm:p-8">
        <Link
          to={user ? '/dashboard' : '/login'}
          className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400 hover:text-indigo-300"
        >
          ← Back to {user ? 'Dashboard' : 'Sign In'}
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-white">Verify Your Email</h1>
        <p className="mt-1 text-sm text-slate-400">
          Confirm your email verification token to enable friend requests and room invitations.
        </p>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {verified ? (
          <div className="mt-6 space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-sm text-emerald-100">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <p>Your email address is verified.</p>
            </div>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-block rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {user ? 'Continue to Dashboard' : 'Sign In'}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="direct-verify-token" className="block text-xs font-medium text-slate-300">
                Verification token
              </label>
              <input
                id="direct-verify-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify Email Address'}
            </button>
            <p className="text-center text-xs text-slate-400">
              Need a new token?{' '}
              <Link to={user ? '/settings' : '/login'} className="font-semibold text-indigo-400 hover:text-indigo-300">
                {user ? 'Resend in Settings' : 'Sign in and resend in Settings'}
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

export function LegalPage() {
  const { docType = 'terms' } = useParams<{ docType: string }>();
  const normalized = ['terms', 'privacy', 'dmca'].includes(docType) ? docType : 'terms';
  const [doc, setDoc] = useState<{ title: string; effectiveDate: string; summary: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ title: string; effectiveDate: string; summary: string }>(`/legal/${normalized}`, {
          skipAuth: true,
        });
        if (active) setDoc(res);
      } catch (err) {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load legal document.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [normalized]);

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
            ← Back to Home
          </Link>
          <div className="flex gap-2 text-xs">
            {[
              { id: 'terms', label: 'Terms' },
              { id: 'privacy', label: 'Privacy' },
              { id: 'dmca', label: 'DMCA' },
            ].map((item) => (
              <Link
                key={item.id}
                to={`/legal/${item.id}`}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  normalized === item.id ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-6 rounded-3xl border border-slate-800 bg-slate-900/70 p-8">
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <ErrorBanner message={error} />
          ) : doc ? (
            <>
              <span className="text-xs font-medium uppercase tracking-wider text-indigo-400">
                Effective {doc.effectiveDate}
              </span>
              <h1 className="mt-2 text-2xl font-bold text-white">{doc.title}</h1>
              <p className="mt-4 leading-relaxed text-slate-300">{doc.summary}</p>
              <div className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-sm text-slate-400">
                <p>
                  • Synchronized playback in SoundSync is explicitly restricted to cleared Creative Commons and
                  licensed catalog sources (`SAMPLE_CC` and `JAMENDO`).
                </p>
                <p>
                  • Third-party commercial providers (such as Spotify or YouTube) remain subject to their respective
                  developer policies and cannot be bypassed or proxy-streamed.
                </p>
                <p>
                  • Registered users may export personal data or permanently delete their accounts at any time from the
                  Security Settings page.
                </p>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
