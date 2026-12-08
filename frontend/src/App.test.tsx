import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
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
});
