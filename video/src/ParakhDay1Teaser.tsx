import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { INTRO_WAVEFORM } from "./waveformData";

const PAPER = "#FAF8F5";
const INK = "#141413";
const MUTED = "#5C574F";
const SAFFRON = "#E85D04";
const SAFFRON_SOFT = "#FFF1E6";
const BORDER = "#E6E1D8";

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

const Pill: React.FC<{
  label: string;
  accent?: boolean;
  dark?: boolean;
}> = ({ label, accent, dark }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      padding: "12px 24px",
      borderRadius: 999,
      fontFamily: MONO,
      fontSize: 34,
      fontWeight: 700,
      letterSpacing: "0.01em",
      whiteSpace: "nowrap",
      backgroundColor: accent ? SAFFRON : dark ? "rgba(255,255,255,0.10)" : SAFFRON_SOFT,
      color: accent ? "#FFFFFF" : dark ? PAPER : "#B84700",
      border: accent
        ? "none"
        : dark
          ? "1.5px solid rgba(255,255,255,0.20)"
          : "1.5px solid #F5D0B5",
    }}
  >
    {label}
  </span>
);

const Scene1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line1Y = interpolate(spring({ frame, fps, config: { damping: 18 } }), [0, 1], [32, 0]);
  const line1Op = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const line2Y = interpolate(
    spring({ frame: Math.max(0, frame - 24), fps, config: { damping: 18 } }),
    [0, 1],
    [32, 0],
  );
  const line2Op = interpolate(frame, [24, 36], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "60px 80px",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="DAY 1 · #SarvamYearEndHackathon" />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          OPEN INITIATIVE
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
        <div
          style={{
            fontFamily: SERIF,
            fontSize: 90,
            fontWeight: 700,
            lineHeight: 1.12,
            color: INK,
            transform: `translateY(${line1Y}px)`,
            opacity: line1Op,
          }}
        >
          Keyword ATS silently rejects great Indian candidates.
        </div>
        <div
          style={{
            fontFamily: SERIF,
            fontSize: 90,
            fontWeight: 700,
            lineHeight: 1.12,
            color: SAFFRON,
            transform: `translateY(${line2Y}px)`,
            opacity: line2Op,
          }}
        >
          Repetitive Hinglish calls burn out recruiters.
        </div>
      </div>

      <div style={{ fontFamily: MONO, fontSize: 36, fontWeight: 700, color: MUTED }}>
        WHAT IF EVERY APPLICANT GOT A REAL VOICE SCREEN?
      </div>
    </AbsoluteFill>
  );
};

const Scene2Reveal: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = interpolate(spring({ frame, fps, config: { damping: 16 } }), [0, 1], [0.94, 1]);
  const stages = ["Doc AI", "Saaras v4", "Prism", "105B", "Bulbul v4"];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        padding: "60px 80px",
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          fontFamily: MONO,
          fontSize: 34,
          fontWeight: 700,
          color: "#B8B2AA",
          letterSpacing: "0.04em",
        }}
      >
        100% SARVAM-NATIVE · HOSTED ON VERCEL
      </div>

      <div style={{ transform: `scale(${scale})`, transformOrigin: "left center" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 36 }}>
          <span
            style={{
              fontFamily: SERIF,
              fontSize: 164,
              fontWeight: 700,
              color: PAPER,
              letterSpacing: "-0.02em",
              lineHeight: 1.0,
            }}
          >
            Parakh
          </span>
          <span style={{ fontFamily: SANS, fontSize: 84, color: SAFFRON, fontWeight: 700 }}>
            परख
          </span>
        </div>
        <div
          style={{
            fontFamily: SANS,
            fontSize: 48,
            fontWeight: 500,
            color: "#E4E1DC",
            marginTop: 28,
            lineHeight: 1.3,
          }}
        >
          Voice-first hiring discernment for Bharat. Deterministic policy meets real-time Hinglish
          and regional screening.
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "nowrap" }}>
        {stages.map((stage, i) => {
          const op = interpolate(frame, [12 + i * 6, 20 + i * 6], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <React.Fragment key={stage}>
              <div style={{ opacity: op }}>
                <Pill label={stage} accent={i === 2} dark={i !== 2} />
              </div>
              {i < stages.length - 1 && (
                <span
                  style={{
                    fontFamily: MONO,
                    fontSize: 34,
                    fontWeight: 700,
                    color: "#8A837C",
                    opacity: op,
                  }}
                >
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const INTRO_WORDS = [
  { text: "Namaste!", start: 0 },
  { text: "Main", start: 18 },
  { text: "Parakh", start: 26 },
  { text: "hoon,", start: 38 },
  { text: "Sarvam", start: 52 },
  { text: "AI", start: 64 },
  { text: "hiring", start: 74 },
  { text: "screener.", start: 86 },
  { text: "Aapke", start: 112 },
  { text: "resume", start: 122 },
  { text: "ke", start: 134 },
  { text: "hisaab", start: 142 },
  { text: "se,", start: 154 },
  { text: "chaliye", start: 168 },
  { text: "do", start: 180 },
  { text: "minute", start: 188 },
  { text: "ka", start: 198 },
  { text: "quick", start: 205 },
  { text: "screening", start: 214 },
  { text: "call", start: 226 },
  { text: "shuru", start: 234 },
  { text: "karte", start: 244 },
  { text: "hain.", start: 252 },
];

const METRICS = [
  { label: "DOC AI", value: "1410ms", highlight: false },
  { label: "SAARAS v4", value: "395ms", highlight: false },
  { label: "PRISM", value: "150ms", highlight: true },
  { label: "105B", value: "347ms", highlight: false },
  { label: "BULBUL", value: "1158ms", highlight: false },
];

const Scene3RealVoice: React.FC = () => {
  const frame = useCurrentFrame();
  const barCount = 32;
  const currentAmp = INTRO_WAVEFORM[Math.min(frame, INTRO_WAVEFORM.length - 1)] ?? 0.05;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "52px 72px",
        justifyContent: "space-between",
      }}
    >
      <Audio src={staticFile("parakh-intro.wav")} />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="SOUND ON · BULBUL v4-FLASH" accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          5/5 APIs VERIFIED LIVE
        </span>
      </div>

      {/* Word-by-word Hinglish reveal synced to real WAV */}
      <div
        style={{
          fontFamily: SERIF,
          fontSize: 66,
          fontWeight: 700,
          lineHeight: 1.24,
          color: INK,
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 18px",
        }}
      >
        {INTRO_WORDS.map((w, idx) => {
          const spoken = frame >= w.start;
          const active =
            frame >= w.start &&
            (idx === INTRO_WORDS.length - 1 || frame < INTRO_WORDS[idx + 1].start);
          return (
            <span
              key={`${w.text}-${idx}`}
              style={{
                color: active ? SAFFRON : spoken ? INK : "#CFC9BE",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>

      {/* Real-Audio Driven Waveform + Mobile-Safe Verified Latency Tiles */}
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <div
          style={{
            height: 118,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            padding: "0 24px",
            borderRadius: 18,
            backgroundColor: "#FFFFFF",
            border: `2px solid ${BORDER}`,
          }}
        >
          {Array.from({ length: barCount }).map((_, i) => {
            const sampleIdx = Math.max(
              0,
              Math.min(INTRO_WAVEFORM.length - 1, frame - Math.floor(barCount / 2) + i),
            );
            const sample = INTRO_WAVEFORM[sampleIdx] ?? 0.05;
            const centerWeight = 1 - Math.abs(i - barCount / 2) / (barCount * 0.65);
            const h = Math.max(
              14,
              Math.round((sample * 0.75 + currentAmp * 0.25) * centerWeight * 94),
            );
            const isCenter = Math.abs(i - barCount / 2) < 4;
            return (
              <div
                key={i}
                style={{
                  width: 18,
                  height: h,
                  borderRadius: 9,
                  backgroundColor: isCenter ? SAFFRON : INK,
                  opacity: isCenter ? 1 : 0.82,
                }}
              />
            );
          })}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: 16,
          }}
        >
          {METRICS.map((m) => (
            <div
              key={m.label}
              style={{
                backgroundColor: m.highlight ? SAFFRON : INK,
                borderRadius: 16,
                padding: "16px 20px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 34,
                  fontWeight: 700,
                  color: m.highlight ? "#FFF1E6" : "#B8B2AA",
                  lineHeight: 1.1,
                }}
              >
                {m.label}
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 48,
                  fontWeight: 800,
                  color: "#FFFFFF",
                  lineHeight: 1.15,
                }}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const ZOOM_STEPS = [
  {
    pill: "STEP 1 / 3 · INTAKE",
    title: "JD & Roster",
    bullets: ["Paste custom JD → 105B criteria", "Sarvam Doc AI parses PDFs", "true / false / unknown policy"],
    left: -95,
    top: -315,
  },
  {
    pill: "STEP 2 / 3 · VOICE CALL",
    title: "Live Screen",
    bullets: ["Browser Auto-VAD + Barge-in", "Saaras v4 + Bulbul v4-flash", "44ms Prism Stage 1 → 2 gate"],
    left: -620,
    top: -315,
  },
  {
    pill: "STEP 3 / 3 · VERDICT",
    title: "Scorecard",
    bullets: ["Prism calibrated confidence", "105B verbatim transcript quotes", "Deterministic CSV shortlist"],
    left: -1200,
    top: -315,
  },
];

const Scene4Blueprint: React.FC = () => {
  const frame = useCurrentFrame();
  const isOverview = frame < 39;

  if (isOverview) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: PAPER,
          padding: "48px 72px",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Pill label="DAY 1 BLUEPRINT · 3-COLUMN STUDIO" />
          <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
            HINGLISH · EN · HI · TA · KN
          </span>
        </div>

        <div
          style={{
            flex: 1,
            marginTop: 28,
            borderRadius: 20,
            overflow: "hidden",
            border: `2.5px solid ${INK}`,
            backgroundColor: PAPER,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Img
            src={staticFile("blueprint.jpg")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />
        </div>
      </AbsoluteFill>
    );
  }

  const zoomFrame = frame - 39;
  const stepIdx = Math.min(2, Math.floor(zoomFrame / 32));
  const step = ZOOM_STEPS[stepIdx];
  const localFrame = zoomFrame - stepIdx * 32;
  const op = interpolate(localFrame, [0, 6], [0.4, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "48px 72px",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label={step.pill} accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          1.7x SINGLE-COLUMN FOCUS
        </span>
      </div>

      <div
        style={{
          flex: 1,
          marginTop: 28,
          display: "flex",
          gap: 48,
          alignItems: "stretch",
          opacity: op,
        }}
      >
        {/* 1.7x cropped single-column UI zoom (2048x1152 inside 860x820 frame) */}
        <div
          style={{
            width: 860,
            position: "relative",
            overflow: "hidden",
            borderRadius: 20,
            border: `3px solid ${INK}`,
            backgroundColor: PAPER,
            flexShrink: 0,
          }}
        >
          <Img
            src={staticFile("blueprint.jpg")}
            style={{
              position: "absolute",
              width: 2048,
              height: 1152,
              left: step.left,
              top: step.top,
              maxWidth: "none",
            }}
          />
        </div>

        {/* High-contrast mobile-readable column callout */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 32,
          }}
        >
          <div
            style={{
              fontFamily: SERIF,
              fontSize: 92,
              fontWeight: 700,
              color: INK,
              lineHeight: 1.05,
            }}
          >
            {step.title}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {step.bullets.map((b) => (
              <div
                key={b}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 18,
                  fontFamily: SANS,
                  fontSize: 42,
                  fontWeight: 600,
                  color: INK,
                  lineHeight: 1.25,
                }}
              >
                <span style={{ color: SAFFRON, fontWeight: 800 }}>▸</span>
                <span>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Scene5Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        padding: "60px 80px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 36, fontWeight: 700, color: SAFFRON }}>
        DAY 1 OF 5 · PUBLIC BUILD
      </div>

      <div>
        <div
          style={{
            fontFamily: SERIF,
            fontSize: 136,
            fontWeight: 700,
            color: PAPER,
            lineHeight: 1.05,
          }}
        >
          Parakh (परख)
        </div>
        <div
          style={{
            fontFamily: SANS,
            fontSize: 48,
            fontWeight: 500,
            color: "#E4E1DC",
            marginTop: 28,
            lineHeight: 1.3,
          }}
        >
          Day 2 tomorrow: Sarvam Document AI PDF parser + deterministic policy engine.
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <Pill label="#SarvamYearEndHackathon" accent />
        <Pill label="@SarvamAI" dark />
        <Pill label="@SarvamForDevs" dark />
      </div>
    </AbsoluteFill>
  );
};

export const ParakhDay1Teaser: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      <Sequence from={0} durationInFrames={90}>
        <Scene1Hook />
      </Sequence>
      <Sequence from={90} durationInFrames={85}>
        <Scene2Reveal />
      </Sequence>
      <Sequence from={175} durationInFrames={270}>
        <Scene3RealVoice />
      </Sequence>
      <Sequence from={445} durationInFrames={135}>
        <Scene4Blueprint />
      </Sequence>
      <Sequence from={580} durationInFrames={65}>
        <Scene5Outro />
      </Sequence>
    </AbsoluteFill>
  );
};
