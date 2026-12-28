"use client";

import { ArrowLeft, FileText, Loader2, PhoneCall, Upload } from "lucide-react";
import type { UploadProgressState } from "@/components/WorkspaceSidebar";

export interface JobBarProps {
  jobName: string;
  hasJobDescription: boolean;
  applicantCount: number;
  screenedCount: number;
  shortlistedCount: number;
  uploadProgress: UploadProgressState | null;
  onBackToMenu: () => void;
  onOpenJobDescription: () => void;
  onAddResumes: () => void;
  /** How many people "call everyone" would ring. */
  toCallCount: number;
  /** Set while this job's list is being called. */
  callProgress: { handled: number; total: number } | null;
  onCallEveryone: () => void;
}

/** Names the open job and keeps its main actions in plain sight. */
export function JobBar({
  jobName,
  hasJobDescription,
  applicantCount,
  screenedCount,
  shortlistedCount,
  uploadProgress,
  onBackToMenu,
  onOpenJobDescription,
  onAddResumes,
  toCallCount,
  callProgress,
  onCallEveryone,
}: JobBarProps) {
  const callIsMain = toCallCount > 0 || callProgress !== null;

  return (
    <header
      className={`sticky top-0 z-20 border-b border-line bg-white px-4 sm:px-8 lg:px-10 ${
        // The setup page already names the job, so only phones need the bar.
        hasJobDescription ? "" : "lg:hidden"
      }`}
    >
      <div className="mx-auto flex min-h-14 max-w-6xl items-center gap-3 lg:min-h-[72px]">
        <button
          type="button"
          onClick={onBackToMenu}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:hidden cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          Menu
        </button>

        <div className="min-w-0 flex-1">
          <p
            title={jobName}
            className="truncate font-display text-base font-bold tracking-[-0.02em] text-ink lg:text-lg"
          >
            {jobName}
          </p>
          {applicantCount > 0 && (
            <p className="hidden truncate text-sm text-ink-secondary tabular-nums lg:block">
              {applicantCount}{" "}
              {applicantCount === 1 ? "applicant" : "applicants"},{" "}
              {screenedCount} screened, {shortlistedCount} shortlisted
            </p>
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          <button
            type="button"
            onClick={onOpenJobDescription}
            aria-label="Job description"
            title="Job description"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
          >
            <FileText
              className="h-4 w-4 shrink-0 text-ink-secondary"
              aria-hidden="true"
            />
            {/* Narrow windows: three buttons need the room */}
            <span className="hidden xl:inline">Job description</span>
          </button>
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={onAddResumes}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 cursor-pointer ${
              // With no applicants yet, the page below has the main button.
              applicantCount > 0 && !callIsMain
                ? "bg-action text-white hover:bg-action-hover"
                : "border border-line-strong bg-white text-ink hover:bg-subtle"
            }`}
          >
            {uploadProgress ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {uploadProgress
              ? `Reading ${uploadProgress.current} of ${uploadProgress.total}`
              : "Add resumes"}
          </button>
          {applicantCount > 0 && (
            <button
              type="button"
              onClick={onCallEveryone}
              className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors tabular-nums cursor-pointer ${
                callIsMain
                  ? "bg-action text-white hover:bg-action-hover"
                  : "border border-line-strong bg-white text-ink hover:bg-subtle"
              }`}
            >
              {callProgress ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              {getCallEveryoneLabel(toCallCount, callProgress)}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function getCallEveryoneLabel(
  toCallCount: number,
  progress: { handled: number; total: number } | null,
): string {
  if (progress) return `${progress.handled} of ${progress.total} done`;
  return toCallCount > 0 ? `Call everyone waiting (${toCallCount})` : "Call list";
}
