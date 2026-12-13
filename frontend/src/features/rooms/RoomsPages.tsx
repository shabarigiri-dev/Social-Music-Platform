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
  Loader2,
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
import { usePlayerStore, type MediaTrack } from '../../core/store/usePlayerStore';
import { socketManager, type SyncTelemetry } from '../../core/realtime/socketClient';
import { EmptyState, ErrorBanner, InlineProgress, LoadingSkeleton } from '../../shared/components/UIPrimitives';
import { YouTubeEmbedPlayer, warmYouTubeIframeApi } from '../../shared/components/YouTubeEmbedPlayer';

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
  playbackSessionId?: string;
  mediaRef: MediaTrack | null;
  status: 'PLAYING' | 'PAUSED' | 'ENDED';
  basePositionMs: number;
  serverTimestampMs: number;
  scheduledAtServerMs?: number;
  serverNowMs?: number;
  playbackRate: number;
  expectedPositionMs?: number;
  lastAction?: string;
  originSocketId?: string;
}

function computeAuthoritativeExpectedMs(state: PlaybackStatePayload, nowMs: number): number {
  if (state.status !== 'PLAYING') {
    return state.basePositionMs;
  }
  const effectiveStart = Math.max(state.serverTimestampMs, state.scheduledAtServerMs ?? state.serverTimestampMs);
  const elapsed = Math.max(0, nowMs - effectiveStart);
  const computed = Math.floor(state.basePositionMs + elapsed * (state.playbackRate || 1));
  if (state.mediaRef && state.mediaRef.durationMs > 0) {
    return Math.min(computed, state.mediaRef.durationMs);
  }
  return computed;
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

const RoomStageTimeLabel = React.memo(function RoomStageTimeLabel({
  artistName,
  fallbackDurationMs,
}: {
  artistName: string;
  fallbackDurationMs: number;
}) {
  const positionMs = usePlayerStore((s) => s.positionMs);
  const storeDurationMs = usePlayerStore((s) => s.durationMs);
  return (
    <p className="text-xs text-[var(--color-muted)]">
      {artistName} • {formatMs(positionMs)} / {formatMs(fallbackDurationMs || storeDurationMs)}
    </p>
  );
});

const RoomSeekControl = React.memo(function RoomSeekControl({
  durationMs,
  onSeek,
}: {
  durationMs: number;
  onSeek: (positionMs: number) => void;
}) {
  const positionMs = usePlayerStore((s) => s.positionMs);
  if (durationMs <= 0) return null;
  return (
    <input
      type="range"
      aria-label="Sync seek position"
      min={0}
      max={durationMs}
      value={Math.min(positionMs, durationMs)}
      onChange={(e) => onSeek(Number(e.target.value))}
      className="ss-range w-28 sm:w-36"
    />
  );
});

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
          <Radio className="h-6 w-6 text-[var(--color-primary)]" /> Create Listening or Watch Room
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Host synchronized Creative Commons audio or video sessions with live chat and queue controls.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      <form onSubmit={handleSubmit} className="ss-surface space-y-4 p-5 sm:p-6">
        <div>
          <label htmlFor="room-title" className="block text-xs font-medium text-[var(--color-muted)]">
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
            className="ss-input mt-1"
          />
        </div>

        <div>
          <label htmlFor="room-desc" className="block text-xs font-medium text-[var(--color-muted)]">
            Description (optional)
          </label>
          <textarea
            id="room-desc"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Curated Creative Commons tracks, open requests welcome."
            className="ss-textarea mt-1"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted)]">Room Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              className="ss-select mt-1"
            >
              <option value="MUSIC">Music Listening</option>
              <option value="WATCH_TOGETHER">Watch Together</option>
              <option value="MIXED">Mixed Media</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted)]">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as typeof visibility)}
              className="ss-select mt-1"
            >
              <option value="PUBLIC">Public Directory</option>
              <option value="FRIENDS_ONLY">Friends Only</option>
              <option value="PRIVATE">Private (Invite Link)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted)]">Queue Policy</label>
            <select
              value={queuePolicy}
              onChange={(e) => setQueuePolicy(e.target.value as typeof queuePolicy)}
              className="ss-select mt-1"
            >
              <option value="COLLABORATIVE">Collaborative</option>
              <option value="HOST_ONLY">Host &amp; Co-Host Only</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="room-passcode" className="block text-xs font-medium text-[var(--color-muted)]">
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
              className="ss-input mt-1"
            />
          </div>
          <div>
            <label htmlFor="room-max" className="block text-xs font-medium text-[var(--color-muted)]">
              Max Participants
            </label>
            <input
              id="room-max"
              type="number"
              min={2}
              max={200}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(Number(e.target.value))}
              className="ss-input mt-1"
            />
          </div>
          <div>
            <label htmlFor="room-tags" className="block text-xs font-medium text-[var(--color-muted)]">
              Tags (comma separated)
            </label>
            <input
              id="room-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="ss-input mt-1"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="ss-btn ss-btn-primary w-full py-3"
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
        <p className="mt-1 text-sm text-[var(--color-muted)]">Enter a room invite code or hop into any open community room below.</p>
      </div>

      {error && <ErrorBanner message={error} />}

      <form onSubmit={handleJoinByCode} className="ss-surface space-y-4 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="join-code" className="block text-xs font-medium text-[var(--color-muted)]">
              Invite Code
            </label>
            <input
              id="join-code"
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. A1B2C3D4E5"
              className="ss-input mt-1 font-mono uppercase"
            />
          </div>
          <div>
            <label htmlFor="join-passcode" className="block text-xs font-medium text-[var(--color-muted)]">
              Room Passcode (if protected)
            </label>
            <input
              id="join-passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Optional"
              className="ss-input mt-1"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={joining}
          className="ss-btn ss-btn-primary px-6"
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
              <Link to="/rooms/new" className="ss-btn ss-btn-primary text-xs">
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
                className="ss-card-interactive flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--color-text)]">{r.title}</p>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {r.mode} • Code {r.inviteCode}
                  </p>
                </div>
                <span className="ss-badge ss-badge-live shrink-0">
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
  const accessToken = useAuthStore((s) => s.accessToken);
  const pushToast = useAuthStore((s) => s.pushToast);

  const roomSyncStatus = usePlayerStore((s) => s.roomSyncStatus);
  const playerVolume = usePlayerStore((s) => s.volume);
  const playerMuted = usePlayerStore((s) => s.muted);
  const playerAutoplayBlocked = usePlayerStore((s) => s.autoplayBlocked);
  const stopPlayer = usePlayerStore((s) => s.stop);
  const setRoomSync = usePlayerStore((s) => s.setRoomSync);
  const setPlayerProgress = usePlayerStore((s) => s.setProgress);
  const setPlayerAutoplayBlocked = usePlayerStore((s) => s.setAutoplayBlocked);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastAppliedSyncRef = useRef<{ epoch: number; sequenceId: number } | null>(null);
  const hasJoinedOnceRef = useRef(false);
  const joinInFlightRef = useRef(false);
  const hasDisconnectedRef = useRef(false);
  const scheduledPlaybackTimerRef = useRef<number | null>(null);
  const playbackRef = useRef<PlaybackStatePayload | null>(null);
  const lastDriftSeekAtRef = useRef<number>(0);
  const htmlVideoSessionKeyRef = useRef<string>('');
  const vimeoTimeoutRef = useRef<number | null>(null);
  const videoStallTimerRef = useRef<number | null>(null);

  const [room, setRoom] = useState<RoomDetails | null>(null);
  const [roomRole, setRoomRole] = useState<'HOST' | 'CO_HOST' | 'LISTENER'>('LISTENER');
  const [playback, setPlayback] = useState<PlaybackStatePayload | null>(null);
  const [measuredDriftMs, setMeasuredDriftMs] = useState<number>(0);
  const [syncTelemetry, setSyncTelemetry] = useState<SyncTelemetry>(() => socketManager.getSyncTelemetry());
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
  const [ytExplicitSeekMs, setYtExplicitSeekMs] = useState<number | null>(null);
  const [videoBufferingKey, setVideoBufferingKey] = useState<string | null>(null);
  const [loadedVimeoKey, setLoadedVimeoKey] = useState<string | null>(null);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const [passcodePrompt, setPasscodePrompt] = useState(searchParams.get('passcode') ?? '');
  const inviteCodeParam = searchParams.get('code') ?? undefined;

  const isHostOrCohost = roomRole === 'HOST' || roomRole === 'CO_HOST' || room?.hostId === user?.id;

  const requestAuthoritativeResync = useCallback(() => {
    const socket = socketManager.getSocket();
    if (!socket) return;
    socket.emit(
      'sync:request_state',
      { roomId },
      (ack?: {
        ok: boolean;
        data?: {
          roomRole?: 'HOST' | 'CO_HOST' | 'LISTENER';
          playbackState?: PlaybackStatePayload;
          queueItems?: RoomQueueItem[];
          participants?: RoomParticipant[];
          hostId?: string;
        };
      }) => {
        if (!ack?.ok || !ack.data) {
          return;
        }
        setJoinStatus('ACTIVE');
        if (ack.data.roomRole) setRoomRole(ack.data.roomRole);
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                hostId: ack.data?.hostId ?? prev.hostId,
                queueItems: ack.data?.queueItems ?? prev.queueItems,
                participants: ack.data?.participants ?? prev.participants,
              }
            : prev,
        );
        if (ack.data.playbackState) {
          lastAppliedSyncRef.current = null;
          setPlayback(ack.data.playbackState);
          playbackRef.current = ack.data.playbackState;
        }
      },
    );
  }, [roomId]);

  const syncAudioStoreWithRoom = useCallback(
    (state: PlaybackStatePayload, opts?: { force?: boolean }) => {
      const prevSync = lastAppliedSyncRef.current;
      if (!opts?.force && prevSync) {
        if (
          state.epoch < prevSync.epoch ||
          (state.epoch === prevSync.epoch && state.sequenceId <= prevSync.sequenceId)
        ) {
          // Reject duplicate or out-of-order stale sync packets cleanly
          return;
        }
        if (state.epoch === prevSync.epoch && state.sequenceId > prevSync.sequenceId + 1) {
          // Missed intermediate packet: pull latest queue/participants in parallel
          requestAuthoritativeResync();
        }
      }
      lastAppliedSyncRef.current = { epoch: state.epoch, sequenceId: state.sequenceId };
      playbackRef.current = state;
      setPlayback(state);

      if (scheduledPlaybackTimerRef.current !== null) {
        window.clearTimeout(scheduledPlaybackTimerRef.current);
        scheduledPlaybackTimerRef.current = null;
      }

      const track = state.mediaRef;
      if (!track) return;

      const estNow = socketManager.getEstimatedServerNow();
      const scheduledStart = Math.max(state.serverTimestampMs, state.scheduledAtServerMs ?? state.serverTimestampMs);
      const leadWaitMs = state.status === 'PLAYING' ? Math.max(0, Math.min(1200, scheduledStart - estNow)) : 0;
      const expectedMs =
        state.expectedPositionMs !== undefined && leadWaitMs === 0
          ? state.expectedPositionMs
          : computeAuthoritativeExpectedMs(state, estNow);

      if (track.mediaType === 'VIDEO') {
        setRoomSync(roomId, 'SYNCED');
        if (track.provider === 'YOUTUBE') {
          setPlayerProgress(expectedMs, track.durationMs);
          if (state.lastAction === 'SEEK') {
            setYtExplicitSeekMs(expectedMs);
            window.setTimeout(() => setYtExplicitSeekMs(null), 60);
          }
          return;
        }
        const el = videoRef.current;
        if (el) {
          el.playbackRate = 1.0;
          if (state.lastAction === 'SEEK' || Math.abs(el.currentTime * 1000 - expectedMs) > 750) {
            el.currentTime = expectedMs / 1000;
          }
          if (state.status === 'PLAYING') {
            if (leadWaitMs > 25 && el.paused) {
              scheduledPlaybackTimerRef.current = window.setTimeout(() => {
                void el.play().then(() => setPlayerAutoplayBlocked(false)).catch(() => setPlayerAutoplayBlocked(true));
              }, leadWaitMs);
            } else if (el.paused) {
              void el.play().then(() => setPlayerAutoplayBlocked(false)).catch(() => setPlayerAutoplayBlocked(true));
            }
          } else if (!el.paused) {
            el.pause();
          }
        }
        return;
      }

      const store = usePlayerStore.getState();
      const sameSession =
        store.currentTrack?.id === track.id &&
        store.activeRoomId === roomId &&
        prevSync?.epoch === state.epoch;
      if (store.currentTrack?.id !== track.id) {
        store.playTrack(track);
      }
      store.setRoomSync(roomId, 'SYNCED');
      store.setPlaybackRate(1.0);
      if (state.lastAction === 'SEEK' || Math.abs(store.positionMs - expectedMs) > 750) {
        store.requestSeek(expectedMs);
      }
      if (state.status === 'PLAYING' && leadWaitMs > 25 && !(sameSession && store.isPlaying)) {
        store.setIsPlaying(false);
        scheduledPlaybackTimerRef.current = window.setTimeout(() => {
          usePlayerStore.getState().setIsPlaying(true);
        }, leadWaitMs);
      } else {
        store.setIsPlaying(state.status === 'PLAYING');
      }
    },
    [roomId, requestAuthoritativeResync, setPlayerAutoplayBlocked, setPlayerProgress, setRoomSync],
  );

  const performJoin = useCallback(
    (pass?: string) => {
      if (joinInFlightRef.current) return;
      const socket = socketManager.connect();
      if (!socket) {
        setJoinStatus('ERROR');
        setError('Authentication session required for live room connection.');
        return;
      }
      if (!socket.connected) {
        if (!hasJoinedOnceRef.current) {
          setJoinStatus('CONNECTING');
        }
        return;
      }

      joinInFlightRef.current = true;
      if (!hasJoinedOnceRef.current) {
        setJoinStatus('CONNECTING');
      }
      setError(null);
      const ackTimeout = window.setTimeout(() => {
        joinInFlightRef.current = false;
      }, 8000);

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
          window.clearTimeout(ackTimeout);
          joinInFlightRef.current = false;
          if (!ack?.ok || !ack.data) {
            setJoinStatus('ERROR');
            setError(ack?.message ?? 'Could not join room.');
            return;
          }
          if (ack.data.status === 'PENDING_APPROVAL') {
            setJoinStatus('PENDING_APPROVAL');
            return;
          }
          hasJoinedOnceRef.current = true;
          hasDisconnectedRef.current = false;
          setJoinStatus('ACTIVE');
          if (ack.data.roomRole) setRoomRole(ack.data.roomRole);
          if (ack.data.details) {
            setRoom(ack.data.details);
            syncAudioStoreWithRoom(ack.data.details.playbackState, { force: true });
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

  // Subscribe to NTP clock calibration telemetry + instant online/visibility room resync
  useEffect(() => socketManager.subscribeTelemetry(setSyncTelemetry), []);
  useEffect(() => {
    return socketManager.subscribeRecovery(() => {
      if (hasJoinedOnceRef.current) {
        requestAuthoritativeResync();
      }
    });
  }, [requestAuthoritativeResync]);

  // Pre-warm YouTube IFrame API as soon as a Watch-Together / Mixed / YouTube room opens
  useEffect(() => {
    if (!room) return;
    const hasYtItem =
      room.mode !== 'MUSIC' ||
      playback?.mediaRef?.provider === 'YOUTUBE' ||
      room.queueItems.some((q) => q.mediaRef.provider === 'YOUTUBE');
    if (hasYtItem) {
      warmYouTubeIframeApi();
    }
  }, [room, playback?.mediaRef?.provider]);

  // Ensure freshly mounted native HTML5 <video> syncs & auto-starts reliably after React commit
  useEffect(() => {
    const media = playback?.mediaRef;
    if (joinStatus !== 'ACTIVE' || !media || media.mediaType !== 'VIDEO') {
      htmlVideoSessionKeyRef.current = '';
      return;
    }
    if (media.provider === 'YOUTUBE' || media.provider === 'VIMEO') {
      htmlVideoSessionKeyRef.current = '';
      return;
    }
    const el = videoRef.current;
    if (!el) return;

    const sessionKey = `${media.id}:${playback?.playbackSessionId ?? playback?.epoch ?? 0}:${playback?.status ?? 'PAUSED'}`;
    const isNewMountOrSession = htmlVideoSessionKeyRef.current !== sessionKey;
    htmlVideoSessionKeyRef.current = sessionKey;

    if (playback?.status === 'PLAYING') {
      const estNow = socketManager.getEstimatedServerNow();
      const expectedMs = computeAuthoritativeExpectedMs(playback, estNow);
      if (isNewMountOrSession && Math.abs(el.currentTime * 1000 - expectedMs) > 450 && el.readyState >= 1) {
        el.currentTime = expectedMs / 1000;
      }
      if (el.paused) {
        void el
          .play()
          .then(() => setPlayerAutoplayBlocked(false))
          .catch(() => setPlayerAutoplayBlocked(true));
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [
    joinStatus,
    playback,
    setPlayerAutoplayBlocked,
  ]);

  // Timeout guard so Vimeo loading overlay never remains stuck on slow third-party embeds
  const activeVimeoSrc =
    playback?.mediaRef?.mediaType === 'VIDEO' && playback.mediaRef.provider === 'VIMEO'
      ? playback.mediaRef.streamUrl ?? null
      : null;
  useEffect(() => {
    if (vimeoTimeoutRef.current !== null) {
      window.clearTimeout(vimeoTimeoutRef.current);
      vimeoTimeoutRef.current = null;
    }
    if (!activeVimeoSrc) return;
    vimeoTimeoutRef.current = window.setTimeout(() => {
      setLoadedVimeoKey(activeVimeoSrc);
    }, 8000);
    return () => {
      if (vimeoTimeoutRef.current !== null) {
        window.clearTimeout(vimeoTimeoutRef.current);
        vimeoTimeoutRef.current = null;
      }
    };
  }, [activeVimeoSrc]);

  // Precision HTML5 <audio> and <video> drift measurement & bounded recovery (750ms cadence, never during buffering)
  useEffect(() => {
    if (joinStatus !== 'ACTIVE' || !playback || playback.status !== 'PLAYING' || !playback.mediaRef) {
      return;
    }
    const track = playback.mediaRef;
    // YouTube manages its own 1000ms ref-backed drift loop without triggering ListeningRoomPage renders
    if (track.provider === 'VIMEO' || track.provider === 'YOUTUBE') {
      return;
    }
    const timer = window.setInterval(() => {
      const expectedMs = computeAuthoritativeExpectedMs(playback, socketManager.getEstimatedServerNow());
      const now = Date.now();
      if (track.mediaType === 'VIDEO') {
        const el = videoRef.current;
        if (!el || el.paused || el.seeking || el.readyState < 3) {
          return;
        }
        const driftMs = el.currentTime * 1000 - expectedMs;
        const absDrift = Math.round(Math.abs(driftMs));
        setMeasuredDriftMs(absDrift);
        if (absDrift > 1500 && now - lastDriftSeekAtRef.current >= 4000) {
          lastDriftSeekAtRef.current = now;
          el.playbackRate = 1.0;
          el.currentTime = expectedMs / 1000;
        } else if (absDrift > 750) {
          el.playbackRate = driftMs < 0 ? 1.04 : 0.96;
        } else if (absDrift > 350) {
          el.playbackRate = driftMs < 0 ? 1.02 : 0.98;
        } else if (el.playbackRate !== 1.0) {
          el.playbackRate = 1.0;
        }
      } else {
        const store = usePlayerStore.getState();
        if (!store.isPlaying) return;
        const driftMs = store.positionMs - expectedMs;
        const absDrift = Math.round(Math.abs(driftMs));
        setMeasuredDriftMs(absDrift);
        if (absDrift > 1500 && now - lastDriftSeekAtRef.current >= 4000) {
          lastDriftSeekAtRef.current = now;
          store.setPlaybackRate(1.0);
          store.requestSeek(expectedMs);
        } else if (absDrift > 750) {
          store.setPlaybackRate(driftMs < 0 ? 1.04 : 0.96);
        } else if (absDrift > 350) {
          store.setPlaybackRate(driftMs < 0 ? 1.02 : 0.98);
        } else if (store.playbackRate !== 1.0) {
          store.setPlaybackRate(1.0);
        }
      }
    }, 750);
    return () => window.clearInterval(timer);
  }, [joinStatus, playback]);

  useEffect(() => {
    if (!accessToken) return;
    const socket = socketManager.connect();
    if (!socket) return;

    hasJoinedOnceRef.current = false;
    joinInFlightRef.current = false;
    lastAppliedSyncRef.current = null;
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
      stopPlayer();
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
      hasDisconnectedRef.current = true;
      setRoomSync(roomId, 'RESYNCING');
    };
    const onSocketReconnect = () => {
      if (!hasJoinedOnceRef.current) {
        void Promise.resolve().then(() => performJoin(passcodePrompt));
        return;
      }
      if (hasDisconnectedRef.current) {
        hasDisconnectedRef.current = false;
        requestAuthoritativeResync();
      }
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
      if (scheduledPlaybackTimerRef.current !== null) {
        window.clearTimeout(scheduledPlaybackTimerRef.current);
      }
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
  }, [roomId, accessToken]);

  const sendSyncCommand = useCallback(
    (
      action: 'PLAY' | 'PAUSE' | 'SEEK' | 'LOAD_ITEM' | 'NEXT',
      extra?: { positionMs?: number; mediaRefId?: string; queueItemId?: string },
    ) => {
      const socket = socketManager.getSocket();
      if (!socket) return;
      const commandId = `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      socket.emit(
        'sync:command',
        { roomId, action, commandId, leadMs: 220, ...extra },
        (ack: { ok: boolean; message?: string }) => {
          if (!ack?.ok) pushToast('error', ack?.message ?? 'Playback action rejected');
        },
      );
    },
    [roomId, pushToast],
  );

  const getExpectedVideoPosMs = useCallback(() => {
    const st = playbackRef.current;
    return st ? computeAuthoritativeExpectedMs(st, socketManager.getEstimatedServerNow()) : 0;
  }, []);

  const getServerNowStable = useCallback(() => socketManager.getEstimatedServerNow(), []);

  const handleYtProgress = useCallback(
    (posMs: number, durMs: number) => {
      const fallbackDur = playbackRef.current?.mediaRef?.durationMs ?? 0;
      setPlayerProgress(posMs, durMs || fallbackDur);
    },
    [setPlayerProgress],
  );

  const handleYtDriftMeasure = useCallback((drift: number) => {
    setMeasuredDriftMs(Math.abs(drift));
  }, []);

  const handleYtAutoplayBlocked = useCallback(() => {
    setPlayerAutoplayBlocked(true);
  }, [setPlayerAutoplayBlocked]);

  const handleYtError = useCallback((msg: string) => {
    pushToast('error', msg);
  }, [pushToast]);

  const handleYtEnded = useCallback(() => {
    if (isHostOrCohost) {
      sendSyncCommand('NEXT');
    }
  }, [isHostOrCohost, sendSyncCommand]);

  const handleSliderSeek = useCallback(
    (positionMs: number) => {
      sendSyncCommand('SEEK', { positionMs });
    },
    [sendSyncCommand],
  );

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
      stopPlayer();
      navigate('/dashboard');
    });
  };

  const handleCloseRoom = async () => {
    try {
      await apiRequest(`/rooms/${roomId}`, { method: 'DELETE' });
      stopPlayer();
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
    return (
      <div className="space-y-4">
        <InlineProgress label="Connecting synchronized listening room..." />
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  if (joinStatus === 'PENDING_APPROVAL') {
    return (
      <div className="ss-surface mx-auto max-w-md p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-[var(--color-warning)]" />
        <h1 className="mt-4 text-xl font-bold">Waiting for Host Approval</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          This room requires host permission before entering. Your screen will automatically update if admitted.
        </p>
        <Link to="/dashboard" className="ss-btn ss-btn-secondary mt-5 inline-flex">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  if (joinStatus === 'ERROR' || !room) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <ErrorBanner message={error ?? 'Unable to connect to room'} />
        <div className="ss-card space-y-3 p-5">
          <p className="text-xs text-[var(--color-muted)]">If this room requires a passcode, enter it below and retry:</p>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={passcodePrompt}
              onChange={(e) => setPasscodePrompt(e.target.value)}
              placeholder="Room passcode"
              className="ss-input flex-1"
            />
            <button type="button" onClick={() => performJoin(passcodePrompt)} className="ss-btn ss-btn-primary">
              Retry Join
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeMedia = playback?.mediaRef ?? null;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left/Center Stage + Queue */}
      <div className="min-w-0 space-y-5 lg:col-span-8">
        <header className="ss-surface flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="ss-badge ss-badge-live">
                {room.mode} • {room.visibility}
              </span>
              <span className="ss-badge ss-badge-accent">Role: {roomRole}</span>
              <span className="ss-badge ss-badge-sync">
                {roomSyncStatus === 'RESYNCING'
                  ? 'RESYNCING...'
                  : `SYNCED ±${measuredDriftMs}ms • RTT ${syncTelemetry.rttMs}ms`}
              </span>
            </div>
            <h1 className="mt-1.5 truncate text-xl font-bold">{room.title}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/rooms/join/${room.inviteCode}`);
                pushToast('info', `Copied invite link (${room.inviteCode})`);
              }}
              className="ss-btn ss-btn-secondary min-h-8 px-2.5 py-1 text-xs"
            >
              <Copy className="h-3.5 w-3.5" /> {room.inviteCode}
            </button>
            <Link
              to={`/rooms/${room.id}/participants`}
              className="ss-btn ss-btn-secondary min-h-8 px-2.5 py-1 text-xs"
            >
              <Users className="h-3.5 w-3.5" /> Listeners ({room.participants.filter((p) => p.status === 'ACTIVE').length})
              {pendingKnocks.length > 0 && (
                <span className="ml-1 rounded-full bg-[var(--color-warning)] px-1.5 text-[10px] font-bold text-[#080B18]">
                  {pendingKnocks.length}
                </span>
              )}
            </Link>
            {isHostOrCohost && (
              <button
                type="button"
                onClick={() => setShowSettingsPanel(!showSettingsPanel)}
                className="ss-btn ss-btn-secondary min-h-8 px-2.5 py-1 text-xs"
              >
                <Settings className="h-3.5 w-3.5" /> Rules
              </button>
            )}
            <button
              type="button"
              onClick={handleLeave}
              className="ss-btn ss-btn-secondary min-h-8 px-2.5 py-1 text-xs"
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
              className="ss-btn ss-btn-danger min-h-8 px-2.5 py-1 text-xs"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
            {room.hostId === user?.id && (
              <button
                type="button"
                onClick={handleCloseRoom}
                className="ss-btn bg-[var(--color-danger)] px-3 py-1 text-xs text-white hover:opacity-90"
              >
                End Room
              </button>
            )}
          </div>
        </header>

        {showSettingsPanel && isHostOrCohost && room.settings && (
          <div className="ss-surface grid gap-3 border-[var(--color-border-strong)] p-4 text-xs sm:grid-cols-2">
            <label className="ss-subcard flex items-center justify-between p-3">
              <span>Lock room (block new entries)</span>
              <input
                type="checkbox"
                className="ss-checkbox"
                checked={room.settings.isLocked}
                onChange={(e) => updateRoomSetting({ isLocked: e.target.checked })}
              />
            </label>
            <label className="ss-subcard flex items-center justify-between p-3">
              <span>Require knock approval</span>
              <input
                type="checkbox"
                className="ss-checkbox"
                checked={room.settings.requireApproval}
                onChange={(e) => updateRoomSetting({ requireApproval: e.target.checked })}
              />
            </label>
            <div className="ss-subcard flex items-center justify-between gap-2 p-3">
              <span>Queue policy</span>
              <select
                value={room.settings.queuePolicy}
                onChange={(e) => updateRoomSetting({ queuePolicy: e.target.value })}
                className="ss-select w-auto px-2.5 py-1 text-xs"
              >
                <option value="COLLABORATIVE">Collaborative</option>
                <option value="HOST_ONLY">Host Only</option>
              </select>
            </div>
            <div className="ss-subcard flex items-center justify-between gap-2 p-3">
              <span>Chat slow mode (sec)</span>
              <select
                value={room.settings.slowModeSeconds}
                onChange={(e) => updateRoomSetting({ slowModeSeconds: Number(e.target.value) })}
                className="ss-select w-auto px-2.5 py-1 text-xs"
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
        <section className="ss-room-stage relative overflow-hidden p-4 sm:p-6">
          {floatingReactions.length > 0 && (
            <div className="pointer-events-none mb-2 flex flex-wrap justify-end gap-2 sm:absolute sm:right-4 sm:top-4 sm:mb-0">
              {floatingReactions.map((r) => (
                <span key={r.id} className="ss-subcard animate-bounce motion-reduce:animate-none rounded-full px-2.5 py-1 text-sm shadow">
                  {r.emoji} <span className="text-[10px] text-[var(--color-muted)]">@{r.username}</span>
                </span>
              ))}
            </div>
          )}

          {!activeMedia ? (
            <div className="py-10 text-center">
              <Disc3 className="mx-auto h-12 w-12 text-[var(--color-muted)] opacity-60" />
              <h2 className="mt-3 text-base font-semibold">Stage Idle</h2>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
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
                    playbackSessionId={playback?.playbackSessionId ?? null}
                    externalUrl={activeMedia.externalUrl}
                    isPlaying={playback?.status === 'PLAYING'}
                    seekPositionMs={ytExplicitSeekMs}
                    getExpectedPositionMs={getExpectedVideoPosMs}
                    scheduledAtServerMs={playback?.scheduledAtServerMs ?? null}
                    getEstimatedServerNow={getServerNowStable}
                    volume={playerVolume}
                    muted={playerMuted}
                    disableImplicitSyncCallbacks
                    onProgress={handleYtProgress}
                    onDriftMeasure={handleYtDriftMeasure}
                    onAutoplayBlocked={handleYtAutoplayBlocked}
                    onError={handleYtError}
                    onEnded={handleYtEnded}
                  />
                ) : activeMedia.provider === 'VIMEO' ? (
                  <div className="space-y-2">
                    <div className="relative overflow-hidden rounded-2xl bg-black">
                      <iframe
                        src={activeMedia.streamUrl}
                        title={activeMedia.title}
                        className="aspect-video w-full"
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                        onLoad={() => setLoadedVimeoKey(activeMedia.streamUrl ?? null)}
                      />
                      {loadedVimeoKey !== activeMedia.streamUrl && (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[rgba(8,11,24,0.85)] text-xs text-[var(--color-muted)]">
                          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-secondary)]" />
                          <span>Loading Vimeo player...</span>
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-amber-300">
                      Official {activeMedia.provider} embed player (AD-004b policy compliant; use provider controls).
                    </p>
                  </div>
                ) : (
                  <div className="relative overflow-hidden rounded-2xl bg-black">
                    <video
                      ref={videoRef}
                      src={activeMedia.streamUrl}
                      preload="auto"
                      playsInline
                      controls={isHostOrCohost}
                      muted={playerMuted}
                      className="aspect-video w-full"
                      onLoadedMetadata={(e) => {
                        if (!playback || playback.status !== 'PLAYING') return;
                        const expectedMs = computeAuthoritativeExpectedMs(playback, socketManager.getEstimatedServerNow());
                        if (Math.abs(e.currentTarget.currentTime * 1000 - expectedMs) > 450) {
                          e.currentTarget.currentTime = expectedMs / 1000;
                        }
                        if (e.currentTarget.paused) {
                          void e.currentTarget
                            .play()
                            .then(() => setPlayerAutoplayBlocked(false))
                            .catch(() => setPlayerAutoplayBlocked(true));
                        }
                      }}
                      onWaiting={() => {
                        if (playback?.status === 'PLAYING') {
                          setVideoBufferingKey(activeMedia.id);
                          if (videoStallTimerRef.current !== null) window.clearTimeout(videoStallTimerRef.current);
                          videoStallTimerRef.current = window.setTimeout(() => setVideoBufferingKey(null), 10_000);
                        }
                      }}
                      onStalled={() => {
                        if (playback?.status === 'PLAYING') setVideoBufferingKey(activeMedia.id);
                      }}
                      onCanPlay={() => {
                        if (videoStallTimerRef.current !== null) {
                          window.clearTimeout(videoStallTimerRef.current);
                          videoStallTimerRef.current = null;
                        }
                        setVideoBufferingKey(null);
                      }}
                      onPlaying={() => {
                        if (videoStallTimerRef.current !== null) {
                          window.clearTimeout(videoStallTimerRef.current);
                          videoStallTimerRef.current = null;
                        }
                        setVideoBufferingKey(null);
                        setPlayerAutoplayBlocked(false);
                      }}
                      onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        setPlayerProgress(Math.floor(el.currentTime * 1000), Math.floor((el.duration || 0) * 1000) || activeMedia.durationMs);
                      }}
                      onEnded={() => isHostOrCohost && sendSyncCommand('NEXT')}
                    />
                    {videoBufferingKey === activeMedia.id && playback?.status === 'PLAYING' && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(139,92,246,0.35)] bg-[rgba(8,11,24,0.86)] px-3 py-1 text-[11px] font-medium text-[#F8FAFC] backdrop-blur-xs"
                      >
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-secondary)]" />
                        <span>Buffering video...</span>
                      </div>
                    )}
                    {playerAutoplayBlocked && playback?.status === 'PLAYING' && (
                      <button
                        type="button"
                        onClick={() => {
                          const el = videoRef.current;
                          if (el) {
                            void el.play().then(() => setPlayerAutoplayBlocked(false)).catch(() => undefined);
                          }
                        }}
                        className="ss-btn absolute bottom-3 left-3 bg-[rgba(245,158,11,0.9)] px-3 py-1.5 text-xs font-semibold text-[#080B18]"
                      >
                        <Play className="h-3.5 w-3.5" /> Browser paused autoplay — Click to Play
                      </button>
                    )}
                  </div>
                )
              )}

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="ss-art-thumb h-16 w-16">
                    {activeMedia.artworkUrl ? (
                      <img src={activeMedia.artworkUrl} alt={activeMedia.title} className="h-full w-full object-cover" />
                    ) : activeMedia.mediaType === 'VIDEO' ? (
                      <Video className="h-7 w-7 text-[var(--color-secondary)]" />
                    ) : (
                      <Disc3 className="h-7 w-7 text-[var(--color-primary)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="ss-badge ss-badge-success">
                      {playback?.status} • {activeMedia.provider}
                    </span>
                    <h2 className="mt-1 text-lg font-bold">{activeMedia.title}</h2>
                    <RoomStageTimeLabel artistName={activeMedia.artistName} fallbackDurationMs={activeMedia.durationMs} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isHostOrCohost && (
                    <RoomSeekControl durationMs={activeMedia.durationMs} onSeek={handleSliderSeek} />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      socketManager.calibrateClock();
                      requestAuthoritativeResync();
                      if (playback) syncAudioStoreWithRoom(playback, { force: true });
                    }}
                    className="ss-btn ss-btn-secondary min-h-8 px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Resync
                  </button>
                  {isHostOrCohost && (
                    <>
                      <button
                        type="button"
                        onClick={() => sendSyncCommand(playback?.status === 'PLAYING' ? 'PAUSE' : 'PLAY')}
                        className="ss-btn ss-btn-primary text-xs"
                      >
                        {playback?.status === 'PLAYING' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        {playback?.status === 'PLAYING' ? 'Pause Sync' : 'Play Sync'}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendSyncCommand('NEXT')}
                        className="ss-btn ss-btn-secondary text-xs"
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
        <section className="ss-surface space-y-5 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Room Queue ({room.queueItems.length})</h2>
            <span className="text-xs text-[var(--color-muted)]">Policy: {room.settings?.queuePolicy ?? 'COLLABORATIVE'}</span>
          </div>

          {room.queueItems.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)]">Queue is empty. Pick a CC release below to queue it up.</p>
          ) : (
            <div className="space-y-2">
              {room.queueItems.map((q) => (
                <div key={q.id} className="ss-subcard flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {q.status === 'PLAYING' && <span className="mr-1.5 text-[var(--color-success)]">[NOW]</span>}
                      {q.mediaRef.title}
                    </p>
                    <p className="truncate text-[var(--color-muted)]">
                      {q.mediaRef.artistName} • queued by @{q.addedBy?.username ?? 'member'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isHostOrCohost && q.status !== 'PLAYING' && (
                      <button
                        type="button"
                        onClick={() => sendSyncCommand('LOAD_ITEM', { mediaRefId: q.mediaRef.id, queueItemId: q.id })}
                        className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs"
                      >
                        Play Now
                      </button>
                    )}
                    {(isHostOrCohost || q.addedBy?.id === user?.id) && (
                      <button
                        type="button"
                        aria-label="Remove queued item"
                        onClick={() => removeQueueTrack(q.id)}
                        className="ss-btn ss-btn-ghost min-h-7 p-1 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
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
          <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-highlight)]">
                <Video className="h-3.5 w-3.5" /> Search YouTube Music for Room
              </h3>
              {ytMode && (
                <span className="ss-badge text-[10px] uppercase">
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
              className="ss-input text-xs"
            />
            {ytSearchError && <ErrorBanner message={ytSearchError} />}
            {ytSearchLoading ? (
              <LoadingSkeleton rows={2} />
            ) : ytSearchResults.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {ytSearchResults.map((track) => (
                  <div
                    key={track.id}
                    className="ss-subcard flex items-center justify-between gap-2 p-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {track.artworkUrl && (
                        <img
                          src={track.artworkUrl}
                          alt={track.title}
                          loading="lazy"
                          decoding="async"
                          className="h-10 w-14 shrink-0 rounded object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-medium">{track.title}</p>
                        <p className="truncate text-[11px] text-[var(--color-muted)]">
                          {track.artistName} • {formatMs(track.durationMs)} • {track.externalId}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => addQueueTrack(track.id)}
                        className="ss-btn ss-btn-primary min-h-7 px-2 py-1 text-[11px]"
                      >
                        <ListPlus className="h-3 w-3" /> Queue
                      </button>
                      {isHostOrCohost && (
                        <button
                          type="button"
                          onClick={() => sendSyncCommand('LOAD_ITEM', { mediaRefId: track.id })}
                          className="ss-btn ss-btn-highlight min-h-7 px-2 py-1 text-[11px]"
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
          <div className="border-t border-[var(--color-border)] pt-4">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-secondary)]">
              <Sparkles className="h-3.5 w-3.5" /> Add Synchronized CC / Jamendo Media
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {catalogTracks.slice(0, 6).map((track) => (
                <div
                  key={track.id}
                  className="ss-subcard flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{track.title}</p>
                    <p className="truncate text-[var(--color-muted)]">{track.artistName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addQueueTrack(track.id)}
                    className="ss-btn ss-btn-primary min-h-7 shrink-0 px-2.5 py-1 text-[11px]"
                  >
                    <ListPlus className="h-3.5 w-3.5" /> Queue
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Playlist Queue into Room (FR-PLST-008) */}
          {userPlaylists.length > 0 && (
            <div className="border-t border-[var(--color-border)] pt-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Queue One of Your Playlists
              </h3>
              <div className="flex gap-2">
                <select
                  value={selectedPlaylistId}
                  onChange={(e) => setSelectedPlaylistId(e.target.value)}
                  className="ss-select min-w-0 flex-1 text-xs"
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
                  className="ss-btn ss-btn-primary shrink-0 text-xs"
                >
                  Push Playlist
                </button>
              </div>
            </div>
          )}

          {/* Policy-Safe External Link Validator */}
          <div className="border-t border-[var(--color-border)] pt-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
              <Link2 className="h-3.5 w-3.5" /> Share External Watch/Audio Reference Link
            </h3>
            <form onSubmit={handleValidateExternalUrl} className="flex gap-2">
              <input
                type="url"
                value={externalUrlInput}
                onChange={(e) => setExternalUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                className="ss-input min-w-0 flex-1 text-xs"
              />
              <button type="submit" className="ss-btn ss-btn-secondary shrink-0 text-xs">
                Validate
              </button>
            </form>
            {validatedExternal && (
              <div className="ss-subcard mt-3 space-y-2 border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.08)] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{validatedExternal.provider}:</strong> {validatedExternal.licenseInfo ?? 'Official embed player'}
                  </span>
                  <div className="flex items-center gap-2">
                    {validatedExternal.provider === 'YOUTUBE' && (
                      <button
                        type="button"
                        onClick={() => addQueueTrack(validatedExternal.id)}
                        className="ss-btn ss-btn-primary min-h-7 px-2.5 py-1 text-[11px]"
                      >
                        Add to Room Queue
                      </button>
                    )}
                    {validatedExternal.externalUrl && (
                      <a
                        href={validatedExternal.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--color-secondary)] underline"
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
            <div className="border-t border-[var(--color-border)] pt-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Recently Played in Room ({room.playedHistory.length})
              </h3>
              <div className="space-y-1.5 text-xs">
                {room.playedHistory.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="ss-subcard flex items-center justify-between px-3 py-1.5">
                    <span className="truncate">
                      {entry.mediaRef.title} — <span className="text-[var(--color-muted)]">{entry.mediaRef.artistName}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--color-muted)]">{entry.mediaRef.provider}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Live Chat & Reactions */}
      <aside className="ss-chat-panel flex h-[440px] flex-col sm:h-[560px] lg:col-span-4 lg:h-[680px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <MessageSquare className="h-4 w-4 text-[var(--color-secondary)]" /> Live Room Chat
          </h2>
          <div className="flex gap-1">
            {['🔥', '🎵', '👏', '💜'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React ${emoji}`}
                onClick={() => socketManager.getSocket()?.emit('chat:react', { roomId, emoji })}
                className="rounded-lg bg-[var(--color-card)] px-2 py-1 text-xs transition hover:bg-[var(--color-card-hover)]"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs sm:p-4">
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={msg.messageType === 'SYSTEM' ? 'ss-chat-system' : 'ss-chat-bubble'}
            >
              {msg.messageType === 'TEXT' ? (
                <>
                  {msg.replyTo && (
                    <p className="mb-1 border-l-2 border-[var(--color-primary)] pl-2 text-[11px] text-[var(--color-muted)]">
                      Replying to @{msg.replyTo.sender?.username ?? 'user'}: {msg.replyTo.content}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-secondary)]">
                      {msg.sender?.profile?.displayName ?? msg.sender?.username ?? 'User'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        className="text-[10px] text-[var(--color-muted)] hover:text-[var(--color-text)]"
                      >
                        Reply
                      </button>
                      {(isHostOrCohost || msg.sender?.id === user?.id) && (
                        <button
                          type="button"
                          aria-label="Delete message"
                          onClick={() => socketManager.getSocket()?.emit('chat:delete', { roomId, messageId: msg.id })}
                          className="text-[var(--color-muted)] hover:text-[var(--color-danger)]"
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
                          className="text-[var(--color-muted)] hover:text-[var(--color-warning)]"
                        >
                          <Flag className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 break-words text-[var(--color-text)]">{msg.content}</p>
                </>
              ) : (
                <span>{msg.content}</span>
              )}
            </div>
          ))}
        </div>

        <div className="border-t border-[var(--color-border)] p-3">
          {typingUsers.length > 0 && (
            <p className="mb-1.5 text-[11px] text-[var(--color-muted)]">{typingUsers.join(', ')} typing...</p>
          )}
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-[rgba(139,92,246,0.14)] px-2.5 py-1 text-[11px] text-[var(--color-text)]">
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
              className="ss-input min-w-0 flex-1 py-2 text-xs"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="ss-btn ss-btn-primary min-h-8 px-3 py-2"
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
          <Link to={`/rooms/${roomId}`} className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
            ← Back to Live Stage ({room.title})
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Participants &amp; Invitations</h1>
        </div>
        {isHostOrCohost && (
          <button
            type="button"
            onClick={rotateInvite}
            className="ss-btn ss-btn-secondary text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Rotate Invite Code ({room.inviteCode})
          </button>
        )}
      </div>

      {isHostOrCohost && pending.length > 0 && (
        <section className="ss-surface border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.08)] p-4">
          <h2 className="mb-3 text-sm font-bold text-[var(--color-warning)]">Knock Approval Queue ({pending.length})</h2>
          <div className="space-y-2">
            {pending.map((p) => (
              <div key={p.id} className="ss-subcard flex items-center justify-between gap-2 px-3.5 py-2 text-sm">
                <span>
                  {p.account.profile?.displayName ?? p.account.username} (@{p.account.username})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => knockDecision(p.accountId, true)}
                    className="ss-btn ss-badge-success min-h-7 px-3 py-1 text-xs font-semibold"
                  >
                    <Check className="h-3.5 w-3.5" /> Admit
                  </button>
                  <button
                    type="button"
                    onClick={() => knockDecision(p.accountId, false)}
                    className="ss-btn ss-btn-danger min-h-7 px-3 py-1 text-xs"
                  >
                    <X className="h-3.5 w-3.5" /> Deny
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="ss-surface p-5">
        <h2 className="mb-3 text-base font-bold">Active Listeners ({active.length})</h2>
        <div className="space-y-2">
          {active.map((p) => (
            <div key={p.id} className="ss-subcard flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <Link to={`/profile/${p.account.username}`} className="font-semibold hover:text-[var(--color-secondary)]">
                  {p.account.profile?.displayName ?? p.account.username}
                </Link>
                <span className="ss-badge ml-2 text-[11px]">
                  {p.roomRole}
                </span>
                {p.isMutedInChat && (
                  <span className="ss-badge ss-badge-danger ml-2 text-[11px]">Muted</span>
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
                        className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs"
                      >
                        <Shield className="h-3.5 w-3.5" /> {p.roomRole === 'CO_HOST' ? 'Remove Co-Host' : 'Make Co-Host'}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/transfer-host', { userId: p.accountId }, 'Transferred room host')}
                        className="ss-btn ss-badge-warning min-h-7 px-2.5 py-1 text-xs font-semibold"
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
                        className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs"
                      >
                        <VolumeX className="h-3.5 w-3.5" /> {p.isMutedInChat ? 'Unmute' : 'Mute Chat'}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/kick', { userId: p.accountId }, 'Participant kicked')}
                        className="ss-btn ss-badge-warning min-h-7 px-2.5 py-1 text-xs font-semibold"
                      >
                        Kick
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateUser('/ban', { userId: p.accountId }, 'Participant banned')}
                        className="ss-btn ss-btn-danger min-h-7 px-2.5 py-1 text-xs"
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
                    className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="ss-surface p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Plus className="h-4 w-4 text-[var(--color-primary)]" /> Invite Friends
        </h2>
        {friends.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">Connect with friends to send one-click room invitations.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {friends.map((f) => (
              <div key={f.id} className="ss-subcard flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                <span className="min-w-0 truncate">
                  {f.displayName} <span className="text-xs text-[var(--color-muted)]">@{f.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => inviteFriend(f.id)}
                  className="ss-btn ss-btn-primary min-h-7 shrink-0 px-3 py-1 text-xs"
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
