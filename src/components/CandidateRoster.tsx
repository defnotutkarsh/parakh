"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import type { PreCampaignValidation } from "@/lib/client/campaigns";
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

export interface CandidateRosterProps {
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
  onOpenByok: () => void;
  onDedupe?: () => void;
}

const STATUS_STAMP: Record<
  CandidateStatus,
  { dot: string; text: string; label: string }
> = {
  Shortlisted: {
    dot: "bg-[#17663A]",
    text: "text-[#17663A]",
    label: "Shortlisted",
  },
  "Needs Probe": {
    dot: "bg-[#E85D04]",
    text: "text-[#B84700]",
    label: "Ready to Call",
  },
  Hold: { dot: "bg-[#E85D04]", text: "text-[#B84700]", label: "Hold" },
  Screened: { dot: "bg-[#2B4C7E]", text: "text-[#2B4C7E]", label: "Screened" },
  Reject: { dot: "bg-[#A61B1B]", text: "text-[#A61B1B]", label: "Reject" },
  Pending: { dot: "bg-[#5C5954]", text: "text-[#5C5954]", label: "Pending" },
};

const SAMPLE_HERO_CUES: Record<string, { label: string; className: string }> = {
  "sample-aarav-sharma": {
    label: "Missing detail · Ask live",
    className: "border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700]",
  },
  "sample-vikram-singh": {
    label: "Fresher · Fair chance",
    className: "border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700]",
  },
  "sample-neha-patel": {
    label: "Full match · Ready",
    className: "border-[#CBE5D5] bg-[#EDF7F0] text-[#17663A]",
  },
};

const ACCEPTED_TYPES = ".pdf,.png,.jpg,.jpeg,.webp,.txt";

function summarizeFlagCounts(candidate: CandidateRecord): {
  trueCount: number;
  unknownCount: number;
  falseCount: number;
} {
  let trueCount = 0;
  let unknownCount = 0;
  let falseCount = 0;
  for (const flag of candidate.flags) {
    if (flag.status === "true") trueCount += 1;
    else if (flag.status === "false") falseCount += 1;
    else unknownCount += 1;
  }
  return { trueCount, unknownCount, falseCount };
}

function formatValidationSummary(validation: PreCampaignValidation): string {
  const parts: string[] = [];
  const dupCount = Math.max(
    validation.duplicatePhoneCount,
    validation.duplicateNameCount,
  );
  if (dupCount > 0) {
    parts.push(`${dupCount} duplicate resume${dupCount === 1 ? "" : "s"}`);
  }
  if (validation.missingPhoneCount > 0) {
    parts.push(`${validation.missingPhoneCount} missing phone`);
  }
  return parts.length > 0 ? parts.join(" · ") : validation.warnings.join(" · ");
}

export function CandidateRoster({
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
  onOpenByok,
  onDedupe,
}: CandidateRosterProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isUploading = uploadProgress !== null;
  const dropDisabled = !hasCompiledJd || isUploading;
  const hasDuplicates =
    validation.duplicatePhoneCount > 0 || validation.duplicateNameCount > 0;
  const validationSummary = formatValidationSummary(validation);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || dropDisabled) return;
    onUploadFiles(Array.from(fileList));
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <section className="px-4 py-3.5 sm:px-5 flex-1 flex flex-col gap-3">
      {/* Step 2 Heading */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[10px] font-medium tracking-[0.12em] uppercase text-[#5C5954] whitespace-nowrap">
          STEP 2 · APPLICANTS
        </h2>
        <span className="font-mono text-[10.5px] tabular-nums text-[#5C5954]">
          {candidates.length}
        </span>
      </div>

      {/* Multi-File Resume Dropzone */}
      <div className="flex flex-col gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          disabled={dropDisabled}
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
          aria-label="Upload candidate resumes"
        />

        <button
          type="button"
          disabled={dropDisabled}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dropDisabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`w-full text-left border border-dashed rounded-[5px] px-3 py-2.5 flex items-center gap-2.5 transition-colors duration-150 ${
            dropDisabled
              ? "border-[#E6E1D8] bg-[#FAF8F5] opacity-70 cursor-not-allowed"
              : isDragging
                ? "border-[#E85D04] bg-[#FFF1E6]/50 cursor-pointer"
                : "border-[#CFC9BE] hover:border-[#141413] bg-white/70 cursor-pointer"
          }`}
        >
          <div className="w-7 h-7 rounded-[4px] border border-[#E6E1D8] bg-[#FAF8F5] flex items-center justify-center shrink-0">
            {isUploading ? (
              <Loader2
                className="w-3.5 h-3.5 stroke-[#E85D04] animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Upload
                className="w-3.5 h-3.5 stroke-[#E85D04]"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[#141413] leading-snug">
              {isUploading
                ? `Reading ${uploadProgress.current}/${uploadProgress.total}: ${uploadProgress.fileName}`
                : hasCompiledJd
                  ? "Drop resumes or click"
                  : "Save a role first to upload resumes"}
            </p>
            <p className="text-[10.5px] text-[#5C5954] mt-0.5 leading-snug">
              PDF, image, or text · max 4 MB
            </p>
          </div>
        </button>

        {lastUploadNotice && !uploadError && (
          <p className="text-[11px] leading-snug text-[#5C5954] px-0.5">
            {lastUploadNotice}
          </p>
        )}

        {uploadError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-[4px] border border-[#F6C8C8] bg-[#FDECEC] px-2.5 py-2 text-[11px] text-[#A61B1B]"
          >
            <div className="flex items-start gap-1.5 min-w-0">
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{uploadError.message}</span>
            </div>
            {uploadError.canUseByok && (
              <button
                type="button"
                onClick={onOpenByok}
                className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#B84700] underline shrink-0 cursor-pointer"
              >
                Add API Key
              </button>
            )}
          </div>
        )}
      </div>

      {/* Duplicate / Missing-Phone Hygiene Banner */}
      {candidates.length > 0 && !validation.valid && (
        <div className="flex items-center justify-between gap-2 border-y border-[#F5D0B5] bg-[#FFF1E6]/70 -mx-4 sm:-mx-5 px-4 sm:px-5 py-1.5 text-[11px] text-[#B84700]">
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertTriangle
              className="w-3.5 h-3.5 stroke-[#E85D04] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-snug">{validationSummary}</span>
          </div>
          {hasDuplicates && onDedupe && (
            <button
              type="button"
              onClick={onDedupe}
              aria-label="Remove duplicate resumes"
              title="Remove duplicate resumes"
              className="rounded-[3px] border border-[#E85D04]/60 bg-[#FFFFFF] px-2 py-0.5 text-[10.5px] font-medium text-[#B84700] hover:border-[#141413] hover:text-[#141413] shrink-0 cursor-pointer transition-colors duration-150"
            >
              Remove
            </button>
          )}
        </div>
      )}

      {/* Candidate List + Fair-Chance Legend */}
      <div className="flex flex-col">
        {candidates.length === 0 ? (
          <div className="-mx-4 sm:-mx-5 border-y border-[#E6E1D8] px-4 sm:px-5 py-5 text-xs text-[#5C5954] leading-relaxed">
            Upload candidate resumes above — missing details become live
            questions, never silent rejects.
          </div>
        ) : (
          <>
            <p className="pb-2 text-[11px] leading-snug text-[#5C5954]">
              <span className="text-[#17663A] font-medium">✓</span> On resume ·{" "}
              <span className="text-[#B84700] font-medium">?</span> Asked live
              on call — never rejected
            </p>

            <div className="-mx-4 sm:-mx-5 border-y border-[#E6E1D8] divide-y divide-[#E6E1D8]">
              {candidates.map((candidate) => {
                const isSelected = candidate.id === selectedId;
                const stamp = STATUS_STAMP[candidate.status];
                const counts = summarizeFlagCounts(candidate);
                const heroCue = SAMPLE_HERO_CUES[candidate.id];
                const rowWarnings = validation.candidateWarnings[candidate.id];
                const hasDuplicateWarning = Boolean(
                  rowWarnings?.some((w) => /duplicate/i.test(w)),
                );
                const subtitleParts: string[] = [];
                if (candidate.facts?.currentOrLastRole) {
                  subtitleParts.push(candidate.facts.currentOrLastRole);
                } else {
                  subtitleParts.push(candidate.fileName);
                }
                if (candidate.facts?.location) {
                  subtitleParts.push(candidate.facts.location);
                }
                if (hasDuplicateWarning) {
                  if (candidate.scorecard) {
                    subtitleParts.push("Screened");
                  } else if (candidate.facts?.currentOrLastRole) {
                    subtitleParts.push(candidate.fileName);
                  } else {
                    subtitleParts.push("Not called");
                  }
                }

                return (
                  <div
                    key={candidate.id}
                    className={`group flex items-stretch border-l-2 transition-colors duration-150 ${
                      isSelected
                        ? "border-l-[#E85D04] bg-[#FFFFFF]"
                        : "border-l-transparent bg-transparent hover:bg-white/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(candidate.id)}
                      aria-pressed={isSelected}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2.5 py-2.5 pl-[14px] pr-2 sm:pl-[18px] text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13px] font-medium text-[#141413] truncate">
                            {candidate.name}
                          </span>
                          {rowWarnings && (
                            <span
                              title={rowWarnings.join(" · ")}
                              className="text-[#B84700] shrink-0"
                            >
                              <AlertTriangle
                                className="w-3 h-3 stroke-[#E85D04]"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-[#5C5954] truncate mt-0.5">
                          {subtitleParts.join(" · ")}
                        </div>

                        {heroCue && (
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 rounded-[3px] border text-[10px] font-medium leading-none ${heroCue.className}`}
                          >
                            {heroCue.label}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${stamp.dot}`}
                          />
                          <span
                            className={`font-mono text-[10.5px] font-medium tracking-[0.01em] whitespace-nowrap ${stamp.text}`}
                          >
                            {stamp.label}
                          </span>
                        </span>

                        {candidate.flags.length > 0 && (
                          <span className="font-mono text-[9.5px] tabular-nums text-[#5C5954] inline-flex items-center gap-1.5">
                            <span className="text-[#17663A]">
                              {counts.trueCount}✓
                            </span>
                            {counts.unknownCount > 0 && (
                              <span className="text-[#B84700]">
                                {counts.unknownCount}?
                              </span>
                            )}
                            {counts.falseCount > 0 && (
                              <span className="text-[#A61B1B]">
                                {counts.falseCount}✕
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveCandidate(candidate.id)}
                      aria-label={`Remove ${candidate.name} from applicants`}
                      title="Remove applicant"
                      className="px-2.5 sm:px-3 text-[#5C5954]/45 hover:text-[#A61B1B] opacity-50 sm:opacity-40 sm:group-hover:opacity-100 hover:opacity-100 focus:opacity-100 transition-opacity duration-150 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
