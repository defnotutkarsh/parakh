"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  HelpCircle,
  Mic,
  PhoneCall,
  SlidersHorizontal,
} from "lucide-react";
import { AshaIntroPanel } from "@/components/AshaIntroPanel";
import type { LanguageMode } from "@/lib/types";

export interface FrontDoorProps {
  onTryLiveCall: () => void;
  onOpenRecruiter: () => void;
  onCallEveryone: () => void;
  onOpenInspector: () => void;
  byokActive: boolean;
}

function ParakhAcousticMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="36"
      height="36"
      className="h-[30px] w-[30px] shrink-0 sm:h-9 sm:w-9"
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

/** Taken from the built-in sample applicant (src/lib/sample-fixture.ts). */
const RESUME_FACTS = [
  { label: "Hindi and English", found: true },
  { label: "Lives in Bengaluru", found: true },
  { label: "CRM and follow-ups", found: false },
  { label: "SaaS sales", found: false },
] as const;

export function FrontDoor({
  onTryLiveCall,
  onOpenRecruiter,
  onCallEveryone,
  onOpenInspector,
  byokActive,
}: FrontDoorProps) {
  const [previewLanguage, setPreviewLanguage] =
    useState<LanguageMode>("hinglish");

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col overflow-x-clip">
      {/* One-row marketing header */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0">
            <ParakhAcousticMark />
            <span className="font-display text-[22px] sm:text-[28px] font-bold tracking-[-0.03em] text-ink ml-2.5 sm:ml-3 leading-none">
              Parakh
            </span>
            <span
              lang="hi"
              className="text-brand-text text-base sm:text-xl font-medium ml-1.5 sm:ml-2 tracking-normal leading-relaxed"
            >
              परख
            </span>
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 md:gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={onOpenRecruiter}
              className="hidden sm:block rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:text-ink hover:bg-subtle transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="md:hidden">Workspace</span>
              <span className="hidden md:inline">Recruiter Workspace</span>
            </button>
            <button
              type="button"
              onClick={onTryLiveCall}
              className="hidden sm:block rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:text-ink hover:bg-subtle transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="md:hidden">Demo</span>
              <span className="hidden md:inline">Candidate Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenInspector}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 max-[349px]:px-2.5 sm:ml-1 sm:px-3.5 text-sm font-semibold text-ink hover:bg-subtle transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-4 w-4 max-[349px]:hidden" aria-hidden="true" />
              Model settings
              {byokActive && (
                <span className="h-2 w-2 rounded-full bg-success">
                  <span className="sr-only">Your API key is on</span>
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6">
        {/* Hero: the promise on the left, Asha herself on the right */}
        <section className="grid items-center gap-10 py-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:py-14">
          <div className="min-w-0 space-y-6">
            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-ink text-balance sm:text-5xl lg:text-[56px]">
              Every applicant deserves a real conversation, not a silent reject.
            </h1>

            <p className="max-w-lg text-lg leading-relaxed text-ink-secondary">
              When a resume leaves something out, Asha calls and asks. Three
              minutes, in the applicant&rsquo;s own language. Recruiters get a
              shortlist backed by what people actually said.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={onTryLiveCall}
                className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-action px-6 text-base font-semibold text-white transition-colors hover:bg-action-hover cursor-pointer"
              >
                <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                Talk to Asha
              </button>
              <button
                type="button"
                onClick={onOpenRecruiter}
                className="inline-flex min-h-12 items-center justify-center rounded-lg border border-line-strong bg-white px-6 text-base font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
              >
                Open recruiter workspace
              </button>
            </div>

            <p className="text-sm leading-relaxed text-ink-muted">
              No login. Works in your browser with a sample job and three
              applicants already loaded.
            </p>
          </div>

          <AshaIntroPanel
            language={previewLanguage}
            onLanguageChange={setPreviewLanguage}
            className="min-w-0"
          />
        </section>

        {/* The whole list at once */}
        <section
          aria-labelledby="call-everyone-heading"
          className="grid items-center gap-x-14 gap-y-7 border-t border-line py-12 lg:grid-cols-[1.35fr_1fr] lg:py-16"
        >
          <div className="space-y-4">
            <h2
              id="call-everyone-heading"
              className="font-display text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-ink text-balance sm:text-[44px]"
            >
              Call every applicant in one go
            </h2>
            <p className="max-w-xl text-lg leading-relaxed text-ink-secondary">
              Add the resumes and press call once. Asha rings everyone who
              still needs a call, up to 15 at the same time, from your own Plivo
              or Twilio number. The scorecards come back by themselves.
            </p>
          </div>
          <div className="space-y-3 lg:justify-self-end">
            <button
              type="button"
              onClick={onCallEveryone}
              className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-action px-6 text-base font-semibold text-white transition-colors hover:bg-action-hover cursor-pointer"
            >
              <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
              Open the call list
            </button>
            <p className="max-w-xs text-sm leading-relaxed text-ink-muted">
              Ringing phones needs your own phone account and Sarvam key. No
              account yet? Test the same interview in your browser.
            </p>
          </div>
        </section>

        {/* One applicant's journey: resume, call, shortlist */}
        <section
          aria-labelledby="journey-heading"
          className="border-t border-line py-12 lg:py-16"
        >
          <div className="space-y-2">
            <h2
              id="journey-heading"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[32px] sm:leading-tight"
            >
              Vikram&rsquo;s resume had gaps. He still got his call.
            </h2>
            <p className="text-base leading-relaxed text-ink-secondary">
              An example using our sample applicant, a fresher with a 4-month
              campus internship.
            </p>
          </div>

          <ol className="mt-9 grid gap-4 lg:grid-cols-[0.85fr_auto_1.2fr_auto_0.95fr] lg:items-stretch lg:gap-5">
            <li className="flex flex-col gap-4">
              <h3 className="font-display text-lg font-semibold text-ink">
                The resume is checked
              </h3>
              <div className="flex-1 rounded-xl border border-line bg-white p-5">
                <p className="font-semibold text-ink">Vikram Singh</p>
                <p className="text-sm text-ink-secondary">Campus Outreach Intern</p>
                <ul className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
                  {RESUME_FACTS.map((fact) => (
                    <li key={fact.label} className="flex items-start gap-2.5">
                      {fact.found ? (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-success"
                          aria-label="On the resume"
                        />
                      ) : (
                        <HelpCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-warm"
                          aria-label="Missing from the resume"
                        />
                      )}
                      <span className={fact.found ? "text-ink-secondary" : ""}>
                        <span className={fact.found ? "" : "font-semibold text-ink"}>
                          {fact.label}
                        </span>
                        {!fact.found && (
                          <span className="block text-warm-text">
                            Missing, so Asha will ask
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>

            <JourneyArrow />

            <li className="flex flex-col gap-4">
              <h3 className="font-display text-lg font-semibold text-ink">
                Asha asks about the gap
              </h3>
              <div className="flex flex-1 flex-col justify-center gap-3">
                <div className="mr-6">
                  <p className="mb-1 px-1 text-sm font-semibold text-brand-text">
                    Asha
                  </p>
                  <p
                    lang="hi-Latn"
                    className="rounded-xl rounded-tl-sm border border-line bg-white px-4 py-3.5 text-base leading-relaxed text-ink"
                  >
                    Vikram, resume mein CRM nahi dikha. Aapne college fest ke
                    30 sponsors kaise track kiye?
                  </p>
                </div>
                <div className="ml-6">
                  <p className="mb-1 px-1 text-right text-sm font-semibold text-success-text">
                    Vikram
                  </p>
                  <p
                    lang="hi-Latn"
                    className="rounded-xl rounded-tr-sm bg-success-soft px-4 py-3.5 text-base leading-relaxed text-ink"
                  >
                    Google Sheets mein follow-up tracker banaya tha. Har
                    sponsor ka status usi mein tha.
                  </p>
                </div>
              </div>
            </li>

            <JourneyArrow />

            <li className="flex flex-col gap-4">
              <h3 className="font-display text-lg font-semibold text-ink">
                The recruiter sees proof
              </h3>
              <div className="flex flex-1 flex-col justify-between gap-5 rounded-xl border border-line bg-white p-5">
                <blockquote
                  lang="hi-Latn"
                  className="text-base font-medium leading-relaxed text-ink"
                >
                  &ldquo;Google Sheets mein follow-up tracker banaya tha&rdquo;
                </blockquote>
                <div>
                  <p className="font-display text-2xl font-bold tracking-[-0.02em] text-success-text">
                    Gap answered
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    Vikram&rsquo;s own words sit next to the checklist, ready for
                    the recruiter to decide.
                  </p>
                </div>
              </div>
            </li>
          </ol>
        </section>
      </main>

      <footer className="border-t border-line px-4 py-7 text-center">
        <p className="text-sm leading-relaxed text-ink-muted">
          Built on{" "}
          <span className="font-semibold text-ink-secondary">Sarvam AI</span>:
          Vision, Saaras, Prism, Sarvam 105B, Bulbul v4 Flash and Mayura
        </p>
      </footer>
    </div>
  );
}

function JourneyArrow() {
  return (
    <li
      aria-hidden="true"
      className="flex items-center justify-center text-ink-muted lg:pt-11"
    >
      <ArrowRight className="h-6 w-6 rotate-90 lg:rotate-0" />
    </li>
  );
}
