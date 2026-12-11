import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Ban,
  Check,
  Copy,
  Crown,
  Disc3,
  ExternalLink,
  Flag,
  Link2,
  ListPlus,
  Lock,
  LogOut,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Shield,
  SkipForward,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Video,
  VolumeX,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../core/api/client';
import { useAuthStore } from '../../core/store/useAuthStore';
import { type MediaTrack, usePlayerStore } from '../../core/store/usePlayerStore';
import { socketManager } from '../../core/realtime/socketClient';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';
import { YouTubeEmbedPlayer } from '../../shared/components/YouTubeEmbedPlayer';

interface RoomParticipant {
  id: string;
  accountId: string;
  roomRole: 'HOST' | 'CO_HOST' | 'LISTENER';
  status: 'ACTIVE' | 'PENDING_APPROVAL';
  isMutedInChat: boolean;
  account: { id: string; username: string; profile?: { displayName: string; avatarUrl?: string | null } | null };
}

interface RoomQueueItem {
  id: string;
  position: number;
  status: 'QUEUED' | 'PLAYING';
  mediaRef: MediaTrack;
  addedBy?: { id: string; username: string };
}

interface PlaybackStatePayload {
  roomId: string;
  epoch: number;
  sequenceId: number;
  mediaRef: MediaTrack | null;
  status: 'PLAYING' | 'PAUSED' | 'ENDED';
  basePositionMs: number;
  serverTimestampMs: number;
  playbackRate: number;
  expectedPositionMs?: number;
}

interface RoomDetails {
  id: string;
  title: string;
  description?: string | null;
  mode: 'MUSIC' | 'WATCH_TOGETHER' | 'MIXED';
  visibility: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  inviteCode: string;
  hostId: string;
  hasPasscode?: boolean;
  maxParticipants: number;
  settings?: {
    queuePolicy: 'HOST_ONLY' | 'COLLABORATIVE';
    perUserQueueLimit: number;
    requireApproval: boolean;
    isLocked: boolean;
    slowModeSeconds: number;
  } | null;
  participants: RoomParticipant[];
  queueItems: RoomQueueItem[];
  playedHistory?: Array<{ id: string; playedAt: string; mediaRef: MediaTrack }>;
  playbackState: PlaybackStatePayload;
}

interface ChatMessageItem {
  id: string;
  content: string;
  messageType: 'TEXT' | 'SYSTEM';
  createdAt: string;
  sender?: { id: string; username: string; profile?: { displayName: string; avatarUrl?: string | null } | null } | null;
  replyTo?: { id: string; content: string; sender?: { username: string } | null } | null;
}

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function CreateRoomPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode');
  const initialMediaRefId = searchParams.get('mediaRefId');

  const navigate = useNavigate();
  const pushToast = useAuthStore((s) => s.pushToast);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<'MUSIC' | 'WATCH_TOGETHER' | 'MIXED'>(
    initialMode === 'WATCH_TOGETHER' || initialMode === 'MIXED' ? initialMode : 'MUSIC',
  );
  const [visibility, setVisibility] = useState<'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE'>('PUBLIC');
  const [queuePolicy, setQueuePolicy] = useState<'COLLABORATIVE' | 'HOST_ONLY'>('COLLABORATIVE');
  const [passcode, setPasscode] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(25);
  const [tagsText, setTagsText] = useState('lofi, chill');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const room = await apiRequest<{ id: string }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          mode,
          visibility,
          queuePolicy,
          passcode: passcode.trim() || undefined,
          maxParticipants,
          tags: tags.length > 0 ? tags : undefined,
        }),
      });
      if (initialMediaRefId) {
        await apiRequest(`/rooms/${room.id}/queue`, {
          method: 'POST',
          body: JSON.stringify({ mediaRefId: initialMediaRefId }),
        }).catch(() => undefined);
      }
      pushToast('success', 'Room created! Connecting live stage...');
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Radio className="h-6 w-6 text-indigo-400" /> Create Listening or Watch Room
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Host synchronized Creative Commons audio or video sessions with live chat and queue controls.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
        <div>
          <label htmlFor="room-title" className="block text-xs font-medium text-slate-300">
            Room Title
          </label>
          <input
            id="room-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Friday Synthwave & Chill"
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
          />
        </div>

        <div>
          <label htmlFor="room-desc" className="block text-xs font-medium text-slate-300">
            Description (optional)
          </label>
          <textarea
            id="room-desc"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Curated Creative Commons tracks, open requests welcome."
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-300">Room Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="MUSIC">Music Listening</option>
              <option value="WATCH_TOGETHER">Watch Together</option>
              <option value="MIXED">Mixed Media</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as typeof visibility)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="PUBLIC">Public Directory</option>
              <option value="FRIENDS_ONLY">Friends Only</option>
              <option value="PRIVATE">Private (Invite Link)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Queue Policy</label>
            <select
              value={queuePolicy}
              onChange={(e) => setQueuePolicy(e.target.value as typeof queuePolicy)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="COLLABORATIVE">Collaborative</option>
              <option value="HOST_ONLY">Host &amp; Co-Host Only</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="room-passcode" className="block text-xs font-medium text-slate-300">
              Passcode (optional)
            </label>
            <input
              id="room-passcode"
              type="password"
              minLength={4}
              maxLength={32}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="4+ chars"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="room-max" className="block text-xs font-medium text-slate-300">
              Max Participants
            </label>
            <input
              id="room-max"
              type="number"
              min={2}
              max={200}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="room-tags" className="block text-xs font-medium text-slate-300">
              Tags (comma separated)
            </label>
            <input
              id="room-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
        >
          {submitting ? 'Launching Room...' : 'Launch Room'}
        </button>
      </form>
    </div>
  );
}

export function JoinRoomPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const pushToast = useAuthStore((s) => s.pushToast);

  const [inviteCode, setInviteCode] = useState(code);
  const [passcode, setPasscode] = useState('');
  const [publicRooms, setPublicRooms] = useState<Array<{ id: string; title: string; mode: string; inviteCode: string; _count?: { participants: number } }>>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<{ rooms: typeof publicRooms }>('/discover/rooms/public'),
      apiRequest<{ rooms: typeof publicRooms }>('/discover/rooms/friends'),
    ])
      .then(([pub, fr]) => setPublicRooms([...fr.rooms, ...pub.rooms]))
      .catch(() => undefined)
      .finally(() => setLoadingRooms(false));
  }, []);

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setError(null);
    setJoining(true);
    try {
      const room = await apiRequest<{ id: string }>(`/rooms/by-code/${encodeURIComponent(inviteCode.trim())}`);
      await apiRequest(`/rooms/${room.id}/join-check`, {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCode.trim(),
          passcode: passcode.trim() || undefined,
        }),
      });
      const qs = new URLSearchParams({ code: inviteCode.trim() });
      if (passcode.trim()) qs.set('passcode', passcode.trim());
      pushToast('success', 'Room check passed! Entering room...');
      navigate(`/rooms/${room.id}?${qs.toString()}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to locate or join room with that invite code.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Join a Listening or Watch Room</h1>
        <p className="mt-1 text-sm text-slate-400">Enter a room invite code or hop into any open community room below.</p>
      </div>

      {error && <ErrorBanner message={error} />}

      <form onSubmit={handleJoinByCode} className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="join-code" className="block text-xs font-medium text-slate-300">
              Invite Code
            </label>
            <input
              id="join-code"
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. A1B2C3D4E5"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase text-white"
            />
          </div>
          <div>
            <label htmlFor="join-passcode" className="block text-xs font-medium text-slate-300">
              Room Passcode (if protected)
            </label>
            <input
              id="join-passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={joining}
          className="rounded-xl bg-indigo-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
        >
          {joining ? 'Checking...' : 'Join Room'}
        </button>
      </form>

      <section>
        <h2 className="mb-3 text-lg font-bold">Live Rooms Directory</h2>
        {loadingRooms ? (
          <LoadingSkeleton rows={3} />
        ) : publicRooms.length === 0 ? (
          <EmptyState
            title="No live rooms currently open"
            description="Start your own listening room and invite your friends."
            action={
              <Link to="/rooms/new" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
                Create Room
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {publicRooms.map((r) => (
              <Link
                key={r.id}
                to={`/rooms/${r.id}`}
                className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-4 hover:border-indigo-500/40"
              >
                <div>
                  <p className="font-semibold text-white">{r.title}</p>
                  <p className="text-xs text-slate-400">
                    {r.mode} • Code {r.inviteCode}
                  </p>
                </div>
                <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300">
                  {r._count?.participants ?? 1} listening
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ListeningRoomPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);

  const player = usePlayerStore();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [room, setRoom] = useState<RoomDetails | null>(null);
  const [roomRole, setRoomRole] = useState<'HOST' | 'CO_HOST' | 'LISTENER'>('LISTENER');
  const [playback, setPlayback] = useState<PlaybackStatePayload | null>(null);
  const [joinStatus, setJoinStatus] = useState<'CONNECTING' | 'PENDING_APPROVAL' | 'ACTIVE' | 'ERROR'>('CONNECTING');
  const [error, setError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: number; emoji: string; username: string }>>([]);

  // Media catalog picker + URL embed validation + user playlists
  const [catalogTracks, setCatalogTracks] = useState<MediaTrack[]>([]);
  const [userPlaylists, setUserPlaylists] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [externalUrlInput, setExternalUrlInput] = useState('');
  const [validatedExternal, setValidatedExternal] = useState<MediaTrack | null>(null);
  const [ytSearchQuery, setYtSearchQuery] = useState('');
  const [ytSearchResults, setYtSearchResults] = useState<MediaTrack[]>([]);
  const [ytSearchLoading, setYtSearchLoading] = useState(false);
  const [ytSearchError, setYtSearchError] = useState<string | null>(null);
  const [ytMode, setYtMode] = useState<'live' | 'mock' | null>(null);
  const [roomExpectedPosMs, setRoomExpectedPosMs] = useState(0);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const [passcodePrompt, setPasscodePrompt] = useState(searchParams.get('passcode') ?? '');
  const inviteCodeParam = searchParams.get('code') ?? undefined;

  const isHostOrCohost = roomRole === 'HOST' || roomRole === 'CO_HOST' || room?.hostId === user?.id;

  const syncAudioStoreWithRoom = useCallback(
    (state: PlaybackStatePayload) => {
      setPlayback(state);
      const track = state.mediaRef;
      if (!track) return;

      const expectedMs =
        state.expectedPositionMs ??
        (state.status === 'PLAYING'
          ? state.basePositionMs + Math.max(0, socketManager.getEstimatedServerNow() - state.serverTimestampMs)
          : state.basePositionMs);

      if (track.mediaType === 'VIDEO') {
        player.setRoomSync(roomId, 'SYNCED');
        if (track.provider === 'YOUTUBE') {
          setRoomExpectedPosMs(expectedMs);
          player.setProgress(expectedMs, track.durationMs);
          return;
        }
        const el = videoRef.current;
        if (el) {
          if (Math.abs(el.currentTime * 1000 - expectedMs) > 1500) {
            el.currentTime = expectedMs / 1000;
          }
          if (state.status === 'PLAYING') {
            void el.play().catch(() => player.setAutoplayBlocked(true));
          } else {
            el.pause();
          }
        }
        return;
      }

      const store = usePlayerStore.getState();
      if (store.currentTrack?.id !== track.id) {
        store.playTrack(track);
      }
      store.setRoomSync(roomId, 'SYNCED');
      store.setIsPlaying(state.status === 'PLAYING');
      if (Math.abs(store.positionMs - expectedMs) > 1500) {
        store.requestSeek(expectedMs);
      }
    },
    [player, roomId],
  );

  const performJoin = useCallback(
    (pass?: string) => {
      const socket = socketManager.connect();
      if (!socket) {
        setJoinStatus('ERROR');
        setError('Authentication session required for live room connection.');
        return;
      }

      setJoinStatus('CONNECTING');
      setError(null);
      socket.emit(
        'room:join',
        { roomId, inviteCode: inviteCodeParam, passcode: pass || undefined },
        (ack: {
          ok: boolean;
          message?: string;
          data?: {
            status: 'ACTIVE' | 'PENDING_APPROVAL';
            roomRole?: 'HOST' | 'CO_HOST' | 'LISTENER';
            details?: RoomDetails;
            recentChatWindow?: ChatMessageItem[];
          };
        }) => {
          if (!ack?.ok || !ack.data) {
            setJoinStatus('ERROR');
            setError(ack?.message ?? 'Could not join room.');
            return;
          }
          if (ack.data.status === 'PENDING_APPROVAL') {
            setJoinStatus('PENDING_APPROVAL');
            return;
          }
          setJoinStatus('ACTIVE');
          if (ack.data.roomRole) setRoomRole(ack.data.roomRole);
          if (ack.data.details) {
            setRoom(ack.data.details);
            syncAudioStoreWithRoom(ack.data.details.playbackState);
          }
          if (ack.data.recentChatWindow) {
            setChatMessages(ack.data.recentChatWindow);
          }
        },
      );
    },
    [inviteCodeParam, roomId, syncAudioStoreWithRoom],
  );

  useEffect(() => {
    void apiRequest<{ trendingTracks: MediaTrack[] }>('/discover/trending')
      .then((res) => setCatalogTracks(res.trendingTracks))
      .catch(() => undefined);
    void apiRequest<{ playlists: Array<{ id: string; title: string }> }>('/playlists')
      .then((res) => {
        setUserPlaylists(res.playlists);
        if (res.playlists[0]) setSelectedPlaylistId(res.playlists[0].id);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const clean = ytSearchQuery.trim();
    if (!clean) {
      void Promise.resolve().then(() => {
        setYtSearchResults([]);
        setYtSearchError(null);
        setYtMode(null);
      });
      return;
    }
    const timer = window.setTimeout(() => {
      setYtSearchLoading(true);
      setYtSearchError(null);
      void apiRequest<{ mode: 'live' | 'mock'; items: MediaTrack[] }>(
        `/discover/youtube/search?q=${encodeURIComponent(clean)}&limit=6`,
      )
        .then((res) => {
          setYtSearchResults(res.items);
          setYtMode(res.mode);
        })
        .catch((err) => {
          setYtSearchError(err instanceof ApiError ? err.message : 'YouTube search failed.');
        })
        .finally(() => setYtSearchLoading(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [ytSearchQuery]);

  // Periodic room playback drift correction loop (FR-ROOM-006)
  useEffect(() => {
    if (joinStatus !== 'ACTIVE' || !playback || playback.status !== 'PLAYING' || !playback.mediaRef) {
      return;
    }
    const track = playback.mediaRef;
    if (track.provider === 'VIMEO') {
      return;
    }
    const timer = setInterval(() => {
      const expectedMs =
        playback.basePositionMs +
        Math.max(0, socketManager.getEstimatedServerNow() - playback.serverTimestampMs) *
          (playback.playbackRate || 1);
      if (track.provider === 'YOUTUBE') {
        setRoomExpectedPosMs(expectedMs);
        return;
      }
      if (track.mediaType === 'VIDEO') {
        const el = videoRef.current;
        if (el && Math.abs(el.currentTime * 1000 - expectedMs) > 1500) {
          el.currentTime = expectedMs / 1000;
        }
      } else {
        const store = usePlayerStore.getState();
        if (Math.abs(store.positionMs - expectedMs) > 1500) {
          store.requestSeek(expectedMs);
        }
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [joinStatus, playback]);

  useEffect(() => {
    const socket = socketManager.connect();
    if (!socket) return;

    void Promise.resolve().then(() => performJoin(passcodePrompt));

    const onSyncState = (state: PlaybackStatePayload) => {
      if (state.roomId === roomId) {
        syncAudioStoreWithRoom(state);
      }
    };
    const onRoster = (payload: { roomId: string; hostId: string; participants: RoomParticipant[] }) => {
      if (payload.roomId !== roomId) return;
      setRoom((prev) => (prev ? { ...prev, hostId: payload.hostId, participants: payload.participants } : prev));
      const me = payload.participants.find((p) => p.accountId === user?.id);
      if (me) setRoomRole(me.roomRole);
    };
    const onSettings = (payload: { roomId: string; settings: RoomDetails['settings'] }) => {
      if (payload.roomId !== roomId) return;
      setRoom((prev) => (prev ? { ...prev, settings: payload.settings } : prev));
    };
    const onQueue = (payload: { roomId: string; queueItems: RoomQueueItem[] }) => {
      if (payload.roomId !== roomId) return;
      setRoom((prev) => (prev ? { ...prev, queueItems: payload.queueItems } : prev));
    };
    const onChatMsg = (msg: ChatMessageItem) => {
      setChatMessages((prev) => [...prev.slice(-99), msg]);
    };
    const onChatDeleted = (payload: { roomId: string; messageId: string }) => {
      if (payload.roomId !== roomId) return;
      setChatMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
    };
    const onReaction = (payload: { roomId: string; emoji: string; username: string; sentAt: number }) => {
      if (payload.roomId !== roomId || user?.preferences?.hideFloatingReactions) return;
      const key = payload.sentAt + Math.random();
      setFloatingReactions((prev) => [...prev.slice(-6), { id: key, emoji: payload.emoji, username: payload.username }]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== key));
      }, 2500);
    };
    const onTyping = (payload: { roomId: string; username: string; isTyping: boolean }) => {
      if (payload.roomId !== roomId) return;
      setTypingUsers((prev) =>
        payload.isTyping
          ? Array.from(new Set([...prev, payload.username]))
          : prev.filter((u) => u !== payload.username),
      );
    };
    const onKnockDecision = (payload: { roomId: string; approved: boolean }) => {
      if (payload.roomId !== roomId) return;
      if (payload.approved) {
        void Promise.resolve().then(() => performJoin(passcodePrompt));
      } else {
        setJoinStatus('ERROR');
        setError('Host declined your request to enter this room.');
      }
    };
    const onRoomClosed = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId !== roomId) return;
      player.stop();
      pushToast('info', `Room closed (${payload.reason})`);
      navigate('/dashboard');
    };
    const onHostChanged = (payload: { roomId: string; newHostId: string }) => {
      if (payload.roomId !== roomId) return;
      setRoom((prev) => (prev ? { ...prev, hostId: payload.newHostId } : prev));
      if (payload.newHostId === user?.id) setRoomRole('HOST');
    };
    const onRoomError = (payload: { message: string }) => {
      pushToast('error', payload.message);
    };
    const onSocketDisconnect = () => {
      player.setRoomSync(roomId, 'RESYNCING');
    };
    const onSocketReconnect = () => {
      void Promise.resolve().then(() => performJoin(passcodePrompt));
    };

    socket.on('disconnect', onSocketDisconnect);
    socket.on('connect', onSocketReconnect);
    socket.on('sync:state', onSyncState);
    socket.on('room:roster_updated', onRoster);
    socket.on('room:settings_updated', onSettings);
    socket.on('queue:updated', onQueue);
    socket.on('chat:message', onChatMsg);
    socket.on('chat:deleted', onChatDeleted);
    socket.on('chat:react', onReaction);
    socket.on('chat:typing', onTyping);
    socket.on('room:knock_decision', onKnockDecision);
    socket.on('room:closed', onRoomClosed);
    socket.on('room:host_changed', onHostChanged);
    socket.on('room:error', onRoomError);

    return () => {
      socket.off('disconnect', onSocketDisconnect);
      socket.off('connect', onSocketReconnect);
      socket.off('sync:state', onSyncState);
      socket.off('room:roster_updated', onRoster);
      socket.off('room:settings_updated', onSettings);
      socket.off('queue:updated', onQueue);
      socket.off('chat:message', onChatMsg);
      socket.off('chat:deleted', onChatDeleted);
      socket.off('chat:react', onReaction);
      socket.off('chat:typing', onTyping);
      socket.off('room:knock_decision', onKnockDecision);
      socket.off('room:closed', onRoomClosed);
      socket.off('room:host_changed', onHostChanged);
      socket.off('room:error', onRoomError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const sendSyncCommand = (action: 'PLAY' | 'PAUSE' | 'SEEK' | 'LOAD_ITEM' | 'NEXT', extra?: { positionMs?: number; mediaRefId?: string }) => {
    const socket = socketManager.getSocket();
    if (!socket) return;
    socket.emit('sync:command', { roomId, action, ...extra }, (ack: { ok: boolean; message?: string }) => {
      if (!ack?.ok) pushToast('error', ack?.message ?? 'Playback action rejected');
    });
  };

  const addQueueTrack = (mediaRefId: string) => {
    const socket = socketManager.getSocket();
    if (!socket) return;
    socket.emit('queue:add', { roomId, mediaRefId }, (ack: { ok: boolean; message?: string }) => {
      if (ack?.ok) pushToast('success', 'Added to room queue');
      else pushToast('error', ack?.message ?? 'Could not add to queue');
    });
  };

  const removeQueueTrack = (queueItemId: string) => {
    socketManager.getSocket()?.emit('queue:remove', { roomId, queueItemId });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socketManager.getSocket()?.emit(
      'chat:send',
      { roomId, content: chatInput.trim(), replyToId: replyTo?.id },
      (ack: { ok: boolean; message?: string }) => {
        if (ack?.ok) {
          setChatInput('');
          setReplyTo(null);
          socketManager.getSocket()?.emit('chat:typing', { roomId, isTyping: false });
        } else {
          pushToast('error', ack?.message ?? 'Message blocked');
        }
      },
    );
  };

  const handleValidateExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!externalUrlInput.trim()) return;
    try {
      const res = await apiRequest<{ mediaRef: MediaTrack }>('/integrations/validate-media-url', {
        method: 'POST',
        body: JSON.stringify({ url: externalUrlInput.trim() }),
      });
      setValidatedExternal(res.mediaRef);
      pushToast('info', `Validated link (${res.mediaRef.provider})`);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Unsupported media URL');
    }
  };

  const handleLeave = () => {
    socketManager.getSocket()?.emit('room:leave', { roomId }, () => {
      player.stop();
      navigate('/dashboard');
    });
  };

  const handleCloseRoom = async () => {
    try {
      await apiRequest(`/rooms/${roomId}`, { method: 'DELETE' });
      player.stop();
      navigate('/dashboard');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not close room.');
    }
  };

  const updateRoomSetting = async (patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/rooms/${roomId}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      pushToast('info', 'Room settings updated');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Setting update failed.');
    }
  };

  const pendingKnocks = useMemo(
    () => room?.participants.filter((p) => p.status === 'PENDING_APPROVAL') ?? [],
    [room],
  );

  if (joinStatus === 'CONNECTING') {
    return <LoadingSkeleton rows={5} />;
  }

  if (joinStatus === 'PENDING_APPROVAL') {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-amber-400" />
        <h1 className="mt-4 text-xl font-bold">Waiting for Host Approval</h1>
        <p className="mt-2 text-sm text-slate-400">
          This room requires host permission before entering. Your screen will automatically update if admitted.
        </p>
        <Link to="/dashboard" className="mt-5 inline-block rounded-xl border border-slate-700 px-4 py-2 text-xs">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  if (joinStatus === 'ERROR' || !room) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <ErrorBanner message={error ?? 'Unable to connect to room'} />
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <p className="text-xs text-slate-300">If this room requires a passcode, enter it below and retry:</p>
          <div className="flex gap-2">
            <input
              type="password"
              value={passcodePrompt}
              onChange={(e) => setPasscodePrompt(e.target.value)}
              placeholder="Room passcode"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => performJoin(passcodePrompt)}
              className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Retry Join
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeMedia = playback?.mediaRef ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left/Center Stage + Queue */}
      <div className="space-y-6 lg:col-span-8">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                {room.mode} • {room.visibility}
              </span>
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                Role: {roomRole}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold text-white">{room.title}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/rooms/join/${room.inviteCode}`);
                pushToast('info', `Copied invite link (${room.inviteCode})`);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" /> {room.inviteCode}
            </button>
            <Link
              to={`/rooms/${room.id}/participants`}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-800"
            >
              <Users className="h-3.5 w-3.5" /> Participants ({room.participants.filter((p) => p.status === 'ACTIVE').length})
              {pendingKnocks.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950">
                  {pendingKnocks.length}
                </span>
              )}
            </Link>
            {isHostOrCohost && (
              <button
                type="button"
                onClick={() => setShowSettingsPanel(!showSettingsPanel)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-800"
              >
                <Settings className="h-3.5 w-3.5" /> Room Rules
              </button>
            )}
            <button
              type="button"
              onClick={handleLeave}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" /> Leave
            </button>
            <button
              type="button"
              title="Report room"
              onClick={() =>
                apiRequest('/moderation/reports', {
                  method: 'POST',
                  body: JSON.stringify({ targetType: 'ROOM', targetId: room.id, reason: 'Room policy report' }),
                })
                  .then(() => pushToast('success', 'Room report submitted'))
                  .catch((err) => pushToast('error', err instanceof ApiError ? err.message : 'Report failed'))
              }
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/15"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
            {room.hostId === user?.id && (
              <button
                type="button"
                onClick={handleCloseRoom}
                className="rounded-xl bg-rose-600/80 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
              >
                End Room
              </button>
            )}
          </div>
        </header>

        {showSettingsPanel && isHostOrCohost && room.settings && (
          <div className="grid gap-3 rounded-2xl border border-indigo-500/30 bg-slate-900 p-4 text-xs sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-xl bg-slate-950 p-3">
              <span>Lock room (block new entries)</span>
              <input
                type="checkbox"
                checked={room.settings.isLocked}
                onChange={(e) => updateRoomSetting({ isLocked: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between rounded-xl bg-slate-950 p-3">
              <span>Require knock approval</span>
              <input
                type="checkbox"
                checked={room.settings.requireApproval}
                onChange={(e) => updateRoomSetting({ requireApproval: e.target.checked })}
              />
            </label>
            <div className="flex items-center justify-between rounded-xl bg-slate-950 p-3">
              <span>Queue policy</span>
              <select
                value={room.settings.queuePolicy}
                onChange={(e) => updateRoomSetting({ queuePolicy: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1"
              >
                <option value="COLLABORATIVE">Collaborative</option>
                <option value="HOST_ONLY">Host Only</option>
              </select>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-950 p-3">
              <span>Chat slow mode (sec)</span>
              <select
                value={room.settings.slowModeSeconds}
                onChange={(e) => updateRoomSetting({ slowModeSeconds: Number(e.target.value) })}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1"
              >
                <option value={0}>Off</option>
                <option value={3}>3s</option>
                <option value={10}>10s</option>
                <option value={30}>30s</option>
              </select>
            </div>
          </div>
        )}

        {/* Sync Playback Stage */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
          {floatingReactions.length > 0 && (
            <div className="pointer-events-none absolute right-4 top-4 flex gap-2">
              {floatingReactions.map((r) => (
                <span key={r.id} className="animate-bounce motion-reduce:animate-none rounded-full bg-slate-950/80 px-2.5 py-1 text-sm shadow">
                  {r.emoji} <span className="text-[10px] text-slate-400">@{r.username}</span>
                </span>
              ))}
            </div>
          )}

          {!activeMedia ? (
            <div className="py-10 text-center">
              <Disc3 className="mx-auto h-12 w-12 text-slate-600" />
              <h2 className="mt-3 text-base font-semibold">Stage Idle</h2>
              <p className="mt-1 text-xs text-slate-400">
                Add a Creative Commons or Jamendo item to the queue below, then hit Play to sync everyone.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {activeMedia.mediaType === 'VIDEO' && activeMedia.streamUrl && (
                activeMedia.provider === 'YOUTUBE' ? (
                  <YouTubeEmbedPlayer
                    videoId={activeMedia.externalId}
                    title={activeMedia.title}
                    externalUrl={activeMedia.externalUrl}
                    isPlaying={playback?.status === 'PLAYING'}
                    expectedPositionMs={roomExpectedPosMs}
                    volume={player.volume}
                    muted={player.muted}
                    onProgress={(posMs, durMs) => player.setProgress(posMs, durMs || activeMedia.durationMs)}
                    onPlaybackChange={(playing, posMs) => {
                      if (isHostOrCohost) {
                        sendSyncCommand(playing ? 'PLAY' : 'PAUSE', { positionMs: posMs });
                      }
                    }}
                    onAutoplayBlocked={() => player.setAutoplayBlocked(true)}
                    onError={(msg) => pushToast('error', msg)}
                    onEnded={() => {
                      if (isHostOrCohost) {
                        sendSyncCommand('NEXT');
                      }
                    }}
                  />
                ) : activeMedia.provider === 'VIMEO' ? (
                  <div className="space-y-2">
                    <div className="overflow-hidden rounded-2xl bg-black">
                      <iframe
                        src={activeMedia.streamUrl}
                        title={activeMedia.title}
                        className="aspect-video w-full"
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                    <p className="text-[11px] text-amber-300">
                      Official {activeMedia.provider} embed player (AD-004b policy compliant; use provider controls).
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-2xl bg-black">
                    <video
                      ref={videoRef}
                      src={activeMedia.streamUrl}
                      controls={isHostOrCohost}
                      muted={player.muted}
                      className="aspect-video w-full"
                      onEnded={() => isHostOrCohost && sendSyncCommand('NEXT')}
                    />
                  </div>
                )
              )}

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
                    {activeMedia.artworkUrl ? (
                      <img src={activeMedia.artworkUrl} alt={activeMedia.title} className="h-full w-full object-cover" />
                    ) : activeMedia.mediaType === 'VIDEO' ? (
                      <Video className="h-7 w-7 text-indigo-400" />
                    ) : (
                      <Disc3 className="h-7 w-7 text-indigo-400" />
                    )}
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
                      {playback?.status} • {activeMedia.provider}
                    </span>
                    <h2 className="text-lg font-bold text-white">{activeMedia.title}</h2>
                    <p className="text-xs text-slate-400">
                      {activeMedia.artistName} • {formatMs(player.positionMs)} / {formatMs(activeMedia.durationMs)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isHostOrCohost && activeMedia.durationMs > 0 && (
                    <input
                      type="range"
                      aria-label="Sync seek position"
                      min={0}
                      max={activeMedia.durationMs}
                      value={Math.min(player.positionMs, activeMedia.durationMs)}
                      onChange={(e) => sendSyncCommand('SEEK', { positionMs: Number(e.target.value) })}
                      className="w-28 accent-indigo-500"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => syncAudioStoreWithRoom(playback!)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resync
                  </button>
                  {isHostOrCohost && (
                    <>
                      <button
                        type="button"
                        onClick={() => sendSyncCommand(playback?.status === 'PLAYING' ? 'PAUSE' : 'PLAY')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
                      >
                        {playback?.status === 'PLAYING' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        {playback?.status === 'PLAYING' ? 'Pause Sync' : 'Play Sync'}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendSyncCommand('NEXT')}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-800"
                      >
                        <SkipForward className="h-4 w-4" /> Next
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Room Queue & Media Picker */}
        <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Room Queue ({room.queueItems.length})</h2>
            <span className="text-xs text-slate-400">Policy: {room.settings?.queuePolicy ?? 'COLLABORATIVE'}</span>
          </div>

          {room.queueItems.length === 0 ? (
            <p className="text-xs text-slate-400">Queue is empty. Pick a CC release below to queue it up.</p>
          ) : (
            <div className="space-y-2">
              {room.queueItems.map((q) => (
                <div key={q.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {q.status === 'PLAYING' && <span className="mr-1.5 text-emerald-400">[NOW]</span>}
                      {q.mediaRef.title}
                    </p>
                    <p className="truncate text-slate-400">
                      {q.mediaRef.artistName} • queued by @{q.addedBy?.username ?? 'member'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isHostOrCohost && q.status !== 'PLAYING' && (
                      <button
                        type="button"
                        onClick={() => sendSyncCommand('LOAD_ITEM', { mediaRefId: q.mediaRef.id })}
                        className="rounded-lg bg-indigo-500/20 px-2.5 py-1 font-semibold text-indigo-300 hover:bg-indigo-500/30"
                      >
                        Play Now
                      </button>
                    )}
                    {(isHostOrCohost || q.addedBy?.id === user?.id) && (
                      <button
                        type="button"
                        aria-label="Remove queued item"
                        onClick={() => removeQueueTrack(q.id)}
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* YouTube Music Search & Room Queue Picker */}
          <div className="border-t border-slate-800 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                <Video className="h-3.5 w-3.5" /> Search YouTube Music for Room
              </h3>
              {ytMode && (
                <span className="text-[10px] font-semibold uppercase text-slate-400">
                  {ytMode === 'live' ? 'Live YouTube API' : 'Mock Mode'}
                </span>
              )}
            </div>
            <input
              type="search"
              aria-label="Search YouTube for room"
              value={ytSearchQuery}
              onChange={(e) => setYtSearchQuery(e.target.value)}
              placeholder="Search YouTube song or artist to queue..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
            />
            {ytSearchError && <ErrorBanner message={ytSearchError} />}
            {ytSearchLoading ? (
              <LoadingSkeleton rows={2} />
            ) : ytSearchResults.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {ytSearchResults.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {track.artworkUrl && (
                        <img
                          src={track.artworkUrl}
                          alt={track.title}
                          className="h-10 w-14 shrink-0 rounded object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{track.title}</p>
                        <p className="truncate text-[11px] text-slate-400">
                          {track.artistName} • {formatMs(track.durationMs)} • {track.externalId}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => addQueueTrack(track.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-2 py-1 font-semibold text-white hover:bg-indigo-400"
                      >
                        <ListPlus className="h-3 w-3" /> Queue
                      </button>
                      {isHostOrCohost && (
                        <button
                          type="button"
                          onClick={() => sendSyncCommand('LOAD_ITEM', { mediaRefId: track.id })}
                          className="rounded-lg bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500"
                        >
                          Play
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Quick Catalog Picker */}
          <div className="border-t border-slate-800 pt-4">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" /> Add Synchronized CC / Jamendo Media
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {catalogTracks.slice(0, 6).map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{track.title}</p>
                    <p className="truncate text-slate-400">{track.artistName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addQueueTrack(track.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 font-semibold text-white hover:bg-indigo-400"
                  >
                    <ListPlus className="h-3.5 w-3.5" /> Queue
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Playlist Queue into Room (FR-PLST-008) */}
          {userPlaylists.length > 0 && (
            <div className="border-t border-slate-800 pt-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                Queue One of Your Playlists
              </h3>
              <div className="flex gap-2">
                <select
                  value={selectedPlaylistId}
                  onChange={(e) => setSelectedPlaylistId(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  {userPlaylists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedPlaylistId) return;
                    void apiRequest<{ addedCount: number; skippedCount: number }>(`/rooms/${roomId}/queue-playlist`, {
                      method: 'POST',
                      body: JSON.stringify({ playlistId: selectedPlaylistId }),
                    })
                      .then((res) => pushToast('success', `Queued ${res.addedCount} track(s) (${res.skippedCount} skipped)`))
                      .catch((err) => pushToast('error', err instanceof ApiError ? err.message : 'Could not queue playlist'));
                  }}
                  className="shrink-0 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  Push Playlist
                </button>
              </div>
            </div>
          )}

          {/* Policy-Safe External Link Validator */}
          <div className="border-t border-slate-800 pt-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Link2 className="h-3.5 w-3.5" /> Share External Watch/Audio Reference Link
            </h3>
            <form onSubmit={handleValidateExternalUrl} className="flex gap-2">
              <input
                type="url"
                value={externalUrlInput}
                onChange={(e) => setExternalUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button type="submit" className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800">
                Validate
              </button>
            </form>
            {validatedExternal && (
              <div className="mt-3 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{validatedExternal.provider}:</strong> {validatedExternal.licenseInfo ?? 'Official embed player'}
                  </span>
                  <div className="flex items-center gap-2">
                    {validatedExternal.provider === 'YOUTUBE' && (
                      <button
                        type="button"
                        onClick={() => addQueueTrack(validatedExternal.id)}
                        className="rounded-lg bg-indigo-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-400"
                      >
                        Add to Room Queue
                      </button>
                    )}
                    {validatedExternal.externalUrl && (
                      <a
                        href={validatedExternal.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        Open Source <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
                {validatedExternal.streamUrl && (
                  <div className="overflow-hidden rounded-xl bg-black">
                    <iframe
                      src={validatedExternal.streamUrl}
                      title={validatedExternal.title}
                      className="aspect-video w-full"
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {room.playedHistory && room.playedHistory.length > 0 && (
            <div className="border-t border-slate-800 pt-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Recently Played in Room ({room.playedHistory.length})
              </h3>
              <div className="space-y-1.5 text-xs text-slate-300">
                {room.playedHistory.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between rounded-lg bg-slate-950/50 px-3 py-1.5">
                    <span className="truncate">
                      {entry.mediaRef.title} — <span className="text-slate-400">{entry.mediaRef.artistName}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">{entry.mediaRef.provider}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Live Chat & Reactions */}
      <aside className="flex h-[680px] flex-col rounded-3xl border border-slate-800 bg-slate-900/70 lg:col-span-4">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <MessageSquare className="h-4 w-4 text-indigo-400" /> Live Room Chat
          </h2>
          <div className="flex gap-1">
            {['🔥', '🎵', '👏', '💜'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React ${emoji}`}
                onClick={() => socketManager.getSocket()?.emit('chat:react', { roomId, emoji })}
                className="rounded-lg bg-slate-800/80 px-2 py-1 text-xs hover:bg-slate-700"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl px-3 py-2 ${
                msg.messageType === 'SYSTEM'
                  ? 'bg-slate-950/40 text-center italic text-slate-400'
                  : 'border border-slate-800/80 bg-slate-950/70'
              }`}
            >
              {msg.messageType === 'TEXT' ? (
                <>
                  {msg.replyTo && (
                    <p className="mb-1 border-l-2 border-indigo-500 pl-2 text-[11px] text-slate-400">
                      Replying to @{msg.replyTo.sender?.username ?? 'user'}: {msg.replyTo.content}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-300">
                      {msg.sender?.profile?.displayName ?? msg.sender?.username ?? 'User'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        className="text-[10px] text-slate-500 hover:text-slate-200"
                      >
                        Reply
                      </button>
                      {(isHostOrCohost || msg.sender?.id === user?.id) && (
                        <button
                          type="button"
                          aria-label="Delete message"
                          onClick={() => socketManager.getSocket()?.emit('chat:delete', { roomId, messageId: msg.id })}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      {msg.sender?.id !== user?.id && (
                        <button
                          type="button"
                          aria-label="Report message"
                          onClick={() =>
                            apiRequest('/moderation/reports', {
                              method: 'POST',
                              body: JSON.stringify({
                                targetType: 'CHAT_MESSAGE',
                                targetId: msg.id,
                                reason: 'Inappropriate chat message',
                              }),
                            })
                              .then(() => pushToast('success', 'Message reported'))
                              .catch((err) => pushToast('error', err instanceof ApiError ? err.message : 'Report failed'))
                          }
                          className="text-slate-500 hover:text-amber-400"
                        >
                          <Flag className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 break-words text-slate-100">{msg.content}</p>
                </>
              ) : (
                <span>{msg.content}</span>
              )}
            </div>
          ))}
        </div>

        <div className="border-t border-slate-800 p-3">
          {typingUsers.length > 0 && (
            <p className="mb-1.5 text-[11px] text-slate-400">{typingUsers.join(', ')} typing...</p>
          )}
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] text-indigo-200">
              <span className="truncate">Replying to @{replyTo.sender?.username}</span>
              <button type="button" onClick={() => setReplyTo(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              maxLength={500}
              value={chatInput}
              onChange={(e) => {
                setChatInput(e.target.value);
                socketManager.getSocket()?.emit('chat:typing', { roomId, isTyping: e.target.value.length > 0 });
              }}
              placeholder="Say something to the room..."
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="rounded-xl bg-indigo-500 px-3 py-2 text-white hover:bg-indigo-400"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}

export function RoomParticipantsPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const user = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);

  const [room, setRoom] = useState<RoomDetails | null>(null);
  const [friends, setFriends] = useState<Array<{ id: string; username: string; displayName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const [roomRes, connRes] = await Promise.all([
        apiRequest<RoomDetails>(`/rooms/${roomId}`),
        apiRequest<{ friends: typeof friends }>('/social/connections'),
      ]);
      setRoom(roomRes);
      setFriends(connRes.friends);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load room participants.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !room) return <ErrorBanner message={error ?? 'Room not found'} onRetry={load} />;

  const isHost = room.hostId === user?.id;
  const myParticipant = room.participants.find((p) => p.accountId === user?.id);
  const isHostOrCohost = isHost || myParticipant?.roomRole === 'CO_HOST';

  const knockDecision = (targetUserId: string, approve: boolean) => {
    socketManager.getSocket()?.emit('room:knock_decision', { roomId, targetUserId, approve }, () => {
      pushToast('info', approve ? 'Admitted user' : 'Declined knock request');
      void load();
    });
  };

  const moderateUser = async (path: string, body: Record<string, unknown>, label: string) => {
    try {
      await apiRequest(`/rooms/${roomId}${path}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      pushToast('success', label);
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Action failed.');
    }
  };

  const rotateInvite = async () => {
    try {
      await apiRequest(`/rooms/${roomId}/invite-link/rotate`, { method: 'POST' });
      pushToast('success', 'Invite code rotated');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not rotate invite link.');
    }
  };

  const inviteFriend = async (recipientId: string) => {
    try {
      await apiRequest(`/rooms/${roomId}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      pushToast('success', 'Room invite sent');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not invite friend.');
    }
  };

  const active = room.participants.filter((p) => p.status === 'ACTIVE');
  const pending = room.participants.filter((p) => p.status === 'PENDING_APPROVAL');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={`/rooms/${roomId}`} className="text-xs font-medium text-indigo-400 hover:underline">
            ← Back to Live Stage ({room.title})
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Participants &amp; Invitations</h1>
        </div>
        {isHostOrCohost && (
          <button
            type="button"
            onClick={rotateInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Rotate Invite Code ({room.inviteCode})
          </button>
        )}
      </div>

      {isHostOrCohost && pending.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <h2 className="mb-3 text-sm font-bold text-amber-200">Knock Approval Queue ({pending.length})</h2>
          <div className="space-y-2">
            {pending.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3.5 py-2 text-sm">
                <span>
                  {p.account.profile?.displayName ?? p.account.username} (@{p.account.username})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => knockDecision(p.accountId, true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" /> Admit
                  </button>
                  <button
                    type="button"
                    onClick={() => knockDecision(p.accountId, false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" /> Deny
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-3 text-base font-bold">Active Listeners ({active.length})</h2>
        <div className="space-y-2">
          {active.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 px-4 py-3 text-sm">
              <div>
                <Link to={`/profile/${p.account.username}`} className="font-semibold hover:text-indigo-300">
                  {p.account.profile?.displayName ?? p.account.username}
                </Link>
                <span className="ml-2 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                  {p.roomRole}
                </span>
                {p.isMutedInChat && (
                  <span className="ml-2 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-300">Muted</span>
                )}
              </div>

              {p.accountId !== user?.id && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {isHost && p.roomRole !== 'HOST' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          moderateUser(
                            '/cohost',
                            { userId: p.accountId, promote: p.roomRole !== 'CO_HOST' },
                            p.roomRole === 'CO_HOST' ? 'Demoted Co-Host' : 'Promoted to Co-Host',
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 hover:bg-slate-800"
                      >
                        <Shield className="h-3.5 w-3.5" /> {p.roomRole === 'CO_HOST' ? 'Remove Co-Host' : 'Make Co-Host'}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/transfer-host', { userId: p.accountId }, 'Transferred room host')}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1 text-amber-300 hover:bg-amber-500/15"
                      >
                        <Crown className="h-3.5 w-3.5" /> Transfer Host
                      </button>
                    </>
                  )}
                  {isHostOrCohost && p.roomRole !== 'HOST' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          socketManager
                            .getSocket()
                            ?.emit('chat:mute', { roomId, targetUserId: p.accountId, mute: !p.isMutedInChat }, () => void load())
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 hover:bg-slate-800"
                      >
                        <VolumeX className="h-3.5 w-3.5" /> {p.isMutedInChat ? 'Unmute' : 'Mute Chat'}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/kick', { userId: p.accountId }, 'Participant kicked')}
                        className="rounded-lg border border-slate-700 px-2.5 py-1 text-amber-300 hover:bg-slate-800"
                      >
                        Kick
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/ban', { userId: p.accountId }, 'Participant banned')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-rose-300 hover:bg-rose-500/30"
                      >
                        <Ban className="h-3.5 w-3.5" /> Ban
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      apiRequest('/moderation/reports', {
                        method: 'POST',
                        body: JSON.stringify({ targetType: 'USER', targetId: p.accountId, reason: 'Room conduct report' }),
                      }).then(() => pushToast('success', 'Report submitted'))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-400 hover:text-rose-300"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Plus className="h-4 w-4 text-indigo-400" /> Invite Friends
        </h2>
        {friends.length === 0 ? (
          <p className="text-xs text-slate-400">Connect with friends to send one-click room invitations.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {friends.map((f) => (
              <div key={f.id} className="flex items-center justify-between rounded-xl bg-slate-950/60 px-3.5 py-2.5 text-sm">
                <span>
                  {f.displayName} <span className="text-xs text-slate-500">@{f.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => inviteFriend(f.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Invite
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
