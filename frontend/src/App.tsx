import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, Compass } from 'lucide-react';
import { refreshAccessToken } from './core/api/client';
import { useAuthStore } from './core/store/useAuthStore';
import { socketManager } from './core/realtime/socketClient';
import { ErrorBoundary, InlineProgress, ToastContainer } from './shared/components/UIPrimitives';
import { RouteSeoManager } from './core/seo/RouteSeoManager';
import { AppShell } from './shared/layouts/AppShell';
import { LandingPage, LegalPage, LoginPage, RegisterPage, VerifyEmailPage } from './features/auth/AuthPages';

// Lazy-load authenticated feature chunks to keep initial boot fast and bundles modular
const DashboardPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.DashboardPage })));
const DiscoverPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.DiscoverPage })));
const SearchPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.SearchPage })));
const ArtistDetailsPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.ArtistDetailsPage })));
const TrackDetailsPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.TrackDetailsPage })));
const FullPlayerPage = lazy(() => import('./features/discovery/DiscoveryPages').then((m) => ({ default: m.FullPlayerPage })));

const PlaylistsIndexPage = lazy(() => import('./features/playlists/PlaylistsPages').then((m) => ({ default: m.PlaylistsIndexPage })));
const PlaylistDetailsPage = lazy(() => import('./features/playlists/PlaylistsPages').then((m) => ({ default: m.PlaylistDetailsPage })));

const CreateRoomPage = lazy(() => import('./features/rooms/RoomsPages').then((m) => ({ default: m.CreateRoomPage })));
const JoinRoomPage = lazy(() => import('./features/rooms/RoomsPages').then((m) => ({ default: m.JoinRoomPage })));
const ListeningRoomPage = lazy(() => import('./features/rooms/RoomsPages').then((m) => ({ default: m.ListeningRoomPage })));
const RoomParticipantsPage = lazy(() => import('./features/rooms/RoomsPages').then((m) => ({ default: m.RoomParticipantsPage })));

const EditProfilePage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.EditProfilePage })));
const FriendsPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.FriendsPage })));
const NotificationsPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.NotificationsPage })));
const PrivacySettingsPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.PrivacySettingsPage })));
const ProfileViewPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.ProfileViewPage })));
const SettingsPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.SettingsPage })));
const UserDiscoveryPage = lazy(() => import('./features/social/SocialPages').then((m) => ({ default: m.UserDiscoveryPage })));

const ModerationPage = lazy(() => import('./features/moderation/ModerationPage').then((m) => ({ default: m.ModerationPage })));

function InlineRouteFallback() {
  return (
    <div className="flex items-center justify-center py-8">
      <InlineProgress label="Loading workspace..." />
    </div>
  );
}

function ProtectedRoute() {
  const { user, initialized, accessToken, hasSessionHint } = useAuthStore();
  const location = useLocation();

  if (initialized && !user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  // Non-blocking background restore: render shell chrome immediately while cookie refresh finishes
  if (!user) {
    return <AppShell sessionValidating={!initialized} />;
  }

  const validating = Boolean(!accessToken && !initialized && hasSessionHint);
  return <AppShell sessionValidating={validating} />;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, accessToken } = useAuthStore();
  // Never block guests with a loading page; redirect once a valid session is active
  if (user && accessToken) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function StaffRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!user) {
    if (!initialized) {
      return (
        <div className="py-8">
          <InlineProgress label="Checking permissions..." />
        </div>
      );
    }
    return <Navigate to="/login" replace />;
  }
  if (user.globalRole !== 'PLATFORM_MOD' && user.globalRole !== 'PLATFORM_ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function VerifyEmailRoute() {
  const { user, initialized } = useAuthStore();
  const location = useLocation();
  if (!user && !initialized) {
    return (
      <div className="ss-app-bg flex min-h-screen items-center justify-center p-6">
        <InlineProgress label="Checking verification context..." />
      </div>
    );
  }
  if (!user) {
    const params = new URLSearchParams(location.search);
    const token = params.get('token');
    const target = token ? `/login?tab=verify&token=${encodeURIComponent(token)}` : '/login?tab=verify';
    return <Navigate to={target} replace />;
  }
  return <VerifyEmailPage />;
}

export function ErrorFallbackPage() {
  return (
    <div className="ss-app-bg flex min-h-screen items-center justify-center px-4">
      <div className="ss-surface max-w-md border-[rgba(239,68,68,0.35)] p-8 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-[var(--color-danger)]" />
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          An unexpected error occurred while rendering this view. Return to your workspace to continue listening.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="ss-btn ss-btn-primary">
            Dashboard
          </Link>
          <Link to="/" className="ss-btn ss-btn-secondary">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="ss-app-bg flex min-h-screen items-center justify-center px-4">
      <div className="ss-surface max-w-md p-8 text-center">
        <Compass className="mx-auto h-10 w-10 text-[var(--color-primary)]" />
        <h1 className="mt-4 text-2xl font-bold">404 — Page Not Found</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">The page or room link you requested does not exist.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="ss-btn ss-btn-primary">
            Go to Dashboard
          </Link>
          <Link to="/discover" className="ss-btn ss-btn-secondary">
            Discover Music
          </Link>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const { initialized, user, accessToken, hasSessionHint, theme, setInitialized } = useAuthStore();
  const location = useLocation();
  const isProtectedPath =
    location.pathname !== '/' &&
    location.pathname !== '/login' &&
    location.pathname !== '/register' &&
    !location.pathname.startsWith('/legal/');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute(
      'data-reduced-motion',
      user?.preferences?.reducedMotion ? 'true' : 'false',
    );
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'LIGHT' ? '#F3F6FC' : '#080B18');
    }
  }, [theme, user?.preferences?.reducedMotion]);

  useEffect(() => {
    if (initialized) return;
    // Skip redundant /auth/refresh calls on public landing/auth pages when no prior session hint exists
    if (!hasSessionHint && !isProtectedPath) {
      setInitialized(true);
      return;
    }

    let active = true;
    void refreshAccessToken()
      .then((token) => {
        if (!active) return;
        if (token) {
          socketManager.connect();
        } else {
          setInitialized(true);
        }
      })
      .catch(() => {
        if (active) setInitialized(true);
      });
    return () => {
      active = false;
    };
  }, [initialized, hasSessionHint, isProtectedPath, setInitialized]);

  useEffect(() => {
    if (user?.id && accessToken) {
      socketManager.connect();
    }
  }, [user?.id, accessToken]);

  return (
    <ErrorBoundary>
      <RouteSeoManager />
      <ToastContainer />
      <Suspense fallback={<InlineRouteFallback />}>
        <Routes>
          {/* Public & Auth Routes */}
          <Route
            path="/"
            element={
              <PublicOnlyRoute>
                <LandingPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/verify-email" element={<VerifyEmailRoute />} />
          <Route path="/legal/:docType" element={<LegalPage />} />
          <Route path="/error" element={<ErrorFallbackPage />} />

          {/* Authenticated Application Shell Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/artists/:artistId" element={<ArtistDetailsPage />} />
            <Route path="/tracks/:trackId" element={<TrackDetailsPage />} />
            <Route path="/player" element={<FullPlayerPage />} />
            <Route path="/playlists" element={<PlaylistsIndexPage />} />
            <Route path="/playlists/:id" element={<PlaylistDetailsPage />} />
            <Route path="/rooms/new" element={<CreateRoomPage />} />
            <Route path="/rooms/join" element={<JoinRoomPage />} />
            <Route path="/rooms/join/:code" element={<JoinRoomPage />} />
            <Route path="/rooms/:roomId" element={<ListeningRoomPage />} />
            <Route path="/rooms/:roomId/participants" element={<RoomParticipantsPage />} />
            <Route path="/profile/edit" element={<EditProfilePage />} />
            <Route path="/profile/:handle" element={<ProfileViewPage />} />
            <Route path="/friends" element={<FriendsPage />} />
            <Route path="/users" element={<UserDiscoveryPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/privacy" element={<PrivacySettingsPage />} />
            <Route
              path="/moderation"
              element={
                <StaffRoute>
                  <ModerationPage />
                </StaffRoute>
              }
            />
          </Route>

          {/* 404 Fallback */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;
