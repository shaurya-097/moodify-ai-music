"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Heart,
  Info,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";
import { getTrackCover, Track } from "@/types/music";

function getPlayableYtId(track: Track | null | undefined): string | undefined {
  if (!track) return undefined;
  if (track.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(track.youtubeId)) {
    return track.youtubeId;
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(track.id)) {
    return track.id;
  }
  return undefined;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayer }) => void;
            onStateChange?: (event: { data: number; target: YTPlayer }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayer {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function PlayerBar() {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    shuffle,
    repeat,
    volume,
    muted,
    progress,
    duration,
    showVideo,
    isQueueOpen,
    activeMood,
    isLiked,
    toggleLike,
    togglePlayPause,
    playNext,
    playPrev,
    toggleShuffle,
    cycleRepeat,
    setVolume,
    toggleMute,
    seekTo,
    setShowVideo,
    setIsQueueOpen,
    autoRadio,
    toggleAutoRadio,
    isRadioLoading,
    startRadioForTrack,
    registerSeekHandler,
    registerPlayStateHandler,
    onPlayerProgress,
    onPlayerStateChange,
    onPlayerEmbedError,
  } = useMusic();

  const ytMountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const [videoExpanded, setVideoExpanded] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [ytActivated, setYtActivated] = useState(false);

  // Lazy-activate YouTube IFrame only when user plays their first song or opens video
  useEffect(() => {
    if ((isPlaying || showVideo) && !ytActivated) {
      setYtActivated(true);
    }
  }, [isPlaying, showVideo, ytActivated]);

  // Refs to keep event callbacks fresh inside YT API listeners
  const latestRef = useRef({
    currentTrack,
    isPlaying,
    volume,
    muted,
    onPlayerStateChange,
    onPlayerEmbedError,
  });
  latestRef.current = {
    currentTrack,
    isPlaying,
    volume,
    muted,
    onPlayerStateChange,
    onPlayerEmbedError,
  };

  // Load YouTube IFrame API lazily only after first Play
  useEffect(() => {
    if (!ytActivated) return;

    let mounted = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const initPlayer = () => {
      if (!mounted || !ytMountRef.current || !window.YT?.Player) return;
      if (playerRef.current) return;

      const initialId =
        getPlayableYtId(latestRef.current.currentTrack) || "II2EO3Nw4m0";
      loadedVideoIdRef.current = initialId;

      playerRef.current = new window.YT.Player(ytMountRef.current, {
        width: "100%",
        height: "100%",
        videoId: initialId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: typeof window !== "undefined" ? window.location.origin : "",
        },
        events: {
          onReady: (e) => {
            playerReadyRef.current = true;
            e.target.setVolume(latestRef.current.volume);
            if (latestRef.current.muted) {
              e.target.mute();
            } else {
              e.target.unMute();
            }
            if (latestRef.current.isPlaying) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (e.data === YTState.PLAYING) {
              latestRef.current.onPlayerStateChange(true, false, false);
            } else if (e.data === YTState.PAUSED) {
              latestRef.current.onPlayerStateChange(false, false, false);
            } else if (e.data === YTState.BUFFERING) {
              latestRef.current.onPlayerStateChange(
                latestRef.current.isPlaying,
                true,
                false
              );
            } else if (e.data === YTState.ENDED) {
              latestRef.current.onPlayerStateChange(false, false, true);
            }
          },
          onError: (e) => {
            // 100 = not found, 101/150 = embed disabled, 2/5 = playback error
            if ([2, 5, 100, 101, 150].includes(e.data)) {
              const failed = latestRef.current.currentTrack;
              if (failed) {
                latestRef.current.onPlayerEmbedError(failed);
              }
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
      }
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        initPlayer();
      };
    }

    pollTimer = setInterval(() => {
      if (playerRef.current && playerReadyRef.current) {
        try {
          const cur = playerRef.current.getCurrentTime?.() || 0;
          const dur = playerRef.current.getDuration?.() || 0;
          if (dur > 0 || cur > 0) {
            onPlayerProgress(cur, dur);
          }
        } catch {
          // Ignore transient YT state errors
        }
      }
    }, 500);

    return () => {
      mounted = false;
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [ytActivated, onPlayerProgress]);

  // Register imperative seek & play/pause handlers
  useEffect(() => {
    registerSeekHandler((sec: number) => {
      if (playerRef.current && playerReadyRef.current) {
        playerRef.current.seekTo(sec, true);
      }
    });
    registerPlayStateHandler((playing: boolean) => {
      if (playerRef.current && playerReadyRef.current) {
        if (playing) {
          playerRef.current.playVideo();
        } else {
          playerRef.current.pauseVideo();
        }
      }
    });
  }, [registerSeekHandler, registerPlayStateHandler]);

  // Load new video whenever resolved YouTube ID changes
  useEffect(() => {
    const ytId = getPlayableYtId(currentTrack);
    if (!ytId || !playerRef.current || !playerReadyRef.current) return;
    if (loadedVideoIdRef.current !== ytId) {
      loadedVideoIdRef.current = ytId;
      if (isPlaying) {
        playerRef.current.loadVideoById(ytId);
      } else {
        playerRef.current.cueVideoById(ytId);
      }
    }
  }, [currentTrack, isPlaying]);

  // Sync volume & mute
  useEffect(() => {
    if (!playerRef.current || !playerReadyRef.current) return;
    playerRef.current.setVolume(volume);
    if (muted || volume === 0) {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
    }
  }, [volume, muted]);

  const accent = MOOD_THEMES[activeMood].accent;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const progressPercent =
    duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <>
      {/* Persistent YouTube IFrame Container: hidden 1x1 when audio-only, floating card when showVideo=true */}
      <div
        className={
          showVideo
            ? `fixed z-40 overflow-hidden rounded-xl border border-white/15 bg-[#121212] shadow-2xl transition-all duration-200 ${
                videoExpanded
                  ? "bottom-24 right-4 h-72 w-[92vw] sm:h-80 sm:w-[520px]"
                  : "bottom-24 right-4 h-44 w-72 sm:h-48 sm:w-80"
              }`
            : "pointer-events-none fixed bottom-0 left-0 h-px w-px overflow-hidden opacity-0"
        }
      >
        {showVideo && (
          <div className="flex items-center justify-between border-b border-white/10 bg-[#181818] px-3 py-1.5">
            <span className="truncate text-xs font-semibold text-white">
              {currentTrack?.title || "Now Playing Video"}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setVideoExpanded((v) => !v)}
                className="rounded p-1 text-[#A7A7A7] hover:bg-white/10 hover:text-white"
                title={videoExpanded ? "Compact Video" : "Expand Video"}
              >
                {videoExpanded ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                onClick={() => setShowVideo(false)}
                className="rounded p-1 text-[#A7A7A7] hover:bg-white/10 hover:text-white"
                title="Hide Video"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        <div
          className={showVideo ? "h-[calc(100%-30px)] w-full" : "h-full w-full"}
        >
          <div ref={ytMountRef} className="h-full w-full" />
        </div>
      </div>

      {/* Song Info / Credits Popover */}
      {showCredits && currentTrack && (
        <div className="fixed bottom-24 left-3 z-40 w-80 max-w-[92vw] rounded-2xl border border-white/15 bg-[#181818] p-4 shadow-2xl backdrop-blur-xl sm:left-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getTrackCover(currentTrack)}
                alt={currentTrack.title}
                className="aspect-square h-12 w-12 shrink-0 rounded-lg object-cover shadow"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {currentTrack.title}
                </p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  {currentTrack.artist}
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowCredits(false)}
              className="rounded-full p-1 text-[#A7A7A7] hover:bg-white/10 hover:text-white"
              aria-label="Close song info"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <dl className="grid grid-cols-[88px_1fr] gap-x-2 gap-y-1.5 border-t border-white/10 pt-3 text-xs">
            <dt className="text-[#A7A7A7]">Album / Movie</dt>
            <dd className="truncate font-medium text-white">
              {currentTrack.album || "Single"}
            </dd>
            <dt className="text-[#A7A7A7]">Release Year</dt>
            <dd className="font-medium text-white">
              {currentTrack.year || "—"}
            </dd>
            <dt className="text-[#A7A7A7]">Genre</dt>
            <dd className="truncate font-medium text-white">
              {currentTrack.genre || currentTrack.language}
            </dd>
            <dt className="text-[#A7A7A7]">Mood</dt>
            <dd className="font-medium" style={{ color: accent }}>
              {MOOD_THEMES[currentTrack.mood]?.label || currentTrack.mood}
            </dd>
            <dt className="text-[#A7A7A7]">Language</dt>
            <dd className="font-medium text-white">{currentTrack.language}</dd>
          </dl>
        </div>
      )}

      {/* Sticky Bottom Spotify Player Bar */}
      <footer className="z-30 flex h-[84px] shrink-0 items-center justify-between gap-4 border-t border-white/10 bg-black px-3 sm:px-5 select-none">
        {/* Left: Current Track Info */}
        <div className="flex w-[32%] min-w-[150px] items-center gap-3">
          {currentTrack ? (
            <>
              <div className="relative aspect-square h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[#282828] shadow sm:h-14 sm:w-14">
                <img
                  src={getTrackCover(currentTrack)}
                  alt={currentTrack.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {currentTrack.title}
                </p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  {currentTrack.artist}
                </p>
                {(currentTrack.album || currentTrack.year) && (
                  <p className="hidden truncate text-[10px] text-[#7A7A7A] lg:block">
                    {[currentTrack.album, currentTrack.year]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  onClick={() => toggleLike(currentTrack)}
                  className="rounded-full p-1.5 text-[#A7A7A7] transition hover:scale-110 hover:text-white"
                  aria-label={liked ? "Unlike" : "Like"}
                  title={liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
                >
                  <Heart
                    className={`h-4 w-4 ${liked ? "fill-current" : ""}`}
                    style={liked ? { color: accent } : undefined}
                  />
                </button>
                <button
                  onClick={() => setShowCredits((prev) => !prev)}
                  className="hidden rounded-full p-1.5 transition hover:bg-white/10 hover:text-white sm:inline-flex"
                  style={{ color: showCredits ? accent : "#A7A7A7" }}
                  aria-label="Song Info & Credits"
                  title="Song Info & Credits"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-[#A7A7A7]">Select a track to play</div>
          )}
        </div>

        {/* Center: Playback Controls + Progress Bar */}
        <div className="flex max-w-[540px] flex-1 flex-col items-center gap-1.5">
          <div className="flex items-center gap-4 sm:gap-5">
            <button
              onClick={toggleShuffle}
              className="relative hidden transition hover:scale-105 sm:block"
              style={{ color: shuffle ? accent : "#A7A7A7" }}
              title="Shuffle"
              aria-label="Shuffle"
            >
              <Shuffle className="h-4 w-4" />
              {shuffle && (
                <span
                  className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
                  style={{ backgroundColor: accent }}
                />
              )}
            </button>

            <button
              onClick={playPrev}
              className="text-[#B3B3B3] transition hover:scale-105 hover:text-white"
              title="Previous"
              aria-label="Previous"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>

            <button
              onClick={togglePlayPause}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-md transition hover:scale-105 active:scale-95"
              title={isPlaying ? "Pause" : "Play"}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isBuffering && isPlaying ? (
                <Loader2 className="h-4 w-4 animate-spin text-black" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-black" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-black" />
              )}
            </button>

            <button
              onClick={playNext}
              className="text-[#B3B3B3] transition hover:scale-105 hover:text-white"
              title="Next"
              aria-label="Next"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>

            <button
              onClick={cycleRepeat}
              className="relative hidden transition hover:scale-105 sm:block"
              style={{ color: repeat !== "off" ? accent : "#A7A7A7" }}
              title={`Repeat: ${repeat}`}
              aria-label="Repeat"
            >
              {repeat === "one" ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
              {repeat !== "off" && (
                <span
                  className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
                  style={{ backgroundColor: accent }}
                />
              )}
            </button>
          </div>

          {/* Progress Bar */}
          <div className="group flex w-full items-center gap-2">
            <span className="w-9 text-right text-[11px] tabular-nums text-[#A7A7A7]">
              {formatTime(progress)}
            </span>
            <div className="relative flex h-3 flex-1 items-center">
              <div className="h-1 w-full overflow-hidden rounded-full bg-[#4D4D4D]">
                <div
                  className="h-full rounded-full transition-[background-color]"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: accent,
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                value={Math.min(Math.floor(progress), Math.floor(duration))}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="spotify-range absolute inset-0 h-full w-full"
                aria-label="Seek track progress"
              />
            </div>
            <span className="w-9 text-[11px] tabular-nums text-[#A7A7A7]">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Radio, Video Toggle, Queue & Volume */}
        <div className="hidden w-[30%] items-center justify-end gap-2.5 md:flex">
          <button
            onClick={() => {
              if (currentTrack) {
                void startRadioForTrack(currentTrack, false);
              } else {
                toggleAutoRadio();
              }
            }}
            disabled={isRadioLoading}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition hover:bg-[#282828] disabled:opacity-60"
            style={{ color: autoRadio ? accent : "#A7A7A7" }}
            title="More Like This / Auto-Radio"
          >
            {isRadioLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Radio className="h-4 w-4" />
            )}
            <span className="hidden xl:inline">Radio</span>
          </button>

          <button
            onClick={() => setShowVideo((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition hover:bg-[#282828]"
            style={{ color: showVideo ? accent : "#A7A7A7" }}
            title={showVideo ? "Hide YouTube Video" : "Show YouTube Video"}
          >
            {showVideo ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4" />
            )}
            <span className="hidden xl:inline">
              {showVideo ? "Video On" : "Video"}
            </span>
          </button>

          <button
            onClick={() => setIsQueueOpen((prev) => !prev)}
            className="rounded-full p-1.5 transition hover:bg-[#282828]"
            style={{ color: isQueueOpen ? accent : "#A7A7A7" }}
            title="Queue"
            aria-label="Queue"
          >
            <ListMusic className="h-4 w-4" />
          </button>

          {/* Volume Control */}
          <div className="group flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="text-[#A7A7A7] transition hover:text-white"
              title={muted ? "Unmute" : "Mute"}
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <div className="relative flex h-3 w-24 items-center">
              <div className="h-1 w-full overflow-hidden rounded-full bg-[#4D4D4D]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${muted ? 0 : volume}%`,
                    backgroundColor: accent,
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="spotify-range absolute inset-0 h-full w-full"
                aria-label="Volume"
              />
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
