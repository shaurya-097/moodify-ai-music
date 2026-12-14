"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { LANGUAGE_FILTERS, MOOD_LIST, MOOD_THEMES } from "@/data/moods";
import { CURATED_TRACKS } from "@/data/library";
import { useMusic } from "@/context/MusicContext";
import { LanguageFilter, MoodId } from "@/types/music";

declare global {
  interface Window {
    faceapi?: {
      nets: {
        tinyFaceDetector: { loadFromUri: (uri: string) => Promise<void>; isLoaded: boolean };
        faceExpressionNet: { loadFromUri: (uri: string) => Promise<void>; isLoaded: boolean };
      };
      TinyFaceDetectorOptions: new (opts?: {
        inputSize?: number;
        scoreThreshold?: number;
      }) => unknown;
      detectSingleFace: (
        input: HTMLVideoElement,
        options: unknown
      ) => {
        withFaceExpressions: () => Promise<
          | {
              expressions: Record<string, number>;
            }
          | undefined
        >;
      };
    };
  }
}

const FACE_API_CDN =
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js";
const FACE_MODELS_CDN =
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";

function mapExpressionsToMood(expressions: Record<string, number>): {
  mood: MoodId;
  confidence: number;
  label: string;
} {
  const happy = expressions.happy ?? 0;
  const sad = expressions.sad ?? 0;
  const angry = expressions.angry ?? 0;
  const surprised = expressions.surprised ?? 0;
  const fearful = expressions.fearful ?? 0;
  const disgusted = expressions.disgusted ?? 0;
  const neutral = expressions.neutral ?? 0;

  // Map 7 facial expressions into our 7 Moodify vibes
  const scores: Record<MoodId, number> = {
    happy: happy * 1.1,
    sad: sad * 1.15,
    angry: Math.max(angry, disgusted * 0.95) * 1.15,
    energetic: surprised * 1.15 + (happy > 0.3 && surprised > 0.15 ? 0.25 : 0),
    lonely: fearful * 1.1 + (sad > 0.2 && neutral > 0.35 ? 0.35 : 0),
    chill: neutral * 0.85,
    romantic:
      happy >= 0.15 && happy <= 0.55 && neutral >= 0.25
        ? happy + neutral * 0.45
        : happy * 0.4,
  };

  let bestMood: MoodId = "chill";
  let bestScore = -1;
  (Object.keys(scores) as MoodId[]).forEach((m) => {
    if (scores[m] > bestScore) {
      bestScore = scores[m];
      bestMood = m;
    }
  });

  return {
    mood: bestMood,
    confidence: Math.min(99, Math.max(42, Math.round(bestScore * 100))),
    label: MOOD_THEMES[bestMood].label,
  };
}

export function MoodScanModal() {
  const {
    isScanModalOpen,
    setIsScanModalOpen,
    activeMood,
    setActiveMood,
    activeLanguage,
    setActiveLanguage,
    playTrack,
    showToast,
  } = useMusic();

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<
    "idle" | "loading_models" | "scanning" | "detected" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [detectedMood, setDetectedMood] = useState<MoodId>(activeMood);
  const [confidence, setConfidence] = useState<number>(0);
  const [rawExpressions, setRawExpressions] = useState<Record<string, number> | null>(
    null
  );

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const loadFaceApiAndModels = useCallback(async () => {
    if (!window.faceapi) {
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector(
          `script[src="${FACE_API_CDN}"]`
        );
        if (existing) {
          existing.addEventListener("load", () => resolve());
          existing.addEventListener("error", () =>
            reject(new Error("Failed to load Face AI script"))
          );
          return;
        }
        const script = document.createElement("script");
        script.src = FACE_API_CDN;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () =>
          reject(new Error("Failed to load Face AI script from CDN"));
        document.head.appendChild(script);
      });
    }

    const faceapi = window.faceapi;
    if (!faceapi) throw new Error("Face AI failed to initialize");

    if (!faceapi.nets.tinyFaceDetector.isLoaded) {
      await faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODELS_CDN);
    }
    if (!faceapi.nets.faceExpressionNet.isLoaded) {
      await faceapi.nets.faceExpressionNet.loadFromUri(FACE_MODELS_CDN);
    }
  }, []);

  const startScan = useCallback(async () => {
    stopCamera();
    setErrorMsg("");
    setStatus("loading_models");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Camera API is unavailable in this browser context. Choose a mood manually below."
        );
      }

      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
        loadFaceApiAndModels(),
      ]);

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setStatus("scanning");

      const faceapi = window.faceapi!;
      const options = new faceapi.TinyFaceDetectorOptions({
        inputSize: 224,
        scoreThreshold: 0.4,
      });

      scanTimerRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const detection = await faceapi
            .detectSingleFace(videoRef.current, options)
            .withFaceExpressions();

          if (detection?.expressions) {
            const exp = detection.expressions;
            setRawExpressions(exp);
            const mapped = mapExpressionsToMood(exp);
            setDetectedMood(mapped.mood);
            setConfidence(mapped.confidence);
            setStatus("detected");
          }
        } catch {
          // Skip transient frame errors
        }
      }, 450);
    } catch (err) {
      stopCamera();
      setStatus("error");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not access webcam. You can still pick your mood manually below!"
      );
    }
  }, [loadFaceApiAndModels, stopCamera]);

  useEffect(() => {
    if (isScanModalOpen) {
      setDetectedMood(activeMood);
      startScan();
    } else {
      stopCamera();
      setStatus("idle");
    }
    return () => {
      stopCamera();
    };
  }, [isScanModalOpen, startScan, stopCamera]);

  if (!isScanModalOpen) return null;

  const previewTheme = MOOD_THEMES[detectedMood];

  const applyMoodAndPlay = (moodToApply: MoodId, langToApply: LanguageFilter = activeLanguage) => {
    setActiveMood(moodToApply, true);
    setActiveLanguage(langToApply);

    const matchingTracks = CURATED_TRACKS.filter(
      (t) =>
        t.mood === moodToApply &&
        (langToApply === "All" || t.language === langToApply)
    );
    const playlist =
      matchingTracks.length > 0
        ? matchingTracks
        : CURATED_TRACKS.filter((t) => t.mood === moodToApply);

    if (playlist.length > 0) {
      playTrack(playlist[0], playlist);
    }
    showToast(
      `Vibe set to ${MOOD_THEMES[moodToApply].emoji} ${MOOD_THEMES[moodToApply].label}`
    );
    stopCamera();
    setIsScanModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#181818] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full text-black"
              style={{ backgroundColor: previewTheme.accent }}
            >
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                AI Face Mood Scanner
              </h2>
              <p className="text-xs text-[#A7A7A7]">
                Detects your expression on-device &amp; queues matching music instantly
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              setIsScanModalOpen(false);
            }}
            className="rounded-full p-2 text-[#A7A7A7] transition hover:bg-[#282828] hover:text-white"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid gap-5 overflow-y-auto p-5 md:grid-cols-[1.15fr_1fr]">
          {/* Left: Webcam Live Feed */}
          <div className="flex flex-col gap-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0D0D0D]">
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-full w-full -scale-x-100 object-cover"
              />

              {/* Scanning Frame Overlay */}
              {(status === "scanning" || status === "detected") && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div
                    className="h-44 w-36 rounded-3xl border-2 border-dashed transition-colors duration-300"
                    style={{ borderColor: `${previewTheme.accent}AA` }}
                  />
                </div>
              )}

              {/* Loading State */}
              {status === "loading_models" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-center p-4">
                  <Loader2
                    className="h-8 w-8 animate-spin"
                    style={{ color: previewTheme.accent }}
                  />
                  <p className="text-sm font-semibold text-white">
                    Loading AI Face Expression Engine...
                  </p>
                  <p className="text-xs text-[#A7A7A7]">
                    Runs 100% locally in your browser — no video is uploaded.
                  </p>
                </div>
              )}

              {/* Error State */}
              {status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#121212] p-5 text-center">
                  <AlertCircle className="h-9 w-9 text-amber-400" />
                  <p className="text-sm font-semibold text-white">
                    Camera Unavailable
                  </p>
                  <p className="text-xs text-[#A7A7A7]">{errorMsg}</p>
                  <button
                    onClick={startScan}
                    className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Camera
                  </button>
                </div>
              )}

              {/* Live Detected Pill */}
              {status === "detected" && (
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-xl bg-black/80 px-3.5 py-2.5 backdrop-blur-md border border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{previewTheme.emoji}</span>
                    <div>
                      <p className="text-xs font-bold text-white">
                        Detected:{" "}
                        <span style={{ color: previewTheme.accent }}>
                          {previewTheme.label}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#A7A7A7]">
                        {confidence}% expression match
                      </p>
                    </div>
                  </div>
                  <CheckCircle2
                    className="h-5 w-5"
                    style={{ color: previewTheme.accent }}
                  />
                </div>
              )}
            </div>

            {/* Live Expression Bars */}
            {rawExpressions && (
              <div className="rounded-xl bg-[#121212] p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#A7A7A7]">
                  Live Facial Signals
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {["happy", "sad", "angry", "surprised", "neutral", "fearful"].map(
                    (key) => {
                      const pct = Math.round((rawExpressions[key] ?? 0) * 100);
                      return (
                        <div key={key} className="space-y-0.5">
                          <div className="flex justify-between text-[11px]">
                            <span className="capitalize text-[#E5E5E5]">
                              {key}
                            </span>
                            <span className="tabular-nums text-[#A7A7A7]">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#282828]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: previewTheme.accent,
                              }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Manual Mood Override + Language Filter + Apply */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#A7A7A7]">
                  Select or Override Mood
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {MOOD_LIST.map((mood) => {
                    const selected = detectedMood === mood.id;
                    return (
                      <button
                        key={mood.id}
                        type="button"
                        onClick={() => setDetectedMood(mood.id)}
                        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                          selected
                            ? "text-white ring-2"
                            : "bg-[#242424] text-[#E5E5E5] hover:bg-[#2E2E2E]"
                        }`}
                        style={
                          selected
                            ? {
                                backgroundColor: mood.badgeBg,
                                boxShadow: `0 0 0 1.5px ${mood.accent}`,
                              }
                            : undefined
                        }
                      >
                        <span className="text-base">{mood.emoji}</span>
                        <span className="truncate">{mood.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#A7A7A7]">
                  Preferred Language
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_FILTERS.map((lang) => {
                    const selected = activeLanguage === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setActiveLanguage(lang)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? "bg-white text-black"
                            : "bg-[#242424] text-[#E5E5E5] hover:bg-[#303030]"
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => applyMoodAndPlay(detectedMood, activeLanguage)}
                className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold text-black shadow-lg transition hover:scale-[1.02] active:scale-[0.98]"
                style={{ backgroundColor: previewTheme.accent }}
              >
                <Play className="h-4 w-4 fill-black" />
                <span>
                  Play {previewTheme.shortLabel} Mix
                  {activeLanguage !== "All" ? ` (${activeLanguage})` : ""}
                </span>
              </button>
              <p className="flex items-center justify-center gap-1 text-[11px] text-[#A7A7A7]">
                <Sparkles className="h-3 w-3" />
                Instant switch — overrides camera anytime
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
