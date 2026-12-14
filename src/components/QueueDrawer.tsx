"use client";

import React from "react";
import { Loader2, Pause, Play, Radio, Trash2, X } from "lucide-react";
import { MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";
import { getTrackCover } from "@/types/music";

export function QueueDrawer() {
  const {
    isQueueOpen,
    setIsQueueOpen,
    currentTrack,
    queue,
    isPlaying,
    playTrack,
    togglePlayPause,
    removeFromQueue,
    activeMood,
    autoRadio,
    toggleAutoRadio,
    isRadioLoading,
    startRadioForTrack,
  } = useMusic();

  if (!isQueueOpen) return null;

  const accent = MOOD_THEMES[activeMood].accent;

  return (
    <aside className="fixed bottom-[84px] right-0 top-0 z-40 flex w-80 max-w-[90vw] flex-col border-l border-white/10 bg-[#121212] shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-white">Play Queue</h2>
          <button
            onClick={toggleAutoRadio}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition"
            style={{
              backgroundColor: autoRadio ? `${accent}26` : "#242424",
              color: autoRadio ? accent : "#A7A7A7",
            }}
            title="Toggle endless Auto-Radio when queue finishes"
          >
            <Radio className="h-3 w-3" />
            <span>{autoRadio ? "Radio ON" : "Radio OFF"}</span>
          </button>
        </div>
        <button
          onClick={() => setIsQueueOpen(false)}
          className="rounded-full p-1 text-[#A7A7A7] hover:bg-[#282828] hover:text-white"
          aria-label="Close queue"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {currentTrack && (
          <div>
            <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#A7A7A7]">
              Now Playing
            </p>
            <div className="flex items-center gap-3 rounded-lg bg-[#242424] p-2">
              <img
                src={getTrackCover(currentTrack)}
                alt={currentTrack.title}
                className="aspect-square h-11 w-11 rounded object-cover"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-semibold"
                  style={{ color: accent }}
                >
                  {currentTrack.title}
                </p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  {currentTrack.artist}
                </p>
              </div>
              <button
                onClick={togglePlayPause}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-black"
                style={{ backgroundColor: accent }}
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-black" />
                ) : (
                  <Play className="ml-0.5 h-3.5 w-3.5 fill-black" />
                )}
              </button>
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between px-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#A7A7A7]">
              Up Next ({queue.length})
            </p>
            {currentTrack && (
              <button
                onClick={() => void startRadioForTrack(currentTrack, false)}
                disabled={isRadioLoading}
                className="flex items-center gap-1 text-[11px] font-semibold transition hover:text-white disabled:opacity-50"
                style={{ color: accent }}
              >
                {isRadioLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Radio className="h-3 w-3" />
                )}
                <span>More Like This</span>
              </button>
            )}
          </div>
          {queue.length === 0 ? (
            <p className="px-1 text-xs text-[#A7A7A7]">
              Queue is empty. Add songs from any playlist or search!
            </p>
          ) : (
            <div className="space-y-1">
              {queue.map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track)}
                    className={`group flex cursor-pointer items-center gap-2.5 rounded-lg p-2 transition hover:bg-[#1F1F1F] ${
                      isCurrent ? "bg-white/10" : ""
                    }`}
                  >
                    <img
                      src={getTrackCover(track)}
                      alt={track.title}
                      className="aspect-square h-9 w-9 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-semibold"
                        style={{ color: isCurrent ? accent : "#FFFFFF" }}
                      >
                        {track.title}
                      </p>
                      <p className="truncate text-[11px] text-[#A7A7A7]">
                        {track.artist}
                      </p>
                    </div>
                    {!isCurrent && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(track.id);
                        }}
                        className="rounded p-1 text-[#A7A7A7] opacity-0 hover:text-red-400 group-hover:opacity-100"
                        title="Remove from queue"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
