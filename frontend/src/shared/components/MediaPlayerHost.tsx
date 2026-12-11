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
  }, [currentTrack, isPlaying, volume, muted, activeRoomId, setAutoplayBlocked, setError, setIsPlaying]);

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
          className="fixed bottom-20 right-4 z-40 w-80 overflow-hidden rounded-2xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-lg sm:w-96"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-white">{currentTrack.title}</span>
            <button
              type="button"
              aria-label={ytMinimized ? 'Expand YouTube player' : 'Minimize YouTube player'}
              onClick={() => setYtMinimized((v) => !v)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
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
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800 bg-slate-950/95 px-4 py-2.5 backdrop-blur-lg"
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Track info + attribution (FR-PLAY-008) */}
          <div className="flex min-w-0 items-center gap-3 sm:w-1/3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-xs font-bold text-white">
              {currentTrack.provider.slice(0, 2)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Link to={`/tracks/${currentTrack.id}`} className="truncate text-sm font-semibold text-white hover:underline">
                  {currentTrack.title}
                </Link>
                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                  {currentTrack.provider}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="truncate">{currentTrack.artistName}</span>
                {currentTrack.externalUrl && (
                  <a
                    href={currentTrack.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-indigo-400 hover:text-indigo-300"
                    title="Open on provider"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Center transport */}
          <div className="flex flex-col items-center gap-1 sm:w-1/3">
            {activeRoomId ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300">
                  <Radio className="h-3.5 w-3.5" />
                  Room Mode ({roomSyncStatus})
                </span>
                <Link
                  to={`/rooms/${activeRoomId}`}
                  className="rounded-lg bg-indigo-600 px-3 py-1 font-medium text-white hover:bg-indigo-500"
                >
                  Return to Room
                </Link>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Toggle shuffle"
                    onClick={toggleShuffle}
                    className={`p-1.5 rounded-lg ${shuffle ? 'text-indigo-400' : 'text-slate-400 hover:text-white'}`}
                  >
                    <Shuffle className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={prevTrack}
                    className="p-1.5 text-slate-300 hover:text-white"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-950 hover:bg-slate-200"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Next track"
                    onClick={nextTrack}
                    className="p-1.5 text-slate-300 hover:text-white"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle repeat"
                    onClick={toggleRepeat}
                    className={`p-1.5 rounded-lg ${repeat ? 'text-indigo-400' : 'text-slate-400 hover:text-white'}`}
                  >
                    <Repeat className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex w-full max-w-md items-center gap-2 text-[11px] text-slate-400">
                  <span>{formatMs(positionMs)}</span>
                  <input
                    type="range"
                    aria-label="Seek timeline"
                    min={0}
                    max={Math.max(1000, durationMs || currentTrack.durationMs || 1000)}
                    value={positionMs}
                    onChange={(e) => requestSeek(Number(e.target.value))}
                    className="h-1 flex-1 accent-indigo-500"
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
                className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-200"
              >
                Browser paused autoplay — Click to Enable Audio
              </button>
            )}
            {errorMessage && <span className="text-[11px] text-rose-400">{errorMessage}</span>}
          </div>

          {/* Right volume + full player */}
          <div className="hidden items-center justify-end gap-3 sm:flex sm:w-1/3">
            <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute} className="text-slate-300 hover:text-white">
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
              className="w-24 accent-indigo-500"
            />
            <Link
              to="/player"
              aria-label="Open full player"
              className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <Maximize2 className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
