import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Radio,
} from 'lucide-react';
import { usePlayerStore } from '../../core/store/usePlayerStore';
import { apiRequest } from '../../core/api/client';
import { YouTubeEmbedPlayer } from './YouTubeEmbedPlayer';

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MediaPlayerHost() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastRecordedId = useRef<string | null>(null);
  const [ytMinimized, setYtMinimized] = useState(false);
  const {
    currentTrack,
    isPlaying,
    positionMs,
    durationMs,
    volume,
    muted,
    shuffle,
    repeat,
    autoplayBlocked,
    errorMessage,
    activeRoomId,
    roomSyncStatus,
    seekRequestMs,
    playbackRate,
    setIsPlaying,
    setProgress,
    requestSeek,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleRepeat,
    setAutoplayBlocked,
    setError,
    nextTrack,
    prevTrack,
  } = usePlayerStore();

  // Record solo play count/history cleanly
  useEffect(() => {
    if (!currentTrack || activeRoomId) return;
    if (lastRecordedId.current === currentTrack.id) return;
    lastRecordedId.current = currentTrack.id;
    void apiRequest('/integrations/record-play', {
      method: 'POST',
      body: JSON.stringify({ mediaRefId: currentTrack.id }),
    }).catch(() => undefined);
  }, [currentTrack, activeRoomId]);

  // Sync HTML5 audio element across solo playback and active room audio sync
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (currentTrack.mediaType !== 'TRACK') {
      audio.pause();
      return;
    }
    if (!currentTrack.streamUrl) {
      setError(`No direct stream URL available for ${currentTrack.provider}; open on provider link.`);
      return;
    }

    if (audio.src !== currentTrack.streamUrl) {
      audio.src = currentTrack.streamUrl;
      audio.load();
    }
    audio.volume = muted ? 0 : volume;
    audio.playbackRate = playbackRate;

    if (isPlaying) {
      void audio.play().then(
        () => {
          setAutoplayBlocked(false);
          setError(null);
        },
        () => {
          setAutoplayBlocked(true);
          if (!activeRoomId) {
            setIsPlaying(false);
          }
        },
      );
    } else {
      audio.pause();
    }
  }, [currentTrack, isPlaying, volume, muted, playbackRate, activeRoomId, setAutoplayBlocked, setError, setIsPlaying]);

  useEffect(() => {
    if (seekRequestMs === null || !currentTrack) return;
    if (currentTrack.provider === 'YOUTUBE') {
      const timer = window.setTimeout(() => requestSeek(null), 50);
      return () => window.clearTimeout(timer);
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seekRequestMs / 1000;
    requestSeek(null);
    return undefined;
  }, [seekRequestMs, requestSeek, currentTrack]);

  if (!currentTrack) {
    return <audio ref={audioRef} className="hidden" />;
  }

  return (
    <>
      <audio
        ref={audioRef}
        className="hidden"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setProgress(Math.floor(el.currentTime * 1000), Math.floor((el.duration || 0) * 1000) || currentTrack.durationMs);
        }}
        onEnded={() => {
          if (!activeRoomId) nextTrack();
        }}
        onError={() => {
          setError('Unable to stream this track in browser; check provider link.');
          setIsPlaying(false);
        }}
      />

      {!activeRoomId && currentTrack.provider === 'YOUTUBE' && (
        <aside
          aria-label="YouTube mini player"
          className="ss-mini-player fixed bottom-24 left-3 right-3 z-40 overflow-hidden p-3 sm:left-auto sm:right-4 sm:w-96"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-[var(--color-text)]">{currentTrack.title}</span>
            <button
              type="button"
              aria-label={ytMinimized ? 'Expand YouTube player' : 'Minimize YouTube player'}
              onClick={() => setYtMinimized((v) => !v)}
              className="ss-btn ss-btn-ghost min-h-7 px-1.5 py-1"
            >
              {ytMinimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
          <div className={ytMinimized ? 'hidden' : 'block'}>
            <YouTubeEmbedPlayer
              videoId={currentTrack.externalId}
              title={currentTrack.title}
              externalUrl={currentTrack.externalUrl}
              isPlaying={isPlaying}
              seekPositionMs={seekRequestMs}
              volume={volume}
              muted={muted}
              compact
              onProgress={(posMs, durMs) => setProgress(posMs, durMs || currentTrack.durationMs)}
              onPlaybackChange={(playing) => setIsPlaying(playing)}
              onAutoplayBlocked={() => setAutoplayBlocked(true)}
              onError={(msg) => {
                setError(msg);
                setIsPlaying(false);
              }}
              onEnded={() => nextTrack()}
            />
          </div>
        </aside>
      )}

      <footer
        aria-label="Persistent media player"
        className="ss-player-bar fixed bottom-0 left-0 right-0 z-40 px-3 pt-2.5 sm:px-5"
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Track info + attribution (FR-PLAY-008) */}
          <div className="flex min-w-0 items-center justify-between gap-3 sm:w-1/3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[image:var(--gradient-highlight)] text-xs font-bold text-white shadow-[var(--shadow-glow)]">
                {currentTrack.provider.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link to={`/tracks/${currentTrack.id}`} className="truncate text-sm font-semibold hover:underline">
                    {currentTrack.title}
                  </Link>
                  <span className="ss-badge ss-badge-accent shrink-0 px-1.5 py-0.5 text-[10px]">
                    {currentTrack.provider}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
                  <span className="truncate">{currentTrack.artistName}</span>
                  {currentTrack.externalUrl && (
                    <a
                      href={currentTrack.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[var(--color-secondary)] hover:underline"
                      title="Open on provider"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
            <Link
              to="/player"
              aria-label="Open full player mobile"
              className="ss-btn ss-btn-secondary min-h-8 px-2 py-1 sm:hidden"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Center transport */}
          <div className="flex flex-col items-center gap-1 sm:w-1/3">
            {activeRoomId ? (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="ss-badge ss-badge-sync">
                  <Radio className="h-3.5 w-3.5" />
                  Room Mode ({roomSyncStatus})
                </span>
                <Link to={`/rooms/${activeRoomId}`} className="ss-btn ss-btn-primary min-h-7 px-3 py-1 text-xs">
                  Return to Room
                </Link>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    aria-label="Toggle shuffle"
                    onClick={toggleShuffle}
                    className={`rounded-lg p-1.5 transition ${shuffle ? 'text-[var(--color-secondary)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
                  >
                    <Shuffle className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={prevTrack}
                    className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)]"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="ss-play-fab h-9 w-9"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Next track"
                    onClick={nextTrack}
                    className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)]"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle repeat"
                    onClick={toggleRepeat}
                    className={`rounded-lg p-1.5 transition ${repeat ? 'text-[var(--color-secondary)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
                  >
                    <Repeat className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex w-full max-w-md items-center gap-2 text-[11px] font-mono text-[var(--color-muted)]">
                  <span>{formatMs(positionMs)}</span>
                  <input
                    type="range"
                    aria-label="Seek timeline"
                    min={0}
                    max={Math.max(1000, durationMs || currentTrack.durationMs || 1000)}
                    value={positionMs}
                    onChange={(e) => requestSeek(Number(e.target.value))}
                    className="ss-range flex-1"
                  />
                  <span>{formatMs(durationMs || currentTrack.durationMs)}</span>
                </div>
              </>
            )}
            {autoplayBlocked && (
              <button
                type="button"
                onClick={() => {
                  const audio = audioRef.current;
                  setIsPlaying(true);
                  if (audio) {
                    void audio.play().then(
                      () => setAutoplayBlocked(false),
                      () => setAutoplayBlocked(true),
                    );
                  }
                }}
                className="rounded bg-[rgba(245,158,11,0.2)] px-2 py-0.5 text-[11px] text-amber-200"
              >
                Browser paused autoplay — Click to Enable Audio
              </button>
            )}
            {errorMessage && <span className="text-[11px] text-[var(--color-danger)]">{errorMessage}</span>}
          </div>

          {/* Right volume + full player */}
          <div className="hidden items-center justify-end gap-3 sm:flex sm:w-1/3">
            <button
              type="button"
              aria-label={muted ? 'Unmute' : 'Mute'}
              onClick={toggleMute}
              className="text-[var(--color-muted)] hover:text-[var(--color-text)]"
            >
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
              className="ss-range w-24"
            />
            <Link
              to="/player"
              aria-label="Open full player"
              className="ss-btn ss-btn-secondary min-h-8 px-2 py-1"
            >
              <Maximize2 className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
