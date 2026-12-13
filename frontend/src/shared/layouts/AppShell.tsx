import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  Home,
  ListMusic,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Radio,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../core/store/useAuthStore';
import { apiRequest, resolveBackendAssetUrl } from '../../core/api/client';
import { socketManager } from '../../core/realtime/socketClient';
import { usePlayerStore } from '../../core/store/usePlayerStore';
import { MediaPlayerHost } from '../components/MediaPlayerHost';
import { InlineProgress } from '../components/UIPrimitives';

export function AppShell({ sessionValidating = false }: { sessionValidating?: boolean }) {
  const { user, theme, setTheme, unreadNotifications, clearSession, pushToast } = useAuthStore();
  const stopPlayer = usePlayerStore((s) => s.stop);
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const wasMobileOpenRef = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (mobileNavOpen) {
      wasMobileOpenRef.current = true;
      const frame = window.setTimeout(() => mobileCloseRef.current?.focus(), 0);
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setMobileNavOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(frame);
        window.removeEventListener('keydown', onKeyDown);
      };
    }
    if (wasMobileOpenRef.current) {
      wasMobileOpenRef.current = false;
      mobileTriggerRef.current?.focus();
    }
    return undefined;
  }, [mobileNavOpen]);

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        headers: { 'X-CSRF-Protection': '1' },
      });
    } catch {
      // Clear local session regardless
    }
    socketManager.disconnect();
    stopPlayer();
    clearSession();
    pushToast('info', 'Signed out cleanly');
    navigate('/login');
  };

  const toggleTheme = async () => {
    const next = theme === 'DARK' ? 'LIGHT' : 'DARK';
    setTheme(next);
    try {
      await apiRequest('/users/me/preferences', {
        method: 'PUT',
        body: JSON.stringify({ theme: next }),
      });
    } catch {
      // Ignore transient preference save errors
    }
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Home },
    { to: '/discover', label: 'Discover', icon: Compass },
    { to: '/search', label: 'Search', icon: Search },
    { to: '/playlists', label: 'Playlists', icon: ListMusic },
    { to: '/rooms/join', label: 'Join Room', icon: Radio },
    { to: '/rooms/new', label: 'Create Room', icon: PlusCircle },
    { to: '/friends', label: 'Friends', icon: Users },
    { to: '/users', label: 'Find People', icon: User },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const isLight = theme === 'LIGHT';

  return (
    <div className="ss-app-bg min-h-screen">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="ss-sidebar hidden w-64 shrink-0 flex-col p-4 lg:flex">
          <Link to="/dashboard" className="mb-6 flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[image:var(--gradient-primary)] text-base font-extrabold text-white shadow-[var(--shadow-glow)]">
              S
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[var(--color-text)]">SoundSync</span>
              <span className="block text-[11px] text-[var(--color-muted)]">Social Music &amp; Rooms</span>
            </div>
          </Link>

          <nav className="flex-1 space-y-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `ss-nav-link ${isActive ? 'ss-nav-link-active' : ''}`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="rounded-full bg-[var(--color-highlight)] px-2 py-0.5 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
            {(user?.globalRole === 'PLATFORM_MOD' || user?.globalRole === 'PLATFORM_ADMIN') && (
              <NavLink
                to="/moderation"
                className={({ isActive }) =>
                  `ss-nav-link ${isActive ? 'ss-nav-link-active' : 'text-[var(--color-warning)]'}`
                }
              >
                <span className="flex items-center gap-3">
                  <Shield className="h-4 w-4" />
                  Moderation
                </span>
              </NavLink>
            )}
          </nav>

          <div className="mt-4 border-t border-[var(--color-border)] pt-4">
            <Link
              to={`/profile/${user?.username ?? ''}`}
              className="mb-2 flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-[rgba(139,92,246,0.1)]"
            >
              {user?.avatarUrl ? (
                <img
                  src={resolveBackendAssetUrl(user.avatarUrl) ?? ''}
                  alt={user.displayName}
                  decoding="async"
                  className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[rgba(139,92,246,0.35)]"
                />
              ) : (
                <div className="ss-avatar h-9 w-9 shrink-0 text-xs">
                  {(user?.displayName ?? 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--color-text)]">{user?.displayName ?? 'Listener'}</p>
                <p className="truncate text-xs text-[var(--color-muted)]">@{user?.username ?? 'session'}</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="ss-btn ss-btn-danger w-full justify-start"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main column */}
        <div className={`flex min-w-0 flex-1 flex-col ${hasTrack ? 'pb-32 sm:pb-24' : 'pb-16 lg:pb-8'}`}>
          <header className="ss-topbar sticky top-0 z-30">
            {sessionValidating && (
              <div className="ss-top-progress" role="progressbar" aria-label="Validating session in background">
                <div className="ss-top-progress-bar" />
              </div>
            )}
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <button
                  ref={mobileTriggerRef}
                  type="button"
                  aria-label="Open menu"
                  aria-expanded={mobileNavOpen}
                  aria-controls="mobile-nav-drawer"
                  onClick={() => setMobileNavOpen(true)}
                  className="ss-btn ss-btn-secondary px-2.5 lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <Link to="/dashboard" className="flex items-center gap-2 lg:hidden">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-xs font-extrabold text-white">
                    S
                  </span>
                  <span className="text-sm font-bold tracking-tight">SoundSync</span>
                </Link>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
                  }}
                  className="relative hidden sm:block"
                >
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-muted)]" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search tracks, artists, playlists..."
                    className="ss-input w-56 py-1.5 pl-9 pr-3 text-sm md:w-80"
                  />
                </form>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {sessionValidating && (
                  <span className="hidden md:inline-flex">
                    <InlineProgress label="Syncing session" />
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Toggle mobile search"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  className="ss-btn ss-btn-secondary px-2.5 sm:hidden"
                >
                  <Search className="h-4 w-4" />
                </button>
                {user && !user.emailVerified && (
                  <Link
                    to="/settings"
                    className="rounded-lg border border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.14)] px-2.5 py-1 text-xs font-semibold text-amber-300 transition hover:bg-[rgba(245,158,11,0.24)]"
                  >
                    Verify Email
                  </Link>
                )}
                <button
                  type="button"
                  aria-label="Toggle color theme"
                  onClick={toggleTheme}
                  className="ss-btn ss-btn-secondary px-2.5"
                >
                  {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </button>
                <Link
                  to="/notifications"
                  aria-label="Notifications"
                  className="ss-btn ss-btn-secondary relative px-2.5"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-highlight)] text-[10px] font-bold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
              </div>
            </div>

            {mobileSearchOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setMobileSearchOpen(false);
                  navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
                }}
                className="flex gap-2 border-t border-[var(--color-border)] px-3 py-2 sm:hidden"
              >
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search music, artists, playlists..."
                  className="ss-input flex-1 py-1.5 text-sm"
                />
                <button type="submit" className="ss-btn ss-btn-primary px-3 text-xs">
                  Go
                </button>
              </form>
            )}
          </header>

          <main className="ss-main-container flex-1">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Bottom Quick Navigation when Player Bar is closed */}
      {!hasTrack && (
        <nav
          aria-label="Mobile quick navigation"
          className="ss-mobile-bottom-nav fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 gap-1 px-2 py-1.5 lg:hidden"
        >
          {[
            { to: '/dashboard', label: 'Home', icon: Home },
            { to: '/discover', label: 'Discover', icon: Compass },
            { to: '/playlists', label: 'Playlists', icon: ListMusic },
            { to: '/rooms/join', label: 'Rooms', icon: Radio },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center rounded-lg py-1 text-[11px] font-medium ${
                    isActive ? 'text-[var(--color-secondary)] font-semibold' : 'text-[var(--color-muted)]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" aria-hidden="true" onClick={() => setMobileNavOpen(false)} />
          <div className="ss-mobile-drawer relative z-10 flex w-72 max-w-[85vw] flex-col p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-xs font-extrabold text-white">
                  S
                </span>
                <span className="font-bold">SoundSync</span>
              </div>
              <button
                ref={mobileCloseRef}
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileNavOpen(false)}
                className="ss-btn ss-btn-ghost px-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile menu" className="flex-1 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) => `ss-nav-link ${isActive ? 'ss-nav-link-active' : ''}`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                  </NavLink>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="ss-btn ss-btn-danger mt-4 w-full justify-start"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <MediaPlayerHost />
    </div>
  );
}
