"use client";

import { useState } from "react";
import { Languages, Loader2, RotateCcw } from "lucide-react";
import {
  LANGUAGE_PRESETS,
  MAYURA_MAX_CHARS,
  type LanguageMode,
  type SarvamLanguageCode,
} from "@/lib/types";
import { ParakhApiError, translateTextApi } from "@/lib/client/api";

export const TRANSLATE_TARGETS: readonly SarvamLanguageCode[] = [
  "en-IN",
  "hi-IN",
  "ta-IN",
  "kn-IN",
  "te-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "ml-IN",
  "pa-IN",
  "od-IN",
];

export function resolveDefaultTranslateTarget(
  activeLanguage: LanguageMode,
  preferEnglish = true,
): SarvamLanguageCode {
  const activeCode = LANGUAGE_PRESETS[activeLanguage]?.ttsLanguageCode ?? "hi-IN";
  if (preferEnglish) {
    return activeCode === "en-IN" ? "hi-IN" : "en-IN";
  }
  return activeCode === "en-IN" ? "hi-IN" : activeCode;
}

export function getTranslateTargetLabel(code: SarvamLanguageCode): string {
  const preset = LANGUAGE_PRESETS[code];
  if (!preset) return code;
  if (code === "en-IN") return "English";
  return preset.nativeLabel ? `${preset.label} · ${preset.nativeLabel}` : preset.label;
}

function splitTextForMayura(text: string, maxChars = MAYURA_MAX_CHARS - 60): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const lines = trimmed.split("\n");
  const chunks: string[] = [];
  let current = "";

  for (const rawLine of lines) {
    const line = rawLine.length > maxChars ? rawLine.slice(0, maxChars) : rawLine;
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = line;
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 3);
}

export interface TranslateControlProps {
  sourceText: string;
  defaultTarget: SarvamLanguageCode;
  byokKey: string;
  translatedText: string | null;
  translatedTarget: SarvamLanguageCode | null;
  onTranslated: (result: {
    text: string;
    targetLanguage: SarvamLanguageCode;
    translateMs?: number;
  }) => void;
  onClear: () => void;
  onOpenByok?: () => void;
  compact?: boolean;
  label?: string;
}

export function TranslateControl({
  sourceText,
  defaultTarget,
  byokKey,
  translatedText,
  translatedTarget,
  onTranslated,
  onClear,
  onOpenByok,
  compact = false,
  label = "Translate",
}: TranslateControlProps) {
  const [selectedTarget, setSelectedTarget] = useState<SarvamLanguageCode | null>(
    null,
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<{
    message: string;
    canUseByok?: boolean;
  } | null>(null);

  const effectiveTarget = selectedTarget ?? defaultTarget;
  const isShowingTranslation = Boolean(translatedText && translatedTarget);
  const trimmedSource = sourceText.trim();

  const handleTranslate = async (target: SarvamLanguageCode) => {
    if (!trimmedSource || isTranslating) return;
    setIsTranslating(true);
    setError(null);

    try {
      const chunks = splitTextForMayura(trimmedSource);
      const outputs: string[] = [];
      let totalMs = 0;

      for (const chunk of chunks) {
        const res = await translateTextApi(
          {
            text: chunk,
            targetLanguage: target,
            sourceLanguage: "auto",
            model: "mayura:v1",
            mode: "modern-colloquial",
          },
          byokKey,
        );
        outputs.push(res.translatedText);
        if (typeof res.latency?.translateMs === "number") {
          totalMs += res.latency.translateMs;
        }
      }

      onTranslated({
        text: outputs.join("\n"),
        targetLanguage: target,
        translateMs: totalMs > 0 ? totalMs : undefined,
      });
    } catch (err) {
      if (err instanceof ParakhApiError) {
        setError({ message: err.message, canUseByok: err.canUseByok });
      } else {
        setError({
          message: "Translation failed. Please retry.",
        });
      }
    } finally {
      setIsTranslating(false);
    }
  };

  if (!trimmedSource) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        {isShowingTranslation && translatedTarget ? (
          <>
            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#B84700] border border-[#F5D0B5] bg-[#FFF1E6] px-1.5 py-0.5 rounded-[3px] whitespace-nowrap">
              <Languages className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              <span>
                {LANGUAGE_PRESETS[translatedTarget]?.shortLabel ?? translatedTarget}
              </span>
            </span>
            <select
              aria-label="Translation language"
              value={translatedTarget}
              disabled={isTranslating}
              onChange={(e) => {
                const next = e.target.value as SarvamLanguageCode;
                setSelectedTarget(next);
                void handleTranslate(next);
              }}
              className="h-6 max-w-[118px] rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-1.5 text-[10.5px] text-[#141413] focus:outline-none focus:border-[#141413] cursor-pointer"
            >
              {TRANSLATE_TARGETS.map((code) => (
                <option key={code} value={code}>
                  {getTranslateTargetLabel(code)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onClear();
              }}
              className="h-6 inline-flex items-center gap-1 px-1.5 rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] text-[10.5px] font-medium text-[#5C5954] hover:border-[#141413] hover:text-[#141413] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              <span>Original</span>
            </button>
          </>
        ) : (
          <>
            {!compact && (
              <select
                aria-label="Translation language"
                value={effectiveTarget}
                disabled={isTranslating}
                onChange={(e) =>
                  setSelectedTarget(e.target.value as SarvamLanguageCode)
                }
                className="h-6 max-w-[116px] rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-1.5 text-[10.5px] text-[#5C5954] focus:outline-none focus:border-[#141413] cursor-pointer"
              >
                {TRANSLATE_TARGETS.map((code) => (
                  <option key={code} value={code}>
                    {getTranslateTargetLabel(code)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={isTranslating}
              title={`Translate to ${getTranslateTargetLabel(effectiveTarget)} via Sarvam Mayura`}
              onClick={() => {
                void handleTranslate(effectiveTarget);
              }}
              className="h-6 inline-flex items-center gap-1 px-2 rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] text-[10.5px] font-medium text-[#141413] hover:border-[#141413] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isTranslating ? (
                <Loader2
                  className="w-3 h-3 animate-spin stroke-[#E85D04] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Languages
                  className="w-3 h-3 text-[#5C5954] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>
                {isTranslating
                  ? "Translating..."
                  : compact
                    ? `${label} (${LANGUAGE_PRESETS[effectiveTarget]?.shortLabel ?? effectiveTarget})`
                    : label}
              </span>
            </button>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="text-[10.5px] text-[#A61B1B] inline-flex items-center gap-1.5"
        >
          <span>{error.message}</span>
          {error.canUseByok && onOpenByok && (
            <button
              type="button"
              onClick={onOpenByok}
              className="font-mono text-[9.5px] uppercase text-[#B84700] underline cursor-pointer shrink-0"
            >
              Add API Key
            </button>
          )}
        </div>
      )}
    </div>
  );
}
