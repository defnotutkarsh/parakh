"use client";

import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  MapPin,
  Mic,
  Phone,
  PhoneOff,
  Play,
  RotateCcw,
  Send,
  Users,
  VolumeX,
} from "lucide-react";
import { useCallRecording } from "@/hooks/useCallRecording";
import type { UseVoiceSessionReturn } from "@/hooks/useVoiceSession";
import { isCallScoreMissing } from "@/lib/policy";
import type {
  CallScoreKey,
  CandidateRecord,
  CandidateStatus,
  CompiledJD,
  LanguageMode,
  PrismScorecard,
  SarvamLanguageCode,
  TranscriptTurn,
} from "@/lib/types";
import {
  ApplicantOverview,
  RequirementList,
  UnscoredCallNotice,
} from "@/components/ApplicantOverview";
import { AshaIntroPanel } from "@/components/AshaIntroPanel";
import { CallRecordingPlayer } from "@/components/CallRecordingPlayer";
import { CallVoiceStage } from "@/components/CallVoiceStage";
import { getDisplayLanguageName } from "@/components/LanguagePicker";
import { RecordedBadge, RecordingNotice } from "@/components/RecordingNotice";
import {
  TranslateControl,
  resolveDefaultTranslateTarget,
} from "@/components/TranslateControl";

export type DetailStageTab = "overview" | "call" | "scorecard";

export interface ScorecardErrorState {
  message: string;
  canUseByok?: boolean;
}

export interface CandidateDetailStageProps {
  candidate: CandidateRecord | null;
  compiledJd: CompiledJD | null;
  language: LanguageMode;
  byokKey: string;
  session: UseVoiceSessionReturn;
  savedTranscript?: TranscriptTurn[] | null;
  /** Audio of the saved call, when it was recorded. */
  recordingId?: string | null;
  onRecordingDeleted?: () => void;
  /** The last call is saved, but its scorecard was never made. */
  hasUnscoredCall?: boolean;
  activeTab: DetailStageTab;
  onTabChange: (tab: DetailStageTab) => void;
  isScoring: boolean;
  scorecardError: ScorecardErrorState | null;
  onScoreSavedCall: () => void;
  onOpenCandidatePreview: () => void;
  onOpenInspector: () => void;
  onTranslateLatency?: (ms: number) => void;
  onBeforeStartCall?: () => void;
  hasNextUnscreened?: boolean;
  onNextUnscreened?: () => void;
  totalCandidates?: number;
  onTriggerUpload?: () => void;
  onLoadSampleApplicants?: () => void;
  onOpenRoleBrief?: () => void;
}

const CLOUDBREEZE_STAGE1_CHIPS = [
  "Yes, Bengaluru & Mon–Sat works for me",
  "I handled 45+ calls/day in Zoho CRM",
  "Test off-topic: what's the weather?",
] as const;

const CLOUDBREEZE_STAGE2_CHIPS = [
  "Sir, Rs 999/mo saves 2 hours of daily billing",
  "We can start a 7-day free trial for your café",
  "It tracks GST bills & daily profit on phone",
] as const;

const GENERIC_STAGE1_CHIPS = [
  "Yes, I meet the core role requirements",
  "I can walk through my most recent project",
  "I'm available for the required schedule",
] as const;

const GENERIC_STAGE2_CHIPS = [
  "First I'd listen closely to understand their concern",
  "Let me walk through how I'd solve this step by step",
  "I'd confirm clear next steps before wrapping up",
] as const;

const STATUS_PILL_STYLE: Record<
  CandidateStatus,
  { label: string; className: string }
> = {
  "Needs Probe": {
    label: "Ask on call",
    className: "bg-warm-soft text-warm-text border-warm-border",
  },
  Pending: {
    label: "Ready to call",
    className: "bg-subtle text-ink-secondary border-line",
  },
  Shortlisted: {
    label: "Shortlisted",
    className: "bg-success-soft text-success-text border-success-border",
  },
  Hold: {
    label: "Follow up",
    className: "bg-warm-soft text-warm-text border-warm-border",
  },
  Reject: {
    label: "Not a fit",
    className: "bg-danger-soft text-danger-text border-danger-border",
  },
  Screened: {
    label: "Screened",
    className: "bg-subtle text-ink border-line-strong",
  },
};

function formatExperienceMonths(
  months: number | null | undefined,
): string | null {
  if (typeof months !== "number" || !Number.isFinite(months) || months <= 0) {
    return null;
  }
  if (months >= 12) {
    const yrs = Number((months / 12).toFixed(1));
    return `${yrs} ${yrs === 1 ? "yr" : "yrs"}`;
  }
  return `${Math.round(months)} mos`;
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function isCloudBreezeJd(jd: CompiledJD | null): boolean {
  if (!jd) return false;
  const title = jd.roleTitle.toLowerCase();
  const brief = jd.stage2Brief.toLowerCase();
  const raw = (jd.rawJd ?? "").toLowerCase();
  return (
    raw.includes("cloudbreeze") ||
    (title.includes("inside sales") &&
      (brief.includes("café") ||
        brief.includes("cafe") ||
        jd.criteria.some((c) => c.id === "bengaluru_onsite_shift")))
  );
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

// Bar colour follows the score itself: green = strong, amber = borderline, red = weak
function getScoreBarClass(value: number): string {
  if (value >= 70) return "bg-success";
  if (value >= 50) return "bg-warm";
  return "bg-danger";
}

function getVerdictMeta(scorecard: PrismScorecard): {
  label: string;
  bandClass: string;
} {
  if (scorecard.shortCallGuardTriggered) {
    return { label: "Too short to judge", bandClass: "bg-warm-soft text-ink" };
  }
  switch (scorecard.verdict) {
    case "SHORTLIST":
      return { label: "Shortlist", bandClass: "bg-success-soft text-success-text" };
    case "HOLD":
      return { label: "Hold for review", bandClass: "bg-warm-soft text-ink" };
    case "REJECT":
    default:
      return { label: "Not a fit", bandClass: "bg-subtle text-ink" };
  }
}

/** +919876543210 -> +91 98765 43210 */
function formatPhone(phone: string): string {
  const match = /^\+91(\d{5})(\d{5})$/.exec(phone.trim());
  return match ? `+91 ${match[1]} ${match[2]}` : phone;
}

const CALL_SCORE_KEYS: CallScoreKey[] = ["roleFit", "communication", "appliedRound"];

interface TranslationCacheEntry {
  key: string;
  text: string;
  target: SarvamLanguageCode;
  truncatedNote?: string;
}

export function CandidateDetailStage({
  candidate,
  compiledJd,
  language,
  byokKey,
  session,
  savedTranscript = null,
  recordingId = null,
  onRecordingDeleted,
  hasUnscoredCall = false,
  activeTab,
  onTabChange,
  isScoring,
  scorecardError,
  onScoreSavedCall,
  onOpenCandidatePreview,
  onOpenInspector,
  onTranslateLatency,
  onBeforeStartCall,
  hasNextUnscreened = false,
  onNextUnscreened,
  totalCandidates = 0,
  onTriggerUpload,
  onLoadSampleApplicants,
  onOpenRoleBrief,
}: CandidateDetailStageProps) {
  const [typingOpen, setTypingOpen] = useState(false);
  const [textDraft, setTextDraft] = useState("");
  const [elapsedState, setElapsedState] = useState<{
    candidateId: string;
    seconds: number;
  }>({ candidateId: "", seconds: 0 });
  const [transcriptTranslation, setTranscriptTranslation] =
    useState<TranslationCacheEntry | null>(null);
  const [summaryTranslation, setSummaryTranslation] =
    useState<TranslationCacheEntry | null>(null);

  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);

  const isCallActive =
    session.callStatus !== "idle" && session.callStatus !== "complete";
  const candidateId = candidate?.id ?? "";

  // Only while its player is on screen: during a call the last clips are still saving
  const playableId = activeTab === "call" && !isCallActive ? recordingId : null;
  const recording = useCallRecording(playableId);

  // Component-local elapsed call timer (active during call, reset on new call)
  useEffect(() => {
    if (!isCallActive || !candidateId) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedState({
        candidateId,
        seconds: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [isCallActive, candidateId]);

  const displayElapsedSec =
    session.callStatus === "idle" || elapsedState.candidateId !== candidateId
      ? 0
      : elapsedState.seconds;

  const handleStartCall = () => {
    if (!compiledJd || !candidate) return;
    onBeforeStartCall?.();
    setElapsedState({ candidateId: candidate.id, seconds: 0 });
    onTabChange("call");
    void session.startCall();
  };

  const handleRescreen = () => {
    if (!compiledJd || !candidate) return;
    onBeforeStartCall?.();
    setElapsedState({ candidateId: candidate.id, seconds: 0 });
    session.resetSession();
    onTabChange("call");
    void session.startCall();
  };

  const displayTranscript = useMemo<TranscriptTurn[]>(() => {
    if (session.transcript.length > 0) return session.transcript;
    if (savedTranscript && savedTranscript.length > 0) return savedTranscript;
    return [];
  }, [session.transcript, savedTranscript]);

  // Keep the newest line in view without moving the page.
  useEffect(() => {
    const box = transcriptBoxRef.current;
    if (!box || !isCallActive) return;
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [displayTranscript.length, isCallActive]);

  const firstName = useMemo(() => {
    const raw = candidate?.name.trim() ?? "";
    return raw.split(/\s+/)[0] || "this applicant";
  }, [candidate?.name]);

  const transcriptSourceText = useMemo(() => {
    if (displayTranscript.length === 0) return "";
    return displayTranscript
      .map(
        (turn) =>
          `${turn.role === "interviewer" ? "Asha" : firstName}: ${turn.text}`,
      )
      .join("\n");
  }, [displayTranscript, firstName]);

  const transcriptCacheKey = `${candidateId}:${displayTranscript.length}:${displayTranscript[displayTranscript.length - 1]?.text.slice(0, 24) ?? ""}`;
  const activeTranscriptTranslation =
    transcriptTranslation && transcriptTranslation.key === transcriptCacheKey
      ? transcriptTranslation
      : null;

  const summarySourceText = useMemo(() => {
    const reasons = candidate?.scorecard?.policyReasons ?? [];
    return reasons.join(" ").trim();
  }, [candidate?.scorecard?.policyReasons]);

  const summaryCacheKey = `${candidateId}:${summarySourceText.slice(0, 48)}`;
  const activeSummaryTranslation =
    summaryTranslation && summaryTranslation.key === summaryCacheKey
      ? summaryTranslation
      : null;

  const defaultTranslateTarget = useMemo(
    () => resolveDefaultTranslateTarget(language, true),
    [language],
  );

  // Empty State (no candidate selected)
  if (!candidate) {
    return (
      <div className="bg-canvas p-4 sm:p-6 lg:p-8 flex-1 min-w-0">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white rounded-xl border border-line p-8 sm:p-10 shadow-[var(--shadow-card)] text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-subtle border border-line-strong mx-auto flex items-center justify-center">
              <Users className="w-5 h-5 text-ink-secondary" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                {totalCandidates === 0
                  ? "Add applicants to start screening"
                  : "Select an applicant from the list"}
              </h2>
              <p className="text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
                Upload resumes to turn missing details into calm 3-minute voice
                screens with Asha, or explore our pre-loaded sample applicants.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {compiledJd && onTriggerUpload ? (
                <button
                  type="button"
                  onClick={onTriggerUpload}
                  className="rounded-lg bg-action hover:bg-action-hover px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Add resumes
                </button>
              ) : onLoadSampleApplicants ? (
                <button
                  type="button"
                  onClick={onLoadSampleApplicants}
                  className="rounded-lg bg-action hover:bg-action-hover px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Try sample applicants
                </button>
              ) : onOpenRoleBrief ? (
                <button
                  type="button"
                  onClick={onOpenRoleBrief}
                  className="rounded-lg bg-action hover:bg-action-hover px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Add job description
                </button>
              ) : null}

              {compiledJd && onTriggerUpload && onLoadSampleApplicants && (
                <button
                  type="button"
                  onClick={onLoadSampleApplicants}
                  className="rounded-lg border border-line-strong bg-white hover:bg-subtle px-4 py-2.5 text-sm font-medium text-ink transition-colors cursor-pointer"
                >
                  Try sample applicants
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const statusPill = STATUS_PILL_STYLE[candidate.status];
  const experienceLabel = formatExperienceMonths(
    candidate.facts?.totalExperienceMonths,
  );
  // Icon-labelled facts wrap cleanly item-by-item (no dangling · separators on line breaks)
  const metadataItems = [
    { key: "role", icon: Briefcase, value: candidate.facts?.currentOrLastRole || candidate.fileName },
    { key: "location", icon: MapPin, value: candidate.facts?.location },
    { key: "experience", icon: Clock, value: experienceLabel ? `${experienceLabel} experience` : null },
    { key: "phone", icon: Phone, value: formatPhone(candidate.phone ?? "") },
  ].filter(
    (item): item is { key: string; icon: typeof Briefcase; value: string } =>
      Boolean(item.value && item.value.trim()),
  );

  const scorecard = candidate.scorecard;
  const isShortCallOrHold = Boolean(
    scorecard &&
      (scorecard.shortCallGuardTriggered ||
        scorecard.verdict === "HOLD" ||
        candidate.status === "Hold"),
  );

  // Strictly enforce ONE filled CTA per viewport
  type HeaderPrimaryAction =
    | { kind: "start" }
    | { kind: "rescreen" }
    | { kind: "next" }
    | null;

  const headerPrimaryAction: HeaderPrimaryAction = (() => {
    if (isCallActive) return null;
    // Overview and the idle call screen carry their own main button.
    if (activeTab === "overview") return null;
    if (activeTab === "call" && session.callStatus === "idle") return null;
    // The error and the unscored call both carry their own main button.
    if (activeTab === "scorecard" && (scorecardError || hasUnscoredCall)) return null;
    if (!scorecard) {
      // On Live Call idle, the Call Card's centered Start Voice Call owns the single primary CTA
      if (activeTab === "call") return null;
      return { kind: "start" };
    }
    if (isShortCallOrHold) {
      return { kind: "rescreen" };
    }
    if (hasNextUnscreened && onNextUnscreened) {
      return { kind: "next" };
    }
    return null;
  })();

  const effectiveStage = session.stage;
  const effectiveStage2Type =
    session.stage2Type ?? compiledJd?.stage2Type ?? "roleplay";
  const stage2Label =
    effectiveStage2Type === "roleplay"
      ? "Practical role-play"
      : "Practical scenario";
  const displayLangName = getDisplayLanguageName(language);

  const callStatusLine = (() => {
    if (session.callStatus === "starting") return "Connecting with Asha…";
    if (session.callStatus === "scoring")
      return "Building the scorecard…";
    if (session.callStatus === "complete")
      return "Call complete";
    if (session.deckState === "BARGE") return `Listening to ${firstName}…`;
    if (session.callStatus === "speaking") return "Asha is speaking";
    if (session.callStatus === "processing") return "Asha is thinking…";
    return session.recordingMode === "ptt" && !session.isRecording
      ? "Tap to speak when ready"
      : `${firstName}’s turn to speak`;
  })();

  const canSendText =
    session.callStatus === "listening" || session.callStatus === "speaking";

  const quickReplyChips = (() => {
    const cloudBreeze = isCloudBreezeJd(compiledJd);
    if (effectiveStage === 2) {
      return cloudBreeze ? CLOUDBREEZE_STAGE2_CHIPS : GENERIC_STAGE2_CHIPS;
    }
    return cloudBreeze ? CLOUDBREEZE_STAGE1_CHIPS : GENERIC_STAGE1_CHIPS;
  })();

  const handleTextSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = textDraft.trim();
    if (!trimmed || !canSendText) return;
    setTextDraft("");
    void session.sendTextReply(trimmed);
  };

  const firstStage2Index = displayTranscript.findIndex((t) => t.stage === 2);

  const confidences = scorecard?.confidences;
  const hasLowConfidence = Boolean(
    scorecard &&
      confidences &&
      CALL_SCORE_KEYS.some(
        (key) => !isCallScoreMissing(scorecard, key) && confidences[key] < 0.65,
      ),
  );

  // The transcript column appears once there is something to show.
  const showTranscript =
    displayTranscript.length > 0 || session.callStatus !== "idle";

  const auditFlags = scorecard?.updatedFlags ?? candidate.flags;
  const confirmedOnCallIds = new Set(
    candidate.facts
      ? auditFlags
          .filter(
            (flag) =>
              flag.status === "true" &&
              (candidate.facts?.criterionClaims?.[flag.criterionId]?.status ??
                "unknown") === "unknown",
          )
          .map((flag) => flag.criterionId)
      : [],
  );

  return (
    <div className="bg-canvas px-4 py-5 sm:px-8 lg:px-10 lg:py-9 flex-1 min-w-0">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Applicant header */}
        <header className="flex flex-col gap-3">
          <div className="contents md:flex md:items-start md:justify-between md:gap-4">
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="font-display text-3xl font-bold leading-tight tracking-[-0.03em] text-ink break-words sm:text-[40px]">
                  {candidate.name}
                </h1>
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-semibold ${statusPill.className}`}
                >
                  {statusPill.label}
                </span>
              </div>
            </div>

            {/* Header CTAs */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 order-last md:order-none md:pt-1">
              <button
                type="button"
                onClick={onOpenCandidatePreview}
                className="inline-flex items-center min-h-11 gap-2 rounded-lg border border-line-strong bg-white px-5 text-sm font-medium text-ink hover:bg-subtle transition-colors cursor-pointer"
              >
                <Eye
                  className="w-4 h-4 text-ink-secondary shrink-0"
                  aria-hidden="true"
                />
                <span>See applicant’s view</span>
              </button>

              {headerPrimaryAction?.kind === "start" && (
                <button
                  type="button"
                  disabled={!compiledJd}
                  title={
                    !compiledJd ? "Add a job description first" : undefined
                  }
                  onClick={handleStartCall}
                  className="inline-flex items-center min-h-11 gap-2 rounded-lg bg-action hover:bg-action-hover disabled:opacity-50 disabled:cursor-not-allowed px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Start voice screen</span>
                </button>
              )}

              {headerPrimaryAction?.kind === "rescreen" && (
                <button
                  type="button"
                  disabled={!compiledJd}
                  onClick={handleRescreen}
                  className="inline-flex items-center min-h-11 gap-2 rounded-lg bg-action hover:bg-action-hover disabled:opacity-50 disabled:cursor-not-allowed px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Call again</span>
                </button>
              )}

              {headerPrimaryAction?.kind === "next" && onNextUnscreened && (
                <button
                  type="button"
                  onClick={onNextUnscreened}
                  className="inline-flex items-center min-h-11 gap-2 rounded-lg bg-action hover:bg-action-hover px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <span>Next applicant</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
              {metadataItems.length > 0 && (
                <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-base text-ink-secondary tabular-nums">
                  {metadataItems.map(({ key, icon: Icon, value }) => (
                    <li
                      key={key}
                      className="inline-flex min-w-0 max-w-full items-center gap-2"
                    >
                      <Icon
                        className="h-4 w-4 shrink-0 text-ink-muted"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">{value}</span>
                    </li>
                  ))}
                </ul>
              )}
        </header>

        {/* Controlled 3-Tab Segmented Bar */}
        <nav
          aria-label="Applicant screening stages"
          className="border-b border-line flex items-center gap-6 sm:gap-8 overflow-x-auto"
          role="tablist"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "call", label: "Live call" },
              { id: "scorecard", label: "Scorecard" },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-0.5 pb-3 pt-1 text-base border-b-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-ink text-ink font-semibold"
                    : "border-transparent text-ink-secondary hover:text-ink font-medium"
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === "call" && isCallActive && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-success"
                  />
                )}
                {tab.id === "scorecard" && scorecard && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-action"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <ApplicantOverview
            key={candidate.id}
            candidate={candidate}
            compiledJd={compiledJd}
            firstName={firstName}
            languageName={displayLangName}
            stage2Label={stage2Label}
            isCallActive={isCallActive}
            onNextUnscreened={hasNextUnscreened ? onNextUnscreened : undefined}
            onStartCall={handleStartCall}
            onRescreen={handleRescreen}
            onOpenCall={() => onTabChange("call")}
            onOpenScorecard={() => onTabChange("scorecard")}
            onScoreSavedCall={hasUnscoredCall ? onScoreSavedCall : undefined}
          />
        )}

        {/* TAB 2: LIVE CALL */}
        {activeTab === "call" && (
          <div
            className={`grid items-start gap-6 ${
              showTranscript || session.callStatus === "idle"
                ? "xl:grid-cols-[1.2fr_1fr]"
                : ""
            }`}
            role="tabpanel"
            aria-label="Live call"
          >
            {/* Call stage and controls */}
            <section className="min-w-0 space-y-5">
              {session.callStatus !== "idle" && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-sm">
                  <p className="font-semibold text-ink">
                    {compiledJd && !compiledJd.stage2Enabled
                      ? "Quick questions"
                      : effectiveStage === 2
                        ? `Part 2 of 2: ${stage2Label}`
                        : "Part 1 of 2: Quick questions"}
                  </p>
                  <p className="flex items-center gap-4 text-ink-secondary tabular-nums">
                    {isCallActive && session.isCallRecorded && <RecordedBadge />}
                    <span>{displayLangName}</span>
                    <span>
                      Turn {session.turnCount} of {session.maxTurns}
                    </span>
                    <span>{formatClock(displayElapsedSec)}</span>
                  </p>
                </div>
              )}

              {session.callStatus === "idle" ? (
                <div className="space-y-2 px-1">
                  <h2 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink text-balance sm:text-[32px]">
                    {scorecard
                      ? `Call ${firstName} again with Asha`
                      : `Ready to call ${firstName} with Asha`}
                  </h2>
                  <p className="max-w-prose text-base leading-relaxed text-ink-secondary">
                    About 3 minutes in {displayLangName}, with{" "}
                    {candidate.probeQuestions.length}{" "}
                    {candidate.probeQuestions.length === 1
                      ? "follow-up question"
                      : "follow-up questions"}
                    {compiledJd?.stage2Enabled
                      ? ` and a ${stage2Label.toLowerCase()}`
                      : ""}
                    . You&rsquo;ll see the transcript as they talk.
                  </p>
                </div>
              ) : session.callStatus === "complete" ? (
                <div className="flex items-center gap-4 rounded-xl border border-success-border bg-success-soft px-6 py-6 text-success-text sm:px-8">
                  <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
                  <p className="font-display text-2xl font-bold tracking-[-0.02em]">
                    {callStatusLine}
                  </p>
                </div>
              ) : (
                <CallVoiceStage
                  deckState={session.deckState}
                  callStatus={session.callStatus}
                  meterAnalyserRef={session.meterAnalyserRef}
                  meterSourceKind={session.meterSourceKind}
                  statusLine={callStatusLine}
                  hint={
                    session.isRecording
                      ? `Recording ${formatClock(session.recordingSeconds)}`
                      : null
                  }
                />
              )}

              {/* Inline Mic Notice */}
              {session.micNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-warm-border bg-warm-soft px-3.5 py-2.5 text-xs text-warm-text text-center leading-relaxed"
                >
                  {session.micNotice}
                </div>
              )}

              {/* Inline Session Error */}
              {session.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger-text flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="leading-relaxed">
                      {session.error.message}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {session.error.canUseByok && (
                      <button
                        type="button"
                        onClick={onOpenInspector}
                        className="rounded-lg border border-line-strong bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-subtle transition-colors cursor-pointer"
                      >
                        Add API Key
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={session.clearError}
                      className="text-xs font-medium text-danger-text underline underline-offset-2 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {!isCallActive && (
                <RecordingNotice session={session} audience="recruiter" />
              )}

              {/* Call Control Bar (strictly wired to real useVoiceSession actions) */}
              <div
                className={`flex flex-wrap items-center gap-2.5 pt-1 ${
                  session.callStatus === "idle" ? "justify-start" : "justify-center"
                }`}
              >
                {!isCallActive ? (
                  <>
                    <button
                      type="button"
                      disabled={!compiledJd}
                      title={
                        !compiledJd ? "Add a job description first" : undefined
                      }
                      onClick={scorecard ? handleRescreen : handleStartCall}
                      className={`inline-flex min-h-13 items-center gap-2.5 rounded-lg px-6 text-base font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                        headerPrimaryAction
                          ? "border border-line-strong bg-white text-ink hover:bg-subtle"
                          : "bg-action hover:bg-action-hover text-white"
                      }`}
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {scorecard || session.callStatus === "complete"
                          ? "Call again"
                          : "Start voice screen"}
                      </span>
                    </button>

                  </>
                ) : (
                  <>
                    {/* Mode Toggle: Hands-free | Tap to Speak */}
                    <div
                      role="group"
                      aria-label="Voice input mode"
                      className="inline-flex items-center rounded-full border border-line bg-white p-1 text-sm"
                    >
                      <button
                        type="button"
                        aria-pressed={session.recordingMode === "vad"}
                        onClick={() => session.setRecordingMode("vad")}
                        className={`rounded-lg px-3.5 py-2 font-medium transition-colors cursor-pointer ${
                          session.recordingMode === "vad"
                            ? "bg-subtle text-ink"
                            : "text-ink-secondary hover:text-ink"
                        }`}
                      >
                        Hands-free
                      </button>
                      <button
                        type="button"
                        aria-pressed={session.recordingMode === "ptt"}
                        onClick={() => session.setRecordingMode("ptt")}
                        className={`rounded-lg px-3.5 py-2 font-medium transition-colors cursor-pointer ${
                          session.recordingMode === "ptt"
                            ? "bg-subtle text-ink"
                            : "text-ink-secondary hover:text-ink"
                        }`}
                      >
                        Tap to speak
                      </button>
                    </div>

                    {/* Active Recording -> Done speaking */}
                    {session.isRecording && (
                      <button
                        type="button"
                        onClick={session.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-success hover:bg-success-text px-5 py-3 text-base font-semibold text-white transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Done speaking</span>
                      </button>
                    )}

                    {/* Speaking -> Interrupt */}
                    {session.callStatus === "speaking" && (
                      <button
                        type="button"
                        onClick={session.bargeInStop}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-white hover:bg-subtle px-5 py-3 text-base font-medium text-ink transition-colors cursor-pointer"
                      >
                        <VolumeX
                          className="w-4 h-4 text-ink-secondary shrink-0"
                          aria-hidden="true"
                        />
                        <span>Interrupt</span>
                      </button>
                    )}

                    {/* Listening & !isRecording -> Tap to Speak (PTT) or Speak Now (VAD) */}
                    {session.callStatus === "listening" &&
                      !session.isRecording &&
                      (session.recordingMode === "ptt" ? (
                        <button
                          type="button"
                          onClick={() => {
                            void session.startRecording();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-action hover:bg-action-hover px-5 py-3 text-base font-semibold text-white transition-colors cursor-pointer"
                        >
                          <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Tap to speak</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            void session.startRecording();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-white hover:bg-subtle px-5 py-3 text-base font-medium text-ink transition-colors cursor-pointer"
                        >
                          <Mic
                            className="w-4 h-4 text-ink-secondary shrink-0"
                            aria-hidden="true"
                          />
                          <span>Speak now</span>
                        </button>
                      ))}

                    {/* End & Score (disabled during starting/scoring) */}
                    <button
                      type="button"
                      disabled={
                        session.callStatus === "starting" ||
                        session.callStatus === "scoring"
                      }
                      onClick={() => {
                        void session.endAndScore();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-danger hover:bg-danger-hover disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-base font-semibold text-white transition-colors cursor-pointer"
                    >
                      <PhoneOff
                        className="w-4 h-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>End and score</span>
                    </button>
                  </>
                )}
              </div>

              {/* Quiet Collapsible Prefer Typing Drawer */}
              <div className="border-t border-line pt-3">
                <button
                  type="button"
                  aria-expanded={typingOpen}
                  onClick={() => setTypingOpen((v) => !v)}
                  className="inline-flex items-center gap-1 min-h-9 text-sm font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  {typingOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Prefer typing?</span>
                </button>

                {typingOpen && (
                  <div className="mt-3 space-y-3">
                    <form
                      onSubmit={handleTextSubmit}
                      className="flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="text"
                        value={textDraft}
                        onChange={(e) => setTextDraft(e.target.value)}
                        disabled={!canSendText}
                        placeholder={
                          canSendText
                            ? "Type a reply to Asha…"
                            : "Start the voice call first to type replies"
                        }
                        className="flex-1 min-w-0 rounded-lg border border-line-strong bg-canvas/60 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted tracking-normal leading-relaxed focus:outline-none focus:border-ink focus:bg-white disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        disabled={!canSendText || !textDraft.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white hover:bg-subtle disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-medium text-ink transition-colors cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Send</span>
                      </button>
                    </form>

                    {/* Recruiter-only role-aware quick-reply test chips */}
                    <div className="space-y-1.5">
                      <p className="text-sm text-ink-secondary">
                        Quick replies for testing. Applicants never see these.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {quickReplyChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={!canSendText}
                            onClick={() => {
                              if (!canSendText) return;
                              void session.sendTextReply(chip);
                            }}
                            className="rounded-lg border border-line bg-canvas hover:bg-subtle hover:border-line-strong disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-2 text-sm text-ink-secondary hover:text-ink transition-colors cursor-pointer text-left"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Live & Saved Transcript Card (hidden pre-call when empty) */}
            {!showTranscript && (
              <AshaIntroPanel language={language} className="min-w-0" />
            )}
            {showTranscript && (
            <section className="min-w-0 rounded-xl border border-line bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-baseline gap-2">
                  <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
                    Transcript
                  </h2>
                  {displayTranscript.length > 0 && (
                    <span className="text-xs text-ink-muted tabular-nums">
                      {displayTranscript.length}{" "}
                      {displayTranscript.length === 1 ? "turn" : "turns"}
                    </span>
                  )}
                </div>

                {displayTranscript.length >= 1 && (
                  <TranslateControl
                    sourceText={transcriptSourceText}
                    defaultTarget={defaultTranslateTarget}
                    byokKey={byokKey}
                    translatedText={activeTranscriptTranslation?.text ?? null}
                    translatedTarget={
                      activeTranscriptTranslation?.target ?? null
                    }
                    onTranslated={(res) => {
                      setTranscriptTranslation({
                        key: transcriptCacheKey,
                        text: res.text,
                        target: res.targetLanguage,
                        truncatedNote: res.truncatedNote,
                      });
                      if (typeof res.translateMs === "number") {
                        onTranslateLatency?.(res.translateMs);
                      }
                    }}
                    onClear={() => setTranscriptTranslation(null)}
                    onOpenByok={onOpenInspector}
                    label="Translate transcript"
                  />
                )}
              </div>

              {playableId && (
                <CallRecordingPlayer
                  key={playableId}
                  recordingId={playableId}
                  recording={recording}
                  onDeleted={() => onRecordingDeleted?.()}
                />
              )}

              {displayTranscript.length === 0 ? (
                <p className="text-sm text-ink-muted text-center py-6">
                  Transcript will appear here live as Asha and {firstName}{" "}
                  speak.
                </p>
              ) : activeTranscriptTranslation ? (
                <div className="rounded-xl border border-line bg-canvas p-4 space-y-2">
                  <div className="text-sm text-ink whitespace-pre-line tracking-normal leading-relaxed">
                    {activeTranscriptTranslation.text}
                  </div>
                  {activeTranscriptTranslation.truncatedNote && (
                    <p className="text-xs text-ink-muted">
                      {activeTranscriptTranslation.truncatedNote}
                    </p>
                  )}
                </div>
              ) : (
                <div
                  ref={transcriptBoxRef}
                  tabIndex={0}
                  role="log"
                  aria-label="Transcript"
                  className="max-h-[560px] space-y-3 overflow-y-auto pr-1"
                >
                  {displayTranscript.map((turn, idx) => {
                    const isAsha = turn.role === "interviewer";
                    const showStage2Divider =
                      firstStage2Index !== -1 && idx === firstStage2Index;
                    const clipIndex = recording.indexOfTurn(turn);
                    const isPlayingThis =
                      clipIndex !== -1 && clipIndex === recording.playingIndex;

                    return (
                      <div
                        key={`${turn.role}-${turn.turnNumber}-${idx}`}
                        className="space-y-3"
                      >
                        {showStage2Divider && (
                          <div className="flex items-center gap-3 py-1">
                            <span
                              aria-hidden="true"
                              className="h-px flex-1 bg-line"
                            />
                            <span className="text-xs font-medium text-ink-secondary px-2">
                              Part 2: {stage2Label}
                            </span>
                            <span
                              aria-hidden="true"
                              className="h-px flex-1 bg-line"
                            />
                          </div>
                        )}

                        <div
                          className={`flex flex-col ${
                            isAsha ? "items-start" : "items-end"
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-1 text-xs mb-1 px-1 ${
                              isAsha
                                ? "font-semibold text-brand-text"
                                : "font-semibold text-success-text"
                            }`}
                          >
                            {isAsha ? "Asha" : candidate.name}
                            {clipIndex !== -1 && (
                              <button
                                type="button"
                                onClick={() => recording.playFrom(clipIndex)}
                                aria-label={`Play from here: ${isAsha ? "Asha" : candidate.name}, ${turn.text.slice(0, 40)}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-subtle hover:text-ink cursor-pointer"
                              >
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </span>
                          <div
                            className={`max-w-[90%] rounded-2xl px-4 py-3 text-base text-ink tracking-normal leading-relaxed ${
                              isAsha
                                ? "rounded-tl-sm bg-subtle"
                                : "rounded-tr-sm bg-success-soft"
                            } ${isPlayingThis ? "ring-2 ring-inset ring-ink" : ""}`}
                          >
                            {turn.text}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            )}
          </div>
        )}

        {/* TAB 3: SCORECARD */}
        {activeTab === "scorecard" && (
          <div className="space-y-5" role="tabpanel" aria-label="Scorecard">
            {isScoring ? (
              <section className="bg-white rounded-xl border border-line p-8 sm:p-14 text-center space-y-3">
                <Loader2
                  className="w-7 h-7 text-ink-secondary animate-spin mx-auto"
                  aria-hidden="true"
                />
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                  Building the scorecard…
                </h2>
                <p className="text-base text-ink-secondary max-w-md mx-auto leading-relaxed">
                  Checking role requirements against what {firstName} shared and
                  pulling verbatim quotes.
                </p>
              </section>
            ) : scorecardError ? (
              <section
                role="alert"
                className="bg-white rounded-xl border border-danger-border p-6 shadow-[var(--shadow-card)] space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="w-5 h-5 text-danger shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                      Couldn&apos;t generate scorecard
                    </h2>
                    <p className="text-sm text-danger-text leading-relaxed">
                      {scorecardError.message}
                    </p>
                    {savedTranscript && (
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        The call is saved, so you can score it later.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onScoreSavedCall}
                    className="inline-flex items-center min-h-11 gap-2 rounded-lg bg-action hover:bg-action-hover px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Try scoring again</span>
                  </button>
                  {scorecardError.canUseByok && (
                    <button
                      type="button"
                      onClick={onOpenInspector}
                      className="min-h-11 rounded-lg border border-line-strong bg-white hover:bg-subtle px-4 py-2.5 text-sm font-medium text-ink transition-colors cursor-pointer"
                    >
                      Add API Key
                    </button>
                  )}
                </div>
              </section>
            ) : !scorecard && hasUnscoredCall ? (
              <UnscoredCallNotice
                firstName={firstName}
                onScoreSavedCall={onScoreSavedCall}
              />
            ) : !scorecard ? (
              <section className="bg-white rounded-xl border border-line p-8 sm:p-14 text-center space-y-4">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                    No scorecard yet
                  </h2>
                  <p className="text-base text-ink-secondary max-w-md mx-auto leading-relaxed">
                    Call {firstName} with Asha and the scores, quotes and
                    recommendation will appear here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange("call")}
                  className="inline-flex items-center min-h-11 gap-2 rounded-lg border border-line-strong bg-white hover:bg-subtle px-4 py-2.5 text-sm font-medium text-ink transition-colors cursor-pointer"
                >
                  <span>Go to the call</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </section>
            ) : (
              <>
                {hasUnscoredCall && (
                  <UnscoredCallNotice
                    firstName={firstName}
                    hasOlderScorecard
                    onScoreSavedCall={onScoreSavedCall}
                  />
                )}
                <div className="grid items-start gap-6 xl:grid-cols-[1.25fr_1fr]">
                {/* Verdict */}
                {(() => {
                  const verdictMeta = getVerdictMeta(scorecard);
                  return (
                    <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
                      <div className={`px-6 py-6 sm:px-8 ${verdictMeta.bandClass}`}>
                        <h2 className="font-display text-3xl font-bold leading-tight tracking-[-0.03em] sm:text-[40px]">
                          {verdictMeta.label}
                        </h2>
                        {scorecard.shortCallGuardTriggered && (
                          <p className="mt-2 max-w-prose text-base leading-relaxed">
                            Asha heard fewer than two answers. Call {firstName}{" "}
                            again before deciding.
                          </p>
                        )}
                      </div>
                      <div className="space-y-4 px-6 py-5 sm:px-8 sm:py-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          {hasLowConfidence && (
                            <span className="inline-flex items-center rounded-full border border-warm-border bg-warm-soft px-3 py-1 text-sm font-medium text-warm-text">
                              Moderate confidence. Read the quotes before deciding.
                            </span>
                          )}
                        </div>

                        {summarySourceText && (
                          <TranslateControl
                            sourceText={summarySourceText}
                            defaultTarget={defaultTranslateTarget}
                            byokKey={byokKey}
                            translatedText={
                              activeSummaryTranslation?.text ?? null
                            }
                            translatedTarget={
                              activeSummaryTranslation?.target ?? null
                            }
                            onTranslated={(res) => {
                              setSummaryTranslation({
                                key: summaryCacheKey,
                                text: res.text,
                                target: res.targetLanguage,
                                truncatedNote: res.truncatedNote,
                              });
                              if (typeof res.translateMs === "number") {
                                onTranslateLatency?.(res.translateMs);
                              }
                            }}
                            onClear={() => setSummaryTranslation(null)}
                            onOpenByok={onOpenInspector}
                            label="Translate summary"
                          />
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-base text-ink tracking-normal leading-relaxed">
                          {activeSummaryTranslation
                            ? activeSummaryTranslation.text
                            : summarySourceText ||
                              "Scorecard generated from the completed voice screening."}
                        </p>
                        {activeSummaryTranslation?.truncatedNote && (
                          <p className="text-xs text-ink-muted">
                            {activeSummaryTranslation.truncatedNote}
                          </p>
                        )}
                      </div>
                      </div>
                    </section>
                  );
                })()}

                {/* Scores */}
                <section
                  aria-label="Scores"
                  className="min-w-0 xl:pt-3"
                >
                  <div className="divide-y divide-line">
                    {(
                      [
                        { label: "Role fit", key: "roleFit" },
                        { label: "Communication", key: "communication" },
                        { label: "Practical round", key: "appliedRound" },
                        { label: "Requirements met", key: "policyMatch" },
                      ] as const
                    ).map(({ label, key }) => {
                      const metric = { label, value: clampScore(scorecard.scores[key]) };
                      // The call decides these; resume checks still count.
                      const notScored =
                        key !== "policyMatch" && isCallScoreMissing(scorecard, key);
                      return (
                      <div key={metric.label} className="space-y-2.5 px-1 py-4 first:pt-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-base font-medium text-ink">
                            {metric.label}
                          </span>
                          <span className="font-display text-2xl font-bold tracking-[-0.02em] text-ink tabular-nums">
                            {notScored ? (
                              <span className="text-base font-medium tracking-normal text-ink-secondary">
                                {key === "appliedRound" && scorecard.practicalRoundNotReached
                                  ? "Not reached"
                                  : "Not scored yet"}
                              </span>
                            ) : (
                              <>
                                {metric.value}
                                <span className="text-sm font-medium tracking-normal text-ink-muted">
                                  {" "}
                                  / 100
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
                          <div
                            className={`h-full rounded-full ${getScoreBarClass(metric.value)} transition-all duration-500`}
                            style={{ width: notScored ? 0 : `${metric.value}%` }}
                          />
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </section>

                </div>

                <div className="grid items-start gap-8 pt-2 xl:grid-cols-[1.25fr_1fr]">
                {/* Verbatim Candidate Quotes */}
                <section className="min-w-0 space-y-4">
                  <h2 className="px-1 font-display text-xl font-bold tracking-[-0.02em] text-ink">
                    In {firstName}&rsquo;s own words
                  </h2>
                  {scorecard.quotes.length > 0 ? (
                    <div className="space-y-3">
                      {scorecard.quotes.map((quote, idx) => (
                        <blockquote
                          key={`${idx}-${quote}`}
                          className="rounded-xl border border-line bg-white px-5 py-4 text-base font-medium text-ink tracking-normal leading-relaxed"
                        >
                          &ldquo;{quote}&rdquo;
                        </blockquote>
                      ))}
                    </div>
                  ) : (
                    <p className="px-1 text-base text-ink-secondary">
                      No quotes were captured from this call.
                    </p>
                  )}
                </section>

                {auditFlags.length > 0 && (
                  <section className="min-w-0">
                    <h2 className="px-1 font-display text-xl font-bold tracking-[-0.02em] text-ink">
                      Requirements after the call
                    </h2>
                    <RequirementList
                      flags={auditFlags}
                      confirmedIds={confirmedOnCallIds}
                      className="mt-2"
                    />
                  </section>
                )}
                </div>

                {/* Scorecard Footer */}
                <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTabChange("call")}
                      className="min-h-11 rounded-lg border border-line-strong bg-white hover:bg-subtle px-5 text-sm font-medium text-ink transition-colors cursor-pointer"
                    >
                      View transcript
                    </button>
                    <button
                      type="button"
                      onClick={onOpenInspector}
                      className="text-sm font-medium text-ink-secondary hover:text-ink underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      View AI confidence breakdown
                    </button>
                  </div>

                  {hasNextUnscreened && onNextUnscreened && (
                    <button
                      type="button"
                      onClick={onNextUnscreened}
                      className="inline-flex items-center min-h-11 gap-2 rounded-lg border border-line-strong bg-white hover:bg-subtle px-5 text-sm font-semibold text-ink transition-colors cursor-pointer"
                    >
                      <span>Next applicant to screen</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </footer>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
