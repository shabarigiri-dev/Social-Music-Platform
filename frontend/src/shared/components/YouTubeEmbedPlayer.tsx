import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Play, Video } from 'lucide-react';

export interface YouTubePlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  loadVideoById: (opts: { videoId: string; startSeconds?: number } | string) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number } | string) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YouTubePlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YouTubeNamespace> | null = null;

export function resetYouTubeApiLoaderForTest(): void {
  apiLoadPromise = null;
}

export function loadYouTubeIframeApi(): Promise<YouTubeNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YouTubeNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    const timeoutId = window.setTimeout(() => {
      apiLoadPromise = null;
      reject(new Error('Timed out loading the official YouTube IFrame Player API'));
    }, 10_000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevReady === 'function') {
        prevReady();
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        apiLoadPromise = null;
        reject(new Error('YouTube IFrame API loaded without YT.Player'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        apiLoadPromise = null;
        reject(new Error('Failed to load YouTube IFrame Player API script'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

function mapYouTubeErrorCode(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid YouTube video ID or playback parameter.';
    case 5:
      return 'YouTube HTML5 player encountered a playback error.';
    case 100:
      return 'This YouTube video was removed or marked private.';
    case 101:
    case 150:
      return 'The video owner disabled embedded playback for this YouTube video.';
    default:
      return `YouTube player reported an unexpected error (code ${code}).`;
  }
}

export interface YouTubeEmbedPlayerProps {
  videoId: string;
  title: string;
  externalUrl?: string | null;
  isPlaying: boolean;
  seekPositionMs?: number | null;
  expectedPositionMs?: number;
  scheduledAtServerMs?: number | null;
  getEstimatedServerNow?: () => number;
  driftToleranceMs?: number;
  volume?: number;
  muted?: boolean;
  compact?: boolean;
  onProgress?: (positionMs: number, durationMs: number) => void;
  onPlaybackChange?: (playing: boolean, positionMs: number) => void;
  onDriftMeasure?: (driftMs: number) => void;
  onAutoplayBlocked?: () => void;
  onError?: (message: string) => void;
  onEnded?: () => void;
}

const DEFAULT_DRIFT_TOLERANCE_MS = 420;
const SEEK_COOLDOWN_MS = 1800;

export function YouTubeEmbedPlayer({
  videoId,
  title,
  externalUrl,
  isPlaying,
  seekPositionMs = null,
  expectedPositionMs = 0,
  scheduledAtServerMs = null,
  getEstimatedServerNow,
  driftToleranceMs = DEFAULT_DRIFT_TOLERANCE_MS,
  volume = 0.8,
  muted = false,
  compact = false,
  onProgress,
  onPlaybackChange,
  onDriftMeasure,
  onAutoplayBlocked,
  onError,
  onEnded,
}: YouTubeEmbedPlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string>('');
  const suppressCallbackUntilRef = useRef<number>(0);
  const lastCorrectiveSeekAtRef = useRef<number>(0);
  const scheduledStartTimerRef = useRef<number | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const expectedPosRef = useRef(expectedPositionMs);
  const callbacksRef = useRef({
    onProgress,
    onPlaybackChange,
    onDriftMeasure,
    onAutoplayBlocked,
    onError,
    onEnded,
  });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    volumeRef.current = volume;
    mutedRef.current = muted;
    expectedPosRef.current = expectedPositionMs;
    callbacksRef.current = {
      onProgress,
      onPlaybackChange,
      onDriftMeasure,
      onAutoplayBlocked,
      onError,
      onEnded,
    };
  });

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoplayNotice, setAutoplayNotice] = useState(false);

  const clearScheduledTimer = () => {
    if (scheduledStartTimerRef.current !== null) {
      window.clearTimeout(scheduledStartTimerRef.current);
      scheduledStartTimerRef.current = null;
    }
  };

  // Initialize official YT.Player once per mount
  useEffect(() => {
    let cancelled = false;
    const container = hostRef.current;
    if (!container) return;

    void Promise.resolve().then(() => {
      if (!cancelled) {
        setLoading(true);
        setErrorMsg(null);
      }
    });

    void loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        const mountEl = document.createElement('div');
        hostRef.current.replaceChildren(mountEl);

        const initialVideoId = videoId;
        loadedVideoIdRef.current = initialVideoId;

        const instance = new YT.Player(mountEl, {
          videoId: initialVideoId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube.com',
          playerVars: {
            controls: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              const p = ev.target;
              playerRef.current = p;
              readyRef.current = true;
              setLoading(false);

              if (mutedRef.current) p.mute();
              else p.unMute();
              p.setVolume(Math.round(volumeRef.current * 100));

              const startSec = Math.max(0, expectedPosRef.current / 1000);
              if (startSec > 0.5) {
                suppressCallbackUntilRef.current = Date.now() + 850;
                p.seekTo(startSec, true);
              }
              if (isPlayingRef.current) {
                suppressCallbackUntilRef.current = Date.now() + 850;
                p.playVideo();
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const state = ev.data;
              const posMs = Math.floor((ev.target.getCurrentTime?.() ?? 0) * 1000);
              const durMs = Math.floor((ev.target.getDuration?.() ?? 0) * 1000);

              if (state === 1) {
                setAutoplayNotice(false);
                setErrorMsg(null);
                callbacksRef.current.onProgress?.(posMs, durMs);
                if (Date.now() > suppressCallbackUntilRef.current) {
                  callbacksRef.current.onPlaybackChange?.(true, posMs);
                }
              } else if (state === 2) {
                callbacksRef.current.onProgress?.(posMs, durMs);
                if (Date.now() > suppressCallbackUntilRef.current) {
                  callbacksRef.current.onPlaybackChange?.(false, posMs);
                }
              } else if (state === 0) {
                callbacksRef.current.onEnded?.();
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              const msg = mapYouTubeErrorCode(ev.data);
              setLoading(false);
              setErrorMsg(msg);
              callbacksRef.current.onError?.(msg);
            },
          },
        });

        playerRef.current = instance;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to load YouTube player';
        setLoading(false);
        setErrorMsg(msg);
        callbacksRef.current.onError?.(msg);
      });

    return () => {
      cancelled = true;
      readyRef.current = false;
      clearScheduledTimer();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch videos smoothly without destroying the player instance
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || !videoId) return;
    if (loadedVideoIdRef.current === videoId) return;

    loadedVideoIdRef.current = videoId;
    const startSeconds = Math.max(0, expectedPosRef.current / 1000);
    suppressCallbackUntilRef.current = Date.now() + 950;
    lastCorrectiveSeekAtRef.current = Date.now();
    void Promise.resolve().then(() => {
      setErrorMsg(null);
      setAutoplayNotice(false);
    });

    if (isPlayingRef.current) {
      p.loadVideoById({ videoId, startSeconds });
    } else {
      p.cueVideoById({ videoId, startSeconds });
    }
  }, [videoId]);

  // Sync play/pause + support future scheduled start timestamps cleanly
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;

    clearScheduledTimer();
    const currentState = p.getPlayerState?.();

    if (isPlaying && currentState !== 1 && currentState !== 3) {
      const serverNow = getEstimatedServerNow ? getEstimatedServerNow() : Date.now();
      const leadDelay = scheduledAtServerMs ? Math.max(0, Math.min(1200, scheduledAtServerMs - serverNow)) : 0;

      const startPlayback = () => {
        suppressCallbackUntilRef.current = Date.now() + 800;
        p.playVideo();
      };

      if (leadDelay > 20) {
        scheduledStartTimerRef.current = window.setTimeout(startPlayback, leadDelay);
      } else {
        startPlayback();
      }

      const checkTimer = window.setTimeout(() => {
        const afterState = p.getPlayerState?.();
        if (isPlayingRef.current && afterState !== 1 && afterState !== 3 && !errorMsg) {
          setAutoplayNotice(true);
          callbacksRef.current.onAutoplayBlocked?.();
        }
      }, 1500 + leadDelay);
      return () => {
        clearScheduledTimer();
        window.clearTimeout(checkTimer);
      };
    }

    if (!isPlaying && (currentState === 1 || currentState === 3)) {
      suppressCallbackUntilRef.current = Date.now() + 750;
      p.pauseVideo();
    }
    return undefined;
  }, [isPlaying, scheduledAtServerMs, getEstimatedServerNow, errorMsg]);

  // Explicit seek requests
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || seekPositionMs === null || seekPositionMs === undefined) return;
    suppressCallbackUntilRef.current = Date.now() + 750;
    lastCorrectiveSeekAtRef.current = Date.now();
    p.seekTo(Math.max(0, seekPositionMs / 1000), true);
  }, [seekPositionMs]);

  // Controlled high-precision drift correction for synchronized rooms (<= ~420ms tolerance with cooldown)
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || expectedPositionMs === undefined || expectedPositionMs === null) return;
    const currentMs = (p.getCurrentTime?.() ?? 0) * 1000;
    const driftMs = Math.round(currentMs - expectedPositionMs);
    callbacksRef.current.onDriftMeasure?.(driftMs);

    const now = Date.now();
    if (Math.abs(driftMs) > driftToleranceMs && now - lastCorrectiveSeekAtRef.current >= SEEK_COOLDOWN_MS) {
      suppressCallbackUntilRef.current = now + 750;
      lastCorrectiveSeekAtRef.current = now;
      // Add slight buffer lead (~100ms) when catching up live playback so post-seek play lands closer to target
      const targetSec = Math.max(0, (expectedPositionMs + (isPlayingRef.current ? 100 : 0)) / 1000);
      p.seekTo(targetSec, true);
    }
  }, [expectedPositionMs, driftToleranceMs]);

  // Volume & mute synchronization
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (muted) p.mute();
    else p.unMute();
    p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
  }, [volume, muted]);

  // Progress & drift polling while playing
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      if (p.getPlayerState?.() === 1) {
        const posMs = Math.floor((p.getCurrentTime?.() ?? 0) * 1000);
        const durMs = Math.floor((p.getDuration?.() ?? 0) * 1000);
        callbacksRef.current.onProgress?.(posMs, durMs);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const watchUrl = externalUrl || `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

  return (
    <div className="space-y-2" data-testid="youtube-embed-player">
      <div className="ss-artwork-frame bg-black">
        <div
          ref={hostRef}
          aria-label={`YouTube player: ${title}`}
          className={compact ? 'aspect-video w-full' : 'aspect-video w-full'}
        />

        {loading && !errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[rgba(8,11,24,0.88)] text-xs text-[var(--color-muted)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--color-highlight)]" />
            <span>Loading official YouTube player...</span>
          </div>
        )}

        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[rgba(8,11,24,0.95)] p-4 text-center">
            <Video className="h-7 w-7 text-[var(--color-highlight)]" />
            <p className="text-xs font-medium text-[#F8FAFC]">{errorMsg}</p>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ss-btn ss-btn-highlight text-xs"
            >
              Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Video className="h-3.5 w-3.5 text-[var(--color-highlight)]" />
          Official YouTube IFrame Player • Video ID: <code className="text-[var(--color-text)]">{videoId}</code>
        </span>
        {autoplayNotice && (
          <button
            type="button"
            onClick={() => {
              const p = playerRef.current;
              setAutoplayNotice(false);
              if (p) {
                p.playVideo();
              }
            }}
            className="ss-btn bg-[rgba(245,158,11,0.2)] px-2.5 py-1 text-xs font-semibold text-amber-200 hover:bg-[rgba(245,158,11,0.3)]"
          >
            <Play className="h-3 w-3" /> Browser paused autoplay — Click to Play
          </button>
        )}
      </div>
    </div>
  );
}
