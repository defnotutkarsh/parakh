"use client";

import { AlertTriangle, Download, Loader2 } from "lucide-react";
import type {
  CandidateRecord,
  PolicyFlag,
  PrismScorecard,
  ThreeValued,
} from "@/lib/types";

export interface ScorecardColumnProps {
  candidate: CandidateRecord | null;
  roleTitle: string;
  totalCandidates: number;
  retryCount: number;
  isScoring?: boolean;
  scorecardError?: { message: string; canUseByok?: boolean } | null;
  focusHighlight?: boolean;
  hiddenOnMobile?: boolean;
  onExportResultsCsv: () => void;
  onExportRetryCsv: () => void;
  onOpenByok?: () => void;
}

const VERDICT_META: Record<
  PrismScorecard["verdict"],
  { label: string; dot: string }
> = {
  SHORTLIST: { label: "Shortlist", dot: "bg-[#17663A]" },
  HOLD: { label: "Hold", dot: "bg-[#E85D04]" },
  REJECT: { label: "Reject", dot: "bg-[#A61B1B]" },
};

const FLAG_GLYPH: Record<
  ThreeValued,
  { symbol: string; color: string; label: string }
> = {
  true: { symbol: "✓", color: "text-[#17663A]", label: "Verified on resume" },
  unknown: {
    symbol: "?",
    color: "text-[#B84700]",
    label: "Unknown — needs voice probe",
  },
  false: { symbol: "✕", color: "text-[#A61B1B]", label: "Gap on resume" },
};

function PrismProbHistogram({
  bins,
  lead,
  label,
}: {
  bins: number[];
  lead: boolean;
  label: string;
}) {
  const safeBins = bins.slice(0, 5).map((v) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0,
  );
  const maxVal = Math.max(...safeBins, 0);
  const peakIdx = maxVal > 0 ? safeBins.indexOf(maxVal) : -1;

  return (
    <svg
      width="45"
      height="14"
      viewBox="0 0 45 14"
      role="img"
      aria-label={`${label} 5-bin calibrated Prism probability distribution`}
      className="shrink-0"
    >
      <line x1="1" y1="13.5" x2="44" y2="13.5" stroke="#E6E1D8" strokeWidth="1" />
      {safeBins.map((prob, idx) => {
        const barHeight = maxVal > 0 ? Math.max(2, Math.round(prob * 12)) : 2;
        const y = 13 - barHeight;
        const fill =
          idx === peakIdx ? (lead ? "#E85D04" : "#141413") : "#D6CFC2";
        return (
          <rect
            key={idx}
            x={1 + idx * 9}
            y={y}
            width="7"
            height={barHeight}
            rx="0.5"
            fill={fill}
          />
        );
      })}
    </svg>
  );
}

function PolicyFlagRow({
  flag,
  verifiedLive = false,
}: {
  flag: PolicyFlag;
  verifiedLive?: boolean;
}) {
  const glyph = FLAG_GLYPH[flag.status];
  return (
    <li className="py-2 flex items-start gap-2.5">
      <span
        aria-label={verifiedLive ? "Verified live during voice screen" : glyph.label}
        title={verifiedLive ? "Verified live during voice screen" : glyph.label}
        className={`font-mono text-xs font-semibold leading-5 w-3.5 text-center shrink-0 ${glyph.color}`}
      >
        {glyph.symbol}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="text-xs font-medium text-[#141413] leading-snug">
            {flag.label}
          </span>
          <div className="inline-flex items-center gap-1.5 shrink-0">
            {verifiedLive && (
              <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#17663A] border border-[#BBE5C8] bg-[#E7F5EC] px-1 py-px rounded-[2px]">
                VERIFIED LIVE
              </span>
            )}
            {flag.required !== false && (
              <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#5C5954]">
                REQ
              </span>
            )}
          </div>
        </div>
        {flag.evidence && (
          <p className="text-[11px] text-[#5C5954] leading-snug mt-0.5">
            {flag.evidence}
          </p>
        )}
      </div>
    </li>
  );
}

export function ScorecardColumn({
  candidate,
  roleTitle,
  totalCandidates,
  retryCount,
  isScoring = false,
  scorecardError = null,
  focusHighlight = false,
  hiddenOnMobile = false,
  onExportResultsCsv,
  onExportRetryCsv,
  onOpenByok,
}: ScorecardColumnProps) {
  const scorecard = candidate?.scorecard;
  const scoringGate = (
    scorecard as (PrismScorecard & { scoringGate?: string }) | undefined
  )?.scoringGate;
  const isInsufficientData = Boolean(
    scoringGate === "insufficient_data" || scorecard?.shortCallGuardTriggered,
  );

  const lowConfidence = Boolean(
    isInsufficientData ||
      (scorecard?.confidences &&
        (scorecard.confidences.roleFit < 0.65 ||
          scorecard.confidences.communication < 0.65 ||
          scorecard.confidences.appliedRound < 0.65)),
  );

  const canExportResults = totalCandidates > 0;
  const canExportRetry = retryCount > 0;

  const auditFlags = scorecard?.updatedFlags ?? candidate?.flags ?? [];

  return (
    <section
      className={`lg:col-span-3 w-full lg:h-full lg:min-h-0 lg:overflow-hidden ${
        hiddenOnMobile ? "hidden lg:flex" : "flex"
      } flex-col bg-[#FAF8F5] ${
        focusHighlight ? "border-t-2 border-t-[#E85D04] lg:border-t-0" : ""
      }`}
    >
      {/* Scoring In-Progress Hairline Strip */}
      {isScoring && (
        <div
          role="status"
          className="shrink-0 px-5 py-2.5 border-b border-[#E6E1D8] bg-[#FFFFFF] flex items-center gap-2"
        >
          <Loader2
            className="w-3.5 h-3.5 animate-spin stroke-[#E85D04] shrink-0"
            aria-hidden="true"
          />
          <span className="font-mono text-[10.5px] text-[#141413]">
            Evaluating transcript via Sarvam Prism + 105B...
          </span>
        </div>
      )}

      {/* Scorecard Error Alert */}
      {scorecardError && (
        <div
          role="alert"
          className="shrink-0 px-5 py-2.5 border-b border-[#F6C8C8] bg-[#FDECEC] flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-[11px] text-[#A61B1B] leading-snug">
            {scorecardError.message}
          </span>
          {scorecardError.canUseByok && onOpenByok && (
            <button
              type="button"
              onClick={onOpenByok}
              className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#B84700] underline cursor-pointer shrink-0"
            >
              Use BYOK
            </button>
          )}
        </div>
      )}

      {!candidate ? (
        <>
          <div className="shrink-0 px-5 py-4 border-b border-[#E6E1D8]">
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
              03 / DOSSIER
            </span>
            <h2 className="mt-2 font-serif text-[24px] leading-tight font-normal text-[#141413]">
              No candidate loaded
            </h2>
          </div>
          <div className="flex-1 min-h-0 lg:overflow-y-auto px-5 py-3.5">
            <p className="text-xs text-[#5C5954] leading-relaxed">
              Upload a resume PDF or load the 0-credit sample campaign to
              inspect deterministic policy flags before running a live screen.
            </p>
          </div>
        </>
      ) : !scorecard ? (
        /* HONEST PRE-CALL DOSSIER (No fake Shortlist score before a voice call!) */
        <>
          <div className="shrink-0 px-5 py-4 border-b border-[#E6E1D8]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                03 / PRE-CALL DOSSIER
              </span>
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#B84700]">
                UNSCREENED
              </span>
            </div>

            <div className="mt-3">
              <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                STATUS
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full bg-[#E85D04] shrink-0"
                  aria-hidden="true"
                />
                <h2 className="font-serif text-[24px] leading-tight tracking-tight font-normal text-[#141413]">
                  Awaiting Voice Screen
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-[#5C5954] leading-snug break-words">
                {candidate.name} ·{" "}
                {candidate.facts?.currentOrLastRole || roleTitle}
              </p>
              {(candidate.phone || candidate.facts?.location) && (
                <p className="mt-1 font-mono text-[10.5px] text-[#5C5954] tabular-nums">
                  {[candidate.phone, candidate.facts?.location]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </div>

          {/* Scrollable Pre-Call Body: Resume Policy Flags + Probe Triggers */}
          <div className="flex-1 min-h-0 lg:overflow-y-auto">
            <div className="px-5 py-3.5 border-b border-[#E6E1D8]">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#E6E1D8]">
                <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                  RESUME POLICY FLAGS
                </span>
                <span className="font-mono text-[10px] text-[#5C5954]">
                  ✓ / ? / ✕
                </span>
              </div>

              {candidate.flags.length > 0 ? (
                <ul className="divide-y divide-[#EFEAE2]">
                  {candidate.flags.map((flag) => (
                    <PolicyFlagRow key={flag.criterionId} flag={flag} />
                  ))}
                </ul>
              ) : (
                <p className="py-2.5 text-xs text-[#5C5954]">
                  No policy flags evaluated yet.
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 flex flex-col gap-3">
              <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                PROBE TRIGGERS
              </div>
              {candidate.probeQuestions.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {candidate.probeQuestions.map((probe, idx) => (
                    <p
                      key={`${idx}-${probe}`}
                      className="border-l-2 border-[#E85D04] pl-3 text-xs leading-relaxed text-[#141413]"
                    >
                      {probe}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#5C5954]">
                  All criteria verified on paper — ready to confirm live.
                </p>
              )}
            </div>
          </div>
        </>
      ) : (
        /* LIVE POST-CALL PRISM SCORECARD */
        <>
          <div className="shrink-0 px-5 py-3.5 border-b border-[#E6E1D8]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                {focusHighlight && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                    aria-hidden="true"
                  />
                )}
                03 / PRISM SCORECARD
              </span>
              {scorecard.candidateTurns !== undefined && (
                <span className="font-mono text-[10px] tabular-nums text-[#5C5954]">
                  {scorecard.candidateTurns} TURNS
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                POLICY VERDICT
              </div>
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${VERDICT_META[scorecard.verdict].dot}`}
                  aria-hidden="true"
                />
                <h2 className="font-serif text-[28px] leading-[1.1] tracking-tight font-normal text-[#141413]">
                  {VERDICT_META[scorecard.verdict].label}
                </h2>
              </div>
              <p className="text-xs text-[#5C5954] leading-snug break-words">
                {candidate.name} ·{" "}
                {candidate.facts?.currentOrLastRole || roleTitle}
              </p>

              {lowConfidence && (
                <div className="mt-1 inline-flex self-start items-center gap-1.5 rounded-[4px] border border-[#F5D0B5] bg-[#FFF1E6] px-2 py-1 font-mono text-[10px] leading-tight text-[#B84700]">
                  <AlertTriangle
                    className="w-3 h-3 stroke-[#E85D04] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {isInsufficientData
                      ? "Short call guard · Human review"
                      : "Low confidence · Escalate to human"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Scrollable Post-Call Body: Score Ledger + Policy Reasons + Policy Flag Audit + Verbatim Evidence */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {isInsufficientData ? (
              <div className="px-5 py-4 border-b border-[#E6E1D8] space-y-1.5">
                <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                  PRISM RUBRIC SCORES
                </div>
                <p className="text-xs font-medium text-[#141413] leading-snug">
                  Scores withheld (under 2 candidate turns)
                </p>
                <p className="text-[11px] text-[#5C5954] leading-relaxed">
                  Complete at least 2 candidate responses to generate calibrated Role Fit, Communication, and Applied Round scores.
                </p>
              </div>
            ) : (
              <div className="px-5 py-4 border-b border-[#E6E1D8] flex flex-col gap-3.5">
                {[
                  {
                    label: "Role Fit",
                    pct: scorecard.scores.roleFit,
                    conf: scorecard.confidences?.roleFit,
                    probs: scorecard.probabilities?.roleFit,
                    lead: true,
                  },
                  {
                    label: "Communication",
                    pct: scorecard.scores.communication,
                    conf: scorecard.confidences?.communication,
                    probs: scorecard.probabilities?.communication,
                    lead: false,
                  },
                  {
                    label: "Applied Round",
                    pct: scorecard.scores.appliedRound,
                    conf: scorecard.confidences?.appliedRound,
                    probs: scorecard.probabilities?.appliedRound,
                    lead: false,
                  },
                  {
                    label: "Policy Match",
                    pct: scorecard.scores.policyMatch,
                    conf: undefined,
                    probs: undefined,
                    lead: false,
                  },
                ].map((metric) => {
                  const pct = Math.max(0, Math.min(100, Math.round(metric.pct)));
                  const hasHistogram =
                    Array.isArray(metric.probs) && metric.probs.length === 5;
                  return (
                    <div key={metric.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#5C5954] truncate">
                          {metric.label}
                        </span>
                        <div className="inline-flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-medium text-[#141413] tabular-nums">
                            {pct}%
                            {metric.conf !== undefined && (
                              <span className="ml-1.5 text-[10px] font-normal text-[#5C5954]">
                                conf {Math.round(metric.conf * 100)}%
                              </span>
                            )}
                          </span>
                          {hasHistogram && metric.probs && (
                            <PrismProbHistogram
                              bins={metric.probs}
                              lead={metric.lead}
                              label={metric.label}
                            />
                          )}
                        </div>
                      </div>
                      <div
                        className="h-[2px] w-full bg-[#E6E1D8]"
                        role="progressbar"
                        aria-label={metric.label}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full transition-[width] duration-150 ${
                            metric.lead ? "bg-[#E85D04]" : "bg-[#141413]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {scorecard.policyReasons.length > 0 && (
              <div className="px-5 py-3.5 border-b border-[#E6E1D8] space-y-1.5">
                <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                  POLICY REASONS
                </div>
                <ul className="space-y-1">
                  {scorecard.policyReasons.map((reason) => (
                    <li
                      key={reason}
                      className="text-xs text-[#5C5954] leading-snug"
                    >
                      · {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Live Policy Flag Audit (comparing paper unknown -> live verified) */}
            {auditFlags.length > 0 && (
              <div className="px-5 py-3.5 border-b border-[#E6E1D8]">
                <div className="flex items-center justify-between pb-1.5 border-b border-[#E6E1D8]">
                  <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                    POLICY FLAGS
                  </span>
                  <span className="font-mono text-[10px] text-[#5C5954]">
                    ✓ / ? / ✕
                  </span>
                </div>
                <ul className="divide-y divide-[#EFEAE2]">
                  {auditFlags.map((flag) => {
                    const paperStatus =
                      candidate.facts?.criterionClaims?.[flag.criterionId]
                        ?.status ??
                      candidate.flags.find(
                        (f) => f.criterionId === flag.criterionId,
                      )?.status;
                    const verifiedLive =
                      paperStatus === "unknown" && flag.status === "true";
                    return (
                      <PolicyFlagRow
                        key={flag.criterionId}
                        flag={flag}
                        verifiedLive={verifiedLive}
                      />
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="px-5 py-3.5 flex flex-col gap-3">
              <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
                VERBATIM EVIDENCE
              </div>
              {scorecard.quotes.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {scorecard.quotes.map((quote) => (
                    <blockquote
                      key={quote}
                      className="border-l-2 border-[#E85D04] pl-3.5 font-serif italic text-[14px] leading-relaxed text-[#141413]"
                    >
                      &ldquo;{quote}&rdquo;
                    </blockquote>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#5C5954]">
                  No verbatim quotes captured yet.
                </p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Working Dual Formula-Safe CSV Export Footer */}
      <div className="shrink-0 px-5 py-3 border-t border-[#E6E1D8] flex flex-col gap-2">
        <button
          type="button"
          disabled={!canExportResults}
          onClick={onExportResultsCsv}
          className={`w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-[5px] border text-xs font-mono uppercase tracking-[0.08em] transition-colors duration-150 ${
            canExportResults
              ? "border-[#141413] text-[#141413] bg-[#FFFFFF] hover:bg-[#141413] hover:text-[#FAF8F5] cursor-pointer"
              : "border-[#D6CFC2] text-[#5C5954] bg-transparent cursor-not-allowed"
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Export Results CSV
        </button>

        <button
          type="button"
          disabled={!canExportRetry}
          onClick={onExportRetryCsv}
          className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[4px] border text-[10.5px] font-mono uppercase tracking-[0.06em] transition-colors duration-150 ${
            canExportRetry
              ? "border-[#E6E1D8] text-[#B84700] bg-transparent hover:border-[#141413] cursor-pointer"
              : "border-[#EFEAE2] text-[#5C5954]/60 bg-transparent cursor-not-allowed"
          }`}
        >
          <span>Retry Queue CSV ({String(retryCount).padStart(2, "0")})</span>
        </button>
      </div>
    </section>
  );
}
