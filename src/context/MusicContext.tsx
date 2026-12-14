"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CURATED_TRACKS } from "@/data/library";
import { MOOD_THEMES } from "@/data/moods";
import {
  getCachedTracks,
  getCachedYoutubeId,
  setCachedTracks,
  setCachedYoutubeId,
} from "@/lib/clientCache";
import {
  ActiveView,
  CategoryItem,
  LanguageFilter,
  MoodId,
  RepeatMode,
  Track,
} from "@/types/music";

const LIKED_STORAGE_KEY = "moodbase_liked_songs_v1";
const RECENT_STORAGE_KEY = "moodbase_recent_songs_v1";
const VOLUME_STORAGE_KEY = "moodbase_volume_v1";

interface MusicContextValue {
  // Navigation & Filters
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  activeMood: MoodId;
  setActiveMood: (mood: MoodId, openMoodView?: boolean) => void;
  activeLanguage: LanguageFilter;
  setActiveLanguage: (lang: LanguageFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  activeCategory: CategoryItem | null;
  openCategory: (category: CategoryItem) => void;
  autoRadio: boolean;
  toggleAutoRadio: () => void;
  isRadioLoading: boolean;
  startRadioForTrack: (track: Track, playImmediately?: boolean) => Promise<void>;

  // Library & Persistence
  likedSongs: Track[];
  recentlyPlayed: Track[];
  isLiked: (id: string) => boolean;
  toggleLike: (track: Track) => void;

  // Playback & Queue
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  isBuffering: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  muted: boolean;
  progress: number;
  duration: number;
  showVideo: boolean;
  isQueueOpen: boolean;
  isScanModalOpen: boolean;
  toast: string | null;

  // Actions
  playTrack: (track: Track, listContext?: Track[]) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrev: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  seekTo: (seconds: number) => void;
  setShowVideo: (show: boolean | ((prev: boolean) => boolean)) => void;
  setIsQueueOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setIsScanModalOpen: (open: boolean) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  showToast: (msg: string) => void;

  // Player Bridge Hooks (used by PlayerBar YouTube IFrame)
  registerSeekHandler: (fn: (sec: number) => void) => void;
  registerPlayStateHandler: (fn: (playing: boolean) => void) => void;
  onPlayerProgress: (currentSec: number, totalSec: number) => void;
  onPlayerStateChange: (playing: boolean, buffering: boolean, ended: boolean) => void;
  onPlayerEmbedError: (failedTrack: Track) => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const [activeMood, setActiveMoodState] = useState<MoodId>("happy");
  const [activeLanguage, setActiveLanguage] = useState<LanguageFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryItem | null>(null);
  const [autoRadio, setAutoRadio] = useState(true);
  const [isRadioLoading, setIsRadioLoading] = useState(false);

  const [likedSongs, setLikedSongs] = useState<Track[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(
    CURATED_TRACKS[1] // Badtameez Dil ready in bar on initial load
  );
  const [queue, setQueue] = useState<Track[]>(CURATED_TRACKS.slice(0, 10));
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [volume, setVolumeState] = useState(80);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(CURATED_TRACKS[1].durationSeconds);
  const [showVideo, setShowVideo] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekHandlerRef = useRef<((sec: number) => void) | null>(null);
  const playStateHandlerRef = useRef<((playing: boolean) => void) | null>(null);
  const fallbackAttemptedRef = useRef<Set<string>>(new Set());
  const resolvedYtCacheRef = useRef<Map<string, string>>(new Map());
  const resolvingIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  // Load persisted data from localStorage
  useEffect(() => {
    try {
      const savedLikes = localStorage.getItem(LIKED_STORAGE_KEY);
      if (savedLikes) {
        const parsed = JSON.parse(savedLikes);
        if (Array.isArray(parsed)) setLikedSongs(parsed);
      }
      const savedRecent = localStorage.getItem(RECENT_STORAGE_KEY);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentlyPlayed(parsed);
          setCurrentTrack(parsed[0]);
          setDuration(parsed[0].durationSeconds || 210);
        }
      }
      const savedVol = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (savedVol !== null) {
        const num = Number(savedVol);
        if (!Number.isNaN(num)) setVolumeState(Math.max(0, Math.min(100, num)));
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(likedSongs));
    } catch {
      // Ignore quota errors
    }
  }, [likedSongs, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentlyPlayed));
    } catch {
      // Ignore quota errors
    }
  }, [recentlyPlayed, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {
      // Ignore
    }
  }, [volume, hydrated]);

  // Apply mood accent CSS custom properties dynamically
  useEffect(() => {
    const theme = MOOD_THEMES[activeMood];
    document.documentElement.style.setProperty("--mood-accent", theme.accent);
    document.documentElement.style.setProperty(
      "--mood-accent-hover",
      theme.accentHover
    );
  }, [activeMood]);

  const setActiveMood = useCallback(
    (mood: MoodId, openMoodView = true) => {
      setActiveMoodState(mood);
      if (openMoodView) {
        setActiveView("mood");
      }
    },
    []
  );

  const isLiked = useCallback(
    (id: string) => likedSongs.some((t) => t.id === id),
    [likedSongs]
  );

  const toggleLike = useCallback(
    (track: Track) => {
      setLikedSongs((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        if (exists) {
          showToast(`Removed "${track.title}" from Liked Songs`);
          return prev.filter((t) => t.id !== track.id);
        } else {
          showToast(`Saved "${track.title}" to Liked Songs`);
          return [track, ...prev];
        }
      });
    },
    [showToast]
  );

  const recordRecent = useCallback((track: Track) => {
    setRecentlyPlayed((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      return [track, ...filtered].slice(0, 25);
    });
  }, []);

  const getExistingYoutubeId = useCallback((track: Track): string | undefined => {
    if (track.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(track.youtubeId)) {
      return track.youtubeId;
    }
    const cached =
      resolvedYtCacheRef.current.get(track.id) || getCachedYoutubeId(track.id);
    if (cached) {
      resolvedYtCacheRef.current.set(track.id, cached);
      return cached;
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(track.id)) return track.id;
    return undefined;
  }, []);

  const resolveYoutubeStream = useCallback(
    async (track: Track, updateIfCurrent = true): Promise<string | undefined> => {
      const existing = getExistingYoutubeId(track);
      if (existing) return existing;
      if (resolvingIdsRef.current.has(track.id)) return undefined;

      resolvingIdsRef.current.add(track.id);
      const primaryArtist = track.artist.split(/[,&]/)[0].trim();
      const q = `${track.title} ${primaryArtist} official audio`;

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&mood=${track.mood}&limit=5`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          const match = (data.tracks as Track[])?.find(
            (t) =>
              (t.youtubeId || t.id) &&
              !fallbackAttemptedRef.current.has(t.youtubeId || t.id)
          );
          const ytId = match?.youtubeId || match?.id;
          if (ytId && /^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
            resolvedYtCacheRef.current.set(track.id, ytId);
            setCachedYoutubeId(track.id, ytId);
            const enriched: Track = { ...track, youtubeId: ytId };

            setQueue((prev) =>
              prev.map((item) =>
                item.id === track.id ? { ...item, youtubeId: ytId } : item
              )
            );
            setRecentlyPlayed((prev) =>
              prev.map((item) =>
                item.id === track.id ? { ...item, youtubeId: ytId } : item
              )
            );
            setLikedSongs((prev) =>
              prev.map((item) =>
                item.id === track.id ? { ...item, youtubeId: ytId } : item
              )
            );
            if (updateIfCurrent) {
              setCurrentTrack((prev) =>
                prev && prev.id === track.id ? enriched : prev
              );
            }
            return ytId;
          }
        }
      } catch {
        // Ignore transient resolver error
      } finally {
        resolvingIdsRef.current.delete(track.id);
      }
      return undefined;
    },
    [getExistingYoutubeId]
  );

  const playTrack = useCallback(
    (track: Track, listContext?: Track[]) => {
      const cachedYt = getExistingYoutubeId(track);
      const readyTrack: Track = cachedYt
        ? { ...track, youtubeId: cachedYt }
        : track;

      setCurrentTrack(readyTrack);
      setProgress(0);
      setDuration(readyTrack.durationSeconds || 210);
      setIsPlaying(true);
      setIsBuffering(true);
      recordRecent(readyTrack);

      const nextQueue =
        listContext && listContext.length > 0
          ? listContext
          : queue.some((t) => t.id === readyTrack.id)
          ? queue
          : [readyTrack, ...queue];

      if (listContext && listContext.length > 0) {
        setQueue(listContext);
      } else {
        setQueue((prev) => {
          if (prev.some((t) => t.id === readyTrack.id)) return prev;
          return [readyTrack, ...prev];
        });
      }

      if (!cachedYt) {
        void resolveYoutubeStream(readyTrack, true).then((ytId) => {
          if (!ytId) {
            showToast(`Could not find playable stream for "${readyTrack.title}"`);
          }
        });
      }

      // Silently pre-resolve the next track in queue so Next is instant
      const idx = nextQueue.findIndex((t) => t.id === readyTrack.id);
      const upcoming = idx >= 0 ? nextQueue[idx + 1] : undefined;
      if (upcoming && !getExistingYoutubeId(upcoming)) {
        void resolveYoutubeStream(upcoming, false);
      }
    },
    [getExistingYoutubeId, queue, recordRecent, resolveYoutubeStream, showToast]
  );

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) return;
    setIsPlaying((prev) => {
      const next = !prev;
      playStateHandlerRef.current?.(next);
      return next;
    });
  }, [currentTrack]);

  const openCategory = useCallback((category: CategoryItem) => {
    setActiveCategory(category);
    setActiveMoodState(category.mood);
    setActiveView("category");
  }, []);

  const toggleAutoRadio = useCallback(() => {
    setAutoRadio((prev) => {
      showToast(!prev ? "Auto-Radio enabled — endless music" : "Auto-Radio paused");
      return !prev;
    });
  }, [showToast]);

  const startRadioForTrack = useCallback(
    async (seedTrack: Track, playImmediately = false) => {
      setIsRadioLoading(true);
      const cleanArtist = seedTrack.artist
        .split(/[,&]/)[0]
        .replace(/-\s*Topic$/i, "")
        .trim();
      const query = `${cleanArtist}`;

      try {
        const cacheKey = `radio:${cleanArtist.toLowerCase()}:${seedTrack.mood}:${seedTrack.language}`;
        let fetched: Track[] = getCachedTracks(cacheKey) || [];

        if (fetched.length === 0) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          const res = await fetch(
            `/api/metadata?q=${encodeURIComponent(query)}&mood=${seedTrack.mood}&language=${encodeURIComponent(
              seedTrack.language
            )}&limit=25`,
            { signal: controller.signal }
          );
          clearTimeout(timer);
          if (res.ok) {
            const data = await res.json();
            fetched = ((data.tracks as Track[]) || []).filter(
              (t) =>
                t.id !== seedTrack.id &&
                t.title.toLowerCase() !== seedTrack.title.toLowerCase()
            );
            if (fetched.length > 0) {
              setCachedTracks(cacheKey, fetched);
            }
          }
        }

        if (fetched.length > 0) {
          setQueue((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const fresh = fetched.filter((t) => !existingIds.has(t.id));
            return playImmediately
              ? [seedTrack, ...fresh]
              : [...prev, ...fresh];
          });
          if (playImmediately) {
            playTrack(fetched[0]);
          }
          showToast(
            `Radio started: ${fetched.length} similar ${cleanArtist} tracks queued`
          );
          return;
        }
        showToast("Could not fetch radio tracks right now");
      } catch {
        showToast("Radio search unavailable right now");
      } finally {
        setIsRadioLoading(false);
      }
    },
    [playTrack, showToast]
  );

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === "one" && currentTrack) {
      seekHandlerRef.current?.(0);
      setProgress(0);
      setIsPlaying(true);
      playStateHandlerRef.current?.(true);
      return;
    }

    const currentIdx = currentTrack
      ? queue.findIndex((t) => t.id === currentTrack.id)
      : -1;

    let nextIdx: number;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === currentIdx);
    } else {
      nextIdx = currentIdx + 1;
      if (nextIdx >= queue.length) {
        if (repeat === "all") {
          nextIdx = 0;
        } else if (autoRadio && currentTrack && !isRadioLoading) {
          void startRadioForTrack(currentTrack, true);
          return;
        } else {
          nextIdx = 0;
        }
      }
    }

    const nextTrack = queue[nextIdx];
    if (nextTrack) {
      playTrack(nextTrack);
    }
  }, [
    queue,
    repeat,
    currentTrack,
    shuffle,
    autoRadio,
    isRadioLoading,
    startRadioForTrack,
    playTrack,
  ]);

  const playPrev = useCallback(() => {
    if (progress > 4) {
      seekHandlerRef.current?.(0);
      setProgress(0);
      return;
    }
    if (queue.length === 0) return;
    const currentIdx = currentTrack
      ? queue.findIndex((t) => t.id === currentTrack.id)
      : 0;
    const prevIdx = currentIdx <= 0 ? queue.length - 1 : currentIdx - 1;
    const prevTrack = queue[prevIdx];
    if (prevTrack) {
      playTrack(prevTrack);
    }
  }, [progress, queue, currentTrack, playTrack]);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      showToast(!prev ? "Shuffle enabled" : "Shuffle disabled");
      return !prev;
    });
  }, [showToast]);

  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => {
      const next: RepeatMode =
        prev === "off" ? "all" : prev === "all" ? "one" : "off";
      const label =
        next === "off"
          ? "Repeat off"
          : next === "all"
          ? "Repeat playlist"
          : "Repeat current track";
      showToast(label);
      return next;
    });
  }, [showToast]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(100, vol));
    setVolumeState(clamped);
    if (clamped > 0) setMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const seekTo = useCallback((seconds: number) => {
    setProgress(seconds);
    seekHandlerRef.current?.(seconds);
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) {
          showToast(`"${track.title}" is already in queue`);
          return prev;
        }
        showToast(`Added "${track.title}" to queue`);
        return [...prev, track];
      });
    },
    [showToast]
  );

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const registerSeekHandler = useCallback((fn: (sec: number) => void) => {
    seekHandlerRef.current = fn;
  }, []);

  const registerPlayStateHandler = useCallback((fn: (playing: boolean) => void) => {
    playStateHandlerRef.current = fn;
  }, []);

  const onPlayerProgress = useCallback((currentSec: number, totalSec: number) => {
    setProgress(currentSec);
    if (totalSec > 0) setDuration(totalSec);
  }, []);

  const onPlayerStateChange = useCallback(
    (playing: boolean, buffering: boolean, ended: boolean) => {
      setIsPlaying(playing);
      setIsBuffering(buffering);
      if (ended) {
        playNext();
      }
    },
    [playNext]
  );

  // Automatic fallback if a YouTube track blocks embedding (error 101/150)
  const onPlayerEmbedError = useCallback(
    async (failedTrack: Track) => {
      const failedYt = failedTrack.youtubeId || failedTrack.id;
      if (fallbackAttemptedRef.current.has(failedYt)) {
        showToast(`Stream restricted for "${failedTrack.title}", skipping...`);
        playNext();
        return;
      }
      fallbackAttemptedRef.current.add(failedYt);
      try {
        const primaryArtist = failedTrack.artist.split(/[,&]/)[0].trim();
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(
            `${failedTrack.title} ${primaryArtist} lyrical audio`
          )}&mood=${failedTrack.mood}&limit=10`
        );
        if (res.ok) {
          const data = await res.json();
          const alt = (data.tracks as Track[])?.find((t) => {
            const candidateYt = t.youtubeId || t.id;
            return (
              candidateYt !== failedYt &&
              !fallbackAttemptedRef.current.has(candidateYt)
            );
          });
          const altYt = alt?.youtubeId || alt?.id;
          if (altYt) {
            fallbackAttemptedRef.current.add(altYt);
            resolvedYtCacheRef.current.set(failedTrack.id, altYt);
            setCachedYoutubeId(failedTrack.id, altYt);
            const replacement: Track = {
              ...failedTrack,
              youtubeId: altYt,
            };
            setQueue((prev) =>
              prev.map((item) =>
                item.id === failedTrack.id ? replacement : item
              )
            );
            setCurrentTrack(replacement);
            setIsPlaying(true);
            setIsBuffering(true);
            return;
          }
        }
      } catch {
        // Ignore network errors and skip
      }
      showToast(`Skipping unavailable track "${failedTrack.title}"`);
      playNext();
    },
    [playNext, showToast]
  );

  const value = useMemo<MusicContextValue>(
    () => ({
      activeView,
      setActiveView,
      activeMood,
      setActiveMood,
      activeLanguage,
      setActiveLanguage,
      searchQuery,
      setSearchQuery,
      activeCategory,
      openCategory,
      autoRadio,
      toggleAutoRadio,
      isRadioLoading,
      startRadioForTrack,
      likedSongs,
      recentlyPlayed,
      isLiked,
      toggleLike,
      currentTrack,
      queue,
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
      isScanModalOpen,
      toast,
      playTrack,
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
      setIsScanModalOpen,
      addToQueue,
      removeFromQueue,
      showToast,
      registerSeekHandler,
      registerPlayStateHandler,
      onPlayerProgress,
      onPlayerStateChange,
      onPlayerEmbedError,
    }),
    [
      activeView,
      activeMood,
      setActiveMood,
      activeLanguage,
      searchQuery,
      activeCategory,
      openCategory,
      autoRadio,
      toggleAutoRadio,
      isRadioLoading,
      startRadioForTrack,
      likedSongs,
      recentlyPlayed,
      isLiked,
      toggleLike,
      currentTrack,
      queue,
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
      isScanModalOpen,
      toast,
      playTrack,
      togglePlayPause,
      playNext,
      playPrev,
      toggleShuffle,
      cycleRepeat,
      setVolume,
      toggleMute,
      seekTo,
      addToQueue,
      removeFromQueue,
      showToast,
      registerSeekHandler,
      registerPlayStateHandler,
      onPlayerProgress,
      onPlayerStateChange,
      onPlayerEmbedError,
    ]
  );

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}

export function useMusic() {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error("useMusic must be used within a MusicProvider");
  }
  return ctx;
}
