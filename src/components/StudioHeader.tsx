"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, HelpCircle, KeyRound } from "lucide-react";
import {
  LANGUAGE_PRESETS,
  type LanguageMode,
  type SarvamLanguageCode,
} from "@/lib/types";

const REGIONAL_LANGUAGES: readonly SarvamLanguageCode[] = [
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

function isRegionalLanguage(code: LanguageMode): code is SarvamLanguageCode {
  return (REGIONAL_LANGUAGES as readonly string[]).includes(code);
}

export interface StudioHeaderProps {
  language: LanguageMode;
  onLanguageChange: (language: LanguageMode) => void;
  byokOpen: boolean;
  byokActive: boolean;
  onToggleByok: () => void;
  guideOpen?: boolean;
  onToggleGuide?: () => void;
  candidateView?: boolean;
  children?: ReactNode;
}

export function StudioHeader({
  language,
  onLanguageChange,
  byokOpen,
  byokActive,
  onToggleByok,
  guideOpen = false,
  onToggleGuide,
  candidateView = false,
  children,
}: StudioHeaderProps) {
  const [regionalOpen, setRegionalOpen] = useState(false);
  const desktopMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const isHindiActive = language === "hinglish" || language === "hi-IN";
  const isEnglishActive = language === "en-IN";
  const activeRegional = isRegionalLanguage(language)
    ? LANGUAGE_PRESETS[language]
    : null;

  useEffect(() => {
    if (!regionalOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        desktopMenuRef.current?.contains(target) ||
        mobileMenuRef.current?.contains(target)
      ) {
        return;
      }
      setRegionalOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setRegionalOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [regionalOpen]);

  const handleSelectLanguage = (code: LanguageMode) => {
    onLanguageChange(code);
    setRegionalOpen(false);
  };

  return (
    <header className="shrink-0 sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-xs">
      <div className="border-b border-[#E6E1D8]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-3">
          {/* Brand Colophon */}
          <div className="flex items-center gap-2.5 min-w-0">
            <svg
              viewBox="0 0 32 32"
              width="26"
              height="26"
              aria-hidden="true"
              className="w-[26px] h-[26px] shrink-0"
            >
              <rect width="32" height="32" rx="5.7" fill="#141413" />
              <path
                d="M7.5 9.5 H24.5 M21 9.5 V24 M11.5 9.5 V14.4 C11.5 18.2 14.1 19.6 17.3 19.2 C19 19 20.2 18.2 21 17.1"
                fill="none"
                stroke="#FAF8F5"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="8.75" cy="23.25" r="1.25" fill="#E85D04" />
            </svg>

            <div className="flex items-baseline gap-1.5 min-w-0">
              <h1 className="font-serif text-[20px] leading-none font-medium tracking-tight text-[#141413]">
                Parakh
              </h1>
              <span className="text-xs text-[#5C5954] font-normal">परख</span>
            </div>

            <span
              aria-hidden="true"
              className="hidden sm:block h-3.5 w-px bg-[#E6E1D8] mx-0.5 shrink-0"
            />
            <span className="hidden md:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954] shrink-0">
              FAIR-CHANCE VOICE HIRING
            </span>
          </div>

          {/* Right Controls: 10 Indian Languages + English + Guide + Key */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden xl:inline font-mono text-[9.5px] tracking-[0.14em] uppercase text-[#5C5954]">
              CALL LANGUAGE
            </span>

            {/* Desktop (sm+) Compact Primary Rail + 9-Language Native-Script Popover */}
            <div ref={desktopMenuRef} className="hidden sm:block relative">
              <div
                role="group"
                aria-label="Call language"
                className="flex items-center h-7 rounded-[5px] border border-[#E6E1D8] divide-x divide-[#E6E1D8] overflow-hidden bg-[#FAF8F5]"
              >
                <button
                  type="button"
                  aria-pressed={isHindiActive}
                  title="Hindi (natural spoken Hindi)"
                  onClick={() => handleSelectLanguage("hinglish")}
                  className={`h-full px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    isHindiActive
                      ? "bg-[#141413] text-[#FAF8F5]"
                      : "text-[#5C5954] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                  }`}
                >
                  Hindi
                </button>
                <button
                  type="button"
                  aria-pressed={isEnglishActive}
                  title="Indian English"
                  onClick={() => handleSelectLanguage("en-IN")}
                  className={`h-full px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    isEnglishActive
                      ? "bg-[#141413] text-[#FAF8F5]"
                      : "text-[#5C5954] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  aria-expanded={regionalOpen}
                  aria-haspopup="menu"
                  title={
                    activeRegional
                      ? `${activeRegional.label} (${activeRegional.nativeLabel ?? activeRegional.shortLabel}) — switch regional language`
                      : "Choose from 9 Indian regional languages"
                  }
                  onClick={() => setRegionalOpen((v) => !v)}
                  className={`h-full inline-flex items-center gap-1 px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    activeRegional
                      ? "bg-[#141413] text-[#FAF8F5]"
                      : regionalOpen
                        ? "bg-[#FFFFFF] text-[#141413]"
                        : "text-[#5C5954] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                  }`}
                >
                  {activeRegional ? (
                    <>
                      <span>{activeRegional.shortLabel}</span>
                      {activeRegional.nativeLabel && (
                        <span className="opacity-85">
                          {activeRegional.nativeLabel}
                        </span>
                      )}
                    </>
                  ) : (
                    <span>+9 Indian</span>
                  )}
                  <ChevronDown
                    className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
                      regionalOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {regionalOpen && (
                <div
                  role="menu"
                  aria-label="Indian regional languages"
                  className="absolute right-0 top-full mt-1.5 z-40 w-[296px] rounded-[6px] border border-[#E6E1D8] bg-[#FFFFFF] shadow-md p-2"
                >
                  <div className="flex items-center justify-between px-1.5 pb-1.5 mb-1.5 border-b border-[#EFEAE2]">
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5C5954]">
                      9 INDIAN LANGUAGES
                    </span>
                    <span className="font-mono text-[9.5px] text-[#5C5954]">
                      10 Indian + EN
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {REGIONAL_LANGUAGES.map((code) => {
                      const preset = LANGUAGE_PRESETS[code];
                      const active = language === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => handleSelectLanguage(code)}
                          className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[4px] border text-left transition-colors duration-150 cursor-pointer ${
                            active
                              ? "border-[#141413] bg-[#FAF8F5] text-[#141413]"
                              : "border-transparent hover:border-[#E6E1D8] hover:bg-[#FAF8F5] text-[#141413]"
                          }`}
                        >
                          <span className="min-w-0 flex flex-col">
                            <span className="text-[11.5px] font-medium leading-tight truncate">
                              {preset.nativeLabel ?? preset.label}
                            </span>
                            <span className="text-[10px] text-[#5C5954] leading-tight truncate">
                              {preset.label}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            {active && (
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-[#E85D04]"
                              />
                            )}
                            <span className="font-mono text-[9.5px] text-[#5C5954]">
                              {preset.shortLabel}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Quiet How It Works Guide Toggle (Recruiter view only) */}
            {!candidateView && onToggleGuide && (
              <button
                type="button"
                aria-expanded={guideOpen}
                onClick={onToggleGuide}
                title={
                  guideOpen ? "Hide how Parakh works" : "Show how Parakh works"
                }
                className={`h-7 inline-flex items-center gap-1 px-2 rounded-[5px] border text-[11px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  guideOpen
                    ? "border-[#141413] bg-[#FFFFFF] text-[#141413]"
                    : "border-[#E6E1D8] bg-transparent text-[#5C5954] hover:border-[#141413] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">How it works</span>
                <span className="sm:hidden">Guide</span>
              </button>
            )}

            {/* Compact Icon-Only Optional API Key Button (hidden completely in Candidate View) */}
            {!candidateView && (
              <button
                type="button"
                aria-expanded={byokOpen}
                aria-label={
                  byokActive
                    ? "Custom Sarvam API key active — click to manage"
                    : "Optional: use your own Sarvam API key"
                }
                title={
                  byokActive
                    ? "Custom Sarvam API key active — click to manage"
                    : "Optional: use your own Sarvam API key"
                }
                onClick={onToggleByok}
                className={`relative h-7 w-7 inline-flex items-center justify-center rounded-[5px] border transition-colors duration-150 cursor-pointer shrink-0 ${
                  byokOpen
                    ? "border-[#141413] bg-[#FFFFFF] text-[#141413]"
                    : byokActive
                      ? "border-[#E6E1D8] bg-[#FFFFFF] text-[#B84700] hover:border-[#141413]"
                      : "border-[#E6E1D8] bg-transparent text-[#5C5954] hover:border-[#141413] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {byokActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#E85D04]"
                  />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Mobile (<640px, 375px-safe) 3-Slot Bar + Expandable 9-Language Native-Script Grid */}
        <div ref={mobileMenuRef} className="sm:hidden border-t border-[#E6E1D8]">
          <div
            role="group"
            aria-label="Call language"
            className="grid grid-cols-3 divide-x divide-[#E6E1D8] bg-[#FAF8F5]"
          >
            <button
              type="button"
              aria-pressed={isHindiActive}
              title="Hindi (natural spoken Hindi)"
              onClick={() => handleSelectLanguage("hinglish")}
              className={`relative py-1.5 px-1 text-[11px] font-medium text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                isHindiActive
                  ? "bg-[#FFFFFF] text-[#141413]"
                  : "text-[#5C5954] hover:text-[#141413]"
              }`}
            >
              Hindi
              {isHindiActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                />
              )}
            </button>
            <button
              type="button"
              aria-pressed={isEnglishActive}
              title="Indian English"
              onClick={() => handleSelectLanguage("en-IN")}
              className={`relative py-1.5 px-1 text-[11px] font-medium text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                isEnglishActive
                  ? "bg-[#FFFFFF] text-[#141413]"
                  : "text-[#5C5954] hover:text-[#141413]"
              }`}
            >
              EN
              {isEnglishActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                />
              )}
            </button>
            <button
              type="button"
              aria-expanded={regionalOpen}
              aria-haspopup="menu"
              onClick={() => setRegionalOpen((v) => !v)}
              className={`relative py-1.5 px-1.5 inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer min-w-0 ${
                activeRegional
                  ? "bg-[#FFFFFF] text-[#141413]"
                  : regionalOpen
                    ? "bg-[#FFFFFF] text-[#141413]"
                    : "text-[#5C5954] hover:text-[#141413]"
              }`}
            >
              <span className="truncate">
                {activeRegional
                  ? `${activeRegional.shortLabel} · ${activeRegional.nativeLabel ?? activeRegional.label}`
                  : "+9 Indian"}
              </span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
                  regionalOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
              {activeRegional && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                />
              )}
            </button>
          </div>

          {regionalOpen && (
            <div
              role="menu"
              aria-label="Indian regional languages"
              className="border-t border-[#E6E1D8] bg-[#FFFFFF] px-3 py-2 grid grid-cols-3 gap-1.5"
            >
              {REGIONAL_LANGUAGES.map((code) => {
                const preset = LANGUAGE_PRESETS[code];
                const active = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => handleSelectLanguage(code)}
                    className={`flex flex-col items-start px-2 py-1.5 rounded-[4px] border text-left transition-colors duration-150 cursor-pointer min-w-0 ${
                      active
                        ? "border-[#141413] bg-[#FAF8F5] text-[#141413]"
                        : "border-[#EFEAE2] bg-[#FAF8F5]/50 text-[#141413] hover:border-[#141413]"
                    }`}
                  >
                    <span className="text-[11px] font-medium leading-tight truncate w-full">
                      {preset.nativeLabel ?? preset.label}
                    </span>
                    <span className="text-[9.5px] text-[#5C5954] leading-tight truncate w-full">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {!candidateView && children}
    </header>
  );
}
