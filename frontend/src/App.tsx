import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, Compass } from 'lucide-react';
import { refreshAccessToken, apiRequest } from './core/api/client';
import { useAuthStore } from './core/store/useAuthStore';
import { socketManager } from './core/realtime/socketClient';
import { ErrorBoundary, LoadingSkeleton, ToastContainer } from './shared/components/UIPrimitives';
import { AppShell } from './shared/layouts/AppShell';
import { LandingPage, LegalPage, LoginPage, RegisterPage, VerifyEmailPage } from './features/auth/AuthPages';
import {
  ArtistDetailsPage,
  DashboardPage,
  DiscoverPage,
  FullPlayerPage,
  SearchPage,
  TrackDetailsPage,
} from './features/discovery/DiscoveryPages';
import { PlaylistDetailsPage, PlaylistsIndexPage } from './features/playlists/PlaylistsPages';
import {
  EditProfilePage,
  FriendsPage,
  NotificationsPage,
  PrivacySettingsPage,
  ProfileViewPage,
  SettingsPage,
  UserDiscoveryPage,
} from './features/social/SocialPages';
import {
  CreateRoomPage,
  JoinRoomPage,
  ListeningRoomPage,
  RoomParticipantsPage,
} from './features/rooms/RoomsPages';
import { ModerationPage } from './features/moderation/ModerationPage';

function BootstrapLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
      <div className="w-full max-w-md space-y-4">
        <p className="text-center text-sm font-medium text-indigo-300">Restoring SoundSync session...</p>
        <LoadingSkeleton rows={3} />
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  const location = useLocation();
  if (!initialized) return <BootstrapLoader />;
  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) return <BootstrapLoader />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function StaffRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) return <BootstrapLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.globalRole !== 'PLATFORM_MOD' && user.globalRole !== 'PLATFORM_ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function VerifyEmailRoute() {
  const { user, initialized } = useAuthStore();
  const location = useLocation();
  if (!initialized) return <BootstrapLoader />;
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
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100">
      <div className="max-w-md rounded-3xl border border-rose-500/30 bg-slate-900 p-8 text-center shadow-2xl">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate-400">
          An unexpected error occurred while rendering this view. Return to your workspace to continue listening.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
            Dashboard
          </Link>
          <Link to="/" className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100">
      <div className="max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
        <Compass className="mx-auto h-10 w-10 text-indigo-400" />
        <h1 className="mt-4 text-2xl font-bold">404 — Page Not Found</h1>
        <p className="mt-2 text-sm text-slate-400">The page or room link you requested does not exist.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/dashboard" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
            Go to Dashboard
          </Link>
          <Link to="/discover" className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold">
            Discover Music
          </Link>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const { initialized, user, setInitialized, setUnreadNotifications } = useAuthStore();

  useEffect(() => {
    if (initialized) return;
    let active = true;
    void refreshAccessToken()
      .then((token) => {
        if (!active) return;
        if (token) {
          socketManager.connect();
          void apiRequest<{ unreadCount: number }>('/notifications')
            .then((n) => active && setUnreadNotifications(n.unreadCount))
            .catch(() => undefined);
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
  }, [initialized, setInitialized, setUnreadNotifications]);

  useEffect(() => {
    if (user?.id) {
      socketManager.connect();
    }
  }, [user?.id]);

  return (
    <ErrorBoundary>
      <ToastContainer />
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
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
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
    </ErrorBoundary>
  );
}

export default App;
