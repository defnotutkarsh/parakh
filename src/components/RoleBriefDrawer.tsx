"use client";

import { useEffect, useId, useState } from "react";
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  type CompiledCriterion,
  type CompiledJD,
  type LanguageMode,
  type SarvamLanguageCode,
  type Stage2Type,
} from "@/lib/types";
import {
  TranslateControl,
  resolveDefaultTranslateTarget,
} from "@/components/TranslateControl";

export interface RoleBriefCompileError {
  message: string;
  canUseByok?: boolean;
}

export interface RoleBriefDrawerProps {
  open: boolean;
  onClose: () => void;
  jdText: string;
  compiledJd: CompiledJD | null;
  language: LanguageMode;
  byokKey: string;
  isSampleCampaign?: boolean;
  isCompiling: boolean;
  compileError: RoleBriefCompileError | null;
  onJdTextChange: (value: string) => void;
  onCompileJd: () => void;
  onLoadSample: () => void;
  onUpdateCompiledJd: (updater: (prev: CompiledJD) => CompiledJD) => void;
  onTranslateLatency?: (ms: number) => void;
  onOpenInspector?: () => void;
}

interface JdTranslationState {
  sourceKey: string;
  text: string;
  target: SarvamLanguageCode;
}

function RoleBriefDrawerPanel({
  onClose,
  jdText,
  compiledJd,
  language,
  byokKey,
  isSampleCampaign = false,
  isCompiling,
  compileError,
  onJdTextChange,
  onCompileJd,
  onLoadSample,
  onUpdateCompiledJd,
  onTranslateLatency,
  onOpenInspector,
}: Omit<RoleBriefDrawerProps, "open">) {
  const titleId = useId();
  const jdTextareaId = useId();
  const stage2BriefId = useId();
  const newCriterionId = useId();

  const [addingCriterion, setAddingCriterion] = useState(false);
  const [newCriterionLabel, setNewCriterionLabel] = useState("");
  const [newCriterionRequired, setNewCriterionRequired] = useState(true);
  const [jdTranslation, setJdTranslation] = useState<JdTranslationState | null>(
    null,
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const criteria = compiledJd?.criteria ?? [];
  const mustHaveCount = criteria.filter((c) => c.required).length;
  const stage2Enabled = compiledJd?.stage2Enabled ?? true;
  const stage2Type: Stage2Type = compiledJd?.stage2Type ?? "roleplay";
  const trimmedJdLength = jdText.trim().length;
  const canCompile = trimmedJdLength >= 20 && !isCompiling;

  const jdTranslatableSource = compiledJd
    ? [
        compiledJd.roleTitle,
        compiledJd.summary,
        ...criteria.map(
          (c) => `- ${c.label} (${c.required ? "Must-Have" : "Optional"})`,
        ),
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const activeJdTranslation =
    jdTranslation && jdTranslation.sourceKey === jdTranslatableSource
      ? jdTranslation
      : null;

  const defaultJdTarget = resolveDefaultTranslateTarget(language, false);

  const handleCriterionLabelChange = (id: string, label: string) => {
    onUpdateCompiledJd((prev) => ({
      ...prev,
      criteria: prev.criteria.map((c) => (c.id === id ? { ...c, label } : c)),
    }));
  };

  const handleToggleCriterionRequired = (id: string) => {
    onUpdateCompiledJd((prev) => ({
      ...prev,
      criteria: prev.criteria.map((c) =>
        c.id === id ? { ...c, required: !c.required } : c,
      ),
    }));
  };

  const handleDeleteCriterion = (id: string) => {
    onUpdateCompiledJd((prev) => {
      if (prev.criteria.length <= 1) return prev;
      return {
        ...prev,
        criteria: prev.criteria.filter((c) => c.id !== id),
      };
    });
  };

  const handleAddCriterion = () => {
    const label = newCriterionLabel.trim();
    if (!label || !compiledJd) return;

    const baseSlug =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32) || "custom_criterion";

    const existingIds = new Set(compiledJd.criteria.map((c) => c.id));
    let id = baseSlug;
    let suffix = 2;
    while (existingIds.has(id)) {
      id = `${baseSlug}_${suffix}`;
      suffix += 1;
    }

    const created: CompiledCriterion = {
      id,
      label,
      required: newCriterionRequired,
      probeHint: `Ask the candidate directly about ${label}.`,
    };

    onUpdateCompiledJd((prev) => ({
      ...prev,
      criteria: [...prev.criteria, created],
    }));

    setNewCriterionLabel("");
    setNewCriterionRequired(true);
    setAddingCriterion(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Accessible Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#1C1917]/30 backdrop-blur-[1px] transition-opacity duration-200 ease-out opacity-100 starting:opacity-0 motion-reduce:transition-none"
      />

      {/* Slide-Over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full max-w-md bg-white shadow-[var(--shadow-popover)] border-l border-[#E7DDD1] flex flex-col h-full overflow-x-hidden transition-all duration-200 ease-out translate-x-0 opacity-100 starting:translate-x-full starting:opacity-0 motion-reduce:transition-none"
      >
        {/* Drawer Header */}
        <header className="shrink-0 px-5 py-4 border-b border-[#E7DDD1] bg-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText
                className="w-4 h-4 text-[#C25934] shrink-0"
                aria-hidden="true"
              />
              <h2
                id={titleId}
                className="font-display text-lg font-bold tracking-[-0.02em] text-[#1C1917]"
              >
                Role Brief
              </h2>
              {isSampleCampaign && (
                <span className="rounded-full bg-[#F3ECE3] border border-[#E7DDD1] px-2.5 py-0.5 text-xs font-medium text-[#57534E]">
                  Sample
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
              Edit the job description, checklist criteria, and practical round.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Role Brief"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-6 bg-[#FAF6F0]/50">
          {/* Compiled Role Preview + Inline Translate JD */}
          {compiledJd && (
            <section
              aria-label="Compiled role summary"
              className="rounded-xl bg-white border border-[#E7DDD1] p-4 shadow-[var(--shadow-card)] space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-semibold text-[#1C1917] tracking-normal leading-relaxed break-words">
                    {compiledJd.roleTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#78716C] tabular-nums">
                    {criteria.length}{" "}
                    {criteria.length === 1 ? "criterion" : "criteria"} ·{" "}
                    {mustHaveCount} must-have ·{" "}
                    {stage2Enabled
                      ? stage2Type === "scenario"
                        ? "Scenario round on"
                        : "Role-play round on"
                      : "Practical round off"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECF6F0] border border-[#B7DEC8] px-2.5 py-1 text-xs font-medium text-[#165237] shrink-0">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Ready</span>
                </span>
              </div>

              {compiledJd.summary && (
                <p className="text-sm text-[#57534E] tracking-normal leading-relaxed break-words">
                  {compiledJd.summary}
                </p>
              )}

              {jdTranslatableSource.length > 0 && (
                <div className="pt-3 border-t border-[#E7DDD1] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#57534E]">
                      Role summary translation
                    </span>
                    <TranslateControl
                      label="Translate JD"
                      sourceText={jdTranslatableSource}
                      defaultTarget={defaultJdTarget}
                      byokKey={byokKey}
                      translatedText={activeJdTranslation?.text ?? null}
                      translatedTarget={activeJdTranslation?.target ?? null}
                      onTranslated={({ text, targetLanguage, translateMs }) => {
                        setJdTranslation({
                          sourceKey: jdTranslatableSource,
                          text,
                          target: targetLanguage,
                        });
                        if (translateMs) {
                          onTranslateLatency?.(translateMs);
                        }
                      }}
                      onClear={() => setJdTranslation(null)}
                      onOpenByok={onOpenInspector}
                    />
                  </div>

                  {activeJdTranslation && (
                    <div className="rounded-lg border border-[#F2C7B6] bg-[#FDF1EC]/60 px-3.5 py-3 space-y-1.5">
                      <span className="block text-xs font-semibold text-[#9E4220]">
                        Translated summary & criteria
                      </span>
                      <p className="text-sm text-[#1C1917] tracking-normal leading-relaxed whitespace-pre-line break-words">
                        {activeJdTranslation.text}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Job Description Textarea & Actions */}
          <section aria-label="Job description input" className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor={jdTextareaId}
                className="text-sm font-semibold text-[#1C1917]"
              >
                Job Description
              </label>
              <span
                className={`text-xs tabular-nums ${
                  trimmedJdLength >= 20 ? "text-[#165237]" : "text-[#78716C]"
                }`}
              >
                {trimmedJdLength >= 20
                  ? `${trimmedJdLength} chars`
                  : `${trimmedJdLength} / 20 min chars`}
              </span>
            </div>

            {!compiledJd && (
              <p className="text-xs text-[#57534E] leading-relaxed">
                Paste a job description below to build your fair-chance
                checklist and live voice screening questions, or start with our
                sample role.
              </p>
            )}

            <textarea
              id={jdTextareaId}
              rows={5}
              value={jdText}
              onChange={(e) => onJdTextChange(e.target.value)}
              placeholder="Paste any job description (minimum 20 characters) — Parakh extracts key requirements and follow-up questions for Asha..."
              className="w-full rounded-xl border border-[#D4C5B3] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] tracking-normal leading-relaxed placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934] focus:ring-2 focus:ring-[#C25934]/15 transition-colors resize-y"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!canCompile}
                onClick={onCompileJd}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                  canCompile
                    ? "bg-[#C25934] hover:bg-[#A64726] text-white cursor-pointer"
                    : "bg-[#E7DDD1] text-[#78716C] cursor-not-allowed"
                }`}
              >
                {isCompiling && (
                  <Loader2
                    className="w-4 h-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isCompiling ? "Saving Checklist…" : "Save Role Checklist"}
                </span>
              </button>

              <button
                type="button"
                disabled={isCompiling}
                onClick={() => {
                  setJdTranslation(null);
                  setAddingCriterion(false);
                  setNewCriterionLabel("");
                  onLoadSample();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles
                  className="w-3.5 h-3.5 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <span>Load CloudBreeze Sample</span>
              </button>
            </div>

            {compileError && (
              <div
                role="alert"
                className="rounded-xl border border-[#F5C2C2] bg-[#FDF0F0] px-3.5 py-3 flex items-start justify-between gap-2.5 text-xs text-[#9B2C2C] leading-relaxed"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle
                    className="w-4 h-4 text-[#C53030] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="break-words">{compileError.message}</span>
                </div>
                {compileError.canUseByok && onOpenInspector && (
                  <button
                    type="button"
                    onClick={onOpenInspector}
                    className="text-xs font-semibold text-[#9E4220] underline hover:text-[#C25934] shrink-0 cursor-pointer"
                  >
                    Add API Key
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Editable Screening Criteria */}
          <section aria-label="Screening criteria" className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Screening Criteria
                </h3>
                <p className="text-xs text-[#57534E] leading-relaxed">
                  Missing resume criteria become respectful voice follow-ups.
                </p>
              </div>
              <span className="text-xs font-medium text-[#78716C] tabular-nums shrink-0">
                {criteria.length} / 8
              </span>
            </div>

            {compiledJd ? (
              <div className="space-y-2.5">
                <ol className="rounded-xl bg-white border border-[#E7DDD1] divide-y divide-[#E7DDD1] overflow-hidden">
                  {criteria.map((item, idx) => (
                    <li
                      key={item.id}
                      className="px-3.5 py-3 flex flex-col gap-2"
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-xs font-medium text-[#78716C] tabular-nums w-4 pt-1.5 shrink-0">
                          {idx + 1}.
                        </span>

                        <textarea
                          rows={2}
                          value={item.label}
                          aria-label={`Criterion ${idx + 1}`}
                          onChange={(e) =>
                            handleCriterionLabelChange(item.id, e.target.value)
                          }
                          className="flex-1 min-w-0 w-full rounded-md bg-transparent px-2 py-1 text-sm text-[#1C1917] tracking-normal leading-relaxed hover:bg-[#FAF6F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C25934]/20 resize-none"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pl-6">
                        <button
                          type="button"
                          onClick={() => handleToggleCriterionRequired(item.id)}
                          title={
                            item.required
                              ? "Required must-have — click to mark optional"
                              : "Optional nice-to-have — click to mark must-have"
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                            item.required
                              ? "bg-[#FDF1EC] border-[#F2C7B6] text-[#9E4220] hover:bg-[#FCE4DA]"
                              : "bg-[#F3ECE3] border-[#E7DDD1] text-[#57534E] hover:bg-[#E7DDD1]"
                          }`}
                        >
                          {item.required ? "Must-Have" : "Optional"}
                        </button>

                        {criteria.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCriterion(item.id)}
                            aria-label={`Delete criterion ${item.label}`}
                            className="p-1.5 rounded-md text-[#78716C] hover:text-[#9B2C2C] hover:bg-[#FDF0F0] transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>

                {criteria.length < 8 && (
                  <div>
                    {addingCriterion ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAddCriterion();
                        }}
                        className="rounded-xl bg-white border border-[#D4C5B3] p-3 space-y-2.5"
                      >
                        <label htmlFor={newCriterionId} className="sr-only">
                          New screening criterion
                        </label>
                        <input
                          id={newCriterionId}
                          type="text"
                          value={newCriterionLabel}
                          autoFocus
                          onChange={(e) => setNewCriterionLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.stopPropagation();
                              setAddingCriterion(false);
                              setNewCriterionLabel("");
                              setNewCriterionRequired(true);
                            }
                          }}
                          placeholder="e.g. Comfortable with 6-day work week"
                          className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white px-3 py-2 text-sm text-[#1C1917] tracking-normal leading-relaxed placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934]"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setNewCriterionRequired((v) => !v)}
                            className={`rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                              newCriterionRequired
                                ? "bg-[#FDF1EC] border-[#F2C7B6] text-[#9E4220]"
                                : "bg-[#F3ECE3] border-[#E7DDD1] text-[#57534E]"
                            }`}
                          >
                            {newCriterionRequired ? "Must-Have" : "Optional"}
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAddingCriterion(false);
                                setNewCriterionLabel("");
                                setNewCriterionRequired(true);
                              }}
                              className="rounded-lg border border-[#D4C5B3] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={!newCriterionLabel.trim()}
                              className="rounded-lg bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#E7DDD1] disabled:text-[#78716C] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              Add Criterion
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingCriterion(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#D4C5B3] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] hover:border-[#C25934] hover:bg-[#FDF1EC]/40 transition-colors cursor-pointer"
                      >
                        <Plus
                          className="w-3.5 h-3.5 text-[#C25934]"
                          aria-hidden="true"
                        />
                        <span>Add criterion</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D4C5B3] bg-white/70 px-4 py-4 text-sm text-[#57534E] leading-relaxed">
                Click{" "}
                <strong className="font-semibold text-[#1C1917]">
                  Save Role Checklist
                </strong>{" "}
                above to generate editable criteria for this role.
              </div>
            )}
          </section>

          {/* Practical Round (Stage 2) */}
          {compiledJd && (
            <section
              aria-label="Practical round settings"
              className="rounded-xl bg-white border border-[#E7DDD1] p-4 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#1C1917]">
                    Practical Round (Part 2)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
                    Include a short hands-on exercise after initial background
                    questions.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={stage2Enabled}
                  aria-label="Toggle Practical Round"
                  onClick={() =>
                    onUpdateCompiledJd((prev) => ({
                      ...prev,
                      stage2Enabled: !prev.stage2Enabled,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    stage2Enabled ? "bg-[#C25934]" : "bg-[#D4C5B3]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      stage2Enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {stage2Enabled && (
                <div className="pt-3 border-t border-[#E7DDD1] space-y-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#57534E]">
                      Round format
                    </span>
                    <div
                      role="group"
                      aria-label="Practical round format"
                      className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F3ECE3] border border-[#E7DDD1]"
                    >
                      {(["roleplay", "scenario"] as Stage2Type[]).map(
                        (mode) => {
                          const active = stage2Type === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                onUpdateCompiledJd((prev) => ({
                                  ...prev,
                                  stage2Type: mode,
                                }))
                              }
                              className={`rounded-md px-3 py-2 text-xs transition-colors cursor-pointer ${
                                active
                                  ? "bg-white text-[#1C1917] font-semibold shadow-xs"
                                  : "text-[#57534E] font-medium hover:text-[#1C1917]"
                              }`}
                            >
                              {mode === "roleplay" ? "Role-Play" : "Scenario"}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={stage2BriefId}
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Exercise brief
                    </label>
                    <textarea
                      id={stage2BriefId}
                      rows={3}
                      value={compiledJd.stage2Brief}
                      onChange={(e) =>
                        onUpdateCompiledJd((prev) => ({
                          ...prev,
                          stage2Brief: e.target.value,
                        }))
                      }
                      placeholder="Describe the 90-second practical role-play or job scenario..."
                      className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white px-3 py-2.5 text-sm text-[#1C1917] tracking-normal leading-relaxed placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934] focus:ring-2 focus:ring-[#C25934]/15 transition-colors resize-y"
                    />
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Drawer Footer */}
        <footer className="shrink-0 px-5 py-3.5 border-t border-[#E7DDD1] bg-white flex items-center justify-between gap-3">
          <span className="text-xs text-[#78716C]">
            Edits apply to this role right away.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D4C5B3] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
          >
            Done
          </button>
        </footer>
      </aside>
    </div>
  );
}

export function RoleBriefDrawer({ open, ...rest }: RoleBriefDrawerProps) {
  if (!open) return null;
  return <RoleBriefDrawerPanel {...rest} />;
}
