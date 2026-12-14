"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Clock,
  Crown,
  Disc3,
  Flame,
  Globe,
  Headphones,
  Heart,
  HeartCrack,
  Loader2,
  Moon,
  Music,
  Music2,
  PartyPopper,
  Play,
  PlusCircle,
  Radio,
  Search,
  Sparkles,
  Zap,
} from "lucide-react";
import { BROWSE_CATEGORIES } from "@/data/categories";
import { CURATED_TRACKS } from "@/data/library";
import { LANGUAGE_FILTERS, MOOD_LIST, MOOD_THEMES } from "@/data/moods";
import { useMusic } from "@/context/MusicContext";
import { getCachedTracks, setCachedTracks } from "@/lib/clientCache";
import {
  CategoryItem,
  LanguageFilter,
  MoodId,
  Track,
} from "@/types/music";
import { TrackCard } from "./TrackCard";
import { TrackRow } from "./TrackRow";

const QUICK_SEARCH_TAGS = [
  "Arijit Singh",
  "Atif Aslam",
  "Shreya Ghoshal",
  "Diljit Dosanjh",
  "The Weeknd",
  "AP Dhillon",
  "Jigardan Gadhavi",
  "Sidhu Moose Wala",
  "Rahat Fateh Ali Khan",
  "Bollywood Lofi",
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

function CategoryIcon({
  name,
  className,
}: {
  name: CategoryItem["iconName"];
  className?: string;
}) {
  switch (name) {
    case "heart-crack":
      return <HeartCrack className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "party":
      return <PartyPopper className={className} />;
    case "headphones":
      return <Headphones className={className} />;
    case "moon":
      return <Moon className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "disc":
      return <Disc3 className={className} />;
    case "music":
      return <Music className={className} />;
    case "crown":
      return <Crown className={className} />;
    case "globe":
    default:
      return <Globe className={className} />;
  }
}

function dedupeById(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const item of list) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

function TrackRowSkeletonList({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-1.5 rounded-xl bg-[#181818]/70 p-2">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="grid animate-pulse grid-cols-[28px_1fr_auto] items-center gap-3 rounded-lg px-3 py-2 sm:grid-cols-[32px_1.3fr_105px_145px] lg:grid-cols-[32px_1.4fr_1fr_115px_145px]"
        >
          <div className="mx-auto h-3 w-3 rounded bg-white/10" />
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 rounded bg-white/10" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-3/5 rounded bg-white/15" />
              <div className="h-2.5 w-2/5 rounded bg-white/10" />
            </div>
          </div>
          <div className="hidden space-y-1 lg:block">
            <div className="h-3 w-4/5 rounded bg-white/10" />
            <div className="h-2 w-1/2 rounded bg-white/5" />
          </div>
          <div className="hidden sm:flex">
            <div className="h-4 w-14 rounded-full bg-white/10" />
          </div>
          <div className="ml-auto h-3 w-10 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export function MainContent() {
  const {
    activeView,
    setActiveView,
    activeMood,
    setActiveMood,
    activeLanguage,
    setActiveLanguage,
    activeCategory,
    openCategory,
    searchQuery,
    setSearchQuery,
    likedSongs,
    recentlyPlayed,
    playTrack,
    startRadioForTrack,
    isRadioLoading,
    setIsScanModalOpen,
  } = useMusic();

  // Live search state
  const [liveResults, setLiveResults] = useState<Track[]>([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searching, setSearching] = useState(false);
  const [loadingMoreSearch, setLoadingMoreSearch] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Mood + Language dynamic live cache
  const [moodLiveMap, setMoodLiveMap] = useState<Record<string, Track[]>>({});
  const [moodPageMap, setMoodPageMap] = useState<Record<string, number>>({});
  const [loadingMoodLive, setLoadingMoodLive] = useState(false);

  // Category dynamic live cache
  const [categoryTracksMap, setCategoryTracksMap] = useState<Record<string, Track[]>>({});
  const [categoryPageMap, setCategoryPageMap] = useState<Record<string, number>>({});
  const [loadingCategory, setLoadingCategory] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);
  const categoryAbortRef = useRef<AbortController | null>(null);
  const moodAbortRef = useRef<AbortController | null>(null);

  const moodTheme = MOOD_THEMES[activeMood];

  // Debounced live search with cache + AbortController
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      searchAbortRef.current?.abort();
      setLiveResults([]);
      setSearchPage(1);
      setSearching(false);
      setSearchError(null);
      return;
    }

    const cacheKey = `search:${q.toLowerCase()}:${activeMood}:${activeLanguage}`;
    const cached = getCachedTracks(cacheKey);
    if (cached) {
      searchAbortRef.current?.abort();
      setLiveResults(cached);
      setSearchPage(1);
      setSearching(false);
      setSearchError(null);
      return;
    }

    setLiveResults([]);
    setSearching(true);
    setSearchError(null);
    setSearchPage(1);

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      try {
        const res = await fetch(
          `/api/metadata?q=${encodeURIComponent(q)}&mood=${activeMood}&language=${encodeURIComponent(
            activeLanguage
          )}&limit=28&page=1`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Search request failed");
        const data = await res.json();
        const tracks: Track[] = Array.isArray(data.tracks) ? data.tracks : [];
        if (!controller.signal.aborted) {
          setLiveResults(tracks);
          setCachedTracks(cacheKey, tracks);
          setSearching(false);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setSearchError(
          "Could not reach live search right now. Showing local matches."
        );
        setSearching(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [searchQuery, activeMood, activeLanguage]);

  const handleLoadMoreSearch = async () => {
    const q = searchQuery.trim();
    if (!q || loadingMoreSearch) return;
    const nextPage = searchPage + 1;
    setLoadingMoreSearch(true);
    const controller = new AbortController();
    try {
      const res = await fetch(
        `/api/metadata?q=${encodeURIComponent(q)}&mood=${activeMood}&language=${encodeURIComponent(
          activeLanguage
        )}&limit=28&page=${nextPage}`,
        { signal: controller.signal }
      );
      if (res.ok) {
        const data = await res.json();
        const incoming: Track[] = Array.isArray(data.tracks) ? data.tracks : [];
        setLiveResults((prev) => {
          const merged = dedupeById([...prev, ...incoming]);
          const cacheKey = `search:${q.toLowerCase()}:${activeMood}:${activeLanguage}`;
          setCachedTracks(cacheKey, merged);
          return merged;
        });
        setSearchPage(nextPage);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      setLoadingMoreSearch(false);
    }
  };

  // On-demand Mood + Language live fetch (only when user clicks Load More Songs)
  const fetchMoodComboTracks = useCallback(
    async (mood: MoodId, language: LanguageFilter, pageNum: number, append: boolean) => {
      const key = `${mood}_${language}`;
      const cacheKey = `mood:${key}:p${pageNum}`;

      if (!append) {
        const cached = getCachedTracks(cacheKey);
        if (cached) {
          setMoodLiveMap((prev) => ({ ...prev, [key]: cached }));
          setMoodPageMap((prev) => ({ ...prev, [key]: pageNum }));
          return;
        }
      }

      moodAbortRef.current?.abort();
      const controller = new AbortController();
      moodAbortRef.current = controller;

      setLoadingMoodLive(true);
      const theme = MOOD_THEMES[mood];
      const langPrefix =
        language === "All" ? "Hindi English Punjabi" : language;
      const query =
        pageNum === 1
          ? `${langPrefix} ${theme.searchKeywords} lyrical`
          : `${langPrefix} ${theme.shortLabel} hit song official`;

      try {
        const res = await fetch(
          `/api/metadata?q=${encodeURIComponent(query)}&mood=${mood}&language=${encodeURIComponent(
            language
          )}&limit=25&page=${pageNum}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          const incoming: Track[] = Array.isArray(data.tracks) ? data.tracks : [];
          if (!controller.signal.aborted) {
            setCachedTracks(cacheKey, incoming);
            setMoodLiveMap((prev) => ({
              ...prev,
              [key]: append
                ? dedupeById([...(prev[key] || []), ...incoming])
                : incoming,
            }));
            setMoodPageMap((prev) => ({ ...prev, [key]: pageNum }));
          }
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setLoadingMoodLive(false);
        }
      }
    },
    []
  );

  // Hydrate any cached Mood+Language tracks from sessionStorage without network calls
  useEffect(() => {
    const key = `${activeMood}_${activeLanguage}`;
    if (moodLiveMap[key]) return;
    const cached = getCachedTracks(`mood:${key}:p1`);
    if (cached) {
      setMoodLiveMap((prev) => ({ ...prev, [key]: cached }));
      setMoodPageMap((prev) => ({ ...prev, [key]: 1 }));
    }
  }, [activeMood, activeLanguage, moodLiveMap]);

  // Fetch 25+ tracks when opening a Browse Category (with cache + AbortController)
  const fetchCategoryTracks = useCallback(
    async (cat: CategoryItem, pageNum: number, append: boolean) => {
      const cacheKey = `cat:${cat.id}`;
      if (!append && pageNum === 1) {
        const cached = getCachedTracks(cacheKey);
        if (cached) {
          setCategoryTracksMap((prev) => ({ ...prev, [cat.id]: cached }));
          setCategoryPageMap((prev) => ({ ...prev, [cat.id]: 1 }));
          setLoadingCategory(false);
          return;
        }
      }

      categoryAbortRef.current?.abort();
      const controller = new AbortController();
      categoryAbortRef.current = controller;

      setLoadingCategory(true);
      const qIdx = (pageNum - 1) % cat.queries.length;
      const query = cat.queries[qIdx];
      try {
        const res = await fetch(
          `/api/metadata?q=${encodeURIComponent(query)}&mood=${cat.mood}&language=${encodeURIComponent(
            cat.defaultLanguage
          )}&limit=28&page=${pageNum}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          let incoming: Track[] = Array.isArray(data.tracks) ? data.tracks : [];
          let resolvedPage = pageNum;

          // Guarantee 25+ tracks on initial category open by blending query[1] if needed
          if (pageNum === 1 && incoming.length < 22 && cat.queries.length > 1) {
            const res2 = await fetch(
              `/api/metadata?q=${encodeURIComponent(
                cat.queries[1]
              )}&mood=${cat.mood}&language=${encodeURIComponent(
                cat.defaultLanguage
              )}&limit=28&page=1`,
              { signal: controller.signal }
            );
            if (res2.ok) {
              const data2 = await res2.json();
              const more: Track[] = Array.isArray(data2.tracks)
                ? data2.tracks
                : [];
              incoming = dedupeById([...incoming, ...more]);
              resolvedPage = 2;
            }
          }

          if (!controller.signal.aborted) {
            setCategoryTracksMap((prev) => {
              const next = append
                ? dedupeById([...(prev[cat.id] || []), ...incoming])
                : incoming;
              setCachedTracks(cacheKey, next);
              return { ...prev, [cat.id]: next };
            });
            setCategoryPageMap((prev) => ({ ...prev, [cat.id]: resolvedPage }));
          }
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCategory(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (activeView !== "category" || !activeCategory) return;
    if (
      categoryTracksMap[activeCategory.id] &&
      categoryTracksMap[activeCategory.id].length > 0
    ) {
      return;
    }
    void fetchCategoryTracks(activeCategory, 1, false);
    return () => {
      categoryAbortRef.current?.abort();
    };
  }, [activeView, activeCategory, categoryTracksMap, fetchCategoryTracks]);

  // Curated starter tracks filtered by mood & language
  const curatedForActiveMood = useMemo(() => {
    return CURATED_TRACKS.filter(
      (t) =>
        t.mood === activeMood &&
        (activeLanguage === "All" || t.language === activeLanguage)
    );
  }, [activeMood, activeLanguage]);

  const curatedByLanguage = useMemo(() => {
    if (activeLanguage === "All") return CURATED_TRACKS;
    return CURATED_TRACKS.filter((t) => t.language === activeLanguage);
  }, [activeLanguage]);

  const localSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return CURATED_TRACKS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album?.toLowerCase().includes(q) ?? false) ||
        t.language.toLowerCase().includes(q) ||
        t.mood.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleMoodChipClick = (moodId: MoodId) => {
    setActiveMood(moodId, false);
  };

  const renderFilterPills = () => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {MOOD_LIST.map((mood) => {
          const active = activeMood === mood.id;
          return (
            <button
              key={mood.id}
              onClick={() => handleMoodChipClick(mood.id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? "scale-[1.03] text-black shadow-md"
                  : "bg-white/[0.08] text-white/90 hover:bg-white/[0.15]"
              }`}
              style={active ? { backgroundColor: mood.accent } : undefined}
            >
              <span>{mood.emoji}</span>
              <span>{mood.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#A7A7A7]">
          Language:
        </span>
        {LANGUAGE_FILTERS.map((lang: LanguageFilter) => {
          const active = activeLanguage === lang;
          return (
            <button
              key={lang}
              onClick={() => setActiveLanguage(lang)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                active
                  ? "bg-white text-black"
                  : "bg-[#242424] text-[#B3B3B3] hover:bg-[#323232] hover:text-white"
              }`}
            >
              {lang}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderBrowseCategoriesGrid = () => (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Browse All Categories</h2>
          <p className="text-xs text-[#A7A7A7]">
            Click any genre or mood card to stream 20+ fresh songs on demand
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {BROWSE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => openCategory(cat)}
            className="group relative flex h-28 flex-col justify-between overflow-hidden rounded-xl p-4 text-left shadow-lg transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl"
            style={{
              background: `linear-gradient(135deg, ${cat.gradientFrom} 0%, ${cat.gradientTo} 100%)`,
            }}
          >
            <div className="relative z-10 pr-8">
              <p className="line-clamp-2 text-sm font-extrabold leading-tight text-white sm:text-base">
                {cat.title}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-white/75">
                {cat.subtitle}
              </p>
            </div>

            <span className="relative z-10 inline-flex w-fit items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
              <span>{cat.defaultLanguage}</span>
            </span>

            {/* Spotify-style rotated icon watermark */}
            <div
              className="pointer-events-none absolute -bottom-2 -right-2 rotate-[20deg] rounded-xl bg-black/25 p-3 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[12deg]"
              style={{ color: cat.accent }}
            >
              <CategoryIcon name={cat.iconName} className="h-9 w-9" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );

  // ==================== CATEGORY PLAYLIST VIEW ====================
  if (activeView === "category" && activeCategory) {
    const starterForMood = CURATED_TRACKS.filter(
      (t) =>
        t.mood === activeCategory.mood &&
        (activeCategory.defaultLanguage === "All" ||
          t.language === activeCategory.defaultLanguage)
    );
    const liveCatTracks = categoryTracksMap[activeCategory.id] || [];
    const combinedCategoryTracks =
      liveCatTracks.length > 0
        ? dedupeById([...liveCatTracks, ...starterForMood])
        : starterForMood;
    const currentCatPage = categoryPageMap[activeCategory.id] || 1;

    return (
      <div className="pb-12">
        {/* Category Hero */}
        <div
          className="flex flex-col gap-5 px-4 pb-6 pt-6 sm:flex-row sm:items-end md:px-6"
          style={{
            background: `linear-gradient(180deg, ${activeCategory.gradientFrom}CC 0%, ${activeCategory.gradientTo}99 55%, rgba(18,18,18,0.98) 100%)`,
          }}
        >
          <div
            className="flex h-36 w-36 shrink-0 items-center justify-center rounded-2xl shadow-2xl sm:h-44 sm:w-44"
            style={{
              background: `linear-gradient(135deg, ${activeCategory.gradientFrom}, ${activeCategory.gradientTo})`,
              border: `1px solid ${activeCategory.accent}55`,
            }}
          >
            <CategoryIcon
              name={activeCategory.iconName}
              className="h-16 w-16 text-white"
            />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/90">
              <Sparkles
                className="h-3 w-3"
                style={{ color: activeCategory.accent }}
              />
              {activeCategory.subtitle}
            </span>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              {activeCategory.title}
            </h1>
            <p className="max-w-xl text-sm text-white/80">
              {activeCategory.description}
            </p>
            <p className="text-xs font-semibold text-white/70">
              {combinedCategoryTracks.length} songs ready • Live YouTube Stream
            </p>
          </div>
        </div>

        {/* Action Bar + Track List */}
        <div className="space-y-4 px-4 pt-4 md:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() =>
                combinedCategoryTracks.length > 0 &&
                playTrack(combinedCategoryTracks[0], combinedCategoryTracks)
              }
              disabled={combinedCategoryTracks.length === 0}
              className="flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-black shadow-xl transition hover:scale-105 disabled:opacity-50"
              style={{ backgroundColor: activeCategory.accent }}
            >
              <Play className="h-4 w-4 fill-black" />
              <span>Play All</span>
            </button>

            <button
              onClick={() =>
                combinedCategoryTracks[0] &&
                void startRadioForTrack(combinedCategoryTracks[0], false)
              }
              disabled={combinedCategoryTracks.length === 0 || isRadioLoading}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
            >
              {isRadioLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Radio
                  className="h-3.5 w-3.5"
                  style={{ color: activeCategory.accent }}
                />
              )}
              <span>Start Auto-Radio</span>
            </button>

            {loadingCategory && (
              <span className="flex items-center gap-2 text-xs text-[#A7A7A7]">
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: activeCategory.accent }}
                />
                Fetching fresh tracks...
              </span>
            )}
          </div>

          {loadingCategory && liveCatTracks.length === 0 ? (
            <TrackRowSkeletonList count={8} />
          ) : (
            <div className="rounded-xl bg-[#181818]/65 p-2">
              {combinedCategoryTracks.map((track, idx) => (
                <TrackRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  index={idx}
                  contextList={combinedCategoryTracks}
                />
              ))}
            </div>
          )}

          <div className="flex justify-center pt-2">
            <button
              onClick={() =>
                void fetchCategoryTracks(
                  activeCategory,
                  currentCatPage + 1,
                  true
                )
              }
              disabled={loadingCategory}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-[#242424] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#323232] disabled:opacity-50"
            >
              {loadingCategory ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              <span>
                {loadingCategory ? "Loading More Songs..." : "Load More Songs"}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== SEARCH VIEW ====================
  if (activeView === "search") {
    const combinedResults =
      liveResults.length > 0 ? liveResults : localSearchMatches;

    return (
      <div className="space-y-6 px-4 pb-10 pt-2 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              {searchQuery.trim()
                ? `Results for "${searchQuery.trim()}"`
                : "Search Unlimited Songs & Artists"}
            </h1>
            <p className="text-xs text-[#A7A7A7]">
              Search any song, singer, movie, or browse 12 curated genres instantly
            </p>
          </div>
          {searching && (
            <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white">
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                style={{ color: moodTheme.accent }}
              />
              <span>Searching live...</span>
            </div>
          )}
        </div>

        {/* Quick Artist & Mood Search Pills */}
        <div className="flex flex-wrap gap-2">
          {QUICK_SEARCH_TAGS.map((tag) => (
            <button
              key={tag}
              onClick={() => setSearchQuery(tag)}
              className="flex items-center gap-1.5 rounded-full bg-[#242424] px-3.5 py-1.5 text-xs font-medium text-[#E5E5E5] transition hover:bg-[#333333] hover:text-white"
            >
              <Search className="h-3 w-3 text-[#A7A7A7]" />
              <span>{tag}</span>
            </button>
          ))}
        </div>

        {searchError && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {searchError}
          </div>
        )}

        {searchQuery.trim() ? (
          searching && liveResults.length === 0 ? (
            <TrackRowSkeletonList count={8} />
          ) : combinedResults.length > 0 ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#A7A7A7]">
                  {liveResults.length > 0
                    ? `Live Playable Tracks (${liveResults.length})`
                    : `Library Matches (${localSearchMatches.length})`}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      combinedResults[0] &&
                      void startRadioForTrack(combinedResults[0], true)
                    }
                    disabled={isRadioLoading}
                    className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
                  >
                    <Radio
                      className="h-3.5 w-3.5"
                      style={{ color: moodTheme.accent }}
                    />
                    <span>Start Artist Radio</span>
                  </button>
                  <button
                    onClick={() => playTrack(combinedResults[0], combinedResults)}
                    className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                    style={{ backgroundColor: moodTheme.accent }}
                  >
                    <Play className="h-3.5 w-3.5 fill-black" />
                    <span>Play All</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#181818]/70 p-2">
                {combinedResults.map((track, idx) => (
                  <TrackRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    index={idx}
                    contextList={combinedResults}
                  />
                ))}
              </div>

              {liveResults.length > 0 && (
                <div className="flex justify-center pt-1">
                  <button
                    onClick={handleLoadMoreSearch}
                    disabled={loadingMoreSearch}
                    className="flex items-center gap-2 rounded-full border border-white/20 bg-[#242424] px-6 py-2 text-xs font-bold text-white transition hover:bg-[#323232] disabled:opacity-50"
                  >
                    {loadingMoreSearch ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlusCircle className="h-4 w-4" />
                    )}
                    <span>
                      {loadingMoreSearch ? "Loading More..." : "Load More Results"}
                    </span>
                  </button>
                </div>
              )}
            </section>
          ) : (
            !searching && (
              <div className="flex flex-col items-center justify-center rounded-2xl bg-[#181818] py-14 text-center">
                <Music2 className="mb-3 h-10 w-10 text-[#A7A7A7]" />
                <p className="text-base font-bold text-white">
                  No tracks found for &ldquo;{searchQuery}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[#A7A7A7]">
                  Try another singer, movie name, or tap one of the quick tags above.
                </p>
              </div>
            )
          )
        ) : (
          renderBrowseCategoriesGrid()
        )}
      </div>
    );
  }

  // ==================== LIKED SONGS VIEW ====================
  if (activeView === "liked") {
    return (
      <div className="pb-10">
        <div
          className="flex flex-col gap-5 px-4 pb-6 pt-6 sm:flex-row sm:items-end md:px-6"
          style={{
            background:
              "linear-gradient(180deg, rgba(99, 102, 241, 0.55) 0%, rgba(18, 18, 18, 0.95) 100%)",
          }}
        >
          <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-emerald-400 shadow-2xl sm:h-44 sm:w-44">
            <Heart className="h-16 w-16 fill-white text-white" />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-white/80">
              Playlist
            </span>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              Liked Songs
            </h1>
            <p className="text-sm text-white/80">
              {likedSongs.length} {likedSongs.length === 1 ? "song" : "songs"} saved locally
            </p>
          </div>
        </div>

        <div className="px-4 pt-4 md:px-6">
          {likedSongs.length > 0 ? (
            <>
              <div className="mb-4 flex items-center gap-4">
                <button
                  onClick={() => playTrack(likedSongs[0], likedSongs)}
                  className="flex h-12 w-12 items-center justify-center rounded-full text-black shadow-xl transition hover:scale-105"
                  style={{ backgroundColor: moodTheme.accent }}
                  title="Play Liked Songs"
                >
                  <Play className="ml-0.5 h-5 w-5 fill-black" />
                </button>
              </div>
              <div className="rounded-xl bg-[#181818]/60 p-2">
                {likedSongs.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    contextList={likedSongs}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="mt-6 flex flex-col items-center justify-center rounded-2xl bg-[#181818] py-16 text-center">
              <Heart className="mb-3 h-10 w-10 text-[#A7A7A7]" />
              <p className="text-base font-bold text-white">
                No liked songs yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#A7A7A7]">
                Tap the heart icon on any curated or live-searched song to save it here permanently.
              </p>
              <button
                onClick={() => setActiveView("home")}
                className="mt-5 rounded-full bg-white px-5 py-2 text-xs font-bold text-black transition hover:scale-105"
              >
                Explore Songs
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== RECENTLY PLAYED VIEW ====================
  if (activeView === "recent") {
    return (
      <div className="space-y-6 px-4 pb-10 pt-4 md:px-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#242424]">
              <Clock className="h-6 w-6" style={{ color: moodTheme.accent }} />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white">
                Recently Played
              </h1>
              <p className="text-xs text-[#A7A7A7]">
                Your listening history saved automatically in browser storage
              </p>
            </div>
          </div>
          {recentlyPlayed.length > 0 && (
            <button
              onClick={() => playTrack(recentlyPlayed[0], recentlyPlayed)}
              className="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-black transition hover:scale-105"
              style={{ backgroundColor: moodTheme.accent }}
            >
              <Play className="h-3.5 w-3.5 fill-black" />
              Resume All
            </button>
          )}
        </div>

        {recentlyPlayed.length > 0 ? (
          <div className="rounded-xl bg-[#181818]/60 p-2">
            {recentlyPlayed.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                contextList={recentlyPlayed}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[#181818] py-16 text-center">
            <Clock className="mb-3 h-10 w-10 text-[#A7A7A7]" />
            <p className="text-base font-bold text-white">Nothing played yet</p>
            <p className="mt-1 text-xs text-[#A7A7A7]">
              Hit play on any track and it will appear right here.
            </p>
          </div>
        )}
      </div>
    );
  }

  // ==================== MOOD PLAYLIST DETAIL VIEW ====================
  if (activeView === "mood") {
    const comboKey = `${activeMood}_${activeLanguage}`;
    const liveCombo = moodLiveMap[comboKey] || [];
    const currentMoodPage = moodPageMap[comboKey] || 0;
    const baseCurated =
      curatedForActiveMood.length > 0
        ? curatedForActiveMood
        : CURATED_TRACKS.filter((t) => t.mood === activeMood);
    const moodPlaylist = dedupeById([...baseCurated, ...liveCombo]);

    return (
      <div className="pb-12">
        <div
          className="flex flex-col gap-5 px-4 pb-6 pt-6 sm:flex-row sm:items-end md:px-6"
          style={{
            background: `linear-gradient(180deg, ${moodTheme.gradientFrom} 0%, ${moodTheme.gradientVia} 55%, rgba(18, 18, 18, 0.98) 100%)`,
          }}
        >
          <div
            className="flex h-36 w-36 shrink-0 items-center justify-center rounded-2xl text-6xl shadow-2xl sm:h-44 sm:w-44"
            style={{
              background: `linear-gradient(135deg, ${moodTheme.accent}66, #181818)`,
              border: `1px solid ${moodTheme.accent}55`,
            }}
          >
            {moodTheme.emoji}
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/90">
              <Radio className="h-3 w-3" style={{ color: moodTheme.accent }} />
              Mood Radio Mix
            </span>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              {moodTheme.label} Vibes
            </h1>
            <p className="max-w-xl text-sm text-white/80">
              {moodTheme.description}
            </p>
            <p className="text-xs font-semibold text-white/70">
              {moodPlaylist.length} curated + live tracks
            </p>
          </div>
        </div>

        <div className="space-y-5 px-4 pt-4 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  moodPlaylist.length > 0 &&
                  playTrack(moodPlaylist[0], moodPlaylist)
                }
                className="flex h-12 w-12 items-center justify-center rounded-full text-black shadow-xl transition hover:scale-105"
                style={{ backgroundColor: moodTheme.accent }}
                title={`Play ${moodTheme.label} Mix`}
              >
                <Play className="ml-0.5 h-5 w-5 fill-black" />
              </button>

              {loadingMoodLive && (
                <span className="flex items-center gap-1.5 text-xs text-[#A7A7A7]">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    style={{ color: moodTheme.accent }}
                  />
                  Blending live {activeLanguage === "All" ? "" : activeLanguage} tracks...
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LANGUAGE_FILTERS.map((lang) => (
                <button
                  key={lang}
                  onClick={() => setActiveLanguage(lang)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    activeLanguage === lang
                      ? "bg-white text-black"
                      : "bg-[#242424] text-[#B3B3B3] hover:bg-[#323232] hover:text-white"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#181818]/65 p-2">
            {moodPlaylist.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                contextList={moodPlaylist}
              />
            ))}
          </div>

          <div className="flex justify-center pt-1">
            <button
              onClick={() =>
                void fetchMoodComboTracks(
                  activeMood,
                  activeLanguage,
                  currentMoodPage + 1,
                  true
                )
              }
              disabled={loadingMoodLive}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-[#242424] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#323232] disabled:opacity-50"
            >
              {loadingMoodLive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              <span>
                {loadingMoodLive ? "Loading More Songs..." : "Load More Songs"}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== HOME VIEW (DEFAULT) ====================
  const homeComboKey = `${activeMood}_${activeLanguage}`;
  const homeLiveTracks = moodLiveMap[homeComboKey] || [];
  const homeMoodPage = moodPageMap[homeComboKey] || 0;
  const starterMix =
    curatedForActiveMood.length > 0
      ? curatedForActiveMood
      : CURATED_TRACKS.filter((t) => t.mood === activeMood);
  const blendedMoodMix = dedupeById([...starterMix, ...homeLiveTracks]);

  return (
    <div className="pb-12">
      {/* Dynamic Mood-Adaptive Hero Header */}
      <div
        className="px-4 pb-6 pt-4 transition-colors duration-500 md:px-6"
        style={{
          background: `linear-gradient(180deg, ${moodTheme.gradientFrom} 0%, ${moodTheme.gradientVia} 55%, rgba(18, 18, 18, 0) 100%)`,
        }}
      >
        <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-white/75">
              {getGreeting()} • Unlimited Mood-Adaptive Stream
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-4xl">
              Feeling{" "}
              <span style={{ color: moodTheme.accent }}>
                {moodTheme.label} {moodTheme.emoji}
              </span>
            </h1>
            <p className="mt-1 text-sm text-white/80">{moodTheme.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() =>
                blendedMoodMix.length > 0 &&
                playTrack(blendedMoodMix[0], blendedMoodMix)
              }
              className="flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-black shadow-lg transition hover:scale-105"
              style={{ backgroundColor: moodTheme.accent }}
            >
              <Play className="h-4 w-4 fill-black" />
              <span>Play {moodTheme.shortLabel} Mix</span>
            </button>

            <button
              onClick={() => setIsScanModalOpen(true)}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-black/40 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/60"
            >
              <Camera className="h-4 w-4" style={{ color: moodTheme.accent }} />
              <span>Scan My Face</span>
            </button>
          </div>
        </div>

        {/* One-Click Mood & Language Filters */}
        {renderFilterPills()}
      </div>

      <div className="space-y-9 px-4 md:px-6">
        {/* Quick Spotify-style Mood Grid Tiles */}
        <section>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {MOOD_LIST.map((mood) => {
              const moodTracks = CURATED_TRACKS.filter((t) => t.mood === mood.id);
              const isSelected = activeMood === mood.id;
              return (
                <div
                  key={mood.id}
                  onClick={() => setActiveMood(mood.id, true)}
                  className={`group flex cursor-pointer items-center justify-between overflow-hidden rounded-lg transition-all ${
                    isSelected
                      ? "bg-white/15 ring-1 ring-white/25"
                      : "bg-white/[0.07] hover:bg-white/[0.14]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center text-2xl"
                      style={{
                        background: `linear-gradient(135deg, ${mood.gradientFrom}, #181818)`,
                      }}
                    >
                      {mood.emoji}
                    </div>
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-bold text-white">
                        {mood.label}
                      </p>
                      <p className="truncate text-[11px] text-[#A7A7A7]">
                        Endless {mood.shortLabel} Radio
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMood(mood.id, false);
                      if (moodTracks.length > 0) {
                        playTrack(moodTracks[0], moodTracks);
                      }
                    }}
                    className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black opacity-0 shadow-lg transition-all group-hover:opacity-100 hover:scale-105"
                    style={{ backgroundColor: mood.accent }}
                    aria-label={`Play ${mood.label}`}
                  >
                    <Play className="ml-0.5 h-4 w-4 fill-black" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Browse All Categories (12 Spotify-Style Cards) */}
        {renderBrowseCategoriesGrid()}

        {/* Active Mood + Language Blended Picks (Curated Starter + 20+ Live Tracks) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">
                {moodTheme.label} Mix
                {activeLanguage !== "All" ? ` • ${activeLanguage}` : ""}
              </h2>
              <p className="text-xs text-[#A7A7A7]">
                {blendedMoodMix.length} instant starter &amp; live-streamed tracks
              </p>
            </div>
            <div className="flex items-center gap-3">
              {loadingMoodLive && (
                <span className="flex items-center gap-1.5 text-xs text-[#A7A7A7]">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    style={{ color: moodTheme.accent }}
                  />
                  Fetching fresh tracks...
                </span>
              )}
              <button
                onClick={() => setActiveView("mood")}
                className="text-xs font-bold uppercase tracking-wider text-[#A7A7A7] hover:text-white"
              >
                Open Full Mix
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {blendedMoodMix.slice(0, 12).map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                contextList={blendedMoodMix}
              />
            ))}
          </div>

          {blendedMoodMix.length > 12 && (
            <div className="rounded-xl bg-[#181818]/70 p-2">
              {blendedMoodMix.slice(12).map((track, idx) => (
                <TrackRow
                  key={`blend-row-${track.id}-${idx}`}
                  track={track}
                  index={idx + 12}
                  contextList={blendedMoodMix}
                />
              ))}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <button
              onClick={() =>
                void fetchMoodComboTracks(
                  activeMood,
                  activeLanguage,
                  homeMoodPage + 1,
                  true
                )
              }
              disabled={loadingMoodLive}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-[#242424] px-6 py-2 text-xs font-bold text-white transition hover:bg-[#323232] disabled:opacity-50"
            >
              {loadingMoodLive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              <span>
                {loadingMoodLive ? "Loading More Songs..." : "Load More Songs"}
              </span>
            </button>
          </div>
        </section>

        {/* Recently Played Shelf (if any) */}
        {recentlyPlayed.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">Jump Back In</h2>
              <button
                onClick={() => setActiveView("recent")}
                className="text-xs font-bold uppercase tracking-wider text-[#A7A7A7] hover:text-white"
              >
                Show All
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {recentlyPlayed.slice(0, 6).map((track) => (
                <TrackCard
                  key={`recent-${track.id}`}
                  track={track}
                  contextList={recentlyPlayed}
                />
              ))}
            </div>
          </section>
        )}

        {/* Curated Starter Library */}
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              {activeLanguage === "All"
                ? "Starter Essentials Across All Languages"
                : `${activeLanguage} Starter Essentials`}
            </h2>
            <p className="text-xs text-[#A7A7A7]">
              Zero-latency curated picks across Hindi, English, Punjabi, Gujarati &amp; Lo-Fi
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {curatedByLanguage.slice(0, 6).map((track) => (
              <TrackCard
                key={`lib-${track.id}`}
                track={track}
                contextList={curatedByLanguage}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
