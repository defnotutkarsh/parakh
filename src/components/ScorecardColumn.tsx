"use client";

import { Download } from "lucide-react";
import type { PrismScorecard } from "@/lib/types";

export interface ScorecardColumnProps {
  candidateName: string;
  candidateRole: string;
  scorecard?: PrismScorecard;
}

const PREVIEW_SCORECARD: PrismScorecard = {
  verdict: "SHORTLIST",
  scores: {
    roleFit: 84,
    communication: 88,
    appliedRound: 90,
    policyMatch: 78,
  },
  quotes: [
    "Haan, roz 40+ outbound calls aur escalations handle karta hoon.",
    "Bengaluru shift ke liye immediately available hoon.",
  ],
  policyReasons: [],
};

const VERDICT_META: Record<
  PrismScorecard["verdict"],
  { label: string; dot: string }
> = {
  SHORTLIST: {
    label: "Shortlist",
    dot: "bg-[#17663A]",
  },
  HOLD: {
    label: "Hold",
    dot: "bg-[#B84700]",
  },
  REJECT: {
    label: "Reject",
    dot: "bg-[#A61B1B]",
  },
};

export function ScorecardColumn({
  candidateName,
  candidateRole,
  scorecard,
}: ScorecardColumnProps) {
  const data = scorecard ?? PREVIEW_SCORECARD;
  const isPreview = !scorecard;
  const verdictMeta = VERDICT_META[data.verdict];

  const metrics = [
    { label: "Role Fit", pct: data.scores.roleFit, lead: true },
    { label: "Communication", pct: data.scores.communication, lead: false },
    { label: "Applied Round", pct: data.scores.appliedRound, lead: false },
    { label: "Policy Match", pct: data.scores.policyMatch, lead: false },
  ];

  return (
    <section className="lg:col-span-3 flex flex-col justify-between bg-[#FAF8F5]">
      {/* Top Dossier Verdict Header */}
      <div className="px-5 sm:px-6 pt-5 pb-5 border-b border-[#E6E1D8]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            03 / DOSSIER
          </span>
          {isPreview && (
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
              PREVIEW
            </span>
          )}
        </div>

        <div className="mt-4">
          <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            POLICY VERDICT
          </div>
          <div className="mt-2 flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${verdictMeta.dot}`}
              aria-hidden="true"
            />
            <h2 className="font-serif text-[32px] leading-none tracking-tight font-normal text-[#141413]">
              {verdictMeta.label}
            </h2>
          </div>
          <p className="mt-2.5 text-xs text-[#5C5954] leading-snug break-words">
            {candidateName} · {candidateRole}
          </p>
        </div>
      </div>

      {/* Precision Score Ledger */}
      <div className="px-5 sm:px-6 py-5 border-b border-[#E6E1D8] space-y-4">
        {metrics.map((metric) => {
          const pct = Math.max(0, Math.min(100, Math.round(metric.pct)));
          return (
            <div key={metric.label} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[#5C5954]">{metric.label}</span>
                <span className="font-mono text-xs font-medium text-[#141413] tabular-nums">
                  {pct}%
                </span>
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

      {/* Editorial Pull-Quotes */}
      <div className="px-5 sm:px-6 py-5 flex-1 space-y-3.5">
        <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
          VERBATIM EVIDENCE
        </div>

        {data.quotes.length > 0 ? (
          <div className="space-y-3.5">
            {data.quotes.map((quote) => (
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

      {/* Bottom Footer Action */}
      <div className="px-5 sm:px-6 py-4 border-t border-[#E6E1D8]">
        <button
          type="button"
          disabled
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-[5px] border border-[#D6CFC2] text-xs font-mono uppercase tracking-[0.08em] text-[#5C5954] bg-transparent cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Export Roster CSV
        </button>
      </div>
    </section>
  );
}
