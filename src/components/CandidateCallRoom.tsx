"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Hand,
  Mic,
  PhoneOff,
  Play,
  Send,
  Square,
} from "lucide-react";
import type { CandidateRecord, CompiledJD, LanguageMode } from "@/lib/types";
import type { UseVoiceSessionReturn } from "@/hooks/useVoiceSession";
import { AshaSpeakingBars, VoiceOrb } from "@/components/VoiceOrb";
import {
  LanguagePicker,
  getDisplayLanguageName,
} from "@/components/LanguagePicker";

export interface CandidateCallRoomProps {
  candidate: CandidateRecord | null;
  compiledJd: CompiledJD | null;
  language: LanguageMode;
  onLanguageChange: (lang: LanguageMode) => void;
  session: UseVoiceSessionReturn;
  isDirectCandidateLink: boolean;
  onExitToRecruiter: () => void;
  onViewRecruiterScorecard: () => void;
  isSampleRole?: boolean;
}

const SAMPLE_AUDIO_SRC = "/audio/parakh-intro-smoke.wav";

const BUSY_LINE_FALLBACK =
  "The call line is momentarily busy. Please wait a few seconds and tap Try Again.";

const MIC_ACCESS_FALLBACK =
  "Please allow microphone access in your browser, or use the typing option below.";

const SENSITIVE_ERROR_PATTERN =
  /byok|api[\s_-]*key|x-sarvam-key|sarvam|rate[\s_-]*limit|quota|turn[\s_-]*limit|upstream|http[\s/:]*\d{3}|\b(400|401|403|404|408|429|500|502|503|504)\b|unauthorized|forbidden|token|bulbul|saaras|prism|mayura|105b|doc[\s_-]*ai|internal[\s_-]*error|server[\s_-]*error|missing[\s_-]*.*key|invalid[\s_-]*.*key|timeout|failed to fetch|networkerror/i;

const MIC_PERMISSION_PATTERN =
  /microphone|mic permission|notallowederror|notfounderror|audio device|allow mic/i;

/**
 * Strict 0-leak sanitizer for candidate-facing error copy.
 * Guarantees no BYOK, API key, vendor, rate-limit, or HTTP status string ever
 * leaks to an applicant.
 */
export function sanitizeCandidateError(message: string): string {
  const trimmed = message.trim();
  if (!trimmed) return BUSY_LINE_FALLBACK;
  if (SENSITIVE_ERROR_PATTERN.test(trimmed)) {
    return BUSY_LINE_FALLBACK;
  }
  if (MIC_PERMISSION_PATTERN.test(trimmed)) {
    return MIC_ACCESS_FALLBACK;
  }
  return BUSY_LINE_FALLBACK;
}

function sanitizeCandidateMicNotice(notice: string | null): string | null {
  if (!notice) return null;
  const trimmed = notice.trim();
  if (!trimmed) return null;
  if (SENSITIVE_ERROR_PATTERN.test(trimmed)) return null;
  return trimmed
    .replace(/\bAuto-VAD\b/gi, "Hands-Free")
    .replace(/\bPush-to-Talk\b/gi, "Tap to Speak");
}

/**
 * Rewrites 3rd-person recruiter Stage 2 instructions into warm 2nd-person
 * candidate copy so applicants never see internal prompt phrasing.
 */
export function formatCandidateStage2Brief(brief: string): string {
  const trimmed = brief.trim();
  if (!trimmed) {
    return "Asha will walk you through a short real-world conversation for this role.";
  }

  return trimmed
    .replace(/\bThe candidate plays\b/g, "You play")
    .replace(/\bthe candidate plays\b/g, "you play")
    .replace(/\bThe candidate acts as\b/g, "You act as")
    .replace(/\bthe candidate acts as\b/g, "you act as")
    .replace(/\bThe candidate is\b/g, "You are")
    .replace(/\bthe candidate is\b/g, "you are")
    .replace(/\bThe candidate must\b/g, "You will")
    .replace(/\bthe candidate must\b/g, "you will")
    .replace(/\bThe candidate should\b/g, "You should")
    .replace(/\bthe candidate should\b/g, "you should")
    .replace(/\bThe candidate's\b/g, "Your")
    .replace(/\bthe candidate's\b/g, "your")
    .replace(/\bCandidate's\b/g, "Your")
    .replace(/\bcandidate's\b/g, "your")
    .replace(/\bThe candidate\b/g, "You")
    .replace(/\bthe candidate\b/g, "you")
    .replace(/\bThe applicant\b/g, "You")
    .replace(/\bthe applicant\b/g, "you")
    .replace(/\bthe counterpart is\b/gi, "Asha plays");
}

function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getCandidateFirstName(candidate: CandidateRecord | null): string {
  const raw = candidate?.name?.trim();
  if (!raw) return "";
  return raw.split(/\s+/)[0] ?? "";
}

function getCalmStatusLine(session: UseVoiceSessionReturn): string {
  if (session.callStatus === "starting") return "Connecting with Asha…";
  if (session.callStatus === "scoring") return "Wrapping up your conversation…";
  if (session.deckState === "BARGE") return "Listening to you…";
  if (session.callStatus === "speaking") return "Asha is speaking";
  if (session.callStatus === "processing") return "Thinking…";
  if (session.callStatus === "listening") {
    if (session.isRecording) return "Listening — speak naturally";
    return session.recordingMode === "ptt"
      ? "Tap below when you're ready to speak"
      : "Listening — speak naturally";
  }
  return "Ready to begin";
}

function CandidateBrandMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      className="w-5 h-5 shrink-0"
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="6" fill="#C25934" />
      <rect x="4.75" y="10" width="2" height="4" rx="1" fill="#FAF6F0" />
      <rect x="8.25" y="7" width="2" height="10" rx="1" fill="#FAF6F0" />
      <rect x="11.75" y="5" width="2" height="14" rx="1" fill="#FFFFFF" />
      <rect x="15.25" y="8" width="2" height="8" rx="1" fill="#FAF6F0" />
      <rect x="18.75" y="10.25" width="1.75" height="3.5" rx="0.875" fill="#F6D8B8" />
    </svg>
  );
}

export function CandidateCallRoom({
  candidate,
  compiledJd,
  language,
  onLanguageChange,
  session,
  isDirectCandidateLink,
  onExitToRecruiter,
  onViewRecruiterScorecard,
  isSampleRole = false,
}: CandidateCallRoomProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const captionsEndRef = useRef<HTMLDivElement | null>(null);

  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showTyping, setShowTyping] = useState(false);
  const [typedReply, setTypedReply] = useState("");

  const isCallActive =
    session.callStatus !== "idle" && session.callStatus !== "complete";
  const isHindiSelected = language === "hinglish" || language === "hi-IN";
  const firstName = getCandidateFirstName(candidate);
  const roleTitle = compiledJd?.roleTitle?.trim() || "Voice Interview";
  const displayLanguage = getDisplayLanguageName(language);
  const safeMicNotice = sanitizeCandidateMicNotice(session.micNotice);
  const sanitizedError = session.error
    ? sanitizeCandidateError(session.error.message)
    : null;

  const stopSampleAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
    audioRef.current = null;
    setIsPlayingSample(false);
  }, []);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Calm component-local elapsed call timer (never a countdown)
  useEffect(() => {
    if (!isCallActive) return;
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 500);
    return () => {
      window.clearInterval(id);
    };
  }, [isCallActive]);

  // Keep live captions scrolled to the latest message
  useEffect(() => {
    if (session.transcript.length === 0) return;
    captionsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.transcript.length]);

  const handleToggleSampleAudio = useCallback(() => {
    if (isPlayingSample) {
      stopSampleAudio();
      return;
    }

    stopSampleAudio();
    const audio = new Audio(SAMPLE_AUDIO_SRC);
    audioRef.current = audio;

    audio.onended = () => {
      audioRef.current = null;
      setIsPlayingSample(false);
    };
    audio.onerror = () => {
      audioRef.current = null;
      setIsPlayingSample(false);
    };

    setIsPlayingSample(true);
    void audio.play().catch(() => {
      audioRef.current = null;
      setIsPlayingSample(false);
    });
  }, [isPlayingSample, stopSampleAudio]);

  const handleStartCall = useCallback(() => {
    stopSampleAudio();
    session.clearError();
    setElapsedSec(0);
    setShowTyping(false);
    setTypedReply("");
    void session.startCall();
  }, [session, stopSampleAudio]);

  const handlePracticeAgain = useCallback(() => {
    stopSampleAudio();
    setElapsedSec(0);
    setShowTyping(false);
    setTypedReply("");
    session.resetSession();
  }, [session, stopSampleAudio]);

  const handleExitToRecruiter = useCallback(() => {
    stopSampleAudio();
    onExitToRecruiter();
  }, [onExitToRecruiter, stopSampleAudio]);

  const handleViewRecruiterScorecard = useCallback(() => {
    stopSampleAudio();
    onViewRecruiterScorecard();
  }, [onViewRecruiterScorecard, stopSampleAudio]);

  const handleSendTypedReply = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = typedReply.trim();
      if (!trimmed) return;
      if (
        session.callStatus === "starting" ||
        session.callStatus === "processing" ||
        session.callStatus === "scoring"
      ) {
        return;
      }
      setTypedReply("");
      void session.sendTextReply(trimmed);
    },
    [session, typedReply],
  );

  const handleRetryError = useCallback(() => {
    session.clearError();
    if (session.callStatus === "idle") {
      handleStartCall();
    }
  }, [handleStartCall, session]);

  const canStartCall = Boolean(candidate && compiledJd);
  const endCallDisabled =
    session.callStatus === "starting" || session.callStatus === "scoring";
  const typingDisabled =
    session.callStatus === "starting" ||
    session.callStatus === "processing" ||
    session.callStatus === "scoring";

  return (
    <div
      className={`min-h-screen bg-[#FAF6F0] text-[#1C1917] overflow-x-clip ${
        isDirectCandidateLink ? "" : "pb-16"
      }`}
    >
      <main className="max-w-xl mx-auto px-4 py-8 sm:py-12 space-y-5">
        {/* Subtle Brand & Role Header (Not a recruiter bar) */}
        <header className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center">
            <CandidateBrandMark />
            <span className="font-display text-base font-bold tracking-[-0.02em] text-[#1C1917] ml-2 leading-none">
              Parakh
            </span>
            <span
              lang="hi"
              className="text-[#9E4220] text-xs font-medium ml-1.5 tracking-normal leading-relaxed"
            >
              परख
            </span>
          </div>

          <p className="text-xs sm:text-sm font-medium text-[#57534E] tracking-normal leading-relaxed">
            {roleTitle}
            {isSampleRole ? (
              <span className="text-[#78716C]"> · CloudBreeze</span>
            ) : null}
          </p>
        </header>

        {/* STEP A: Warm Welcome & Comfort Pre-Flight */}
        {session.callStatus === "idle" && (
          <section className="bg-white rounded-2xl border border-[#E7DDD1] p-6 sm:p-8 shadow-[var(--shadow-card)] space-y-6">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-[#1C1917]">
                {firstName ? `Hi ${firstName}, welcome!` : "Welcome!"}
              </h1>
              <p className="text-sm text-[#57534E] leading-relaxed">
                You&rsquo;re invited to a quick voice conversation for the{" "}
                <span className="font-medium text-[#1C1917]">{roleTitle}</span>{" "}
                role.
              </p>
            </div>

            {/* Fair-Chance Reassurance Box */}
            <div className="rounded-xl bg-[#FEF7E7] border border-[#F6DC9E] p-4 text-sm text-[#78350F] leading-relaxed">
              No trick tests and no keyword rejections. Just a relaxed ~3-minute
              voice chat with Asha in the language you&rsquo;re most comfortable
              speaking.
            </div>

            {/* Preferred Language Picker */}
            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-[#1C1917]">
                Choose your preferred language
              </p>
              <LanguagePicker
                language={language}
                onChange={onLanguageChange}
                variant="candidate"
              />
              {isHindiSelected && (
                <p className="text-xs text-[#57534E] leading-relaxed">
                  Mix Hindi &amp; English naturally — Asha understands both.
                </p>
              )}
            </div>

            {/* Sanitized Error Banner (if startCall failed and returned to idle) */}
            {sanitizedError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDF0F0] border border-[#F5C2C2] px-4 py-3 text-sm text-[#9B2C2C] flex flex-wrap items-center justify-between gap-3"
              >
                <span className="leading-relaxed">{sanitizedError}</span>
                <button
                  type="button"
                  onClick={handleRetryError}
                  className="rounded-full bg-white hover:bg-[#FAF6F0] border border-[#F5C2C2] px-3.5 py-1.5 text-xs font-semibold text-[#9B2C2C] transition-colors cursor-pointer shrink-0"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* Action Stack */}
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleStartCall}
                disabled={!canStartCall}
                className="w-full py-3.5 px-6 rounded-full bg-[#C25934] hover:bg-[#A64726] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-base shadow-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Mic className="w-4 h-4 shrink-0" />
                Start Voice Call
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleToggleSampleAudio}
                  aria-pressed={isPlayingSample}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
                >
                  {isPlayingSample ? (
                    <>
                      <Square className="w-3 h-3 fill-current text-[#C25934] shrink-0" />
                      Stop Hinglish sample
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current text-[#C25934] shrink-0" />
                      Hear Asha (8s Hinglish sample)
                    </>
                  )}
                </button>
                <span className="text-xs text-[#78716C]">
                  Uses browser mic · ~3 min
                </span>
              </div>
            </div>
          </section>
        )}

        {/* STEP B: Focused Live Call */}
        {isCallActive && (
          <section className="bg-white rounded-2xl border border-[#E7DDD1] p-5 sm:p-7 shadow-[var(--shadow-card)] space-y-5">
            {/* Quiet Top Bar Inside Call Card */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7DDD1]">
              <div className="inline-flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#FDF1EC] border border-[#F2C7B6] px-3 py-1 text-xs font-semibold text-[#9E4220]">
                  <span>Asha</span>
                  <AshaSpeakingBars active={session.callStatus === "speaking"} />
                </span>
                <span className="text-xs text-[#78716C] tracking-normal leading-relaxed">
                  {displayLanguage}
                </span>
              </div>

              <div className="inline-flex items-center gap-2.5 flex-wrap">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium border ${
                    session.stage === 2
                      ? "bg-[#FDF1EC] text-[#9E4220] border-[#F2C7B6]"
                      : "bg-[#F3ECE3] text-[#57534E] border-[#E7DDD1]"
                  }`}
                >
                  {session.stage === 2
                    ? "Part 2 of 2 · Practical Exercise"
                    : "Part 1 of 2 · Quick Questions"}
                </span>

                <span
                  aria-label="Elapsed call duration"
                  className="text-xs font-medium text-[#78716C] tabular-nums"
                >
                  {formatElapsedTime(elapsedSec)}
                </span>
              </div>
            </div>

            {/* Friendly 2nd-Person Stage 2 Context Card */}
            {session.stage === 2 && compiledJd?.stage2Enabled && (
              <div className="rounded-xl bg-[#FDF1EC] border border-[#F2C7B6] p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#9E4220]">
                  Part 2 · Practical Exercise
                </p>
                <p className="text-sm text-[#1C1917] tracking-normal leading-relaxed">
                  {formatCandidateStage2Brief(compiledJd.stage2Brief)}
                </p>
              </div>
            )}

            {/* Centerpiece: VoiceOrb + Warm Human Status Line */}
            <div className="flex flex-col items-center justify-center py-2 space-y-3">
              <VoiceOrb
                deckState={session.deckState}
                callStatus={session.callStatus}
                meterAnalyserRef={session.meterAnalyserRef}
                meterSourceKind={session.meterSourceKind}
                size="lg"
              />
              <p
                aria-live="polite"
                className="text-sm font-medium text-[#57534E] text-center"
              >
                {getCalmStatusLine(session)}
              </p>

              {safeMicNotice && (
                <p className="text-xs text-[#78716C] text-center max-w-sm leading-relaxed">
                  {safeMicNotice}
                </p>
              )}
            </div>

            {/* Sanitized Error Alert */}
            {sanitizedError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDF0F0] border border-[#F5C2C2] px-4 py-3 text-sm text-[#9B2C2C] flex flex-wrap items-center justify-between gap-3"
              >
                <span className="leading-relaxed">{sanitizedError}</span>
                <button
                  type="button"
                  onClick={handleRetryError}
                  className="rounded-full bg-white hover:bg-[#FAF6F0] border border-[#F5C2C2] px-3.5 py-1.5 text-xs font-semibold text-[#9B2C2C] transition-colors cursor-pointer shrink-0"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* Compact Live Captions Box */}
            <div className="rounded-xl bg-[#FAF6F0] border border-[#E7DDD1] p-3.5">
              <p className="text-xs font-medium text-[#78716C] mb-2">
                Live captions
              </p>
              <div className="max-h-48 overflow-y-auto space-y-2.5 pr-1">
                {session.transcript.length === 0 ? (
                  <p className="text-xs text-[#78716C] leading-relaxed py-2">
                    Your conversation with Asha will appear here as you speak.
                  </p>
                ) : (
                  session.transcript.map((turn, index) => {
                    const prevStage =
                      index > 0 ? session.transcript[index - 1]?.stage : 1;
                    const showStage2Divider =
                      turn.stage === 2 && prevStage !== 2;
                    const isAsha = turn.role === "interviewer";

                    return (
                      <div
                        key={`${turn.role}-${turn.turnNumber}-${index}`}
                        className="space-y-2"
                      >
                        {showStage2Divider && (
                          <div className="flex items-center gap-2 py-1">
                            <span className="h-px flex-1 bg-[#E7DDD1]" />
                            <span className="text-xs font-medium text-[#9E4220]">
                              Part 2 · Practical Exercise
                            </span>
                            <span className="h-px flex-1 bg-[#E7DDD1]" />
                          </div>
                        )}
                        <div
                          className={`flex flex-col ${
                            isAsha ? "items-start" : "items-end"
                          }`}
                        >
                          <span
                            className={`text-[11px] font-medium mb-0.5 px-1 ${
                              isAsha ? "text-[#9E4220]" : "text-[#78716C]"
                            }`}
                          >
                            {isAsha ? "Asha" : "You"}
                          </span>
                          <div
                            className={`max-w-[88%] px-3.5 py-2.5 text-sm tracking-normal leading-relaxed ${
                              isAsha
                                ? "bg-[#FDF1EC] text-[#1C1917] rounded-2xl rounded-tl-sm"
                                : "bg-white border border-[#E7DDD1] text-[#1C1917] rounded-2xl rounded-tr-sm"
                            }`}
                          >
                            {turn.text}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={captionsEndRef} />
              </div>
            </div>

            {/* Minimal Bottom Call Bar */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {session.isRecording && (
                  <button
                    type="button"
                    onClick={session.stopRecording}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1F6E4A] hover:bg-[#165237] text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    Done Speaking / Send
                  </button>
                )}

                {session.callStatus === "speaking" && (
                  <button
                    type="button"
                    onClick={session.bargeInStop}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F3ECE3] text-[#1C1917] border border-[#D4C5B3] font-medium text-sm px-5 py-2.5 transition-colors cursor-pointer"
                  >
                    <Hand className="w-4 h-4 shrink-0 text-[#57534E]" />
                    Interrupt
                  </button>
                )}

                {session.callStatus === "listening" && !session.isRecording && (
                  <button
                    type="button"
                    onClick={() => void session.startRecording()}
                    className={
                      session.recordingMode === "ptt"
                        ? "inline-flex items-center justify-center gap-2 rounded-full bg-[#C25934] hover:bg-[#A64726] text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors cursor-pointer"
                        : "inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F3ECE3] text-[#1C1917] border border-[#D4C5B3] font-medium text-sm px-5 py-2.5 transition-colors cursor-pointer"
                    }
                  >
                    <Mic className="w-4 h-4 shrink-0" />
                    {session.recordingMode === "ptt"
                      ? "Tap to Speak"
                      : "Speak Now"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void session.endAndScore()}
                  disabled={endCallDisabled}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#C53030] hover:bg-[#9B2C2C] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4 shrink-0" />
                  End Call
                </button>
              </div>

              {/* Quiet Utility Links */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#78716C]">
                <button
                  type="button"
                  onClick={() =>
                    session.setRecordingMode(
                      session.recordingMode === "vad" ? "ptt" : "vad",
                    )
                  }
                  className="hover:text-[#1C1917] underline-offset-2 hover:underline transition-colors cursor-pointer"
                >
                  {session.recordingMode === "vad"
                    ? "Noisy room? Switch to Tap to Speak"
                    : "Switch back to Hands-Free"}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowTyping((prev) => !prev)}
                  className="hover:text-[#1C1917] underline-offset-2 hover:underline transition-colors cursor-pointer"
                >
                  {showTyping ? "Hide typing box" : "Prefer typing?"}
                </button>
              </div>

              {/* Clean Text Fallback Input (Zero Quick-Reply Chips) */}
              {showTyping && (
                <form
                  onSubmit={handleSendTypedReply}
                  className="flex items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={typedReply}
                    onChange={(event) => setTypedReply(event.target.value)}
                    disabled={typingDisabled}
                    placeholder="Type your reply to Asha…"
                    aria-label="Type your reply to Asha"
                    className="flex-1 min-w-0 rounded-full bg-[#FAF6F0] border border-[#D4C5B3] focus:border-[#C25934] focus:outline-none px-4 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] tracking-normal leading-relaxed disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={typingDisabled || !typedReply.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1C1917] hover:bg-[#292524] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm px-4 py-2.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    Send
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        {/* STEP C: Warm "No Black Hole" Completion Screen */}
        {session.callStatus === "complete" && (
          <section className="bg-white rounded-2xl border border-[#E7DDD1] p-6 sm:p-8 shadow-[var(--shadow-card)] space-y-6">
            <div className="text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#ECF6F0] border border-[#B7DEC8] text-[#1F6E4A] mx-auto flex items-center justify-center">
                <Check className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1C1917]">
                {firstName
                  ? `Thank you, ${firstName}! Your voice chat is complete.`
                  : "Thank you! Your voice chat is complete."}
              </h1>
            </div>

            {/* 3-Step Transparent Handoff Tracker */}
            <ol className="rounded-xl bg-[#FAF6F0] border border-[#E7DDD1] p-4 space-y-3 text-sm">
              <li className="flex items-start gap-3 text-[#165237] font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#1F6E4A] shrink-0 mt-0.5" />
                <span>Voice conversation completed</span>
              </li>
              <li className="flex items-start gap-3 text-[#9E4220] font-medium">
                <span
                  className="w-4 h-4 shrink-0 mt-0.5 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C25934]" />
                </span>
                <span>Shared with the hiring team</span>
              </li>
              <li className="flex items-start gap-3 text-[#78716C]">
                <span
                  className="w-4 h-4 shrink-0 mt-0.5 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-[#A8A29E]" />
                </span>
                <span>Hiring team reviews and reaches out with next steps</span>
              </li>
            </ol>

            <p className="text-xs text-[#78716C] text-center leading-relaxed">
              Your conversation is shared only with the hiring team for this
              role.
            </p>

            {/* Demo Handoff Actions — Strictly Hidden for Direct Candidate Links */}
            {!isDirectCandidateLink && (
              <div className="pt-4 border-t border-[#E7DDD1] flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleViewRecruiterScorecard}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#C25934] hover:bg-[#A64726] text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors cursor-pointer"
                >
                  See how the recruiter reviews this
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={handlePracticeAgain}
                  className="text-sm font-medium text-[#57534E] hover:text-[#1C1917] px-3 py-2 transition-colors cursor-pointer"
                >
                  Practice Again
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Tiny Muted Floating Back Pill — Strictly Hidden when isDirectCandidateLink === true */}
      {!isDirectCandidateLink && (
        <button
          type="button"
          onClick={handleExitToRecruiter}
          className="fixed bottom-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/90 hover:bg-[#F3ECE3] border border-[#E7DDD1] px-3 py-1.5 text-xs font-medium text-[#78716C] hover:text-[#1C1917] shadow-sm backdrop-blur-sm transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          Demo preview · Back
        </button>
      )}
    </div>
  );
}
