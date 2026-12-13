import React, { useEffect, useRef, useState } from 'react';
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

const YT_IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';
let apiLoadPromise: Promise<YouTubeNamespace> | null = null;

export function resetYouTubeApiLoaderForTest(): void {
  apiLoadPromise = null;
}

/**
 * Idempotently pre-warms the official YouTube IFrame Player API script before
 * a user enters or starts a video inside a Watch-Together room.
 */
export function warmYouTubeIframeApi(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.YT?.Player || apiLoadPromise) return;
  void loadYouTubeIframeApi().catch(() => undefined);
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
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${YT_IFRAME_API_SRC}"]`);
    const timeoutId = window.setTimeout(() => {
      apiLoadPromise = null;
      reject(new Error('Timed out loading the official YouTube IFrame Player API'));
    }, 12_000);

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
      script.src = YT_IFRAME_API_SRC;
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
  playbackSessionId?: string | null;
  externalUrl?: string | null;
  isPlaying: boolean;
  seekPositionMs?: number | null;
  expectedPositionMs?: number;
  getExpectedPositionMs?: () => number;
  scheduledAtServerMs?: number | null;
  getEstimatedServerNow?: () => number;
  driftToleranceMs?: number;
  volume?: number;
  muted?: boolean;
  compact?: boolean;
  disableImplicitSyncCallbacks?: boolean;
  onProgress?: (positionMs: number, durationMs: number) => void;
  onPlaybackChange?: (playing: boolean, positionMs: number) => void;
  onDriftMeasure?: (driftMs: number) => void;
  onAutoplayBlocked?: () => void;
  onError?: (message: string) => void;
  onEnded?: () => void;
}

// YouTube only exposes coarse playback rates (0.25x steps), so minor drift (< 1500 ms) is
// monitored smoothly and only sustained drift above 1500 ms performs a rate-limited seek recovery.
const DEFAULT_SEEK_RECOVERY_THRESHOLD_MS = 1500;
const SEEK_COOLDOWN_MS = 6000;
const PROGRAMMATIC_SUPPRESS_MS = 1600;
const BUFFER_STALL_TIMEOUT_MS = 10_000;
const MAX_LEAD_DELAY_MS = 1200;

function YouTubeEmbedPlayerComponent({
  videoId,
  title,
  playbackSessionId = null,
  externalUrl,
  isPlaying,
  seekPositionMs = null,
  expectedPositionMs = 0,
  getExpectedPositionMs,
  scheduledAtServerMs = null,
  getEstimatedServerNow,
  driftToleranceMs = DEFAULT_SEEK_RECOVERY_THRESHOLD_MS,
  volume = 0.8,
  muted = false,
  compact = false,
  disableImplicitSyncCallbacks = false,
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
  const loadedSessionKeyRef = useRef<string>('');
  const prevPlayerStateRef = useRef<number>(-1);
  const suppressCallbackUntilRef = useRef<number>(0);
  const lastCorrectiveSeekAtRef = useRef<number>(0);
  const scheduledStartTimerRef = useRef<number | null>(null);
  const autoplayCheckTimerRef = useRef<number | null>(null);
  const bufferStallTimerRef = useRef<number | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const expectedPosRef = useRef(expectedPositionMs);
  const scheduledAtRef = useRef(scheduledAtServerMs);
  const driftToleranceRef = useRef(driftToleranceMs);
  const disableImplicitSyncRef = useRef(disableImplicitSyncCallbacks);
  const getExpectedPosFnRef = useRef(getExpectedPositionMs);
  const getServerNowFnRef = useRef(getEstimatedServerNow);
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
    scheduledAtRef.current = scheduledAtServerMs;
    driftToleranceRef.current = driftToleranceMs;
    disableImplicitSyncRef.current = disableImplicitSyncCallbacks;
    getExpectedPosFnRef.current = getExpectedPositionMs;
    getServerNowFnRef.current = getEstimatedServerNow;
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
  const [buffering, setBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoplayNotice, setAutoplayNotice] = useState(false);

  const clearScheduledTimers = () => {
    if (scheduledStartTimerRef.current !== null) {
      window.clearTimeout(scheduledStartTimerRef.current);
      scheduledStartTimerRef.current = null;
    }
    if (autoplayCheckTimerRef.current !== null) {
      window.clearTimeout(autoplayCheckTimerRef.current);
      autoplayCheckTimerRef.current = null;
    }
  };

  const clearBufferStallTimer = () => {
    if (bufferStallTimerRef.current !== null) {
      window.clearTimeout(bufferStallTimerRef.current);
      bufferStallTimerRef.current = null;
    }
  };

  const resolveAuthoritativePosMs = (): number => {
    if (getExpectedPosFnRef.current) {
      return Math.max(0, getExpectedPosFnRef.current());
    }
    return Math.max(0, expectedPosRef.current);
  };

  const runDriftCheckAndCorrection = (targetStateOverride?: number) => {
    const p = playerRef.current;
    if (!p || !readyRef.current || !isPlayingRef.current) return;
    const pState = targetStateOverride ?? p.getPlayerState?.();
    // Never treat BUFFERING (3), UNSTARTED (-1), or CUED (5) as sync drift
    if (pState !== 1) return;

    const now = Date.now();
    const expectedMs = resolveAuthoritativePosMs();
    const currentMs = (p.getCurrentTime?.() ?? 0) * 1000;
    const driftMs = Math.round(currentMs - expectedMs);
    callbacksRef.current.onDriftMeasure?.(driftMs);

    if (now < suppressCallbackUntilRef.current) return;

    const thresholdMs = Math.max(750, driftToleranceRef.current);
    if (Math.abs(driftMs) > thresholdMs && now - lastCorrectiveSeekAtRef.current >= SEEK_COOLDOWN_MS) {
      suppressCallbackUntilRef.current = now + PROGRAMMATIC_SUPPRESS_MS;
      lastCorrectiveSeekAtRef.current = now;
      const targetSec = Math.max(0, (expectedMs + 120) / 1000);
      p.seekTo(targetSec, true);
    }
  };

  // Initialize a single official YT.Player per mount lifecycle (never destroyed on ordinary renders)
  useEffect(() => {
    let cancelled = false;
    const container = hostRef.current;
    if (!container) return;

    void Promise.resolve().then(() => {
      if (!cancelled) {
        setLoading(true);
        setBuffering(false);
        setErrorMsg(null);
      }
    });

    void loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        const mountEl = document.createElement('div');
        hostRef.current.replaceChildren(mountEl);

        const initialVideoId = videoId;
        loadedSessionKeyRef.current = `${initialVideoId}:${playbackSessionId ?? ''}`;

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

              const targetMs = resolveAuthoritativePosMs();
              const startSec = Math.max(0, targetMs / 1000);
              if (startSec > 0.5) {
                suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
                lastCorrectiveSeekAtRef.current = Date.now();
                p.seekTo(startSec, true);
              }

              if (isPlayingRef.current) {
                const serverNow = getServerNowFnRef.current ? getServerNowFnRef.current() : Date.now();
                const sched = scheduledAtRef.current;
                const leadDelay = sched ? Math.max(0, Math.min(MAX_LEAD_DELAY_MS, sched - serverNow)) : 0;

                const issueReadyPlay = () => {
                  if (cancelled || !isPlayingRef.current) return;
                  const stateNow = p.getPlayerState?.();
                  if (stateNow !== 1 && stateNow !== 3) {
                    suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
                    p.playVideo();
                  }
                  autoplayCheckTimerRef.current = window.setTimeout(() => {
                    if (cancelled || !isPlayingRef.current) return;
                    const s = p.getPlayerState?.();
                    if (s !== 1 && s !== 3) {
                      setAutoplayNotice(true);
                      callbacksRef.current.onAutoplayBlocked?.();
                    }
                  }, 2400);
                };

                if (leadDelay > 25) {
                  scheduledStartTimerRef.current = window.setTimeout(issueReadyPlay, leadDelay);
                } else {
                  issueReadyPlay();
                }
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const state = ev.data;
              const prevState = prevPlayerStateRef.current;
              prevPlayerStateRef.current = state;
              const posMs = Math.floor((ev.target.getCurrentTime?.() ?? 0) * 1000);
              const durMs = Math.floor((ev.target.getDuration?.() ?? 0) * 1000);

              if (state === 3) {
                // BUFFERING: track buffering separately without issuing pause or seek storms
                setAutoplayNotice(false);
                if (isPlayingRef.current) {
                  setBuffering(true);
                  clearBufferStallTimer();
                  bufferStallTimerRef.current = window.setTimeout(() => {
                    if (cancelled) return;
                    setBuffering(false);
                    const pNow = playerRef.current;
                    if (!pNow || !readyRef.current || !isPlayingRef.current) return;
                    if (pNow.getPlayerState?.() === 3) {
                      const expectedSec = Math.max(0, resolveAuthoritativePosMs() / 1000);
                      suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
                      lastCorrectiveSeekAtRef.current = Date.now();
                      pNow.seekTo(expectedSec, true);
                    }
                  }, BUFFER_STALL_TIMEOUT_MS);
                }
                return;
              }

              clearBufferStallTimer();
              setBuffering(false);

              if (state === 1) {
                setAutoplayNotice(false);
                setErrorMsg(null);
                callbacksRef.current.onProgress?.(posMs, durMs);

                // Never bounce PLAYING callbacks in room mode, during suppression windows, when resuming from buffer, or if already PLAYING
                if (
                  !disableImplicitSyncRef.current &&
                  !isPlayingRef.current &&
                  prevState !== 3 &&
                  Date.now() > suppressCallbackUntilRef.current
                ) {
                  callbacksRef.current.onPlaybackChange?.(true, posMs);
                }
              } else if (state === 2) {
                callbacksRef.current.onProgress?.(posMs, durMs);

                // Never interpret buffering transitions or room-sync pauses as a user pause command
                if (
                  !disableImplicitSyncRef.current &&
                  isPlayingRef.current &&
                  prevState !== 3 &&
                  Date.now() > suppressCallbackUntilRef.current
                ) {
                  callbacksRef.current.onPlaybackChange?.(false, posMs);
                }
              } else if (state === 0) {
                callbacksRef.current.onEnded?.();
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              clearBufferStallTimer();
              setBuffering(false);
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
        setBuffering(false);
        setErrorMsg(msg);
        callbacksRef.current.onError?.(msg);
      });

    return () => {
      cancelled = true;
      readyRef.current = false;
      clearScheduledTimers();
      clearBufferStallTimer();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only load a new video when media identity or authoritative playback session genuinely changes
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || !videoId) return;
    const sessionKey = `${videoId}:${playbackSessionId ?? ''}`;
    if (loadedSessionKeyRef.current === sessionKey) return;

    loadedSessionKeyRef.current = sessionKey;
    const startSeconds = Math.max(0, resolveAuthoritativePosMs() / 1000);
    suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
    lastCorrectiveSeekAtRef.current = Date.now();
    clearBufferStallTimer();
    void Promise.resolve().then(() => {
      setBuffering(false);
      setErrorMsg(null);
      setAutoplayNotice(false);
    });

    if (isPlayingRef.current) {
      p.loadVideoById({ videoId, startSeconds });
    } else {
      p.cueVideoById({ videoId, startSeconds });
    }
  }, [videoId, playbackSessionId]);

  // Idempotent timestamp-scheduled Play/Pause effect (never torn down by 500ms progress ticks)
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;

    clearScheduledTimers();
    const currentState = p.getPlayerState?.();

    if (isPlaying) {
      // Do not re-trigger playVideo if already PLAYING (1) or actively BUFFERING (3)
      if (currentState === 1 || currentState === 3) {
        return undefined;
      }

      const serverNow = getServerNowFnRef.current ? getServerNowFnRef.current() : Date.now();
      const leadDelay = scheduledAtServerMs
        ? Math.max(0, Math.min(MAX_LEAD_DELAY_MS, scheduledAtServerMs - serverNow))
        : 0;

      const startPlayback = () => {
        if (!readyRef.current || !isPlayingRef.current) return;
        const latestState = p.getPlayerState?.();
        if (latestState === 1 || latestState === 3) return;
        suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
        p.playVideo();

        autoplayCheckTimerRef.current = window.setTimeout(() => {
          if (!readyRef.current || !isPlayingRef.current) return;
          const afterState = p.getPlayerState?.();
          if (afterState !== 1 && afterState !== 3) {
            setAutoplayNotice(true);
            callbacksRef.current.onAutoplayBlocked?.();
          }
        }, 2400);
      };

      if (leadDelay > 25) {
        scheduledStartTimerRef.current = window.setTimeout(startPlayback, leadDelay);
      } else {
        startPlayback();
      }
      return () => clearScheduledTimers();
    }

    // Do not repeatedly call pauseVideo if already paused (2), cued (5), or unstarted (-1)
    if (currentState === 1 || currentState === 3) {
      suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
      p.pauseVideo();
    }
    return undefined;
  }, [isPlaying, scheduledAtServerMs]);

  // Explicit seeks from solo scrubber or explicit room SEEK command
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || seekPositionMs === null || seekPositionMs === undefined) return;
    suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
    lastCorrectiveSeekAtRef.current = Date.now();
    p.seekTo(Math.max(0, seekPositionMs / 1000), true);
  }, [seekPositionMs]);

  // Re-check drift when discrete expectedPositionMs prop updates (non-room or test callers)
  useEffect(() => {
    if (!getExpectedPosFnRef.current) {
      runDriftCheckAndCorrection();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expectedPositionMs, driftToleranceMs]);

  // Volume & mute synchronization
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (muted) p.mute();
    else p.unMute();
    p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
  }, [volume, muted]);

  // Progress & drift polling while playing (1s room drift check without triggering parent React churn)
  useEffect(() => {
    if (!isPlaying) return;
    let tick = 0;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      const pState = p.getPlayerState?.();
      if (pState === 1) {
        const posMs = Math.floor((p.getCurrentTime?.() ?? 0) * 1000);
        const durMs = Math.floor((p.getDuration?.() ?? 0) * 1000);
        callbacksRef.current.onProgress?.(posMs, durMs);
        tick += 1;
        if (tick % 2 === 0 && getExpectedPosFnRef.current) {
          runDriftCheckAndCorrection(pState);
        }
      }
    }, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
            <span>Initializing official YouTube player...</span>
          </div>
        )}

        {!loading && buffering && !errorMsg && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(139,92,246,0.35)] bg-[rgba(8,11,24,0.86)] px-3 py-1 text-[11px] font-medium text-[#F8FAFC] backdrop-blur-xs"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-secondary)]" />
            <span>Buffering stream...</span>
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
              if (p && readyRef.current) {
                suppressCallbackUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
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

export const YouTubeEmbedPlayer = React.memo(YouTubeEmbedPlayerComponent);
