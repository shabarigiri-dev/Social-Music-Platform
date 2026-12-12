import { type AuthUser, useAuthStore } from '../store/useAuthStore';
import { resolveApiBaseUrl } from './envUrls';

const API_BASE = resolveApiBaseUrl();
const GET_CACHE_TTL_MS = 12_000;
const CACHEABLE_PREFIXES = [
  '/discover/home',
  '/discover/trending',
  '/discover/recommendations',
  '/discover/rooms/',
  '/playlists',
  '/integrations/status',
  '/notifications',
];

const inFlightGetRequests = new Map<string, Promise<unknown>>();
const responseCache = new Map<string, { data: unknown; expiresAtMs: number; userScope: string }>();

export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.includes(prefix)) {
      responseCache.delete(key);
    }
  }
}

export function resetApiClientCacheForTest(): void {
  inFlightGetRequests.clear();
  responseCache.clear();
}

export function resolveBackendAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  if (url.startsWith('/') && API_BASE.startsWith('http')) {
    try {
      const origin = new URL(API_BASE).origin;
      return `${origin}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

let refreshInFlight: Promise<string | null> | null = null;

export function isRefreshPending(): boolean {
  return refreshInFlight !== null;
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-CSRF-Protection': '1',
        },
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          useAuthStore.getState().clearSession();
          invalidateApiCache();
        } else {
          useAuthStore.getState().setInitialized(true);
        }
        return null;
      }
      const data = (await res.json()) as {
        accessToken: string;
        user: AuthUser;
        unreadNotifications?: number;
      };
      if (data.accessToken && data.user) {
        useAuthStore.getState().setSession(data.accessToken, data.user, data.unreadNotifications);
        return data.accessToken;
      }
      return null;
    } catch {
      useAuthStore.getState().setInitialized(true);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

function isCacheableGet(path: string, method: string): boolean {
  if (method !== 'GET') return false;
  if (import.meta.env.MODE === 'test') return false;
  return CACHEABLE_PREFIXES.some((p) => path.startsWith(p));
}

function invalidateMutatedNamespaces(path: string): void {
  if (path.startsWith('/playlists')) invalidateApiCache('/playlists');
  if (path.startsWith('/rooms')) {
    invalidateApiCache('/discover/rooms/');
    invalidateApiCache('/discover/home');
  }
  if (path.startsWith('/notifications')) invalidateApiCache('/notifications');
  if (path.startsWith('/users/me') || path.startsWith('/auth/')) invalidateApiCache();
  if (path.startsWith('/discover/youtube/search') || path.startsWith('/integrations/')) {
    invalidateApiCache('/discover/home');
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; isFormData?: boolean; bypassCache?: boolean } = {},
): Promise<T> {
  const { skipAuth = false, isFormData = false, bypassCache = false, headers: customHeaders, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();
  const userScope = useAuthStore.getState().user?.id ?? 'guest';

  if (method === 'GET' && !bypassCache && isCacheableGet(path, method)) {
    const cached = responseCache.get(path);
    if (cached && cached.userScope === userScope && cached.expiresAtMs > Date.now()) {
      return cached.data as T;
    }
  }

  const dedupKey = method === 'GET' && !rest.signal && !bypassCache ? `${userScope}:${path}` : null;
  if (dedupKey) {
    const existing = inFlightGetRequests.get(dedupKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const execute = async (): Promise<T> => {
    const makeHeaders = (t: string | null): HeadersInit => {
      const h: Record<string, string> = {};
      if (!isFormData) {
        h['Content-Type'] = 'application/json';
      }
      if (t && !skipAuth) {
        h['Authorization'] = `Bearer ${t}`;
      }
      return { ...h, ...(customHeaders as Record<string, string> | undefined) };
    };

    let token = useAuthStore.getState().accessToken;
    // Wait on an active background refresh or hinted session reload instead of triggering avoidable 401 waterfalls
    if (!token && !skipAuth && path !== '/auth/login' && path !== '/auth/refresh') {
      if (refreshInFlight || useAuthStore.getState().hasSessionHint) {
        token = await refreshAccessToken();
      }
    }

    let response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      credentials: 'include',
      headers: makeHeaders(token),
    });

    if (response.status === 401 && !skipAuth && path !== '/auth/login' && path !== '/auth/refresh') {
      token = await refreshAccessToken();
      if (token) {
        response = await fetch(`${API_BASE}${path}`, {
          ...rest,
          credentials: 'include',
          headers: makeHeaders(token),
        });
      }
    }

    const text = await response.text();
    let payload: Record<string, unknown> = {};
    if (text) {
      try {
        payload = JSON.parse(text) as Record<string, unknown>;
      } catch {
        payload = {};
      }
    }

    if (!response.ok) {
      throw new ApiError(
        response.status,
        typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED',
        typeof payload.message === 'string' ? payload.message : `Request failed (${response.status})`,
        payload.fieldErrors as Record<string, string[]> | undefined,
      );
    }

    if (method !== 'GET') {
      invalidateMutatedNamespaces(path);
    } else if (!bypassCache && isCacheableGet(path, method)) {
      responseCache.set(path, {
        data: payload,
        expiresAtMs: Date.now() + GET_CACHE_TTL_MS,
        userScope: useAuthStore.getState().user?.id ?? userScope,
      });
    }

    return payload as T;
  };

  if (!dedupKey) {
    return execute();
  }

  const promise = execute().finally(() => {
    inFlightGetRequests.delete(dedupKey);
  });
  inFlightGetRequests.set(dedupKey, promise);
  return promise;
}
