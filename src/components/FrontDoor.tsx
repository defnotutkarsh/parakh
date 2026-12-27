"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Mic,
  Play,
  Settings,
  Square,
} from "lucide-react";

export interface FrontDoorProps {
  onTryLiveCall: () => void;
  onOpenRecruiter: () => void;
  onOpenInspector: () => void;
  byokActive: boolean;
}

const SAMPLE_AUDIO_SRC = "/audio/parakh-intro-smoke.wav";

function ParakhAcousticMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      className="w-6 h-6 shrink-0"
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="6" fill="#C25934" />
      <rect x="4.75" y="10" width="2" height="4" rx="1" fill="#FAF6F0" />
      <rect x="8.25" y="7" width="2" height="10" rx="1" fill="#FAF6F0" />
      <rect x="11.75" y="5" width="2" height="14" rx="1" fill="#FFFFFF" />
      <rect x="15.25" y="8" width="2" height="8" rx="1" fill="#FAF6F0" />
      <rect x="18.75" y="10.25" width="1.75" height="3.5" rx="0.875" fill="#F6D8B8" />
    </svg>
  );
}

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Add Role & Resumes",
    description:
      "Paste any JD or explore our sample. Missing resume details become live follow-up questions.",
  },
  {
    step: "2",
    title: "3-Min Voice Call in 10 Languages",
    description:
      "Asha speaks naturally in Hindi/Hinglish, Tamil, Telugu, Kannada, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia, or English.",
  },
  {
    step: "3",
    title: "Evidence-Backed Shortlist",
    description:
      "Get a clear Shortlist / Hold / Not-a-Fit verdict with verbatim candidate quotes and 1-click translation.",
  },
] as const;

export function FrontDoor({
  onTryLiveCall,
  onOpenRecruiter,
  onOpenInspector,
  byokActive,
}: FrontDoorProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingSample, setIsPlayingSample] = useState(false);

  const stopSampleAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
    audioRef.current = null;
    setIsPlayingSample(false);
  }, []);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleToggleSampleAudio = useCallback(() => {
    if (isPlayingSample) {
      stopSampleAudio();
      return;
    }

    stopSampleAudio();
    const audio = new Audio(SAMPLE_AUDIO_SRC);
    audioRef.current = audio;

    audio.onended = () => {
      audioRef.current = null;
      setIsPlayingSample(false);
    };
    audio.onerror = () => {
      audioRef.current = null;
      setIsPlayingSample(false);
    };

    setIsPlayingSample(true);
    void audio.play().catch(() => {
      audioRef.current = null;
      setIsPlayingSample(false);
    });
  }, [isPlayingSample, stopSampleAudio]);

  const handleTryLiveCall = useCallback(() => {
    stopSampleAudio();
    onTryLiveCall();
  }, [onTryLiveCall, stopSampleAudio]);

  const handleOpenRecruiter = useCallback(() => {
    stopSampleAudio();
    onOpenRecruiter();
  }, [onOpenRecruiter, stopSampleAudio]);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1C1917] flex flex-col overflow-x-clip">
      {/* Slim 1-row h-16 Marketing Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7DDD1] bg-[#FAF6F0]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0">
            <ParakhAcousticMark />
            <span className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#1C1917] ml-2.5 leading-none">
              Parakh
            </span>
            <span
              lang="hi"
              className="text-[#9E4220] text-sm font-medium ml-1.5 tracking-normal leading-relaxed"
            >
              परख
            </span>
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 sm:gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={handleOpenRecruiter}
              className="rounded-lg px-2.5 sm:px-3 py-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Workspace</span>
              <span className="hidden sm:inline">Recruiter Workspace</span>
            </button>
            <button
              type="button"
              onClick={handleTryLiveCall}
              className="rounded-lg px-2.5 sm:px-3 py-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Demo</span>
              <span className="hidden sm:inline">Candidate Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenInspector}
              aria-label="AI Inspector & API Key"
              title="AI Inspector & API Key"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
              {byokActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#1F6E4A] ring-2 ring-[#FAF6F0]"
                />
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6">
        {/* Above-the-Fold Split Hero */}
        <section className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-12 items-center py-10 lg:py-16">
          {/* Left Column */}
          <div className="space-y-5 min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FDF1EC] border border-[#F2C7B6] px-3 py-1 text-xs font-medium text-[#9E4220]">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#C25934] shrink-0"
                aria-hidden="true"
              />
              Voice-First Hiring · 10 Indian Languages
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold leading-[1.12] tracking-[-0.02em] text-[#1C1917]">
              Every applicant deserves a real conversation, not a silent reject.
            </h1>

            <p className="text-base text-[#57534E] leading-relaxed max-w-xl">
              Parakh turns missing resume details into a calm 3-minute voice
              screen with Asha — in Hindi, Tamil, Telugu, and 7 more Indian
              languages — then gives recruiters an evidence-backed shortlist.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleTryLiveCall}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#C25934] hover:bg-[#A64726] text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4 shrink-0" />
                Try Live Voice Call
              </button>
              <button
                type="button"
                onClick={handleOpenRecruiter}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-[#F3ECE3] text-[#1C1917] font-semibold text-sm px-5 py-2.5 border border-[#D4C5B3] transition-colors cursor-pointer"
              >
                Open Recruiter Workspace
                <ArrowRight className="w-4 h-4 shrink-0 text-[#57534E]" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-[#78716C] leading-relaxed">
                No login needed · Uses browser mic · Pre-loaded with sample role
                &amp; 3 applicants
              </p>
              <p className="text-xs font-medium text-[#57534E] leading-relaxed">
                Powered by{" "}
                <span className="font-semibold text-[#9E4220]">Sarvam AI</span>{" "}
                — Vision, Saaras, Prism, Sarvam 105B, Bulbul v4 Flash &amp;
                Mayura
              </p>
            </div>
          </div>

          {/* Right Column: 3-Second Fair-Chance Proof Card */}
          <div className="space-y-3 min-w-0">
            {/* Top Muted Keyword ATS Card */}
            <div className="bg-[#F3ECE3] border border-[#E7DDD1] rounded-xl p-4 opacity-90">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-[#57534E]">
                  Traditional Keyword ATS
                </span>
                <span className="inline-flex items-center rounded-full bg-[#E7DDD1] px-2.5 py-0.5 text-xs font-medium text-[#57534E]">
                  Auto-Rejected in 0.2s
                </span>
              </div>
              <p className="text-sm font-semibold text-[#1C1917]">
                Vikram Singh{" "}
                <span className="font-normal text-[#57534E]">
                  · Campus Intern (4 mos)
                </span>
              </p>
              <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                Rule:{" "}
                <span className="font-medium text-[#1C1917]">
                  1+ yr outbound sales
                </span>{" "}
                — Missing a keyword? Filtered out before anyone listens.
              </p>
            </div>

            {/* Main Elevated Parakh Fair-Chance Screen Card */}
            <div className="bg-white border border-[#F2C7B6] rounded-xl p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#9E4220]">
                  Parakh Fair-Chance Screen
                </span>
                <span className="inline-flex items-center rounded-full bg-[#FEF7E7] border border-[#F6DC9E] px-2.5 py-0.5 text-xs font-medium text-[#92400E]">
                  2 resume gaps → Ask live
                </span>
              </div>

              {/* 2-Bubble Hinglish Dialogue Preview */}
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#9E4220] pl-1">
                    Asha
                  </p>
                  <div className="bg-[#FDF1EC] text-[#1C1917] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-sm leading-relaxed">
                    &ldquo;Vikram, resume mein CRM nahi dikha — aapne college
                    fest ke 30 sponsors kaise track kiye?&rdquo;
                  </div>
                </div>

                <div className="space-y-1 ml-6">
                  <p className="text-xs font-medium text-[#57534E] text-right pr-1">
                    Vikram
                  </p>
                  <div className="bg-[#F3ECE3] border border-[#E7DDD1] text-[#1C1917] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-sm leading-relaxed">
                    &ldquo;Google Sheets mein follow-up tracker banaya tha, aur
                    40 sponsors close kiye…&rdquo;
                  </div>
                </div>
              </div>

              {/* Outcome Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#E7DDD1]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF6F0] border border-[#B7DEC8] px-3 py-1 text-xs font-semibold text-[#165237]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#1F6E4A]" />
                  90s Role-Play Passed · Shortlisted with Quotes
                </span>

                <button
                  type="button"
                  onClick={handleToggleSampleAudio}
                  aria-pressed={isPlayingSample}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] hover:bg-[#F3ECE3] border border-[#E7DDD1] px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  {isPlayingSample ? (
                    <>
                      <Square className="w-3 h-3 fill-current text-[#C25934] shrink-0" />
                      Stop Hinglish sample
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current text-[#C25934] shrink-0" />
                      Hear Asha (8s Hinglish sample)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Compact 3-Step Strip */}
        <section
          aria-label="How Parakh works"
          className="grid sm:grid-cols-3 gap-4 border-t border-[#E7DDD1] pt-8 pb-10"
        >
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-white border border-[#E7DDD1] rounded-xl p-4 space-y-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#FDF1EC] border border-[#F2C7B6] text-[#9E4220] text-xs font-semibold inline-flex items-center justify-center shrink-0 tabular-nums">
                  {item.step}
                </span>
                <h2 className="font-display text-sm font-semibold text-[#1C1917]">
                  {item.title}
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-[#57534E] leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E7DDD1] py-6 px-4 text-center">
        <p className="text-xs text-[#78716C] tracking-normal leading-relaxed">
          Parakh (
          <span lang="hi" className="tracking-normal">
            परख
          </span>
          ) · Powered by Sarvam AI (Vision · Saaras · Prism · Sarvam 105B ·
          Bulbul v4 Flash · Mayura)
        </p>
      </footer>
    </div>
  );
}
