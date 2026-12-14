"use client";

import React, { useRef } from "react";
import {
  Camera,
  ChevronLeft,
  ListMusic,
  Menu,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const {
    activeView,
    setActiveView,
    activeMood,
    searchQuery,
    setSearchQuery,
    setIsScanModalOpen,
    isQueueOpen,
    setIsQueueOpen,
    queue,
  } = useMusic();

  const inputRef = useRef<HTMLInputElement>(null);
  const moodTheme = MOOD_THEMES[activeMood];

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (val.trim().length > 0 && activeView !== "search") {
      setActiveView("search");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveView("search");
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-[#121212]/80 px-4 py-3 backdrop-blur-xl md:px-6">
      <div className="flex flex-1 items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/60 text-white hover:bg-[#282828] md:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {activeView !== "home" && (
          <button
            onClick={() => setActiveView("home")}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-[#A7A7A7] transition hover:bg-[#282828] hover:text-white sm:flex"
            title="Back to Home"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {/* Live Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="relative flex w-full max-w-md items-center"
        >
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#A7A7A7]" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            onFocus={() => {
              if (searchQuery.trim().length > 0) setActiveView("search");
            }}
            placeholder="Search any song, singer, movie (Hindi, Punjabi, English, Gujarati)..."
            className="h-10 w-full rounded-full bg-[#242424] pl-10 pr-9 text-sm text-white placeholder-[#A7A7A7] outline-none ring-1 ring-white/5 transition focus:bg-[#2A2A2A] focus:ring-white/30"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                inputRef.current?.focus();
              }}
              className="absolute right-3 rounded-full p-0.5 text-[#A7A7A7] hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>

      {/* Right Actions: Current Mood Indicator + AI Scan Trigger + Queue */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={() => setActiveView("mood")}
          className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-110 lg:flex"
          style={{
            backgroundColor: moodTheme.badgeBg,
            color: moodTheme.accent,
            border: `1px solid ${moodTheme.accent}44`,
          }}
          title="Active Mood Playlist"
        >
          <span>{moodTheme.emoji}</span>
          <span>{moodTheme.shortLabel}</span>
        </button>

        <button
          onClick={() => setIsScanModalOpen(true)}
          className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-black shadow-md transition-transform hover:scale-105 active:scale-95"
          style={{ backgroundColor: moodTheme.accent }}
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">AI Mood Scan</span>
          <Sparkles className="h-3.5 w-3.5 sm:hidden" />
        </button>

        <button
          onClick={() => setIsQueueOpen((prev) => !prev)}
          className={`relative flex h-9 w-9 items-center justify-center rounded-full transition ${
            isQueueOpen
              ? "bg-white text-black"
              : "bg-black/50 text-[#A7A7A7] hover:bg-[#282828] hover:text-white"
          }`}
          title="Play Queue"
          aria-label="Toggle queue"
        >
          <ListMusic className="h-4 w-4" />
          {queue.length > 0 && !isQueueOpen && (
            <span
              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full"
              style={{ backgroundColor: moodTheme.accent }}
            />
          )}
        </button>
      </div>
    </header>
  );
}
