"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Play, Square } from "lucide-react";
import clips from "@/lib/asha-greeting-clips.json";
import { GREETINGS, getGreeting, greetingAudioSrc } from "@/lib/asha-greetings";
import type { LanguageMode } from "@/lib/types";

/** Loudness of each recording in equal slices, so the bars match what Asha is saying. */
const CLIPS: Partial<Record<LanguageMode, { seconds: number; peaks: number[] }>> = clips;

export interface AshaIntroPanelProps {
  language: LanguageMode;
  /** When given, the panel shows its own language buttons. */
  onLanguageChange?: (language: LanguageMode) => void;
  className?: string;
}

/**
 * The Parakh sound mark at full size: Asha's greeting, her real voice sample,
 * and (optionally) the languages she speaks.
 */
export function AshaIntroPanel({
  language,
  onLanguageChange,
  className = "",
}: AshaIntroPanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const greeting = getGreeting(language);
  const { seconds, peaks } = CLIPS[greeting.id] ?? clips.hinglish;

  // Switching language mid-clip stops the old recording and plays the new one.
  useEffect(() => {
    if (!isPlaying) return;
    let isCurrent = true;
    const audio = new Audio(greetingAudioSrc(greeting.id));
    const finish = () => {
      if (isCurrent) setIsPlaying(false);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audioRef.current = audio;
    void audio.play().catch(finish);
    return () => {
      isCurrent = false;
      audio.pause();
      audioRef.current = null;
    };
  }, [isPlaying, greeting.id]);

  /** Swell the bars around `head` (0..1). Null returns them to rest. */
  const paintBars = useCallback((head: number | null, showProgress: boolean) => {
    barRefs.current.forEach((bar, index) => {
      if (!bar) return;
      if (head === null) {
        bar.style.transform = "";
        bar.style.opacity = "";
        return;
      }
      const position = (index + 0.5) / barRefs.current.length;
      const distance = Math.abs(position - head) * barRefs.current.length;
      const swell = Math.max(0, 1 - distance / 4);
      bar.style.transform = `scaleY(${(1 + swell * 0.4).toFixed(3)})`;
      bar.style.opacity = showProgress && position > head ? "0.42" : "1";
    });
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      paintBars(null, false);
      return;
    }
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
        paintBars(audio.currentTime / audio.duration, true);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [isPlaying, paintBars]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isPlaying || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    paintBars((event.clientX - rect.left) / rect.width, false);
  };

  const handlePointerLeave = () => {
    if (!isPlaying) paintBars(null, false);
  };

  return (
    <section
      aria-label="Meet Asha"
      className={`flex flex-col overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
        <p
          key={greeting.id}
          lang={greeting.htmlLang}
          className="animate-greeting-in min-h-[8.75rem] text-xl font-semibold leading-[1.6] sm:min-h-[6.75rem] sm:text-2xl sm:leading-[1.5]"
        >
          {greeting.text}
        </p>

        <div
          aria-hidden="true"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="flex h-28 items-center gap-[2px] sm:h-36 sm:gap-1"
        >
          {peaks.map((peak, index) => (
            <span
              key={index}
              ref={(node) => {
                barRefs.current[index] = node;
              }}
              className="animate-bar-rise min-w-0 flex-1 rounded-full bg-brand transition-[height,transform,opacity] duration-150 ease-out"
              style={{
                height: `${Math.round(peak * 0.7)}%`,
                animationDelay: `${Math.abs(index - peaks.length / 2) * 14}ms`,
              }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => setIsPlaying((playing) => !playing)}
            className="inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-line-strong bg-white px-5 text-base font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
          >
            {isPlaying ? (
              <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            )}
            {isPlaying ? "Stop" : "Hear Asha’s voice"}
          </button>
          <span className="text-sm text-ink-secondary">
            {seconds} seconds, in {greeting.english}
          </span>
        </div>
      </div>

      {onLanguageChange && (
        <div className="space-y-3 border-t border-line px-6 py-5 sm:px-8">
          <p className="text-sm text-ink-secondary">
            Hear how she says hello in 10 Indian languages and English
          </p>
          <div className="flex flex-wrap gap-2">
            {GREETINGS.map((item) => {
              const selected = item.id === greeting.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  lang={item.htmlLang}
                  aria-pressed={selected}
                  aria-label={item.english}
                  onClick={() => onLanguageChange(item.id)}
                  className={`min-h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? "border-action bg-action text-white"
                      : "border-line bg-white text-ink-secondary hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {item.native}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
