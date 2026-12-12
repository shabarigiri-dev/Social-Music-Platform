import { create } from 'zustand';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  globalRole: 'USER' | 'PLATFORM_MOD' | 'PLATFORM_ADMIN';
  emailVerified: boolean;
  mfaEnabled: boolean;
  displayName: string;
  avatarUrl: string | null;
  preferences?: {
    theme?: 'DARK' | 'LIGHT';
    defaultVolume?: number;
    reducedMotion?: boolean;
    captionsEnabled?: boolean;
    hideFloatingReactions?: boolean;
    profileVisibility?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
    activityVisibility?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  } | null;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

const SESSION_HINT_KEY = 'soundsync.session_hint.v1';

interface PersistedSessionHint {
  hasSession: boolean;
  cachedUser: AuthUser | null;
  theme: 'DARK' | 'LIGHT';
}

function readPersistedHint(): PersistedSessionHint {
  if (typeof window === 'undefined') {
    return { hasSession: false, cachedUser: null, theme: 'DARK' };
  }
  try {
    const raw = window.localStorage?.getItem(SESSION_HINT_KEY);
    if (!raw) return { hasSession: false, cachedUser: null, theme: 'DARK' };
    const parsed = JSON.parse(raw) as Partial<PersistedSessionHint>;
    return {
      hasSession: Boolean(parsed.hasSession),
      cachedUser: parsed.cachedUser ?? null,
      theme: parsed.theme === 'LIGHT' ? 'LIGHT' : 'DARK',
    };
  } catch {
    return { hasSession: false, cachedUser: null, theme: 'DARK' };
  }
}

function writePersistedHint(hint: PersistedSessionHint | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!hint) {
      window.localStorage?.removeItem(SESSION_HINT_KEY);
    } else {
      window.localStorage?.setItem(SESSION_HINT_KEY, JSON.stringify(hint));
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function clearPersistedSessionHint(): void {
  writePersistedHint(null);
}

const initialHint = readPersistedHint();

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  hasSessionHint: boolean;
  initialized: boolean;
  theme: 'DARK' | 'LIGHT';
  unreadNotifications: number;
  toasts: ToastItem[];
  setSession: (accessToken: string, user: AuthUser, unreadNotifications?: number) => void;
  setAccessToken: (accessToken: string | null) => void;
  setUser: (user: AuthUser | null) => void;
  setInitialized: (done: boolean) => void;
  clearSession: () => void;
  setTheme: (theme: 'DARK' | 'LIGHT') => void;
  setUnreadNotifications: (count: number) => void;
  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: initialHint.hasSession ? initialHint.cachedUser : null,
  hasSessionHint: initialHint.hasSession,
  initialized: false,
  theme: initialHint.theme,
  unreadNotifications: 0,
  toasts: [],
  setSession: (accessToken, user, unreadNotifications) => {
    const nextTheme = user.preferences?.theme ?? 'DARK';
    writePersistedHint({ hasSession: true, cachedUser: user, theme: nextTheme });
    set((state) => ({
      accessToken,
      user,
      hasSessionHint: true,
      initialized: true,
      theme: nextTheme,
      unreadNotifications:
        typeof unreadNotifications === 'number' ? unreadNotifications : state.unreadNotifications,
    }));
  },
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) =>
    set((state) => {
      const nextTheme = user?.preferences?.theme ?? state.theme;
      if (user) {
        writePersistedHint({ hasSession: true, cachedUser: user, theme: nextTheme });
      }
      return { user, theme: nextTheme };
    }),
  setInitialized: (initialized) => set({ initialized }),
  clearSession: () => {
    writePersistedHint(null);
    set({
      accessToken: null,
      user: null,
      hasSessionHint: false,
      initialized: true,
      unreadNotifications: 0,
    });
  },
  setTheme: (theme) =>
    set((state) => {
      if (state.hasSessionHint && state.user) {
        writePersistedHint({ hasSession: true, cachedUser: state.user, theme });
      }
      return { theme };
    }),
  setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
  pushToast: (type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
