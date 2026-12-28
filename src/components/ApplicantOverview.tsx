"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  HelpCircle,
  Minus,
  Phone,
  RotateCcw,
} from "lucide-react";
import type { CandidateRecord, CompiledJD, PolicyFlag } from "@/lib/types";

export interface ApplicantOverviewProps {
  candidate: CandidateRecord;
  compiledJd: CompiledJD | null;
  firstName: string;
  languageName: string;
  stage2Label: string;
  isCallActive: boolean;
  /** Set when there is another applicant waiting to be screened. */
  onNextUnscreened?: () => void;
  onStartCall: () => void;
  onRescreen: () => void;
  onOpenCall: () => void;
  onOpenScorecard: () => void;
  /** Set when the last call is saved but was never scored. */
  onScoreSavedCall?: () => void;
}

const PRIMARY_BUTTON = "bg-action text-white hover:bg-action-hover";
const SECONDARY_BUTTON =
  "border border-line-strong bg-white text-ink hover:bg-subtle";

/** Overview tab: what still needs asking (loud) next to what is known (quiet). */
export function ApplicantOverview(props: ApplicantOverviewProps) {
  const { candidate, firstName, onScoreSavedCall } = props;
  const isScreened = Boolean(candidate.scorecard);
  const flags = candidate.scorecard?.updatedFlags ?? candidate.flags;
  const knownFlags = isScreened
    ? flags
    : flags.filter((flag) => flag.status === "true");

  return (
    <div
      role="tabpanel"
      aria-label="Overview"
      className="grid items-start gap-6 xl:grid-cols-[1.15fr_1fr]"
    >
      <div className="min-w-0 space-y-6">
        {onScoreSavedCall && (
          <UnscoredCallNotice
            firstName={firstName}
            hasOlderScorecard={isScreened}
            onScoreSavedCall={onScoreSavedCall}
          />
        )}
        {isScreened ? <ResultPanel {...props} /> : <AskPanel {...props} />}
      </div>

      <section aria-labelledby="known-heading" className="min-w-0 xl:pt-3">
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h2
            id="known-heading"
            className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
          >
            {isScreened ? "Requirements" : "Already on the resume"}
          </h2>
          {flags.length > 0 && (
            <p className="text-sm text-ink-secondary tabular-nums">
              {flags.filter((flag) => flag.status === "true").length} of{" "}
              {flags.length}
              {isScreened ? " covered" : ""}
            </p>
          )}
        </div>

        {knownFlags.length === 0 ? (
          <p className="mt-4 px-1 text-base leading-relaxed text-ink-secondary">
            {flags.length === 0
              ? "Nothing checked yet. Add a job description to build the checklist."
              : "The resume doesn’t confirm any requirement yet. Asha will cover them on the call."}
          </p>
        ) : (
          <RequirementList flags={knownFlags} className="mt-3" />
        )}
      </section>
    </div>
  );
}

/** The last call finished and is saved, but scoring failed or was cut off. */
export function UnscoredCallNotice({
  firstName,
  hasOlderScorecard = false,
  onScoreSavedCall,
}: {
  firstName: string;
  hasOlderScorecard?: boolean;
  onScoreSavedCall: () => void;
}) {
  return (
    <section
      aria-labelledby="unscored-heading"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-warm-border bg-warm-soft p-6 text-ink"
    >
      <div className="min-w-0 max-w-prose space-y-1">
        <h2
          id="unscored-heading"
          className="font-display text-xl font-bold tracking-[-0.02em]"
        >
          {firstName}&rsquo;s last call isn&rsquo;t scored yet
        </h2>
        <p className="text-base leading-relaxed text-ink-secondary">
          {hasOlderScorecard
            ? "The call is saved. The scorecard you see is from an earlier call."
            : "The call is saved, so there’s no need to call again."}
        </p>
      </div>
      <button
        type="button"
        onClick={onScoreSavedCall}
        className="inline-flex min-h-12 shrink-0 items-center rounded-lg bg-action px-5 text-base font-semibold text-white transition-colors hover:bg-action-hover cursor-pointer"
      >
        Score this call
      </button>
    </section>
  );
}

/** Parakh's sound bars, as a quiet reminder that the next step is a voice call. */
const SOUND_BARS = [
  34, 52, 78, 46, 28, 12, 70, 92, 58, 66, 48, 74, 38, 54, 86, 62, 30, 14, 44, 80,
  56, 100, 64, 42, 72, 36, 58, 90, 50, 68, 26, 12, 60, 84, 46, 70, 40, 54, 30, 18,
] as const;

/** Before the call: the open questions, and the button that answers them. */
function AskPanel({
  candidate,
  compiledJd,
  firstName,
  languageName,
  stage2Label,
  isCallActive,
  onStartCall,
  onOpenCall,
  onScoreSavedCall,
}: ApplicantOverviewProps) {
  const [planOpen, setPlanOpen] = useState(false);
  const gaps = candidate.flags.filter((flag) => flag.status !== "true");
  const hasStage2 = Boolean(compiledJd?.stage2Enabled);

  return (
    <section
      aria-labelledby="ask-heading"
      className="min-w-0 overflow-hidden rounded-xl border border-line bg-white text-ink"
    >
      <div className="space-y-5 p-6 sm:p-8">
        <div aria-hidden="true" className="flex h-12 items-center gap-1">
          {SOUND_BARS.map((height, index) => (
            <span
              key={index}
              className="animate-bar-rise w-1 rounded-full bg-brand"
              style={{
                height: `${height}%`,
                animationDelay: `${Math.abs(index - SOUND_BARS.length / 2) * 14}ms`,
              }}
            />
          ))}
        </div>
        <h2
          id="ask-heading"
          className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[28px]"
        >
          {gaps.length > 0
            ? `${gaps.length} ${
                gaps.length === 1 ? "thing" : "things"
              } Asha still needs to ask ${firstName}`
            : `${firstName}’s resume covers everything. Asha will hear it first-hand.`}
        </h2>

        {gaps.length > 0 && (
          <ul className="space-y-2.5">
            {gaps.map((flag) => (
              <li
                key={flag.criterionId}
                className="rounded-lg border border-line bg-canvas px-4 py-3.5"
              >
                <p className="text-base font-semibold leading-snug">
                  {flag.label}
                  {flag.required === false && (
                    <span className="font-normal text-ink-muted"> (optional)</span>
                  )}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                  {flag.evidence}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1">
          <button
            type="button"
            disabled={!compiledJd}
            title={!compiledJd ? "Add a job description first" : undefined}
            onClick={isCallActive ? onOpenCall : onStartCall}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
              onScoreSavedCall ? SECONDARY_BUTTON : PRIMARY_BUTTON
            }`}
          >
            <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
            {isCallActive
              ? "Return to the call"
              : onScoreSavedCall
                ? "Call again"
                : "Start voice screen"}
          </button>
          <p className="text-sm text-ink-secondary">
            About 3 minutes, in {languageName}
          </p>
        </div>
      </div>

      <div className="border-t border-line">
        <button
          type="button"
          aria-expanded={planOpen}
          onClick={() => setPlanOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas focus-visible:-outline-offset-4 sm:px-8 cursor-pointer"
        >
          Full call plan
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 transition-transform duration-200 ${
              planOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {planOpen && (
          <div className="space-y-4 px-6 pb-6 text-base leading-relaxed text-ink-secondary sm:px-8 sm:pb-8">
            {candidate.probeQuestions.length > 0 ? (
              <ol className="list-decimal space-y-2 pl-5">
                {candidate.probeQuestions.map((question, index) => (
                  <li key={`${index}-${question}`}>{question}</li>
                ))}
              </ol>
            ) : (
              <p>Asha will check role readiness and spoken communication.</p>
            )}
            {hasStage2 && compiledJd?.stage2Brief && (
              <div>
                <p className="font-semibold text-ink">Then: {stage2Label}</p>
                <p className="mt-1">{compiledJd.stage2Brief}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** After the call: the outcome and the next step. */
function ResultPanel({
  candidate,
  compiledJd,
  firstName,
  isCallActive,
  onNextUnscreened,
  onRescreen,
  onOpenCall,
  onOpenScorecard,
  onScoreSavedCall,
}: ApplicantOverviewProps) {
  const scorecard = candidate.scorecard;
  if (!scorecard) return null;

  const isShort = scorecard.shortCallGuardTriggered;
  const isHold = isShort || scorecard.verdict === "HOLD";
  const isShortlist = !isHold && scorecard.verdict === "SHORTLIST";

  // A real "hold": the recruiter should read the scorecard before calling again.
  const isReview = isHold && !isShort && !isCallActive;

  const title = isShort
    ? "That call was too short to judge"
    : isHold
      ? `${firstName} needs your review`
      : isShortlist
        ? `${firstName} is shortlisted`
        : `${firstName} isn’t a fit for this job`;
  const body = isShort
    ? `Asha heard fewer than two answers, so ${firstName} hasn’t been scored fairly yet. Run the call again.`
    : scorecard.policyReasons.join(" ") ||
      "The scorecard has the details from the call.";

  const outcome = isShort
    ? { label: "Not scored yet", className: "bg-warm-soft text-warm-text border-warm-border" }
    : isHold
      ? { label: "On hold", className: "bg-warm-soft text-warm-text border-warm-border" }
      : isShortlist
        ? { label: "Shortlisted", className: "bg-success-soft text-success-text border-success-border" }
        : { label: "Not a fit", className: "bg-subtle text-ink-secondary border-line" };
  const secondary = SECONDARY_BUTTON;
  // One main button per screen: an unscored call takes it.
  const primary = onScoreSavedCall ? secondary : PRIMARY_BUTTON;

  return (
    <section
      aria-labelledby="result-heading"
      className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-6 text-ink sm:p-8"
    >
      <p
        className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-semibold ${outcome.className}`}
      >
        {outcome.label}
      </p>
      <h2
        id="result-heading"
        className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[28px]"
      >
        {title}
      </h2>
      <p className="max-w-prose text-base leading-relaxed text-ink-secondary">
        {body}
      </p>
      <div className="flex flex-wrap gap-3 pt-1">
        {isCallActive ? (
          <button
            type="button"
            onClick={onOpenCall}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors cursor-pointer ${primary}`}
          >
            <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
            Return to the call
          </button>
        ) : isShort ? (
          <button
            type="button"
            disabled={!compiledJd}
            onClick={onRescreen}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${primary}`}
          >
            <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
            Call {firstName} again
          </button>
        ) : !isHold && onNextUnscreened ? (
          <button
            type="button"
            onClick={onNextUnscreened}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors cursor-pointer ${primary}`}
          >
            Next applicant
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onOpenScorecard}
          className={`inline-flex min-h-12 items-center rounded-lg px-5 text-base font-semibold transition-colors cursor-pointer ${
            isReview ? primary : secondary
          }`}
        >
          {isReview ? "Review scorecard" : "See scorecard"}
        </button>
        {isReview && (
          <button
            type="button"
            disabled={!compiledJd}
            onClick={onRescreen}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${secondary}`}
          >
            Call {firstName} again
          </button>
        )}
      </div>
    </section>
  );
}

const STATUS_ICON = {
  true: { icon: Check, className: "bg-success-soft text-success", label: "Covered" },
  unknown: {
    icon: HelpCircle,
    className: "bg-warm-soft text-warm-text",
    label: "Still open",
  },
  false: {
    icon: Minus,
    className: "bg-subtle text-ink-secondary",
    label: "Not met yet",
  },
} as const;

export function RequirementList({
  flags,
  confirmedIds,
  className = "",
}: {
  flags: PolicyFlag[];
  /** Criteria the resume missed but the call confirmed. */
  confirmedIds?: ReadonlySet<string>;
  className?: string;
}) {
  return (
    <ul className={`divide-y divide-line ${className}`}>
      {flags.map((flag) => {
        const status = STATUS_ICON[flag.status];
        const Icon = status.icon;
        const confirmed = confirmedIds?.has(flag.criterionId) ?? false;
        return (
          <li key={flag.criterionId} className="flex items-start gap-3.5 px-1 py-4">
            <span
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${status.className}`}
            >
              <Icon className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              <span className="sr-only">{status.label}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold leading-snug text-ink">
                {flag.label}
                {flag.required === false && (
                  <span className="font-normal text-ink-muted"> (optional)</span>
                )}
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">
                {flag.evidence}
              </p>
              {(confirmed || flag.status !== "true") && (
                <p
                  className={`mt-1 text-sm font-semibold ${
                    confirmed
                      ? "text-success-text"
                      : flag.status === "unknown"
                        ? "text-warm-text"
                        : "text-ink-secondary"
                  }`}
                >
                  {confirmed ? "Confirmed on the call" : status.label}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
