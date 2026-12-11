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

export function AppShell() {
  const { user, theme, setTheme, unreadNotifications, clearSession, pushToast } = useAuthStore();
  const stopPlayer = usePlayerStore((s) => s.stop);
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
    <div className={`min-h-screen ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100'}`}>
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden w-64 shrink-0 flex-col border-r p-4 lg:flex ${
            isLight ? 'border-slate-200 bg-white' : 'border-slate-800/80 bg-slate-900/50'
          }`}
        >
          <Link to="/dashboard" className="mb-6 flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-600 font-bold text-white shadow">
              S
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight">SoundSync</span>
              <span className="block text-[11px] text-slate-400">Social Music &amp; Rooms</span>
            </div>
          </Link>

          <nav className="flex-1 space-y-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : isLight
                          ? 'text-slate-700 hover:bg-slate-100'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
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
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-indigo-600 text-white' : 'text-amber-400 hover:bg-slate-800/70'
                  }`
                }
              >
                <Shield className="h-4 w-4" />
                Moderation
              </NavLink>
            )}
          </nav>

          <div className="mt-4 border-t border-slate-800 pt-4">
            <Link
              to={`/profile/${user?.username ?? ''}`}
              className="mb-3 flex items-center gap-2.5 rounded-xl p-2 hover:bg-slate-800/50"
            >
              {user?.avatarUrl ? (
                <img src={resolveBackendAssetUrl(user.avatarUrl) ?? ''} alt={user.displayName} className="h-9 w-9 rounded-full object-cover" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                  {(user?.displayName ?? 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user?.displayName}</p>
                <p className="truncate text-xs text-slate-400">@{user?.username}</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col pb-24">
          <header
            className={`sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-3 backdrop-blur ${
              isLight ? 'border-slate-200 bg-white/90' : 'border-slate-800/80 bg-slate-950/85'
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                ref={mobileTriggerRef}
                type="button"
                aria-label="Open menu"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
                }}
                className="relative hidden sm:block"
              >
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search tracks, artists, playlists..."
                  className={`w-64 rounded-xl border py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none md:w-80 ${
                    isLight ? 'border-slate-300 bg-slate-100 text-slate-900' : 'border-slate-800 bg-slate-900 text-slate-100'
                  }`}
                />
              </form>
            </div>

            <div className="flex items-center gap-2">
              {!user?.emailVerified && (
                <Link
                  to="/settings"
                  className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                >
                  Verify Email
                </Link>
              )}
              <button
                type="button"
                aria-label="Toggle color theme"
                onClick={toggleTheme}
                className="rounded-xl border border-slate-700/60 p-2 text-slate-400 hover:text-white"
              >
                {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              <Link
                to="/notifications"
                aria-label="Notifications"
                className="relative rounded-xl border border-slate-700/60 p-2 text-slate-400 hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            </div>
          </header>

          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            <Outlet />
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div className="fixed inset-0 bg-black/60" aria-hidden="true" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-slate-900 p-4 text-slate-100">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-bold">SoundSync</span>
              <button ref={mobileCloseRef} type="button" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile menu" className="flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                        isActive ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10"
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
