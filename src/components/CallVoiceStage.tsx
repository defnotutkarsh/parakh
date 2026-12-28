"use client";

import { useEffect, useRef } from "react";
import type { DeckVoiceState, VoiceCallStatus } from "@/hooks/useVoiceSession";

/** Who has the floor right now. Drives the colour of the sound bars. */
type Floor = "asha" | "you" | "wait";

const BAR_COUNT = 33;
const CENTER = (BAR_COUNT - 1) / 2;
const REST_PERCENT = 7;

const BAR_COLOUR: Record<Floor, string> = {
  asha: "bg-brand",
  you: "bg-success",
  wait: "bg-ink-muted",
};

function getFloor(deckState: DeckVoiceState, callStatus: VoiceCallStatus): Floor {
  if (deckState === "BARGE" || deckState === "MIC") return "you";
  if (callStatus === "speaking" || deckState === "SPEAK") return "asha";
  if (callStatus === "listening") return "you";
  return "wait";
}

export interface CallVoiceStageProps {
  deckState: DeckVoiceState;
  callStatus: VoiceCallStatus;
  meterAnalyserRef: React.RefObject<AnalyserNode | null>;
  meterSourceKind: "idle" | "mic" | "speak";
  statusLine: string;
  hint?: string | null;
}

/**
 * Live call stage. The bars are terracotta while Asha speaks, green on the
 * candidate's turn, and grey while Asha thinks.
 */
export function CallVoiceStage({
  deckState,
  callStatus,
  meterAnalyserRef,
  meterSourceKind,
  statusLine,
  hint,
}: CallVoiceStageProps) {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const floor = getFloor(deckState, callStatus);

  useEffect(() => {
    const bars = barRefs.current;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reducedMotion) {
      bars.forEach((bar, index) => {
        if (!bar) return;
        const envelope = 1 - Math.abs(index - CENTER) / (CENTER + 1);
        const height = floor === "wait" ? REST_PERCENT : 12 + envelope * 48;
        bar.style.height = `${height}%`;
      });
      return;
    }

    const levels = new Float32Array(BAR_COUNT);
    let spectrum: Uint8Array<ArrayBuffer> | null = null;
    let frame = 0;

    const tick = (now: number) => {
      const analyser = meterAnalyserRef.current;
      const hasLiveMeter =
        analyser !== null && meterSourceKind !== "idle" && floor !== "wait";

      if (hasLiveMeter) {
        if (!spectrum || spectrum.length !== analyser.frequencyBinCount) {
          spectrum = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(spectrum);
      }

      for (let index = 0; index < BAR_COUNT; index += 1) {
        const offset = Math.abs(index - CENTER);
        const envelope = 1 - offset / (CENTER + 1);
        let target = 0;

        if (hasLiveMeter && spectrum) {
          // Low voice frequencies in the middle, higher ones towards the edges.
          const bin = Math.min(spectrum.length - 1, 1 + Math.round(offset));
          target = Math.pow(spectrum[bin] / 255, 1.5) * (0.45 + envelope * 0.55);
        } else if (floor === "asha") {
          // Asha's audio plays outside WebAudio (keeps echo cancellation
          // working), so there is no level to read: use a speech-like cadence.
          const phrase = 0.62 + 0.38 * Math.sin(now * 0.0031);
          const syllable =
            0.5 +
            0.3 * Math.sin(now * 0.0112 + index * 1.7) +
            0.2 * Math.sin(now * 0.0193 + index * 0.8);
          target = phrase * syllable * (0.3 + envelope * 0.7);
        } else if (floor === "wait") {
          // One quiet pulse travelling left to right.
          const head = ((now * 0.022) % (BAR_COUNT + 10)) - 5;
          target = Math.max(0, 1 - Math.abs(index - head) / 4) * 0.22;
        }

        levels[index] += (target - levels[index]) * 0.24;
        const bar = bars[index];
        if (bar) {
          bar.style.height = `${(REST_PERCENT + levels[index] * (100 - REST_PERCENT)).toFixed(1)}%`;
        }
      }

      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [floor, meterAnalyserRef, meterSourceKind]);

  return (
    <div
      data-floor={floor}
      className="flex flex-col items-center justify-center gap-5 rounded-xl border border-line bg-white px-5 py-8 text-center text-ink sm:gap-7 sm:px-8 lg:min-h-[340px]"
    >
      <div
        aria-hidden="true"
        className="flex h-24 w-full max-w-md items-center justify-center gap-[3px] sm:h-36 sm:gap-1.5"
      >
        {Array.from({ length: BAR_COUNT }, (_, index) => (
          <span
            key={index}
            ref={(node) => {
              barRefs.current[index] = node;
            }}
            className={`min-w-0 max-w-2 flex-1 rounded-full transition-colors duration-500 ${BAR_COLOUR[floor]}`}
            style={{ height: `${REST_PERCENT}%` }}
          />
        ))}
      </div>

      <div className="space-y-1.5">
        <p
          aria-live="polite"
          className="font-display text-2xl font-bold tracking-[-0.02em] sm:text-[28px]"
        >
          {statusLine}
        </p>
        {hint && (
          <p className="mx-auto max-w-sm text-base leading-relaxed text-ink-secondary">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
