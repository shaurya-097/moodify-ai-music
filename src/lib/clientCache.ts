import { Track } from "@/types/music";

const TRACKS_PREFIX = "moodify_tracks_v1:";
const YT_ID_PREFIX = "moodify_ytid_v1:";
const MAX_MEM_ENTRIES = 60;

const memTracksCache = new Map<string, Track[]>();
const memYtIdCache = new Map<string, string>();

export function getCachedTracks(key: string): Track[] | null {
  const mem = memTracksCache.get(key);
  if (mem && mem.length > 0) return mem;

  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TRACKS_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      memTracksCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function setCachedTracks(key: string, tracks: Track[]): void {
  if (!tracks || tracks.length === 0) return;
  if (memTracksCache.size >= MAX_MEM_ENTRIES) {
    const oldestKey = memTracksCache.keys().next().value;
    if (oldestKey) memTracksCache.delete(oldestKey);
  }
  memTracksCache.set(key, tracks);

  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TRACKS_PREFIX + key, JSON.stringify(tracks));
  } catch {
    // Ignore sessionStorage quota errors
  }
}

export function getCachedYoutubeId(trackId: string): string | undefined {
  const mem = memYtIdCache.get(trackId);
  if (mem) return mem;

  if (typeof window === "undefined") return undefined;
  try {
    const val = window.sessionStorage.getItem(YT_ID_PREFIX + trackId);
    if (val && /^[a-zA-Z0-9_-]{11}$/.test(val)) {
      memYtIdCache.set(trackId, val);
      return val;
    }
  } catch {
    // Ignore
  }
  return undefined;
}

export function setCachedYoutubeId(trackId: string, youtubeId: string): void {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) return;
  memYtIdCache.set(trackId, youtubeId);

  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(YT_ID_PREFIX + trackId, youtubeId);
  } catch {
    // Ignore
  }
}
