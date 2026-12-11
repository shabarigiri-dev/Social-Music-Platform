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
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <h3 className="text-base font-bold">Add to Playlist</h3>
        <p className="mt-1 truncate text-xs text-slate-400">
          {modalTrack.title} — {modalTrack.artistName}
        </p>
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {playlists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
              You have no playlists yet.{' '}
              <Link to="/playlists" className="text-indigo-400 underline" onClick={() => setModalTrack(null)}>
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
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-left text-sm transition hover:border-indigo-500/50 hover:bg-slate-800"
              >
                <span className="truncate font-medium">{p.title}</span>
                <span className="text-xs text-slate-400">{savingId === p.id ? 'Adding...' : `${p._count?.items ?? 0} tracks`}</span>
              </button>
            ))
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setModalTrack(null)}
            className="rounded-xl border border-slate-700 px-4 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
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
    <div className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-indigo-500/40 hover:bg-slate-900">
      <div>
        <div className="relative mb-3 flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-slate-950">
          {track.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.title} className="h-full w-full object-cover" />
          ) : (
            <Disc3 className="h-10 w-10 text-indigo-400/70" />
          )}
          <button
            type="button"
            onClick={() => onPlay(track)}
            aria-label={`Play ${track.title}`}
            className="absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500 text-white shadow-lg transition hover:scale-105 hover:bg-indigo-400"
          >
            <Play className="ml-0.5 h-4 w-4" />
          </button>
          <span className="absolute left-2 top-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
            {track.provider}
          </span>
        </div>

        <Link to={`/tracks/${track.id}`} className="block truncate text-sm font-semibold text-white hover:text-indigo-300">
          {track.title}
        </Link>
        <Link
          to={`/artists/${encodeURIComponent(track.artistExternalId || track.artistName)}`}
          className="mt-0.5 block truncate text-xs text-slate-400 hover:text-slate-200"
        >
          {track.artistName}
        </Link>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
        <span className="truncate">
          {track.provider === 'YOUTUBE'
            ? `ID: ${track.externalId} • ${formatMs(track.durationMs)}`
            : `${track.category ?? track.mediaType} • ${formatMs(track.durationMs)}`}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Add to queue"
            onClick={() => onAddQueue(track)}
            className="rounded-lg p-1.5 hover:bg-slate-800 hover:text-white"
          >
            <ListPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Save to playlist"
            onClick={() => onSavePlaylist(track)}
            className="rounded-lg p-1.5 hover:bg-slate-800 hover:text-white"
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

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorBanner message={error} onRetry={loadDashboard} />;

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-900 p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" /> Personalized Studio
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">Welcome back, {user?.displayName ?? user?.username}</h1>
          <p className="mt-1 text-sm text-slate-300">
            {seededGenres.length > 0
              ? `Tuned to your favorite genres: ${seededGenres.join(', ')}`
              : 'Explore cleared Creative Commons music and host synchronized listening rooms.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/rooms/new"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400"
          >
            <Radio className="h-4 w-4" /> Host a Room
          </Link>
          <Link
            to="/rooms/join"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Join by Code
          </Link>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Live Listening &amp; Watch Rooms</h2>
          <Link to="/rooms/join" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
            Join with invite code →
          </Link>
        </div>
        {friendRooms.length === 0 && publicRooms.length === 0 ? (
          <EmptyState
            title="No active rooms right now"
            description="Launch a synchronized audio or video room and share the invite link with friends."
            action={
              <Link to="/rooms/new" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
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
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-indigo-500/50"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {room.mode} • {room.visibility === 'FRIENDS_ONLY' ? 'Friends' : 'Public'}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      <Users className="h-3.5 w-3.5" /> {room._count?.participants ?? 1}
                    </span>
                  </div>
                  <h3 className="mt-2.5 truncate text-base font-semibold text-white">{room.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Hosted by {room.host?.profile?.displayName ?? room.host?.username ?? 'Host'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-indigo-300">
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
          <Link to="/discover" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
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
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 text-center font-mono text-xs text-slate-500">{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => handlePlay(t, trending)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500 hover:text-white"
                  >
                    <Play className="ml-0.5 h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0">
                    <Link to={`/tracks/${t.id}`} className="block truncate text-sm font-medium hover:text-indigo-300">
                      {t.title}
                    </Link>
                    <span className="block truncate text-xs text-slate-400">
                      {t.artistName} • {t.provider}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs text-slate-400">{formatMs(t.durationMs)}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-4 text-lg font-bold">Provider Sync Policies</h2>
          <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-xs">
            {providers.map((p) => (
              <div key={p.provider} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{p.provider}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      p.syncPermitted ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {p.syncPermitted ? 'Sync Allowed' : 'Policy Restricted'}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">{p.notice}</p>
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
            <Compass className="h-6 w-6 text-indigo-400" /> Discover Music &amp; Curated Picks
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse Creative Commons releases, community playlists, and Jamendo-compatible tracks.
          </p>
        </div>
        <Link to="/search" className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-800">
          Advanced Search
        </Link>
      </div>

      {/* YouTube Music Discovery Bar */}
      <section className="rounded-2xl border border-rose-500/25 bg-slate-900/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Video className="h-4 w-4 text-rose-400" /> YouTube Music Discovery
            </h2>
            <p className="text-xs text-slate-400">
              Search official YouTube tracks by title or artist, play via embedded YouTube player, save to playlists, or queue in rooms.
            </p>
          </div>
          {ytMode && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                ytMode === 'live' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {ytMode === 'live' ? 'Live YouTube Data API v3' : 'Mock Mode (Backend Key Unset)'}
            </span>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void searchYouTubeMusic(ytQuery);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search YouTube music"
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              placeholder="Search YouTube by song title or artist..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white focus:border-rose-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Search YouTube
          </button>
        </form>
        {ytError && <ErrorBanner message={ytError} onRetry={() => void searchYouTubeMusic(ytQuery)} />}
        {ytLoading ? (
          <LoadingSkeleton rows={2} />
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
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            selectedCategory === 'ALL' ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          All Genres
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCategory === cat ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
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
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-indigo-500/40"
              >
                <p className="truncate font-semibold text-white">{p.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description || 'Community curated playlist'}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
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
        <p className="mt-1 text-sm text-slate-400">Find tracks, watch-together videos, artists, and public playlists.</p>
      </div>

      <form onSubmit={onSubmit} className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Keywords, artist, genre, or playlist title..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          aria-label="Filter by media type"
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white sm:col-span-2"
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
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white sm:col-span-2"
        >
          <option value="">All Providers</option>
          <option value="YOUTUBE">YouTube Music</option>
          <option value="SAMPLE_CC">SAMPLE_CC</option>
          <option value="JAMENDO">JAMENDO</option>
        </select>
        <button
          type="submit"
          className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 sm:col-span-2"
        >
          Search
        </button>
      </form>

      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="flex items-center gap-1 text-slate-400">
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
              className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-slate-300 hover:border-indigo-500/40"
            >
              {entry.query}
            </button>
          ))}
          <button type="button" onClick={clearHistory} className="ml-auto text-rose-400 hover:underline">
            Clear history
          </button>
        </div>
      )}

      {ytMode && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          <span>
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
                    className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 hover:border-indigo-500/40"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 font-bold text-indigo-300">
                      {a.artistName[0]?.toUpperCase() ?? 'A'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{a.artistName}</p>
                      <p className="text-xs text-slate-400">{a.trackCount} catalog items</p>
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
                    className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 hover:border-indigo-500/40"
                  >
                    <p className="truncate font-semibold">{p.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-indigo-500/15 text-2xl font-bold text-indigo-300">
            {artist.artworkUrl ? (
              <img src={artist.artworkUrl} alt={artist.artistName} className="h-full w-full object-cover" />
            ) : (
              artist.artistName[0]?.toUpperCase()
            )}
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Catalog Artist</span>
            <h1 className="text-2xl font-bold">{artist.artistName}</h1>
            <p className="text-xs text-slate-400">{artist.tracks.length} cleared media releases</p>
          </div>
        </div>
        {artist.tracks.length > 0 && (
          <button
            type="button"
            onClick={() => playTrack(artist.tracks[0]!, artist.tracks)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400"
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
      <div className="grid gap-6 rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:grid-cols-3">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
          {track.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.title} className="h-full w-full object-cover" />
          ) : track.mediaType === 'VIDEO' ? (
            <Video className="h-12 w-12 text-indigo-400" />
          ) : (
            <Disc3 className="h-12 w-12 text-indigo-400" />
          )}
        </div>

        <div className="flex flex-col justify-between sm:col-span-2">
          <div>
            <span className="inline-block rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              {track.provider} • {track.mediaType}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-white">{track.title}</h1>
            <Link
              to={`/artists/${encodeURIComponent(track.artistExternalId || track.artistName)}`}
              className="mt-1 inline-block text-sm font-medium text-indigo-400 hover:underline"
            >
              {track.artistName}
            </Link>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-400">
              {track.albumTitle && <span>Album: {track.albumTitle}</span>}
              {track.category && <span>Genre: {track.category}</span>}
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {formatMs(track.durationMs)}
              </span>
            </div>
            {track.licenseInfo && (
              <p className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                License: {track.licenseInfo}
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => playTrack(track)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
            >
              <Play className="h-4 w-4" /> Play Now
            </button>
            <button
              type="button"
              onClick={() => {
                setQueue(queue.some((q) => q.id === track.id) ? queue : [...queue, track]);
                pushToast('info', `Queued "${track.title}"`);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800"
            >
              <ListPlus className="h-4 w-4" /> Add to Queue
            </button>
            <button
              type="button"
              onClick={() => openSaveModal(track)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" /> Save to Playlist
            </button>
            <button
              type="button"
              onClick={() => navigate(`/rooms/new?mediaRefId=${track.id}&mode=${track.mediaType === 'VIDEO' ? 'WATCH_TOGETHER' : 'MUSIC'}`)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <Radio className="h-4 w-4" /> Start Sync Room
            </button>
            {track.externalUrl && (
              <a
                href={track.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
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
          <Link to="/discover" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
            Explore Catalog
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 lg:col-span-7">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <div className="flex aspect-square w-full max-w-xs items-center justify-center overflow-hidden rounded-3xl bg-slate-950 shadow-2xl">
            {currentTrack.artworkUrl ? (
              <img src={currentTrack.artworkUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
            ) : (
              <Disc3 className={`h-20 w-20 text-indigo-400 ${isPlaying ? 'animate-spin motion-reduce:animate-none' : ''}`} style={{ animationDuration: '9s' }} />
            )}
          </div>

          <h1 className="mt-6 text-xl font-bold text-white">{currentTrack.title}</h1>
          <p className="mt-1 text-sm text-slate-400">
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
              className="w-full accent-indigo-500"
            />
            <div className="mt-1 flex justify-between font-mono text-xs text-slate-400">
              <span>{formatMs(positionMs)}</span>
              <span>{formatMs(durationMs)}</span>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`rounded-lg p-2 ${shuffle ? 'text-indigo-400' : 'text-slate-400 hover:text-white'}`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button type="button" onClick={prevTrack} aria-label="Previous track" className="rounded-lg p-2 text-slate-200 hover:bg-slate-800">
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500 text-white shadow-lg hover:bg-indigo-400"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </button>
            <button type="button" onClick={nextTrack} aria-label="Next track" className="rounded-lg p-2 text-slate-200 hover:bg-slate-800">
              <SkipForward className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleRepeat}
              aria-label="Toggle repeat"
              className={`rounded-lg p-2 ${repeat ? 'text-indigo-400' : 'text-slate-400 hover:text-white'}`}
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 flex w-48 items-center gap-2">
            <button type="button" onClick={toggleMute} aria-label="Toggle mute" className="text-slate-400 hover:text-white">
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
              className="w-full accent-indigo-500"
            />
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">Up Next Queue ({queue.length})</h2>
          {queue.length > 1 && (
            <button
              type="button"
              onClick={() => setQueue([currentTrack])}
              className="text-xs text-rose-400 hover:underline"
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
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                  active ? 'border-indigo-500/50 bg-indigo-500/10' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => playTrack(item, queue)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-medium text-white">{item.title}</p>
                  <p className="truncate text-xs text-slate-400">{item.artistName}</p>
                </button>
                {!active && (
                  <button
                    type="button"
                    aria-label={`Remove ${item.title} from queue`}
                    onClick={() => setQueue(queue.filter((q) => q.id !== item.id))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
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
