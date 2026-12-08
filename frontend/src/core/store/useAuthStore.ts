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

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  initialized: boolean;
  theme: 'DARK' | 'LIGHT';
  unreadNotifications: number;
  toasts: ToastItem[];
  setSession: (accessToken: string, user: AuthUser) => void;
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
  user: null,
  initialized: false,
  theme: 'DARK',
  unreadNotifications: 0,
  toasts: [],
  setSession: (accessToken, user) =>
    set({
      accessToken,
      user,
      initialized: true,
      theme: user.preferences?.theme ?? 'DARK',
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) => set({ user, theme: user?.preferences?.theme ?? 'DARK' }),
  setInitialized: (initialized) => set({ initialized }),
  clearSession: () => set({ accessToken: null, user: null, initialized: true, unreadNotifications: 0 }),
  setTheme: (theme) => set({ theme }),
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
