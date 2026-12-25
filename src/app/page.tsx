"use client";

import { useState, useRef } from "react";
import {
  FileText,
  KeyRound,
  Mic,
  Play,
  Square,
  Download,
  Sparkles,
  CheckCircle2,
  Clock3,
  Upload,
} from "lucide-react";
import { LANGUAGE_PRESETS, type LanguageMode } from "@/lib/types";

const SAMPLE_ROSTER = [
  { name: "Aarav Sharma", role: "Inside Sales Associate", status: "Needs Probe" as const },
  { name: "Neha Patel", role: "Inside Sales Associate", status: "Shortlisted" as const },
  { name: "Vikram Singh", role: "Inside Sales Associate", status: "Pending" as const },
];

const SAMPLE_CRITERIA = [
  "1+ year outbound calling or customer support",
  "Comfortable switching between Hindi & English",
  "Experience handling escalations or objections",
];

export default function ParakhStudioPage() {
  const [language, setLanguage] = useState<LanguageMode>("hinglish");
  const [jdText, setJdText] = useState("");
  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggleIntroAudio = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio("/audio/parakh-intro-smoke.wav");
      audioRef.current.onended = () => setIsPlayingDemo(false);
    }
    if (isPlayingDemo) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingDemo(false);
    } else {
      audioRef.current.play().catch(() => setIsPlayingDemo(false));
      setIsPlayingDemo(true);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#141413]">
      {/* Top Studio Bar */}
      <header className="border-b border-[#E6E1D8] bg-[#FAF8F5]/95 backdrop-blur sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#141413] text-[#FAF8F5] flex items-center justify-center font-serif text-lg font-medium">
              प
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="font-serif text-2xl tracking-tight font-medium">Parakh</h1>
              <span className="text-sm text-[#5C5954]">परख</span>
            </div>
            <span className="hidden md:inline-flex items-center gap-1.5 ml-2 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FFF1E6] text-[#B84700] border border-[#F5D0B5]">
              <Sparkles className="w-3 h-3" />
              5 Sarvam APIs Verified
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* 5 Language Pills */}
            <div className="hidden sm:flex items-center rounded-lg border border-[#E6E1D8] bg-white p-0.5">
              {(Object.keys(LANGUAGE_PRESETS) as LanguageMode[]).map((code) => {
                const preset = LANGUAGE_PRESETS[code];
                const active = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLanguage(code)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                      active
                        ? "bg-[#141413] text-[#FAF8F5]"
                        : "text-[#5C5954] hover:text-[#141413]"
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Optional BYOK Drawer Toggle */}
            <button
              type="button"
              onClick={() => setByokOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E1D8] bg-white text-xs font-medium text-[#141413] hover:border-[#141413]/40 transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#E85D04]" />
              {byokKey ? "BYOK Active" : "BYOK Key"}
            </button>
          </div>
        </div>

        {byokOpen && (
          <div className="border-t border-[#E6E1D8] bg-white px-5 py-3">
            <div className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[#5C5954]">
                Optional Bring-Your-Own Sarvam API Key (kept in browser memory only):
              </span>
              <input
                type="password"
                value={byokKey}
                onChange={(e) => setByokKey(e.target.value)}
                placeholder="sk_..."
                className="px-2.5 py-1.5 rounded-md border border-[#E6E1D8] font-mono text-xs w-72 focus:outline-none focus:border-[#E85D04]"
              />
              {byokKey && (
                <button
                  type="button"
                  onClick={() => setByokKey("")}
                  className="text-[#B84700] underline"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 3-Column Recruiter Studio */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Column 1: JD & Candidate Roster */}
        <section className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-xl border border-[#E6E1D8] bg-white p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#FFF1E6] text-[#E85D04] text-xs font-mono inline-flex items-center justify-center">
                  1
                </span>
                Custom JD & Compiled Criteria
              </h2>
              <button
                type="button"
                onClick={() =>
                  setJdText(
                    "Inside Sales Associate (Bengaluru): 1+ yr outbound SaaS or telecom calling, fluent Hinglish & English, strong objection & escalation handling. Shifts: Mon-Sat.",
                  )
                }
                className="text-xs font-medium text-[#E85D04] hover:underline"
              >
                Load Sample JD
              </button>
            </div>

            <textarea
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste any custom Job Description here. Sarvam 105B compiles editable must-have criteria & Stage 2 role-play/scenario..."
              className="w-full rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] p-3 text-xs leading-relaxed focus:outline-none focus:border-[#E85D04]"
            />

            <div className="space-y-1.5">
              {SAMPLE_CRITERIA.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 text-xs text-[#5C5954] bg-[#FAF8F5] px-2.5 py-1.5 rounded-md border border-[#EFEAE2]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E85D04] shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* PDF Dropzone + Multi-Candidate Roster */}
          <div className="rounded-xl border border-[#E6E1D8] bg-white p-4 flex flex-col gap-3">
            <div className="rounded-lg border border-dashed border-[#D6CFC2] bg-[#FAF8F5] p-4 text-center">
              <Upload className="w-5 h-5 mx-auto text-[#E85D04] mb-1.5" />
              <p className="text-xs font-medium">Drop Resume PDFs (Sarvam Document AI)</p>
              <p className="text-[11px] text-[#5C5954] mt-0.5">
                Day 2 wires live /api/parse-resume + deterministic policy.ts
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5C5954]">
                <span className="font-medium text-[#141413]">Candidate Roster</span>
                <span className="font-mono text-[11px]">3 demo rows</span>
              </div>
              {SAMPLE_ROSTER.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-[#EFEAE2] bg-[#FAF8F5]"
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#5C5954]" />
                    <span className="text-xs font-medium">{c.name}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                      c.status === "Shortlisted"
                        ? "bg-[#E7F5EC] text-[#17663A]"
                        : c.status === "Needs Probe"
                          ? "bg-[#FFF1E6] text-[#B84700]"
                          : "bg-[#EFEAE2] text-[#5C5954]"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Column 2: Live Voice Screen */}
        <section className="lg:col-span-5 rounded-xl border border-[#E6E1D8] bg-white p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#FFF1E6] text-[#E85D04] text-xs font-mono inline-flex items-center justify-center">
                  2
                </span>
                Live Voice Screen
              </h2>
              <span className="text-[11px] font-mono text-[#5C5954]">
                {LANGUAGE_PRESETS[language].label} · 8-turn demo cap
              </span>
            </div>

            {/* Stage Gate Indicator */}
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E6E1D8] text-[11px]">
              <span className="font-medium text-[#141413]">Stage 1: Resume Probe</span>
              <span className="px-2 py-0.5 rounded-md bg-[#FFF1E6] text-[#B84700] font-mono font-medium">
                44ms Prism Gate →
              </span>
              <span className="text-[#5C5954]">Stage 2: Role-Play</span>
            </div>
          </div>

          {/* Center Mic + Live Bulbul Audio Preview */}
          <div className="flex flex-col items-center text-center py-4 gap-4">
            <button
              type="button"
              onClick={toggleIntroAudio}
              className={`w-24 h-24 rounded-full flex items-center justify-center transition shadow-sm border ${
                isPlayingDemo
                  ? "bg-[#E85D04] text-white border-[#E85D04] scale-105"
                  : "bg-[#FFF1E6] text-[#E85D04] border-[#F5D0B5] hover:bg-[#FFE3CC]"
              }`}
              title="Play live Bulbul v4-flash Day 1 voice sample"
            >
              {isPlayingDemo ? <Square className="w-8 h-8" /> : <Mic className="w-9 h-9" />}
            </button>

            <div>
              <p className="text-sm font-medium">
                {isPlayingDemo
                  ? "Playing real Bulbul v4-flash Hinglish intro..."
                  : "Tap mic to hear Parakh's real Bulbul v4-flash voice"}
              </p>
              <p className="text-xs text-[#5C5954] mt-1">
                Day 3 wires live Browser Auto-VAD + Barge-in / Push-to-Talk turn cascade
              </p>
            </div>

            <button
              type="button"
              onClick={toggleIntroAudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E6E1D8] text-xs font-medium hover:border-[#141413] transition"
            >
              <Play className="w-3.5 h-3.5 text-[#E85D04]" />
              {isPlayingDemo ? "Stop Voice Preview" : "Play Day 1 Bulbul Sample"}
            </button>
          </div>

          {/* Verified Day 1 Latency HUD */}
          <div className="rounded-lg border border-[#E6E1D8] bg-[#141413] text-[#FAF8F5] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#A8A29E] mb-2">
              <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider">
                <Clock3 className="w-3.5 h-3.5 text-[#E85D04]" />
                Verified Day 1 Sarvam Latency HUD
              </span>
              <span className="font-mono text-[#E85D04]">5/5 PASS</span>
            </div>
            <div className="grid grid-cols-5 gap-2 text-center font-mono">
              {[
                { name: "Doc AI", ms: "1410ms" },
                { name: "Saaras v4", ms: "395ms" },
                { name: "Prism", ms: "150ms" },
                { name: "105B", ms: "347ms" },
                { name: "Bulbul", ms: "1158ms" },
              ].map((m) => (
                <div key={m.name} className="rounded-md bg-white/5 px-1.5 py-1.5">
                  <div className="text-[10px] text-[#A8A29E]">{m.name}</div>
                  <div className="text-xs font-semibold text-white mt-0.5">{m.ms}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Column 3: Prism Scorecard Preview */}
        <section className="lg:col-span-3 rounded-xl border border-[#E6E1D8] bg-white p-4 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#FFF1E6] text-[#E85D04] text-xs font-mono inline-flex items-center justify-center">
                3
              </span>
              Prism Scorecard
            </h2>

            <div className="rounded-lg bg-[#FFF1E6] border border-[#F5D0B5] py-2.5 text-center">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#B84700]">
                Deterministic Policy Verdict
              </div>
              <div className="font-serif text-xl font-semibold text-[#141413] tracking-wide mt-0.5">
                SHORTLIST
              </div>
            </div>

            <div className="space-y-3">
              {[
                { label: "Role Fit (Prism)", pct: 84 },
                { label: "Communication", pct: 88 },
                { label: "Applied Round", pct: 90 },
                { label: "Policy Match", pct: 78 },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#5C5954]">{bar.label}</span>
                    <span className="font-mono font-medium">{bar.pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EFEAE2] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E85D04]"
                      style={{ width: `${bar.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#EFEAE2]">
              <div className="text-xs font-medium">Transcript Quotes (Sarvam 105B)</div>
              <p className="text-xs text-[#5C5954] italic">
                &ldquo;Haan, roz 40+ outbound calls aur escalations handle karta hoon.&rdquo;
              </p>
              <p className="text-xs text-[#5C5954] italic">
                &ldquo;Bengaluru shift ke liye immediately available hoon.&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled
            className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg border border-[#E6E1D8] text-xs font-medium text-[#5C5954] bg-[#FAF8F5] cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            Export Roster CSV (Day 4)
          </button>
        </section>
      </main>
    </div>
  );
}
