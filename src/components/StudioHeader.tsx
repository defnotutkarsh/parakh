"use client";

import type { ReactNode } from "react";
import { KeyRound } from "lucide-react";
import { LANGUAGE_PRESETS, type LanguageMode } from "@/lib/types";

const LANGUAGE_ORDER: LanguageMode[] = ["hinglish", "en-IN", "hi-IN", "ta-IN", "kn-IN"];

export interface StudioHeaderProps {
  language: LanguageMode;
  onLanguageChange: (language: LanguageMode) => void;
  byokOpen: boolean;
  byokActive: boolean;
  onToggleByok: () => void;
  candidateView?: boolean;
  children?: ReactNode;
}

export function StudioHeader({
  language,
  onLanguageChange,
  byokOpen,
  byokActive,
  onToggleByok,
  candidateView = false,
  children,
}: StudioHeaderProps) {
  return (
    <header className="shrink-0 sticky top-0 z-20 bg-[#FAF8F5]/95 backdrop-blur-xs">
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
            <span className="hidden sm:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954] shrink-0">
              VOICE SCREENER
            </span>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop 5-Language Segmented Hairline Rail */}
            <span className="hidden md:inline font-mono text-[9.5px] tracking-[0.14em] uppercase text-[#5C5954]">
              VOICE
            </span>
            <div
              role="group"
              aria-label="Interview language"
              className="hidden sm:flex items-center h-7 rounded-[5px] border border-[#E6E1D8] divide-x divide-[#E6E1D8] overflow-hidden bg-[#FAF8F5]"
            >
              {LANGUAGE_ORDER.map((code) => {
                const preset = LANGUAGE_PRESETS[code];
                const active = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    title={preset.label}
                    onClick={() => onLanguageChange(code)}
                    className={`h-full px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      active
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "text-[#5C5954] hover:text-[#141413] hover:bg-[#FFFFFF]/70"
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Quiet Hairline API Key Toggle (hidden completely in Candidate Self-Screen mode) */}
            {!candidateView && (
              <button
                type="button"
                aria-expanded={byokOpen}
                onClick={onToggleByok}
                className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded-[5px] border text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  byokOpen
                    ? "border-[#141413] bg-[#FFFFFF] text-[#141413]"
                    : byokActive
                      ? "border-[#E6E1D8] bg-[#FFFFFF] text-[#B84700] hover:border-[#141413]"
                      : "border-[#E6E1D8] bg-transparent text-[#141413] hover:border-[#141413] hover:bg-[#FFFFFF]/70"
                }`}
              >
                {byokActive ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#E85D04] shrink-0"
                    />
                    <span className="font-mono text-[11px] tracking-[0.04em] text-[#B84700]">
                      BYOK
                    </span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5 text-[#5C5954] shrink-0" />
                    <span>API Key</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Mobile (<640px, 375px-safe) Full-Width 5-Language Hairline Strip */}
        <div
          role="group"
          aria-label="Interview language"
          className="sm:hidden border-t border-[#E6E1D8] grid grid-cols-5 divide-x divide-[#E6E1D8] bg-[#FAF8F5]"
        >
          {LANGUAGE_ORDER.map((code) => {
            const preset = LANGUAGE_PRESETS[code];
            const active = language === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                title={preset.label}
                onClick={() => onLanguageChange(code)}
                className={`relative py-1.5 px-0.5 text-[10.5px] font-medium text-center whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[#FFFFFF] text-[#141413]"
                    : "text-[#5C5954] hover:text-[#141413]"
                }`}
              >
                {preset.shortLabel}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!candidateView && children}
    </header>
  );
}
