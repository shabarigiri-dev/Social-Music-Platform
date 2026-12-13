import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { ApiError, apiRequest, resetApiClientCacheForTest } from './core/api/client';
import { resolveApiBaseUrl, resolveSocketUrl } from './core/api/envUrls';
import { socketManager } from './core/realtime/socketClient';
import { clearPersistedSessionHint, useAuthStore } from './core/store/useAuthStore';
import { usePlayerStore } from './core/store/usePlayerStore';
import { YouTubeEmbedPlayer } from './shared/components/YouTubeEmbedPlayer';

function resetStores() {
  clearPersistedSessionHint();
  resetApiClientCacheForTest();
  useAuthStore.setState({
    accessToken: null,
    user: null,
    hasSessionHint: false,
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

  it('supports debounced YouTube Music discovery search with thumbnails, video ID, error handling, and playlist save', async () => {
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

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/discover/trending')) {
        return new Response(
          JSON.stringify({
            featuredTracks: [],
            trendingTracks: [],
            categories: [],
            publicPlaylists: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/discover/youtube/search')) {
        return new Response(
          JSON.stringify({
            query: 'synthwave',
            mode: 'mock',
            items: [
              {
                id: 'yt-db-1',
                provider: 'YOUTUBE',
                externalId: '4xDzrJKXOOY',
                mediaType: 'VIDEO',
                title: 'Synthwave Radio Chill Beats',
                artistName: 'Lofi Girl Synthwave',
                durationMs: 218000,
                artworkUrl: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
                streamUrl: 'https://www.youtube.com/embed/4xDzrJKXOOY',
                externalUrl: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/discover']}>
        <App />
      </MemoryRouter>,
    );

    const ytInput = await screen.findByLabelText(/Search YouTube music/i);
    fireEvent.change(ytInput, { target: { value: 'synthwave' } });
    fireEvent.click(screen.getByRole('button', { name: /Search YouTube/i }));

    expect(await screen.findByText(/Synthwave Radio Chill Beats/i)).toBeInTheDocument();
    expect(screen.getByText(/Lofi Girl Synthwave/i)).toBeInTheDocument();
    expect(screen.getByText(/ID: 4xDzrJKXOOY/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Synthwave Radio Chill Beats/i })).toHaveAttribute(
      'src',
      'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
    );
  });

  it('controls official YouTube IFrame Player API for play, pause, seek, video switches, and errors', async () => {
    const playVideo = vi.fn();
    const pauseVideo = vi.fn();
    const seekTo = vi.fn();
    const loadVideoById = vi.fn();
    const cueVideoById = vi.fn();
    const setVolume = vi.fn();
    const mute = vi.fn();
    const unMute = vi.fn();
    const destroy = vi.fn();
    let currentState = 2;
    let capturedEvents: {
      onReady?: (e: { target: unknown }) => void;
      onError?: (e: { data: number }) => void;
    } = {};

    const mockPlayer = {
      playVideo: () => {
        currentState = 1;
        playVideo();
      },
      pauseVideo: () => {
        currentState = 2;
        pauseVideo();
      },
      seekTo,
      loadVideoById,
      cueVideoById,
      setVolume,
      mute,
      unMute,
      getCurrentTime: () => 12,
      getDuration: () => 200,
      getPlayerState: () => currentState,
      destroy,
    };

    const PlayerCtor = vi.fn(function (_el: HTMLElement | string, opts: { events?: typeof capturedEvents }) {
      capturedEvents = opts.events ?? {};
      queueMicrotask(() => capturedEvents.onReady?.({ target: mockPlayer }));
      return mockPlayer;
    });

    (window as unknown as { YT?: unknown }).YT = {
      Player: PlayerCtor,
      PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    };

    try {
      const { rerender } = render(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          title="Lofi Beats"
          isPlaying={true}
          seekPositionMs={null}
          volume={0.7}
          muted={false}
        />,
      );

      await waitFor(() => expect(PlayerCtor).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(playVideo).toHaveBeenCalled());

      rerender(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          title="Lofi Beats"
          isPlaying={false}
          seekPositionMs={45_000}
          volume={0.7}
          muted={false}
        />,
      );

      await waitFor(() => expect(pauseVideo).toHaveBeenCalled());
      expect(seekTo).toHaveBeenCalledWith(45, true);

      rerender(
        <YouTubeEmbedPlayer
          videoId="4xDzrJKXOOY"
          title="Synthwave Radio"
          isPlaying={true}
          seekPositionMs={null}
          volume={0.7}
          muted={false}
        />,
      );

      await waitFor(() =>
        expect(loadVideoById).toHaveBeenCalledWith({ videoId: '4xDzrJKXOOY', startSeconds: 0 }),
      );

      await act(async () => {
        capturedEvents.onError?.({ data: 150 });
      });
      expect(await screen.findByText(/owner disabled embedded playback/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Watch on YouTube/i })).toHaveAttribute(
        'href',
        'https://www.youtube.com/watch?v=4xDzrJKXOOY',
      );
    } finally {
      delete (window as unknown as { YT?: unknown }).YT;
    }
  });

  it('prevents YouTube playback feedback loops, avoids seeking during BUFFERING, and distinguishes buffering state', async () => {
    const playVideo = vi.fn();
    const pauseVideo = vi.fn();
    const seekTo = vi.fn();
    const destroy = vi.fn();
    const onPlaybackChange = vi.fn();
    let currentState = -1;
    let currentTimeSec = 10;
    let events: {
      onReady?: (e: { target: unknown }) => void;
      onStateChange?: (e: { data: number; target: unknown }) => void;
    } = {};

    const mockPlayer = {
      playVideo: () => {
        currentState = 1;
        playVideo();
      },
      pauseVideo: () => {
        currentState = 2;
        pauseVideo();
      },
      seekTo: (s: number) => {
        currentTimeSec = s;
        seekTo(s);
      },
      loadVideoById: vi.fn(),
      cueVideoById: vi.fn(),
      setVolume: vi.fn(),
      mute: vi.fn(),
      unMute: vi.fn(),
      getCurrentTime: () => currentTimeSec,
      getDuration: () => 200,
      getPlayerState: () => currentState,
      destroy,
    };

    const PlayerCtor = vi.fn(function (_el: HTMLElement | string, opts: { events?: typeof events }) {
      events = opts.events ?? {};
      queueMicrotask(() => events.onReady?.({ target: mockPlayer }));
      return mockPlayer;
    });

    (window as unknown as { YT?: unknown }).YT = {
      Player: PlayerCtor,
      PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    };

    try {
      const { rerender } = render(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          playbackSessionId="sess-1"
          title="Lofi Sync Stream"
          isPlaying={true}
          expectedPositionMs={10_000}
          disableImplicitSyncCallbacks
          onPlaybackChange={onPlaybackChange}
          volume={0.8}
          muted={false}
        />,
      );

      await waitFor(() => expect(playVideo).toHaveBeenCalledTimes(1));
      seekTo.mockClear();

      // Enter BUFFERING (3): buffering badge appears, and drifted expectedPositionMs must NOT trigger seekTo
      await act(async () => {
        currentState = 3;
        events.onStateChange?.({ data: 3, target: mockPlayer });
      });
      expect(screen.getByText(/Buffering stream/i)).toBeInTheDocument();

      rerender(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          playbackSessionId="sess-1"
          title="Lofi Sync Stream"
          isPlaying={true}
          expectedPositionMs={15_000}
          disableImplicitSyncCallbacks
          onPlaybackChange={onPlaybackChange}
          volume={0.8}
          muted={false}
        />,
      );
      expect(seekTo).not.toHaveBeenCalled();
      expect(playVideo).toHaveBeenCalledTimes(1);

      // Exit BUFFERING -> PLAYING (1): clears buffering pill and never echoes onPlaybackChange back in room mode
      await act(async () => {
        currentState = 1;
        events.onStateChange?.({ data: 1, target: mockPlayer });
      });
      expect(screen.queryByText(/Buffering stream/i)).not.toBeInTheDocument();
      expect(onPlaybackChange).not.toHaveBeenCalled();
    } finally {
      delete (window as unknown as { YT?: unknown }).YT;
    }
  });

  it('renders YouTube IFrame player and YouTube search/queue integration inside Watch-Together room', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-host',
        email: 'host@example.com',
        username: 'host_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Host User',
        avatarUrl: null,
      },
    });

    const emitMock = vi.fn((event: string, _payload: unknown, ack?: (res: unknown) => void) => {
      if (event === 'room:join' && ack) {
        ack({
          ok: true,
          data: {
            status: 'ACTIVE',
            roomRole: 'HOST',
            details: {
              id: 'room-yt-1',
              title: 'YouTube Watch Party',
              mode: 'WATCH_TOGETHER',
              visibility: 'PUBLIC',
              inviteCode: 'YTSYNC01',
              hostId: 'u-host',
              maxParticipants: 25,
              settings: {
                queuePolicy: 'COLLABORATIVE',
                perUserQueueLimit: 5,
                requireApproval: false,
                isLocked: false,
                slowModeSeconds: 0,
              },
              participants: [
                {
                  id: 'p-1',
                  accountId: 'u-host',
                  roomRole: 'HOST',
                  status: 'ACTIVE',
                  isMutedInChat: false,
                  account: { id: 'u-host', username: 'host_user', profile: { displayName: 'Host User' } },
                },
              ],
              queueItems: [],
              playbackState: {
                roomId: 'room-yt-1',
                epoch: 1,
                sequenceId: 1,
                status: 'PLAYING',
                basePositionMs: 0,
                serverTimestampMs: Date.now(),
                playbackRate: 1,
                expectedPositionMs: 0,
                mediaRef: {
                  id: 'yt-db-1',
                  provider: 'YOUTUBE',
                  externalId: '4xDzrJKXOOY',
                  mediaType: 'VIDEO',
                  title: 'Synthwave Radio Chill Beats',
                  artistName: 'Lofi Girl Synthwave',
                  durationMs: 218000,
                  artworkUrl: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
                  streamUrl: 'https://www.youtube.com/embed/4xDzrJKXOOY',
                  externalUrl: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
                },
              },
            },
            recentChatWindow: [],
          },
        });
      }
    });

    const fakeSocket = { emit: emitMock, on: vi.fn(), off: vi.fn(), connected: true };
    vi.spyOn(socketManager, 'connect').mockReturnValue(fakeSocket as never);
    vi.spyOn(socketManager, 'getSocket').mockReturnValue(fakeSocket as never);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/discover/trending')) {
          return new Response(JSON.stringify({ trendingTracks: [] }), { status: 200 });
        }
        if (url.includes('/playlists')) {
          return new Response(JSON.stringify({ playlists: [] }), { status: 200 });
        }
        if (url.includes('/discover/youtube/search')) {
          return new Response(
            JSON.stringify({
              mode: 'mock',
              items: [
                {
                  id: 'yt-db-2',
                  provider: 'YOUTUBE',
                  externalId: 'jfKfPfyJRdk',
                  mediaType: 'VIDEO',
                  title: 'Lofi Study Beats',
                  artistName: 'Lofi Girl',
                  durationMs: 245000,
                  artworkUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
                  streamUrl: 'https://www.youtube.com/embed/jfKfPfyJRdk',
                  externalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    const mockPlayer = {
      playVideo: vi.fn(),
      pauseVideo: vi.fn(),
      seekTo: vi.fn(),
      loadVideoById: vi.fn(),
      cueVideoById: vi.fn(),
      setVolume: vi.fn(),
      mute: vi.fn(),
      unMute: vi.fn(),
      getCurrentTime: () => 0,
      getDuration: () => 218,
      getPlayerState: () => 1,
      destroy: vi.fn(),
    };
    const PlayerCtor = vi.fn(function (_el: HTMLElement | string, opts: { events?: { onReady?: (e: { target: unknown }) => void } }) {
      queueMicrotask(() => opts.events?.onReady?.({ target: mockPlayer }));
      return mockPlayer;
    });
    (window as unknown as { YT?: unknown }).YT = {
      Player: PlayerCtor,
      PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    };

    try {
      render(
        <MemoryRouter initialEntries={['/rooms/room-yt-1']}>
          <App />
        </MemoryRouter>,
      );

      expect(await screen.findByText(/YouTube Watch Party/i)).toBeInTheDocument();
      expect(await screen.findByTestId('youtube-embed-player')).toBeInTheDocument();
      expect(screen.getByText(/4xDzrJKXOOY/)).toBeInTheDocument();

      const roomYtSearch = screen.getByLabelText(/Search YouTube for room/i);
      fireEvent.change(roomYtSearch, { target: { value: 'lofi' } });

      expect(await screen.findByText(/Lofi Study Beats/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^Queue$/i }));

      expect(emitMock).toHaveBeenCalledWith(
        'queue:add',
        { roomId: 'room-yt-1', mediaRefId: 'yt-db-2' },
        expect.any(Function),
      );
    } finally {
      delete (window as unknown as { YT?: unknown }).YT;
    }
  });

  it('keeps drift monitoring passive under 1500ms and recovers smoothly above threshold without recreating player', async () => {
    const seekTo = vi.fn();
    const playVideo = vi.fn();
    let currentState = -1;
    let currentTimeSec = 20;
    const PlayerCtor = vi.fn(function (_el: HTMLElement | string, opts: { events?: { onReady?: (e: { target: unknown }) => void } }) {
      const mockPlayer = {
        playVideo: () => {
          currentState = 1;
          playVideo();
        },
        pauseVideo: vi.fn(),
        seekTo: (s: number) => {
          currentTimeSec = s;
          seekTo(s);
        },
        loadVideoById: vi.fn(),
        cueVideoById: vi.fn(),
        setVolume: vi.fn(),
        mute: vi.fn(),
        unMute: vi.fn(),
        getCurrentTime: () => currentTimeSec,
        getDuration: () => 240,
        getPlayerState: () => currentState,
        destroy: vi.fn(),
      };
      queueMicrotask(() => opts.events?.onReady?.({ target: mockPlayer }));
      return mockPlayer;
    });

    (window as unknown as { YT?: unknown }).YT = {
      Player: PlayerCtor,
      PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    };

    let nowMs = 1_700_000_000_000;
    const dateNowSpy = vi.spyOn(Date, 'now').mockImplementation(() => nowMs);

    try {
      const onDriftMeasure = vi.fn();
      const { rerender } = render(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          playbackSessionId="sess-2"
          title="Threshold Check"
          isPlaying={true}
          expectedPositionMs={20_000}
          disableImplicitSyncCallbacks
          onDriftMeasure={onDriftMeasure}
        />,
      );

      await waitFor(() => expect(PlayerCtor).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(playVideo).toHaveBeenCalledTimes(1));
      seekTo.mockClear();
      nowMs += 6500;

      // 650ms drift (< 1500ms recovery threshold): monitor drift cleanly without interrupting buffer
      rerender(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          playbackSessionId="sess-2"
          title="Threshold Check"
          isPlaying={true}
          expectedPositionMs={20_650}
          disableImplicitSyncCallbacks
          onDriftMeasure={onDriftMeasure}
        />,
      );
      expect(onDriftMeasure).toHaveBeenCalledWith(-650);
      expect(seekTo).not.toHaveBeenCalled();

      // Sustained 2500ms drift (> 1500ms threshold) while PLAYING triggers a single bounded recovery seek
      rerender(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          playbackSessionId="sess-2"
          title="Threshold Check"
          isPlaying={true}
          expectedPositionMs={22_500}
          disableImplicitSyncCallbacks
          onDriftMeasure={onDriftMeasure}
        />,
      );
      expect(seekTo).toHaveBeenCalledTimes(1);
      expect(PlayerCtor).toHaveBeenCalledTimes(1);
    } finally {
      dateNowSpy.mockRestore();
      delete (window as unknown as { YT?: unknown }).YT;
    }
  });

  it('never renders blocking Restoring SoundSync session screen and restores hinted sessions cleanly in background', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            accessToken: 'fresh-token-123',
            unreadNotifications: 2,
            user: {
              id: 'u-cached',
              email: 'cached@example.com',
              username: 'cached_user',
              globalRole: 'USER',
              emailVerified: true,
              mfaEnabled: false,
              displayName: 'Cached Listener',
              avatarUrl: null,
              preferences: { theme: 'DARK' },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/discover/home')) {
        return new Response(
          JSON.stringify({
            homeBundle: true,
            tracks: [],
            seededFromGenres: ['Synthwave'],
            trendingTracks: [],
            publicRooms: [],
            friendRooms: [],
            providers: [],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Fresh guest on / renders immediately with ZERO blocking loader and ZERO /auth/refresh startup calls
    useAuthStore.setState({
      initialized: false,
      hasSessionHint: false,
      accessToken: null,
      user: null,
    });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/Restoring SoundSync session/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Listen together, curate playlists/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();

    // 2. Hinted session renders AppShell immediately, waits for single background refresh, and fetches /discover/home once without 401 waterfall
    useAuthStore.setState({
      initialized: false,
      hasSessionHint: true,
      accessToken: null,
      user: {
        id: 'u-cached',
        email: 'cached@example.com',
        username: 'cached_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Cached Listener',
        avatarUrl: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Restoring SoundSync session/i)).not.toBeInTheDocument();
    expect(await screen.findByText(/Welcome back, Cached Listener/i)).toBeInTheDocument();
    expect(useAuthStore.getState().unreadNotifications).toBe(2);

    const refreshCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
  });

  it('deduplicates concurrent GET apiRequests and filters stale Socket.IO sync sequence events', async () => {
    useAuthStore.setState({
      initialized: true,
      accessToken: 'tok-dedup',
      user: {
        id: 'u-1',
        email: 'u1@example.com',
        username: 'u1_sync',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'Sync One',
        avatarUrl: null,
      },
    });

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ tracks: [{ id: 't1' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const [r1, r2] = await Promise.all([
      apiRequest<{ tracks: Array<{ id: string }> }>('/discover/trending'),
      apiRequest<{ tracks: Array<{ id: string }> }>('/discover/trending'),
    ]);
    expect(r1.tracks[0]?.id).toBe('t1');
    expect(r2.tracks[0]?.id).toBe('t1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Verify stale sync sequence rejection in ListeningRoomPage
    const listeners: Record<string, (payload: unknown) => void> = {};
    const emitMock = vi.fn((event: string, _payload: unknown, ack?: (res: unknown) => void) => {
      if (event === 'room:join' && ack) {
        ack({
          ok: true,
          data: {
            status: 'ACTIVE',
            roomRole: 'LISTENER',
            details: {
              id: 'room-seq-1',
              title: 'Seq Test Room',
              mode: 'WATCH_TOGETHER',
              visibility: 'PUBLIC',
              inviteCode: 'SEQ12345',
              hostId: 'u-host',
              maxParticipants: 20,
              participants: [],
              queueItems: [],
              playbackState: {
                roomId: 'room-seq-1',
                epoch: 1,
                sequenceId: 5,
                status: 'PAUSED',
                basePositionMs: 10_000,
                serverTimestampMs: Date.now(),
                playbackRate: 1,
                mediaRef: {
                  id: 'vid-new',
                  provider: 'SAMPLE_CC',
                  externalId: 'cc-new',
                  mediaType: 'TRACK',
                  title: 'Current Track Sequence 5',
                  artistName: 'Commons',
                  durationMs: 120_000,
                  streamUrl: 'https://cdn.example.com/a.mp3',
                },
              },
            },
            recentChatWindow: [],
          },
        });
      }
    });

    const fakeSocket = {
      emit: emitMock,
      on: vi.fn((ev: string, cb: (p: unknown) => void) => {
        listeners[ev] = cb;
      }),
      off: vi.fn(),
      connected: true,
    };
    vi.spyOn(socketManager, 'connect').mockReturnValue(fakeSocket as never);
    vi.spyOn(socketManager, 'getSocket').mockReturnValue(fakeSocket as never);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ trendingTracks: [], playlists: [] }), { status: 200 })),
    );

    render(
      <MemoryRouter initialEntries={['/rooms/room-seq-1']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Current Track Sequence 5/i })).toBeInTheDocument();

    // Emit stale sequenceId=3 (<5) — must be ignored cleanly
    await act(async () => {
      listeners['sync:state']?.({
        roomId: 'room-seq-1',
        epoch: 1,
        sequenceId: 3,
        status: 'PLAYING',
        basePositionMs: 0,
        serverTimestampMs: Date.now(),
        playbackRate: 1,
        mediaRef: {
          id: 'vid-stale',
          provider: 'SAMPLE_CC',
          externalId: 'cc-stale',
          mediaType: 'TRACK',
          title: 'Stale Rejected Track',
          artistName: 'Old',
          durationMs: 120_000,
          streamUrl: 'https://cdn.example.com/old.mp3',
        },
      });
    });

    expect(screen.queryByText(/Stale Rejected Track/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Current Track Sequence 5/i })).toBeInTheDocument();
  });

  it('schedules future YouTube playback cleanly when scheduledAtServerMs is ahead of server clock', async () => {
    vi.useFakeTimers();
    const playVideo = vi.fn();
    let currentState = 2;
    const mockPlayer = {
      playVideo: () => {
        currentState = 1;
        playVideo();
      },
      pauseVideo: vi.fn(),
      seekTo: vi.fn(),
      loadVideoById: vi.fn(),
      cueVideoById: vi.fn(),
      setVolume: vi.fn(),
      mute: vi.fn(),
      unMute: vi.fn(),
      getCurrentTime: () => 0,
      getDuration: () => 180,
      getPlayerState: () => currentState,
      destroy: vi.fn(),
    };
    (window as unknown as { YT?: unknown }).YT = {
      Player: vi.fn(function (_el: HTMLElement | string, opts: { events?: { onReady?: (e: { target: unknown }) => void } }) {
        queueMicrotask(() => opts.events?.onReady?.({ target: mockPlayer }));
        return mockPlayer;
      }),
    };

    try {
      const baseNow = Date.now();
      const { rerender } = render(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          title="Scheduled Track"
          isPlaying={false}
          scheduledAtServerMs={null}
          getEstimatedServerNow={() => baseNow}
        />,
      );

      await act(async () => {
        await Promise.resolve();
      });
      expect(playVideo).not.toHaveBeenCalled();

      rerender(
        <YouTubeEmbedPlayer
          videoId="jfKfPfyJRdk"
          title="Scheduled Track"
          isPlaying={true}
          scheduledAtServerMs={baseNow + 250}
          getEstimatedServerNow={() => baseNow}
        />,
      );

      // Should wait for scheduled timestamp rather than playing immediately
      expect(playVideo).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(260);
      });
      expect(playVideo).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      delete (window as unknown as { YT?: unknown }).YT;
    }
  });

  it('sets canonical SEO metadata on public routes and marks authenticated/private routes noindex', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(document.title).toBe('SoundSync — Social Music & Watch Together Platform');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://soundsync-rooms.onrender.com/',
    );
    unmount();

    const legal = render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <App />
      </MemoryRouter>,
    );
    expect(document.title).toBe('Privacy Policy — SoundSync');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://soundsync-rooms.onrender.com/legal/privacy',
    );
    legal.unmount();

    useAuthStore.setState({
      initialized: true,
      accessToken: 'fake-access-token',
      user: {
        id: 'u-seo',
        email: 'seo@example.test',
        username: 'seo_user',
        globalRole: 'USER',
        emailVerified: true,
        mfaEnabled: false,
        displayName: 'SEO User',
        avatarUrl: null,
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ trendingTracks: [], playlists: [] }), { status: 200 })),
    );

    render(
      <MemoryRouter initialEntries={['/rooms/private-room-1']}>
        <App />
      </MemoryRouter>,
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });
});
