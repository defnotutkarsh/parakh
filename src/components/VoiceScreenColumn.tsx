"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import {
  DEMO_MAX_TURNS,
  LANGUAGE_PRESETS,
  type LanguageMode,
  type LatencyBreakdown,
} from "@/lib/types";

export interface VoiceScreenColumnProps {
  language: LanguageMode;
  selectedCandidateName: string;
  selectedCandidateRole: string;
  stage2Enabled: boolean;
  latency?: LatencyBreakdown;
}

type BrowserWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

const AUDIO_SRC = "/audio/parakh-intro-smoke.wav";
const DEFAULT_DURATION_SEC = 8;
const BAR_COUNT = 36;
const IDLE_BAR_HEIGHTS = Array.from({ length: BAR_COUNT }, (_, idx) =>
  idx % 7 === 0 ? 8 : 3,
);

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceScreenColumn({
  language,
  selectedCandidateName,
  selectedCandidateRole,
  stage2Enabled,
  latency,
}: VoiceScreenColumnProps) {
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(DEFAULT_DURATION_SEC);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const fallbackModeRef = useRef(false);
  const playingRef = useRef(false);
  const playAttemptIdRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const smoothedLevelsRef = useRef<number[]>(Array(BAR_COUNT).fill(0));
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const resetBarsToIdle = useCallback(() => {
    smoothedLevelsRef.current.fill(0);
    for (let i = 0; i < BAR_COUNT; i += 1) {
      const bar = barRefs.current[i];
      if (bar) {
        bar.style.height = `${IDLE_BAR_HEIGHTS[i]}px`;
        bar.style.backgroundColor = "#D6CFC2";
      }
    }
  }, []);

  const stopMeterLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    playAttemptIdRef.current += 1;
    playingRef.current = false;
    stopMeterLoop();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingDemo(false);
    setCurrentTimeSec(0);
    resetBarsToIdle();
  }, [resetBarsToIdle, stopMeterLoop]);

  const startMeterLoop = useCallback(() => {
    stopMeterLoop();

    const drawFrame = () => {
      if (!playingRef.current) {
        rafRef.current = null;
        return;
      }

      const audio = audioRef.current;
      const analyser = analyserRef.current;
      const freqData = freqDataRef.current;
      const smoothed = smoothedLevelsRef.current;

      if (!fallbackModeRef.current && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        const startBin = 1;
        const usableBins = Math.min(44, Math.max(BAR_COUNT, freqData.length - startBin));

        for (let i = 0; i < BAR_COUNT; i += 1) {
          const binStart = startBin + Math.floor((i * usableBins) / BAR_COUNT);
          const binEnd = Math.max(
            binStart + 1,
            startBin + Math.floor(((i + 1) * usableBins) / BAR_COUNT),
          );
          let peak = 0;
          for (let b = binStart; b < binEnd && b < freqData.length; b += 1) {
            if (freqData[b] > peak) peak = freqData[b];
          }
          const rawLevel = Math.min(1, (peak / 255) * 1.15);
          const level = Math.max(rawLevel, smoothed[i] * 0.78);
          smoothed[i] = level;

          const bar = barRefs.current[i];
          if (bar) {
            const heightPx = Math.round(3 + level * 41);
            bar.style.height = `${heightPx}px`;
            bar.style.backgroundColor =
              level > 0.58 ? "#E85D04" : level > 0.08 ? "#141413" : "#D6CFC2";
          }
        }
      } else {
        const t = audio?.currentTime ?? 0;
        const center = (BAR_COUNT - 1) / 2;

        for (let i = 0; i < BAR_COUNT; i += 1) {
          const dist = Math.abs(i - center) / center;
          const shape = 1 - dist * 0.55;
          const wave =
            0.5 +
            0.3 * Math.sin(t * 7.5 + i * 0.42) +
            0.2 * Math.cos(t * 4.1 - i * 0.29);
          const rawLevel = Math.max(0.06, Math.min(0.95, wave * shape));
          const level = Math.max(rawLevel, smoothed[i] * 0.78);
          smoothed[i] = level;

          const bar = barRefs.current[i];
          if (bar) {
            const heightPx = Math.round(3 + level * 41);
            bar.style.height = `${heightPx}px`;
            bar.style.backgroundColor =
              level > 0.58 ? "#E85D04" : level > 0.08 ? "#141413" : "#D6CFC2";
          }
        }
      }

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    rafRef.current = requestAnimationFrame(drawFrame);
  }, [stopMeterLoop]);

  useEffect(() => {
    return () => {
      playAttemptIdRef.current += 1;
      playingRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onloadedmetadata = null;
        audioRef.current.ontimeupdate = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current = null;
      }
      sourceNodeRef.current = null;
      analyserRef.current = null;
      freqDataRef.current = null;
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const toggleIntroAudio = async () => {
    if (playingRef.current) {
      stopPlayback();
      return;
    }

    const attemptId = ++playAttemptIdRef.current;

    if (!audioRef.current) {
      const audio = new Audio(AUDIO_SRC);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDurationSec(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        const nextSec = Math.floor(audio.currentTime);
        setCurrentTimeSec((prev) => (prev === nextSec ? prev : nextSec));
      };
      audio.onended = () => {
        playingRef.current = false;
        stopMeterLoop();
        audio.currentTime = 0;
        setIsPlayingDemo(false);
        setCurrentTimeSec(0);
        resetBarsToIdle();
      };
      audio.onerror = () => {
        playingRef.current = false;
        stopMeterLoop();
        setIsPlayingDemo(false);
        setCurrentTimeSec(0);
        resetBarsToIdle();
      };
      audioRef.current = audio;
    }

    const audio = audioRef.current;
    audio.currentTime = 0;
    setCurrentTimeSec(0);

    if (!fallbackModeRef.current && !audioCtxRef.current) {
      try {
        const AudioCtx =
          window.AudioContext ?? (window as BrowserWindow).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.72;
          const source = ctx.createMediaElementSource(audio);
          source.connect(analyser);
          analyser.connect(ctx.destination);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          sourceNodeRef.current = source;
          freqDataRef.current = new Uint8Array(
            new ArrayBuffer(analyser.frequencyBinCount),
          );
        } else {
          fallbackModeRef.current = true;
        }
      } catch {
        fallbackModeRef.current = true;
      }
    }

    if (!fallbackModeRef.current && audioCtxRef.current?.state === "suspended") {
      try {
        await audioCtxRef.current.resume();
      } catch {
        fallbackModeRef.current = true;
      }
    }

    try {
      await audio.play();
      if (playAttemptIdRef.current !== attemptId) {
        audio.pause();
        audio.currentTime = 0;
        return;
      }
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSec(audio.duration);
      }
      playingRef.current = true;
      setIsPlayingDemo(true);
      startMeterLoop();
    } catch {
      if (playAttemptIdRef.current === attemptId) {
        playingRef.current = false;
        setIsPlayingDemo(false);
        resetBarsToIdle();
      }
    }
  };

  const prismLabel = latency?.prismMs ? `${latency.prismMs}ms` : "~150ms";
  const hasLiveLatency = Boolean(
    latency?.docAiMs ||
      latency?.saarasMs ||
      latency?.prismMs ||
      latency?.llmMs ||
      latency?.bulbulMs,
  );

  const candidateFirstName =
    selectedCandidateName.trim().split(/\s+/)[0] || "Aarav";

  const telemetryMetrics = [
    { label: "DOC", ms: latency?.docAiMs ? `${latency.docAiMs}ms` : "1410ms" },
    { label: "STT", ms: latency?.saarasMs ? `${latency.saarasMs}ms` : "395ms" },
    { label: "PRISM", ms: latency?.prismMs ? `${latency.prismMs}ms` : "150ms" },
    { label: "105B", ms: latency?.llmMs ? `${latency.llmMs}ms` : "347ms" },
    { label: "TTS", ms: latency?.bulbulMs ? `${latency.bulbulMs}ms` : "1158ms" },
  ];

  return (
    <section className="lg:col-span-5 flex flex-col justify-between bg-[#FFFFFF] min-h-[540px]">
      {/* Top Editorial Masthead */}
      <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-[#E6E1D8]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            02 / LIVE VOICE SCREEN
          </span>
          <span className="font-mono text-[10px] tracking-[0.06em] text-[#5C5954] tabular-nums shrink-0">
            {LANGUAGE_PRESETS[language].label} · {DEMO_MAX_TURNS} turns
          </span>
        </div>

        <div className="mt-3 min-w-0">
          <h2 className="font-serif text-[26px] sm:text-[28px] leading-tight tracking-tight font-normal text-[#141413] truncate">
            {selectedCandidateName}
          </h2>
          <p className="text-xs text-[#5C5954] mt-0.5 truncate">
            {selectedCandidateRole}
          </p>
        </div>

        {/* Minimal Stage Rail */}
        <div className="mt-4 pt-3.5 border-t border-[#EFEAE2] flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] font-medium text-[#141413] whitespace-nowrap shrink-0">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
              aria-hidden="true"
            />
            01 Resume Probe
          </span>

          <div className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2">
            <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
            <span className="font-mono text-[10px] text-[#B84700] tabular-nums whitespace-nowrap shrink-0">
              {prismLabel} Prism
            </span>
            <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
          </div>

          <span
            className={`font-mono text-[10px] sm:text-[11px] whitespace-nowrap shrink-0 ${
              stage2Enabled
                ? "text-[#5C5954]"
                : "text-[#5C5954]/60 line-through"
            }`}
          >
            02 Applied Round
          </span>
        </div>
      </div>

      {/* Center Hardware-Inspired Acoustic Instrument Deck */}
      <div className="px-5 sm:px-7 py-6 border-b border-[#E6E1D8] bg-[#FAF8F5]/55">
        <div
          className="relative h-12 w-full flex items-center justify-between"
          role="img"
          aria-label={
            isPlayingDemo
              ? "Live acoustic level meter active during voice preview"
              : "Acoustic level meter idle"
          }
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[#E6E1D8]"
            aria-hidden="true"
          />
          {IDLE_BAR_HEIGHTS.map((idleHeight, idx) => (
            <span
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              className="relative z-10 w-[2px] shrink-0"
              style={{
                height: `${idleHeight}px`,
                backgroundColor: "#D6CFC2",
              }}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              void toggleIntroAudio();
            }}
            aria-pressed={isPlayingDemo}
            aria-label={
              isPlayingDemo ? "Stop voice preview" : "Play voice preview"
            }
            className="bg-[#141413] text-[#FAF8F5] hover:bg-[#262624] rounded-[5px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            {isPlayingDemo ? (
              <>
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                  aria-hidden="true"
                />
                <Square
                  className="w-3 h-3 fill-current shrink-0"
                  aria-hidden="true"
                />
                <span>Stop Preview</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Play Voice Preview</span>
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-2.5 font-mono tabular-nums">
            <span className="text-xs text-[#141413]">
              {formatClock(currentTimeSec)} / {formatClock(durationSec)}
            </span>
            <span className="h-3 w-px bg-[#E6E1D8]" aria-hidden="true" />
            <span className="text-[10px] uppercase tracking-[0.1em] text-[#5C5954]">
              Bulbul v4
            </span>
          </div>
        </div>
      </div>

      {/* Editorial Live Transcript Preview */}
      <div className="px-5 sm:px-7 py-5 flex-1 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            TRANSCRIPT
          </span>
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            SAMPLE EXCERPT
          </span>
        </div>

        <div className="divide-y divide-[#EFEAE2]">
          <div className="pb-3.5">
            <div className="font-mono text-[10px] tracking-[0.06em] text-[#5C5954] tabular-nums mb-1">
              PARAKH · 00:01
            </div>
            <p className="text-[13px] leading-relaxed text-[#141413]">
              Namaste {candidateFirstName} — aapke resume mein outbound calling
              mentioned hai, daily kitne calls handle karte the?
            </p>
          </div>

          <div className="pt-3.5">
            <div className="font-mono text-[10px] tracking-[0.06em] text-[#B84700] tabular-nums mb-1 truncate">
              {selectedCandidateName.toUpperCase()} · 00:05
            </div>
            <p className="text-[13px] leading-relaxed text-[#141413]">
              Haan, roz 40+ outbound calls aur escalations handle karta hoon.
            </p>
          </div>
        </div>
      </div>

      {/* Whisper-Quiet Bottom Telemetry Strip */}
      <div className="px-5 sm:px-7 py-3 border-t border-[#E6E1D8] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <span
          className={`inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] uppercase shrink-0 ${
            hasLiveLatency ? "text-[#B84700] font-medium" : "text-[#5C5954]"
          }`}
        >
          {hasLiveLatency && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#E85D04]"
              aria-hidden="true"
            />
          )}
          {hasLiveLatency ? "LIVE" : "PIPELINE"}
        </span>

        <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
          {telemetryMetrics.map((m) => (
            <div
              key={m.label}
              className="inline-flex items-baseline gap-1 whitespace-nowrap"
            >
              <dt className="text-[10px] text-[#5C5954]">{m.label}</dt>
              <dd className="text-[10px] font-medium text-[#141413]">{m.ms}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
