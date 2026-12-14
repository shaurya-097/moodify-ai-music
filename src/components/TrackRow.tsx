"use client";

import React from "react";
import { Heart, ListPlus, Pause, Play, Radio } from "lucide-react";
import { MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";
import { getTrackCover, Track } from "@/types/music";

interface TrackRowProps {
  track: Track;
  index: number;
  contextList?: Track[];
}

export function TrackRow({ track, index, contextList }: TrackRowProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    isLiked,
    toggleLike,
    addToQueue,
    startRadioForTrack,
    activeMood,
  } = useMusic();

  const isCurrent = currentTrack?.id === track.id;
  const liked = isLiked(track.id);
  const accent = MOOD_THEMES[activeMood].accent;
  const moodBadge = MOOD_THEMES[track.mood];
  const cover = getTrackCover(track);

  const handleRowClick = () => {
    if (isCurrent) {
      togglePlayPause();
    } else {
      playTrack(track, contextList);
    }
  };

  return (
    <div
      onClick={handleRowClick}
      className={`group grid cursor-pointer grid-cols-[28px_1fr_auto] items-center gap-3 rounded-lg px-3 py-2 transition-colors sm:grid-cols-[32px_1.3fr_105px_145px] lg:grid-cols-[32px_1.4fr_1fr_115px_145px] ${
        isCurrent ? "bg-white/10" : "hover:bg-white/[0.06]"
      }`}
    >
      {/* Index / Equalizer / Play */}
      <div className="flex items-center justify-center">
        {isCurrent && isPlaying ? (
          <>
            <div className="flex h-4 items-end gap-0.5 group-hover:hidden">
              <span
                className="h-3.5 w-0.5 origin-bottom animate-eq-1 rounded-full"
                style={{ backgroundColor: accent }}
              />
              <span
                className="h-4 w-0.5 origin-bottom animate-eq-2 rounded-full"
                style={{ backgroundColor: accent }}
              />
              <span
                className="h-2.5 w-0.5 origin-bottom animate-eq-3 rounded-full"
                style={{ backgroundColor: accent }}
              />
            </div>
            <Pause className="hidden h-4 w-4 fill-white text-white group-hover:block" />
          </>
        ) : (
          <>
            <span
              className="text-xs font-medium group-hover:hidden"
              style={{ color: isCurrent ? accent : "#A7A7A7" }}
            >
              {index + 1}
            </span>
            <Play className="hidden h-4 w-4 fill-white text-white group-hover:block" />
          </>
        )}
      </div>

      {/* Square Album Artwork + Title + Artist */}
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={cover}
          alt={track.title}
          loading="lazy"
          className="aspect-square h-10 w-10 shrink-0 rounded bg-[#282828] object-cover shadow"
        />
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-semibold"
            style={{ color: isCurrent ? accent : "#FFFFFF" }}
          >
            {track.title}
          </p>
          <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
        </div>
      </div>

      {/* Album / Movie + Release Year (Desktop) */}
      <div className="hidden min-w-0 flex-col lg:flex">
        <span className="truncate text-xs text-[#B3B3B3]">
          {track.album || track.title}
        </span>
        {(track.year || track.genre) && (
          <span className="truncate text-[10px] text-[#7A7A7A]">
            {[track.year, track.genre].filter(Boolean).join(" • ")}
          </span>
        )}
      </div>

      {/* Language & Mood Pills (Tablet/Desktop) */}
      <div className="hidden items-center gap-1.5 sm:flex">
        <span className="rounded-full bg-[#282828] px-2 py-0.5 text-[10px] font-medium text-[#E5E5E5]">
          {track.language}
        </span>
        {moodBadge && !track.isLiveResult && (
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: moodBadge.badgeBg,
              color: moodBadge.accent,
            }}
          >
            {moodBadge.shortLabel}
          </span>
        )}
      </div>

      {/* Actions + Duration */}
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void startRadioForTrack(track, true);
          }}
          className="rounded-full p-1.5 text-[#A7A7A7] opacity-0 transition hover:text-white group-hover:opacity-100"
          title="More Like This (Start Radio)"
          aria-label="Start Radio"
        >
          <Radio className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addToQueue(track);
          }}
          className="rounded-full p-1.5 text-[#A7A7A7] opacity-0 transition hover:text-white group-hover:opacity-100"
          title="Add to Queue"
          aria-label="Add to Queue"
        >
          <ListPlus className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleLike(track);
          }}
          className={`rounded-full p-1.5 transition ${
            liked
              ? "opacity-100"
              : "text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100"
          }`}
          title={liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
          aria-label="Toggle Like"
        >
          <Heart
            className={`h-4 w-4 ${liked ? "fill-current" : ""}`}
            style={liked ? { color: accent } : undefined}
          />
        </button>

        <span className="w-10 text-right text-xs tabular-nums text-[#A7A7A7]">
          {track.duration}
        </span>
      </div>
    </div>
  );
}
