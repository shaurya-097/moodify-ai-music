export type MoodId =
  | "happy"
  | "sad"
  | "angry"
  | "energetic"
  | "lonely"
  | "chill"
  | "romantic";

export type LanguageFilter =
  | "All"
  | "Hindi"
  | "English"
  | "Punjabi"
  | "Gujarati"
  | "Lo-Fi";

export type TrackLanguage = Exclude<LanguageFilter, "All">;

export interface Track {
  id: string; // Unique track ID (YouTube ID or "itunes-<trackId>")
  youtubeId?: string; // Verified/resolved YouTube video ID for playback
  title: string;
  artist: string;
  album?: string;
  year?: string;
  genre?: string;
  duration: string; // e.g. "3:45"
  durationSeconds: number;
  coverUrl: string; // High-res square album art (600x600bb.jpg)
  thumbnail?: string; // Legacy fallback for existing localStorage entries
  mood: MoodId;
  language: TrackLanguage;
  isLiveResult?: boolean;
}

export function getTrackCover(track: Track): string {
  return (
    track.coverUrl ||
    track.thumbnail ||
    (track.youtubeId
      ? `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`
      : "")
  );
}

export interface MoodTheme {
  id: MoodId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accent: string; // hex color for dynamic accent
  accentHover: string;
  gradientFrom: string; // Tailwind or CSS color
  gradientVia: string;
  badgeBg: string;
  emoji: string;
  searchKeywords: string;
}

export interface CategoryItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  mood: MoodId;
  defaultLanguage: TrackLanguage | "All";
  gradientFrom: string;
  gradientTo: string;
  accent: string;
  iconName:
    | "heart-crack"
    | "heart"
    | "zap"
    | "party"
    | "headphones"
    | "moon"
    | "flame"
    | "sparkles"
    | "disc"
    | "music"
    | "crown"
    | "globe";
  queries: string[];
}

export type ActiveView =
  | "home"
  | "search"
  | "liked"
  | "mood"
  | "recent"
  | "category";

export type RepeatMode = "off" | "all" | "one";
