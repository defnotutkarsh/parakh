"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  HelpCircle,
  Loader2,
  Mic,
  Phone,
  PhoneOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Users,
  VolumeX,
  XCircle,
} from "lucide-react";
import type { UseVoiceSessionReturn } from "@/hooks/useVoiceSession";
import type {
  CandidateRecord,
  CandidateStatus,
  CompiledJD,
  LanguageMode,
  PolicyFlag,
  PrismScorecard,
  SarvamLanguageCode,
  TranscriptTurn,
} from "@/lib/types";
import { AshaSpeakingBars, VoiceOrb } from "@/components/VoiceOrb";
import { getDisplayLanguageName } from "@/components/LanguagePicker";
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
  activeTab: DetailStageTab;
  onTabChange: (tab: DetailStageTab) => void;
  isScoring: boolean;
  scorecardError: ScorecardErrorState | null;
  onRetryScoring: () => void;
  onOpenCandidatePreview: () => void;
  onOpenInspector: () => void;
  onTranslateLatency?: (ms: number) => void;
  onBeforeStartCall?: () => void;
  hasNextUnscreened?: boolean;
  onNextUnscreened?: () => void;
  totalCandidates?: number;
  onBackToList?: () => void;
  onTriggerUpload?: () => void;
  onLoadSampleApplicants?: () => void;
  onOpenRoleBrief?: () => void;
}

const SAMPLE_AUDIO_SRC = "/audio/parakh-intro-smoke.wav";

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
    label: "Ask on Call",
    className: "bg-[#FEF7E7] text-[#92400E] border-[#F6DC9E]",
  },
  Pending: {
    label: "Ready",
    className: "bg-[#F3ECE3] text-[#57534E] border-[#E7DDD1]",
  },
  Shortlisted: {
    label: "Shortlisted",
    className: "bg-[#ECF6F0] text-[#165237] border-[#B7DEC8]",
  },
  Hold: {
    label: "Follow-up",
    className: "bg-[#FEF7E7] text-[#92400E] border-[#F6DC9E]",
  },
  Reject: {
    label: "Not a fit",
    className: "bg-[#FDF0F0] text-[#9B2C2C] border-[#F5C2C2]",
  },
  Screened: {
    label: "Screened",
    className: "bg-[#FDF1EC] text-[#9E4220] border-[#F2C7B6]",
  },
};

const AVATAR_TONES = [
  "bg-[#FDF1EC] text-[#9E4220] border-[#F2C7B6]",
  "bg-[#FEF7E7] text-[#92400E] border-[#F6DC9E]",
  "bg-[#ECF6F0] text-[#165237] border-[#B7DEC8]",
  "bg-[#F3ECE3] text-[#57534E] border-[#E7DDD1]",
] as const;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function getAvatarTone(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) {
    sum += name.charCodeAt(i);
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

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

function getVerdictMeta(verdict: PrismScorecard["verdict"]): {
  label: string;
  badgeClass: string;
} {
  switch (verdict) {
    case "SHORTLIST":
      return {
        label: "Shortlist",
        badgeClass: "bg-[#ECF6F0] text-[#165237] border-[#B7DEC8]",
      };
    case "HOLD":
      return {
        label: "Hold for Review",
        badgeClass: "bg-[#FEF7E7] text-[#92400E] border-[#F6DC9E]",
      };
    case "REJECT":
    default:
      return {
        label: "Not a Fit",
        badgeClass: "bg-[#FDF0F0] text-[#9B2C2C] border-[#F5C2C2]",
      };
  }
}

function FlagBadge({
  flag,
  confirmedOnCall = false,
}: {
  flag: PolicyFlag;
  confirmedOnCall?: boolean;
}) {
  if (confirmedOnCall) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#B7DEC8] bg-[#ECF6F0] px-2.5 py-1 text-xs font-semibold text-[#165237] shrink-0 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Confirmed on Call</span>
      </span>
    );
  }

  if (flag.status === "true") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#B7DEC8] bg-[#ECF6F0] px-2.5 py-1 text-xs font-medium text-[#165237] shrink-0 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Meets</span>
      </span>
    );
  }

  if (flag.status === "unknown") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#F6DC9E] bg-[#FEF7E7] px-2.5 py-1 text-xs font-medium text-[#92400E] shrink-0 whitespace-nowrap">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Ask on Call</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5C2C2] bg-[#FDF0F0] px-2.5 py-1 text-xs font-medium text-[#9B2C2C] shrink-0 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Gap to explore</span>
    </span>
  );
}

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
  activeTab,
  onTabChange,
  isScoring,
  scorecardError,
  onRetryScoring,
  onOpenCandidatePreview,
  onOpenInspector,
  onTranslateLatency,
  onBeforeStartCall,
  hasNextUnscreened = false,
  onNextUnscreened,
  totalCandidates = 0,
  onBackToList,
  onTriggerUpload,
  onLoadSampleApplicants,
  onOpenRoleBrief,
}: CandidateDetailStageProps) {
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [typingOpen, setTypingOpen] = useState(false);
  const [textDraft, setTextDraft] = useState("");
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [elapsedState, setElapsedState] = useState<{
    candidateId: string;
    seconds: number;
  }>({ candidateId: "", seconds: 0 });
  const [transcriptTranslation, setTranscriptTranslation] =
    useState<TranslationCacheEntry | null>(null);
  const [summaryTranslation, setSummaryTranslation] =
    useState<TranslationCacheEntry | null>(null);

  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);

  const isCallActive =
    session.callStatus !== "idle" && session.callStatus !== "complete";
  const candidateId = candidate?.id ?? "";

  const stopSampleAudio = useCallback(() => {
    const audio = sampleAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlayingSample(false);
  }, []);

  // Cleanup sample audio on unmount
  useEffect(() => {
    return () => {
      const audio = sampleAudioRef.current;
      if (audio) {
        audio.pause();
        audio.src = "";
        sampleAudioRef.current = null;
      }
    };
  }, []);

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

  const handleToggleSampleAudio = () => {
    if (isPlayingSample) {
      stopSampleAudio();
      return;
    }
    if (typeof window === "undefined") return;
    if (!sampleAudioRef.current) {
      const audio = new Audio(SAMPLE_AUDIO_SRC);
      audio.onended = () => setIsPlayingSample(false);
      audio.onerror = () => setIsPlayingSample(false);
      sampleAudioRef.current = audio;
    }
    const audio = sampleAudioRef.current;
    audio.currentTime = 0;
    setIsPlayingSample(true);
    void audio.play().catch(() => {
      setIsPlayingSample(false);
    });
  };

  const handleStartCall = () => {
    if (!compiledJd || !candidate) return;
    stopSampleAudio();
    onBeforeStartCall?.();
    setElapsedState({ candidateId: candidate.id, seconds: 0 });
    onTabChange("call");
    void session.startCall();
  };

  const handleRescreen = () => {
    if (!compiledJd || !candidate) return;
    stopSampleAudio();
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

  // Mobile back bar helper
  const mobileBackBar = onBackToList ? (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={onBackToList}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7DDD1] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5 text-[#57534E]" aria-hidden="true" />
        <span className="tabular-nums">
          All Applicants ({totalCandidates})
        </span>
      </button>
    </div>
  ) : null;

  // Empty State (no candidate selected)
  if (!candidate) {
    return (
      <div className="bg-[#FAF6F0] p-4 sm:p-6 lg:p-8 flex-1 min-w-0">
        <div className="max-w-3xl mx-auto space-y-5">
          {mobileBackBar}
          <div className="bg-white rounded-xl border border-[#E7DDD1] p-8 sm:p-10 shadow-[var(--shadow-card)] text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FDF1EC] border border-[#F2C7B6] mx-auto flex items-center justify-center">
              <Users className="w-5 h-5 text-[#C25934]" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[#1C1917]">
                {totalCandidates === 0
                  ? "Add applicants to start screening"
                  : "Select an applicant from the list"}
              </h2>
              <p className="text-sm text-[#57534E] max-w-md mx-auto leading-relaxed">
                Upload resumes to turn missing details into calm 3-minute voice
                screens with Asha, or explore our pre-loaded sample applicants.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {compiledJd && onTriggerUpload ? (
                <button
                  type="button"
                  onClick={onTriggerUpload}
                  className="rounded-lg bg-[#C25934] hover:bg-[#A64726] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Upload Resumes
                </button>
              ) : onLoadSampleApplicants ? (
                <button
                  type="button"
                  onClick={onLoadSampleApplicants}
                  className="rounded-lg bg-[#C25934] hover:bg-[#A64726] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Load Sample Applicants
                </button>
              ) : onOpenRoleBrief ? (
                <button
                  type="button"
                  onClick={onOpenRoleBrief}
                  className="rounded-lg bg-[#C25934] hover:bg-[#A64726] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  Set Up Role Brief
                </button>
              ) : null}

              {compiledJd && onTriggerUpload && onLoadSampleApplicants && (
                <button
                  type="button"
                  onClick={onLoadSampleApplicants}
                  className="rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
                >
                  Load Sample Applicants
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
  const metadataItems = [
    candidate.facts?.currentOrLastRole || candidate.fileName,
    candidate.facts?.location,
    experienceLabel,
    candidate.phone,
  ].filter((item): item is string => Boolean(item && item.trim()));

  const scorecard = candidate.scorecard;
  const isShortCallOrHold = Boolean(
    scorecard &&
      (scorecard.shortCallGuardTriggered ||
        scorecard.verdict === "HOLD" ||
        candidate.status === "Hold"),
  );

  // Strictly enforce ONE filled #C25934 CTA per viewport
  type HeaderPrimaryAction =
    | { kind: "start" }
    | { kind: "rescreen" }
    | { kind: "next" }
    | null;

  const headerPrimaryAction: HeaderPrimaryAction = (() => {
    if (isCallActive) return null;
    if (activeTab === "scorecard" && scorecardError) return null;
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

  const unknownFlags = candidate.flags.filter((f) => f.status === "unknown");
  const falseFlags = candidate.flags.filter((f) => f.status === "false");
  const meetsCount = candidate.flags.filter((f) => f.status === "true").length;
  const showFairChanceBanner = unknownFlags.length > 0 || falseFlags.length > 0;

  const effectiveStage = session.stage;
  const effectiveStage2Type =
    session.stage2Type ?? compiledJd?.stage2Type ?? "roleplay";
  const stage2Label =
    effectiveStage2Type === "roleplay"
      ? "Practical Role-Play"
      : "Practical Scenario";
  const displayLangName = getDisplayLanguageName(language);

  const orbStatusLine = (() => {
    if (session.callStatus === "starting") return "Connecting with Asha…";
    if (session.callStatus === "scoring")
      return "Wrapping up & building scorecard…";
    if (session.callStatus === "complete")
      return "Call complete — review transcript or scorecard";
    switch (session.deckState) {
      case "BARGE":
        return "Listening to you…";
      case "MIC":
        return session.isRecording
          ? "Listening — speak naturally"
          : session.recordingMode === "ptt"
            ? "Tap to Speak when ready"
            : "Listening — speak naturally";
      case "PRISM":
        return "Asha is thinking…";
      case "SPEAK":
        return "Asha is speaking";
      case "IDLE":
      default:
        return "Ready to call with Asha";
    }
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

  const hasLowConfidence = Boolean(
    scorecard?.confidences &&
      (scorecard.confidences.roleFit < 0.65 ||
        scorecard.confidences.communication < 0.65 ||
        scorecard.confidences.appliedRound < 0.65),
  );

  const auditFlags = scorecard?.updatedFlags ?? candidate.flags;

  return (
    <div className="bg-[#FAF6F0] p-4 sm:p-6 lg:p-8 flex-1 min-w-0">
      <div className="max-w-3xl mx-auto space-y-5">
        {mobileBackBar}

        {/* Candidate Header Card */}
        <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {/* 44px Initial Avatar */}
              <div
                aria-hidden="true"
                className={`w-11 h-11 rounded-full border flex items-center justify-center text-sm font-bold shrink-0 ${getAvatarTone(
                  candidate.name,
                )}`}
              >
                {getInitials(candidate.name)}
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-[#1C1917] leading-snug break-words">
                    {candidate.name}
                  </h1>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium leading-snug ${statusPill.className}`}
                  >
                    {statusPill.label}
                  </span>
                </div>

                {metadataItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-[#57534E] tabular-nums">
                    {metadataItems.map((item, idx) => (
                      <span
                        key={`${idx}-${item}`}
                        className="inline-flex items-center rounded-md bg-[#FAF6F0] border border-[#E7DDD1] px-2 py-0.5 leading-relaxed"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Header CTAs */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenCandidatePreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white px-3.5 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
              >
                <Eye
                  className="w-4 h-4 text-[#57534E] shrink-0"
                  aria-hidden="true"
                />
                <span>Candidate Preview</span>
              </button>

              {headerPrimaryAction?.kind === "start" && (
                <button
                  type="button"
                  disabled={!compiledJd}
                  title={
                    !compiledJd ? "Set up a role brief first" : undefined
                  }
                  onClick={handleStartCall}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C25934] hover:bg-[#A64726] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Start Voice Screen</span>
                </button>
              )}

              {headerPrimaryAction?.kind === "rescreen" && (
                <button
                  type="button"
                  disabled={!compiledJd}
                  onClick={handleRescreen}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C25934] hover:bg-[#A64726] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Re-screen Candidate</span>
                </button>
              )}

              {headerPrimaryAction?.kind === "next" && onNextUnscreened && (
                <button
                  type="button"
                  onClick={onNextUnscreened}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C25934] hover:bg-[#A64726] px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <span>Next Applicant</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Controlled 3-Tab Segmented Bar */}
        <nav
          aria-label="Applicant screening stages"
          className="border-b border-[#E7DDD1] flex items-center gap-1 sm:gap-2 overflow-x-auto"
          role="tablist"
        >
          {(
            [
              { id: "overview", label: "1. Overview" },
              { id: "call", label: "2. Live Call" },
              { id: "scorecard", label: "3. Scorecard" },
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
                className={`inline-flex items-center gap-2 px-2.5 sm:px-3.5 py-2.5 text-sm border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-[#C25934] text-[#9E4220] font-semibold"
                    : "border-transparent text-[#57534E] hover:text-[#1C1917] font-medium"
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === "call" && isCallActive && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-[#1F6E4A]"
                  />
                )}
                {tab.id === "scorecard" && scorecard && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-[#C25934]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-5" role="tabpanel" aria-label="Overview">
            {/* Fair-Chance Context Banner */}
            {showFairChanceBanner && (
              <div className="rounded-xl border border-[#F6DC9E] bg-[#FEF7E7] p-4 flex items-start gap-3">
                <Sparkles
                  className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-sm text-[#92400E] leading-relaxed">
                  {falseFlags.length > 0
                    ? `A keyword ATS would auto-reject on a paper gap. Parakh keeps ${firstName} in the running and verifies potential live in a 3-minute voice call.`
                    : `${unknownFlags.length} ${
                        unknownFlags.length === 1
                          ? "requirement wasn't"
                          : "requirements weren't"
                      } listed on the resume. Instead of filtering ${firstName} out, Asha will ask directly on the call.`}
                </p>
              </div>
            )}

            {/* Single-Source Resume Criteria Checklist */}
            <section className="bg-white rounded-xl border border-[#E7DDD1] shadow-[var(--shadow-card)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7DDD1] flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#1C1917]">
                  Resume Criteria Checklist
                </h2>
                {candidate.flags.length > 0 && (
                  <span className="text-xs text-[#78716C] tabular-nums">
                    {meetsCount} of {candidate.flags.length} on resume
                  </span>
                )}
              </div>

              {candidate.flags.length === 0 ? (
                <div className="px-5 py-6 text-sm text-[#78716C]">
                  No criteria evaluated yet. Set up your role brief to map
                  resume evidence.
                </div>
              ) : (
                <ul className="divide-y divide-[#E7DDD1]">
                  {candidate.flags.map((flag) => (
                    <li
                      key={`${candidate.id}-${flag.criterionId}`}
                      className="px-5 py-3.5 flex flex-col items-start sm:flex-row sm:items-start sm:justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[#1C1917] leading-snug">
                            {flag.label}
                          </span>
                          {flag.required === false && (
                            <span className="rounded-full bg-[#F3ECE3] px-2 py-0.5 text-[11px] font-medium text-[#78716C]">
                              Optional
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#57534E] leading-relaxed">
                          {flag.evidence}
                        </p>
                      </div>
                      <FlagBadge flag={flag} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Collapsible Planned Call Agenda Accordion */}
            <section className="bg-white rounded-xl border border-[#E7DDD1] overflow-hidden">
              <button
                type="button"
                aria-expanded={agendaOpen}
                onClick={() => setAgendaOpen((open) => !open)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF6F0]/60 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-[#1C1917]">
                    Planned Call Agenda
                  </div>
                  <div className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                    {candidate.probeQuestions.length}{" "}
                    {candidate.probeQuestions.length === 1
                      ? "follow-up question"
                      : "follow-up questions"}
                    {compiledJd?.stage2Enabled
                      ? ` · Includes ${stage2Label}`
                      : ""}
                  </div>
                </div>
                {agendaOpen ? (
                  <ChevronDown
                    className="w-4 h-4 text-[#78716C] shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-4 h-4 text-[#78716C] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>

              {agendaOpen && (
                <div className="px-5 pb-4 pt-3 border-t border-[#E7DDD1] space-y-3.5">
                  {candidate.probeQuestions.length > 0 ? (
                    <ol className="space-y-2 list-decimal list-inside text-sm text-[#1C1917] tracking-normal leading-relaxed">
                      {candidate.probeQuestions.map((question, idx) => (
                        <li key={`${idx}-${question}`}>{question}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-xs text-[#78716C]">
                      Asha will verify core role readiness and communication
                      fluency on the call.
                    </p>
                  )}

                  {compiledJd?.stage2Enabled && compiledJd.stage2Brief && (
                    <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0] p-3.5 space-y-1">
                      <div className="text-xs font-semibold text-[#9E4220]">
                        Part 2 · {stage2Label}
                      </div>
                      <p className="text-xs text-[#57534E] tracking-normal leading-relaxed">
                        {compiledJd.stage2Brief}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: LIVE CALL */}
        {activeTab === "call" && (
          <div className="space-y-5" role="tabpanel" aria-label="Live Call">
            {/* White Call Card */}
            <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
              {/* Top Row: Asha Badge + 2-Step Progress Pill + Turn & Elapsed Timer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-[#FDF1EC] border border-[#F2C7B6] flex items-center justify-center text-xs font-bold text-[#9E4220] shrink-0"
                  >
                    A
                  </span>
                  <span className="text-sm font-semibold text-[#1C1917] tracking-normal leading-relaxed">
                    Asha · {displayLangName}
                  </span>
                  <AshaSpeakingBars active={session.deckState === "SPEAK"} />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                      effectiveStage === 2
                        ? "border-[#F2C7B6] bg-[#FDF1EC] text-[#9E4220] font-semibold"
                        : "border-[#E7DDD1] bg-[#FAF6F0] text-[#57534E]"
                    }`}
                  >
                    {compiledJd && !compiledJd.stage2Enabled
                      ? "Quick Questions"
                      : effectiveStage === 2
                        ? `Part 2 of 2 · ${stage2Label}`
                        : "Part 1 of 2 · Quick Questions"}
                  </span>

                  <span className="inline-flex items-center gap-1.5 text-xs text-[#78716C] tabular-nums">
                    <span>
                      Turn {session.turnCount} / {session.maxTurns}
                    </span>
                    <span aria-hidden="true" className="text-[#D4C5B3]">
                      ·
                    </span>
                    <span>{formatClock(displayElapsedSec)}</span>
                  </span>
                </div>
              </div>

              {/* Centerpiece VoiceOrb + Warm State Line */}
              <div className="py-2 flex flex-col items-center gap-3">
                <VoiceOrb
                  deckState={session.deckState}
                  callStatus={session.callStatus}
                  meterAnalyserRef={session.meterAnalyserRef}
                  meterSourceKind={session.meterSourceKind}
                  size="md"
                />

                <div className="text-center space-y-1">
                  <p className="text-sm font-medium text-[#1C1917]">
                    {orbStatusLine}
                  </p>
                  {session.isRecording && (
                    <p className="text-xs font-medium text-[#1F6E4A] tabular-nums">
                      Recording · {formatClock(session.recordingSeconds)}
                    </p>
                  )}
                </div>
              </div>

              {/* Inline Mic Notice */}
              {session.micNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-[#F6DC9E] bg-[#FEF7E7] px-3.5 py-2.5 text-xs text-[#92400E] text-center leading-relaxed"
                >
                  {session.micNotice}
                </div>
              )}

              {/* Inline Session Error */}
              {session.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F5C2C2] bg-[#FDF0F0] px-4 py-3 text-xs text-[#9B2C2C] flex flex-wrap items-center justify-between gap-2.5"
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
                        className="rounded-lg border border-[#F2C7B6] bg-white px-2.5 py-1 text-xs font-semibold text-[#9E4220] hover:bg-[#FDF1EC] transition-colors cursor-pointer"
                      >
                        Add API Key
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={session.clearError}
                      className="text-xs font-medium text-[#9B2C2C] underline underline-offset-2 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* Call Control Bar (strictly wired to real useVoiceSession actions) */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {!isCallActive ? (
                  <>
                    <button
                      type="button"
                      disabled={!compiledJd}
                      title={
                        !compiledJd ? "Set up a role brief first" : undefined
                      }
                      onClick={handleStartCall}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                        headerPrimaryAction
                          ? "border border-[#D4C5B3] bg-white text-[#1C1917] hover:bg-[#F3ECE3]"
                          : "bg-[#C25934] hover:bg-[#A64726] text-white"
                      }`}
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {session.callStatus === "complete"
                          ? "Start New Call"
                          : "Start Voice Call"}
                      </span>
                    </button>

                    {session.callStatus === "idle" && (
                      <button
                        type="button"
                        onClick={handleToggleSampleAudio}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D4C5B3] bg-white px-4 py-2.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
                      >
                        {isPlayingSample ? (
                          <>
                            <Square
                              className="w-3.5 h-3.5 fill-current text-[#C25934]"
                              aria-hidden="true"
                            />
                            <span>Stop sample</span>
                          </>
                        ) : (
                          <>
                            <Play
                              className="w-3.5 h-3.5 fill-current text-[#C25934]"
                              aria-hidden="true"
                            />
                            <span>Hear Asha (8s Hinglish sample)</span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {/* Mode Toggle: Hands-Free | Tap to Speak */}
                    <div
                      role="group"
                      aria-label="Voice input mode"
                      className="inline-flex items-center rounded-full border border-[#E7DDD1] bg-[#FAF6F0] p-0.5 text-xs"
                    >
                      <button
                        type="button"
                        aria-pressed={session.recordingMode === "vad"}
                        onClick={() => session.setRecordingMode("vad")}
                        className={`rounded-full px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          session.recordingMode === "vad"
                            ? "bg-white text-[#1C1917] shadow-xs"
                            : "text-[#57534E] hover:text-[#1C1917]"
                        }`}
                      >
                        Hands-Free
                      </button>
                      <button
                        type="button"
                        aria-pressed={session.recordingMode === "ptt"}
                        onClick={() => session.setRecordingMode("ptt")}
                        className={`rounded-full px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                          session.recordingMode === "ptt"
                            ? "bg-white text-[#1C1917] shadow-xs"
                            : "text-[#57534E] hover:text-[#1C1917]"
                        }`}
                      >
                        Tap to Speak
                      </button>
                    </div>

                    {/* Active Recording -> Done Speaking / Send */}
                    {session.isRecording && (
                      <button
                        type="button"
                        onClick={session.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1F6E4A] hover:bg-[#165237] px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Done Speaking / Send</span>
                      </button>
                    )}

                    {/* Speaking -> Interrupt */}
                    {session.callStatus === "speaking" && (
                      <button
                        type="button"
                        onClick={session.bargeInStop}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
                      >
                        <VolumeX
                          className="w-4 h-4 text-[#57534E] shrink-0"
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
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#C25934] hover:bg-[#A64726] px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                        >
                          <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Tap to Speak</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            void session.startRecording();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
                        >
                          <Mic
                            className="w-4 h-4 text-[#57534E] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Speak Now</span>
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
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#C53030] hover:bg-[#9B2C2C] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
                    >
                      <PhoneOff
                        className="w-4 h-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>End &amp; Score</span>
                    </button>
                  </>
                )}
              </div>

              {/* Quiet Collapsible Prefer Typing Drawer */}
              <div className="border-t border-[#E7DDD1] pt-3">
                <button
                  type="button"
                  aria-expanded={typingOpen}
                  onClick={() => setTypingOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#78716C] hover:text-[#1C1917] transition-colors cursor-pointer"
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
                        className="flex-1 min-w-0 rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/60 px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] tracking-normal leading-relaxed focus:outline-none focus:border-[#C25934] focus:bg-white disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        disabled={!canSendText || !textDraft.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Send</span>
                      </button>
                    </form>

                    {/* Recruiter-only role-aware quick-reply test chips */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#78716C]">
                        Quick test replies (Recruiter mode only)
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
                            className="rounded-full border border-[#E7DDD1] bg-[#FAF6F0] hover:bg-[#F3ECE3] hover:border-[#D4C5B3] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 text-xs text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer text-left"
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

            {/* Live & Saved Transcript Card */}
            <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DDD1] pb-3">
                <div className="flex items-baseline gap-2">
                  <h2 className="font-display text-sm font-bold text-[#1C1917]">
                    Conversation Transcript
                  </h2>
                  {displayTranscript.length > 0 && (
                    <span className="text-xs text-[#78716C] tabular-nums">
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
                    label="Translate Transcript"
                  />
                )}
              </div>

              {displayTranscript.length === 0 ? (
                <p className="text-sm text-[#78716C] text-center py-6">
                  Transcript will appear here live as Asha and {firstName}{" "}
                  speak.
                </p>
              ) : activeTranscriptTranslation ? (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FAF6F0] p-4 space-y-2">
                  <div className="text-sm text-[#1C1917] whitespace-pre-line tracking-normal leading-relaxed">
                    {activeTranscriptTranslation.text}
                  </div>
                  {activeTranscriptTranslation.truncatedNote && (
                    <p className="text-xs text-[#78716C]">
                      {activeTranscriptTranslation.truncatedNote}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {displayTranscript.map((turn, idx) => {
                    const isAsha = turn.role === "interviewer";
                    const showStage2Divider =
                      firstStage2Index !== -1 && idx === firstStage2Index;

                    return (
                      <div
                        key={`${turn.role}-${turn.turnNumber}-${idx}`}
                        className="space-y-3"
                      >
                        {showStage2Divider && (
                          <div className="flex items-center gap-3 py-1">
                            <span
                              aria-hidden="true"
                              className="h-px flex-1 bg-[#E7DDD1]"
                            />
                            <span className="text-xs font-medium text-[#9E4220] px-2">
                              Part 2 · {stage2Label}
                            </span>
                            <span
                              aria-hidden="true"
                              className="h-px flex-1 bg-[#E7DDD1]"
                            />
                          </div>
                        )}

                        <div
                          className={`flex flex-col ${
                            isAsha ? "items-start" : "items-end"
                          }`}
                        >
                          <span
                            className={`text-[11px] mb-1 px-1 ${
                              isAsha
                                ? "font-semibold text-[#9E4220]"
                                : "font-medium text-[#78716C]"
                            }`}
                          >
                            {isAsha ? "Asha" : candidate.name}
                          </span>
                          <div
                            className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm text-[#1C1917] tracking-normal leading-relaxed ${
                              isAsha
                                ? "rounded-tl-sm bg-[#FDF1EC] border border-[#F2C7B6]/70"
                                : "rounded-tr-sm bg-[#F3ECE3] border border-[#E7DDD1]"
                            }`}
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
          </div>
        )}

        {/* TAB 3: SCORECARD */}
        {activeTab === "scorecard" && (
          <div className="space-y-5" role="tabpanel" aria-label="Scorecard">
            {isScoring ? (
              <section className="bg-white rounded-xl border border-[#E7DDD1] p-8 sm:p-10 shadow-[var(--shadow-card)] text-center space-y-3">
                <Loader2
                  className="w-7 h-7 text-[#C25934] animate-spin mx-auto"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-[#1C1917]">
                  Building calibrated scorecard from the conversation…
                </h2>
                <p className="text-xs text-[#78716C] max-w-sm mx-auto leading-relaxed">
                  Checking role requirements against what {firstName} shared and
                  pulling verbatim quotes.
                </p>
              </section>
            ) : scorecardError ? (
              <section
                role="alert"
                className="bg-white rounded-xl border border-[#F5C2C2] p-6 shadow-[var(--shadow-card)] space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="w-5 h-5 text-[#C53030] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h2 className="font-display text-base font-bold text-[#1C1917]">
                      Couldn&apos;t generate scorecard
                    </h2>
                    <p className="text-sm text-[#9B2C2C] leading-relaxed">
                      {scorecardError.message}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onRetryScoring}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C25934] hover:bg-[#A64726] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Retry Scoring</span>
                  </button>
                  {scorecardError.canUseByok && (
                    <button
                      type="button"
                      onClick={onOpenInspector}
                      className="rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
                    >
                      Add API Key
                    </button>
                  )}
                </div>
              </section>
            ) : !scorecard ? (
              <section className="bg-white rounded-xl border border-[#E7DDD1] p-8 sm:p-10 shadow-[var(--shadow-card)] text-center space-y-4">
                <div className="space-y-1.5">
                  <h2 className="font-display text-base font-bold text-[#1C1917]">
                    No scorecard yet
                  </h2>
                  <p className="text-sm text-[#57534E] max-w-md mx-auto leading-relaxed">
                    Run a 3-minute voice call to generate an evidence-backed
                    hiring scorecard.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange("call")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
                >
                  <span>Go to Live Call</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </section>
            ) : (
              <>
                {/* Short-Call Guard Alert */}
                {scorecard.shortCallGuardTriggered && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#F6DC9E] bg-[#FEF7E7] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle
                        className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-[#92400E]">
                          Short call — fewer than 2 answers captured
                        </div>
                        <p className="text-xs text-[#92400E]/90 leading-relaxed">
                          Not enough conversation was captured for a reliable
                          shortlist. Run a fresh screen with {firstName}.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!compiledJd}
                      onClick={handleRescreen}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#B45309] bg-white hover:bg-[#FEF3C7] disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-[#92400E] transition-colors shrink-0 cursor-pointer"
                    >
                      <RotateCcw
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Re-screen Candidate</span>
                    </button>
                  </div>
                )}

                {/* Verdict Hero Card */}
                {(() => {
                  const verdictMeta = getVerdictMeta(scorecard.verdict);
                  return (
                    <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 shadow-[var(--shadow-card)] space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${verdictMeta.badgeClass}`}
                          >
                            {scorecard.verdict === "SHORTLIST" ? (
                              <CheckCircle2
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                            ) : scorecard.verdict === "HOLD" ? (
                              <Clock
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <XCircle
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>{verdictMeta.label}</span>
                          </span>

                          {hasLowConfidence && (
                            <span className="inline-flex items-center rounded-full border border-[#F6DC9E] bg-[#FEF7E7] px-3 py-1 text-xs font-medium text-[#92400E]">
                              Moderate confidence — review candidate quotes
                              below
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
                            label="Translate Summary"
                          />
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-sm text-[#1C1917] tracking-normal leading-relaxed">
                          {activeSummaryTranslation
                            ? activeSummaryTranslation.text
                            : summarySourceText ||
                              "Scorecard generated from the completed voice screening."}
                        </p>
                        {activeSummaryTranslation?.truncatedNote && (
                          <p className="text-xs text-[#78716C]">
                            {activeSummaryTranslation.truncatedNote}
                          </p>
                        )}
                      </div>
                    </section>
                  );
                })()}

                {/* 4 Score Progress Bars */}
                <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 shadow-[var(--shadow-card)]">
                  <div className="grid sm:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          label: "Role Fit",
                          value: clampScore(scorecard.scores.roleFit),
                          barColor: "bg-[#C25934]",
                        },
                        {
                          label: "Communication",
                          value: clampScore(scorecard.scores.communication),
                          barColor: "bg-[#C25934]",
                        },
                        {
                          label: "Applied Round",
                          value: clampScore(scorecard.scores.appliedRound),
                          barColor: "bg-[#1F6E4A]",
                        },
                        {
                          label: "Requirements Match",
                          value: clampScore(scorecard.scores.policyMatch),
                          barColor: "bg-[#1F6E4A]",
                        },
                      ] as const
                    ).map((metric) => (
                      <div key={metric.label} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-medium text-[#57534E]">
                            {metric.label}
                          </span>
                          <span className="text-sm font-semibold text-[#1C1917] tabular-nums">
                            {metric.value}/100
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3ECE3] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${metric.barColor} transition-all duration-500`}
                            style={{ width: `${metric.value}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Updated Requirements Status */}
                {auditFlags.length > 0 && (
                  <section className="bg-white rounded-xl border border-[#E7DDD1] shadow-[var(--shadow-card)] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#E7DDD1]">
                      <h2 className="font-display text-sm font-bold text-[#1C1917]">
                        Updated Requirements Status
                      </h2>
                    </div>
                    <ul className="divide-y divide-[#E7DDD1]">
                      {auditFlags.map((flag) => {
                        const paperStatus = candidate.facts
                          ? (candidate.facts.criterionClaims?.[flag.criterionId]
                              ?.status ?? "unknown")
                          : undefined;
                        const verifiedLive =
                          paperStatus === "unknown" && flag.status === "true";

                        return (
                          <li
                            key={`${candidate.id}-audit-${flag.criterionId}`}
                            className="px-5 py-3.5 flex flex-col items-start sm:flex-row sm:items-start sm:justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-[#1C1917] leading-snug">
                                  {flag.label}
                                </span>
                                {flag.required === false && (
                                  <span className="rounded-full bg-[#F3ECE3] px-2 py-0.5 text-[11px] font-medium text-[#78716C]">
                                    Optional
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#57534E] leading-relaxed">
                                {flag.evidence}
                              </p>
                            </div>
                            <FlagBadge
                              flag={flag}
                              confirmedOnCall={verifiedLive}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {/* Verbatim Candidate Quotes */}
                <section className="bg-white rounded-xl border border-[#E7DDD1] p-5 shadow-[var(--shadow-card)] space-y-3">
                  <h2 className="font-display text-sm font-bold text-[#1C1917]">
                    Verbatim Quotes
                  </h2>
                  {scorecard.quotes.length > 0 ? (
                    <div className="space-y-3">
                      {scorecard.quotes.map((quote, idx) => (
                        <blockquote
                          key={`${idx}-${quote}`}
                          className="border-l-2 border-[#C25934] pl-3.5 py-0.5 text-sm text-[#1C1917] italic tracking-normal leading-relaxed"
                        >
                          &ldquo;{quote}&rdquo;
                        </blockquote>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#78716C]">
                      No verbatim quotes were captured from this call.
                    </p>
                  )}
                </section>

                {/* Scorecard Footer */}
                <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTabChange("call")}
                      className="rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
                    >
                      View Transcript
                    </button>
                    <button
                      type="button"
                      onClick={onOpenInspector}
                      className="text-xs font-medium text-[#78716C] hover:text-[#1C1917] underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      View AI confidence breakdown
                    </button>
                  </div>

                  {hasNextUnscreened && onNextUnscreened && (
                    <button
                      type="button"
                      onClick={onNextUnscreened}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors cursor-pointer"
                    >
                      <span>Next Unscreened Applicant</span>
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
