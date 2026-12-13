import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Clock,
  Compass,
  Disc3,
  ExternalLink,
  History,
  ListPlus,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../core/api/client';
import { type MediaTrack, usePlayerStore } from '../../core/store/usePlayerStore';
import { useAuthStore } from '../../core/store/useAuthStore';
import { EmptyState, ErrorBanner, InlineProgress, LoadingSkeleton } from '../../shared/components/UIPrimitives';
import { warmYouTubeIframeApi } from '../../shared/components/YouTubeEmbedPlayer';

interface PublicPlaylistSummary {
  id: string;
  title: string;
  description?: string | null;
  visibility: string;
  owner?: { username: string; profile?: { displayName?: string | null } | null };
  _count?: { items: number; likes: number };
}

interface RoomSummary {
  id: string;
  title: string;
  mode: 'MUSIC' | 'WATCH_TOGETHER' | 'MIXED';
  visibility: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  inviteCode: string;
  host?: { username: string; profile?: { displayName?: string | null } | null };
  _count?: { participants: number };
}

interface ProviderStatus {
  provider: string;
  configured: boolean;
  syncPermitted: boolean;
  playbackMode: string;
  notice: string;
}

interface UserPlaylistOption {
  id: string;
  title: string;
  _count?: { items: number };
}

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function useSaveToPlaylist() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [playlists, setPlaylists] = useState<UserPlaylistOption[]>([]);
  const [modalTrack, setModalTrack] = useState<MediaTrack | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const openSaveModal = async (track: MediaTrack) => {
    setModalTrack(track);
    try {
      const res = await apiRequest<{ playlists: UserPlaylistOption[] }>('/playlists');
      setPlaylists(res.playlists);
    } catch {
      pushToast('error', 'Failed to load your playlists.');
    }
  };

  const addToPlaylist = async (playlistId: string) => {
    if (!modalTrack) return;
    setSavingId(playlistId);
    try {
      await apiRequest(`/playlists/${playlistId}/items`, {
        method: 'POST',
        body: JSON.stringify({ mediaRefId: modalTrack.id }),
      });
      pushToast('success', `Added "${modalTrack.title}" to playlist`);
      setModalTrack(null);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not add track to playlist.');
    } finally {
      setSavingId(null);
    }
  };

  const modal = modalTrack ? (
    <div
      className="ss-modal-backdrop"
      role="dialog"
      aria-modal="true"
    >
      <div className="ss-modal-card">
        <h3 className="text-base font-bold">Add to Playlist</h3>
        <p className="mt-1 truncate text-xs text-[var(--color-muted)]">
          {modalTrack.title} — {modalTrack.artistName}
        </p>
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {playlists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] p-4 text-center text-xs text-[var(--color-muted)]">
              You have no playlists yet.{' '}
              <Link to="/playlists" className="text-[var(--color-secondary)] underline" onClick={() => setModalTrack(null)}>
                Create one first
              </Link>
              .
            </div>
          ) : (
            playlists.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={savingId === p.id}
                onClick={() => addToPlaylist(p.id)}
                className="ss-card-interactive flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm"
              >
                <span className="truncate font-medium">{p.title}</span>
                <span className="text-xs text-[var(--color-muted)]">{savingId === p.id ? 'Adding...' : `${p._count?.items ?? 0} tracks`}</span>
              </button>
            ))
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setModalTrack(null)}
            className="ss-btn ss-btn-secondary min-h-8 px-4 py-1.5 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { openSaveModal, modal };
}

function TrackCard({
  track,
  onPlay,
  onAddQueue,
  onSavePlaylist,
}: {
  track: MediaTrack;
  onPlay: (t: MediaTrack) => void;
  onAddQueue: (t: MediaTrack) => void;
  onSavePlaylist: (t: MediaTrack) => void;
}) {
  return (
    <div className="ss-card-interactive group flex flex-col justify-between p-4">
      <div>
        <div className="ss-artwork-frame mb-3 flex aspect-video items-center justify-center">
          {track.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
          ) : (
            <Disc3 className="h-10 w-10 text-[var(--color-primary)] opacity-75" />
          )}
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={`Play ${track.title}`}
            className="ss-play-fab absolute bottom-2 right-2 h-10 w-10"
          >
            <Play className="ml-0.5 h-4 w-4" />
          </button>
          <span className="ss-badge ss-badge-live absolute left-2 top-2 bg-[rgba(8,11,24,0.82)] backdrop-blur-xs">
            {track.provider}
          </span>
        </div>

        <Link to={`/tracks/${track.id}`} className="block truncate text-sm font-semibold hover:text-[var(--color-secondary)]">
          {track.title}
        </Link>
        <Link
          to={`/artists/${encodeURIComponent(track.artistExternalId || track.artistName)}`}
          className="mt-0.5 block truncate text-xs text-[var(--color-muted)] hover:text-[var(--color-text)]"
        >
          {track.artistName}
        </Link>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-2.5 text-xs text-[var(--color-muted)]">
        <span className="truncate font-mono">
          {track.provider === 'YOUTUBE'
            ? `ID: ${track.externalId} • ${formatMs(track.durationMs)}`
            : `${track.category ?? track.mediaType} • ${formatMs(track.durationMs)}`}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Add to queue"
            onClick={() => onAddQueue(track)}
            className="rounded-lg p-1.5 hover:bg-[rgba(139,92,246,0.16)] hover:text-[var(--color-text)]"
          >
            <ListPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Save to playlist"
            onClick={() => onSavePlaylist(track)}
            className="rounded-lg p-1.5 hover:bg-[rgba(6,182,212,0.16)] hover:text-[var(--color-text)]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);
  const { playTrack, queue, setQueue } = usePlayerStore();
  const { openSaveModal, modal } = useSaveToPlaylist();

  const [recommendations, setRecommendations] = useState<MediaTrack[]>([]);
  const [seededGenres, setSeededGenres] = useState<string[]>([]);
  const [trending, setTrending] = useState<MediaTrack[]>([]);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [friendRooms, setFriendRooms] = useState<RoomSummary[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const home = await apiRequest<{
        homeBundle?: boolean;
        tracks?: MediaTrack[];
        seededFromGenres?: string[];
        trendingTracks?: MediaTrack[];
        publicRooms?: RoomSummary[];
        friendRooms?: RoomSummary[];
        providers?: ProviderStatus[];
      }>('/discover/home').catch(() => null);

      if (home?.homeBundle) {
        setRecommendations(home.tracks ?? []);
        setSeededGenres(home.seededFromGenres ?? []);
        setTrending((home.trendingTracks ?? []).slice(0, 6));
        setPublicRooms(home.publicRooms ?? []);
        setFriendRooms(home.friendRooms ?? []);
        setProviders(home.providers ?? []);
        return;
      }

      const [recRes, trendRes, pubRoomsRes, frRoomsRes, intRes] = await Promise.all([
        apiRequest<{ tracks: MediaTrack[]; seededFromGenres: string[] }>('/discover/recommendations'),
        apiRequest<{ trendingTracks: MediaTrack[] }>('/discover/trending'),
        apiRequest<{ rooms: RoomSummary[] }>('/discover/rooms/public'),
        apiRequest<{ rooms: RoomSummary[] }>('/discover/rooms/friends'),
        apiRequest<{ providers: ProviderStatus[] }>('/integrations/status'),
      ]);
      setRecommendations(recRes.tracks);
      setSeededGenres(recRes.seededFromGenres);
      setTrending(trendRes.trendingTracks.slice(0, 6));
      setPublicRooms(pubRoomsRes.rooms);
      setFriendRooms(frRoomsRes.rooms);
      setProviders(intRes.providers);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard());
  }, [loadDashboard]);

  const handlePlay = (track: MediaTrack, list: MediaTrack[]) => {
    playTrack(track, list);
    void apiRequest('/integrations/record-play', {
      method: 'POST',
      body: JSON.stringify({ mediaRefId: track.id }),
    }).catch(() => undefined);
  };

  const handleQueue = (track: MediaTrack) => {
    setQueue(queue.some((t) => t.id === track.id) ? queue : [...queue, track]);
    pushToast('info', `Queued "${track.title}"`);
  };

  if (loading) return <LoadingSkeleton rows={3} label="Loading personalized studio..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadDashboard} />;

  return (
    <div className="space-y-8">
      <section className="ss-hero-panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <span className="ss-badge ss-badge-accent">
            <Sparkles className="h-3.5 w-3.5" /> Personalized Studio
          </span>
          <h1 className="mt-2 text-2xl font-bold">Welcome back, {user?.displayName ?? user?.username}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {seededGenres.length > 0
              ? `Tuned to your favorite genres: ${seededGenres.join(', ')}`
              : 'Explore cleared Creative Commons & YouTube music and host synchronized listening rooms.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/rooms/new" className="ss-btn ss-btn-primary">
            <Radio className="h-4 w-4" /> Host a Room
          </Link>
          <Link to="/rooms/join" className="ss-btn ss-btn-secondary">
            Join by Code
          </Link>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Live Listening &amp; Watch Rooms</h2>
          <Link to="/rooms/join" className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
            Join with invite code →
          </Link>
        </div>
        {friendRooms.length === 0 && publicRooms.length === 0 ? (
          <EmptyState
            title="No active rooms right now"
            description="Launch a synchronized audio or video room and share the invite link with friends."
            action={
              <Link to="/rooms/new" className="ss-btn ss-btn-primary text-xs">
                Create Room
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...friendRooms, ...publicRooms].map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="ss-card-interactive flex flex-col justify-between p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="ss-badge ss-badge-sync">
                      {room.mode} • {room.visibility === 'FRIENDS_ONLY' ? 'Friends' : 'Public'}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-[var(--color-muted)]">
                      <Users className="h-3.5 w-3.5" /> {room._count?.participants ?? 1}
                    </span>
                  </div>
                  <h3 className="mt-2.5 truncate text-base font-semibold">{room.title}</h3>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    Hosted by {room.host?.profile?.displayName ?? room.host?.username ?? 'Host'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-[var(--color-secondary)]">
                  <span className="font-mono">Code: {room.inviteCode}</span>
                  <span>Enter Room →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Recommended For You</h2>
          <Link to="/discover" className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
            Browse full catalog →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recommendations.slice(0, 6).map((t) => (
            <TrackCard
              key={t.id}
              track={t}
              onPlay={(item) => handlePlay(item, recommendations)}
              onAddQueue={handleQueue}
              onSavePlaylist={openSaveModal}
            />
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold">Trending CC &amp; Jamendo Tracks</h2>
          <div className="space-y-2.5">
            {trending.map((t, idx) => (
              <div
                key={t.id}
                className="ss-subcard ss-subcard-hover flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 text-center font-mono text-xs text-[var(--color-muted)]">{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => handlePlay(t, trending)}
                    className="ss-play-fab flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  >
                    <Play className="ml-0.5 h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0">
                    <Link to={`/tracks/${t.id}`} className="block truncate text-sm font-medium hover:text-[var(--color-secondary)]">
                      {t.title}
                    </Link>
                    <span className="block truncate text-xs text-[var(--color-muted)]">
                      {t.artistName} • {t.provider}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs text-[var(--color-muted)]">{formatMs(t.durationMs)}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-4 text-lg font-bold">Provider Sync Policies</h2>
          <div className="ss-surface space-y-2.5 p-4 text-xs">
            {providers.map((p) => (
              <div key={p.provider} className="ss-subcard p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--color-text)]">{p.provider}</span>
                  <span
                    className={`ss-badge ${
                      p.syncPermitted ? 'ss-badge-success' : 'ss-badge-warning'
                    }`}
                  >
                    {p.syncPermitted ? 'Sync Allowed' : 'Policy Restricted'}
                  </span>
                </div>
                <p className="mt-1.5 text-[var(--color-muted)]">{p.notice}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      {modal}
    </div>
  );
}

export function DiscoverPage() {
  const { playTrack, queue, setQueue } = usePlayerStore();
  const pushToast = useAuthStore((s) => s.pushToast);
  const { openSaveModal, modal } = useSaveToPlaylist();

  const [featured, setFeatured] = useState<MediaTrack[]>([]);
  const [trending, setTrending] = useState<MediaTrack[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [publicPlaylists, setPublicPlaylists] = useState<PublicPlaylistSummary[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<MediaTrack[]>([]);
  const [ytMode, setYtMode] = useState<'live' | 'mock' | null>(null);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        featuredTracks: MediaTrack[];
        trendingTracks: MediaTrack[];
        categories: string[];
        publicPlaylists: PublicPlaylistSummary[];
      }>('/discover/trending');
      setFeatured(res.featuredTracks);
      setTrending(res.trendingTracks);
      setCategories(res.categories);
      setPublicPlaylists(res.publicPlaylists);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load discovery feed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    warmYouTubeIframeApi();
    void Promise.resolve().then(() => load());
  }, [load]);

  const searchYouTubeMusic = useCallback(async (qValue: string) => {
    const clean = qValue.trim();
    if (!clean) {
      setYtResults([]);
      setYtMode(null);
      setYtError(null);
      return;
    }
    setYtLoading(true);
    setYtError(null);
    try {
      const res = await apiRequest<{ mode: 'live' | 'mock'; items: MediaTrack[] }>(
        `/discover/youtube/search?q=${encodeURIComponent(clean)}&limit=6`,
      );
      setYtResults(res.items);
      setYtMode(res.mode);
    } catch (err) {
      setYtError(err instanceof ApiError ? err.message : 'Unable to search YouTube Music.');
    } finally {
      setYtLoading(false);
    }
  }, []);

  useEffect(() => {
    const clean = ytQuery.trim();
    if (!clean) {
      void Promise.resolve().then(() => {
        setYtResults([]);
        setYtMode(null);
        setYtError(null);
      });
      return;
    }
    const timer = window.setTimeout(() => {
      void searchYouTubeMusic(clean);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [ytQuery, searchYouTubeMusic]);

  const filteredTracks =
    selectedCategory === 'ALL' ? trending : trending.filter((t) => t.category === selectedCategory);

  const handlePlay = (track: MediaTrack) => {
    playTrack(track, filteredTracks);
    void apiRequest('/integrations/record-play', {
      method: 'POST',
      body: JSON.stringify({ mediaRefId: track.id }),
    }).catch(() => undefined);
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Compass className="h-6 w-6 text-[var(--color-primary)]" /> Discover Music &amp; Curated Picks
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Browse Creative Commons releases, community playlists, and Jamendo-compatible tracks.
          </p>
        </div>
        <Link to="/search" className="ss-btn ss-btn-secondary text-xs">
          Advanced Search
        </Link>
      </div>

      {/* YouTube Music Discovery Bar */}
      <section className="ss-yt-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Video className="h-4 w-4 text-[var(--color-highlight)]" /> YouTube Music Discovery
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Search official YouTube tracks by title or artist, play via embedded YouTube player, save to playlists, or queue in rooms.
            </p>
          </div>
          {ytMode && (
            <span className={`ss-badge uppercase ${ytMode === 'live' ? 'ss-badge-sync' : 'ss-badge-accent'}`}>
              {ytMode === 'live' ? 'Live YouTube Data API v3' : 'Mock Mode (Backend Key Unset)'}
            </span>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void searchYouTubeMusic(ytQuery);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-muted)]" />
            <input
              type="search"
              aria-label="Search YouTube music"
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              placeholder="Search YouTube by song title or artist..."
              className="ss-input py-2 pl-9 pr-3"
            />
          </div>
          <button type="submit" className="ss-btn ss-btn-highlight shrink-0">
            Search YouTube
          </button>
        </form>
        {ytError && <ErrorBanner message={ytError} onRetry={() => void searchYouTubeMusic(ytQuery)} />}
        {ytLoading ? (
          <InlineProgress label="Searching YouTube catalog..." />
        ) : ytResults.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ytResults.map((t) => (
              <TrackCard
                key={t.id}
                track={t}
                onPlay={(item) => playTrack(item, ytResults)}
                onAddQueue={(item) => {
                  setQueue(queue.some((q) => q.id === item.id) ? queue : [...queue, item]);
                  pushToast('info', `Queued "${item.title}"`);
                }}
                onSavePlaylist={openSaveModal}
              />
            ))}
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`ss-chip ${selectedCategory === 'ALL' ? 'ss-chip-active' : ''}`}
        >
          All Genres
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`ss-chip ${selectedCategory === cat ? 'ss-chip-active' : ''}`}
          >
            {cat}
          </button>
        ))}
      </div>

      {featured.length > 0 && selectedCategory === 'ALL' && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Featured Selection</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((t) => (
              <TrackCard
                key={t.id}
                track={t}
                onPlay={handlePlay}
                onAddQueue={(item) => {
                  setQueue(queue.some((q) => q.id === item.id) ? queue : [...queue, item]);
                  pushToast('info', `Queued "${item.title}"`);
                }}
                onSavePlaylist={openSaveModal}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">
          {selectedCategory === 'ALL' ? 'All Trending Tracks & Videos' : `${selectedCategory} Releases`}
        </h2>
        {filteredTracks.length === 0 ? (
          <EmptyState title="No items in this genre" description="Select All Genres or use Search to explore more." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTracks.map((t) => (
              <TrackCard
                key={t.id}
                track={t}
                onPlay={handlePlay}
                onAddQueue={(item) => {
                  setQueue(queue.some((q) => q.id === item.id) ? queue : [...queue, item]);
                  pushToast('info', `Queued "${item.title}"`);
                }}
                onSavePlaylist={openSaveModal}
              />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Public Community Playlists</h2>
        {publicPlaylists.length === 0 ? (
          <EmptyState title="No public playlists yet" description="Create a public playlist to showcase your favorite CC tracks." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {publicPlaylists.map((p) => (
              <Link
                key={p.id}
                to={`/playlists/${p.id}`}
                className="ss-card-interactive p-4"
              >
                <p className="truncate font-semibold">{p.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--color-muted)]">{p.description || 'Community curated playlist'}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-[var(--color-muted)]">
                  <span>by {p.owner?.profile?.displayName ?? p.owner?.username ?? 'User'}</span>
                  <span>
                    {p._count?.items ?? 0} tracks • {p._count?.likes ?? 0} likes
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
      {modal}
    </div>
  );
}

interface SearchHistoryEntry {
  id: string;
  query: string;
  mediaType: string;
  createdAt: string;
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [type, setType] = useState<'ALL' | 'TRACK' | 'VIDEO' | 'ARTIST' | 'PLAYLIST'>('ALL');
  const [provider, setProvider] = useState('');

  const [results, setResults] = useState<{
    tracks: MediaTrack[];
    videos: MediaTrack[];
    artists: Array<{ artistExternalId: string; artistName: string; trackCount: number; artworkUrl: string | null }>;
    playlists: PublicPlaylistSummary[];
  }>({ tracks: [], videos: [], artists: [], playlists: [] });
  const [ytMode, setYtMode] = useState<'live' | 'mock' | null>(null);
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSearchDoneRef = React.useRef(false);

  const { playTrack, queue, setQueue } = usePlayerStore();
  const pushToast = useAuthStore((s) => s.pushToast);
  const { openSaveModal, modal } = useSaveToPlaylist();

  const fetchHistory = useCallback(async () => {
    try {
      const res = await apiRequest<{ entries: SearchHistoryEntry[] }>('/discover/history');
      setHistory(res.entries);
    } catch {
      // Non-fatal
    }
  }, []);

  const runSearch = useCallback(
    async (qValue: string, tValue: string, pValue: string) => {
      await Promise.resolve();
      setLoading(true);
      setError(null);
      try {
        if (pValue === 'YOUTUBE' && qValue.trim()) {
          const ytRes = await apiRequest<{ mode: 'live' | 'mock'; items: MediaTrack[] }>(
            `/discover/youtube/search?q=${encodeURIComponent(qValue.trim())}&limit=12`,
          );
          setYtMode(ytRes.mode);
          setResults({ tracks: [], videos: ytRes.items, artists: [], playlists: [] });
          return;
        }
        setYtMode(null);
        const qs = new URLSearchParams();
        if (qValue.trim()) qs.set('q', qValue.trim());
        qs.set('type', tValue);
        if (pValue) qs.set('provider', pValue);
        const res = await apiRequest<typeof results>(`/discover/search?${qs.toString()}`);
        setResults(res);
        void fetchHistory();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Search failed.');
      } finally {
        setLoading(false);
      }
    },
    [fetchHistory],
  );

  useEffect(() => {
    void Promise.resolve().then(() => {
      initialSearchDoneRef.current = true;
      void fetchHistory();
      void runSearch(initialQ, type, provider);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initialSearchDoneRef.current) return;
    const timer = window.setTimeout(() => {
      void runSearch(query, type, provider);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query, type, provider, runSearch]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(query.trim() ? { q: query.trim() } : {});
    void runSearch(query, type, provider);
  };

  const clearHistory = async () => {
    try {
      await apiRequest('/discover/history', { method: 'DELETE' });
      setHistory([]);
      pushToast('info', 'Search history cleared.');
    } catch {
      pushToast('error', 'Failed to clear search history.');
    }
  };

  const allMedia = [...results.tracks, ...results.videos];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Search Catalog</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Find tracks, watch-together videos, artists, and public playlists.</p>
      </div>

      <form onSubmit={onSubmit} className="ss-surface grid gap-3 p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--color-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Keywords, artist, genre, or playlist title..."
            className="ss-input py-2.5 pl-9 pr-3"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          aria-label="Filter by media type"
          className="ss-select sm:col-span-2"
        >
          <option value="ALL">All Types</option>
          <option value="TRACK">Tracks</option>
          <option value="VIDEO">Videos</option>
          <option value="ARTIST">Artists</option>
          <option value="PLAYLIST">Playlists</option>
        </select>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          aria-label="Filter by provider"
          className="ss-select sm:col-span-2"
        >
          <option value="">All Providers</option>
          <option value="YOUTUBE">YouTube Music</option>
          <option value="SAMPLE_CC">SAMPLE_CC</option>
          <option value="JAMENDO">JAMENDO</option>
        </select>
        <button type="submit" className="ss-btn ss-btn-primary sm:col-span-2">
          Search
        </button>
      </form>

      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="flex items-center gap-1 text-[var(--color-muted)]">
            <History className="h-3.5 w-3.5" /> Recent:
          </span>
          {history.slice(0, 8).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                setQuery(entry.query);
                void runSearch(entry.query, type, provider);
              }}
              className="ss-pill"
            >
              {entry.query}
            </button>
          ))}
          <button type="button" onClick={clearHistory} className="ml-auto font-semibold text-[var(--color-danger)] hover:underline">
            Clear history
          </button>
        </div>
      )}

      {ytMode && (
        <div className="ss-yt-panel flex items-center justify-between px-3.5 py-2.5 text-xs">
          <span className="font-medium">
            YouTube Music Discovery ({ytMode === 'live' ? 'Live YouTube Data API v3' : 'Mock mode — configure a backend YouTube API key for live results'})
          </span>
        </div>
      )}
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : allMedia.length === 0 && results.artists.length === 0 && results.playlists.length === 0 ? (
        <EmptyState title="No matching results" description="Try another keyword, broaden type filters, or clear provider filters." />
      ) : (
        <div className="space-y-8">
          {allMedia.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Tracks &amp; Videos ({allMedia.length})</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {allMedia.map((t) => (
                  <TrackCard
                    key={t.id}
                    track={t}
                    onPlay={(item) => playTrack(item, allMedia)}
                    onAddQueue={(item) => {
                      setQueue(queue.some((q) => q.id === item.id) ? queue : [...queue, item]);
                      pushToast('info', `Queued "${item.title}"`);
                    }}
                    onSavePlaylist={openSaveModal}
                  />
                ))}
              </div>
            </section>
          )}

          {results.artists.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Artists ({results.artists.length})</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {results.artists.map((a) => (
                  <Link
                    key={a.artistExternalId}
                    to={`/artists/${encodeURIComponent(a.artistExternalId)}`}
                    className="ss-card-interactive flex items-center gap-3 p-3.5"
                  >
                    <div className="ss-avatar h-11 w-11 shrink-0 text-base">
                      {a.artistName[0]?.toUpperCase() ?? 'A'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{a.artistName}</p>
                      <p className="text-xs text-[var(--color-muted)]">{a.trackCount} catalog items</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.playlists.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Playlists ({results.playlists.length})</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.playlists.map((p) => (
                  <Link
                    key={p.id}
                    to={`/playlists/${p.id}`}
                    className="ss-card-interactive p-4"
                  >
                    <p className="truncate font-semibold">{p.title}</p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {p._count?.items ?? 0} tracks • by {p.owner?.profile?.displayName ?? p.owner?.username ?? 'User'}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      {modal}
    </div>
  );
}

export function ArtistDetailsPage() {
  const { artistId = '' } = useParams<{ artistId: string }>();
  const { playTrack, queue, setQueue } = usePlayerStore();
  const pushToast = useAuthStore((s) => s.pushToast);
  const { openSaveModal, modal } = useSaveToPlaylist();

  const [artist, setArtist] = useState<{
    artistExternalId: string;
    artistName: string;
    artworkUrl: string | null;
    tracks: MediaTrack[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<NonNullable<typeof artist>>(`/discover/artists/${encodeURIComponent(artistId)}`);
        if (active) setArtist(res);
      } catch (err) {
        if (active) setError(err instanceof ApiError ? err.message : 'Artist not found.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [artistId]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !artist) return <ErrorBanner message={error ?? 'Artist not found'} />;

  return (
    <div className="space-y-6">
      <div className="ss-hero-panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <div className="ss-art-thumb h-20 w-20 text-2xl font-bold text-[var(--color-primary)]">
            {artist.artworkUrl ? (
              <img src={artist.artworkUrl} alt={artist.artistName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              artist.artistName[0]?.toUpperCase()
            )}
          </div>
          <div>
            <span className="ss-badge">Catalog Artist</span>
            <h1 className="mt-2 text-2xl font-bold">{artist.artistName}</h1>
            <p className="text-xs text-[var(--color-muted)]">{artist.tracks.length} cleared media releases</p>
          </div>
        </div>
        {artist.tracks.length > 0 && (
          <button
            type="button"
            onClick={() => playTrack(artist.tracks[0]!, artist.tracks)}
            className="ss-btn ss-btn-primary text-sm"
          >
            <Play className="h-4 w-4" /> Play All Releases
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {artist.tracks.map((t) => (
          <TrackCard
            key={t.id}
            track={t}
            onPlay={(item) => playTrack(item, artist.tracks)}
            onAddQueue={(item) => {
              setQueue(queue.some((q) => q.id === item.id) ? queue : [...queue, item]);
              pushToast('info', `Queued "${item.title}"`);
            }}
            onSavePlaylist={openSaveModal}
          />
        ))}
      </div>
      {modal}
    </div>
  );
}

export function TrackDetailsPage() {
  const { trackId = '' } = useParams<{ trackId: string }>();
  const navigate = useNavigate();
  const { playTrack, queue, setQueue } = usePlayerStore();
  const pushToast = useAuthStore((s) => s.pushToast);
  const { openSaveModal, modal } = useSaveToPlaylist();

  const [track, setTrack] = useState<MediaTrack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<MediaTrack>(`/discover/tracks/${trackId}`);
        if (active) setTrack(res);
      } catch (err) {
        if (active) setError(err instanceof ApiError ? err.message : 'Track not found.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [trackId]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !track) return <ErrorBanner message={error ?? 'Media item not found'} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="ss-hero-panel grid gap-6 p-6 sm:grid-cols-3">
        <div className="ss-artwork-frame flex aspect-square items-center justify-center">
          {track.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.title} className="h-full w-full object-cover" />
          ) : track.mediaType === 'VIDEO' ? (
            <Video className="h-12 w-12 text-[var(--color-secondary)]" />
          ) : (
            <Disc3 className="h-12 w-12 text-[var(--color-primary)]" />
          )}
        </div>

        <div className="flex flex-col justify-between sm:col-span-2">
          <div>
            <span className="ss-badge">
              {track.provider} • {track.mediaType}
            </span>
            <h1 className="mt-2.5 text-2xl font-bold">{track.title}</h1>
            <Link
              to={`/artists/${encodeURIComponent(track.artistExternalId || track.artistName)}`}
              className="mt-1 inline-block text-sm font-semibold text-[var(--color-secondary)] hover:underline"
            >
              {track.artistName}
            </Link>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--color-muted)]">
              {track.albumTitle && <span>Album: {track.albumTitle}</span>}
              {track.category && <span>Genre: {track.category}</span>}
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {formatMs(track.durationMs)}
              </span>
            </div>
            {track.licenseInfo && (
              <p className="ss-subcard mt-3 px-3 py-2 text-xs text-[var(--color-muted)]">
                License: {track.licenseInfo}
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => playTrack(track)}
              className="ss-btn ss-btn-primary text-xs"
            >
              <Play className="h-4 w-4" /> Play Now
            </button>
            <button
              type="button"
              onClick={() => {
                setQueue(queue.some((q) => q.id === track.id) ? queue : [...queue, track]);
                pushToast('info', `Queued "${track.title}"`);
              }}
              className="ss-btn ss-btn-secondary text-xs"
            >
              <ListPlus className="h-4 w-4" /> Add to Queue
            </button>
            <button
              type="button"
              onClick={() => openSaveModal(track)}
              className="ss-btn ss-btn-secondary text-xs"
            >
              <Plus className="h-4 w-4" /> Save to Playlist
            </button>
            <button
              type="button"
              onClick={() => navigate(`/rooms/new?mediaRefId=${track.id}&mode=${track.mediaType === 'VIDEO' ? 'WATCH_TOGETHER' : 'MUSIC'}`)}
              className="ss-btn ss-badge-success text-xs font-semibold"
            >
              <Radio className="h-4 w-4" /> Start Sync Room
            </button>
            {track.externalUrl && (
              <a
                href={track.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="ss-btn ss-btn-secondary text-xs"
              >
                Source <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
      {modal}
    </div>
  );
}

export function FullPlayerPage() {
  const {
    currentTrack,
    queue,
    isPlaying,
    positionMs,
    durationMs,
    volume,
    muted,
    shuffle,
    repeat,
    autoplayBlocked,
    errorMessage,
    playTrack,
    setQueue,
    setIsPlaying,
    requestSeek,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleRepeat,
    nextTrack,
    prevTrack,
  } = usePlayerStore();

  if (!currentTrack) {
    return (
      <EmptyState
        title="No media currently loaded"
        description="Start playing any Creative Commons track or Jamendo release from Discover or Playlists."
        action={
          <Link to="/discover" className="ss-btn ss-btn-primary text-xs">
            Explore Catalog
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="ss-hero-panel p-5 sm:p-6 lg:col-span-7">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <div className="ss-artwork-frame flex aspect-square w-full max-w-xs items-center justify-center rounded-3xl">
            {currentTrack.artworkUrl ? (
              <img src={currentTrack.artworkUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
            ) : (
              <Disc3 className={`h-20 w-20 text-[var(--color-primary)] ${isPlaying ? 'animate-spin motion-reduce:animate-none' : ''}`} style={{ animationDuration: '9s' }} />
            )}
          </div>

          <h1 className="mt-6 text-xl font-bold">{currentTrack.title}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {currentTrack.artistName} • {currentTrack.provider}
          </p>

          {autoplayBlocked && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
              Browser autoplay policy paused audio. Click Play to resume.
            </div>
          )}
          {errorMessage && <div className="mt-4 w-full"><ErrorBanner message={errorMessage} /></div>}

          <div className="mt-6 w-full">
            <input
              type="range"
              aria-label="Seek position"
              min={0}
              max={Math.max(durationMs, 1000)}
              value={Math.min(positionMs, Math.max(durationMs, 1000))}
              onChange={(e) => requestSeek(Number(e.target.value))}
              className="ss-range w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-xs text-[var(--color-muted)]">
              <span>{formatMs(positionMs)}</span>
              <span>{formatMs(durationMs)}</span>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`rounded-lg p-2 ${shuffle ? 'text-[var(--color-secondary)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button type="button" onClick={prevTrack} aria-label="Previous track" className="ss-btn ss-btn-ghost p-2">
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="ss-play-fab h-12 w-12"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </button>
            <button type="button" onClick={nextTrack} aria-label="Next track" className="ss-btn ss-btn-ghost p-2">
              <SkipForward className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleRepeat}
              aria-label="Toggle repeat"
              className={`rounded-lg p-2 ${repeat ? 'text-[var(--color-secondary)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 flex w-48 items-center gap-2">
            <button type="button" onClick={toggleMute} aria-label="Toggle mute" className="text-[var(--color-muted)] hover:text-[var(--color-text)]">
              {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="ss-range w-full"
            />
          </div>
        </div>
      </div>

      <div className="ss-surface p-5 sm:p-6 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">Up Next Queue ({queue.length})</h2>
          {queue.length > 1 && (
            <button
              type="button"
              onClick={() => setQueue([currentTrack])}
              className="text-xs font-semibold text-[var(--color-danger)] hover:underline"
            >
              Clear Upcoming
            </button>
          )}
        </div>
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {queue.map((item) => {
            const active = item.id === currentTrack.id;
            return (
              <div
                key={item.id}
                className={`ss-subcard flex items-center justify-between gap-2 px-3 py-2.5 text-sm ${
                  active ? 'border-[var(--color-border-strong)] bg-[rgba(139,92,246,0.12)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => playTrack(item, queue)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-medium text-[var(--color-text)]">{item.title}</p>
                  <p className="truncate text-xs text-[var(--color-muted)]">{item.artistName}</p>
                </button>
                {!active && (
                  <button
                    type="button"
                    aria-label={`Remove ${item.title} from queue`}
                    onClick={() => setQueue(queue.filter((q) => q.id !== item.id))}
                    className="ss-btn ss-btn-ghost min-h-8 p-1.5 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
