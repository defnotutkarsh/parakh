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
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as loadPlusJakartaSans } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNotoSansDevanagari } from "@remotion/google-fonts/NotoSansDevanagari";
import { ASHA_WAVEFORM } from "./waveformData";

const { fontFamily: SERIF } = loadNewsreader("normal", {
  weights: ["500", "600", "700"],
  subsets: ["latin"],
});
const { fontFamily: SANS } = loadPlusJakartaSans("normal", {
  weights: ["500", "600", "700"],
  subsets: ["latin"],
});
const { fontFamily: MONO } = loadJetBrainsMono("normal", {
  weights: ["500", "700"],
  subsets: ["latin"],
});
const { fontFamily: DEVANAGARI } = loadNotoSansDevanagari("normal", {
  weights: ["500", "700"],
  subsets: ["devanagari", "latin"],
});

const PAPER = "#FAF8F5";
const INK = "#141413";
const MUTED = "#5C574F";
const SAFFRON = "#E85D04";
const SAFFRON_SOFT = "#FFF1E6";
const BORDER = "#E6E1D8";

const Pill: React.FC<{
  label: string;
  accent?: boolean;
  dark?: boolean;
}> = ({ label, accent, dark }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 12,
      padding: "10px 24px",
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
          ? "1.5px solid rgba(255,255,255,0.22)"
          : "1.5px solid #F5D0B5",
    }}
  >
    {label}
  </span>
);

const MetricTile: React.FC<{
  label: string;
  value: string;
  highlight?: boolean;
}> = ({ label, value, highlight }) => (
  <div
    style={{
      backgroundColor: highlight ? SAFFRON : INK,
      borderRadius: 16,
      padding: "14px 20px",
      display: "flex",
      flexDirection: "column",
      gap: 4,
      flex: 1,
    }}
  >
    <span
      style={{
        fontFamily: MONO,
        fontSize: 34,
        fontWeight: 700,
        color: highlight ? "#FFF1E6" : "#B8B2AA",
        lineHeight: 1.1,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
    <span
      style={{
        fontFamily: MONO,
        fontSize: 46,
        fontWeight: 700,
        color: "#FFFFFF",
        lineHeight: 1.15,
        whiteSpace: "nowrap",
      }}
    >
      {value}
    </span>
  </div>
);

// Exact measured phrase timestamps for 06-ritu-hi-warm.mp3 (starts at frame 6)
const ASHA_PHRASES = [
  { text: "Hello Aarav,", start: 0, end: 25 },
  { text: "main Asha bol rahi hoon hiring team se.", start: 25, end: 90 },
  { text: "Aapne Inside Sales role ke liye apply kiya tha?", start: 90, end: 174 },
  { text: "Abhi do minute baat ho sakti hai?", start: 174, end: 235 },
];

const AUDIO_OFFSET = 6;

const Scene1LiveVoice: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const audioFrame = Math.max(0, frame - AUDIO_OFFSET);
  const currentAmp =
    frame >= AUDIO_OFFSET
      ? (ASHA_WAVEFORM[Math.min(audioFrame, ASHA_WAVEFORM.length - 1)] ?? 0.04)
      : 0.04;
  const enter = spring({ frame, fps, config: { damping: 20 } });
  const cardY = interpolate(enter, [0, 1], [18, 0]);
  const barCount = 24;

  // Progress through the 227-frame audio clip for subtle live playhead sweep
  const playheadPct = interpolate(audioFrame, [0, 227], [4, 96], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "40px 64px",
        justifyContent: "space-between",
      }}
    >
      <Sequence from={AUDIO_OFFSET}>
        <Audio src={staticFile("asha-opener.mp3")} />
      </Sequence>

      {/* Top HUD */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="● LIVE BULBUL v4 CALL" accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          PARAKH · DAY 1 BUILD
        </span>
      </div>

      {/* Main Split: Left = 1.65x Zoomed Real UI Col 2, Right = Live Voice Caption + Waveform */}
      <div
        style={{
          flex: 1,
          marginTop: 28,
          display: "flex",
          gap: 44,
          alignItems: "stretch",
          transform: `translateY(${cardY}px)`,
        }}
      >
        {/* Exact 1.65x single-column crop of Col 2 (02 / LIVE VOICE SCREEN) from 2880x1800 UI */}
        <div
          style={{
            width: 990,
            position: "relative",
            overflow: "hidden",
            borderRadius: 20,
            border: `2.5px solid ${INK}`,
            backgroundColor: PAPER,
            boxShadow: "0 18px 44px rgba(20,20,19,0.08)",
            flexShrink: 0,
          }}
        >
          <Img
            src={staticFile("day1-ui-1440.png")}
            style={{
              position: "absolute",
              width: 2380,
              height: 1488,
              left: -792,
              top: -93,
              maxWidth: "none",
            }}
          />
          {/* Live saffron audio progress indicator aligned dead-on Col 2 timeline (y=539 -> top=350) */}
          <div
            style={{
              position: "absolute",
              left: 46,
              right: 46,
              top: 350,
              height: 5,
              borderRadius: 999,
              backgroundColor: "rgba(232,93,4,0.16)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${playheadPct}%`,
                height: "100%",
                backgroundColor: SAFFRON,
              }}
            />
          </div>
        </div>

        {/* Right Editorial Voice Column */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 34,
                fontWeight: 700,
                color: SAFFRON,
              }}
            >
              REAL HINGLISH VOICE
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {ASHA_PHRASES.map((p, idx) => {
                const active = audioFrame >= p.start && audioFrame < p.end;
                const spoken = audioFrame >= p.end;
                return (
                  <div
                    key={idx}
                    style={{
                      fontFamily: SERIF,
                      fontSize: 46,
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: active ? SAFFRON : spoken ? INK : "#C5BFB4",
                    }}
                  >
                    {p.text}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real-amplitude waveform driven by 06-ritu-hi-warm.mp3 */}
          <div
            style={{
              height: 108,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              padding: "0 20px",
              borderRadius: 16,
              backgroundColor: "#FFFFFF",
              border: `2px solid ${BORDER}`,
            }}
          >
            {Array.from({ length: barCount }).map((_, i) => {
              const sampleIdx = Math.max(
                0,
                Math.min(ASHA_WAVEFORM.length - 1, audioFrame - Math.floor(barCount / 2) + i),
              );
              const sample = frame >= AUDIO_OFFSET ? (ASHA_WAVEFORM[sampleIdx] ?? 0.04) : 0.04;
              const centerWeight = 1 - Math.abs(i - barCount / 2) / (barCount * 0.65);
              const h = Math.max(
                14,
                Math.round((sample * 0.78 + currentAmp * 0.22) * centerWeight * 86),
              );
              const isCenter = Math.abs(i - barCount / 2) < 4;
              return (
                <div
                  key={i}
                  style={{
                    width: 16,
                    height: h,
                    borderRadius: 8,
                    backgroundColor: isCenter ? SAFFRON : INK,
                    opacity: isCenter ? 1 : 0.8,
                  }}
                />
              );
            })}
          </div>

          {/* Live latency tiles (>=42px) */}
          <div style={{ display: "flex", gap: 16 }}>
            <MetricTile label="PRISM" value="150ms" highlight />
            <MetricTile label="105B" value="347ms" />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Scene2Col1Intake: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = interpolate(frame, [0, 8], [0.25, 1], { extrapolateRight: "clamp" });
  const slideX = interpolate(spring({ frame, fps, config: { damping: 20 } }), [0, 1], [-24, 0]);
  // Gentle vertical pan from Role Brief/Criteria down to PDF Drop + Roster (stops cleanly above bottom-left badge)
  const panTop = interpolate(frame, [10, 68], [-93, -445], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "40px 64px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="01 / ROLE BRIEF & ROSTER" accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          1.65x REAL UI
        </span>
      </div>

      <div
        style={{
          flex: 1,
          marginTop: 28,
          display: "flex",
          gap: 52,
          alignItems: "stretch",
        }}
      >
        {/* Exact 1.65x crop of Col 1 (width 958/2880 * 2380 = 792px) */}
        <div
          style={{
            width: 792,
            position: "relative",
            overflow: "hidden",
            borderRadius: 20,
            border: `2.5px solid ${INK}`,
            backgroundColor: PAPER,
            boxShadow: "0 18px 44px rgba(20,20,19,0.08)",
            flexShrink: 0,
            transform: `translateX(${slideX}px)`,
          }}
        >
          <Img
            src={staticFile("day1-ui-1440.png")}
            style={{
              position: "absolute",
              width: 2380,
              height: 1488,
              left: 0,
              top: panTop,
              maxWidth: "none",
            }}
          />
        </div>

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            paddingTop: 24,
            paddingBottom: 8,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
            <div
              style={{
                fontFamily: SERIF,
                fontSize: 90,
                fontWeight: 700,
                color: INK,
                lineHeight: 1.05,
              }}
            >
              No silent ATS rejects.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              {[
                "Paste any JD → 105B builds criteria",
                "Sarvam Document AI parses messy PDFs",
                "Missing facts become live voice probes",
              ].map((b) => (
                <div
                  key={b}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 16,
                    fontFamily: SANS,
                    fontSize: 40,
                    fontWeight: 600,
                    color: INK,
                    lineHeight: 1.25,
                  }}
                >
                  <span style={{ color: SAFFRON, fontWeight: 700 }}>▸</span>
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 18 }}>
            <MetricTile label="DOC AI" value="1410ms" highlight />
            <MetricTile label="105B" value="347ms" />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Scene3Col3Dossier: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = interpolate(frame, [0, 8], [0.25, 1], { extrapolateRight: "clamp" });
  const slideX = interpolate(spring({ frame, fps, config: { damping: 20 } }), [0, 1], [24, 0]);
  // Keep Verdict, Prism bars, and Verbatim Evidence 100% framed with subtle vertical motion
  const panTop = interpolate(frame, [10, 68], [-98, -165], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "40px 64px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="03 / PRISM DOSSIER" accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          1.8x REAL UI
        </span>
      </div>

      <div
        style={{
          flex: 1,
          marginTop: 28,
          display: "flex",
          gap: 52,
          alignItems: "stretch",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            paddingTop: 24,
            paddingBottom: 8,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
            <div
              style={{
                fontFamily: SERIF,
                fontSize: 90,
                fontWeight: 700,
                color: INK,
                lineHeight: 1.05,
              }}
            >
              Auditable verdicts.
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              {[
                "Prism calibrated role & comm scores",
                "105B verbatim call evidence quotes",
                "Deterministic policy + CSV shortlist",
              ].map((b) => (
                <div
                  key={b}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 16,
                    fontFamily: SANS,
                    fontSize: 40,
                    fontWeight: 600,
                    color: INK,
                    lineHeight: 1.25,
                  }}
                >
                  <span style={{ color: SAFFRON, fontWeight: 700 }}>▸</span>
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 18 }}>
            <MetricTile label="PRISM" value="150ms" highlight />
            <MetricTile label="SAARAS v4" value="395ms" />
          </div>
        </div>

        {/* Exact 1.8x crop of Col 3 (721/2880 * 2600 = 651px wide, starts at x = 2159/2880 * 2600 = 1949px) */}
        <div
          style={{
            width: 652,
            position: "relative",
            overflow: "hidden",
            borderRadius: 20,
            border: `2.5px solid ${INK}`,
            backgroundColor: PAPER,
            boxShadow: "0 18px 44px rgba(20,20,19,0.08)",
            flexShrink: 0,
            transform: `translateX(${slideX}px)`,
          }}
        >
          <Img
            src={staticFile("day1-ui-1440.png")}
            style={{
              position: "absolute",
              width: 2600,
              height: 1625,
              left: -1948,
              top: panTop,
              maxWidth: "none",
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const CAMPAIGN_ROWS = [
  {
    name: "Neha Patel",
    meta: "Connected · 2m 14s",
    status: "● Shortlisted",
    color: "#15803D",
    bg: "#ECFDF5",
    border: "#BBF7D0",
  },
  {
    name: "Aarav Sharma",
    meta: "Connected · 1m 48s",
    status: "● Needs Probe",
    color: "#C2410C",
    bg: "#FFF1E6",
    border: "#F5D0B5",
  },
  {
    name: "Vikram Singh",
    meta: "Queued · Next up",
    status: "● Pending",
    color: "#5C574F",
    bg: "#F3F0EA",
    border: "#DDD7CC",
  },
];

const Scene4CampaignBatch: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = interpolate(frame, [0, 8], [0.25, 1], { extrapolateRight: "clamp" });
  const prog = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 20 } });
  const connected = Math.round(interpolate(prog, [0, 1], [12, 18]));
  const shortlisted = Math.round(interpolate(prog, [0, 1], [4, 7]));
  const needsProbe = Math.round(interpolate(prog, [0, 1], [2, 4]));
  const pct = Math.round(interpolate(prog, [0, 1], [50, 75]));

  const kpis = [
    { label: "CANDIDATES", value: "24", sub: "BATCH", highlight: false },
    { label: "CONNECTED", value: `${connected}`, sub: `${pct}%`, highlight: false },
    { label: "SHORTLISTED", value: `${shortlisted}`, sub: "READY", highlight: true },
    { label: "NEEDS PROBE", value: `${needsProbe}`, sub: "FOLLOW-UP", highlight: false },
  ];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "40px 64px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="BATCH CAMPAIGN · LIVE PROGRESS" accent />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          INSIDE SALES DRIVE
        </span>
      </div>

      <div
        style={{
          fontFamily: SERIF,
          fontSize: 86,
          fontWeight: 700,
          color: INK,
          lineHeight: 1.05,
        }}
      >
        Screen a full batch, live.
      </div>

      {/* 4 Big Mobile-Safe KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20 }}>
        {kpis.map((k) => (
          <div
            key={k.label}
            style={{
              backgroundColor: k.highlight ? SAFFRON : INK,
              borderRadius: 18,
              padding: "18px 24px",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <span
              style={{
                fontFamily: MONO,
                fontSize: 34,
                fontWeight: 700,
                color: k.highlight ? "#FFF1E6" : "#B8B2AA",
                lineHeight: 1.1,
                whiteSpace: "nowrap",
              }}
            >
              {k.label}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 58,
                  fontWeight: 700,
                  color: "#FFFFFF",
                  lineHeight: 1.1,
                }}
              >
                {k.value}
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 34,
                  fontWeight: 700,
                  color: k.highlight ? "#FFF1E6" : SAFFRON,
                }}
              >
                {k.sub}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Animated Progress Track */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: MONO,
            fontSize: 34,
            fontWeight: 700,
            color: INK,
          }}
        >
          <span>CALLS CONNECTED</span>
          <span style={{ color: SAFFRON }}>
            {connected} / 24 · {pct}%
          </span>
        </div>
        <div
          style={{
            height: 22,
            borderRadius: 999,
            backgroundColor: BORDER,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              backgroundColor: SAFFRON,
              borderRadius: 999,
            }}
          />
        </div>
      </div>

      {/* Live Roster Rows matching the real UI */}
      <div
        style={{
          backgroundColor: "#FFFFFF",
          borderRadius: 18,
          border: `2.5px solid ${INK}`,
          overflow: "hidden",
          boxShadow: "0 14px 36px rgba(20,20,19,0.06)",
        }}
      >
        {CAMPAIGN_ROWS.map((r, idx) => (
          <div
            key={r.name}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "20px 30px",
              borderBottom: idx < CAMPAIGN_ROWS.length - 1 ? `1.5px solid ${BORDER}` : "none",
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 28 }}>
              <span
                style={{
                  fontFamily: SERIF,
                  fontSize: 40,
                  fontWeight: 700,
                  color: INK,
                }}
              >
                {r.name}
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 34,
                  fontWeight: 500,
                  color: MUTED,
                }}
              >
                {r.meta}
              </span>
            </div>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 34,
                fontWeight: 700,
                color: r.color,
                backgroundColor: r.bg,
                border: `1.5px solid ${r.border}`,
                padding: "8px 22px",
                borderRadius: 999,
                whiteSpace: "nowrap",
              }}
            >
              {r.status}
            </span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const ALL_METRICS = [
  { label: "DOC AI", value: "1410ms", highlight: false },
  { label: "SAARAS", value: "395ms", highlight: false },
  { label: "PRISM", value: "150ms", highlight: true },
  { label: "105B", value: "347ms", highlight: false },
  { label: "BULBUL", value: "1158ms", highlight: false },
];

const Scene4FullStudio: React.FC = () => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [0, 8], [0.25, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "36px 64px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label="5 SARVAM APIs · 100% ON VERCEL" />
        <span style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, color: MUTED }}>
          HINGLISH · EN · HI · TA · KN
        </span>
      </div>

      {/* Full UI frame with objectFit:"contain" — ZERO cropped edges */}
      <div
        style={{
          flex: 1,
          marginTop: 22,
          marginBottom: 22,
          borderRadius: 18,
          overflow: "hidden",
          border: `2.5px solid ${INK}`,
          backgroundColor: PAPER,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 16px 40px rgba(20,20,19,0.08)",
        }}
      >
        <Img
          src={staticFile("day1-ui-1440.png")}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
          }}
        />
      </div>

      {/* Verified Day 1 RTT Strip (all >=46px values) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16 }}>
        {ALL_METRICS.map((m) => (
          <MetricTile key={m.label} label={m.label} value={m.value} highlight={m.highlight} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Scene5Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [0, 8], [0.2, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        padding: "56px 76px",
        justifyContent: "space-between",
        opacity: op,
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 36, fontWeight: 700, color: SAFFRON }}>
        DAY 1 OF 5 · PUBLIC BUILD (MIT)
      </div>

      <div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 36 }}>
          <span
            style={{
              fontFamily: SERIF,
              fontSize: 156,
              fontWeight: 700,
              color: PAPER,
              lineHeight: 1.0,
              letterSpacing: "-0.02em",
            }}
          >
            Parakh
          </span>
          <span
            style={{
              fontFamily: DEVANAGARI,
              fontSize: 88,
              fontWeight: 700,
              color: SAFFRON,
            }}
          >
            परख
          </span>
        </div>
        <div
          style={{
            fontFamily: SANS,
            fontSize: 44,
            fontWeight: 500,
            color: "#E4E1DC",
            marginTop: 22,
          }}
        >
          Voice-first hiring discernment for Bharat.
        </div>
        <div
          style={{
            fontFamily: MONO,
            fontSize: 40,
            fontWeight: 700,
            color: "#FFFFFF",
            marginTop: 18,
          }}
        >
          github.com/defnotutkarsh/parakh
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
      {/* Soft warm lo-fi bed: ducked under Ritu (0-7.7s), gently rises for UI tour (8-19s), smooth fade-out */}
      <Audio
        src={staticFile("bgm-warm.mp3")}
        volume={(f) => {
          if (f < 12) return interpolate(f, [0, 12], [0.02, 0.14], { extrapolateRight: "clamp" });
          if (f < 230) return 0.14;
          if (f < 252) return interpolate(f, [230, 252], [0.14, 0.38], { extrapolateRight: "clamp" });
          if (f < 560) return 0.38;
          return interpolate(f, [560, 600], [0.38, 0.0], { extrapolateRight: "clamp" });
        }}
      />
      <Sequence from={0} durationInFrames={240}>
        <Scene1LiveVoice />
      </Sequence>
      <Sequence from={240} durationInFrames={75}>
        <Scene2Col1Intake />
      </Sequence>
      <Sequence from={315} durationInFrames={75}>
        <Scene3Col3Dossier />
      </Sequence>
      <Sequence from={390} durationInFrames={75}>
        <Scene4CampaignBatch />
      </Sequence>
      <Sequence from={465} durationInFrames={75}>
        <Scene4FullStudio />
      </Sequence>
      <Sequence from={540} durationInFrames={60}>
        <Scene5Outro />
      </Sequence>
    </AbsoluteFill>
  );
};
