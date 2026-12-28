"use client";

import { ArrowLeft, FileText, Loader2, Upload } from "lucide-react";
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
}

/** Names the open job and keeps its two main actions in plain sight. */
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
}: JobBarProps) {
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
            <p className="hidden text-sm text-ink-secondary tabular-nums lg:block">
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
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
          >
            <FileText
              className="h-4 w-4 shrink-0 text-ink-secondary"
              aria-hidden="true"
            />
            Job description
          </button>
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={onAddResumes}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 cursor-pointer ${
              // With no applicants yet, the page below has the main button.
              applicantCount > 0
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
        </div>
      </div>
    </header>
  );
}
