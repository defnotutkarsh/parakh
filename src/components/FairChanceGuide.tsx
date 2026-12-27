"use client";

import { ArrowRight, X } from "lucide-react";

const GUIDE_DISMISSED_KEY = "parakh.guide-dismissed.v1";
const guideListeners = new Set<() => void>();

export function subscribeGuideDismissed(listener: () => void): () => void {
  guideListeners.add(listener);
  return () => {
    guideListeners.delete(listener);
  };
}

export function getServerGuideDismissedSnapshot(): boolean {
  return false;
}

export function getClientGuideDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(GUIDE_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setGuideDismissed(dismissed: boolean): void {
  if (typeof window !== "undefined") {
    try {
      if (dismissed) {
        window.localStorage.setItem(GUIDE_DISMISSED_KEY, "1");
      } else {
        window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
      }
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
  guideListeners.forEach((listener) => listener());
}

export interface FairChanceGuideProps {
  onTryDemoCall: () => void;
  onDismiss: () => void;
}

export function FairChanceGuide({
  onTryDemoCall,
  onDismiss,
}: FairChanceGuideProps) {
  return (
    <section
      aria-label="How Parakh works"
      className="shrink-0 border-b border-[#E6E1D8] bg-[#FFFFFF]"
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-2 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-x-5 gap-y-2">
        {/* Left: Fair-Chance Brand Promise (zero truncation at any zoom) */}
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
          />
          <p className="text-[12.5px] leading-snug text-[#5C5954]">
            <span className="font-serif text-[14.5px] font-medium text-[#141413]">
              Every applicant deserves a real call, not a silent ATS reject.
            </span>{" "}
            Missing resume details (
            <span className="font-mono text-[11px] font-medium text-[#B84700]">
              ?
            </span>
            ) become live voice questions in their own language.
          </p>
        </div>

        {/* Right: 3-Step Flow + Try Demo Call + Dismiss */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-x-3 gap-y-1.5 shrink-0">
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[#5C5954]">
            <li className="inline-flex items-center gap-1">
              <span className="font-mono text-[10px] font-medium text-[#B84700]">
                1.
              </span>
              <span>Set Role &amp; Resumes</span>
            </li>
            <li aria-hidden="true" className="text-[#CFC9BE]">
              →
            </li>
            <li className="inline-flex items-center gap-1">
              <span className="font-mono text-[10px] font-medium text-[#B84700]">
                2.
              </span>
              <span>Start 2-Min Voice Call</span>
            </li>
            <li aria-hidden="true" className="text-[#CFC9BE]">
              →
            </li>
            <li className="inline-flex items-center gap-1">
              <span className="font-mono text-[10px] font-medium text-[#B84700]">
                3.
              </span>
              <span>Review Hiring Sheet</span>
            </li>
          </ol>

          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTryDemoCall}
              className="inline-flex items-center gap-1 rounded-[4px] bg-[#141413] px-2.5 py-1 text-[11px] font-medium text-[#FAF8F5] hover:bg-[#2B2B29] transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <span>Try Demo Call</span>
              <ArrowRight
                className="w-3 h-3 stroke-[#E85D04]"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss guide"
              title="Dismiss guide"
              className="p-1 rounded-[4px] border border-[#E6E1D8] text-[#5C5954] hover:border-[#141413] hover:text-[#141413] transition-colors duration-150 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
