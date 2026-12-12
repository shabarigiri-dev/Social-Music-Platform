import { create } from 'zustand';

export interface MediaTrack {
  id: string;
  provider: 'JAMENDO' | 'SPOTIFY' | 'YOUTUBE' | 'VIMEO' | 'SAMPLE_CC';
  externalId: string;
  mediaType: 'TRACK' | 'VIDEO';
  title: string;
  artistName: string;
  artistExternalId?: string | null;
  albumTitle?: string | null;
  category?: string | null;
  durationMs: number;
  artworkUrl?: string | null;
  streamUrl?: string | null;
  externalUrl?: string | null;
  licenseInfo?: string | null;
}

interface PlayerState {
  currentTrack: MediaTrack | null;
  queue: MediaTrack[];
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  autoplayBlocked: boolean;
  errorMessage: string | null;
  activeRoomId: string | null;
  roomSyncStatus: 'IDLE' | 'SYNCED' | 'RESYNCING' | 'RESTRICTED';
  seekRequestMs: number | null;
  playbackRate: number;
  playTrack: (track: MediaTrack, queue?: MediaTrack[]) => void;
  setQueue: (queue: MediaTrack[]) => void;
  setIsPlaying: (playing: boolean) => void;
  setProgress: (positionMs: number, durationMs: number) => void;
  requestSeek: (positionMs: number | null) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  setAutoplayBlocked: (blocked: boolean) => void;
  setError: (msg: string | null) => void;
  setRoomSync: (roomId: string | null, status: PlayerState['roomSyncStatus']) => void;
  setPlaybackRate: (rate: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  stop: () => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  queue: [],
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeat: false,
  autoplayBlocked: false,
  errorMessage: null,
  activeRoomId: null,
  roomSyncStatus: 'IDLE',
  seekRequestMs: null,
  playbackRate: 1.0,

  playTrack: (track, queue) =>
    set((state) => ({
      currentTrack: track,
      queue: queue ?? (state.queue.some((t) => t.id === track.id) ? state.queue : [track, ...state.queue]),
      isPlaying: true,
      positionMs: 0,
      durationMs: track.durationMs,
      errorMessage: null,
      autoplayBlocked: false,
      activeRoomId: null,
      roomSyncStatus: 'IDLE',
    })),

  setQueue: (queue) => set({ queue }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setProgress: (positionMs, durationMs) => set({ positionMs, durationMs }),
  requestSeek: (seekRequestMs) => set({ seekRequestMs }),
  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)), muted: volume === 0 }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  toggleRepeat: () => set((s) => ({ repeat: !s.repeat })),
  setAutoplayBlocked: (autoplayBlocked) => set({ autoplayBlocked }),
  setError: (errorMessage) => set({ errorMessage }),
  setRoomSync: (activeRoomId, roomSyncStatus) => set({ activeRoomId, roomSyncStatus }),
  setPlaybackRate: (playbackRate) => set({ playbackRate: Math.max(0.95, Math.min(1.05, playbackRate)) }),

  nextTrack: () => {
    const { currentTrack, queue, shuffle, repeat } = get();
    if (!currentTrack || queue.length === 0) return;
    if (repeat) {
      set({ seekRequestMs: 0, isPlaying: true });
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    let nextIdx = idx + 1;
    if (shuffle && queue.length > 1) {
      nextIdx = Math.floor(Math.random() * queue.length);
    }
    if (nextIdx >= queue.length) nextIdx = 0;
    const next = queue[nextIdx];
    if (next) {
      set({
        currentTrack: next,
        isPlaying: true,
        positionMs: 0,
        durationMs: next.durationMs,
        errorMessage: null,
      });
    }
  },

  prevTrack: () => {
    const { currentTrack, queue, positionMs } = get();
    if (!currentTrack || queue.length === 0) return;
    if (positionMs > 4000) {
      set({ seekRequestMs: 0 });
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prev = queue[prevIdx];
    if (prev) {
      set({
        currentTrack: prev,
        isPlaying: true,
        positionMs: 0,
        durationMs: prev.durationMs,
        errorMessage: null,
      });
    }
  },

  stop: () =>
    set({
      currentTrack: null,
      isPlaying: false,
      positionMs: 0,
      durationMs: 0,
      activeRoomId: null,
      roomSyncStatus: 'IDLE',
      playbackRate: 1.0,
      errorMessage: null,
    }),
}));
