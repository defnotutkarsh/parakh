"use client";

import { useEffect, useRef } from "react";
import type { DeckVoiceState, VoiceCallStatus } from "@/hooks/useVoiceSession";

export interface VoiceOrbProps {
  deckState: DeckVoiceState;
  callStatus: VoiceCallStatus;
  meterAnalyserRef: React.RefObject<AnalyserNode | null>;
  meterSourceKind: "idle" | "mic" | "speak";
  size?: "md" | "lg";
}

const LERP_FACTOR = 0.18;

const ORB_SIZES = {
  md: {
    frame: 168,
    core: 128,
  },
  lg: {
    frame: 192,
    core: 148,
  },
} as const;

function getAriaLabel(deckState: DeckVoiceState, callStatus: VoiceCallStatus): string {
  switch (deckState) {
    case "MIC":
      return "Listening to your voice";
    case "BARGE":
      return "Listening to you";
    case "PRISM":
      return callStatus === "scoring"
        ? "Preparing your summary"
        : "Asha is thinking";
    case "SPEAK":
      return "Asha is speaking";
    case "IDLE":
    default:
      return callStatus === "listening"
        ? "Ready and listening for your voice"
        : "Voice call ready";
  }
}

export function VoiceOrb({
  deckState,
  callStatus,
  meterAnalyserRef,
  meterSourceKind,
  size = "md",
}: VoiceOrbProps) {
  const outerHaloRef = useRef<HTMLDivElement | null>(null);
  const midHaloRef = useRef<HTMLDivElement | null>(null);
  const coreScaleRef = useRef<HTMLDivElement | null>(null);
  const smoothedLevelRef = useRef(0);

  const dims = ORB_SIZES[size];
  const isListeningStandby = deckState === "IDLE" && callStatus === "listening";
  const isListeningTone =
    deckState === "MIC" || deckState === "BARGE" || isListeningStandby;
  const isSpeaking = deckState === "SPEAK";
  const isThinking = deckState === "PRISM";
  const isBarge = deckState === "BARGE";
  const isIdleBreathe = deckState === "IDLE" && !isListeningStandby;

  useEffect(() => {
    const outerHalo = outerHaloRef.current;
    const midHalo = midHaloRef.current;
    const coreScale = coreScaleRef.current;
    if (!outerHalo || !midHalo || !coreScale) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      outerHalo.style.transform = "scale(1.04)";
      midHalo.style.transform = "scale(1.02)";
      coreScale.style.transform = "scale(1)";
      return;
    }

    let rafId = 0;
    let timeDomainData: Uint8Array<ArrayBuffer> | null = null;

    const tick = (now: number) => {
      const analyser = meterAnalyserRef.current;
      let targetLevel = 0;

      const expectsLiveAudio =
        deckState === "MIC" ||
        deckState === "SPEAK" ||
        deckState === "BARGE" ||
        meterSourceKind !== "idle";

      if (analyser && expectsLiveAudio) {
        if (!timeDomainData || timeDomainData.length !== analyser.fftSize) {
          timeDomainData = new Uint8Array(analyser.fftSize);
        }
        analyser.getByteTimeDomainData(timeDomainData);
        let sumSq = 0;
        for (let i = 0; i < timeDomainData.length; i += 1) {
          const normalized = (timeDomainData[i] - 128) / 128;
          sumSq += normalized * normalized;
        }
        const rms = Math.sqrt(sumSq / timeDomainData.length);
        targetLevel = Math.min(1, Math.pow(Math.min(1, rms * 4.2), 0.78));
      } else if (deckState === "SPEAK") {
        // Organic speech cadence pulse while HTMLAudio plays natively through hardware AEC3
        targetLevel = Math.max(
          0.12,
          Math.min(
            0.78,
            0.34 +
              0.16 * Math.sin(now * 0.0068) +
              0.1 * Math.sin(now * 0.0155 + 1.1) +
              0.06 * Math.cos(now * 0.0245),
          ),
        );
      } else if (deckState === "MIC" || deckState === "BARGE") {
        targetLevel = 0.14 + 0.08 * Math.sin(now * 0.005);
      } else if (isListeningStandby) {
        targetLevel = 0.06 + 0.04 * Math.sin(now * 0.003);
      }

      const prev = smoothedLevelRef.current;
      const next = prev + (targetLevel - prev) * LERP_FACTOR;
      smoothedLevelRef.current = next < 0.001 ? 0 : next;

      if (deckState === "MIC" || deckState === "BARGE") {
        // Grounded forest-sage live listening halo: 1.0 -> 1.24
        const outerScale = 1 + smoothedLevelRef.current * 0.24;
        const midScale = 1 + smoothedLevelRef.current * 0.14;
        const coreBoost = 1 + smoothedLevelRef.current * 0.055;
        outerHalo.style.transform = `scale(${outerScale.toFixed(4)})`;
        outerHalo.style.opacity = (0.35 + smoothedLevelRef.current * 0.45).toFixed(3);
        midHalo.style.transform = `scale(${midScale.toFixed(4)})`;
        coreScale.style.transform = `scale(${coreBoost.toFixed(4)})`;
      } else if (deckState === "SPEAK") {
        // Terracotta-peach vocal bloom
        const outerScale = 1.02 + smoothedLevelRef.current * 0.22;
        const midScale = 1.01 + smoothedLevelRef.current * 0.13;
        const coreBoost = 1 + smoothedLevelRef.current * 0.065;
        outerHalo.style.transform = `scale(${outerScale.toFixed(4)})`;
        outerHalo.style.opacity = (0.34 + smoothedLevelRef.current * 0.46).toFixed(3);
        midHalo.style.transform = `scale(${midScale.toFixed(4)})`;
        coreScale.style.transform = `scale(${coreBoost.toFixed(4)})`;
      } else if (isListeningStandby) {
        const outerScale = 1.02 + smoothedLevelRef.current * 0.1;
        outerHalo.style.transform = `scale(${outerScale.toFixed(4)})`;
        outerHalo.style.opacity = "0.42";
        midHalo.style.transform = "scale(1.03)";
        coreScale.style.transform = "scale(1)";
      } else {
        outerHalo.style.transform = "scale(1)";
        outerHalo.style.opacity = deckState === "PRISM" ? "0.48" : "0.34";
        midHalo.style.transform = "scale(1)";
        coreScale.style.transform = "scale(1)";
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [deckState, isListeningStandby, meterAnalyserRef, meterSourceKind]);

  const coreBackground = isListeningTone
    ? isListeningStandby
      ? "radial-gradient(circle at 34% 30%, #ECF6F0 0%, #7BB897 46%, #1F6E4A 100%)"
      : "radial-gradient(circle at 34% 30%, #D9EFE2 0%, #3E966C 44%, #1F6E4A 100%)"
    : isSpeaking
      ? "radial-gradient(circle at 32% 28%, #FCE7D4 0%, #DF7A54 45%, #C25934 100%)"
      : "radial-gradient(circle at 32% 28%, #F6D8B8 0%, #D9724B 48%, #C25934 100%)";

  const coreShadow = isListeningTone
    ? "0 14px 36px rgba(31, 110, 74, 0.24), inset 0 2px 10px rgba(255, 255, 255, 0.42)"
    : isSpeaking
      ? "0 16px 40px rgba(194, 89, 52, 0.30), inset 0 2px 12px rgba(255, 250, 244, 0.48)"
      : "0 12px 32px rgba(194, 89, 52, 0.22), inset 0 2px 10px rgba(255, 250, 244, 0.42)";

  const outerHaloStyle = isListeningTone
    ? "radial-gradient(circle, rgba(183, 222, 200, 0.58) 0%, rgba(31, 110, 74, 0.14) 64%, rgba(31, 110, 74, 0) 100%)"
    : "radial-gradient(circle, rgba(246, 216, 184, 0.62) 0%, rgba(194, 89, 52, 0.14) 64%, rgba(194, 89, 52, 0) 100%)";

  const midHaloBorder = isListeningTone
    ? "rgba(31, 110, 74, 0.24)"
    : "rgba(194, 89, 52, 0.22)";

  return (
    <div
      role="img"
      aria-label={getAriaLabel(deckState, callStatus)}
      className="relative mx-auto flex items-center justify-center select-none"
      style={{ width: dims.frame, height: dims.frame }}
    >
      {/* Live RMS-driven outer halo */}
      <div
        ref={outerHaloRef}
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full transition-[background,opacity] duration-500 ease-out will-change-transform"
        style={{
          width: dims.core + 26,
          height: dims.core + 26,
          background: outerHaloStyle,
        }}
      />

      {/* Polite gentle ripple on barge-in or active listening onset */}
      {(isBarge || deckState === "MIC") && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-[#1F6E4A]/35 animate-orb-ripple"
          style={{
            width: dims.core + 8,
            height: dims.core + 8,
          }}
        />
      )}

      {/* Soft mid-ring aura */}
      <div
        ref={midHaloRef}
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full border transition-colors duration-500 ease-out will-change-transform"
        style={{
          width: dims.core + 12,
          height: dims.core + 12,
          borderColor: midHaloBorder,
        }}
      />

      {/* Live audio scale layer */}
      <div
        ref={coreScaleRef}
        className="relative flex items-center justify-center will-change-transform"
        style={{ width: dims.core, height: dims.core }}
      >
        {/* Main organic sphere */}
        <div
          className={`relative h-full w-full overflow-hidden rounded-full transition-[background,box-shadow] duration-500 ease-out ${
            isIdleBreathe || isListeningStandby ? "animate-orb-breathe" : ""
          }`}
          style={{
            background: coreBackground,
            boxShadow: coreShadow,
          }}
        >
          {/* Soft sunlit inner specular highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0.08) 38%, rgba(255, 255, 255, 0) 68%)",
            }}
          />

          {/* Soft ambient depth on bottom edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "radial-gradient(circle at 72% 82%, rgba(28, 25, 23, 0.14) 0%, rgba(28, 25, 23, 0) 56%)",
            }}
          />

          {/* PRISM thinking state: calm rotating sunlit-sand conic sheen */}
          {isThinking && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-2 rounded-full animate-orb-shimmer"
              style={{
                background:
                  "conic-gradient(from 0deg, rgba(255, 250, 244, 0) 0deg, rgba(246, 216, 184, 0.65) 65deg, rgba(255, 255, 255, 0.72) 95deg, rgba(246, 216, 184, 0) 160deg, rgba(255, 250, 244, 0) 360deg)",
                mixBlendMode: "soft-light",
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

const BAR_CONFIG = [
  { heightClass: "h-2", delayMs: 0 },
  { heightClass: "h-3.5", delayMs: 140 },
  { heightClass: "h-4", delayMs: 260 },
  { heightClass: "h-3", delayMs: 90 },
  { heightClass: "h-2", delayMs: 210 },
] as const;

export function AshaSpeakingBars({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 items-center gap-[3px] align-middle"
    >
      {BAR_CONFIG.map((bar, idx) => (
        <span
          key={idx}
          className={`w-[3px] rounded-full bg-[#C25934] origin-center transition-opacity duration-200 ${bar.heightClass} ${
            active ? "animate-asha-bar opacity-100" : "scale-y-[0.38] opacity-35"
          }`}
          style={active ? { animationDelay: `${bar.delayMs}ms` } : undefined}
        />
      ))}
    </span>
  );
}
