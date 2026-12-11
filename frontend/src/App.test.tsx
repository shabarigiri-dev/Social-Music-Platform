import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { ApiError, apiRequest } from './core/api/client';
import { resolveApiBaseUrl, resolveSocketUrl } from './core/api/envUrls';
import { useAuthStore } from './core/store/useAuthStore';
import { usePlayerStore } from './core/store/usePlayerStore';

function resetStores() {
  useAuthStore.setState({
    accessToken: null,
    user: null,
    initialized: true,
    theme: 'DARK',
    unreadNotifications: 0,
    toasts: [],
  });
  usePlayerStore.getState().stop();
}

describe('SoundSync Frontend Application', () => {
  beforeEach(() => {
    resetStores();
    vi.restoreAllMocks();
  });

  it('renders public landing page with navigation CTAs', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Listen together, curate playlists, and share every beat in sync/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Get Started Free/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toBeInTheDocument();
  });

  it('renders registration page and enforces Terms of Service checkbox', async () => {
    render(
      <MemoryRouter initialEntries={['/register']}>
        <App />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Username/i), { target: { value: 'alice_sync' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText(/You must accept the Terms of Service and Privacy Policy/i)).toBeInTheDocument();
  });

  it('switches tabs on login page between Sign In, Verify Email, and Reset Pass', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Verify Email/i }));
    expect(screen.getByPlaceholderText(/Paste verification token/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset Pass/i }));
    expect(screen.getByRole('button', { name: /Send Password Reset Instructions/i })).toBeInTheDocument();
  });

  it('renders 404 fallback on unknown route', () => {
    render(
      <MemoryRouter initialEntries={['/unknown/page/path']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText(/404 — Page Not Found/i)).toBeInTheDocument();
  });

  it('renders authenticated Dashboard with API recommendations and live rooms', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-1',
        email: 'demo@example.com',
        username: 'demo_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Demo User',
        avatarUrl: null,
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/discover/recommendations')) {
          return new Response(
            JSON.stringify({
              seededFromGenres: ['Synthwave'],
              tracks: [
                {
                  id: 'cc-001',
                  provider: 'SAMPLE_CC',
                  externalId: 'cc-001',
                  mediaType: 'TRACK',
                  title: 'Neon Horizon',
                  artistName: 'Commons Synth',
                  durationMs: 180000,
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/discover/trending')) {
          return new Response(JSON.stringify({ trendingTracks: [] }), { status: 200 });
        }
        if (url.includes('/discover/rooms/public')) {
          return new Response(
            JSON.stringify({
              rooms: [
                {
                  id: 'room-1',
                  title: 'Chill CC Room',
                  mode: 'MUSIC',
                  visibility: 'PUBLIC',
                  inviteCode: 'TEST1234',
                  _count: { participants: 3 },
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/discover/rooms/friends')) {
          return new Response(JSON.stringify({ rooms: [] }), { status: 200 });
        }
        if (url.includes('/integrations/status')) {
          return new Response(
            JSON.stringify({
              providers: [
                {
                  provider: 'SAMPLE_CC',
                  enabled: true,
                  syncPermitted: true,
                  mode: 'OPEN',
                  reason: 'Cleared CC-BY demo media',
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Demo User/i)).toBeInTheDocument();
      expect(screen.getByText(/Neon Horizon/i)).toBeInTheDocument();
      expect(screen.getByText(/Chill CC Room/i)).toBeInTheDocument();
    });
  });

  it('normalizes API and Socket.IO URLs safely across trailing slashes and empty env values', () => {
    expect(resolveApiBaseUrl('  https://soundsync-rooms-api.onrender.com/api/v1///  ')).toBe(
      'https://soundsync-rooms-api.onrender.com/api/v1',
    );
    expect(resolveApiBaseUrl('')).toBe('/api/v1');
    expect(resolveApiBaseUrl('   ')).toBe('/api/v1');

    expect(resolveSocketUrl('  https://soundsync-rooms-api.onrender.com/  ', 'http://localhost:5173')).toBe(
      'https://soundsync-rooms-api.onrender.com',
    );
    expect(resolveSocketUrl('', 'https://soundsync-rooms.onrender.com')).toBe(
      'https://soundsync-rooms.onrender.com',
    );
  });

  it('preserves token via /verify-email route, directs unauthenticated users to Settings for resend, and verifies logged-in users', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/verify-email')) {
        return new Response(JSON.stringify({ verified: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Logged-out visit to /verify-email?token=... navigates cleanly to Login Verify Email tab with token preserved
    const { unmount } = render(
      <MemoryRouter initialEntries={['/verify-email?token=verify_tok_1234567890']}>
        <App />
      </MemoryRouter>,
    );

    const tokenInput = await screen.findByLabelText(/Verification token/i);
    expect(tokenInput).toHaveValue('verify_tok_1234567890');
    expect(screen.getByText(/Sign in to your account first, then open/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Resend$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Verify Email Address/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/auth/verify-email'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ token: 'verify_tok_1234567890' }),
        }),
      );
    });

    // Reset Pass accessible labels check
    fireEvent.click(screen.getByRole('button', { name: /Reset Pass/i }));
    expect(screen.getByLabelText(/Password reset token/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/New password/i)).toBeInTheDocument();
    unmount();

    // 2. Logged-in visit to /verify-email?token=... verifies inline and updates emailVerified state
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-1',
        email: 'demo@example.com',
        username: 'demo_user',
        globalRole: 'USER',
        emailVerified: false,
        mfaEnabled: false,
        displayName: 'Demo User',
        avatarUrl: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/verify-email?token=auth_tok_1234567890']}>
        <App />
      </MemoryRouter>,
    );

    const directInput = await screen.findByLabelText(/Verification token/i);
    expect(directInput).toHaveValue('auth_tok_1234567890');
    fireEvent.click(screen.getByRole('button', { name: /Verify Email Address/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().user?.emailVerified).toBe(true);
    });
  });

  it('displays playlist coverUrl on list and detail pages and supports accessible metadata edits', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-1',
        email: 'demo@example.com',
        username: 'demo_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Demo User',
        avatarUrl: null,
      },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/playlists')) {
        return new Response(
          JSON.stringify({
            playlists: [
              {
                id: 'pl-1',
                ownerId: 'u-1',
                title: 'Midnight Mix',
                description: 'Chill CC tracks',
                coverUrl: '/uploads/covers/midnight.png',
                visibility: 'PUBLIC',
                isCollaborative: false,
                _count: { items: 1, likes: 3 },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/playlists/pl-1') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({
            id: 'pl-1',
            ownerId: 'u-1',
            title: 'Updated Mix',
            description: 'Chill CC tracks',
            coverUrl: '/uploads/covers/midnight.png',
            visibility: 'PUBLIC',
            isCollaborative: false,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/playlists/pl-1')) {
        return new Response(
          JSON.stringify({
            id: 'pl-1',
            ownerId: 'u-1',
            title: 'Midnight Mix',
            description: 'Chill CC tracks',
            coverUrl: '/uploads/covers/midnight.png',
            visibility: 'PUBLIC',
            isCollaborative: false,
            likedByMe: true,
            items: [],
            _count: { items: 0, likes: 3 },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/playlists']}>
        <App />
      </MemoryRouter>,
    );

    const listCover = await screen.findByRole('img', { name: /Midnight Mix/i });
    expect(listCover).toHaveAttribute('src', '/uploads/covers/midnight.png');
    unmount();

    render(
      <MemoryRouter initialEntries={['/playlists/pl-1']}>
        <App />
      </MemoryRouter>,
    );

    const detailCover = await screen.findByRole('img', { name: /Midnight Mix/i });
    expect(detailCover).toHaveAttribute('src', '/uploads/covers/midnight.png');
    expect(screen.getByRole('button', { name: /^Liked$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Details/i }));
    const editTitleInput = screen.getByLabelText(/Edit playlist title/i);
    fireEvent.change(editTitleInput, { target: { value: 'Updated Mix' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/playlists/pl-1'),
        expect.objectContaining({ method: 'PATCH' }),
      );
    });
  });

  it('supports Escape close and focus restoration on the mobile navigation drawer', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-1',
        email: 'demo@example.com',
        username: 'demo_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Demo User',
        avatarUrl: null,
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            featuredTracks: [],
            trendingTracks: [],
            categories: [],
            publicPlaylists: [],
            publicRooms: [],
          }),
          { status: 200 },
        ),
      ),
    );

    render(
      <MemoryRouter initialEntries={['/discover']}>
        <App />
      </MemoryRouter>,
    );

    const openBtn = await screen.findByRole('button', { name: /Open menu/i });
    fireEvent.click(openBtn);

    const dialog = await screen.findByRole('dialog', { name: /Mobile navigation/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const closeBtn = screen.getByRole('button', { name: /Close menu/i });
    await waitFor(() => expect(closeBtn).toHaveFocus());

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Mobile navigation/i })).not.toBeInTheDocument();
      expect(openBtn).toHaveFocus();
    });
  });

  it('displays error toast cleanly when Settings Resend Email rejects', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-1',
        email: 'demo@example.com',
        username: 'demo_user',
        globalRole: 'USER',
        emailVerified: false,
        mfaEnabled: false,
        displayName: 'Demo User',
        avatarUrl: null,
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/auth/verify-email/resend')) {
          return new Response(JSON.stringify({ message: 'Too many authentication attempts. Please try again later.' }), {
            status: 429,
          });
        }
        if (url.includes('/auth/sessions')) {
          return new Response(JSON.stringify({ sessions: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>,
    );

    const resendBtn = await screen.findByRole('button', { name: /Resend Email/i });
    fireEvent.click(resendBtn);
    expect(await screen.findByText(/Too many authentication attempts/i)).toBeInTheDocument();
  });

  it('maps non-JSON HTTP error payloads cleanly to ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html><body>503 Service Unavailable</body></html>', { status: 503 })),
    );

    await expect(apiRequest('/health/ready', { skipAuth: true })).rejects.toMatchObject({
      name: 'Error',
      status: 503,
      code: 'REQUEST_FAILED',
      message: 'Request failed (503)',
    });
    expect(ApiError).toBeDefined();
  });
});
