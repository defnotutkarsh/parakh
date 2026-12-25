"use client";

import { Upload } from "lucide-react";
import type { CandidateStatus } from "@/lib/types";

export interface RosterPreviewItem {
  id: string;
  name: string;
  role: string;
  status: CandidateStatus;
}

export interface CandidateRosterProps {
  candidates: RosterPreviewItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

const STATUS_STAMP: Record<CandidateStatus, { dot: string; text: string }> = {
  Shortlisted: { dot: "bg-[#17663A]", text: "text-[#17663A]" },
  "Needs Probe": { dot: "bg-[#E85D04]", text: "text-[#B84700]" },
  Hold: { dot: "bg-[#E85D04]", text: "text-[#B84700]" },
  Screened: { dot: "bg-[#2B4C7E]", text: "text-[#2B4C7E]" },
  Reject: { dot: "bg-[#A61B1B]", text: "text-[#A61B1B]" },
  Pending: { dot: "bg-[#5C5954]", text: "text-[#5C5954]" },
};

export function CandidateRoster({
  candidates,
  selectedId,
  onSelect,
}: CandidateRosterProps) {
  return (
    <section className="px-5 py-5 sm:px-6 flex-1 flex flex-col gap-5">
      {/* Compact Architectural Resume PDF Dropzone */}
      <div className="border border-dashed border-[#CFC9BE] hover:border-[#141413] bg-white/60 rounded-[5px] px-3.5 py-3 flex items-center gap-3 transition-colors duration-150">
        <div className="w-8 h-8 rounded-[4px] border border-[#E6E1D8] bg-[#FAF8F5] flex items-center justify-center shrink-0">
          <Upload className="w-4 h-4 stroke-[#E85D04]" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#141413] leading-snug">
            Drop candidate PDFs
          </p>
          <p className="font-mono text-[11px] text-[#5C5954] mt-0.5 leading-snug">
            Up to 4 MB · Document AI
          </p>
        </div>
      </div>

      {/* Hairline-Divided Candidate Ledger */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between pb-2.5">
          <h2 className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[#5C5954]">
            ROSTER
          </h2>
          <span className="font-mono text-[11px] tabular-nums text-[#5C5954]">
            {String(candidates.length).padStart(2, "0")}
          </span>
        </div>

        <div className="-mx-5 sm:-mx-6 border-y border-[#E6E1D8] divide-y divide-[#E6E1D8]">
          {candidates.map((candidate) => {
            const isSelected = candidate.id === selectedId;
            const stamp = STATUS_STAMP[candidate.status];
            return (
              <button
                key={candidate.id}
                type="button"
                onClick={() => onSelect(candidate.id)}
                aria-pressed={isSelected}
                className={`w-full flex items-center justify-between gap-3 py-3 border-l-2 pl-[18px] pr-5 sm:pl-[22px] sm:pr-6 text-left transition-colors duration-150 cursor-pointer ${
                  isSelected
                    ? "border-l-[#E85D04] bg-[#FFFFFF]"
                    : "border-l-transparent bg-transparent hover:bg-white/70"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#141413] truncate">
                    {candidate.name}
                  </div>
                  <div className="text-[11px] text-[#5C5954] truncate mt-0.5">
                    {candidate.role}
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${stamp.dot}`}
                  />
                  <span
                    className={`font-mono text-[11px] font-medium tracking-[0.01em] ${stamp.text}`}
                  >
                    {candidate.status}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
