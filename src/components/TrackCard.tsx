"use client";

import React from "react";
import { Heart, ListPlus, Pause, Play } from "lucide-react";
import { MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";
import { getTrackCover, Track } from "@/types/music";

interface TrackCardProps {
  track: Track;
  contextList?: Track[];
}

export function TrackCard({ track, contextList }: TrackCardProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    isLiked,
    toggleLike,
    addToQueue,
    activeMood,
  } = useMusic();

  const isCurrent = currentTrack?.id === track.id;
  const liked = isLiked(track.id);
  const accent = MOOD_THEMES[activeMood].accent;
  const cover = getTrackCover(track);

  const handlePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) {
      togglePlayPause();
    } else {
      playTrack(track, contextList);
    }
  };

  return (
    <div
      onClick={handlePlay}
      className="group relative flex cursor-pointer flex-col rounded-xl bg-[#181818] p-3.5 transition-all duration-200 hover:bg-[#242424] hover:shadow-xl"
    >
      {/* Square Album Artwork */}
      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-lg bg-[#282828] shadow-md">
        <img
          src={cover}
          alt={track.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />

        {/* Language / Year Tag */}
        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
          {track.language}
          {track.year ? ` • ${track.year}` : ""}
        </span>

        {/* Quick Action Buttons on Hover */}
        <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleLike(track);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition hover:scale-110"
            title={liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                liked ? "fill-[#1DB954] text-[#1DB954]" : "text-white"
              }`}
              style={liked ? { fill: accent, color: accent } : undefined}
            />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              addToQueue(track);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-sm transition hover:scale-110"
            title="Add to Queue"
          >
            <ListPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Floating Spotify Play Button */}
        <button
          type="button"
          onClick={handlePlay}
          aria-label={isCurrent && isPlaying ? "Pause" : "Play"}
          className={`absolute bottom-2.5 right-2.5 flex h-11 w-11 items-center justify-center rounded-full text-black shadow-2xl transition-all duration-200 hover:scale-105 ${
            isCurrent
              ? "translate-y-0 opacity-100"
              : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100"
          }`}
          style={{ backgroundColor: accent }}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-5 w-5 fill-black" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-black" />
          )}
        </button>
      </div>

      {/* Metadata */}
      <h3
        className="truncate text-sm font-bold leading-snug"
        style={{ color: isCurrent ? accent : "#FFFFFF" }}
      >
        {track.title}
      </h3>
      <p className="mt-0.5 truncate text-xs text-[#A7A7A7]">{track.artist}</p>
      {track.album && (
        <p className="mt-0.5 truncate text-[11px] text-[#787878]">
          {track.album}
        </p>
      )}
    </div>
  );
}
