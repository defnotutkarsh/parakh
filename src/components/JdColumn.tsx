"use client";

import { useState } from "react";
import { AlertCircle, ChevronUp, Loader2, Plus, X } from "lucide-react";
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

export interface JdCompileError {
  message: string;
  canUseByok?: boolean;
}

export interface JdColumnProps {
  jdText: string;
  compiledJd: CompiledJD | null;
  language?: LanguageMode;
  byokKey?: string;
  isSampleCampaign: boolean;
  isCompiling: boolean;
  compileError: JdCompileError | null;
  lastCompileMeta: { cached: boolean; ms: number } | null;
  onJdTextChange: (value: string) => void;
  onCompileJd: () => void;
  onLoadSample: () => void;
  onClearToCustom: () => void;
  onUpdateCompiledJd: (updater: (prev: CompiledJD) => CompiledJD) => void;
  onTranslateLatency?: (ms: number) => void;
  onOpenByok: () => void;
}

export function JdColumn({
  jdText,
  compiledJd,
  language = "hinglish",
  byokKey = "",
  isSampleCampaign,
  isCompiling,
  compileError,
  onJdTextChange,
  onCompileJd,
  onLoadSample,
  onUpdateCompiledJd,
  onTranslateLatency,
  onOpenByok,
}: JdColumnProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [newCriterionLabel, setNewCriterionLabel] = useState("");
  const [addingCriterion, setAddingCriterion] = useState(false);
  const [jdTranslation, setJdTranslation] = useState<{
    sourceKey: string;
    text: string;
    target: SarvamLanguageCode;
  } | null>(null);

  const criteria = compiledJd?.criteria ?? [];
  const stage2Enabled = compiledJd?.stage2Enabled ?? true;
  const stage2Type: Stage2Type = compiledJd?.stage2Type ?? "roleplay";
  const canCompile = jdText.trim().length >= 20 && !isCompiling;
  const showExpanded =
    !compiledJd || isExpanded || isCompiling || Boolean(compileError);

  const jdTranslatableSource = compiledJd
    ? [
        compiledJd.roleTitle,
        compiledJd.summary,
        ...criteria.map((c) => `- ${c.label}`),
      ]
        .filter(Boolean)
        .join("\n")
    : jdText.trim();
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
    onUpdateCompiledJd((prev) => ({
      ...prev,
      criteria: prev.criteria.filter((c) => c.id !== id),
    }));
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
    const existing = new Set(compiledJd.criteria.map((c) => c.id));
    let id = baseSlug;
    let suffix = 2;
    while (existing.has(id)) {
      id = `${baseSlug}_${suffix}`;
      suffix += 1;
    }
    const created: CompiledCriterion = {
      id,
      label,
      required: true,
      probeHint: `Ask the candidate directly about ${label}.`,
    };
    onUpdateCompiledJd((prev) => ({
      ...prev,
      criteria: [...prev.criteria, created],
    }));
    setNewCriterionLabel("");
    setAddingCriterion(false);
  };

  // Compact collapsed mode when role checklist is ready
  if (!showExpanded && compiledJd) {
    const mustHaveLabel =
      criteria.length === 1 ? "1 must-have" : `${criteria.length} must-haves`;
    const practicalSummary = stage2Enabled ? "Practical Q on" : "Practical Q off";

    return (
      <section className="px-4 py-2.5 sm:px-5 border-b border-[#E6E1D8] flex flex-col gap-1.5 bg-[#FAF8F5]">
        {/* Row 1: Step 1 Header + Single Edit Action */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-mono text-[10px] font-medium tracking-[0.12em] uppercase text-[#5C5954] whitespace-nowrap">
            STEP 1 · ROLE
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="text-[11px] font-medium text-[#B84700] hover:underline transition-colors duration-150 cursor-pointer"
            >
              Edit
            </button>
            {!isSampleCampaign && (
              <>
                <span className="text-[#D6CFC2] text-[10px]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  title="Load sample role and 3 demo resumes"
                  onClick={() => {
                    setIsExpanded(false);
                    onLoadSample();
                  }}
                  className="text-[11px] font-medium text-[#5C5954] hover:text-[#141413] hover:underline transition-colors duration-150 cursor-pointer"
                >
                  Load sample
                </button>
              </>
            )}
          </div>
        </div>

        {/* Row 2: Calm 2-Line Role Summary + 1-Click Translate */}
        <div className="min-w-0">
          <div className="font-medium text-[13px] leading-snug text-[#141413] truncate">
            {compiledJd.roleTitle}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-[11px] leading-snug text-[#5C5954]">
              {mustHaveLabel} · {practicalSummary}
            </p>
            <TranslateControl
              sourceText={jdTranslatableSource}
              defaultTarget={defaultJdTarget}
              byokKey={byokKey}
              translatedText={activeJdTranslation?.text ?? null}
              translatedTarget={activeJdTranslation?.target ?? null}
              compact
              onTranslated={({ text, targetLanguage, translateMs }) => {
                setJdTranslation({
                  sourceKey: jdTranslatableSource,
                  text,
                  target: targetLanguage,
                });
                if (translateMs) onTranslateLatency?.(translateMs);
              }}
              onClear={() => setJdTranslation(null)}
              onOpenByok={onOpenByok}
            />
          </div>
        </div>

        {activeJdTranslation && (
          <div className="mt-1 rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2.5 py-2 text-[11px] leading-relaxed text-[#141413] whitespace-pre-line">
            {activeJdTranslation.text}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="px-4 py-3.5 sm:px-5 border-b border-[#E6E1D8] flex flex-col gap-3.5">
      {/* Step 1 Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[10px] font-medium tracking-[0.12em] uppercase text-[#5C5954] whitespace-nowrap">
          STEP 1 · ROLE
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          {compiledJd && (
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#141413] hover:underline transition-colors duration-150 cursor-pointer"
            >
              <ChevronUp className="w-3 h-3" aria-hidden="true" />
              <span>Done</span>
            </button>
          )}
          {!isSampleCampaign && (
            <>
              {compiledJd && (
                <span className="text-[#D6CFC2] text-[10px]" aria-hidden="true">
                  ·
                </span>
              )}
              <button
                type="button"
                title="Load sample role and 3 demo resumes"
                onClick={() => {
                  setIsExpanded(false);
                  onLoadSample();
                }}
                className="text-[11px] font-medium text-[#B84700] hover:underline transition-colors duration-150 cursor-pointer"
              >
                Load sample
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role Description Input */}
      <div className="flex flex-col gap-2">
        {!compiledJd && (
          <p className="text-[11.5px] leading-snug text-[#5C5954]">
            Paste a job description below, or load our sample role to test in 1
            click.
          </p>
        )}

        <textarea
          rows={4}
          value={jdText}
          onChange={(e) => onJdTextChange(e.target.value)}
          aria-label="Job description"
          placeholder="Paste any job description (20+ chars) — Parakh turns it into role must-haves and voice-call questions..."
          className="w-full rounded-[5px] border border-[#E6E1D8] bg-[#FFFFFF] px-3 py-2 text-[12.5px] leading-relaxed text-[#141413] placeholder:text-[#5C5954]/70 focus:outline-none focus:border-[#141413] transition-colors duration-150 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!canCompile}
            onClick={() => {
              setIsExpanded(true);
              onCompileJd();
            }}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
              canCompile
                ? "bg-[#141413] text-[#FAF8F5] hover:bg-[#262624] cursor-pointer"
                : "bg-[#E6E1D8] text-[#5C5954] cursor-not-allowed"
            }`}
          >
            {isCompiling && (
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            )}
            <span>
              {isCompiling ? "Saving checklist..." : "Save Role Checklist"}
            </span>
          </button>

          <div className="text-[10.5px] text-[#5C5954] min-w-0">
            {compiledJd ? (
              <span className="truncate max-w-[140px] inline-block align-bottom">
                {compiledJd.roleTitle}
              </span>
            ) : (
              <span>Min 20 chars</span>
            )}
          </div>
        </div>

        {jdTranslatableSource.length >= 20 && (
          <div className="flex flex-col gap-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#5C5954]">
                TRANSLATE BRIEF
              </span>
              <TranslateControl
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
                  if (translateMs) onTranslateLatency?.(translateMs);
                }}
                onClear={() => setJdTranslation(null)}
                onOpenByok={onOpenByok}
              />
            </div>
            {activeJdTranslation && (
              <div className="rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#141413] whitespace-pre-line">
                {activeJdTranslation.text}
              </div>
            )}
          </div>
        )}

        {compileError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-[4px] border border-[#F6C8C8] bg-[#FDECEC] px-2.5 py-2 text-[11px] text-[#A61B1B]"
          >
            <div className="flex items-start gap-1.5 min-w-0">
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{compileError.message}</span>
            </div>
            {compileError.canUseByok && (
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

      {/* Hairline-Divided Editable Must-Haves Ledger */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E6E1D8]">
          <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#5C5954]">
            ROLE MUST-HAVES
          </span>
          <span className="font-mono text-[10px] tabular-nums text-[#5C5954]">
            {criteria.length}
          </span>
        </div>

        {compiledJd ? (
          <>
            <ol className="divide-y divide-[#E6E1D8] border-b border-[#E6E1D8]">
              {criteria.map((item, idx) => (
                <li
                  key={item.id}
                  className="py-1.5 flex items-center gap-2 text-[12.5px] leading-snug text-[#141413] group"
                >
                  <span className="font-mono text-[10px] tabular-nums text-[#5C5954] shrink-0">
                    {idx + 1}
                  </span>

                  <input
                    type="text"
                    value={item.label}
                    aria-label={`Must-have ${idx + 1}`}
                    onChange={(e) =>
                      handleCriterionLabelChange(item.id, e.target.value)
                    }
                    className="flex-1 min-w-0 bg-transparent px-1 py-0.5 rounded-[3px] text-[12.5px] text-[#141413] focus:bg-[#FFFFFF] focus:outline-none focus:ring-1 focus:ring-[#141413]"
                  />

                  <button
                    type="button"
                    onClick={() => handleToggleCriterionRequired(item.id)}
                    title="Toggle Must-Have vs Optional"
                    className={`font-mono text-[9.5px] tracking-[0.06em] uppercase px-1.5 py-0.5 rounded-[3px] border shrink-0 transition-colors duration-150 cursor-pointer ${
                      item.required
                        ? "border-[#F5D0B5] bg-[#FFF1E6] text-[#B84700]"
                        : "border-[#E6E1D8] bg-transparent text-[#5C5954]"
                    }`}
                  >
                    {item.required ? "MUST" : "OPT"}
                  </button>

                  {criteria.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCriterion(item.id)}
                      aria-label={`Remove ${item.label}`}
                      className="text-[#5C5954]/60 hover:text-[#A61B1B] p-0.5 shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ol>

            {criteria.length < 8 && (
              <div className="pt-2">
                {addingCriterion ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newCriterionLabel}
                      onChange={(e) => setNewCriterionLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCriterion();
                        } else if (e.key === "Escape") {
                          setAddingCriterion(false);
                          setNewCriterionLabel("");
                        }
                      }}
                      placeholder="Add a role must-have..."
                      className="flex-1 min-w-0 rounded-[4px] border border-[#141413] bg-[#FFFFFF] px-2 py-1 text-xs text-[#141413] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCriterion}
                      className="rounded-[4px] bg-[#141413] text-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCriterion(false);
                        setNewCriterionLabel("");
                      }}
                      aria-label="Cancel adding must-have"
                      className="p-1 text-[#5C5954] hover:text-[#141413] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddingCriterion(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C5954] hover:text-[#141413] transition-colors duration-150 cursor-pointer"
                  >
                    <Plus
                      className="w-3 h-3 stroke-[#E85D04]"
                      aria-hidden="true"
                    />
                    <span>Add must-have</span>
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="py-3 text-xs text-[#5C5954] leading-relaxed border-b border-[#E6E1D8]">
            Your checklist appears here once you click{" "}
            <strong className="font-medium text-[#141413]">
              Save Role Checklist
            </strong>
            .
          </p>
        )}
      </div>

      {/* Practical Question Controls */}
      {compiledJd && (
        <div className="flex flex-col gap-2.5 pt-0.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#141413]">
                Practical Question
              </div>
              <p className="text-[11px] text-[#5C5954] mt-0.5 leading-snug">
                Optional short job scenario after basic resume questions
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={stage2Enabled}
              aria-label="Toggle Practical Question"
              onClick={() =>
                onUpdateCompiledJd((prev) => ({
                  ...prev,
                  stage2Enabled: !prev.stage2Enabled,
                }))
              }
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-[4px] border transition-colors duration-150 cursor-pointer ${
                stage2Enabled
                  ? "bg-[#141413] border-[#141413]"
                  : "bg-[#D6CFC2] border-[#CFC9BE]"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-[2px] bg-[#FAF8F5] transition-transform duration-150 ${
                  stage2Enabled ? "translate-x-[18px]" : "translate-x-[2px]"
                }`}
              />
            </button>
          </div>

          {stage2Enabled && (
            <div className="flex flex-col gap-2 pl-2.5 border-l border-[#E6E1D8]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] tracking-[0.1em] uppercase text-[#5C5954]">
                  FORMAT
                </span>
                <div
                  role="group"
                  aria-label="Practical question format"
                  className="inline-flex border border-[#E6E1D8] rounded-[4px] bg-[#FFFFFF] overflow-hidden divide-x divide-[#E6E1D8]"
                >
                  {(["roleplay", "scenario"] as Stage2Type[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={stage2Type === mode}
                      onClick={() =>
                        onUpdateCompiledJd((prev) => ({
                          ...prev,
                          stage2Type: mode,
                        }))
                      }
                      className={`px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em] transition-colors duration-150 cursor-pointer ${
                        stage2Type === mode
                          ? "bg-[#141413] text-[#FAF8F5]"
                          : "text-[#5C5954] hover:text-[#141413]"
                      }`}
                    >
                      {mode === "roleplay" ? "Role-Play" : "Scenario"}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={2}
                value={compiledJd.stage2Brief}
                aria-label="Practical question scenario"
                onChange={(e) =>
                  onUpdateCompiledJd((prev) => ({
                    ...prev,
                    stage2Brief: e.target.value,
                  }))
                }
                className="w-full rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#141413] focus:outline-none focus:border-[#141413] resize-none"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
