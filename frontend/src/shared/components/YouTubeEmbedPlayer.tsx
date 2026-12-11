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
  volume?: number;
  muted?: boolean;
  compact?: boolean;
  onProgress?: (positionMs: number, durationMs: number) => void;
  onPlaybackChange?: (playing: boolean, positionMs: number) => void;
  onAutoplayBlocked?: () => void;
  onError?: (message: string) => void;
  onEnded?: () => void;
}

export function YouTubeEmbedPlayer({
  videoId,
  title,
  externalUrl,
  isPlaying,
  seekPositionMs = null,
  expectedPositionMs = 0,
  volume = 0.8,
  muted = false,
  compact = false,
  onProgress,
  onPlaybackChange,
  onAutoplayBlocked,
  onError,
  onEnded,
}: YouTubeEmbedPlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string>('');
  const suppressCallbackUntilRef = useRef<number>(0);

  const isPlayingRef = useRef(isPlaying);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const expectedPosRef = useRef(expectedPositionMs);
  const callbacksRef = useRef({ onProgress, onPlaybackChange, onAutoplayBlocked, onError, onEnded });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    volumeRef.current = volume;
    mutedRef.current = muted;
    expectedPosRef.current = expectedPositionMs;
    callbacksRef.current = { onProgress, onPlaybackChange, onAutoplayBlocked, onError, onEnded };
  });

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoplayNotice, setAutoplayNotice] = useState(false);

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
              if (startSec > 1) {
                suppressCallbackUntilRef.current = Date.now() + 800;
                p.seekTo(startSec, true);
              }
              if (isPlayingRef.current) {
                suppressCallbackUntilRef.current = Date.now() + 800;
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
    suppressCallbackUntilRef.current = Date.now() + 900;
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

  // Sync play/pause + check autoplay block
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;

    const currentState = p.getPlayerState?.();
    if (isPlaying && currentState !== 1 && currentState !== 3) {
      suppressCallbackUntilRef.current = Date.now() + 700;
      p.playVideo();
      const checkTimer = window.setTimeout(() => {
        const afterState = p.getPlayerState?.();
        if (isPlayingRef.current && afterState !== 1 && afterState !== 3 && !errorMsg) {
          setAutoplayNotice(true);
          callbacksRef.current.onAutoplayBlocked?.();
        }
      }, 1400);
      return () => window.clearTimeout(checkTimer);
    }
    if (!isPlaying && (currentState === 1 || currentState === 3)) {
      suppressCallbackUntilRef.current = Date.now() + 700;
      p.pauseVideo();
    }
    return undefined;
  }, [isPlaying, errorMsg]);

  // Explicit seek requests
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || seekPositionMs === null || seekPositionMs === undefined) return;
    suppressCallbackUntilRef.current = Date.now() + 700;
    p.seekTo(Math.max(0, seekPositionMs / 1000), true);
  }, [seekPositionMs]);

  // Drift correction for synchronized rooms
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || expectedPositionMs === undefined || expectedPositionMs === null) return;
    const currentMs = (p.getCurrentTime?.() ?? 0) * 1000;
    if (Math.abs(currentMs - expectedPositionMs) > 2000) {
      suppressCallbackUntilRef.current = Date.now() + 700;
      p.seekTo(Math.max(0, expectedPositionMs / 1000), true);
    }
  }, [expectedPositionMs]);

  // Volume & mute synchronization
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (muted) p.mute();
    else p.unMute();
    p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
  }, [volume, muted]);

  // Progress polling while playing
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
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-black">
        <div
          ref={hostRef}
          aria-label={`YouTube player: ${title}`}
          className={compact ? 'aspect-video w-full' : 'aspect-video w-full'}
        />

        {loading && !errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 text-xs text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-rose-400" />
            <span>Loading official YouTube player...</span>
          </div>
        )}

        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/95 p-4 text-center">
            <Video className="h-7 w-7 text-rose-400" />
            <p className="text-xs font-medium text-rose-200">{errorMsg}</p>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Video className="h-3.5 w-3.5 text-rose-400" />
          Official YouTube IFrame Player • Video ID: <code className="text-slate-200">{videoId}</code>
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
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            <Play className="h-3 w-3" /> Browser paused autoplay — Click to Play
          </button>
        )}
      </div>
    </div>
  );
}
