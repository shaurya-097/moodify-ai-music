"use client";

import React from "react";
import {
  Camera,
  Clock,
  Disc3,
  Heart,
  Home,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { MOOD_LIST, MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const {
    activeView,
    setActiveView,
    activeMood,
    setActiveMood,
    likedSongs,
    recentlyPlayed,
    setIsScanModalOpen,
  } = useMusic();

  const currentTheme = MOOD_THEMES[activeMood];

  const handleNav = (view: "home" | "search" | "liked" | "recent") => {
    setActiveView(view);
    onCloseMobile();
  };

  const handleMoodClick = (moodId: typeof activeMood) => {
    setActiveMood(moodId, true);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col gap-2 bg-black p-2 select-none">
      {/* Top Card: Brand + Primary Navigation */}
      <div className="rounded-xl bg-[#121212] p-3">
        <div className="mb-4 flex items-center justify-between px-2 pt-1">
          <button
            onClick={() => handleNav("home")}
            className="flex items-center gap-2.5 text-left group"
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-105"
              style={{ backgroundColor: currentTheme.accent }}
            >
              <Disc3 className="h-5 w-5 text-black animate-[spin_8s_linear_infinite]" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">
                Moodify
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-[#A7A7A7]">
                AI Stream
              </span>
            </div>
          </button>

          <button
            onClick={onCloseMobile}
            className="rounded-full p-1.5 text-[#A7A7A7] hover:bg-[#282828] hover:text-white md:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1">
          <button
            onClick={() => handleNav("home")}
            className={`flex w-full items-center gap-4 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeView === "home"
                ? "bg-[#282828] text-white"
                : "text-[#A7A7A7] hover:text-white"
            }`}
          >
            <Home className="h-5 w-5 shrink-0" />
            <span>Home</span>
          </button>

          <button
            onClick={() => handleNav("search")}
            className={`flex w-full items-center gap-4 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeView === "search"
                ? "bg-[#282828] text-white"
                : "text-[#A7A7A7] hover:text-white"
            }`}
          >
            <Search className="h-5 w-5 shrink-0" />
            <span>Search</span>
          </button>

          <button
            onClick={() => {
              setIsScanModalOpen(true);
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110"
            style={{
              background: `linear-gradient(90deg, ${currentTheme.badgeBg}, rgba(255,255,255,0.04))`,
              border: `1px solid ${currentTheme.accent}40`,
            }}
          >
            <span className="flex items-center gap-4">
              <Camera
                className="h-5 w-5 shrink-0"
                style={{ color: currentTheme.accent }}
              />
              <span>AI Face Scan</span>
            </span>
            <Sparkles
              className="h-3.5 w-3.5"
              style={{ color: currentTheme.accent }}
            />
          </button>

          <button
            onClick={() => handleNav("liked")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeView === "liked"
                ? "bg-[#282828] text-white"
                : "text-[#A7A7A7] hover:text-white"
            }`}
          >
            <span className="flex items-center gap-4">
              <span className="flex h-5 w-5 items-center justify-center rounded bg-gradient-to-br from-indigo-500 via-purple-500 to-emerald-300">
                <Heart className="h-3 w-3 fill-white text-white" />
              </span>
              <span>Liked Songs</span>
            </span>
            {likedSongs.length > 0 && (
              <span className="rounded-full bg-[#282828] px-2 py-0.5 text-[11px] font-bold text-[#A7A7A7]">
                {likedSongs.length}
              </span>
            )}
          </button>

          <button
            onClick={() => handleNav("recent")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeView === "recent"
                ? "bg-[#282828] text-white"
                : "text-[#A7A7A7] hover:text-white"
            }`}
          >
            <span className="flex items-center gap-4">
              <Clock className="h-5 w-5 shrink-0" />
              <span>Recently Played</span>
            </span>
            {recentlyPlayed.length > 0 && (
              <span className="rounded-full bg-[#282828] px-2 py-0.5 text-[11px] font-bold text-[#A7A7A7]">
                {recentlyPlayed.length}
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Bottom Card: Mood Playlists */}
      <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-[#121212] p-3">
        <div className="mb-2 flex items-center justify-between px-2 pt-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#A7A7A7]">
            Mood Playlists
          </span>
          <span className="text-[11px] font-medium text-[#A7A7A7]">7 Vibes</span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-1">
          {MOOD_LIST.map((mood) => {
            const isActive = activeMood === mood.id && activeView === "mood";
            const isSelectedMood = activeMood === mood.id;
            return (
              <button
                key={mood.id}
                onClick={() => handleMoodClick(mood.id)}
                className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  isActive
                    ? "bg-[#282828] text-white"
                    : "hover:bg-[#1E1E1E] text-[#E5E5E5]"
                }`}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-lg shadow-inner transition-transform group-hover:scale-105"
                  style={{
                    background: `linear-gradient(135deg, ${mood.gradientFrom}, #181818)`,
                    border: isSelectedMood
                      ? `1.5px solid ${mood.accent}`
                      : "1px solid rgba(255,255,255,0.06)",
                  }}
                >
                  {mood.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-semibold"
                    style={{ color: isSelectedMood ? mood.accent : "#FFFFFF" }}
                  >
                    {mood.label}
                  </p>
                  <p className="truncate text-xs text-[#A7A7A7]">
                    Playlist • {mood.shortLabel}
                  </p>
                </div>
                {isSelectedMood && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: mood.accent }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden h-full w-64 shrink-0 md:block lg:w-72">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
