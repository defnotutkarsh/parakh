"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Globe, X } from "lucide-react";
import { LANGUAGE_PRESETS, type LanguageMode } from "@/lib/types";

interface LanguageOption {
  id: LanguageMode;
  native: string;
  english: string;
  hint?: string;
}

const PRIMARY_LANGUAGES: readonly LanguageOption[] = [
  {
    id: "hinglish",
    native: "हिन्दी",
    english: "Hindi / Hinglish",
    hint: "Hindi · Mix English freely",
  },
  {
    id: "en-IN",
    native: "English",
    english: "Indian English",
  },
  {
    id: "ta-IN",
    native: "தமிழ்",
    english: "Tamil",
  },
  {
    id: "te-IN",
    native: "తెలుగు",
    english: "Telugu",
  },
  {
    id: "bn-IN",
    native: "বাংলা",
    english: "Bengali",
  },
];

const EXTRA_LANGUAGES: readonly LanguageOption[] = [
  {
    id: "kn-IN",
    native: "ಕನ್ನಡ",
    english: "Kannada",
  },
  {
    id: "mr-IN",
    native: "मराठी",
    english: "Marathi",
  },
  {
    id: "gu-IN",
    native: "ગુજરાતી",
    english: "Gujarati",
  },
  {
    id: "ml-IN",
    native: "മലയാളം",
    english: "Malayalam",
  },
  {
    id: "pa-IN",
    native: "ਪੰਜਾਬੀ",
    english: "Punjabi",
  },
  {
    id: "od-IN",
    native: "ଓଡ଼ିଆ",
    english: "Odia",
  },
];

const ALL_LANGUAGES: readonly LanguageOption[] = [
  ...PRIMARY_LANGUAGES,
  ...EXTRA_LANGUAGES,
];

export function normalizeDisplayLanguage(lang: LanguageMode): LanguageMode {
  return lang === "hi-IN" ? "hinglish" : lang;
}

export function getDisplayLanguageName(lang: LanguageMode): string {
  if (lang === "hinglish" || lang === "hi-IN") {
    return "Hindi / Hinglish";
  }
  if (lang === "en-IN") {
    return "Indian English";
  }
  return LANGUAGE_PRESETS[lang]?.label ?? lang;
}

export function getDisplayLanguageNative(lang: LanguageMode): string {
  if (lang === "hinglish" || lang === "hi-IN") {
    return "हिन्दी / Hinglish";
  }
  return LANGUAGE_PRESETS[lang]?.nativeLabel ?? LANGUAGE_PRESETS[lang]?.label ?? lang;
}

export interface LanguagePickerProps {
  language: LanguageMode;
  onChange: (lang: LanguageMode) => void;
  variant: "sidebar" | "candidate";
  disabled?: boolean;
}

export function LanguagePicker({
  language,
  onChange,
  variant,
  disabled = false,
}: LanguagePickerProps) {
  const normalized = normalizeDisplayLanguage(language);
  const isExtraSelected = EXTRA_LANGUAGES.some((opt) => opt.id === normalized);

  const [open, setOpen] = useState(false);
  const [showMore, setShowMore] = useState(isExtraSelected);
  const [trackedLang, setTrackedLang] = useState(normalized);
  if (trackedLang !== normalized) {
    setTrackedLang(normalized);
    if (isExtraSelected) {
      setShowMore(true);
    }
  }
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open || variant !== "sidebar") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open, variant]);

  const handleSelect = (next: LanguageMode) => {
    if (disabled) return;
    onChange(next);
    setOpen(false);
  };

  if (variant === "candidate") {
    const activeExtra = EXTRA_LANGUAGES.find((opt) => opt.id === normalized);

    return (
      <div className="space-y-2.5">
        <div
          role="radiogroup"
          aria-label="Choose your preferred language"
          className="grid grid-cols-2 sm:grid-cols-3 gap-2"
        >
          {PRIMARY_LANGUAGES.map((opt) => {
            const active = normalized === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => handleSelect(opt.id)}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors tracking-normal leading-relaxed cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  active
                    ? "border-ink bg-subtle ring-1 ring-ink/20"
                    : "border-line bg-white hover:border-line-strong hover:bg-canvas"
                }`}
              >
                <span className="min-w-0 flex flex-col">
                  <span
                    className={`text-sm font-semibold tracking-normal leading-relaxed ${
                      active ? "text-ink" : "text-ink"
                    }`}
                  >
                    {opt.native}
                  </span>
                  <span
                    className={`text-xs tracking-normal leading-relaxed ${
                      active ? "text-ink-secondary" : "text-ink-secondary"
                    }`}
                  >
                    {opt.english}
                  </span>
                </span>
                {active && (
                  <Check
                    className="w-4 h-4 text-ink-secondary shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            disabled={disabled}
            aria-expanded={showMore}
            onClick={() => setShowMore((prev) => !prev)}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium tracking-normal leading-relaxed transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              activeExtra && !showMore
                ? "border-ink bg-subtle text-ink"
                : "border-dashed border-line-strong bg-canvas text-ink-secondary hover:border-ink hover:text-ink"
            }`}
          >
            <span>
              {activeExtra && !showMore
                ? `${activeExtra.native} · +5 more`
                : "+6 Indian languages"}
            </span>
            {showMore ? (
              <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>

        {showMore && (
          <div
            role="radiogroup"
            aria-label="More Indian languages"
            className="grid grid-cols-2 sm:grid-cols-3 gap-2 border-t border-line pt-2.5"
          >
            {EXTRA_LANGUAGES.map((opt) => {
              const active = normalized === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => handleSelect(opt.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors tracking-normal leading-relaxed cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    active
                      ? "border-ink bg-subtle ring-1 ring-ink/20"
                      : "border-line bg-white hover:border-line-strong hover:bg-canvas"
                  }`}
                >
                  <span className="min-w-0 flex flex-col">
                    <span
                      className={`text-sm font-semibold tracking-normal leading-relaxed ${
                        active ? "text-ink" : "text-ink"
                      }`}
                    >
                      {opt.native}
                    </span>
                    <span
                      className={`text-xs tracking-normal leading-relaxed ${
                        active ? "text-ink-secondary" : "text-ink-secondary"
                      }`}
                    >
                      {opt.english}
                    </span>
                  </span>
                  {active && (
                    <Check
                      className="w-4 h-4 text-ink-secondary shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // variant === "sidebar"
  const activeOption =
    ALL_LANGUAGES.find((opt) => opt.id === normalized) ?? PRIMARY_LANGUAGES[0];

  const renderOptionGrid = () => (
    <div
      role="listbox"
      aria-label="Interview language"
      className="grid grid-cols-2 gap-1.5"
    >
      {ALL_LANGUAGES.map((opt) => {
        const active = normalized === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="option"
            aria-selected={active}
            disabled={disabled}
            onClick={() => handleSelect(opt.id)}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors tracking-normal leading-relaxed cursor-pointer disabled:opacity-50 ${
              active
                ? "border-ink bg-subtle"
                : "border-transparent bg-white hover:border-line hover:bg-canvas"
            }`}
          >
            <span className="min-w-0 flex flex-col">
              <span
                className={`text-sm font-semibold tracking-normal leading-relaxed ${
                  active ? "text-ink" : "text-ink"
                }`}
              >
                {opt.native}
              </span>
              <span
                className={`text-xs tracking-normal leading-relaxed ${
                  active ? "text-ink-secondary" : "text-ink-secondary"
                }`}
              >
                {opt.english}
              </span>
            </span>
            {active && (
              <Check
                className="w-4 h-4 text-ink-secondary shrink-0"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`Interview language: ${getDisplayLanguageName(normalized)}`}
        title={`Interview language: ${getDisplayLanguageName(normalized)}`}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-side-soft transition-colors hover:bg-side-raised hover:text-side-ink cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="shrink-0">Call language</span>
        <span className="min-w-0 flex-1 truncate text-right text-side-ink">
          {activeOption.id === "hinglish" ? "Hinglish" : activeOption.native}
        </span>
        <ChevronUp
          className={`h-4 w-4 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <>
          {/* Desktop 2-column popover */}
          <div
            id={popoverId}
            className="on-light hidden sm:block absolute bottom-full left-0 mb-1 w-[364px] text-ink rounded-2xl border border-line bg-white p-3 shadow-[var(--shadow-popover)] z-50"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-medium text-ink-secondary tracking-normal leading-relaxed">
                Voice screen language · 10 Indian languages + English
              </span>
            </div>
            {renderOptionGrid()}
          </div>

          {/* Mobile bottom sheet */}
          <div className="on-light sm:hidden fixed inset-0 z-50 flex items-end bg-ink/35 text-ink">
            <button
              type="button"
              aria-label="Close language picker"
              onClick={() => setOpen(false)}
              className="fixed inset-0 cursor-default"
              tabIndex={-1}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Choose voice screen language"
              className="relative z-10 w-full max-h-[82vh] overflow-y-auto rounded-t-2xl border-t border-line bg-white p-4 pb-6 shadow-[var(--shadow-popover)]"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-ink">
                    Voice screen language
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    10 Indian languages + English
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-line p-2 text-ink-secondary hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {renderOptionGrid()}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
