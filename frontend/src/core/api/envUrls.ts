/**
 * Normalize an environment URL value by trimming whitespace and stripping trailing slashes.
 */
export function normalizeConfiguredUrl(raw: string | undefined | null, fallback: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const effective = trimmed.length > 0 ? trimmed : fallback;
  const stripped = effective.replace(/\/+$/, '');
  return stripped || '/';
}

/**
 * Resolve the backend REST API base URL cleanly across local Vite proxy defaults and Render builds.
 */
export function resolveApiBaseUrl(raw: string | undefined | null = import.meta.env.VITE_API_BASE_URL): string {
  return normalizeConfiguredUrl(raw, '/api/v1');
}

/**
 * Resolve the Socket.IO server origin cleanly, handling empty env strings and trailing slashes.
 */
export function resolveSocketUrl(
  raw: string | undefined | null = import.meta.env.VITE_SOCKET_URL,
  originFallback = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  return normalizeConfiguredUrl(raw, originFallback);
}
