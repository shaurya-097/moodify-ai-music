import { NextRequest, NextResponse } from "next/server";
import yts from "yt-search";
import { MoodId, Track, TrackLanguage } from "@/types/music";

export const dynamic = "force-dynamic";

function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "3:30";
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function inferLanguage(title: string, requestedLang: string): TrackLanguage {
  if (
    requestedLang === "Hindi" ||
    requestedLang === "English" ||
    requestedLang === "Punjabi" ||
    requestedLang === "Gujarati" ||
    requestedLang === "Lo-Fi"
  ) {
    return requestedLang;
  }
  const lower = title.toLowerCase();
  if (lower.includes("lofi") || lower.includes("lo-fi") || lower.includes("slowed")) {
    return "Lo-Fi";
  }
  if (
    lower.includes("punjabi") ||
    lower.includes("diljit") ||
    lower.includes("moose") ||
    lower.includes("ap dhillon") ||
    lower.includes("aujla") ||
    lower.includes("shubh")
  ) {
    return "Punjabi";
  }
  if (
    lower.includes("gujarati") ||
    lower.includes("garba") ||
    lower.includes("jigardan") ||
    lower.includes("khalasi") ||
    lower.includes("kirtidan")
  ) {
    return "Gujarati";
  }
  if (
    lower.includes("hindi") ||
    lower.includes("arijit") ||
    lower.includes("bollywood") ||
    lower.includes("atif") ||
    lower.includes("shreya") ||
    lower.includes("sufi") ||
    lower.includes("ghazal") ||
    lower.includes("tum") ||
    lower.includes("dil") ||
    lower.includes("ishq") ||
    lower.includes("pyar")
  ) {
    return "Hindi";
  }
  return "English";
}

const PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.tokhmi.xyz",
  "https://api.piped.projectsegfau.lt",
];

async function searchWithPiped(
  query: string,
  mood: MoodId,
  lang: string,
  limit: number
): Promise<Track[]> {
  for (const base of PIPED_INSTANCES) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(
        `${base}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
        { signal: controller.signal, cache: "no-store" }
      );
      clearTimeout(timeout);
      if (!res.ok) continue;
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      const tracks: Track[] = items
        .filter(
          (item: { url?: string; duration?: number }) =>
            item.url && (item.duration ?? 0) > 25 && (item.duration ?? 0) < 1800
        )
        .slice(0, limit)
        .map(
          (item: {
            url: string;
            title?: string;
            uploaderName?: string;
            duration?: number;
            thumbnail?: string;
          }) => {
            const idMatch = item.url.match(/v=([a-zA-Z0-9_-]{11})/);
            const id = idMatch ? idMatch[1] : item.url.replace("/watch?v=", "");
            const durationSec = item.duration ?? 210;
            const title = item.title ?? "Unknown Track";
            const cover =
              item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
            return {
              id,
              youtubeId: id,
              title,
              artist: item.uploaderName ?? "YouTube Music",
              album: "Single",
              duration: formatSeconds(durationSec),
              durationSeconds: durationSec,
              coverUrl: cover,
              thumbnail: cover,
              mood,
              language: inferLanguage(title, lang),
              isLiveResult: true,
            };
          }
        )
        .filter((t: Track) => /^[a-zA-Z0-9_-]{11}$/.test(t.id));

      if (tracks.length > 0) return tracks;
    } catch {
      // Try next Piped instance
    }
  }
  return [];
}

function dedupeTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of tracks) {
    if (!seen.has(t.id)) {
      seen.add(t.id);
      out.push(t);
    }
  }
  return out;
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

async function runYtsQuery(
  query: string,
  mood: MoodId,
  lang: string
): Promise<Track[]> {
  const result = await withTimeout(yts(query), 4000, { videos: [] });
  const videos = (result.videos || []).filter(
    (v) => v.videoId && v.seconds > 30 && v.seconds < 900
  );

  return videos.map((v) => {
    const cover =
      v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
    return {
      id: v.videoId,
      youtubeId: v.videoId,
      title: v.title,
      artist: v.author?.name || "YouTube Music",
      album: "Single",
      duration: v.timestamp || formatSeconds(v.seconds),
      durationSeconds: v.seconds || 210,
      coverUrl: cover,
      thumbnail: cover,
      mood,
      language: inferLanguage(v.title, lang),
      isLiveResult: true,
    };
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q")?.trim() ?? "";
  const mood = (searchParams.get("mood") as MoodId) || "chill";
  const lang = searchParams.get("language") || "All";
  const limitParam = Number(searchParams.get("limit") || "28");
  const limit = Number.isFinite(limitParam)
    ? Math.max(1, Math.min(40, limitParam))
    : 28;
  const pageParam = Number(searchParams.get("page") || "1");
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  if (!rawQuery) {
    return NextResponse.json({ tracks: [], query: "" });
  }

  const lowerQ = rawQuery.toLowerCase();
  const hasMusicHint =
    lowerQ.includes("song") ||
    lowerQ.includes("audio") ||
    lowerQ.includes("lofi") ||
    lowerQ.includes("music") ||
    lowerQ.includes("jukebox") ||
    lowerQ.includes("hits") ||
    lowerQ.includes("ghazal") ||
    lowerQ.includes("qawwali");

  const primaryQuery = hasMusicHint ? rawQuery : `${rawQuery} song`;

  try {
    const firstQuery =
      page > 1 ? `${rawQuery} lyrical audio` : primaryQuery;
    let tracks = dedupeTracks(await runYtsQuery(firstQuery, mood, lang));

    if (tracks.length < limit) {
      const extraQueries =
        page > 1
          ? [`${rawQuery} official song`, `${rawQuery} hit track`]
          : [`${rawQuery} official audio`, `${rawQuery} lyrical`];
      const settled = await Promise.allSettled(
        extraQueries.map((eq) => runYtsQuery(eq, mood, lang))
      );
      for (const s of settled) {
        if (s.status === "fulfilled") {
          tracks = dedupeTracks([...tracks, ...s.value]);
        }
      }
    }

    const sliced = tracks.slice(0, limit);
    if (sliced.length > 0) {
      return NextResponse.json({
        tracks: sliced,
        source: "yt-search",
        query: rawQuery,
      });
    }
  } catch (err) {
    console.warn("yt-search failed, falling back to Piped:", err);
  }

  const pipedTracks = await searchWithPiped(primaryQuery, mood, lang, limit);
  return NextResponse.json({
    tracks: pipedTracks,
    source: pipedTracks.length > 0 ? "piped" : "none",
    query: rawQuery,
  });
}
