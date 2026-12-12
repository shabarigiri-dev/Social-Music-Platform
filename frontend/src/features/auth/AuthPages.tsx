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
    <div className="ss-app-bg min-h-screen">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[image:var(--gradient-primary)] font-extrabold text-white shadow-[var(--shadow-glow)]">
            S
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight">SoundSync</span>
            <span className="block text-xs text-[var(--color-muted)]">Social Music &amp; Watch-Together</span>
          </div>
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="ss-btn ss-btn-ghost">
            Sign in
          </Link>
          <Link to="/register" className="ss-btn ss-btn-primary">
            Create account
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:pt-14">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-12">
          <div>
            <div className="ss-badge ss-badge-live">
              <Sparkles className="h-3.5 w-3.5" />
              Real-time rooms built for YouTube &amp; Creative Commons media
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Listen together, curate playlists, and share every beat in sync.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--color-muted)]">
              Host synchronized YouTube and Creative Commons listening rooms, build collaborative playlists with friends,
              chat live with reactions, and respect artist licensing boundaries by design.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/register" className="ss-btn ss-btn-primary px-5 py-3 text-sm">
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="ss-btn ss-btn-secondary px-5 py-3 text-sm">
                Sign In to Workspace
              </Link>
            </div>
          </div>

          <div className="ss-hero-panel p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(236,72,153,0.16)] text-[var(--color-highlight)]">
                  <Radio className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">Late Night Lo-Fi &amp; Ambient Lounge</p>
                  <p className="truncate text-xs text-[var(--color-muted)]">Public Room • Clock-offset synced playback</p>
                </div>
              </div>
              <span className="ss-badge ss-badge-sync shrink-0">SYNCED</span>
            </div>
            <div className="mt-5 space-y-3">
              <div className="ss-card p-4">
                <div className="flex items-center gap-3">
                  <Disc3 className="h-9 w-9 shrink-0 animate-spin motion-reduce:animate-none text-[var(--color-secondary)]" style={{ animationDuration: '8s' }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">Midnight Neon Skyline (CC-BY)</p>
                    <p className="truncate text-xs text-[var(--color-muted)]">Synthwave Commons • Demo Catalog</p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-[var(--color-muted)]">02:14 / 04:00</span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[rgba(255,255,255,0.08)]">
                  <div className="h-full w-3/5 rounded-full bg-[image:var(--gradient-highlight)]" />
                </div>
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="ss-card p-3">
                  <p className="font-semibold">Host &amp; Co-Host Roles</p>
                  <p className="mt-1 text-[var(--color-muted)]">Scheduled server-authoritative play/pause/seek and moderation.</p>
                </div>
                <div className="ss-card p-3">
                  <p className="font-semibold">Policy-Safe Providers</p>
                  <p className="mt-1 text-[var(--color-muted)]">Official YouTube IFrame &amp; cleared CC streaming with strict compliance.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Radio,
              title: 'Synchronized Rooms',
              desc: 'Multi-sample NTP clock offset, scheduled starts, and automatic drift correction.',
            },
            {
              icon: Headphones,
              title: 'Personal Queue & Player',
              desc: 'Persistent bottom bar + collapsible YouTube player dock with shuffle and repeat.',
            },
            {
              icon: Users,
              title: 'Friends & Activity',
              desc: 'Connect with friends, accept room invites, manage privacy visibility, and block controls.',
            },
            {
              icon: ShieldCheck,
              title: 'Security First',
              desc: 'Argon2id passwords, HTTP-only refresh rotation, optional TOTP MFA, and CSRF guards.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="ss-card-interactive p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[rgba(139,92,246,0.16)] text-[var(--color-primary)]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold">{card.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">{card.desc}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_80%,transparent)] py-6 text-center text-xs text-[var(--color-muted)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>SoundSync • Licensed Social Music &amp; Watch-Together Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/legal/terms" className="hover:text-[var(--color-text)]">
              Terms of Service
            </Link>
            <Link to="/legal/privacy" className="hover:text-[var(--color-text)]">
              Privacy Policy
            </Link>
            <Link to="/legal/dmca" className="hover:text-[var(--color-text)]">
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
    <div className="ss-app-bg flex min-h-screen items-center justify-center px-4 py-10">
      <div className="ss-surface w-full max-w-md p-6 sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-secondary)] hover:underline">
          ← Back to SoundSync
        </Link>
        <h1 className="mt-3 text-2xl font-bold">Create your account</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Join rooms, share playlists, and connect with listeners.</p>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {successMsg ? (
          <div className="ss-subcard mt-6 space-y-4 border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] p-5 text-sm">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-success)]" />
              <div>
                <p className="font-semibold text-[var(--color-text)]">Account Request Received</p>
                <p className="mt-1 text-[var(--color-muted)]">{successMsg}</p>
                <p className="mt-2 text-xs text-[var(--color-muted)]">
                  Check your email inbox for your verification link or token, then enter it on the Verify Email screen.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                to="/login?tab=verify"
                className="ss-btn ss-btn-primary text-xs"
              >
                Verify Email Token
              </Link>
              <Link
                to="/login"
                className="ss-btn ss-btn-secondary text-xs"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--color-muted)]">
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
                className="ss-input mt-1"
              />
              {fieldErrors.email?.[0] && <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.email[0]}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-username" className="block text-xs font-medium text-[var(--color-muted)]">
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
                  className="ss-input mt-1"
                />
                {fieldErrors.username?.[0] && <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.username[0]}</p>}
              </div>
              <div>
                <label htmlFor="reg-display" className="block text-xs font-medium text-[var(--color-muted)]">
                  Display name (optional)
                </label>
                <input
                  id="reg-display"
                  type="text"
                  maxLength={64}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="ss-input mt-1"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--color-muted)]">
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
                className="ss-input mt-1"
              />
              {fieldErrors.password?.[0] && <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.password[0]}</p>}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--color-muted)]">
              <input
                type="checkbox"
                checked={tosAccepted}
                onChange={(e) => setTosAccepted(e.target.checked)}
                className="ss-checkbox mt-0.5"
              />
              <span>
                I agree to the{' '}
                <Link to="/legal/terms" className="text-[var(--color-secondary)] underline hover:opacity-85">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/legal/privacy" className="text-[var(--color-secondary)] underline hover:opacity-85">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="ss-btn ss-btn-primary w-full py-2.5"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[var(--color-muted)]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[var(--color-secondary)] hover:underline">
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

  const completeLogin = (accessToken: string, user: AuthUser, unreadNotifications?: number) => {
    setSession(accessToken, user, unreadNotifications);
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
        | { mfaRequired: false; accessToken: string; user: AuthUser; unreadNotifications?: number }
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
        completeLogin(res.accessToken, res.user, res.unreadNotifications);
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
      const res = await apiRequest<{ accessToken: string; user: AuthUser; unreadNotifications?: number }>('/auth/mfa/verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ mfaChallengeToken, code: mfaCode.trim() }),
      });
      completeLogin(res.accessToken, res.user, res.unreadNotifications);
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
    <div className="ss-app-bg flex min-h-screen items-center justify-center px-4 py-10">
      <div className="ss-surface w-full max-w-md p-6 sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-secondary)] hover:underline">
          ← Back to SoundSync
        </Link>
        <h1 className="mt-3 text-2xl font-bold">Account Access</h1>

        <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] p-1 text-xs">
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
                  tab === item.id ? 'bg-[image:var(--gradient-primary)] text-white shadow-xs' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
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
          <div className="ss-subcard mt-4 border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.1)] px-4 py-3 text-xs font-medium text-[var(--color-success)]">
            {notice}
          </div>
        )}

        {tab === 'login' && !mfaChallengeToken && (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-id" className="block text-xs font-medium text-[var(--color-muted)]">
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
                className="ss-input mt-1"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[var(--color-muted)]">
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
                className="ss-input mt-1"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="ss-btn ss-btn-primary w-full py-2.5"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {tab === 'login' && mfaChallengeToken && (
          <form onSubmit={handleMfaVerify} className="mt-6 space-y-4">
            <div>
              <label htmlFor="mfa-code" className="block text-xs font-medium text-[var(--color-muted)]">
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
                className="ss-input mt-1 text-center font-mono text-lg tracking-widest"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                }}
                className="ss-btn ss-btn-secondary flex-1 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="ss-btn ss-btn-primary flex-1 py-2.5 text-sm"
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
                <label htmlFor="verify-token" className="block text-xs font-medium text-[var(--color-muted)]">
                  Verification token
                </label>
                <input
                  id="verify-token"
                  type="text"
                  required
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Paste verification token"
                  className="ss-input mt-1"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="ss-btn ss-btn-primary w-full py-2.5 text-sm"
              >
                Verify Email Address
              </button>
            </form>

            <div className="ss-subcard p-4 text-xs text-[var(--color-muted)]">
              <p className="font-semibold text-[var(--color-text)]">Need a fresh verification email?</p>
              <p className="mt-1 leading-relaxed">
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
                className="ss-btn ss-btn-secondary mt-3 min-h-8 px-3 py-1.5 text-xs"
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
                <label htmlFor="forgot-email" className="block text-xs font-medium text-[var(--color-muted)]">
                  Account email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="ss-input mt-1"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="ss-btn ss-btn-secondary w-full py-2 text-xs"
              >
                Send Password Reset Instructions
              </button>
            </form>

            <form onSubmit={handleConfirmReset} className="space-y-3 border-t border-[var(--color-border)] pt-4">
              <p className="text-xs font-medium text-[var(--color-muted)]">Already have a reset token?</p>
              <div>
                <label htmlFor="reset-token" className="block text-xs font-medium text-[var(--color-muted)]">
                  Password reset token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Reset token"
                  className="ss-input mt-1"
                />
              </div>
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-medium text-[var(--color-muted)]">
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
                  className="ss-input mt-1"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="ss-btn ss-btn-primary w-full py-2.5 text-sm"
              >
                Confirm New Password
              </button>
            </form>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-[var(--color-muted)]">
          New to SoundSync?{' '}
          <Link to="/register" className="font-semibold text-[var(--color-secondary)] hover:underline">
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
    <div className="ss-app-bg flex min-h-screen items-center justify-center px-4 py-10">
      <div className="ss-surface w-full max-w-md p-6 sm:p-8">
        <Link
          to={user ? '/dashboard' : '/login'}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-secondary)] hover:underline"
        >
          ← Back to {user ? 'Dashboard' : 'Sign In'}
        </Link>
        <h1 className="mt-3 text-2xl font-bold">Verify Your Email</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Confirm your email verification token to enable friend requests and room invitations.
        </p>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {verified ? (
          <div className="ss-subcard mt-6 space-y-4 border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] p-5 text-sm">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-success)]" />
              <p className="font-medium text-[var(--color-text)]">Your email address is verified.</p>
            </div>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="ss-btn ss-btn-primary text-xs"
            >
              {user ? 'Continue to Dashboard' : 'Sign In'}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="direct-verify-token" className="block text-xs font-medium text-[var(--color-muted)]">
                Verification token
              </label>
              <input
                id="direct-verify-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token"
                className="ss-input mt-1"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="ss-btn ss-btn-primary w-full py-2.5 text-sm"
            >
              {loading ? 'Verifying...' : 'Verify Email Address'}
            </button>
            <p className="text-center text-xs text-[var(--color-muted)]">
              Need a new token?{' '}
              <Link to={user ? '/settings' : '/login'} className="font-semibold text-[var(--color-secondary)] hover:underline">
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
    <div className="ss-app-bg min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/" className="text-xs font-medium text-[var(--color-secondary)] hover:underline">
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
                className={`ss-chip ${normalized === item.id ? 'ss-chip-active' : ''}`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="ss-surface mt-6 p-6 sm:p-8">
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <ErrorBanner message={error} />
          ) : doc ? (
            <>
              <span className="ss-badge">
                Effective {doc.effectiveDate}
              </span>
              <h1 className="mt-3 text-2xl font-bold">{doc.title}</h1>
              <p className="mt-4 leading-relaxed text-[var(--color-muted)]">{doc.summary}</p>
              <div className="mt-6 space-y-3 border-t border-[var(--color-border)] pt-5 text-sm text-[var(--color-muted)]">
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
