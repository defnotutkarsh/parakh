"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  computeCampaignKpis,
  type PreCampaignValidation,
} from "@/lib/client/campaigns";
import type { CandidateRecord, CandidateStatus } from "@/lib/types";

export interface UploadProgressState {
  current: number;
  total: number;
  fileName: string;
}

export interface RosterUploadError {
  message: string;
  canUseByok?: boolean;
}

export interface ApplicantRailProps {
  candidates: CandidateRecord[];
  selectedId: string | null;
  hasCompiledJd: boolean;
  uploadProgress: UploadProgressState | null;
  uploadError: RosterUploadError | null;
  lastUploadNotice: string | null;
  validation: PreCampaignValidation;
  onSelect: (id: string) => void;
  onUploadFiles: (files: File[]) => void;
  onRemoveCandidate: (id: string) => void;
  onOpenRoleBrief: () => void;
  onOpenInspector: () => void;
  onDedupe?: () => void;
  onLoadSampleApplicants?: () => void;
}

const ACCEPTED_TYPES = ".pdf,.png,.jpg,.jpeg,.webp,.txt";

const STATUS_PILL_STYLE: Record<
  CandidateStatus,
  { label: string; className: string }
> = {
  "Needs Probe": {
    label: "Ask on Call",
    className: "bg-warm-soft text-warm-text border-warm-border",
  },
  Pending: {
    label: "Ready",
    className: "bg-subtle text-ink-secondary border-line",
  },
  Shortlisted: {
    label: "Shortlisted",
    className: "bg-success-soft text-success-text border-success-border",
  },
  Hold: {
    label: "Follow-up",
    className: "bg-warm-soft text-warm-text border-warm-border",
  },
  Reject: {
    label: "Not a fit",
    className: "bg-danger-soft text-danger-text border-danger-border",
  },
  Screened: {
    label: "Screened",
    className: "bg-brand-soft text-brand-text border-brand-border",
  },
};

const AVATAR_TONES = [
  "bg-brand-soft text-brand-text border-brand-border",
  "bg-warm-soft text-warm-text border-warm-border",
  "bg-success-soft text-success-text border-success-border",
  "bg-subtle text-ink-secondary border-line",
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

function getFairChanceTag(candidate: CandidateRecord): string | null {
  if (candidate.scorecard) {
    const fit = candidate.scorecard.scores.roleFit;
    return Number.isFinite(fit)
      ? `Role fit ${Math.max(0, Math.min(100, Math.round(fit)))}/100`
      : null;
  }

  let unknownCount = 0;
  let falseCount = 0;
  for (const flag of candidate.flags) {
    if (flag.status === "unknown") unknownCount += 1;
    else if (flag.status === "false") falseCount += 1;
  }

  const totalMonths = candidate.facts?.totalExperienceMonths;
  const isFresher =
    typeof totalMonths === "number" &&
    Number.isFinite(totalMonths) &&
    totalMonths < 12;

  if (isFresher && falseCount > 0) {
    return `Fresher · ${falseCount} ${falseCount === 1 ? "gap" : "gaps"}`;
  }
  if (isFresher) {
    return "Fresher · Fair chance";
  }
  if (falseCount > 0) {
    return `${falseCount} ${falseCount === 1 ? "gap" : "gaps"} to explore`;
  }
  if (unknownCount > 0) {
    return `${unknownCount} ${unknownCount === 1 ? "detail" : "details"} to verify`;
  }
  if (candidate.isSample) {
    return "Sample applicant";
  }
  return null;
}

export function ApplicantRail({
  candidates,
  selectedId,
  hasCompiledJd,
  uploadProgress,
  uploadError,
  lastUploadNotice,
  validation,
  onSelect,
  onUploadFiles,
  onRemoveCandidate,
  onOpenRoleBrief,
  onOpenInspector,
  onDedupe,
  onLoadSampleApplicants,
}: ApplicantRailProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const kpis = useMemo(() => computeCampaignKpis(candidates), [candidates]);
  const isUploading = uploadProgress !== null;
  const hasDuplicates =
    validation.duplicatePhoneCount > 0 || validation.duplicateNameCount > 0;
  const showHygieneBanner =
    candidates.length > 0 && validation.warnings.length > 0;

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !hasCompiledJd || isUploading) {
      return;
    }
    onUploadFiles(Array.from(fileList));
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const handleDropzoneClick = () => {
    if (isUploading) return;
    if (!hasCompiledJd) {
      onOpenRoleBrief();
      return;
    }
    inputRef.current?.click();
  };

  return (
    <aside
      aria-label="Applicants"
      className="flex-1 bg-white lg:border-r border-line p-4 flex flex-col gap-3.5 min-w-0"
    >
      {/* Header Summary + Screening Progress */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-sm font-bold tracking-[-0.01em] text-ink tabular-nums">
            Applicants ({candidates.length})
          </h2>
          <p className="text-xs text-ink-muted tabular-nums">
            {kpis.screened}/{candidates.length} screened · {kpis.shortlisted}{" "}
            shortlisted
          </p>
        </div>
        {candidates.length > 0 && (
          <div
            role="progressbar"
            aria-label="Applicants screened"
            aria-valuemin={0}
            aria-valuemax={candidates.length}
            aria-valuenow={kpis.screened}
            className="h-1.5 rounded-full bg-subtle overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-brand transition-all duration-500"
              style={{
                width: `${Math.round(
                  (Math.min(kpis.screened, candidates.length) /
                    candidates.length) *
                    100,
                )}%`,
              }}
            />
          </div>
        )}
      </div>

      {/* Conditional Hygiene Banner (ONLY when validation.warnings.length > 0) */}
      {showHygieneBanner && (
        <div
          role="status"
          className="rounded-xl border border-warm-border bg-warm-soft px-3 py-2.5 text-xs text-warm-text flex flex-col gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="w-3.5 h-3.5 text-warm shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-snug">
              {validation.warnings.join(" · ")}
            </span>
          </div>
          {hasDuplicates && onDedupe && (
            <button
              type="button"
              onClick={onDedupe}
              className="self-start rounded-lg border border-warm/40 bg-white px-2.5 py-1 text-xs font-semibold text-warm-text hover:bg-warm-tint transition-colors cursor-pointer"
            >
              Fix Duplicates
            </button>
          )}
        </div>
      )}

      {/* Clean + Upload Resumes Dropzone */}
      <div className="flex flex-col gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          disabled={!hasCompiledJd || isUploading}
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
          aria-label="Upload resumes"
        />

        <button
          type="button"
          disabled={isUploading}
          onClick={handleDropzoneClick}
          onDragOver={(e) => {
            e.preventDefault();
            if (hasCompiledJd && !isUploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!hasCompiledJd) {
              onOpenRoleBrief();
              return;
            }
            handleFiles(e.dataTransfer.files);
          }}
          className={`w-full text-left rounded-xl border border-dashed px-3.5 py-3 flex items-center gap-3 transition-colors ${
            isUploading
              ? "border-brand-border bg-brand-soft/50 cursor-wait"
              : !hasCompiledJd
                ? "border-brand-border bg-brand-soft/60 hover:bg-brand-soft cursor-pointer"
                : isDragging
                  ? "border-brand bg-brand-soft cursor-pointer"
                  : "border-line-strong bg-canvas/60 hover:border-brand hover:bg-brand-soft/40 cursor-pointer"
          }`}
        >
          <div className="w-8 h-8 rounded-lg border border-line bg-white flex items-center justify-center shrink-0">
            {isUploading ? (
              <Loader2
                className="w-4 h-4 text-brand animate-spin"
                aria-hidden="true"
              />
            ) : hasCompiledJd ? (
              <Plus
                className="w-4 h-4 text-brand"
                aria-hidden="true"
              />
            ) : (
              <Upload
                className="w-4 h-4 text-brand-text"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-ink leading-snug">
              {isUploading
                ? `Parsing ${uploadProgress.current} of ${uploadProgress.total}…`
                : hasCompiledJd
                  ? "+ Upload Resumes"
                  : "Set up Role Brief first"}
            </div>
            <div className="text-xs text-ink-muted mt-0.5 leading-snug truncate">
              {isUploading
                ? uploadProgress.fileName
                : hasCompiledJd
                  ? "PDF, image, or text · up to 4 MB"
                  : "Click to add your job description"}
            </div>
          </div>
        </button>

        {lastUploadNotice && !uploadError && (
          <p className="text-xs text-ink-secondary px-1 leading-snug">
            {lastUploadNotice}
          </p>
        )}

        {uploadError && (
          <div
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5 text-xs text-danger-text flex flex-col gap-1.5"
          >
            <div className="flex items-start gap-1.5">
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-snug">{uploadError.message}</span>
            </div>
            {uploadError.canUseByok && (
              <button
                type="button"
                onClick={onOpenInspector}
                className="self-start text-xs font-semibold text-brand-text underline underline-offset-2 hover:text-brand cursor-pointer"
              >
                Add API Key
              </button>
            )}
          </div>
        )}
      </div>

      {/* Applicant Cards List */}
      {candidates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-canvas/60 p-5 text-center space-y-3">
          <p className="text-xs text-ink-secondary leading-relaxed">
            No applicants in this role yet. Upload resumes above to start
            fair-chance voice screening.
          </p>
          {onLoadSampleApplicants && (
            <button
              type="button"
              onClick={onLoadSampleApplicants}
              className="rounded-lg border border-line-strong bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle transition-colors cursor-pointer"
            >
              Load Sample Applicants
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2" role="list">
          {candidates.map((candidate) => {
            const isSelected = candidate.id === selectedId;
            const pill = STATUS_PILL_STYLE[candidate.status];
            const subtitleRole =
              candidate.facts?.currentOrLastRole || candidate.fileName;
            const subtitleLocation = candidate.facts?.location;
            const subtitle = subtitleLocation
              ? `${subtitleRole} · ${subtitleLocation}`
              : subtitleRole;
            const fairChanceTag = getFairChanceTag(candidate);

            return (
              <li key={candidate.id} className="relative group">
                <button
                  type="button"
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onSelect(candidate.id)}
                  className={`w-full rounded-xl p-3 border transition-all text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                    isSelected
                      ? "border-brand bg-brand-soft/55 shadow-[0_1px_3px_rgba(194,89,52,0.08)]"
                      : "border-line bg-white hover:border-line-strong hover:bg-canvas/70"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* 36px Soft-Tinted Initial Avatar */}
                    <div
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${getAvatarTone(
                        candidate.name,
                      )}`}
                    >
                      {getInitials(candidate.name)}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5 pr-6">
                      {/* Full Name — NEVER truncated */}
                      <div className="text-sm font-semibold text-ink leading-snug break-words">
                        {candidate.name}
                      </div>

                      {/* Subtitle: Role / File + Location */}
                      <div
                        title={subtitle}
                        className="text-xs text-ink-secondary leading-snug line-clamp-2"
                      >
                        {subtitle}
                      </div>

                      {/* ONE Plain-English Status Pill + Quiet Fair-Chance Micro-Tag */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium leading-snug ${pill.className}`}
                        >
                          {pill.label}
                        </span>
                        {fairChanceTag && (
                          <span className="text-xs text-ink-muted leading-snug">
                            {fairChanceTag}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>

                {/* Hover / Focus-Within Delete Action */}
                <button
                  type="button"
                  aria-label={`Remove ${candidate.name}`}
                  title={`Remove ${candidate.name}`}
                  onClick={() => onRemoveCandidate(candidate.id)}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg text-ink-muted hover:text-danger-text hover:bg-danger-soft opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
