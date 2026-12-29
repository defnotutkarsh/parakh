"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ParakhApiError,
  isRecordingEnabledApi,
  voiceTurnAudioApi,
  voiceTurnStartApi,
  voiceTurnTextApi,
} from "@/lib/client/api";
import { loadSileroModel } from "@/lib/client/silero";
import {
  createEchoMeter,
  createSpeechDetector,
  echoSamplesInClip,
  isTalkingOver,
  soundsLikeSpeech,
  stillSpeaking,
  type EchoMeter,
  type SpeechDetector,
} from "@/lib/client/speech-detector";
import {
  createStreamingResampler,
  encodeMonoPcm16Wav,
  prepareAudioForStt,
  trimAndGatePcm16k,
} from "@/lib/client/wav";
import {
  BYOK_MAX_TURNS,
  DEMO_MAX_TURNS,
  LANGUAGE_PRESETS,
  type ApiErrorCode,
  type CandidateRecord,
  type CompiledJD,
  type InterviewStage,
  type LanguageMode,
  type LatencyBreakdown,
  type PrismGateSnapshot,
  type Stage2Type,
  type TranscriptTurn,
  type VoiceTurnResponse,
  type VoiceTurnSessionState,
} from "@/lib/types";

export type VoiceCallStatus =
  | "idle"
  | "starting"
  | "speaking"
  | "listening"
  | "processing"
  | "scoring"
  | "complete";

export type DeckVoiceState = "IDLE" | "MIC" | "PRISM" | "SPEAK" | "BARGE";

export type RecordingMode = "ptt" | "vad";

export interface VoiceSessionError {
  code: ApiErrorCode;
  message: string;
  retryAfterSec?: number;
  canUseByok?: boolean;
}

export interface UseVoiceSessionOptions {
  compiledJd: CompiledJD | null;
  candidate: CandidateRecord | null;
  language: LanguageMode;
  byokKey: string;
  onLatencyUpdate?: (latency: LatencyBreakdown) => void;
  onRequestScorecard: (params: {
    candidateId: string;
    transcript: TranscriptTurn[];
    stageReached: InterviewStage;
    recordingId?: string;
  }) => Promise<unknown>;
}

export interface UseVoiceSessionReturn {
  callStatus: VoiceCallStatus;
  deckState: DeckVoiceState;
  recordingMode: RecordingMode;
  isRecording: boolean;
  recordingSeconds: number;
  maxRecordSeconds: number;
  bargeInFlash: boolean;
  stage: InterviewStage;
  stageTransitionedEver: boolean;
  stage2Type: Stage2Type;
  turnCount: number;
  maxTurns: number;
  transcript: TranscriptTurn[];
  lastPrismGate: PrismGateSnapshot | null;
  lastLatency: LatencyBreakdown | undefined;
  activeSpeaker: string;
  playbackTimeSec: number;
  playbackDurationSec: number;
  isPlayingAudio: boolean;
  error: VoiceSessionError | null;
  micNotice: string | null;
  meterAnalyserRef: React.RefObject<AnalyserNode | null>;
  meterSourceKind: "idle" | "mic" | "speak";
  /** The server can keep call audio. (`isRecording` only means the mic is capturing.) */
  callAudioAvailable: boolean;
  /** Whether the next call will be recorded, when the server can do it. */
  keepCallAudio: boolean;
  /** The current call is being recorded. */
  isCallRecorded: boolean;
  setKeepCallAudio: (keep: boolean) => void;
  setRecordingMode: (mode: RecordingMode) => void;
  startCall: () => Promise<void>;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  sendTextReply: (text: string) => Promise<void>;
  bargeInStop: () => void;
  endAndScore: () => Promise<void>;
  resetSession: () => void;
  clearError: () => void;
}

const TARGET_PCM_RATE = 16000;
const MAX_RECORD_SECONDS = 25;
const MAX_CAPTURE_SAMPLES = TARGET_PCM_RATE * MAX_RECORD_SECONDS; // 400,000 samples @ 16 kHz
const PRE_ROLL_SAMPLES = 8000; // 500ms @ 16 kHz
const MIN_TAP_DURATION_MS = 400;
const MIN_AUDIO_BLOB_BYTES = 200;
const BARGE_FLASH_MS = 1800;

// Hands-free listening. The speech/no-speech rules are in lib/client/speech-detector.ts
const VAD_TICK_MS = 60;
const VAD_INITIAL_NOISE_FLOOR = 0.01;
const VAD_NOISE_FLOOR_MIN = 0.004;
const VAD_NOISE_FLOOR_MAX = 0.045;
const VAD_POST_PLAYBACK_COOLDOWN_MS = 300;
const VAD_LISTEN_CONSECUTIVE_TICKS = 2; // ~120ms onset
const VAD_BARGE_CONSECUTIVE_TICKS = 4; // ~240ms sustained human barge-in
const VAD_MIN_SPEECH_MS = 400;
const VAD_SILENCE_HOLD_MS = 1350;
const VAD_NOISY_ROOM_THRESHOLD = 0.032;
const VAD_NOISY_ROOM_CLEAR_THRESHOLD = 0.024;
const VAD_NOISY_ROOM_TICKS = 42; // ~2.5s sustained elevated floor @ 60ms/tick
const VAD_QUIET_ROOM_TICKS = 34; // ~2.0s sustained quiet floor to auto-clear
const BACKGROUND_NOISE_NOTICE = "Background noise only — speak a bit closer";
const NOISY_ROOM_NOTICE = "Noisy room detected — Tap to Speak works best";
const ECHO_NOTICE = "Asha heard her own voice — headphones or a lower volume will help";
/** Go back this far when Asha picks up a line she was cut off in. */
const RESUME_REWIND_SEC = 0.5;

const PCM_WORKLET_PROCESSOR_NAME = "parakh-pcm-tap";
const PCM_WORKLET_CODE = `
class ParakhPcmTapProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0 && input[0] && input[0].length > 0) {
      const ch0 = input[0];
      const copy = new Float32Array(ch0.length);
      copy.set(ch0);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor("${PCM_WORKLET_PROCESSOR_NAME}", ParakhPcmTapProcessor);
`;

interface SpokenLine {
  audioBase64: string;
  mimeType: string;
}

function stripRawJd(jd: CompiledJD): CompiledJD {
  const slim: CompiledJD = { ...jd };
  delete slim.rawJd;
  return slim;
}

function negotiateRecorderMime(): { mimeType: string; extension: string } {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return { mimeType: "", extension: "webm" };
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return {
        mimeType: mime,
        extension: mime.startsWith("audio/mp4") ? "mp4" : "webm",
      };
    }
  }
  return { mimeType: "", extension: "webm" };
}

function decodeBase64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || "audio/mpeg" });
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function toVoiceSessionError(
  err: unknown,
  fallbackMessage: string,
): VoiceSessionError {
  if (err instanceof ParakhApiError) {
    return {
      code: err.code,
      message: err.message,
      retryAfterSec: err.retryAfterSec,
      canUseByok: err.canUseByok,
    };
  }
  return {
    code: "INTERNAL_ERROR",
    message: fallbackMessage,
  };
}

export function useVoiceSession(
  options: UseVoiceSessionOptions,
): UseVoiceSessionReturn {
  const { compiledJd, candidate, language, byokKey } = options;

  const [callStatus, setCallStatus] = useState<VoiceCallStatus>("idle");
  const [recordingMode, setRecordingModeState] = useState<RecordingMode>("vad");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [bargeInFlash, setBargeInFlash] = useState(false);
  const [stage, setStage] = useState<InterviewStage>(1);
  const [stageTransitionedEver, setStageTransitionedEver] = useState(false);
  const [sessionStage2Type, setSessionStage2Type] = useState<Stage2Type | null>(null);
  const [turnCount, setTurnCount] = useState(0);
  const [serverMaxTurns, setServerMaxTurns] = useState<number | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [lastPrismGate, setLastPrismGate] = useState<PrismGateSnapshot | null>(null);
  const [lastLatency, setLastLatency] = useState<LatencyBreakdown | undefined>(undefined);
  const [sessionSpeaker, setSessionSpeaker] = useState<string | null>(null);
  const [playbackTimeSec, setPlaybackTimeSec] = useState(0);
  const [playbackDurationSec, setPlaybackDurationSec] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [error, setError] = useState<VoiceSessionError | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [meterSourceKind, setMeterSourceKind] = useState<"idle" | "mic" | "speak">("idle");
  // Stays false until the server says yes, so nobody is recorded without the notice
  const [callAudioAvailable, setCallAudioAvailable] = useState(false);
  const [keepCallAudio, setKeepCallAudio] = useState(true);
  const [isCallRecorded, setIsCallRecorded] = useState(false);

  // Track candidate id in React state so switching candidates resets session state
  // synchronously without calling setState inside useEffect.
  const currentCandidateId = candidate?.id ?? null;
  const [trackedCandidateId, setTrackedCandidateId] = useState<string | null>(
    currentCandidateId,
  );
  if (trackedCandidateId !== currentCandidateId) {
    setTrackedCandidateId(currentCandidateId);
    setCallStatus("idle");
    setIsRecording(false);
    setRecordingSeconds(0);
    setBargeInFlash(false);
    setStage(1);
    setStageTransitionedEver(false);
    setSessionStage2Type(null);
    setTurnCount(0);
    setServerMaxTurns(null);
    setTranscript([]);
    setIsCallRecorded(false);
    setLastPrismGate(null);
    setLastLatency(undefined);
    setSessionSpeaker(null);
    setPlaybackTimeSec(0);
    setPlaybackDurationSec(0);
    setIsPlayingAudio(false);
    setError(null);
    setMicNotice(null);
    setMeterSourceKind("idle");
  }

  // Mutable refs for imperative media, WebAudio DSP, timers, and latest state snapshots
  const optionsRef = useRef<UseVoiceSessionOptions>(options);
  const sessionGenRef = useRef(0);
  const prevEffectCandidateIdRef = useRef<string | null>(currentCandidateId);

  const callStatusRef = useRef<VoiceCallStatus>(callStatus);
  const recordingModeRef = useRef<RecordingMode>(recordingMode);
  const isRecordingRef = useRef(false);
  const stageRef = useRef<InterviewStage>(1);
  const stage2TypeRef = useRef<Stage2Type | null>(null);
  const turnCountRef = useRef(0);
  const callTokenRef = useRef<string | undefined>(undefined);
  const recordingIdRef = useRef<string | undefined>(undefined);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const isPlayingAudioRef = useRef(false);
  const scoringInFlightRef = useRef(false);
  const captureOriginRef = useRef<"vad" | "manual">("vad");
  const noiseFloorRef = useRef(VAD_INITIAL_NOISE_FLOOR);
  const playbackStoppedAtRef = useRef(0);

  // AudioContext + shared live meter AnalyserNode
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletLoadedCtxRef = useRef<AudioContext | null>(null);
  const meterAnalyserRef = useRef<AnalyserNode | null>(null);

  // Playback refs (native HTMLAudio output preserves browser hardware AEC3)
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobUrlRef = useRef<string | null>(null);
  const playingLineRef = useRef<SpokenLine | null>(null);
  /** The line the current clip cut off, so Asha can finish it if nobody was talking. */
  const cutOffLineRef = useRef<(SpokenLine & { atSec: number }) | null>(null);
  const isResumedLineRef = useRef(false);
  const echoMeterRef = useRef<EchoMeter>(createEchoMeter());
  const resolvePlaybackRef = useRef<
    ((outcome: "ended" | "interrupted" | "error") => void) | null
  >(null);

  // Microphone, Bandpass VAD & Continuous 16 kHz PCM Ring Buffer refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const openingMicRef = useRef<Promise<MediaStream> | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const vadHighpassRef = useRef<BiquadFilterNode | null>(null);
  const vadLowpassRef = useRef<BiquadFilterNode | null>(null);
  const vadAnalyserRef = useRef<AnalyserNode | null>(null);
  const pcmTapNodeRef = useRef<AudioWorkletNode | ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const pcmTapReadyRef = useRef(false);

  const preRollBufRef = useRef<Float32Array>(new Float32Array(PRE_ROLL_SAMPLES));
  const preRollWriteIdxRef = useRef(0);
  const preRollFilledRef = useRef(0);
  const pcmCapturingRef = useRef(false);
  const capturedPcmChunksRef = useRef<Float32Array[]>([]);
  const capturedPcmSamplesRef = useRef(0);
  const speechDetectorRef = useRef<SpeechDetector | null>(null);
  /** Where the current clip starts on the speech detector's clock. */
  const captureStartRef = useRef(0);
  /** Samples at the start of the current clip that may hold Asha's voice. */
  const captureEchoRef = useRef(0);
  const captureGenRef = useRef(0);

  // MediaRecorder fallback refs (used ONLY when WebAudio AudioContext is unavailable)
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartedAtRef = useRef(0);
  const recCancelledRef = useRef(false);
  const startingRecRef = useRef(false);
  const pendingStopRef = useRef(false);

  // Callback indirection for WebAudio PCM frame overflow cap
  const onCaptureCapReachedRef = useRef<() => void>(() => {});

  // Timers
  const recIntervalRef = useRef<number | null>(null);
  const bargeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  });

  const setCallStatusSynced = useCallback((next: VoiceCallStatus) => {
    callStatusRef.current = next;
    setCallStatus(next);
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    const existing = audioCtxRef.current;
    if (existing && existing.state !== "closed") {
      return existing;
    }
    const Ctx = getAudioContextConstructor();
    if (!Ctx) return null;
    try {
      const created = new Ctx();
      audioCtxRef.current = created;
      return created;
    } catch {
      return null;
    }
  }, []);

  /** How long Asha can still be heard after her audio stops: room echo + speaker delay. */
  const getEchoTailMs = useCallback((): number => {
    // Bluetooth speakers play late. Some browsers do not report the delay.
    const speakerDelaySec = audioCtxRef.current?.outputLatency || 0;
    return VAD_POST_PLAYBACK_COOLDOWN_MS + Math.min(1, speakerDelaySec) * 1000;
  }, []);

  const clearRecInterval = useCallback(() => {
    if (recIntervalRef.current !== null) {
      window.clearInterval(recIntervalRef.current);
      recIntervalRef.current = null;
    }
  }, []);

  const clearBargeTimer = useCallback(() => {
    if (bargeTimerRef.current !== null) {
      window.clearTimeout(bargeTimerRef.current);
      bargeTimerRef.current = null;
    }
  }, []);

  const triggerBargeInFlash = useCallback(() => {
    clearBargeTimer();
    setBargeInFlash(true);
    bargeTimerRef.current = window.setTimeout(() => {
      bargeTimerRef.current = null;
      setBargeInFlash(false);
    }, BARGE_FLASH_MS);
  }, [clearBargeTimer]);

  const resetPreRoll = useCallback(() => {
    preRollWriteIdxRef.current = 0;
    preRollFilledRef.current = 0;
  }, []);

  const pushPreRoll = useCallback((chunk: Float32Array) => {
    const ring = preRollBufRef.current;
    const ringLen = ring.length;
    if (chunk.length >= ringLen) {
      ring.set(chunk.subarray(chunk.length - ringLen), 0);
      preRollWriteIdxRef.current = 0;
      preRollFilledRef.current = ringLen;
      return;
    }
    let writeIdx = preRollWriteIdxRef.current;
    const firstPart = Math.min(chunk.length, ringLen - writeIdx);
    ring.set(chunk.subarray(0, firstPart), writeIdx);
    const remaining = chunk.length - firstPart;
    if (remaining > 0) {
      ring.set(chunk.subarray(firstPart), 0);
      writeIdx = remaining;
    } else {
      writeIdx = (writeIdx + firstPart) % ringLen;
    }
    preRollWriteIdxRef.current = writeIdx;
    preRollFilledRef.current = Math.min(
      ringLen,
      preRollFilledRef.current + chunk.length,
    );
  }, []);

  const snapshotPreRoll = useCallback((): Float32Array => {
    const filled = preRollFilledRef.current;
    if (filled === 0) return new Float32Array(0);
    const ring = preRollBufRef.current;
    const ringLen = ring.length;
    const out = new Float32Array(filled);
    if (filled < ringLen) {
      out.set(ring.subarray(0, filled), 0);
    } else {
      const startIdx = preRollWriteIdxRef.current;
      const tailLen = ringLen - startIdx;
      out.set(ring.subarray(startIdx), 0);
      if (startIdx > 0) {
        out.set(ring.subarray(0, startIdx), tailLen);
      }
    }
    return out;
  }, []);

  const handleIncomingPcmFrame = useCallback(
    (pcm16k: Float32Array) => {
      if (pcm16k.length === 0) return;
      speechDetectorRef.current?.push(pcm16k);

      if (!pcmCapturingRef.current) {
        pushPreRoll(pcm16k);
        return;
      }

      const remaining = MAX_CAPTURE_SAMPLES - capturedPcmSamplesRef.current;
      if (remaining > 0) {
        const slice =
          pcm16k.length > remaining ? pcm16k.subarray(0, remaining) : pcm16k;
        capturedPcmChunksRef.current.push(slice);
        capturedPcmSamplesRef.current += slice.length;
      }

      if (capturedPcmSamplesRef.current >= MAX_CAPTURE_SAMPLES) {
        onCaptureCapReachedRef.current();
      }
    },
    [pushPreRoll],
  );

  const stopPlaybackInternal = useCallback(
    (outcome: "ended" | "interrupted" | "error" = "interrupted") => {
      const audio = audioElRef.current;
      audioElRef.current = null;
      if (audio) {
        playbackStoppedAtRef.current = performance.now();
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        audio.onloadedmetadata = null;
        try {
          audio.pause();
          audio.src = "";
        } catch {
          // Ignore pause/reset errors on detached audio
        }
      }

      const blobUrl = audioBlobUrlRef.current;
      audioBlobUrlRef.current = null;
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore revoke errors
        }
      }

      isPlayingAudioRef.current = false;
      setIsPlayingAudio(false);
      setPlaybackTimeSec(0);
      setPlaybackDurationSec(0);
      if (!isRecordingRef.current) {
        setMeterSourceKind("idle");
      }

      const resolver = resolvePlaybackRef.current;
      resolvePlaybackRef.current = null;
      if (resolver) {
        resolver(outcome);
      }
    },
    [],
  );

  const releaseMicStream = useCallback(() => {
    pcmTapReadyRef.current = false;
    pcmCapturingRef.current = false;
    capturedPcmChunksRef.current = [];
    capturedPcmSamplesRef.current = 0;
    resetPreRoll();

    const tapNode = pcmTapNodeRef.current;
    pcmTapNodeRef.current = null;
    if (tapNode) {
      if ("port" in tapNode && tapNode.port) {
        tapNode.port.onmessage = null;
      }
      if ("onaudioprocess" in tapNode) {
        tapNode.onaudioprocess = null;
      }
      try {
        tapNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    const silentGain = silentGainRef.current;
    silentGainRef.current = null;
    if (silentGain) {
      try {
        silentGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    const hp = vadHighpassRef.current;
    vadHighpassRef.current = null;
    if (hp) {
      try {
        hp.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    const lp = vadLowpassRef.current;
    vadLowpassRef.current = null;
    if (lp) {
      try {
        lp.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    const vadAnalyser = vadAnalyserRef.current;
    vadAnalyserRef.current = null;
    if (vadAnalyser) {
      try {
        vadAnalyser.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    speechDetectorRef.current = null;
    openingMicRef.current = null;

    const src = micSourceRef.current;
    micSourceRef.current = null;
    if (src) {
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }

    const analyser = micAnalyserRef.current;
    micAnalyserRef.current = null;
    if (analyser) {
      try {
        analyser.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (meterAnalyserRef.current === analyser) {
        meterAnalyserRef.current = null;
      }
    }

    const stream = micStreamRef.current;
    micStreamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
    }
  }, [resetPreRoll]);

  const attachMicDspGraph = useCallback(
    async (stream: MediaStream): Promise<void> => {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (micStreamRef.current !== stream || ctx.state === "closed") return;

      try {
        const src = ctx.createMediaStreamSource(stream);

        // 1. Visual meter branch
        const visualAnalyser = ctx.createAnalyser();
        visualAnalyser.fftSize = 256;
        visualAnalyser.smoothingTimeConstant = 0.7;
        src.connect(visualAnalyser);

        // 2. Voice-band (300-3400 Hz) bandpass VAD branch
        const highpass = ctx.createBiquadFilter();
        highpass.type = "highpass";
        highpass.frequency.value = 300;
        highpass.Q.value = 0.7;

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.value = 3400;
        lowpass.Q.value = 0.7;

        const vadAnalyser = ctx.createAnalyser();
        vadAnalyser.fftSize = 512;
        vadAnalyser.smoothingTimeConstant = 0.45;

        src.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(vadAnalyser);

        micSourceRef.current = src;
        micAnalyserRef.current = visualAnalyser;
        vadHighpassRef.current = highpass;
        vadLowpassRef.current = lowpass;
        vadAnalyserRef.current = vadAnalyser;

        // 3. Continuous 16 kHz PCM capture tap (AudioWorklet -> ScriptProcessor fallback)
        const resampler = createStreamingResampler(ctx.sampleRate, TARGET_PCM_RATE);
        speechDetectorRef.current = createSpeechDetector(loadSileroModel, (reason) => {
          console.warn("Speech model unavailable, listening by loudness instead.", reason);
        });

        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(ctx.destination);
        silentGainRef.current = silentGain;

        let tapAttached = false;
        if (
          typeof AudioWorkletNode !== "undefined" &&
          ctx.audioWorklet &&
          typeof ctx.audioWorklet.addModule === "function"
        ) {
          try {
            if (workletLoadedCtxRef.current !== ctx) {
              const workletBlob = new Blob([PCM_WORKLET_CODE], {
                type: "application/javascript",
              });
              const workletUrl = URL.createObjectURL(workletBlob);
              try {
                await ctx.audioWorklet.addModule(workletUrl);
                workletLoadedCtxRef.current = ctx;
              } finally {
                URL.revokeObjectURL(workletUrl);
              }
            }

            if (
              micStreamRef.current !== stream ||
              audioCtxRef.current !== ctx ||
              (ctx.state as AudioContextState) === "closed"
            ) {
              return;
            }

            const workletNode = new AudioWorkletNode(
              ctx,
              PCM_WORKLET_PROCESSOR_NAME,
              {
                numberOfInputs: 1,
                numberOfOutputs: 1,
                channelCount: 1,
              },
            );
            workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
              if (event.data instanceof Float32Array) {
                handleIncomingPcmFrame(resampler.process(event.data));
              }
            };
            src.connect(workletNode);
            workletNode.connect(silentGain);
            pcmTapNodeRef.current = workletNode;
            pcmTapReadyRef.current = true;
            tapAttached = true;
          } catch {
            // Fall back cleanly to ScriptProcessorNode below
          }
        }

        if (
          !tapAttached &&
          micStreamRef.current === stream &&
          audioCtxRef.current === ctx &&
          (ctx.state as AudioContextState) !== "closed" &&
          typeof ctx.createScriptProcessor === "function"
        ) {
          const scriptNode = ctx.createScriptProcessor(2048, 1, 1);
          scriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
            const channel0 = event.inputBuffer.getChannelData(0);
            handleIncomingPcmFrame(resampler.process(channel0));
          };
          src.connect(scriptNode);
          scriptNode.connect(silentGain);
          pcmTapNodeRef.current = scriptNode;
          pcmTapReadyRef.current = true;
        }
      } catch {
        // WebAudio DSP unavailable; MediaRecorder fallback remains available
      }
    },
    [ensureAudioContext, handleIncomingPcmFrame],
  );

  const openMicStream = useCallback(async (isStillWanted: () => boolean): Promise<MediaStream> => {
    const existing = micStreamRef.current;
    if (
      existing &&
      existing.getAudioTracks().some((t) => t.readyState === "live")
    ) {
      if (!micAnalyserRef.current || !vadAnalyserRef.current) {
        await attachMicDspGraph(existing);
      } else {
        const ctx = audioCtxRef.current;
        if (ctx && ctx.state === "suspended") {
          await ctx.resume().catch(() => {});
        }
      }
      return existing;
    }

    releaseMicStream();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      throw new Error("Microphone capture is unavailable in this browser.");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    if (!isStillWanted()) {
      for (const track of stream.getTracks()) track.stop();
      throw new Error("The call ended before the microphone opened.");
    }
    micStreamRef.current = stream;

    await attachMicDspGraph(stream);
    return stream;
  }, [attachMicDspGraph, releaseMicStream]);

  /**
   * Starting a call and the hands-free loop both ask for the microphone at the same
   * moment. They must share one opening: two open microphones feed the same recording,
   * which shuffles two copies of the audio together.
   */
  const ensureMicStream = useCallback((): Promise<MediaStream> => {
    if (openingMicRef.current) return openingMicRef.current;
    const opening: Promise<MediaStream> = openMicStream(
      () => openingMicRef.current === opening,
    );
    openingMicRef.current = opening;
    const finish = () => {
      if (openingMicRef.current === opening) openingMicRef.current = null;
    };
    opening.then(finish, finish);
    return opening;
  }, [openMicStream]);

  const playBulbulAudio = useCallback(
    async (
      audioBase64: string,
      mimeType: string,
      gen: number,
      resumeAtSec?: number,
    ): Promise<"ended" | "interrupted" | "error"> => {
      if (sessionGenRef.current !== gen || !audioBase64) {
        return "error";
      }

      stopPlaybackInternal("interrupted");

      let url: string;
      try {
        const blob = decodeBase64ToBlob(audioBase64, mimeType || "audio/mpeg");
        url = URL.createObjectURL(blob);
      } catch {
        return "error";
      }

      const audio = new Audio(url);
      audio.preload = "auto";
      if (resumeAtSec) audio.currentTime = resumeAtSec;
      playingLineRef.current = { audioBase64, mimeType };
      isResumedLineRef.current = resumeAtSec !== undefined;
      audioElRef.current = audio;
      audioBlobUrlRef.current = url;
      // Keep native <audio> playback outside WebAudio so hardware AEC3 cancels speaker echo cleanly.
      meterAnalyserRef.current = null;

      return new Promise<"ended" | "interrupted" | "error">((resolve) => {
        resolvePlaybackRef.current = resolve;

        audio.onloadedmetadata = () => {
          if (audioElRef.current !== audio) return;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setPlaybackDurationSec(audio.duration);
          }
        };

        audio.ontimeupdate = () => {
          if (audioElRef.current !== audio) return;
          setPlaybackTimeSec(audio.currentTime || 0);
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setPlaybackDurationSec(audio.duration);
          }
        };

        audio.onended = () => {
          stopPlaybackInternal("ended");
        };

        audio.onerror = () => {
          stopPlaybackInternal("error");
        };

        isPlayingAudioRef.current = true;
        setIsPlayingAudio(true);
        setPlaybackTimeSec(0);
        setPlaybackDurationSec(0);
        setMeterSourceKind("speak");

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            stopPlaybackInternal("error");
          });
        }
      });
    },
    [stopPlaybackInternal],
  );

  /** Plays a line, then listens, unless the line was cut off or the call moved on. */
  const sayThenListen = useCallback(
    async (line: SpokenLine, gen: number, resumeAtSec?: number) => {
      setCallStatusSynced("speaking");
      const outcome = await playBulbulAudio(
        line.audioBase64,
        line.mimeType,
        gen,
        resumeAtSec,
      );
      if (
        sessionGenRef.current === gen &&
        outcome !== "interrupted" &&
        callStatusRef.current === "speaking" &&
        !isRecordingRef.current
      ) {
        setCallStatusSynced("listening");
      }
    },
    [playBulbulAudio, setCallStatusSynced],
  );

  const buildSessionState = useCallback((): VoiceTurnSessionState | null => {
    const { compiledJd: jd, candidate: cand, language: lang } = optionsRef.current;
    if (!jd || !cand) return null;
    return {
      compiledJd: stripRawJd(jd),
      candidate: {
        id: cand.id,
        name: cand.name,
        flags: cand.flags,
        probeQuestions: cand.probeQuestions,
        facts: cand.facts,
      },
      language: lang,
      stage: stageRef.current,
      stage2Enabled: jd.stage2Enabled,
      stage2Type: stage2TypeRef.current ?? jd.stage2Type,
      turnCount: turnCountRef.current,
      transcript: transcriptRef.current,
      callToken: callTokenRef.current,
    };
  }, []);

  const runScorecard = useCallback(
    async (
      finalTranscript: TranscriptTurn[],
      stageReached: InterviewStage,
      gen: number,
    ) => {
      const cand = optionsRef.current.candidate;
      if (!cand || scoringInFlightRef.current) return;
      scoringInFlightRef.current = true;
      releaseMicStream();
      setCallStatusSynced("scoring");
      setMicNotice(null);

      try {
        await optionsRef.current.onRequestScorecard({
          candidateId: cand.id,
          transcript: finalTranscript,
          stageReached,
          recordingId: recordingIdRef.current,
        });
      } catch (err) {
        if (sessionGenRef.current === gen) {
          setError(
            toVoiceSessionError(err, "Failed to generate scorecard. Please retry."),
          );
        }
      } finally {
        scoringInFlightRef.current = false;
        if (sessionGenRef.current === gen) {
          setCallStatusSynced("complete");
        }
      }
    },
    [releaseMicStream, setCallStatusSynced],
  );

  const handleVoiceTurnResponse = useCallback(
    async (
      res: VoiceTurnResponse,
      gen: number,
      submittedFromStage: InterviewStage,
    ) => {
      if (sessionGenRef.current !== gen) return;

      callTokenRef.current = res.callToken;
      setLastLatency(res.latency);
      optionsRef.current.onLatencyUpdate?.(res.latency);

      if (res.speaker) {
        setSessionSpeaker(res.speaker);
      }
      if (typeof res.maxTurns === "number" && res.maxTurns > 0) {
        setServerMaxTurns(res.maxTurns);
      }
      if (res.prismGate) {
        setLastPrismGate(res.prismGate);
      }

      // Empty audio short-circuit: do NOT append blank turn or increment turnCount
      if (res.emptyAudio) {
        setMicNotice("No speech heard — try again");
        await sayThenListen(
          { audioBase64: res.audioBase64, mimeType: res.audioMimeType },
          gen,
        );
        return;
      }

      setMicNotice(null);

      const nextTranscript: TranscriptTurn[] = [
        ...transcriptRef.current,
        {
          role: "candidate",
          text: res.candidateTranscript,
          stage: submittedFromStage,
          turnNumber: res.turnCount,
          ...(res.detectedLanguage ? { languageCode: res.detectedLanguage } : {}),
        },
        {
          role: "interviewer",
          text: res.interviewerText,
          stage: res.stage,
          turnNumber: res.turnCount,
        },
      ];

      transcriptRef.current = nextTranscript;
      setTranscript(nextTranscript);

      turnCountRef.current = res.turnCount;
      setTurnCount(res.turnCount);

      stageRef.current = res.stage;
      setStage(res.stage);

      stage2TypeRef.current = res.stage2Type;
      setSessionStage2Type(res.stage2Type);

      if (res.stageTransitioned) {
        setStageTransitionedEver(true);
      }

      // Pre-fire /api/scorecard in parallel while Asha's closing goodbye audio plays
      if (res.isCallComplete) {
        const cand = optionsRef.current.candidate;
        let preFiredDone = false;
        let preFiredError: unknown = null;
        let preFiredPromise: Promise<unknown> | null = null;

        if (cand && !scoringInFlightRef.current) {
          scoringInFlightRef.current = true;
          preFiredPromise = optionsRef.current
            .onRequestScorecard({
              candidateId: cand.id,
              transcript: nextTranscript,
              stageReached: res.stage,
              recordingId: recordingIdRef.current,
            })
            .catch((err: unknown) => {
              preFiredError = err;
            })
            .finally(() => {
              preFiredDone = true;
            });
        }

        setCallStatusSynced("speaking");
        await playBulbulAudio(res.audioBase64, res.audioMimeType, gen);
        if (sessionGenRef.current !== gen) {
          scoringInFlightRef.current = false;
          return;
        }

        releaseMicStream();

        if (preFiredPromise) {
          if (!preFiredDone) {
            setCallStatusSynced("scoring");
            await preFiredPromise;
          }
          scoringInFlightRef.current = false;
          if (sessionGenRef.current !== gen) return;
          if (preFiredError !== null) {
            setError(
              toVoiceSessionError(
                preFiredError,
                "Failed to generate scorecard. Please retry.",
              ),
            );
          }
          setCallStatusSynced("complete");
        } else {
          await runScorecard(nextTranscript, res.stage, gen);
        }
        return;
      }

      await sayThenListen(
        { audioBase64: res.audioBase64, mimeType: res.audioMimeType },
        gen,
      );
    },
    [playBulbulAudio, releaseMicStream, runScorecard, sayThenListen, setCallStatusSynced],
  );

  const submitPreparedAudioTurn = useCallback(
    async (audioBlob: Blob, fileName: string, gen: number) => {
      if (sessionGenRef.current !== gen) return;
      const state = buildSessionState();
      if (!state) return;

      const submittedFromStage = state.stage;
      setCallStatusSynced("processing");
      setError(null);

      try {
        const res = await voiceTurnAudioApi({
          audioBlob,
          fileName,
          state,
          byokKey: optionsRef.current.byokKey,
        });
        await handleVoiceTurnResponse(res, gen, submittedFromStage);
      } catch (err) {
        if (sessionGenRef.current !== gen) return;
        setError(
          toVoiceSessionError(err, "Voice turn failed. Check connection and retry."),
        );
        setCallStatusSynced("listening");
      }
    },
    [buildSessionState, handleVoiceTurnResponse, setCallStatusSynced],
  );

  const submitFallbackAudioTurn = useCallback(
    async (audioBlob: Blob, fileName: string, gen: number) => {
      if (sessionGenRef.current !== gen) return;
      const state = buildSessionState();
      if (!state) return;

      const submittedFromStage = state.stage;
      setCallStatusSynced("processing");
      setError(null);

      try {
        const prepared = await prepareAudioForStt(
          audioBlob,
          fileName,
          ensureAudioContext(),
        );
        if (sessionGenRef.current !== gen) return;

        const res = await voiceTurnAudioApi({
          audioBlob: prepared.blob,
          fileName: prepared.fileName,
          state,
          byokKey: optionsRef.current.byokKey,
        });
        await handleVoiceTurnResponse(res, gen, submittedFromStage);
      } catch (err) {
        if (sessionGenRef.current !== gen) return;
        setError(
          toVoiceSessionError(err, "Voice turn failed. Check connection and retry."),
        );
        setCallStatusSynced("listening");
      }
    },
    [buildSessionState, ensureAudioContext, handleVoiceTurnResponse, setCallStatusSynced],
  );

  const sendClip = useCallback(
    (pcm: Float32Array, gen: number) => {
      const wavBuffer = encodeMonoPcm16Wav(pcm, TARGET_PCM_RATE);
      const wavBlob = new Blob([wavBuffer], { type: "audio/wav" });
      void submitPreparedAudioTurn(wavBlob, `turn-${Date.now()}.wav`, gen);
    },
    [submitPreparedAudioTurn],
  );

  const finalizePcmCapture = useCallback(
    (cancel: boolean) => {
      clearRecInterval();
      if (!pcmCapturingRef.current) return;

      pcmCapturingRef.current = false;
      isRecordingRef.current = false;
      setIsRecording(false);
      setRecordingSeconds(0);
      if (!isPlayingAudioRef.current) {
        setMeterSourceKind("idle");
      }

      const chunks = capturedPcmChunksRef.current;
      const totalSamples = capturedPcmSamplesRef.current;
      const gen = captureGenRef.current;
      capturedPcmChunksRef.current = [];
      capturedPcmSamplesRef.current = 0;
      resetPreRoll();

      if (cancel || sessionGenRef.current !== gen) {
        return;
      }

      const clip = new Float32Array(totalSamples);
      let offset = 0;
      for (const chunk of chunks) {
        clip.set(chunk, offset);
        offset += chunk.length;
      }
      const echoSamples = Math.min(captureEchoRef.current, totalSamples);
      const pcm = clip.subarray(echoSamples);

      const nothingSaid = (notice: string) => {
        const cutOff = cutOffLineRef.current;
        if (cutOff) {
          setMicNotice(echoSamples > 0 ? ECHO_NOTICE : notice);
          void sayThenListen(cutOff, gen, cutOff.atSec);
          return;
        }
        setMicNotice(notice);
        setCallStatusSynced("listening");
      };

      const speech =
        speechDetectorRef.current?.findSpeech(
          captureStartRef.current + echoSamples,
          pcm.length,
        ) ?? null;
      if (speech === "none" && captureOriginRef.current === "vad") {
        nothingSaid(BACKGROUND_NOISE_NOTICE);
        return;
      }
      if (speech !== null && speech !== "none") {
        sendClip(pcm.subarray(speech.start, speech.end), gen);
        return;
      }

      // No model answer, or someone held the button on purpose: judge by loudness
      const minVoiceRms = Math.max(0.014, noiseFloorRef.current * 1.9);
      const gated = trimAndGatePcm16k(pcm, {
        sampleRate: TARGET_PCM_RATE,
        frameMs: 20,
        minDurationMs: MIN_TAP_DURATION_MS,
        minVoiceRms,
        padFrames: 5,
      });

      if (!gated.passed) {
        nothingSaid(
          gated.reason === "too_short"
            ? "Clip too short (<0.4s) — speak naturally"
            : BACKGROUND_NOISE_NOTICE,
        );
        return;
      }

      sendClip(gated.trimmed, gen);
    },
    [clearRecInterval, resetPreRoll, sayThenListen, sendClip, setCallStatusSynced],
  );

  useEffect(() => {
    onCaptureCapReachedRef.current = () => {
      setMicNotice("25s cap reached — sending turn...");
      finalizePcmCapture(false);
    };
  }, [finalizePcmCapture]);

  const stopRecorderInternal = useCallback(
    (cancel: boolean) => {
      clearRecInterval();
      if (startingRecRef.current) {
        pendingStopRef.current = true;
        if (cancel) {
          recCancelledRef.current = true;
        }
      }

      if (pcmCapturingRef.current) {
        finalizePcmCapture(cancel);
        return;
      }

      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recCancelledRef.current = cancel;
        try {
          recorder.stop();
        } catch {
          recorderRef.current = null;
          isRecordingRef.current = false;
          setIsRecording(false);
          setRecordingSeconds(0);
          if (!isPlayingAudioRef.current) {
            setMeterSourceKind("idle");
          }
        }
      } else if (cancel) {
        recorderRef.current = null;
        chunksRef.current = [];
        isRecordingRef.current = false;
        setIsRecording(false);
        setRecordingSeconds(0);
        if (!isPlayingAudioRef.current) {
          setMeterSourceKind("idle");
        }
      }
    },
    [clearRecInterval, finalizePcmCapture],
  );

  const teardownImperative = useCallback(
    (closeContext: boolean) => {
      sessionGenRef.current += 1;
      scoringInFlightRef.current = false;
      clearBargeTimer();
      stopRecorderInternal(true);
      stopPlaybackInternal("interrupted");
      releaseMicStream();
      meterAnalyserRef.current = null;

      callStatusRef.current = "idle";
      isRecordingRef.current = false;
      stageRef.current = 1;
      stage2TypeRef.current = null;
      turnCountRef.current = 0;
      callTokenRef.current = undefined;
      recordingIdRef.current = undefined;
      transcriptRef.current = [];
      startingRecRef.current = false;
      pendingStopRef.current = false;
      noiseFloorRef.current = VAD_INITIAL_NOISE_FLOOR;
      playbackStoppedAtRef.current = 0;
      echoMeterRef.current = createEchoMeter();

      if (closeContext) {
        const ctx = audioCtxRef.current;
        audioCtxRef.current = null;
        workletLoadedCtxRef.current = null;
        if (ctx && ctx.state !== "closed") {
          void ctx.close().catch(() => {});
        }
      }
    },
    [clearBargeTimer, releaseMicStream, stopPlaybackInternal, stopRecorderInternal],
  );

  useEffect(() => {
    let cancelled = false;
    isRecordingEnabledApi()
      .then((enabled) => {
        if (!cancelled) setCallAudioAvailable(enabled);
      })
      .catch(() => {
        // Could not ask the server: calls still work, they are just not recorded
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Imperative cleanup when candidate switches
  useEffect(() => {
    if (prevEffectCandidateIdRef.current !== currentCandidateId) {
      prevEffectCandidateIdRef.current = currentCandidateId;
      teardownImperative(false);
    }
  }, [currentCandidateId, teardownImperative]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      teardownImperative(true);
    };
  }, [teardownImperative]);

  const beginCapture = useCallback(
    async (origin: "vad" | "manual") => {
      const status = callStatusRef.current;
      if (status !== "listening" && status !== "speaking") return;
      if (isRecordingRef.current || startingRecRef.current) return;

      const gen = sessionGenRef.current;

      // Instant <50ms barge-in if Asha is currently speaking
      const wasSpeaking = status === "speaking" || isPlayingAudioRef.current;
      const talkedOver = wasSpeaking && origin === "vad";
      cutOffLineRef.current =
        talkedOver && playingLineRef.current && audioElRef.current
          ? {
              ...playingLineRef.current,
              atSec: Math.max(0, audioElRef.current.currentTime - RESUME_REWIND_SEC),
            }
          : null;
      if (wasSpeaking) {
        stopPlaybackInternal("interrupted");
        triggerBargeInFlash();
        setCallStatusSynced("listening");
      }

      captureOriginRef.current = origin;
      startingRecRef.current = true;
      pendingStopRef.current = false;
      recCancelledRef.current = false;
      setError(null);
      setMicNotice(null);

      let stream: MediaStream;
      try {
        stream = await ensureMicStream();
      } catch (err) {
        startingRecRef.current = false;
        if (sessionGenRef.current !== gen) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Microphone access denied. Allow mic permission or use the text reply box below.";
        setMicNotice(msg);
        setCallStatusSynced("listening");
        return;
      }

      startingRecRef.current = false;
      if (sessionGenRef.current !== gen) return;

      // User released manual PTT before getUserMedia resolved
      if (pendingStopRef.current) {
        pendingStopRef.current = false;
        if (!recCancelledRef.current) {
          setMicNotice("Hold >0.4s to speak");
        }
        return;
      }

      // Primary Path: Continuous 16 kHz PCM Ring Buffer + 500ms Pre-Roll -> Direct WAV
      if (pcmTapReadyRef.current) {
        const preRoll = snapshotPreRoll();
        resetPreRoll();
        capturedPcmChunksRef.current = preRoll.length > 0 ? [preRoll] : [];
        capturedPcmSamplesRef.current = preRoll.length;
        captureStartRef.current =
          (speechDetectorRef.current?.position() ?? 0) - preRoll.length;
        captureGenRef.current = gen;
        recStartedAtRef.current = performance.now();
        captureEchoRef.current = echoSamplesInClip({
          startedAt:
            recStartedAtRef.current - (preRoll.length / TARGET_PCM_RATE) * 1000,
          ashaStoppedAt: playbackStoppedAtRef.current,
          echoTailMs: getEchoTailMs(),
          echoLevel: echoMeterRef.current.level(),
          talkedOver,
        });
        pcmCapturingRef.current = true;

        isRecordingRef.current = true;
        setIsRecording(true);
        setRecordingSeconds(0);
        if (micAnalyserRef.current) {
          meterAnalyserRef.current = micAnalyserRef.current;
        }
        setMeterSourceKind("mic");

        clearRecInterval();
        recIntervalRef.current = window.setInterval(() => {
          const elapsedMs = performance.now() - recStartedAtRef.current;
          const secs = Math.min(MAX_RECORD_SECONDS, Math.floor(elapsedMs / 1000));
          setRecordingSeconds(secs);
          if (elapsedMs >= MAX_RECORD_SECONDS * 1000) {
            setMicNotice("25s cap reached — sending turn...");
            finalizePcmCapture(false);
          }
        }, 250);
        return;
      }

      // Exotic Browser Fallback: MediaRecorder when WebAudio AudioContext is unavailable
      if (typeof MediaRecorder === "undefined") {
        setMicNotice(
          "Audio recording is unsupported in this browser. Use text reply below.",
        );
        return;
      }

      const { mimeType, extension } = negotiateRecorderMime();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch {
        try {
          recorder = new MediaRecorder(stream);
        } catch {
          setMicNotice(
            "Could not initialize microphone recorder. Use text reply below.",
          );
          return;
        }
      }

      chunksRef.current = [];
      recStartedAtRef.current = performance.now();
      recorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearRecInterval();
        recorderRef.current = null;
        isRecordingRef.current = false;
        setIsRecording(false);
        setRecordingSeconds(0);
        setMeterSourceKind("idle");
        setMicNotice("Microphone recording error — try again.");
      };

      recorder.onstop = () => {
        clearRecInterval();
        const elapsedMs = performance.now() - recStartedAtRef.current;
        const recordedChunks = chunksRef.current;
        const wasCancelled = recCancelledRef.current;
        const finalMime = recorder.mimeType || mimeType || "audio/webm";

        chunksRef.current = [];
        recorderRef.current = null;
        isRecordingRef.current = false;
        setIsRecording(false);
        setRecordingSeconds(0);
        if (!isPlayingAudioRef.current) {
          setMeterSourceKind("idle");
        }

        if (wasCancelled || sessionGenRef.current !== gen) {
          return;
        }

        const blob = new Blob(recordedChunks, { type: finalMime });
        if (elapsedMs < MIN_TAP_DURATION_MS || blob.size < MIN_AUDIO_BLOB_BYTES) {
          setMicNotice("Hold >0.4s to speak");
          setCallStatusSynced("listening");
          return;
        }

        const fileName = `turn-${Date.now()}.${extension}`;
        void submitFallbackAudioTurn(blob, fileName, gen);
      };

      try {
        recorder.start(250);
      } catch {
        recorderRef.current = null;
        setMicNotice("Could not start recording. Please retry.");
        return;
      }

      isRecordingRef.current = true;
      setIsRecording(true);
      setRecordingSeconds(0);
      if (micAnalyserRef.current) {
        meterAnalyserRef.current = micAnalyserRef.current;
      }
      setMeterSourceKind("mic");

      clearRecInterval();
      recIntervalRef.current = window.setInterval(() => {
        const elapsedMs = performance.now() - recStartedAtRef.current;
        const secs = Math.min(MAX_RECORD_SECONDS, Math.floor(elapsedMs / 1000));
        setRecordingSeconds(secs);
        if (elapsedMs >= MAX_RECORD_SECONDS * 1000) {
          setMicNotice("25s cap reached — sending turn...");
          stopRecorderInternal(false);
        }
      }, 250);
    },
    [
      clearRecInterval,
      ensureMicStream,
      finalizePcmCapture,
      getEchoTailMs,
      resetPreRoll,
      setCallStatusSynced,
      snapshotPreRoll,
      stopPlaybackInternal,
      stopRecorderInternal,
      submitFallbackAudioTurn,
      triggerBargeInFlash,
    ],
  );

  const startCall = useCallback(async () => {
    const { compiledJd: jd, candidate: cand, byokKey: key } = optionsRef.current;
    if (!jd || !cand) return;

    teardownImperative(false);
    const gen = sessionGenRef.current;

    // Reset React state for fresh call
    setError(null);
    setMicNotice(null);
    setBargeInFlash(false);
    setStage(1);
    setStageTransitionedEver(false);
    setSessionStage2Type(jd.stage2Type);
    stage2TypeRef.current = jd.stage2Type;
    setTurnCount(0);
    setTranscript([]);
    setIsCallRecorded(false);
    setLastPrismGate(null);
    setLastLatency(undefined);
    setCallStatusSynced("starting");

    // Unlock AudioContext & warm mic + PCM ring buffer inside Start Call user gesture
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    if (recordingModeRef.current === "vad") {
      try {
        await ensureMicStream();
      } catch {
        if (sessionGenRef.current !== gen) return;
        recordingModeRef.current = "ptt";
        setRecordingModeState("ptt");
        setMicNotice(
          "Mic permission blocked — switched to Tap to Speak or text fallback.",
        );
      }
      if (sessionGenRef.current !== gen) return;
    }

    const initialState: VoiceTurnSessionState = {
      compiledJd: stripRawJd(jd),
      candidate: {
        id: cand.id,
        name: cand.name,
        flags: cand.flags,
        probeQuestions: cand.probeQuestions,
        facts: cand.facts,
      },
      language: optionsRef.current.language,
      stage: 1,
      stage2Enabled: jd.stage2Enabled,
      stage2Type: jd.stage2Type,
      turnCount: 0,
      transcript: [],
      recordCall: callAudioAvailable && keepCallAudio,
    };

    try {
      const res = await voiceTurnStartApi(initialState, key);
      if (sessionGenRef.current !== gen) return;

      callTokenRef.current = res.callToken;
      recordingIdRef.current = res.recordingId;
      setIsCallRecorded(Boolean(res.recordingId));
      setLastLatency(res.latency);
      optionsRef.current.onLatencyUpdate?.(res.latency);

      if (res.speaker) {
        setSessionSpeaker(res.speaker);
      }
      if (typeof res.maxTurns === "number" && res.maxTurns > 0) {
        setServerMaxTurns(res.maxTurns);
      }

      stageRef.current = 1;
      stage2TypeRef.current = res.stage2Type;
      setSessionStage2Type(res.stage2Type);

      const openingTranscript: TranscriptTurn[] = [
        {
          role: "interviewer",
          text: res.interviewerText,
          stage: 1,
          turnNumber: 0,
        },
      ];
      transcriptRef.current = openingTranscript;
      setTranscript(openingTranscript);

      await sayThenListen(
        { audioBase64: res.audioBase64, mimeType: res.audioMimeType },
        gen,
      );
    } catch (err) {
      if (sessionGenRef.current !== gen) return;
      setError(
        toVoiceSessionError(err, "Could not start voice screen. Please retry."),
      );
      setCallStatusSynced("idle");
    }
  }, [
    callAudioAvailable,
    ensureAudioContext,
    ensureMicStream,
    keepCallAudio,
    sayThenListen,
    setCallStatusSynced,
    teardownImperative,
  ]);

  const bargeInStop = useCallback(() => {
    if (isPlayingAudioRef.current || callStatusRef.current === "speaking") {
      stopPlaybackInternal("interrupted");
      triggerBargeInFlash();
      setCallStatusSynced("listening");
    }
  }, [setCallStatusSynced, stopPlaybackInternal, triggerBargeInFlash]);

  const startRecording = useCallback(async () => {
    await beginCapture("manual");
  }, [beginCapture]);

  const stopRecording = useCallback(() => {
    stopRecorderInternal(false);
  }, [stopRecorderInternal]);

  const sendTextReply = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const status = callStatusRef.current;
      if (status !== "listening" && status !== "speaking") return;

      if (isRecordingRef.current || startingRecRef.current) {
        stopRecorderInternal(true);
      }

      if (status === "speaking" || isPlayingAudioRef.current) {
        stopPlaybackInternal("interrupted");
        triggerBargeInFlash();
      }

      const state = buildSessionState();
      if (!state) return;

      const gen = sessionGenRef.current;
      const submittedFromStage = state.stage;

      setCallStatusSynced("processing");
      setError(null);
      setMicNotice(null);

      try {
        const res = await voiceTurnTextApi({
          candidateText: trimmed,
          state,
          byokKey: optionsRef.current.byokKey,
        });
        await handleVoiceTurnResponse(res, gen, submittedFromStage);
      } catch (err) {
        if (sessionGenRef.current !== gen) return;
        setError(
          toVoiceSessionError(err, "Failed to send reply. Check connection and retry."),
        );
        setCallStatusSynced("listening");
      }
    },
    [
      buildSessionState,
      handleVoiceTurnResponse,
      setCallStatusSynced,
      stopPlaybackInternal,
      stopRecorderInternal,
      triggerBargeInFlash,
    ],
  );

  const endAndScore = useCallback(async () => {
    const status = callStatusRef.current;
    if (status === "idle" || status === "scoring" || status === "complete") {
      return;
    }
    if (!optionsRef.current.candidate) return;

    // If scorecard was already pre-fired during closing audio, just stop playback cleanly
    if (scoringInFlightRef.current) {
      stopPlaybackInternal("interrupted");
      return;
    }

    const finalTranscript = transcriptRef.current;
    const stageReached = stageRef.current;

    // Cancel any active playback/recording and invalidate in-flight voice-turn requests
    sessionGenRef.current += 1;
    const gen = sessionGenRef.current;
    stopRecorderInternal(true);
    stopPlaybackInternal("interrupted");
    clearBargeTimer();
    setBargeInFlash(false);

    await runScorecard(finalTranscript, stageReached, gen);
  }, [clearBargeTimer, runScorecard, stopPlaybackInternal, stopRecorderInternal]);

  const resetSession = useCallback(() => {
    teardownImperative(false);
    setCallStatus("idle");
    setIsRecording(false);
    setRecordingSeconds(0);
    setBargeInFlash(false);
    setStage(1);
    setStageTransitionedEver(false);
    setSessionStage2Type(null);
    setTurnCount(0);
    setServerMaxTurns(null);
    setTranscript([]);
    setIsCallRecorded(false);
    setLastPrismGate(null);
    setLastLatency(undefined);
    setSessionSpeaker(null);
    setPlaybackTimeSec(0);
    setPlaybackDurationSec(0);
    setIsPlayingAudio(false);
    setError(null);
    setMicNotice(null);
    setMeterSourceKind("idle");
  }, [teardownImperative]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const setRecordingMode = useCallback((mode: RecordingMode) => {
    recordingModeRef.current = mode;
    setRecordingModeState(mode);
    if (mode === "ptt") {
      setMicNotice((prev) => (prev === NOISY_ROOM_NOTICE ? null : prev));
    }
  }, []);

  // Single stable hands-free listening loop for the duration of an active call
  // (no teardown/re-init race across speaking <-> listening transitions)
  const vadLoopActive =
    recordingMode === "vad" &&
    callStatus !== "idle" &&
    callStatus !== "complete" &&
    callStatus !== "scoring";

  useEffect(() => {
    if (!vadLoopActive) {
      return;
    }

    let cancelled = false;
    let intervalId: number | null = null;
    let listenSpeechTicks = 0;
    let bargeSpeechTicks = 0;
    let noisyFloorTicks = 0;
    let quietFloorTicks = 0;
    let noisyNoticeShown = false;
    let vadRecStartMs = 0;
    let vadLastSpeechMs = 0;
    let wasVadRecording = false;
    let timeDomainBuf: Float32Array<ArrayBuffer> | null = null;

    void (async () => {
      try {
        await ensureMicStream();
      } catch {
        if (!cancelled) {
          recordingModeRef.current = "ptt";
          setRecordingModeState("ptt");
          setMicNotice(
            "Hands-Free needs microphone permission — switched to Tap to Speak.",
          );
        }
        return;
      }

      if (cancelled) return;

      intervalId = window.setInterval(() => {
        if (cancelled) return;
        const activeAnalyser = vadAnalyserRef.current ?? micAnalyserRef.current;
        if (!activeAnalyser) return;

        if (!timeDomainBuf || timeDomainBuf.length !== activeAnalyser.fftSize) {
          timeDomainBuf = new Float32Array(activeAnalyser.fftSize);
        }

        activeAnalyser.getFloatTimeDomainData(timeDomainBuf);
        let sumSq = 0;
        for (let i = 0; i < timeDomainBuf.length; i += 1) {
          const sample = timeDomainBuf[i];
          sumSq += sample * sample;
        }
        const rms = Math.sqrt(sumSq / timeDomainBuf.length);
        const now = performance.now();
        const status = callStatusRef.current;
        const recording = isRecordingRef.current;
        const heard = {
          rms,
          noiseFloor: noiseFloorRef.current,
          speechChance: speechDetectorRef.current?.speechChance() ?? null,
        };

        if (recording) {
          listenSpeechTicks = 0;
          bargeSpeechTicks = 0;
          noisyFloorTicks = 0;
          quietFloorTicks = 0;
          noisyNoticeShown = false;

          // Never let VAD silence timeout cut off a manual PTT/Spacebar hold
          if (captureOriginRef.current !== "vad") {
            wasVadRecording = false;
            return;
          }

          if (!wasVadRecording) {
            wasVadRecording = true;
            vadRecStartMs = recStartedAtRef.current || now;
            vadLastSpeechMs = now;
          }

          if (stillSpeaking(heard)) {
            vadLastSpeechMs = now;
          }

          const speechElapsed = now - vadRecStartMs;
          const silenceElapsed = now - vadLastSpeechMs;
          if (
            speechElapsed >= VAD_MIN_SPEECH_MS &&
            silenceElapsed >= VAD_SILENCE_HOLD_MS
          ) {
            wasVadRecording = false;
            stopRecorderInternal(false);
          }
          return;
        }

        wasVadRecording = false;

        if (status === "listening") {
          bargeSpeechTicks = 0;

          // Post-playback cooldown to prevent speaker echo tail false triggers
          if (now - playbackStoppedAtRef.current < getEchoTailMs()) {
            listenSpeechTicks = 0;
            return;
          }

          // Smoothly adapt ambient noise floor EMA (clamped [0.004, 0.045])
          const prevFloor = noiseFloorRef.current;
          const someoneTalking = (heard.speechChance ?? 0) >= 0.5;
          const alpha = someoneTalking ? 0 : rms <= prevFloor * 1.5 ? 0.06 : 0.012;
          const adapted = prevFloor + alpha * (rms - prevFloor);
          const floor = Math.max(
            VAD_NOISE_FLOOR_MIN,
            Math.min(VAD_NOISE_FLOOR_MAX, adapted),
          );
          noiseFloorRef.current = floor;

          // Debounced noisy-room hint (hysteresis prevents flicker near 0.032)
          if (floor >= VAD_NOISY_ROOM_THRESHOLD) {
            noisyFloorTicks += 1;
            quietFloorTicks = 0;
            if (!noisyNoticeShown && noisyFloorTicks >= VAD_NOISY_ROOM_TICKS) {
              noisyNoticeShown = true;
              setMicNotice((prev) =>
                prev && prev !== NOISY_ROOM_NOTICE ? prev : NOISY_ROOM_NOTICE,
              );
            }
          } else if (floor <= VAD_NOISY_ROOM_CLEAR_THRESHOLD) {
            noisyFloorTicks = 0;
            if (noisyNoticeShown) {
              quietFloorTicks += 1;
              if (quietFloorTicks >= VAD_QUIET_ROOM_TICKS) {
                noisyNoticeShown = false;
                quietFloorTicks = 0;
                setMicNotice((prev) =>
                  prev === NOISY_ROOM_NOTICE ? null : prev,
                );
              }
            }
          } else {
            noisyFloorTicks = Math.max(0, noisyFloorTicks - 1);
            quietFloorTicks = 0;
          }

          if (soundsLikeSpeech({ ...heard, noiseFloor: floor })) {
            listenSpeechTicks += 1;
            if (listenSpeechTicks >= VAD_LISTEN_CONSECUTIVE_TICKS) {
              listenSpeechTicks = 0;
              void beginCapture("vad");
            }
          } else {
            listenSpeechTicks = 0;
          }
          return;
        }

        if (status === "speaking") {
          listenSpeechTicks = 0;

          // Disable Turn-0 auto-barge so speaker echo never cuts off Asha's opening greeting.
          // Same for a line that echo already cut off once, or it could go on forever.
          const canCutIn = turnCountRef.current >= 1 && !isResumedLineRef.current;
          if (isPlayingAudioRef.current) {
            echoMeterRef.current.hear(heard, !canCutIn);
          }
          if (!canCutIn) {
            bargeSpeechTicks = 0;
            return;
          }

          if (isTalkingOver(heard, echoMeterRef.current.level())) {
            bargeSpeechTicks += 1;
            if (bargeSpeechTicks >= VAD_BARGE_CONSECUTIVE_TICKS) {
              bargeSpeechTicks = 0;
              void beginCapture("vad");
            }
          } else {
            bargeSpeechTicks = 0;
          }
          return;
        }

        listenSpeechTicks = 0;
        bargeSpeechTicks = 0;
      }, VAD_TICK_MS);
    })();

    return () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [beginCapture, ensureMicStream, getEchoTailMs, stopRecorderInternal, vadLoopActive]);

  const maxTurns =
    serverMaxTurns ??
    (byokKey.trim().length > 0 ? BYOK_MAX_TURNS : DEMO_MAX_TURNS);

  const stage2Type: Stage2Type =
    sessionStage2Type ?? compiledJd?.stage2Type ?? "roleplay";

  const activeSpeaker =
    sessionSpeaker ??
    LANGUAGE_PRESETS[language]?.speaker ??
    "ritu_hi_customer_warm";

  let deckState: DeckVoiceState = "IDLE";
  if (isRecording) {
    deckState = "MIC";
  } else if (bargeInFlash && callStatus === "listening") {
    deckState = "BARGE";
  } else if (
    callStatus === "starting" ||
    callStatus === "processing" ||
    callStatus === "scoring"
  ) {
    deckState = "PRISM";
  } else if (callStatus === "speaking" || isPlayingAudio) {
    deckState = "SPEAK";
  }

  return {
    callStatus,
    deckState,
    recordingMode,
    isRecording,
    recordingSeconds,
    maxRecordSeconds: MAX_RECORD_SECONDS,
    bargeInFlash,
    stage,
    stageTransitionedEver,
    stage2Type,
    turnCount,
    maxTurns,
    transcript,
    lastPrismGate,
    lastLatency,
    activeSpeaker,
    playbackTimeSec,
    playbackDurationSec,
    isPlayingAudio,
    error,
    micNotice,
    meterAnalyserRef,
    meterSourceKind,
    callAudioAvailable,
    keepCallAudio,
    isCallRecorded,
    setKeepCallAudio,
    setRecordingMode,
    startCall,
    startRecording,
    stopRecording,
    sendTextReply,
    bargeInStop,
    endAndScore,
    resetSession,
    clearError,
  };
}
