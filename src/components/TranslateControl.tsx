"use client";

import { useRef, useState } from "react";
import { Languages, Loader2, RotateCcw } from "lucide-react";
import {
  LANGUAGE_PRESETS,
  MAYURA_MAX_CHARS,
  type LanguageMode,
  type SarvamLanguageCode,
} from "@/lib/types";
import { ParakhApiError, translateTextApi } from "@/lib/client/api";

const MAX_TRANSLATE_CHUNKS = 10;
const CHUNK_CHAR_LIMIT = MAYURA_MAX_CHARS - 60; // 940 chars per Mayura request (~9,400 chars max)
const TRUNCATED_NOTE_TEXT = "Translated first ~9,400 characters";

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

function splitLongLine(line: string, maxChars: number): string[] {
  if (line.length <= maxChars) return [line];

  const segments: string[] = [];
  let remaining = line.trim();

  while (remaining.length > maxChars) {
    const window = remaining.slice(0, maxChars);
    let cut = -1;

    // Prefer sentence boundaries (. ? ! ।) before falling back to whitespace
    const sentenceMatches = [...window.matchAll(/[.?!।]\s+/g)];
    if (sentenceMatches.length > 0) {
      const lastMatch = sentenceMatches[sentenceMatches.length - 1];
      if (typeof lastMatch.index === "number" && lastMatch.index >= maxChars * 0.4) {
        cut = lastMatch.index + lastMatch[0].length;
      }
    }

    if (cut === -1) {
      const lastSpace = window.lastIndexOf(" ");
      cut = lastSpace >= maxChars * 0.4 ? lastSpace + 1 : maxChars;
    }

    const piece = remaining.slice(0, cut).trim();
    if (piece) segments.push(piece);
    remaining = remaining.slice(cut).trim();
  }

  if (remaining) segments.push(remaining);
  return segments;
}

function splitTextForMayura(
  text: string,
  maxChars = CHUNK_CHAR_LIMIT,
): { chunks: string[]; truncated: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { chunks: [], truncated: false };
  if (trimmed.length <= maxChars) return { chunks: [trimmed], truncated: false };

  const rawLines = trimmed.split("\n");
  const pieces: string[] = [];

  for (const rawLine of rawLines) {
    if (rawLine.length <= maxChars) {
      pieces.push(rawLine);
    } else {
      pieces.push(...splitLongLine(rawLine, maxChars));
    }
  }

  const chunks: string[] = [];
  let current = "";

  for (const piece of pieces) {
    const candidate = current ? `${current}\n${piece}` : piece;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);

  if (chunks.length > MAX_TRANSLATE_CHUNKS) {
    return {
      chunks: chunks.slice(0, MAX_TRANSLATE_CHUNKS),
      truncated: true,
    };
  }

  return { chunks, truncated: false };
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
    truncatedNote?: string;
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
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [truncatedNote, setTruncatedNote] = useState<string | undefined>(undefined);
  const [error, setError] = useState<{
    message: string;
    canUseByok?: boolean;
  } | null>(null);

  const requestSeqRef = useRef(0);

  const effectiveTarget = selectedTarget ?? defaultTarget;
  const isShowingTranslation = Boolean(translatedText && translatedTarget);
  const trimmedSource = sourceText.trim();

  const handleTranslate = async (target: SarvamLanguageCode) => {
    if (!trimmedSource || isTranslating) return;
    const reqId = requestSeqRef.current + 1;
    requestSeqRef.current = reqId;

    setIsTranslating(true);
    setError(null);
    setTruncatedNote(undefined);

    try {
      const { chunks, truncated } = splitTextForMayura(trimmedSource);
      const outputs: string[] = [];
      let totalMs = 0;

      if (chunks.length > 1) {
        setProgress({ current: 1, total: chunks.length });
      } else {
        setProgress(null);
      }

      for (let i = 0; i < chunks.length; i += 1) {
        if (requestSeqRef.current !== reqId) return;
        if (chunks.length > 1) {
          setProgress({ current: i + 1, total: chunks.length });
        }

        const res = await translateTextApi(
          {
            text: chunks[i],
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

      if (requestSeqRef.current !== reqId) return;

      const note = truncated ? TRUNCATED_NOTE_TEXT : undefined;
      setTruncatedNote(note);

      onTranslated({
        text: outputs.join("\n"),
        targetLanguage: target,
        translateMs: totalMs > 0 ? totalMs : undefined,
        truncatedNote: note,
      });
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      if (err instanceof ParakhApiError) {
        setError({ message: err.message, canUseByok: err.canUseByok });
      } else {
        setError({
          message: "Translation failed. Please retry.",
        });
      }
    } finally {
      if (requestSeqRef.current === reqId) {
        setIsTranslating(false);
        setProgress(null);
      }
    }
  };

  if (!trimmedSource) return null;

  const progressText =
    progress && progress.total > 1
      ? `Translating ${progress.current}/${progress.total}…`
      : "Translating…";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        {isShowingTranslation && translatedTarget ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2C7B6] bg-[#FDF1EC] px-2.5 py-1.5 text-xs font-medium text-[#9E4220] tracking-normal leading-relaxed whitespace-nowrap">
              {isTranslating ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Languages className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isTranslating
                  ? progressText
                  : (LANGUAGE_PRESETS[translatedTarget]?.nativeLabel ??
                    LANGUAGE_PRESETS[translatedTarget]?.label ??
                    translatedTarget)}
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
              className="max-w-[164px] rounded-lg border border-[#E7DDD1] bg-white px-2.5 py-1.5 text-xs text-[#1C1917] tracking-normal leading-relaxed hover:border-[#D4C5B3] focus:outline-none focus:border-[#C25934] cursor-pointer disabled:opacity-60"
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
                requestSeqRef.current += 1;
                setIsTranslating(false);
                setProgress(null);
                setTruncatedNote(undefined);
                setError(null);
                onClear();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] tracking-normal leading-relaxed hover:bg-[#F3ECE3] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
                className="max-w-[164px] rounded-lg border border-[#E7DDD1] bg-white px-2.5 py-1.5 text-xs text-[#57534E] tracking-normal leading-relaxed hover:border-[#D4C5B3] focus:outline-none focus:border-[#C25934] cursor-pointer disabled:opacity-60"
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
              title={`Translate to ${getTranslateTargetLabel(effectiveTarget)}`}
              onClick={() => {
                void handleTranslate(effectiveTarget);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] tracking-normal leading-relaxed hover:bg-[#F3ECE3] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isTranslating ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Languages
                  className="w-3.5 h-3.5 text-[#57534E] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>
                {isTranslating
                  ? progressText
                  : compact
                    ? `${label} (${LANGUAGE_PRESETS[effectiveTarget]?.label ?? effectiveTarget})`
                    : label}
              </span>
            </button>
          </>
        )}
      </div>

      {isShowingTranslation && truncatedNote && (
        <p className="text-[11px] text-[#78716C] tracking-normal leading-relaxed">
          {truncatedNote}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="text-xs text-[#9B2C2C] inline-flex flex-wrap items-center justify-end gap-1.5 leading-relaxed"
        >
          <span>{error.message}</span>
          {error.canUseByok && onOpenByok && (
            <button
              type="button"
              onClick={onOpenByok}
              className="text-xs font-medium text-[#9E4220] underline underline-offset-2 hover:text-[#A64726] cursor-pointer shrink-0"
            >
              Add API Key
            </button>
          )}
        </div>
      )}
    </div>
  );
}
