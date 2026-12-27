"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, X } from "lucide-react";

export interface ByokDrawerProps {
  open: boolean;
  byokKey: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ByokDrawer({
  open,
  byokKey,
  onChange,
  onClear,
  onClose,
}: ByokDrawerProps) {
  const [revealed, setRevealed] = useState(false);

  if (!open) return null;

  return (
    <div className="bg-[#FFFFFF] border-b border-[#E6E1D8]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 text-xs">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-3 gap-y-2 flex-1 min-w-0">
          <label
            htmlFor="parakh-byok-input"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] shrink-0"
          >
            <KeyRound
              className="w-3.5 h-3.5 stroke-[#E85D04] shrink-0"
              aria-hidden="true"
            />
            Optional: use your own Sarvam API key
          </label>

          <div className="relative flex items-center w-full sm:w-64">
            <input
              id="parakh-byok-input"
              type={revealed ? "text" : "password"}
              value={byokKey}
              onChange={(e) => onChange(e.target.value)}
              placeholder="sk_..."
              autoComplete="off"
              spellCheck={false}
              aria-label="Optional Sarvam API key"
              className="w-full h-8 pl-2.5 pr-8 rounded-[5px] border border-[#E6E1D8] bg-[#FAF8F5] font-mono text-xs text-[#141413] placeholder:text-[#5C5954]/60 focus:bg-[#FFFFFF] focus:border-[#141413] focus:outline-none transition-colors duration-150"
            />
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              aria-label={revealed ? "Hide API key" : "Show API key"}
              className="absolute right-2 p-0.5 text-[#5C5954] hover:text-[#141413] transition-colors duration-150 cursor-pointer"
            >
              {revealed ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <p className="text-[11.5px] leading-snug text-[#5C5954]">
            Parakh works out of the box for short demos. Paste your Sarvam key
            for longer calls (up to 14 turns). Held only in memory for this tab.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 shrink-0">
          {byokKey.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="text-xs font-medium text-[#B84700] hover:underline transition-colors duration-150 cursor-pointer"
            >
              Clear
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key settings"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#E6E1D8] text-[11px] font-medium text-[#5C5954] hover:text-[#141413] hover:border-[#141413] transition-colors duration-150 cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
