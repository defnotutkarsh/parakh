"use client";

import { useId } from "react";
import {
  AlertCircle,
  FileText,
  Loader2,
  Phone,
  Sparkles,
  Upload,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Setup page: shown in place of the workspace until the job has a JD  */
/* ------------------------------------------------------------------ */

export interface JobSetupError {
  message: string;
  canUseByok?: boolean;
}

export interface JobSetupStageProps {
  jobName: string;
  jdText: string;
  isCompiling: boolean;
  compileError: JobSetupError | null;
  onJdTextChange: (value: string) => void;
  onCreateChecklist: () => void;
  onUseSample: () => void;
  onOpenInspector?: () => void;
}

const MIN_JD_CHARS = 20;

const NEXT_STEPS = [
  {
    icon: FileText,
    title: "Paste the job description",
    body: "Asha picks out the must-haves and turns them into a checklist.",
  },
  {
    icon: Upload,
    title: "Upload resumes",
    body: "PDF, image or text. Each resume is checked against the list.",
  },
  {
    icon: Phone,
    title: "Asha screens each applicant",
    body: "A 3-minute voice call asks about anything the resume missed.",
  },
] as const;

export function JobSetupStage({
  jobName,
  jdText,
  isCompiling,
  compileError,
  onJdTextChange,
  onCreateChecklist,
  onUseSample,
  onOpenInspector,
}: JobSetupStageProps) {
  const textareaId = useId();
  const hintId = useId();
  const trimmedLength = jdText.trim().length;
  const canCreate = trimmedLength >= MIN_JD_CHARS && !isCompiling;

  return (
    <div className="flex-1 bg-canvas px-4 py-8 sm:px-6 sm:py-12">
      <div className="max-w-2xl mx-auto space-y-6">
        <section className="bg-white rounded-2xl border border-line p-5 sm:p-7 shadow-[var(--shadow-card)] space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink">
              Step 1 of 3 · {jobName}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
              Paste your job description
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Asha reads it and builds a short screening checklist plus
              follow-up questions. You can edit everything afterwards.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor={textareaId} className="sr-only">
              Job description
            </label>
            <textarea
              id={textareaId}
              rows={12}
              autoFocus
              value={jdText}
              aria-describedby={hintId}
              onChange={(e) => onJdTextChange(e.target.value)}
              placeholder={
                "Paste the full job posting here: role title, responsibilities, must-have skills, location, shift, salary range..."
              }
              className="w-full rounded-xl border border-line-strong bg-white px-4 py-3 text-sm text-ink leading-relaxed placeholder:text-ink-muted focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 transition-colors resize-y"
            />
            <p
              id={hintId}
              className={`text-xs tabular-nums ${
                trimmedLength >= MIN_JD_CHARS ? "text-success-text" : "text-ink-muted"
              }`}
            >
              {trimmedLength >= MIN_JD_CHARS
                ? `${trimmedLength} characters · ready`
                : `${trimmedLength} / ${MIN_JD_CHARS} characters minimum`}
            </p>
          </div>

          {compileError && (
            <div
              role="alert"
              className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 flex items-start justify-between gap-3 text-sm text-danger-text leading-relaxed"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle
                  className="w-4 h-4 text-danger shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="break-words">{compileError.message}</span>
              </div>
              {compileError.canUseByok && onOpenInspector && (
                <button
                  type="button"
                  onClick={onOpenInspector}
                  className="text-xs font-semibold text-ink underline hover:text-ink-secondary shrink-0 cursor-pointer"
                >
                  Add API Key
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              disabled={!canCreate}
              onClick={onCreateChecklist}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-action hover:bg-action-hover disabled:bg-line disabled:text-ink-muted disabled:cursor-not-allowed px-5 py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              {isCompiling ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isCompiling ? "Creating checklist…" : "Create screening checklist"}
              </span>
            </button>
            <button
              type="button"
              disabled={isCompiling}
              onClick={onUseSample}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white hover:bg-subtle disabled:opacity-60 px-4 py-3 text-sm font-medium text-ink transition-colors cursor-pointer"
            >
              Use a sample job instead
            </button>
          </div>
        </section>

        <section aria-label="What happens next" className="space-y-3">
          <h2 className="text-xs font-semibold text-ink-muted">
            What happens next
          </h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {NEXT_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className={`rounded-xl border p-4 space-y-2 ${
                    idx === 0
                      ? "border-line-strong bg-subtle"
                      : "border-line bg-white/70"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold ${
                        idx === 0
                          ? "bg-action text-white"
                          : "bg-subtle text-ink-muted"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <Icon
                      className={`w-4 h-4 ${idx === 0 ? "text-ink-secondary" : "text-ink-muted"}`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm font-semibold text-ink leading-snug">
                    {step.title}
                  </p>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    {step.body}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}
