import { NextRequest, NextResponse } from "next/server";
import yts from "yt-search";
import { MoodId, Track, TrackLanguage } from "@/types/music";

export const dynamic = "force-dynamic";

interface ITunesSong {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
}

function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "3:30";
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function cleanTrackString(raw: string): string {
  return raw
    .replace(/\s*\(From\s+"[^"]+"\)/gi, "")
    .replace(/\s*\(Original Motion Picture Soundtrack\)/gi, "")
    .replace(/\s*\[[^\]]*(4K|HD|Official|Lyrical|Video|Audio)[^\]]*\]/gi, "")
    .replace(/\s*\([^)]*(Official|Lyrical|Video|Full Song|Audio|4K|HD)[^)]*\)/gi, "")
    .replace(/\s*\|\s*(T-Series|Zee Music|Sony Music|YRF|Speed Records).*$/i, "")
    .replace(/\s*-\s*Single$/i, "")
    .trim();
}

function inferLanguage(
  title: string,
  artist: string,
  genre: string,
  requestedLang: string
): TrackLanguage {
  if (
    requestedLang === "Hindi" ||
    requestedLang === "English" ||
    requestedLang === "Punjabi" ||
    requestedLang === "Gujarati" ||
    requestedLang === "Lo-Fi"
  ) {
    return requestedLang;
  }
  const combined = `${title} ${artist} ${genre}`.toLowerCase();
  if (combined.includes("lofi") || combined.includes("lo-fi") || combined.includes("slowed")) {
    return "Lo-Fi";
  }
  if (
    combined.includes("punjabi") ||
    combined.includes("diljit") ||
    combined.includes("moose") ||
    combined.includes("dhillon") ||
    combined.includes("aujla") ||
    combined.includes("shubh") ||
    combined.includes("b praak")
  ) {
    return "Punjabi";
  }
  if (
    combined.includes("gujarati") ||
    combined.includes("garba") ||
    combined.includes("jigardan") ||
    combined.includes("khalasi") ||
    combined.includes("kirtidan")
  ) {
    return "Gujarati";
  }
  if (
    combined.includes("bollywood") ||
    combined.includes("hindi") ||
    combined.includes("indian") ||
    combined.includes("arijit") ||
    combined.includes("pritam") ||
    combined.includes("atif") ||
    combined.includes("shreya") ||
    combined.includes("kumar sanu") ||
    combined.includes("rahat")
  ) {
    return "Hindi";
  }
  return "English";
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchITunesSongs(
  term: string,
  country: string,
  limit: number
): Promise<ITunesSong[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=${limit}&country=${country}`;
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.results) ? data.results : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function mapITunesToTracks(
  items: ITunesSong[],
  mood: MoodId,
  lang: string
): Track[] {
  const seen = new Set<string>();
  const tracks: Track[] = [];

  for (const item of items) {
    if (!item.trackId || !item.trackName || !item.artistName) continue;
    const title = cleanTrackString(item.trackName) || item.trackName;
    const artist = item.artistName.trim();
    const dedupeKey = `${title.toLowerCase()}__${artist.split(",")[0].trim().toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const durSec = item.trackTimeMillis
      ? Math.max(30, Math.round(item.trackTimeMillis / 1000))
      : 210;
    const coverUrl = item.artworkUrl100
      ? item.artworkUrl100.replace(/100x100bb(\.[a-z]+)$/i, "600x600bb$1")
      : "";
    const genre = item.primaryGenreName || "Music";

    tracks.push({
      id: `itunes-${item.trackId}`,
      title,
      artist,
      album: item.collectionName
        ? cleanTrackString(item.collectionName) || item.collectionName
        : title,
      year: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
      genre,
      duration: formatSeconds(durSec),
      durationSeconds: durSec,
      coverUrl,
      mood,
      language: inferLanguage(title, artist, genre, lang),
      isLiveResult: true,
    });
  }

  return tracks;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q")?.trim() ?? "";
  const mood = (searchParams.get("mood") as MoodId) || "chill";
  const lang = searchParams.get("language") || "All";
  const limitParam = Number(searchParams.get("limit") || "25");
  const limit = Number.isFinite(limitParam)
    ? Math.max(5, Math.min(40, limitParam))
    : 25;
  const pageParam = Number(searchParams.get("page") || "1");
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  if (!rawQuery) {
    return NextResponse.json({ tracks: [], source: "none", query: "" });
  }

  // Strip noisy search hints like "lyrical", "official", "audio" so iTunes matches exact songs cleanly
  const cleanQuery = rawQuery
    .replace(/\b(lyrical|official|audio|video|track|song|songs|jukebox)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim() || rawQuery;

  // Query iTunes IN first (best coverage for Hindi, Punjabi, Gujarati + Global Pop)
  const itunesTerm = page > 1 ? `${cleanQuery} hits` : cleanQuery;
  let itunesItems = await fetchITunesSongs(itunesTerm, "IN", Math.min(50, limit + 10));

  // If IN returned few results (e.g., global/US niche track), blend US catalog
  if (itunesItems.length < 8) {
    const usItems = await fetchITunesSongs(itunesTerm, "US", Math.min(35, limit));
    itunesItems = [...itunesItems, ...usItems];
  }

  const itunesTracks = mapITunesToTracks(itunesItems, mood, lang).slice(0, limit);

  if (itunesTracks.length >= 4) {
    return NextResponse.json({
      tracks: itunesTracks,
      source: "itunes",
      query: rawQuery,
    });
  }

  // Fallback for ultra-niche Lo-Fi slowed/reverb or regional YouTube-only tracks
  try {
    const ytRes = await withTimeout(yts(rawQuery), 4000, { videos: [] });
    const ytTracks: Track[] = (ytRes.videos || [])
      .filter((v) => v.videoId && v.seconds > 30 && v.seconds < 900)
      .slice(0, limit)
      .map((v) => {
        const cleanedTitle = cleanTrackString(v.title) || v.title;
        const cleanedArtist = (v.author?.name || "Independent Artist")
          .replace(/\s*-\s*Topic$/i, "")
          .replace(/\b(T-Series|Zee Music Company|Sony Music India|Speed Records)\b/gi, "")
          .trim() || "Featured Artist";
        return {
          id: v.videoId,
          youtubeId: v.videoId,
          title: cleanedTitle,
          artist: cleanedArtist,
          album: "Single",
          genre: lang === "All" ? "Music" : lang,
          duration: v.timestamp || formatSeconds(v.seconds),
          durationSeconds: v.seconds || 210,
          coverUrl:
            v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          mood,
          language: inferLanguage(cleanedTitle, cleanedArtist, "", lang),
          isLiveResult: true,
        };
      });

    const combined = [...itunesTracks, ...ytTracks].slice(0, limit);
    return NextResponse.json({
      tracks: combined,
      source: combined.length > 0 ? "itunes+yt" : "none",
      query: rawQuery,
    });
  } catch {
    return NextResponse.json({
      tracks: itunesTracks,
      source: itunesTracks.length > 0 ? "itunes" : "none",
      query: rawQuery,
    });
  }
}
