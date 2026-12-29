"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Briefcase,
  ChevronUp,
  Download,
  FileText,
  Loader2,
  PhoneCall,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import {
  isRetryCandidate,
  type CampaignRecord,
  type PreCampaignValidation,
} from "@/lib/client/campaigns";
import {
  buildResultsCsv,
  buildRetryCampaignCsv,
  slugifyFileName,
  triggerCsvDownload,
} from "@/lib/client/csv";
import { isCallScoreMissing } from "@/lib/policy";
import type {
  CandidateRecord,
  CandidateStatus,
  LanguageMode,
} from "@/lib/types";
import { CoverageBars } from "@/components/CoverageBars";
import { getCallEveryoneLabel } from "@/components/JobBar";
import { LanguagePicker } from "@/components/LanguagePicker";

export interface UploadProgressState {
  current: number;
  total: number;
  fileName: string;
}

export interface RosterUploadError {
  message: string;
  canUseByok?: boolean;
}

export interface WorkspaceSidebarProps {
  campaigns: CampaignRecord[];
  activeCampaign: CampaignRecord;
  selectedCandidateId: string | null;
  uploadProgress: UploadProgressState | null;
  uploadError: RosterUploadError | null;
  lastUploadNotice: string | null;
  validation: PreCampaignValidation;
  byokActive: boolean;
  isCallActive: boolean;
  onReturnHome: () => void;
  onCreateCampaign: () => void;
  onSelectCampaign: (campaignId: string) => void;
  onDeleteCampaign: (campaignId: string) => void;
  onRestoreSampleCampaign: () => void;
  onSelectCandidate: (candidateId: string) => void;
  onRemoveCandidate: (candidateId: string) => void;
  onUploadFiles: (files: File[]) => void;
  /** Opens the file picker. */
  onAddResumes: () => void;
  toCallCount: number;
  callProgress: { handled: number; total: number } | null;
  onCallEveryone: () => void;
  onOpenJobDescription: () => void;
  onDedupe: () => void;
  onLoadSampleApplicants: () => void;
  onLanguageChange: (language: LanguageMode) => void;
  onOpenInspector: () => void;
  /** Phones show the menu and the job as two screens; this opens the second. */
  onShowJob: () => void;
}

const STATUS_TEXT: Record<CandidateStatus, { label: string; className: string }> =
  {
    "Needs Probe": { label: "Ask on call", className: "text-side-warn" },
    Pending: { label: "Ready to call", className: "text-side-soft" },
    Shortlisted: { label: "Shortlisted", className: "text-side-good" },
    Hold: { label: "Follow up", className: "text-side-soft" },
    Reject: { label: "Not a fit", className: "text-side-bad" },
    Screened: { label: "Screened", className: "text-side-soft" },
  };

function getStatusLine(candidate: CandidateRecord): string {
  const { label } = STATUS_TEXT[candidate.status];
  const call = candidate.phoneCall?.status;
  if (call === "calling") return "Ringing";
  if (call === "talking") return "On the phone with Asha";

  if (candidate.scorecard) {
    if (candidate.scorecard.shortCallGuardTriggered) {
      return `${label}, call too short`;
    }
    const fit = candidate.scorecard.scores.roleFit;
    return Number.isFinite(fit) && !isCallScoreMissing(candidate.scorecard, "roleFit")
      ? `${label}, role fit ${Math.max(0, Math.min(100, Math.round(fit)))}/100`
      : label;
  }

  if (call === "finished") return "Phone answers saved";
  if (call === "no_answer") return "No answer on the phone";

  const openCount = candidate.flags.filter((f) => f.status !== "true").length;
  return openCount > 0
    ? `${openCount} open ${openCount === 1 ? "question" : "questions"}`
    : label;
}

const ROW =
  "flex w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors cursor-pointer";

/** The recruiter's one menu: every job, its applicants, and the settings. */
export function WorkspaceSidebar(props: WorkspaceSidebarProps) {
  const {
    campaigns,
    activeCampaign,
    byokActive,
    isCallActive,
    onReturnHome,
    onCreateCampaign,
    onSelectCampaign,
    onDeleteCampaign,
    onRestoreSampleCampaign,
    onUploadFiles,
    uploadProgress,
    onLanguageChange,
    onOpenInspector,
    onShowJob,
  } = props;

  const [isDragging, setIsDragging] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Something the recruiter clicked that would cut off a live call.
  const [pending, setPending] = useState<{ run: () => void } | null>(null);

  const hasSample = campaigns.some((camp) => camp.isSample);
  const canDrop = Boolean(activeCampaign.compiledJd) && uploadProgress === null;

  const confirmIfOnCall = (run: () => void) => {
    if (isCallActive) {
      setPending({ run });
      return;
    }
    run();
  };

  return (
    <aside
      aria-label="Jobs and applicants"
      onDragOver={(event) => {
        event.preventDefault();
        if (canDrop) setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const files = Array.from(event.dataTransfer.files);
        if (canDrop && files.length > 0) onUploadFiles(files);
      }}
      className="on-dark relative z-30 flex min-h-dvh min-w-0 flex-col bg-side text-side-ink lg:sticky lg:top-0 lg:h-dvh lg:min-h-0"
    >
      <div className="space-y-4 px-4 pb-4 pt-5">
        <button
          type="button"
          onClick={() => confirmIfOnCall(onReturnHome)}
          aria-label="Parakh home"
          className="inline-flex items-center gap-2.5 rounded-lg px-1 py-1 transition-opacity hover:opacity-85 cursor-pointer"
        >
          <svg
            viewBox="0 0 32 32"
            width="34"
            height="34"
            aria-hidden="true"
            className="h-[34px] w-[34px] shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#C25934" />
            <path
              d="M8.5 16v0M12.25 11.5v9M16 8.5v15M19.75 11.5v9M23.5 14v4"
              stroke="#FAF6F0"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </svg>
          <span className="inline-flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold tracking-[-0.03em]">
              Parakh
            </span>
            <span lang="hi" className="text-base font-medium text-side-brand">
              परख
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => confirmIfOnCall(onCreateCampaign)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          New job
        </button>
      </div>

      <nav
        aria-label="Your jobs"
        className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
      >
        <h2 className="px-1 pb-2 text-sm font-medium text-side-soft">
          Your jobs
        </h2>
        <ul className="space-y-1">
          {campaigns.map((camp) => {
            const isActive = camp.id === activeCampaign.id;
            return (
              <li
                key={camp.id}
                className={isActive ? "rounded-xl bg-side-raised p-1.5" : ""}
              >
                <div className="group relative">
                  <button
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    title={camp.name}
                    onClick={() => {
                      setDeletingId(null);
                      if (isActive) onShowJob();
                      else confirmIfOnCall(() => onSelectCampaign(camp.id));
                    }}
                    className={`${ROW} min-h-11 py-2 ${
                      campaigns.length > 1 ? "pr-10" : ""
                    } ${
                      isActive
                        ? "font-semibold text-side-ink"
                        : "text-side-soft hover:bg-side-raised hover:text-side-ink"
                    }`}
                  >
                    <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="line-clamp-2 min-w-0 flex-1 break-words leading-snug">
                      {camp.name}
                    </span>
                  </button>
                  {campaigns.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete job ${camp.name}`}
                      title="Delete job"
                      onClick={() =>
                        setDeletingId((id) => (id === camp.id ? null : camp.id))
                      }
                      className={`absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-side-soft transition-opacity hover:bg-side-active hover:text-side-bad focus-visible:opacity-100 cursor-pointer ${
                        isActive
                          ? ""
                          : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      }`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {deletingId === camp.id && (
                  <div
                    role="alertdialog"
                    aria-label={`Delete ${camp.name}?`}
                    className="my-1.5 space-y-3 rounded-lg bg-white p-3 text-ink"
                  >
                    <p className="text-sm leading-snug">
                      {camp.candidates.length === 0
                        ? "Delete this job?"
                        : `Delete this job and its ${camp.candidates.length} ${
                            camp.candidates.length === 1
                              ? "applicant"
                              : "applicants"
                          }?`}
                      {isCallActive ? " This also stops the live call." : ""}{" "}
                      You can&rsquo;t undo this.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingId(null);
                          onDeleteCampaign(camp.id);
                        }}
                        className="min-h-9 rounded-lg bg-danger px-3 text-sm font-semibold text-white transition-colors hover:bg-danger-hover cursor-pointer"
                      >
                        Delete job
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(null)}
                        className="min-h-9 rounded-lg border border-line-strong bg-white px-3 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
                      >
                        Keep it
                      </button>
                    </div>
                  </div>
                )}

                {isActive && (
                  <ActiveJob {...props} confirmIfOnCall={confirmIfOnCall} />
                )}
              </li>
            );
          })}
        </ul>

        {!hasSample && (
          <button
            type="button"
            onClick={() => confirmIfOnCall(onRestoreSampleCampaign)}
            className={`${ROW} mt-1 min-h-11 text-side-soft hover:bg-side-raised hover:text-side-ink`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            Bring back the sample job
          </button>
        )}
      </nav>

      <div className="space-y-0.5 border-t border-side-line px-4 py-3">
        <LanguagePicker
          language={activeCampaign.language}
          onChange={onLanguageChange}
          variant="sidebar"
          disabled={isCallActive}
        />
        <ExportMenu campaign={activeCampaign} />
        <button
          type="button"
          onClick={onOpenInspector}
          className={`${ROW} min-h-10 text-side-soft hover:bg-side-raised hover:text-side-ink`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">Model settings</span>
          {byokActive && (
            <span className="text-xs font-medium text-side-good">Key on</span>
          )}
        </button>
      </div>

      {isDragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-side-soft bg-side/95 text-center"
        >
          <Upload className="h-7 w-7" />
          <p className="font-display text-lg font-bold">Drop to add resumes</p>
        </div>
      )}

      {pending && (
        <LeaveCallDialog
          onStay={() => setPending(null)}
          onLeave={() => {
            setPending(null);
            pending.run();
          }}
        />
      )}
    </aside>
  );
}

/** The open job: its applicants, plus anything to report about uploads. */
function ActiveJob({
  activeCampaign,
  selectedCandidateId,
  uploadProgress,
  uploadError,
  lastUploadNotice,
  validation,
  isCallActive,
  onSelectCandidate,
  onRemoveCandidate,
  onAddResumes,
  toCallCount,
  callProgress,
  onCallEveryone,
  onOpenJobDescription,
  onDedupe,
  onLoadSampleApplicants,
  onOpenInspector,
  onShowJob,
  confirmIfOnCall,
}: WorkspaceSidebarProps & { confirmIfOnCall: (run: () => void) => void }) {
  const { candidates, compiledJd } = activeCampaign;

  // People still waiting for their call come first.
  const ordered = useMemo(
    () => [
      ...candidates.filter((c) => !c.scorecard),
      ...candidates.filter((c) => c.scorecard),
    ],
    [candidates],
  );

  if (!compiledJd) {
    return (
      <button
        type="button"
        onClick={onShowJob}
        className={`${ROW} min-h-10 text-side-warn hover:bg-side-active`}
      >
        <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
        Add the job description
      </button>
    );
  }

  const hasDuplicates =
    validation.duplicatePhoneCount > 0 || validation.duplicateNameCount > 0;

  return (
    <div className="space-y-1">
      {/* On larger screens these live in the bar above the applicant. */}
      <div className="grid grid-cols-2 gap-2 px-1.5 pb-2 pt-1 lg:hidden">
        {candidates.length > 0 && (
          <button
            type="button"
            onClick={onCallEveryone}
            className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle tabular-nums cursor-pointer"
          >
            <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
            {getCallEveryoneLabel(toCallCount, callProgress)}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenJobDescription}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-side-line px-2 text-sm font-medium transition-colors hover:bg-side-active cursor-pointer"
        >
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          Job description
        </button>
        <button
          type="button"
          disabled={uploadProgress !== null}
          onClick={onAddResumes}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm transition-colors disabled:opacity-60 cursor-pointer ${
            candidates.length > 0
              ? "border border-side-line font-medium hover:bg-side-active"
              : "bg-white font-semibold text-ink hover:bg-subtle"
          }`}
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          Add resumes
        </button>
      </div>

      {uploadProgress && (
        <p
          role="status"
          className="flex items-start gap-2.5 px-3 py-2 text-sm leading-snug"
        >
          <Loader2
            className="mt-0.5 h-4 w-4 shrink-0 animate-spin"
            aria-hidden="true"
          />
          <span className="min-w-0">
            Reading resume {uploadProgress.current} of {uploadProgress.total}
            <span className="block truncate text-xs text-side-soft">
              {uploadProgress.fileName}
            </span>
          </span>
        </p>
      )}

      {uploadError && (
        <div
          role="alert"
          className="space-y-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-text"
        >
          <p className="flex items-start gap-2 leading-snug">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{uploadError.message}</span>
          </p>
          {uploadError.canUseByok && (
            <button
              type="button"
              onClick={onOpenInspector}
              className="font-semibold underline underline-offset-2 cursor-pointer"
            >
              Add an API key
            </button>
          )}
        </div>
      )}

      {candidates.length > 0 && validation.warnings.length > 0 && (
        <div
          role="status"
          className="space-y-2 rounded-lg bg-warm-soft px-3 py-2.5 text-sm text-warm-text"
        >
          <p className="flex items-start gap-2 leading-snug">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{validation.warnings.join(" · ")}</span>
          </p>
          {hasDuplicates && (
            <button
              type="button"
              onClick={() => confirmIfOnCall(onDedupe)}
              className="font-semibold underline underline-offset-2 cursor-pointer"
            >
              Remove duplicates
            </button>
          )}
        </div>
      )}

      {candidates.length === 0 ? (
        <div className="space-y-2 px-3 pb-2 pt-1 text-sm leading-relaxed text-side-soft">
          <p>No applicants yet. Add resumes, or drop the files here.</p>
          <button
            type="button"
            onClick={onLoadSampleApplicants}
            className="font-semibold text-side-ink underline underline-offset-4 cursor-pointer"
          >
            Try it with sample applicants
          </button>
        </div>
      ) : (
        <ul aria-label="Applicants" className="space-y-0.5">
          {ordered.map((candidate) => {
            const isSelected = candidate.id === selectedCandidateId;
            return (
              <li key={candidate.id} className="group relative">
                <button
                  type="button"
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => {
                    // Re-opening the person on the line must not hang up.
                    if (isSelected && isCallActive) onShowJob();
                    else confirmIfOnCall(() => onSelectCandidate(candidate.id));
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg py-2 pl-3 pr-9 text-left transition-colors cursor-pointer ${
                    isSelected ? "bg-side-active" : "hover:bg-side-active/50"
                  }`}
                >
                  <CoverageBars
                    tone="dark"
                    flags={candidate.scorecard?.updatedFlags ?? candidate.flags}
                    className="h-7 w-7 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold leading-snug">
                      {candidate.name}
                    </span>
                    <span
                      className={`block text-xs leading-snug ${
                        isSelected && isCallActive
                          ? "font-semibold text-side-good"
                          : STATUS_TEXT[candidate.status].className
                      }`}
                    >
                      {isSelected && isCallActive
                        ? "On the call now"
                        : getStatusLine(candidate)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${candidate.name}`}
                  title={`Remove ${candidate.name}`}
                  onClick={() =>
                    isSelected
                      ? confirmIfOnCall(() => onRemoveCandidate(candidate.id))
                      : onRemoveCandidate(candidate.id)
                  }
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-side-soft opacity-0 transition-opacity hover:text-side-bad focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {lastUploadNotice && !uploadError && !uploadProgress && (
        <p role="status" className="px-3 py-1.5 text-xs text-side-soft">
          {lastUploadNotice}
        </p>
      )}
    </div>
  );
}

function ExportMenu({ campaign }: { campaign: CampaignRecord }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const total = campaign.candidates.length;
  const followUps = campaign.candidates.filter(isRetryCandidate).length;
  const roleTitle = campaign.compiledJd?.roleTitle || campaign.name;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const reports = [
    {
      label: "Hiring report",
      detail: "All applicants, scores and quotes",
      count: total,
      download: () =>
        triggerCsvDownload(
          `${slugifyFileName(campaign.name)}-hiring-report.csv`,
          buildResultsCsv(campaign.name, roleTitle, campaign.candidates),
        ),
    },
    {
      label: "Follow-up list",
      detail: "Not screened, on hold or short calls",
      count: followUps,
      download: () =>
        triggerCsvDownload(
          `${slugifyFileName(campaign.name)}-follow-up-list.csv`,
          buildRetryCampaignCsv(campaign.name, roleTitle, campaign.candidates),
        ),
    },
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`${ROW} min-h-10 text-side-soft hover:bg-side-raised hover:text-side-ink`}
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">Export results</span>
        <ChevronUp
          className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Export results"
          className="on-light absolute bottom-full left-0 z-50 mb-1 w-72 max-w-full rounded-xl border border-line bg-white p-1.5 text-ink shadow-[var(--shadow-popover)] lg:max-w-none"
        >
          {reports.map((report) => (
            <button
              key={report.label}
              type="button"
              role="menuitem"
              disabled={report.count === 0}
              onClick={() => {
                report.download();
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {report.label} (.csv)
                </span>
                <span className="block text-xs text-ink-secondary">
                  {report.detail}
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium tabular-nums text-ink-secondary">
                {report.count}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LeaveCallDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void;
  onLeave: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onStay();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onStay]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-call-title"
        aria-describedby="leave-call-body"
        className="on-light w-full max-w-sm space-y-4 rounded-xl bg-white p-6 text-ink shadow-[var(--shadow-popover)]"
      >
        <div className="space-y-1.5">
          <h2
            id="leave-call-title"
            className="font-display text-xl font-bold tracking-[-0.02em]"
          >
            Stop the live call?
          </h2>
          <p
            id="leave-call-body"
            className="text-base leading-relaxed text-ink-secondary"
          >
            Asha is still talking to this applicant. Leaving now ends the call
            without a score.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={onStay}
            className="min-h-11 rounded-lg bg-action px-5 text-sm font-semibold text-white transition-colors hover:bg-action-hover cursor-pointer"
          >
            Stay on the call
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="min-h-11 rounded-lg border border-danger-border bg-white px-5 text-sm font-semibold text-danger-text transition-colors hover:bg-danger-soft cursor-pointer"
          >
            Stop the call
          </button>
        </div>
      </div>
    </div>
  );
}
