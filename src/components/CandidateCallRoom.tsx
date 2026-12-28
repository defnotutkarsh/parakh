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
  Send,
} from "lucide-react";
import type { CandidateRecord, CompiledJD, LanguageMode } from "@/lib/types";
import type { UseVoiceSessionReturn } from "@/hooks/useVoiceSession";
import { AshaIntroPanel } from "@/components/AshaIntroPanel";
import { CallVoiceStage } from "@/components/CallVoiceStage";
import {
  LanguagePicker,
  getDisplayLanguageName,
} from "@/components/LanguagePicker";
import { RecordedBadge, RecordingNotice } from "@/components/RecordingNotice";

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

const BUSY_LINE_FALLBACK =
  "The call line is momentarily busy. Please wait a few seconds and tap Try Again.";

const CALL_EXPIRED_MESSAGE =
  "This call was open for too long. Please end it and start again.";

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
  if (session.callStatus === "processing") return "Asha is thinking…";
  if (session.callStatus === "listening") {
    if (session.isRecording) return "Your turn to speak";
    return session.recordingMode === "ptt"
      ? "Tap below when you’re ready"
      : "Your turn to speak";
  }
  return "Ready to begin";
}

function CandidateBrandMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="36"
      height="36"
      className="h-[30px] w-[30px] shrink-0 sm:h-9 sm:w-9"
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
  const captionsRef = useRef<HTMLDivElement | null>(null);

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
    ? session.error.code === "CALL_EXPIRED"
      ? CALL_EXPIRED_MESSAGE
      : sanitizeCandidateError(session.error.message)
    : null;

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
    // Scroll only the captions box, so the page never jumps on phones.
    const box = captionsRef.current;
    if (!box || session.transcript.length === 0) return;
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [session.transcript.length]);

  const handleStartCall = useCallback(() => {
    session.clearError();
    setElapsedSec(0);
    setShowTyping(false);
    setTypedReply("");
    void session.startCall();
  }, [session]);

  const handlePracticeAgain = useCallback(() => {
    setElapsedSec(0);
    setShowTyping(false);
    setTypedReply("");
    session.resetSession();
  }, [session]);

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
      className={`min-h-screen bg-canvas text-ink overflow-x-clip ${
        isDirectCandidateLink ? "" : "pb-16"
      }`}
    >
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Subtle Brand & Role Header (Not a recruiter bar) */}
        <header className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center">
            <CandidateBrandMark />
            <span className="font-display text-[22px] sm:text-[28px] font-bold tracking-[-0.03em] text-ink ml-2.5 sm:ml-3 leading-none">
              Parakh
            </span>
            <span
              lang="hi"
              className="text-brand-text text-base sm:text-xl font-medium ml-1.5 sm:ml-2 tracking-normal leading-relaxed"
            >
              परख
            </span>
          </div>

          <p className="text-xs sm:text-sm font-medium text-ink-secondary tracking-normal leading-relaxed">
            {roleTitle}
            {isSampleRole ? (
              <span className="text-ink-muted"> · CloudBreeze</span>
            ) : null}
          </p>
        </header>

        {/* STEP A: Welcome. Asha's greeting follows the chosen language. */}
        {session.callStatus === "idle" && (
          <section className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12 lg:py-4">
            <div className="min-w-0 space-y-6">
            <div className="space-y-3">
              <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.03em] text-ink text-balance sm:text-5xl">
                {firstName
                  ? `Hi ${firstName}, Asha is ready to talk.`
                  : "Asha is ready to talk."}
              </h1>
              <p className="max-w-md text-base leading-relaxed text-ink-secondary sm:text-lg">
                A relaxed 3-minute chat about the{" "}
                <span className="font-semibold text-ink">{roleTitle}</span>{" "}
                role. No trick questions, and no rejections over keywords.
              </p>
            </div>

            {/* Preferred Language Picker */}
            <div className="space-y-2.5">
              <p className="text-sm font-semibold text-ink">
                Which language are you most comfortable in?
              </p>
              <LanguagePicker
                language={language}
                onChange={onLanguageChange}
                variant="candidate"
              />
              {isHindiSelected && (
                <p className="text-sm text-ink-secondary leading-relaxed">
                  Mix Hindi and English freely. Asha understands both.
                </p>
              )}
            </div>

            {/* Sanitized Error Banner (if startCall failed and returned to idle) */}
            {sanitizedError && (
              <div
                role="alert"
                className="rounded-xl bg-danger-soft border border-danger-border px-4 py-3 text-sm text-danger-text flex flex-wrap items-center justify-between gap-3"
              >
                <span className="leading-relaxed">{sanitizedError}</span>
                <button
                  type="button"
                  onClick={handleRetryError}
                  className="rounded-lg bg-white hover:bg-canvas border border-danger-border px-3.5 py-1.5 text-xs font-semibold text-danger-text transition-colors cursor-pointer shrink-0"
                >
                  Try Again
                </button>
              </div>
            )}

            <div className="space-y-3">
              <RecordingNotice session={session} audience="applicant" />
              <button
                type="button"
                onClick={handleStartCall}
                disabled={!canStartCall}
                className="inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-lg bg-action px-6 text-lg font-semibold text-white transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                Start voice call
              </button>
              <p className="text-center text-sm text-ink-muted">
                Your browser will ask to use the microphone. You can type
                instead at any time.
              </p>
            </div>
            </div>

            <AshaIntroPanel language={language} className="min-w-0" />
          </section>
        )}

        {/* STEP B: Focused Live Call */}
        {isCallActive && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-sm">
              <p className="font-semibold text-ink">
                {session.stage === 2
                  ? "Part 2 of 2: Practical exercise"
                  : "Part 1 of 2: Quick questions"}
              </p>
              <p className="flex items-center gap-4 text-ink-secondary">
                {session.isCallRecorded && <RecordedBadge />}
                <span>{displayLanguage}</span>
                <span
                  role="timer"
                  aria-label="Elapsed call duration"
                  className="font-medium tabular-nums"
                >
                  {formatElapsedTime(elapsedSec)}
                </span>
              </p>
            </div>

            {/* Friendly 2nd-Person Stage 2 Context Card */}
            {session.stage === 2 && compiledJd?.stage2Enabled && (
              <div className="rounded-2xl bg-subtle border border-line-strong px-5 py-4">
                <p className="max-w-[75ch] text-base text-ink tracking-normal leading-relaxed">
                  {formatCandidateStage2Brief(compiledJd.stage2Brief)}
                </p>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
              <div className="min-w-0 space-y-5">
                <CallVoiceStage
                  deckState={session.deckState}
                  callStatus={session.callStatus}
                  meterAnalyserRef={session.meterAnalyserRef}
                  meterSourceKind={session.meterSourceKind}
                  statusLine={getCalmStatusLine(session)}
                  hint={safeMicNotice}
                />

            {/* Sanitized Error Alert */}
            {sanitizedError && (
              <div
                role="alert"
                className="rounded-xl bg-danger-soft border border-danger-border px-4 py-3 text-sm text-danger-text flex flex-wrap items-center justify-between gap-3"
              >
                <span className="leading-relaxed">{sanitizedError}</span>
                <button
                  type="button"
                  onClick={handleRetryError}
                  className="rounded-lg bg-white hover:bg-canvas border border-danger-border px-3.5 py-1.5 text-xs font-semibold text-danger-text transition-colors cursor-pointer shrink-0"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* Minimal Bottom Call Bar */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {session.isRecording && (
                  <button
                    type="button"
                    onClick={session.stopRecording}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-success hover:bg-success-text text-white font-semibold text-base px-6 py-3 shadow-sm transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    Done speaking
                  </button>
                )}

                {session.callStatus === "speaking" && (
                  <button
                    type="button"
                    onClick={session.bargeInStop}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-subtle text-ink border border-line-strong font-medium text-base px-6 py-3 transition-colors cursor-pointer"
                  >
                    <Hand className="w-4 h-4 shrink-0 text-ink-secondary" />
                    Interrupt
                  </button>
                )}

                {session.callStatus === "listening" && !session.isRecording && (
                  <button
                    type="button"
                    onClick={() => void session.startRecording()}
                    className={
                      session.recordingMode === "ptt"
                        ? "inline-flex items-center justify-center gap-2 rounded-lg bg-action hover:bg-action-hover text-white font-semibold text-base px-6 py-3 shadow-sm transition-colors cursor-pointer"
                        : "inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-subtle text-ink border border-line-strong font-medium text-base px-6 py-3 transition-colors cursor-pointer"
                    }
                  >
                    <Mic className="w-4 h-4 shrink-0" />
                    {session.recordingMode === "ptt"
                      ? "Tap to speak"
                      : "Speak now"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void session.endAndScore()}
                  disabled={endCallDisabled}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-danger hover:bg-danger-text disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-base px-6 py-3 shadow-sm transition-colors cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4 shrink-0" />
                  End call
                </button>
              </div>

              {/* Quiet Utility Links */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-ink-secondary">
                <button
                  type="button"
                  onClick={() =>
                    session.setRecordingMode(
                      session.recordingMode === "vad" ? "ptt" : "vad",
                    )
                  }
                  className="hover:text-ink underline-offset-2 hover:underline transition-colors cursor-pointer"
                >
                  {session.recordingMode === "vad"
                    ? "Noisy room? Switch to Tap to Speak"
                    : "Switch back to Hands-Free"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTyping((prev) => !prev)}
                  className="hover:text-ink underline-offset-2 hover:underline transition-colors cursor-pointer"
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
                    className="flex-1 min-w-0 rounded-lg bg-canvas border border-line-strong focus:border-ink focus:outline-none px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted tracking-normal leading-relaxed disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={typingDisabled || !typedReply.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-ink hover:bg-[#292524] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm px-4 py-2.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    Send
                  </button>
                </form>
              )}
            </div>
              </div>

            {/* Compact Live Captions Box */}
            <div className="flex min-w-0 flex-col rounded-xl border border-line bg-white p-5">
              <h2 className="mb-3 font-display text-base font-semibold text-ink">
                Live captions
              </h2>
              <div
                ref={captionsRef}
                tabIndex={0}
                role="log"
                aria-label="Live captions"
                className="max-h-72 flex-1 space-y-3 overflow-y-auto pr-1 lg:max-h-[420px]"
              >
                {session.transcript.length === 0 ? (
                  <p className="py-2 text-base leading-relaxed text-ink-muted">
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
                            <span className="h-px flex-1 bg-line" />
                            <span className="text-xs font-medium text-ink">
                              Part 2: Practical exercise
                            </span>
                            <span className="h-px flex-1 bg-line" />
                          </div>
                        )}
                        <div
                          className={`flex flex-col ${
                            isAsha ? "items-start" : "items-end"
                          }`}
                        >
                          <span
                            className={`text-xs font-semibold mb-1 px-1 ${
                              isAsha ? "text-brand-text" : "text-success-text"
                            }`}
                          >
                            {isAsha ? "Asha" : "You"}
                          </span>
                          <div
                            className={`max-w-[92%] px-4 py-3 text-base tracking-normal leading-relaxed ${
                              isAsha
                                ? "bg-subtle text-ink rounded-2xl rounded-tl-sm"
                                : "bg-success-soft text-ink rounded-2xl rounded-tr-sm"
                            }`}
                          >
                            {turn.text}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            </div>
          </section>
        )}

        {/* STEP C: Warm "No Black Hole" Completion Screen */}
        {session.callStatus === "complete" && (
          <section className="mx-auto max-w-xl space-y-7 py-4 sm:py-8">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-success text-white mx-auto flex items-center justify-center">
                <Check className="w-8 h-8" aria-hidden="true" />
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight tracking-[-0.03em] text-ink text-balance">
                {firstName
                  ? `Thank you, ${firstName}. You’re all done.`
                  : "Thank you. You’re all done."}
              </h1>
            </div>

            {/* 3-Step Transparent Handoff Tracker */}
            <ol className="rounded-xl bg-white border border-line p-6 space-y-4 text-base">
              <li className="flex items-start gap-3 text-success-text font-medium">
                <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
                <span>Voice conversation completed</span>
              </li>
              <li className="flex items-start gap-3 text-ink font-medium">
                <span
                  className="w-5 h-5 shrink-0 mt-0.5 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-ink" />
                </span>
                <span>Shared with the hiring team</span>
              </li>
              <li className="flex items-start gap-3 text-ink-muted">
                <span
                  className="w-5 h-5 shrink-0 mt-0.5 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-[#A8A29E]" />
                </span>
                <span>Hiring team reviews and reaches out with next steps</span>
              </li>
            </ol>

            <p className="text-sm text-ink-muted text-center leading-relaxed">
              Your conversation is shared only with the hiring team for this
              role.
            </p>

            {/* Demo Handoff Actions — Strictly Hidden for Direct Candidate Links */}
            {!isDirectCandidateLink && (
              <div className="pt-4 border-t border-line flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onViewRecruiterScorecard}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-action hover:bg-action-hover text-white font-semibold text-base px-6 py-3 shadow-sm transition-colors cursor-pointer"
                >
                  See how the recruiter reviews this
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={handlePracticeAgain}
                  className="text-sm font-medium text-ink-secondary hover:text-ink px-3 py-2 transition-colors cursor-pointer"
                >
                  Practice again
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
          onClick={onExitToRecruiter}
          className="fixed bottom-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-lg bg-white/90 hover:bg-subtle border border-line px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink shadow-sm backdrop-blur-sm transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          Demo preview · Back
        </button>
      )}
    </div>
  );
}
