"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Loader2,
  Mic,
  PhoneOff,
  Play,
  Send,
  Square,
  VolumeX,
} from "lucide-react";
import type {
  DeckVoiceState,
  UseVoiceSessionReturn,
} from "@/hooks/useVoiceSession";
import {
  LANGUAGE_PRESETS,
  type CandidateRecord,
  type CompiledJD,
  type LanguageMode,
  type LatencyBreakdown,
} from "@/lib/types";

export type { DeckVoiceState };

export interface VoiceScreenColumnProps {
  language: LanguageMode;
  candidate: CandidateRecord | null;
  compiledJd: CompiledJD | null;
  session: UseVoiceSessionReturn;
  latency?: LatencyBreakdown;
  byokActive?: boolean;
  candidateView?: boolean;
  hiddenOnMobile?: boolean;
  hasNextCandidate?: boolean;
  onNextCandidate?: () => void;
  onOpenByok?: () => void;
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

const STAGE1_QUICK_REPLIES = [
  "Yes, Bengaluru & Mon-Sat works",
  "Handled 45 calls/day in Zoho CRM",
  "Test off-topic: what's the weather?",
];

const STAGE2_QUICK_REPLIES = [
  "Sir, Rs 999/mo saves 2 hrs daily billing",
  "We can start a 7-day free trial for your café",
  "It tracks GST bills & daily profit on phone",
];

// 0-dep 5x5 hardware dot-matrix patterns (inspired by tactile audio studio LEDs)
const MATRIX_PATTERNS: Record<DeckVoiceState, number[]> = {
  IDLE: [
    0, 0, 0, 0, 0,
    0, 0, 1, 0, 0,
    0, 1, 2, 1, 0,
    0, 0, 1, 0, 0,
    0, 0, 0, 0, 0,
  ],
  MIC: [
    0, 0, 2, 0, 0,
    0, 2, 2, 2, 0,
    0, 2, 2, 2, 0,
    0, 0, 1, 0, 0,
    0, 1, 1, 1, 0,
  ],
  PRISM: [
    0, 0, 2, 0, 0,
    0, 2, 1, 2, 0,
    2, 1, 2, 1, 2,
    0, 2, 1, 2, 0,
    0, 0, 2, 0, 0,
  ],
  SPEAK: [
    0, 1, 0, 1, 0,
    1, 2, 1, 2, 1,
    1, 2, 2, 2, 1,
    1, 2, 1, 2, 1,
    0, 1, 0, 1, 0,
  ],
  BARGE: [
    2, 0, 0, 0, 2,
    0, 2, 0, 2, 0,
    0, 0, 2, 0, 0,
    0, 2, 0, 2, 0,
    2, 0, 0, 0, 2,
  ],
};

function DotMatrixGlyph({ state }: { state: DeckVoiceState }) {
  const cells = MATRIX_PATTERNS[state];
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 22 22"
      role="img"
      aria-label={`Voice deck state: ${state}`}
      className="shrink-0"
    >
      {cells.map((v, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const fill = v === 2 ? "#E85D04" : v === 1 ? "#141413" : "#E6E1D8";
        return (
          <rect
            key={i}
            x={col * 4.5 + 0.5}
            y={row * 4.5 + 0.5}
            width="3"
            height="3"
            rx="0.6"
            fill={fill}
          />
        );
      })}
    </svg>
  );
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function positiveMs(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : undefined;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function VoiceScreenColumn({
  language,
  candidate,
  compiledJd,
  session,
  latency,
  byokActive = false,
  candidateView = false,
  hiddenOnMobile = false,
  hasNextCandidate = false,
  onNextCandidate,
  onOpenByok,
}: VoiceScreenColumnProps) {
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [demoTimeSec, setDemoTimeSec] = useState(0);
  const [demoDurationSec, setDemoDurationSec] = useState(DEFAULT_DURATION_SEC);
  const [textDraft, setTextDraft] = useState("");
  const [showTextFallback, setShowTextFallback] = useState(false);

  // Demo sample audio refs (0-credit idle preview)
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);
  const demoCtxRef = useRef<AudioContext | null>(null);
  const demoAnalyserRef = useRef<AnalyserNode | null>(null);
  const demoSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const demoFallbackRef = useRef(false);
  const demoPlayingRef = useRef(false);
  const demoAttemptIdRef = useRef(0);

  // Shared 36-bar RAF meter refs (drives both live call mic/speak & idle demo)
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const smoothedLevelsRef = useRef<number[]>(Array(BAR_COUNT).fill(0));
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const spaceHeldRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const isCallIdle = session.callStatus === "idle";
  const isCallComplete = session.callStatus === "complete";
  const isCallActive = !isCallIdle && !isCallComplete;
  const isCallBusy =
    session.callStatus === "starting" ||
    session.callStatus === "processing" ||
    session.callStatus === "scoring";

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

  const stopDemoPlayback = useCallback(() => {
    demoAttemptIdRef.current += 1;
    demoPlayingRef.current = false;
    if (demoAudioRef.current) {
      demoAudioRef.current.pause();
      demoAudioRef.current.currentTime = 0;
    }
    setIsPlayingDemo(false);
    setDemoTimeSec(0);
  }, []);

  // Unified dual-color 36-bar RAF spectrum meter (live mic saffron / live speak obsidian+saffron / idle demo)
  useEffect(() => {
    const activeKind: "idle" | "mic" | "speak" | "demo" = isCallActive
      ? session.meterSourceKind
      : isPlayingDemo
        ? "demo"
        : "idle";

    if (activeKind === "idle") {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      resetBarsToIdle();
      return;
    }

    let cancelled = false;

    const drawFrame = () => {
      if (cancelled) return;

      const smoothed = smoothedLevelsRef.current;
      const analyser =
        activeKind === "demo"
          ? demoFallbackRef.current
            ? null
            : demoAnalyserRef.current
          : session.meterAnalyserRef.current;

      if (analyser) {
        const binCount = analyser.frequencyBinCount;
        if (!freqDataRef.current || freqDataRef.current.length !== binCount) {
          freqDataRef.current = new Uint8Array(new ArrayBuffer(binCount));
        }
        const freqData = freqDataRef.current;
        analyser.getByteFrequencyData(freqData);
        const startBin = 1;
        const usableBins = Math.min(
          44,
          Math.max(BAR_COUNT, freqData.length - startBin),
        );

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
          const gain = activeKind === "mic" ? 1.35 : 1.15;
          const rawLevel = Math.min(1, (peak / 255) * gain);
          const level = Math.max(rawLevel, smoothed[i] * 0.78);
          smoothed[i] = level;

          const bar = barRefs.current[i];
          if (bar) {
            const heightPx = Math.round(3 + level * 41);
            bar.style.height = `${heightPx}px`;
            if (activeKind === "mic") {
              bar.style.backgroundColor = level > 0.06 ? "#E85D04" : "#D6CFC2";
            } else {
              bar.style.backgroundColor =
                level > 0.58 ? "#E85D04" : level > 0.08 ? "#141413" : "#D6CFC2";
            }
          }
        }
      } else {
        const t =
          activeKind === "demo"
            ? (demoAudioRef.current?.currentTime ?? performance.now() / 1000)
            : performance.now() / 1000;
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
            if (activeKind === "mic") {
              bar.style.backgroundColor = level > 0.06 ? "#E85D04" : "#D6CFC2";
            } else {
              bar.style.backgroundColor =
                level > 0.58 ? "#E85D04" : level > 0.08 ? "#141413" : "#D6CFC2";
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    rafRef.current = requestAnimationFrame(drawFrame);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    isCallActive,
    isPlayingDemo,
    resetBarsToIdle,
    session.meterAnalyserRef,
    session.meterSourceKind,
  ]);

  const {
    callStatus: sessionCallStatus,
    recordingMode: sessionRecordingMode,
    isRecording: sessionIsRecording,
    startRecording: sessionStartRecording,
    stopRecording: sessionStopRecording,
    bargeInStop: sessionBargeInStop,
  } = session;

  // Spacebar behavior during active calls (ignores inputs/textareas/selects):
  // - PTT mode: hold-to-talk (start on keydown, stop on keyup/blur)
  // - Auto-VAD mode: never race with hands-free capture; Spacebar acts only as manual interrupt while Asha speaks
  useEffect(() => {
    if (!isCallActive) {
      spaceHeldRef.current = false;
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (isEditableElement(e.target)) return;

      if (sessionRecordingMode === "vad") {
        if (sessionCallStatus === "speaking") {
          e.preventDefault();
          sessionBargeInStop();
        }
        return;
      }

      if (
        sessionCallStatus !== "listening" &&
        sessionCallStatus !== "speaking"
      ) {
        return;
      }
      e.preventDefault();
      if (!spaceHeldRef.current && !sessionIsRecording) {
        spaceHeldRef.current = true;
        void sessionStartRecording();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !spaceHeldRef.current) return;
      e.preventDefault();
      spaceHeldRef.current = false;
      if (sessionRecordingMode === "ptt" && sessionIsRecording) {
        sessionStopRecording();
      }
    };

    const onBlur = () => {
      if (spaceHeldRef.current) {
        spaceHeldRef.current = false;
        if (sessionRecordingMode === "ptt" && sessionIsRecording) {
          sessionStopRecording();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    isCallActive,
    sessionCallStatus,
    sessionRecordingMode,
    sessionIsRecording,
    sessionStartRecording,
    sessionStopRecording,
    sessionBargeInStop,
  ]);

  // Smooth auto-scroll live transcript to latest turn
  useEffect(() => {
    if (session.transcript.length > 0) {
      transcriptEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  }, [session.transcript.length, session.stage]);

  // Clean up demo audio & AudioContext on unmount
  useEffect(() => {
    return () => {
      demoAttemptIdRef.current += 1;
      demoPlayingRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (demoAudioRef.current) {
        demoAudioRef.current.pause();
        demoAudioRef.current.onloadedmetadata = null;
        demoAudioRef.current.ontimeupdate = null;
        demoAudioRef.current.onended = null;
        demoAudioRef.current.onerror = null;
        demoAudioRef.current = null;
      }
      demoSourceRef.current = null;
      demoAnalyserRef.current = null;
      freqDataRef.current = null;
      if (demoCtxRef.current) {
        void demoCtxRef.current.close().catch(() => {});
        demoCtxRef.current = null;
      }
    };
  }, []);

  const toggleIntroAudio = async () => {
    if (demoPlayingRef.current) {
      stopDemoPlayback();
      return;
    }

    const attemptId = ++demoAttemptIdRef.current;

    if (!demoAudioRef.current) {
      const audio = new Audio(AUDIO_SRC);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDemoDurationSec(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        const nextSec = Math.floor(audio.currentTime);
        setDemoTimeSec((prev) => (prev === nextSec ? prev : nextSec));
      };
      audio.onended = () => {
        demoPlayingRef.current = false;
        audio.currentTime = 0;
        setIsPlayingDemo(false);
        setDemoTimeSec(0);
      };
      audio.onerror = () => {
        demoPlayingRef.current = false;
        setIsPlayingDemo(false);
        setDemoTimeSec(0);
      };
      demoAudioRef.current = audio;
    }

    const audio = demoAudioRef.current;
    audio.currentTime = 0;
    setDemoTimeSec(0);

    if (!demoFallbackRef.current && !demoCtxRef.current) {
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
          demoCtxRef.current = ctx;
          demoAnalyserRef.current = analyser;
          demoSourceRef.current = source;
        } else {
          demoFallbackRef.current = true;
        }
      } catch {
        demoFallbackRef.current = true;
      }
    }

    if (!demoFallbackRef.current && demoCtxRef.current?.state === "suspended") {
      try {
        await demoCtxRef.current.resume();
      } catch {
        demoFallbackRef.current = true;
      }
    }

    try {
      await audio.play();
      if (demoAttemptIdRef.current !== attemptId) {
        audio.pause();
        audio.currentTime = 0;
        return;
      }
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDemoDurationSec(audio.duration);
      }
      demoPlayingRef.current = true;
      setIsPlayingDemo(true);
    } catch {
      if (demoAttemptIdRef.current === attemptId) {
        demoPlayingRef.current = false;
        setIsPlayingDemo(false);
      }
    }
  };

  const handleStartCall = () => {
    if (demoPlayingRef.current) {
      stopDemoPlayback();
    }
    setTextDraft("");
    void session.startCall();
  };

  const handleSendText = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = textDraft.trim();
    if (!trimmed || isCallBusy) return;
    setTextDraft("");
    void session.sendTextReply(trimmed);
  };

  const handleQuickReply = (reply: string) => {
    if (isCallBusy) return;
    setTextDraft("");
    void session.sendTextReply(reply);
  };

  const activeDeckState: DeckVoiceState = isCallActive
    ? session.deckState
    : isPlayingDemo
      ? "SPEAK"
      : "IDLE";

  const stage2Enabled = compiledJd?.stage2Enabled ?? true;
  const activeStage2Type =
    isCallActive || session.transcript.length > 0
      ? session.stage2Type
      : (compiledJd?.stage2Type ?? "roleplay");
  const stage2Label =
    activeStage2Type === "scenario"
      ? "02 Practical Scenario"
      : "02 Applied Role-Play";
  const isStage2Active = session.stage === 2;

  const candidateName = candidate?.name ?? "No Candidate Selected";
  const candidateRole =
    candidate?.facts?.currentOrLastRole ||
    compiledJd?.roleTitle ||
    "Upload or load sample resume";
  const preset = LANGUAGE_PRESETS[language];

  const sessionCachedTokens = positiveMs(session.lastLatency?.cachedTokens);
  const propCachedTokens = positiveMs(latency?.cachedTokens);
  const effectiveLatency: LatencyBreakdown = {
    docAiMs:
      positiveMs(session.lastLatency?.docAiMs) ??
      positiveMs(latency?.docAiMs) ??
      positiveMs(candidate?.parseLatencyMs?.docAiMs),
    saarasMs:
      positiveMs(session.lastLatency?.saarasMs) ?? positiveMs(latency?.saarasMs),
    prismMs:
      positiveMs(session.lastLatency?.prismMs) ?? positiveMs(latency?.prismMs),
    llmMs:
      positiveMs(session.lastLatency?.llmMs) ??
      positiveMs(latency?.llmMs) ??
      positiveMs(candidate?.parseLatencyMs?.llmMs),
    bulbulMs:
      positiveMs(session.lastLatency?.bulbulMs) ?? positiveMs(latency?.bulbulMs),
    cachedTokens: sessionCachedTokens ?? propCachedTokens,
    promptTokens:
      sessionCachedTokens !== undefined
        ? (positiveMs(session.lastLatency?.promptTokens) ??
          positiveMs(latency?.promptTokens))
        : (positiveMs(latency?.promptTokens) ??
          positiveMs(session.lastLatency?.promptTokens)),
  };

  const cachedTokens = effectiveLatency.cachedTokens;
  const promptTokens = effectiveLatency.promptTokens;
  const kvCachePct =
    cachedTokens !== undefined &&
    cachedTokens > 0 &&
    promptTokens !== undefined &&
    promptTokens > 0
      ? Math.min(100, Math.round((cachedTokens / promptTokens) * 100))
      : null;

  const hasLiveLatency = Boolean(
    effectiveLatency.docAiMs ||
      effectiveLatency.saarasMs ||
      effectiveLatency.prismMs ||
      effectiveLatency.llmMs ||
      effectiveLatency.bulbulMs,
  );
  const isSampleBaseline = Boolean(candidate?.isSample && !hasLiveLatency);
  const isCachedRealParse = Boolean(candidate?.cached && !candidate.isSample);

  const pipelineStatusLabel = hasLiveLatency
    ? isCachedRealParse
      ? "LIVE PIPELINE · CACHED"
      : "LIVE PIPELINE"
    : isSampleBaseline
      ? "BASELINE PIPELINE · 0-CR SAMPLE"
      : isCachedRealParse
        ? "BASELINE PIPELINE · CACHED PARSE"
        : "BASELINE PIPELINE";

  const waterfallSegments = [
    {
      label: "DOC",
      ms: effectiveLatency.docAiMs ?? 1410,
      color: "bg-[#141413]",
    },
    {
      label: "STT",
      ms: effectiveLatency.saarasMs ?? 395,
      color: "bg-[#5C5954]",
    },
    {
      label: "PRISM",
      ms: effectiveLatency.prismMs ?? 150,
      color: "bg-[#E85D04]",
    },
    {
      label: "105B",
      ms: effectiveLatency.llmMs ?? 347,
      color: "bg-[#8C877E]",
    },
    {
      label: "TTS",
      ms: effectiveLatency.bulbulMs ?? 1158,
      color: "bg-[#BDB6AA]",
    },
  ];

  const totalWaterfallMs = Math.max(
    1,
    waterfallSegments.reduce((acc, s) => acc + Math.max(s.ms, 40), 0),
  );
  const prismLabel = effectiveLatency.prismMs
    ? `${effectiveLatency.prismMs}ms`
    : "~150ms";

  const unknownFlags =
    candidate?.flags.filter((f) => f.status === "unknown") ?? [];

  const showLiveTranscript =
    session.transcript.length > 0 || isCallActive || isCallComplete;
  const firstStage2Idx = session.transcript.findIndex((t) => t.stage === 2);

  const isLiveHandsFree = session.recordingMode === "vad";
  const canToggleTextFallback =
    isCallActive &&
    !session.isRecording &&
    (session.callStatus === "listening" || session.callStatus === "speaking");
  const quickReplies =
    session.stage === 2 ? STAGE2_QUICK_REPLIES : STAGE1_QUICK_REPLIES;

  const canStartCall = Boolean(candidate && compiledJd);
  const canEndAndScore =
    isCallActive &&
    session.callStatus !== "starting" &&
    session.callStatus !== "scoring";

  const gate = session.lastPrismGate;

  const deckClockText = isCallActive
    ? session.isRecording
      ? `${formatClock(session.recordingSeconds)} / ${formatClock(session.maxRecordSeconds)}`
      : `${formatClock(session.playbackTimeSec)} / ${formatClock(session.playbackDurationSec)}`
    : `${formatClock(demoTimeSec)} / ${formatClock(demoDurationSec)}`;

  const stage2BriefCard =
    stage2Enabled && compiledJd?.stage2Brief ? (
      <div className="my-3 space-y-2">
        <div className="flex items-center gap-2">
          <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
          <span className="font-mono text-[9.5px] tracking-[0.14em] uppercase text-[#B84700] shrink-0">
            STAGE 02 · APPLIED ROUND
          </span>
          <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
        </div>
        <div className="rounded-[4px] border border-[#F5D0B5] bg-[#FFF1E6] px-3 py-2.5">
          <div className="font-mono text-[9.5px] tracking-[0.12em] uppercase text-[#B84700] mb-1">
            {activeStage2Type === "scenario"
              ? "PRACTICAL SCENARIO BRIEF"
              : "LIVE ROLE-PLAY SETUP"}
          </div>
          <p className="text-xs leading-relaxed text-[#141413]">
            {compiledJd.stage2Brief}
          </p>
        </div>
      </div>
    ) : null;

  return (
    <section
      className={`${
        candidateView
          ? "max-w-2xl w-full mx-auto border-x border-[#E6E1D8] flex"
          : `lg:col-span-5 w-full ${hiddenOnMobile ? "hidden lg:flex" : "flex"}`
      } flex-col bg-[#FFFFFF] min-h-[480px] lg:min-h-0 lg:h-full lg:overflow-hidden`}
    >
      {/* Top Editorial Masthead */}
      <div className="shrink-0 px-5 sm:px-6 pt-4 pb-3.5 border-b border-[#E6E1D8]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            {candidateView ? "CANDIDATE VOICE SCREEN" : "02 / LIVE VOICE SCREEN"}
          </span>
          <span className="font-mono text-[10px] tracking-[0.06em] text-[#5C5954] tabular-nums shrink-0">
            {isCallActive || session.turnCount > 0
              ? `Turn ${session.turnCount}/${session.maxTurns}${byokActive ? " · BYOK" : ""}`
              : `${preset.label} · ${session.maxTurns} turns${byokActive ? " · BYOK" : ""}`}
          </span>
        </div>

        <div className="mt-2.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-[24px] sm:text-[26px] leading-tight tracking-tight font-normal text-[#141413] truncate">
              {candidateName}
            </h2>
            <p className="text-xs text-[#5C5954] mt-0.5 truncate">
              {candidateView
                ? `Screening for ${compiledJd?.roleTitle ?? "Open Role"}`
                : candidateRole}
            </p>
          </div>

          {!candidateView && hasNextCandidate && onNextCandidate && (
            <button
              type="button"
              onClick={onNextCandidate}
              className="mt-0.5 inline-flex items-center gap-1 rounded-[4px] border border-[#E6E1D8] px-2.5 py-1 text-[11px] font-medium text-[#141413] hover:border-[#141413] transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <span>Next in queue</span>
              <ArrowRight
                className="w-3 h-3 stroke-[#E85D04]"
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Dynamic Minimal Stage Rail */}
        <div className="mt-3 pt-3 border-t border-[#EFEAE2] flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5 sm:gap-3 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] whitespace-nowrap shrink-0 ${
              isStage2Active
                ? "text-[#5C5954]"
                : "font-medium text-[#141413]"
            }`}
          >
            {isStage2Active ? (
              <Check
                className="w-3 h-3 text-[#17663A] shrink-0"
                aria-hidden="true"
              />
            ) : (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                aria-hidden="true"
              />
            )}
            01 Resume Probe
          </span>

          <div className="flex-1 min-w-[72px] flex items-center gap-1.5 sm:gap-2">
            <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
            <span className="font-mono text-[10px] text-[#B84700] tabular-nums whitespace-nowrap shrink-0">
              {prismLabel} Prism
            </span>
            <span className="flex-1 h-px bg-[#E6E1D8]" aria-hidden="true" />
          </div>

          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] whitespace-nowrap shrink-0 ${
              isStage2Active
                ? "font-medium text-[#141413]"
                : stage2Enabled
                  ? "text-[#5C5954]"
                  : "text-[#5C5954]/60 line-through"
            }`}
          >
            {isStage2Active && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                aria-hidden="true"
              />
            )}
            {stage2Label}
          </span>
        </div>
      </div>

      {/* Tactile 5-State Acoustic Instrument Deck */}
      <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#E6E1D8] bg-[#FAF8F5]/55">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="inline-flex items-center gap-2 min-w-0">
            <DotMatrixGlyph state={activeDeckState} />
            <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#5C5954] whitespace-nowrap">
              DECK ·{" "}
              <strong
                className={
                  activeDeckState === "IDLE"
                    ? "text-[#141413] font-medium"
                    : "text-[#B84700] font-medium"
                }
              >
                {activeDeckState}
              </strong>
            </span>
            {session.bargeInFlash && (
              <span className="border border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700] font-mono text-[9.5px] uppercase px-1.5 py-0.5 rounded-[3px] shrink-0">
                INTERRUPTED
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-2 font-mono tabular-nums min-w-0">
            <span className="text-[10px] text-[#5C5954] truncate max-w-[140px] sm:max-w-[200px]">
              {session.activeSpeaker || preset.speaker}
            </span>
            <span className="h-3 w-px bg-[#E6E1D8] shrink-0" aria-hidden="true" />
            <span className="text-[10.5px] text-[#141413] shrink-0">
              {deckClockText}
            </span>
          </div>
        </div>

        {/* Dual-Color 36-Bar Hairline Spectrum Meter */}
        <div
          className="relative h-12 w-full flex items-center justify-between"
          role="img"
          aria-label={
            activeDeckState === "MIC"
              ? "Live microphone level meter active"
              : activeDeckState === "SPEAK"
                ? "Live Bulbul voice level meter active"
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

        {/* Primary Transport Controls Row */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          {!isCallActive ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canStartCall}
                  onClick={handleStartCall}
                  className={`rounded-[5px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 ${
                    canStartCall
                      ? "bg-[#141413] text-[#FAF8F5] hover:bg-[#262624] cursor-pointer"
                      : "bg-[#D6CFC2] text-[#5C5954] cursor-not-allowed"
                  }`}
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isCallComplete ? "Re-screen" : "Start Voice Screen"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void toggleIntroAudio();
                  }}
                  aria-pressed={isPlayingDemo}
                  className="rounded-[5px] border border-[#D6CFC2] bg-[#FFFFFF] hover:border-[#141413] text-[#141413] px-3 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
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
                      <span>Stop Sample</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Sample Audio</span>
                    </>
                  )}
                </button>
              </div>

              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5C5954]">
                Bulbul v4
              </span>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {session.isRecording ? (
                  <button
                    type="button"
                    onClick={session.stopRecording}
                    className="rounded-[5px] bg-[#141413] text-[#FAF8F5] border border-[#E85D04] hover:bg-[#262624] px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer tabular-nums"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                      aria-hidden="true"
                    />
                    <Square
                      className="w-3 h-3 fill-current shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {isLiveHandsFree
                        ? `Speaking (${session.recordingSeconds}s) · Send Now`
                        : `Stop & Send (${session.recordingSeconds}s / ${session.maxRecordSeconds}s)`}
                    </span>
                  </button>
                ) : session.callStatus === "speaking" ? (
                  <>
                    {isLiveHandsFree ? (
                      <div className="inline-flex items-center gap-2 rounded-[5px] border border-[#E6E1D8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141413]">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-medium">Asha speaking</span>
                        <span className="text-[#5C5954] hidden sm:inline">
                          · Talk to interrupt
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          void session.startRecording();
                        }}
                        className="rounded-[5px] bg-[#141413] text-[#FAF8F5] hover:bg-[#262624] px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                      >
                        <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Barge-in &amp; Speak</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={session.bargeInStop}
                      className="rounded-[5px] border border-[#D6CFC2] bg-[#FFFFFF] hover:border-[#141413] text-[#141413] px-2.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                    >
                      <VolumeX
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{isLiveHandsFree ? "Interrupt" : "Stop Audio"}</span>
                    </button>
                  </>
                ) : session.callStatus === "listening" ? (
                  isLiveHandsFree ? (
                    <button
                      type="button"
                      onClick={() => {
                        void session.startRecording();
                      }}
                      title="Mic is live hands-free — speak naturally, or click to capture immediately"
                      className="rounded-[5px] border border-[#F5D0B5] bg-[#FFF1E6] hover:border-[#141413] text-[#B84700] px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                    >
                      <span
                        className="w-2 h-2 rounded-full bg-[#E85D04] shrink-0"
                        aria-hidden="true"
                      />
                      <span>Mic live · Speak naturally</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        void session.startRecording();
                      }}
                      className="rounded-[5px] bg-[#141413] text-[#FAF8F5] hover:bg-[#262624] px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Hold / Click to Speak</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled
                    className="rounded-[5px] bg-[#141413]/85 text-[#FAF8F5] px-3.5 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-not-allowed"
                  >
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {session.callStatus === "starting"
                        ? "Connecting Asha..."
                        : session.callStatus === "scoring"
                          ? "Scoring via Prism..."
                          : "Saaras · Prism · 105B..."}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {/* Hands-Free Live Default + Secondary PTT Fallback */}
                <div
                  role="group"
                  aria-label="Microphone capture mode"
                  className="inline-flex items-center rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] overflow-hidden shrink-0"
                >
                  <button
                    type="button"
                    aria-pressed={session.recordingMode === "vad"}
                    onClick={() => session.setRecordingMode("vad")}
                    className={`px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                      session.recordingMode === "vad"
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "text-[#5C5954] hover:text-[#141413]"
                    }`}
                  >
                    Live
                  </button>
                  <button
                    type="button"
                    aria-pressed={session.recordingMode === "ptt"}
                    onClick={() => session.setRecordingMode("ptt")}
                    className={`px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] border-l border-[#E6E1D8] transition-colors cursor-pointer ${
                      session.recordingMode === "ptt"
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "text-[#5C5954] hover:text-[#141413]"
                    }`}
                  >
                    PTT
                  </button>
                </div>

                {canToggleTextFallback && (
                  <button
                    type="button"
                    aria-expanded={showTextFallback}
                    onClick={() => setShowTextFallback((v) => !v)}
                    className={`rounded-[4px] border px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors shrink-0 cursor-pointer ${
                      showTextFallback
                        ? "border-[#141413] bg-[#FFFFFF] text-[#141413]"
                        : "border-[#E6E1D8] bg-transparent text-[#5C5954] hover:text-[#141413]"
                    }`}
                  >
                    Type
                  </button>
                )}

                <button
                  type="button"
                  disabled={!canEndAndScore}
                  onClick={() => {
                    void session.endAndScore();
                  }}
                  className={`rounded-[5px] border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0 ${
                    canEndAndScore
                      ? "border-[#D6CFC2] bg-[#FFFFFF] text-[#141413] hover:border-[#141413] cursor-pointer"
                      : "border-[#EFEAE2] bg-transparent text-[#5C5954]/60 cursor-not-allowed"
                  }`}
                >
                  <PhoneOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>End Call</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Subtle Secondary Mic-Free Text Fallback & Quick-Reply Chips */}
        {canToggleTextFallback && showTextFallback && (
          <div className="mt-3 pt-2.5 border-t border-[#EFEAE2] space-y-2">
            <form onSubmit={handleSendText} className="flex items-center gap-1.5">
              <input
                type="text"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="No mic? Type reply..."
                aria-label="Type candidate reply"
                className="flex-1 min-w-0 rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141413] placeholder:text-[#5C5954]/80 focus:outline-none focus:border-[#141413]"
              />
              <button
                type="submit"
                disabled={!textDraft.trim()}
                className={`rounded-[4px] border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] inline-flex items-center gap-1 shrink-0 transition-colors ${
                  textDraft.trim()
                    ? "border-[#141413] bg-[#141413] text-[#FAF8F5] cursor-pointer"
                    : "border-[#E6E1D8] bg-[#FFFFFF] text-[#5C5954] cursor-not-allowed"
                }`}
              >
                <Send className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {quickReplies.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleQuickReply(chip)}
                  className="rounded-[3px] border border-[#E6E1D8] bg-[#FFFFFF] hover:border-[#141413] px-2 py-0.5 text-[10.5px] text-[#5C5954] hover:text-[#141413] transition-colors cursor-pointer text-left"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Error or Mic Notice Strip */}
        {session.error ? (
          <div
            role="alert"
            className="mt-2.5 rounded-[4px] border border-[#F6C8C8] bg-[#FDECEC] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="text-[11px] text-[#A61B1B] leading-snug">
              {session.error.message}
            </span>
            <div className="inline-flex items-center gap-2 shrink-0">
              {session.error.canUseByok && onOpenByok && (
                <button
                  type="button"
                  onClick={onOpenByok}
                  className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#B84700] underline cursor-pointer"
                >
                  Use BYOK
                </button>
              )}
              <button
                type="button"
                onClick={session.clearError}
                aria-label="Dismiss voice error"
                className="font-mono text-[10px] text-[#5C5954] hover:text-[#141413] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : session.micNotice ? (
          <div
            role="status"
            className="mt-2 font-mono text-[10.5px] text-[#B84700]"
          >
            {session.micNotice}
          </div>
        ) : null}
      </div>

      {/* Middle Scrollable Live Transcript OR Honest Pre-Call Call Agenda */}
      <div className="flex-1 min-h-0 lg:overflow-y-auto px-5 sm:px-6 py-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            {showLiveTranscript
              ? "LIVE TRANSCRIPT"
              : candidateView
                ? "SESSION BRIEF"
                : "PRE-CALL CALL AGENDA"}
          </span>
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            {showLiveTranscript
              ? isCallComplete
                ? "CALL COMPLETE"
                : isStage2Active
                  ? "STAGE 02 · APPLIED"
                  : "STAGE 01 · PROBE"
              : candidateView
                ? "SPEAKING AS CANDIDATE"
                : "LIVE AUTO-VAD · PTT · TEXT"}
          </span>
        </div>

        {showLiveTranscript ? (
          session.transcript.length === 0 ? (
            <p className="text-xs font-mono text-[#5C5954]">
              Connecting Asha and preparing Stage 01 opening...
            </p>
          ) : (
            <div className="flex flex-col">
              <div className="divide-y divide-[#EFEAE2]">
                {session.transcript.map((turn, idx) => {
                  const isInterviewer = turn.role === "interviewer";
                  const showStage2DividerHere =
                    firstStage2Idx === idx && stage2BriefCard !== null;

                  return (
                    <div
                      key={`${turn.role}-${turn.turnNumber}-${idx}`}
                      className={idx === 0 ? "pb-3" : "py-3"}
                    >
                      {showStage2DividerHere && stage2BriefCard}
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`font-mono text-[10px] tracking-[0.06em] tabular-nums truncate ${
                            isInterviewer
                              ? "text-[#5C5954]"
                              : "text-[#B84700] font-medium"
                          }`}
                        >
                          {isInterviewer
                            ? `ASHA · T${turn.turnNumber}`
                            : `${candidateName.toUpperCase()} · T${turn.turnNumber}`}
                        </span>
                        {!isInterviewer && turn.languageCode && (
                          <span className="font-mono text-[9.5px] uppercase text-[#5C5954] border border-[#E6E1D8] px-1 py-px rounded-[2px] shrink-0">
                            {turn.languageCode}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] leading-relaxed text-[#141413]">
                        {turn.text}
                      </p>
                    </div>
                  );
                })}
              </div>
              {isStage2Active && firstStage2Idx === -1 && stage2BriefCard}
              <div ref={transcriptEndRef} />
            </div>
          )
        ) : !candidate ? (
          <p className="text-xs text-[#5C5954] leading-relaxed">
            Select a candidate from the roster or upload a PDF resume to inspect
            their targeted probe plan and launch a voice screen.
          </p>
        ) : candidateView ? (
          <div className="space-y-3 border-l-2 border-[#E85D04] pl-3.5">
            <p className="font-serif text-[17px] leading-snug text-[#141413]">
              Hi {candidate.name.split(/\s+/)[0]}, you are about to run a short
              voice screen for{" "}
              <span className="italic">
                {compiledJd?.roleTitle ?? "this role"}
              </span>{" "}
              in {preset.label}.
            </p>
            <p className="text-xs text-[#5C5954] leading-relaxed">
              Asha will ask a couple of quick questions about your recent work
              {stage2Enabled ? " followed by a brief applied round." : "."} Tap
              Start Voice Screen above to begin, or Sample Audio to check your
              speakers.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFEAE2]">
            <div className="pb-3">
              <div className="font-mono text-[10px] tracking-[0.06em] text-[#5C5954] mb-1.5">
                STAGE 01 · QUEUED RESUME PROBES ({candidate.probeQuestions.length})
              </div>
              {candidate.probeQuestions.length > 0 ? (
                <ul className="space-y-1.5">
                  {candidate.probeQuestions.slice(0, 3).map((q, idx) => (
                    <li
                      key={`${idx}-${q}`}
                      className="flex items-baseline gap-2.5 text-[13px] leading-relaxed text-[#141413]"
                    >
                      <span className="font-mono text-[10px] text-[#B84700] tabular-nums shrink-0">
                        Q{idx + 1}
                      </span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#5C5954]">
                  No unverified gaps — ready for direct role verification.
                </p>
              )}
            </div>

            {unknownFlags.length > 0 && (
              <div className="py-3">
                <div className="font-mono text-[10px] tracking-[0.06em] text-[#B84700] mb-1">
                  UNVERIFIED ON RESUME ({unknownFlags.length} UNKNOWN)
                </div>
                <p className="text-xs leading-relaxed text-[#5C5954]">
                  {unknownFlags.map((f) => f.label).join(" · ")}
                </p>
              </div>
            )}

            {stage2Enabled && compiledJd?.stage2Brief && (
              <div className="pt-3">
                <div className="font-mono text-[10px] tracking-[0.06em] text-[#5C5954] mb-1">
                  STAGE 02 ·{" "}
                  {compiledJd.stage2Type === "scenario"
                    ? "PRACTICAL SCENARIO"
                    : "LIVE ROLE-PLAY"}
                </div>
                <p className="text-xs leading-relaxed text-[#5C5954]">
                  {compiledJd.stage2Brief}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Proportional 5-API Stacked Pipeline Waterfall + Live Prism Gate + 105B KV Cache Pill */}
      <div className="shrink-0 px-5 sm:px-6 py-2.5 border-t border-[#E6E1D8] bg-[#FAF8F5] flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="inline-flex items-center gap-2 min-w-0">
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
              {pipelineStatusLabel}
            </span>

            {cachedTokens !== undefined && cachedTokens > 0 && (
              <span
                title={
                  promptTokens !== undefined && promptTokens > 0
                    ? `105B prefix cache: ${cachedTokens} / ${promptTokens} prompt tokens`
                    : `105B prefix cache: ${cachedTokens} cached prompt tokens`
                }
                className="border border-[#E6E1D8] bg-[#FFFFFF] text-[#141413] font-mono text-[9.5px] px-1.5 py-px rounded-[3px] tabular-nums shrink-0"
              >
                {kvCachePct !== null
                  ? `KV CACHE ${kvCachePct}%`
                  : `KV CACHE ${cachedTokens}t`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#5C5954]">
            {gate ? (
              <>
                <span>
                  PRISM{" "}
                  <strong className="text-[#B84700] font-medium">
                    {prismLabel}
                  </strong>{" "}
                  · {gate.stageRoute} · ready{" "}
                  {Math.round(gate.readyScore * 100)}%
                </span>
                {gate.offTopic && (
                  <span className="border border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700] text-[9px] uppercase px-1 py-px rounded-[2px]">
                    OFF-TOPIC
                  </span>
                )}
                {gate.resumeContradiction && (
                  <span className="border border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700] text-[9px] uppercase px-1 py-px rounded-[2px]">
                    CONTRADICTION
                  </span>
                )}
                {gate.promptInjection && (
                  <span className="border border-[#F6C8C8] bg-[#FDECEC] text-[#A61B1B] text-[9px] uppercase px-1 py-px rounded-[2px]">
                    INJECTION
                  </span>
                )}
              </>
            ) : (
              <span>
                PRISM{" "}
                <strong className="text-[#B84700] font-medium">
                  {prismLabel}
                </strong>{" "}
                · gate standby
              </span>
            )}
          </div>
        </div>

        {/* Stacked Proportional Bar */}
        <div
          className="h-1 w-full flex overflow-hidden rounded-[2px] bg-[#E6E1D8] gap-px"
          role="img"
          aria-label="Proportional latency breakdown across 5 Sarvam APIs"
        >
          {waterfallSegments.map((seg) => {
            const widthPct = Math.max(
              5,
              Math.round((Math.max(seg.ms, 40) / totalWaterfallMs) * 100),
            );
            return (
              <span
                key={seg.label}
                title={`${seg.label}: ${seg.ms}ms`}
                className={`h-full transition-[width] duration-200 ${seg.color}`}
                style={{ width: `${widthPct}%` }}
              />
            );
          })}
        </div>

        <dl className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono tabular-nums">
          {waterfallSegments.map((m) => (
            <div
              key={m.label}
              className="inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${m.color}`}
              />
              <dt className="text-[10px] text-[#5C5954]">{m.label}</dt>
              <dd
                className={`text-[10px] font-medium ${
                  m.label === "PRISM" ? "text-[#B84700]" : "text-[#141413]"
                }`}
              >
                {m.ms}ms
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
