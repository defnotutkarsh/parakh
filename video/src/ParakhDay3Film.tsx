import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as loadPlusJakartaSans } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNotoSansDevanagari } from "@remotion/google-fonts/NotoSansDevanagari";
import {
  ASHA_HINGLISH_LINES,
  ASHA_SCENE4B_ENVELOPE,
  FILM_AUDIO,
  FILM_SCENES,
  FILM_SCENE_MAP,
  FILM_SFX_CUES,
  FILM_TOTAL_FRAMES,
} from "./day3FilmTimeline";

const { fontFamily: SERIF } = loadNewsreader("normal", {
  weights: ["500", "600", "700"],
  subsets: ["latin"],
});
const { fontFamily: SANS } = loadPlusJakartaSans("normal", {
  weights: ["500", "600", "700", "800"],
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

const INDIC_FONT_STACK = `${DEVANAGARI}, "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Bengali", "Noto Sans Kannada", "Noto Sans Gujarati", "Noto Sans Malayalam", "Noto Sans Gurmukhi", "Noto Sans Oriya", ${SANS}, sans-serif`;

// Upgraded Parakh editorial palette (verbatim from live site)
const PARCHMENT = "#FAF7F2";
const STAGE_STONE = "#EFEAE1";
const CARD_WHITE = "#FFFFFF";
const STONE_BORDER = "#E7E1D8";
const ESPRESSO = "#1C1917";
const TABLE_DARK = "#161412";
const MUTED_STONE = "#6B655D";
const TERRACOTTA = "#C2522C";
const TERRACOTTA_LIGHT = "#DC724A";
const AMBER_SOFT = "#FEF6E6";
const AMBER_TEXT = "#B45309";
const SAGE = "#1F6E4A";

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.22, 1);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const fadeInOut = (
  frame: number,
  duration: number,
  fadeIn = 14,
  fadeOut = 14,
): number => {
  const inOp = fadeIn > 0 ? clamp01(frame / fadeIn) : 1;
  const outOp = fadeOut > 0 ? clamp01((duration - frame) / fadeOut) : 1;
  return Math.min(inOp, outOp);
};

// ---------------------------------------------------------------------------
// Shared Editorial Primitives
// ---------------------------------------------------------------------------

const ParakhMarkSvg: React.FC<{ size?: number }> = ({ size = 84 }) => (
  <svg width={size} height={size} viewBox="0 0 88 88" fill="none">
    <defs>
      <linearGradient id="parakhMarkGrad" x1="0" y1="0" x2="88" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#D26139" />
        <stop offset="100%" stopColor="#A9401E" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="84" height="84" rx="22" fill="url(#parakhMarkGrad)" />
    <rect x="22" y="36" width="6.5" height="16" rx="3.25" fill="#FAF7F2" opacity="0.88" />
    <rect x="33" y="24" width="6.5" height="40" rx="3.25" fill="#FAF7F2" />
    <rect x="44" y="31" width="6.5" height="26" rx="3.25" fill="#FAF7F2" opacity="0.95" />
    <rect x="55" y="21" width="6.5" height="46" rx="3.25" fill="#FAF7F2" />
    <rect x="66" y="35" width="6.5" height="18" rx="3.25" fill="#FAF7F2" opacity="0.88" />
  </svg>
);

const MacCursorSvg: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg width={size} height={Math.round(size * 1.25)} viewBox="0 0 28 35" fill="none">
    <path
      d="M3 2.5L23.5 18.8L14.2 19.8L18.8 29.8L14.6 31.7L10.1 21.7L3 27.6V2.5Z"
      fill="#1C1917"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Organic hand-drawn terracotta pen ellipse inspired by Red Pen.
 * Draws smoothly from progress 0 -> 1.
 */
const HandDrawnPenEllipse: React.FC<{
  width: number | string;
  height: number | string;
  progress: number;
  strokeWidth?: number;
  color?: string;
}> = ({ width, height, progress, strokeWidth = 5, color = TERRACOTTA }) => {
  const p = clamp01(progress);
  const pathLen = 1000;
  const dashOffset = pathLen * (1 - p);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 420 120"
      preserveAspectRatio="none"
      fill="none"
      style={{ overflow: "visible", pointerEvents: "none" }}
    >
      <path
        d="M 195 10 C 315 6, 412 24, 412 60 C 412 96, 318 112, 206 112 C 92 112, 8 94, 8 60 C 8 26, 102 12, 232 14"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={pathLen}
        strokeDasharray={pathLen}
        strokeDashoffset={dashOffset}
        opacity={p > 0.01 ? 0.94 : 0}
      />
    </svg>
  );
};

/**
 * Aspect-locked 16:10 UI camera stage.
 * Guarantees pixel-perfect alignment between screenshot and percentage overlays
 * at any zoom or pan in both 16:9 and 9:16.
 */
const EditorialUiStage: React.FC<{
  src: string;
  zoom: number;
  focusX: number; // % of image width (0..100) to center in viewport
  focusY: number; // % of image height (0..100) to center in viewport
  viewportWidth: number;
  viewportHeight: number;
  borderRadius?: number;
  children?: React.ReactNode;
}> = ({
  src,
  zoom,
  focusX,
  focusY,
  viewportWidth,
  viewportHeight,
  borderRadius = 20,
  children,
}) => {
  // Base 16:10 image dimensions sized to cleanly cover the viewport width or height
  const baseW = Math.max(viewportWidth, viewportHeight * 1.6);
  const baseH = baseW / 1.6;
  const scaledW = baseW * zoom;
  const scaledH = baseH * zoom;

  // Position image so (focusX%, focusY%) maps to viewport center, clamped softly to image bounds
  const rawLeft = viewportWidth / 2 - (focusX / 100) * scaledW;
  const rawTop = viewportHeight / 2 - (focusY / 100) * scaledH;
  const minLeft = viewportWidth - scaledW;
  const minTop = viewportHeight - scaledH;
  const left = Math.max(minLeft, Math.min(0, rawLeft));
  const top = Math.max(minTop, Math.min(0, rawTop));

  return (
    <div
      style={{
        width: viewportWidth,
        height: viewportHeight,
        borderRadius,
        overflow: "hidden",
        position: "relative",
        backgroundColor: PARCHMENT,
        border: `1.5px solid rgba(28, 25, 23, 0.10)`,
        boxShadow:
          "0 34px 90px rgba(28, 25, 23, 0.14), 0 8px 24px rgba(28, 25, 23, 0.06)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left,
          top,
          width: scaledW,
          height: scaledH,
        }}
      >
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            height: "100%",
            display: "block",
          }}
        />
        {children}
      </div>
    </div>
  );
};

/**
 * Quiet editorial chapter header for 9:16 vertical stage framing.
 */
const VerticalEditorialHeader: React.FC<{
  eyebrow: string;
  headline: string;
}> = ({ eyebrow, headline }) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      gap: 10,
      padding: "0 12px",
    }}
  >
    <span
      style={{
        fontFamily: MONO,
        fontSize: 20,
        fontWeight: 700,
        color: TERRACOTTA,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
      }}
    >
      {eyebrow}
    </span>
    <span
      style={{
        fontFamily: SERIF,
        fontSize: 44,
        fontWeight: 600,
        color: ESPRESSO,
        lineHeight: 1.14,
        letterSpacing: "-0.015em",
      }}
    >
      {headline}
    </span>
  </div>
);

// ---------------------------------------------------------------------------
// Scene 1A: Macro Tactile Printed Resume Opening (0..315)
// ---------------------------------------------------------------------------

const Scene1AOpen: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene1a-open"].durationFrames; // 315

  const op = fadeInOut(frame, dur, 18, 20);

  // Slow cinematic macro camera glide down the printed cotton-paper resume
  const glideT = interpolate(frame, [0, 260], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const panY = interpolate(glideT, [0, 1], [isVertical ? 140 : 120, isVertical ? -155 : -148]);
  const zoom = interpolate(frame, [0, 315], [1.02, 1.11], {
    extrapolateRight: "clamp",
  });

  // Faint clinical ATS rule appears quietly during "Keyword filters decide in milliseconds" (f152..246)
  const atsOp = interpolate(frame, [145, 170, 245, 272], [0, 0.72, 0.72, 0.22], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Hand-drawn terracotta pen ellipse draws at global/local f252 (synced to sfx-pen-circle.mp3)
  const penProgress = interpolate(frame, [252, 278], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const glowOp = interpolate(frame, [262, 288], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: TABLE_DARK,
        opacity: op,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Subtle studio desk light wash */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 68% 28%, rgba(250,247,242,0.08) 0%, rgba(22,20,18,0.0) 60%)",
        }}
      />

      {/* 3D Tilted Macro Printed Paper Sheet */}
      <div
        style={{
          transform: isVertical
            ? `perspective(1150px) rotateX(18deg) rotateZ(-3.2deg) scale(${zoom}) translateY(${panY}px)`
            : `perspective(1320px) rotateX(24deg) rotateZ(-5.2deg) scale(${zoom}) translateY(${panY}px)`,
          transformOrigin: "50% 50%",
          width: isVertical ? 880 : 1140,
          backgroundColor: "#F5F0E6",
          borderRadius: 6,
          padding: isVertical ? "68px 64px 96px" : "76px 88px 110px",
          boxShadow:
            "0 48px 120px rgba(0,0,0,0.72), 0 12px 32px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.6)",
          position: "relative",
        }}
      >
        {/* Subtle fine paper grain texture */}
        <svg
          width="100%"
          height="100%"
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.055,
            pointerEvents: "none",
          }}
        >
          <filter id="paperGrain">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#paperGrain)" />
        </svg>

        {/* Warm directional desk light sheen across paper */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(125deg, rgba(255,252,245,0.35) 0%, rgba(245,240,230,0) 48%, rgba(28,25,23,0.10) 100%)",
            pointerEvents: "none",
          }}
        />

        {/* Printed Resume Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            borderBottom: "1.5px solid rgba(28,25,23,0.22)",
            paddingBottom: 22,
            position: "relative",
          }}
        >
          <div
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 30 : 34,
              fontWeight: 700,
              color: "#1F1D1A",
              letterSpacing: "0.08em",
            }}
          >
            VIKRAM SINGH
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 20 : 22,
              fontWeight: 500,
              color: "#6B655D",
              letterSpacing: "0.06em",
            }}
          >
            BENGALURU · FRESHER
          </div>
        </div>

        {/* Printed Resume Body */}
        <div
          style={{
            marginTop: 42,
            display: "flex",
            flexDirection: "column",
            gap: 34,
            position: "relative",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 18,
                fontWeight: 700,
                color: "#8A8277",
                letterSpacing: "0.14em",
              }}
            >
              EXPERIENCE
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
              }}
            >
              <span
                style={{
                  fontFamily: SERIF,
                  fontSize: isVertical ? 40 : 46,
                  fontWeight: 600,
                  color: "#1C1917",
                }}
              >
                Campus Outreach Intern
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: isVertical ? 22 : 24,
                  fontWeight: 500,
                  color: "#6B655D",
                }}
              >
                4 months
              </span>
            </div>
          </div>

          {/* Faint clinical ATS filter line */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 20px",
              borderRadius: 6,
              backgroundColor: "rgba(28,25,23,0.045)",
              border: "1px dashed rgba(28,25,23,0.18)",
              opacity: atsOp,
            }}
          >
            <span
              style={{
                fontFamily: MONO,
                fontSize: isVertical ? 19 : 21,
                fontWeight: 500,
                color: "#6B655D",
              }}
            >
              ATS keyword rule: 1+ yr outbound sales
            </span>
            <span
              style={{
                fontFamily: MONO,
                fontSize: isVertical ? 18 : 20,
                fontWeight: 700,
                color: "#8C3B2B",
                letterSpacing: "0.04em",
              }}
            >
              NOT FOUND
            </span>
          </div>

          {/* Key Human Evidence Line circled smoothly in terracotta at f252 */}
          <div
            style={{
              position: "relative",
              padding: isVertical ? "24px 26px" : "28px 32px",
              borderRadius: 12,
              backgroundColor: `rgba(194, 82, 44, ${glowOp * 0.06})`,
            }}
          >
            <div
              style={{
                fontFamily: MONO,
                fontSize: isVertical ? 22 : 29,
                fontWeight: 700,
                color: "#1C1917",
                lineHeight: 1.38,
                whiteSpace: "nowrap",
              }}
            >
              Led campus sponsor outreach · 40 sponsors closed
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: isVertical ? 17 : 21,
                fontWeight: 500,
                color: "#57524B",
                marginTop: 10,
                lineHeight: 1.4,
                whiteSpace: "nowrap",
              }}
            >
              Google Sheets tracker · handled pricing objections
            </div>

            {/* Hand-drawn terracotta pen ellipse */}
            <div
              style={{
                position: "absolute",
                left: -26,
                right: -26,
                top: -14,
                bottom: -12,
                pointerEvents: "none",
              }}
            >
              <HandDrawnPenEllipse
                width="100%"
                height="100%"
                progress={penProgress}
                strokeWidth={5.2}
                color={TERRACOTTA}
              />
            </div>
          </div>

          {/* Quiet lower resume detail for authentic depth */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(28,25,23,0.12)",
              paddingTop: 22,
              fontFamily: MONO,
              fontSize: 19,
              color: "#8A8277",
            }}
          >
            <span>LANGUAGES: HINDI · ENGLISH</span>
            <span>AVAILABLE: IMMEDIATE</span>
          </div>
        </div>
      </div>

      {/* Soft cinematic shallow-DOF top & bottom dark vignette (Red Pen macro feel) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(22,20,18,0) 42%, rgba(16,14,12,0.82) 100%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 1B: Minimalist Brand Reveal (315..381, 66f = 2.20s)
// ---------------------------------------------------------------------------

const Scene1BBrand: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene1b-brand"].durationFrames; // 66

  const op = fadeInOut(frame, dur, 12, 14);
  const markT = interpolate(frame, [0, 22], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const textT = interpolate(frame, [8, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const subT = interpolate(frame, [16, 40], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: ESPRESSO,
        alignItems: "center",
        justifyContent: "center",
        opacity: op,
      }}
    >
      {/* Whisper-soft warm terracotta ambient glow */}
      <div
        style={{
          position: "absolute",
          width: isVertical ? 760 : 960,
          height: isVertical ? 760 : 960,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(194,82,44,0.18) 0%, rgba(194,82,44,0.04) 45%, rgba(28,25,23,0) 72%)",
          transform: `scale(${0.92 + markT * 0.1})`,
        }}
      />

      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 28,
        }}
      >
        <div
          style={{
            opacity: markT,
            transform: `translateY(${(1 - markT) * 14}px) scale(${0.92 + markT * 0.08})`,
            boxShadow: "0 20px 54px rgba(194,82,44,0.34)",
            borderRadius: 24,
          }}
        >
          <ParakhMarkSvg size={isVertical ? 92 : 96} />
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: isVertical ? 20 : 26,
            opacity: textT,
            transform: `translateY(${(1 - textT) * 12}px)`,
          }}
        >
          <span
            style={{
              fontFamily: SERIF,
              fontSize: isVertical ? 96 : 114,
              fontWeight: 600,
              color: PARCHMENT,
              letterSpacing: "-0.02em",
              lineHeight: 1.0,
            }}
          >
            Parakh
          </span>
          <span
            style={{
              fontFamily: DEVANAGARI,
              fontSize: isVertical ? 58 : 66,
              fontWeight: 600,
              color: TERRACOTTA_LIGHT,
              lineHeight: 1.0,
            }}
          >
            परख
          </span>
        </div>

        <div
          style={{
            width: 56 * subT,
            height: 2,
            backgroundColor: TERRACOTTA,
            opacity: subT * 0.85,
          }}
        />

        <div
          style={{
            fontFamily: SANS,
            fontSize: isVertical ? 28 : 30,
            fontWeight: 500,
            color: "#B8AFA4",
            letterSpacing: "0.06em",
            opacity: subT,
            transform: `translateY(${(1 - subT) * 8}px)`,
          }}
        >
          Fair-chance voice hiring
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2: Calm Three-Minute Voice Conversation (381..681, film-01-landing.png)
// ---------------------------------------------------------------------------

const Scene2HeroLanding: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene2-hero"].durationFrames; // 300

  const op = fadeInOut(frame, dur, 14, 16);

  // 3 smooth camera movements:
  // 0..100: Left headline ("Every applicant deserves a real conversation...")
  // 100..210: Glide right to Traditional Keyword ATS vs Parakh Fair-Chance Screen cards
  // 210..299: Pull back gently as cursor glides to Open Recruiter Workspace (34.0%, 63.0%) & clicks @ f268
  const phase1 = interpolate(frame, [95, 145], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const phase2 = interpolate(frame, [210, 254], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });

  const focusX = isVertical
    ? 28 + phase1 * 45 - phase2 * 39 // 28% (headline) -> 73% (ATS vs Parakh) -> 34% (Open Recruiter button)
    : 31 + phase1 * 41 - phase2 * 22; // 31% -> 72% -> 50%
  const focusY = isVertical
    ? 44 + phase1 * 4 + phase2 * 10
    : 42 + phase1 * 6 + phase2 * 2;
  const zoom = isVertical
    ? 1.12 + phase1 * 0.14 - phase2 * 0.08
    : 1.42 - phase1 * 0.04 - phase2 * 0.34;

  // Subtle macOS cursor glides to Open Recruiter Workspace (34.0%, 63.0%) during f234..264, clicks @ f268
  const cursorVisible = frame >= 230;
  const cursorMove = interpolate(frame, [234, 265], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const cursorX = interpolate(cursorMove, [0, 1], [48, 34.0]);
  const cursorY = interpolate(cursorMove, [0, 1], [75, 63.0]);
  const isClicked = frame >= 268 && frame <= 275;
  const clickRipple = interpolate(frame, [268, 286], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STAGE_STONE,
        opacity: op,
        alignItems: "center",
        justifyContent: "center",
        padding: isVertical ? "110px 40px 260px" : "46px 68px",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: isVertical ? 36 : 0,
        }}
      >
        {isVertical && (
          <div style={{ width: "100%" }}>
            <VerticalEditorialHeader
              eyebrow="01 · REAL CONVERSATION"
              headline="Replace silent paper rejection with a calm 3-minute voice call."
            />
          </div>
        )}

        <EditorialUiStage
          src="day3-film-ui/film-01-landing.png"
          zoom={zoom}
          focusX={focusX}
          focusY={focusY}
          viewportWidth={isVertical ? 1000 : 1784}
          viewportHeight={isVertical ? 1120 : 988}
          borderRadius={isVertical ? 26 : 20}
        >
          {cursorVisible && (
            <div
              style={{
                position: "absolute",
                left: `${cursorX}%`,
                top: `${cursorY}%`,
                transform: `translate(-3px, -3px) scale(${isClicked ? 0.88 : 1})`,
                opacity: interpolate(frame, [230, 240], [0, 1], { extrapolateRight: "clamp" }),
                pointerEvents: "none",
              }}
            >
              {clickRipple > 0 && clickRipple < 1 && (
                <div
                  style={{
                    position: "absolute",
                    left: -18,
                    top: -18,
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    border: `2.5px solid ${TERRACOTTA}`,
                    transform: `scale(${0.4 + clickRipple * 1.6})`,
                    opacity: 1 - clickRipple,
                  }}
                />
              )}
              <MacCursorSvg size={isVertical ? 32 : 34} />
            </div>
          )}
        </EditorialUiStage>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3: Unknown Gaps Become Live Call Plans (681..991)
// ---------------------------------------------------------------------------

const Scene3ProbeAndPlan: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene3-probe"].durationFrames; // 310

  const sceneOp = fadeInOut(frame, dur, 14, 16);

  // Crossfade from 3A (film-02-vikram-overview) to 3B (film-03-aarav-overview) around local f150..168
  const blendB = interpolate(frame, [150, 168], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });

  // 3A camera: gentle zoom onto Vikram's amber Fair-Chance banner + Resume Criteria Checklist
  const tA = interpolate(frame, [0, 155], [0, 1], {
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const zoomA = isVertical ? 1.03 + tA * 0.04 : 1.12 + tA * 0.24;
  const focusXA = isVertical ? 61.7 : 58 + tA * 4;
  const focusYA = isVertical ? 48 + tA * 14 : 48 + tA * 14;

  // 3B camera: starts focused on "? Ask on Call" (86%, 47%) then glides down to Planned Call Agenda (62%, 78%)
  const tB = interpolate(frame, [160, 295], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const zoomB = isVertical ? 1.04 : 1.32 - tB * 0.08;
  const focusXB = isVertical ? 61.7 : 64 - tB * 2;
  const focusYB = isVertical ? 48 + tB * 18 : 49 + tB * 22;

  // Hand-drawn terracotta pen ellipse circles "? Ask on Call" (86.0%, 47.0%) at local f193 (global 874)
  const penProgress = interpolate(frame, [193, 217], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STAGE_STONE,
        opacity: sceneOp,
        alignItems: "center",
        justifyContent: "center",
        padding: isVertical ? "110px 40px 260px" : "46px 68px",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: isVertical ? 36 : 0,
        }}
      >
        {isVertical && (
          <div style={{ width: "100%" }}>
            <VerticalEditorialHeader
              eyebrow="02 · NEVER AUTO-REJECT"
              headline={
                blendB < 0.5
                  ? "Missing resume details become calm voice follow-ups."
                  : "Unknown criteria automatically build a structured call agenda."
              }
            />
          </div>
        )}

        <div
          style={{
            position: "relative",
            width: isVertical ? 1000 : 1784,
            height: isVertical ? 960 : 988,
          }}
        >
          {/* Part 3A: Vikram Overview */}
          {blendB < 0.99 && (
            <div style={{ position: "absolute", inset: 0, opacity: 1 - blendB }}>
              <EditorialUiStage
                src="day3-film-ui/film-02-vikram-overview.png"
                zoom={zoomA}
                focusX={focusXA}
                focusY={focusYA}
                viewportWidth={isVertical ? 1000 : 1784}
                viewportHeight={isVertical ? 960 : 988}
                borderRadius={isVertical ? 26 : 20}
              />
            </div>
          )}

          {/* Part 3B: Aarav Overview + Terracotta Pen Circle on "? Ask on Call" */}
          {blendB > 0.01 && (
            <div style={{ position: "absolute", inset: 0, opacity: blendB }}>
              <EditorialUiStage
                src="day3-film-ui/film-03-aarav-overview.png"
                zoom={zoomB}
                focusX={focusXB}
                focusY={focusYB}
                viewportWidth={isVertical ? 1000 : 1784}
                viewportHeight={isVertical ? 960 : 988}
                borderRadius={isVertical ? 26 : 20}
              >
                {/* Exact terracotta ellipse centered on "? Ask on Call" pill (86.0%, 47.0%) */}
                <div
                  style={{
                    position: "absolute",
                    left: "80.6%",
                    top: "43.8%",
                    width: "10.8%",
                    height: "6.4%",
                    pointerEvents: "none",
                  }}
                >
                  <HandDrawnPenEllipse
                    width="100%"
                    height="100%"
                    progress={penProgress}
                    strokeWidth={8}
                    color={TERRACOTTA}
                  />
                </div>
              </EditorialUiStage>
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4A: Lead-In to Live Voice Call (991..1103)
// ---------------------------------------------------------------------------

const Scene4ALead: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene4a-lead"].durationFrames; // 112

  const op = fadeInOut(frame, dur, 14, 0); // Seamless handoff into Scene 4B (same asset!)

  // Camera glides from Start Voice Call button (52.1%, 75.9%) smoothly up to center on Asha orb (61.67%, 54.92%)
  const settleT = interpolate(frame, [52, 110], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });

  const focusX = isVertical
    ? interpolate(settleT, [0, 1], [60.5, 61.67])
    : interpolate(settleT, [0, 1], [56, 61.67]);
  const focusY = isVertical
    ? interpolate(settleT, [0, 1], [60, 56])
    : interpolate(settleT, [0, 1], [62, 54]);
  const zoom = isVertical
    ? interpolate(settleT, [0, 1], [1.24, 1.22])
    : interpolate(settleT, [0, 1], [1.28, 1.38]);

  // Subtle macOS cursor glides to Start Voice Call (52.1%, 75.9%) and clicks at f46
  const cursorMove = interpolate(frame, [10, 42], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const cursorX = interpolate(cursorMove, [0, 1], [66, 52.1]);
  const cursorY = interpolate(cursorMove, [0, 1], [84, 75.9]);
  const isClicked = frame >= 46 && frame <= 53;
  const cursorOp = interpolate(frame, [6, 16, 64, 82], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const clickRipple = interpolate(frame, [46, 66], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Orb gently wakes up after click
  const wakeGlow = interpolate(frame, [50, 110], [0, 0.45], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STAGE_STONE,
        opacity: op,
        alignItems: "center",
        justifyContent: "center",
        padding: isVertical ? "110px 40px 260px" : "46px 68px",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: isVertical ? 36 : 0,
        }}
      >
        {isVertical && (
          <div style={{ width: "100%" }}>
            <VerticalEditorialHeader
              eyebrow="03 · LIVE VOICE SCREEN"
              headline="Listen to Asha begin a real screen in Hinglish."
            />
          </div>
        )}

        <EditorialUiStage
          src="day3-film-ui/film-04-aarav-live-call.png"
          zoom={zoom}
          focusX={focusX}
          focusY={focusY}
          viewportWidth={isVertical ? 1000 : 1784}
          viewportHeight={isVertical ? 820 : 988}
          borderRadius={isVertical ? 26 : 20}
        >
          {/* Subtle waking halo around Asha orb (61.67%, 54.92%) */}
          {wakeGlow > 0.01 && (
            <div
              style={{
                position: "absolute",
                left: "61.67%",
                top: "54.92%",
                width: "11.2%",
                height: "17.9%",
                transform: `translate(-50%, -50%) scale(${1.02 + wakeGlow * 0.25})`,
                borderRadius: "50%",
                border: `2px solid rgba(194, 82, 44, ${wakeGlow * 0.55})`,
                boxShadow: `0 0 36px rgba(194, 82, 44, ${wakeGlow * 0.35})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Subtle cursor clicking Start Voice Call */}
          {cursorOp > 0.01 && (
            <div
              style={{
                position: "absolute",
                left: `${cursorX}%`,
                top: `${cursorY}%`,
                transform: `translate(-3px, -3px) scale(${isClicked ? 0.88 : 1})`,
                opacity: cursorOp,
                pointerEvents: "none",
              }}
            >
              {clickRipple > 0 && clickRipple < 1 && (
                <div
                  style={{
                    position: "absolute",
                    left: -18,
                    top: -18,
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    border: `2.5px solid ${TERRACOTTA}`,
                    transform: `scale(${0.4 + clickRipple * 1.6})`,
                    opacity: 1 - clickRipple,
                  }}
                />
              )}
              <MacCursorSvg size={isVertical ? 32 : 34} />
            </div>
          )}
        </EditorialUiStage>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4B: Hero Live Voice Screen: Real Unedited Asha Hinglish Audio (1103..1348)
// ---------------------------------------------------------------------------

const Scene4BAshaLive: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene4b-asha"].durationFrames; // 245

  const op = fadeInOut(frame, dur, 0, 16); // Seamless continuation from Scene 4A!

  // Smooth real-audio amplitude from ASHA_SCENE4B_ENVELOPE (0..1)
  const amp = ASHA_SCENE4B_ENVELOPE[Math.min(frame, ASHA_SCENE4B_ENVELOPE.length - 1)] ?? 0;
  const gentleDrift = interpolate(frame, [0, dur], [0, 1], { extrapolateRight: "clamp" });

  // Active Hinglish phrase + English gloss from ASHA_HINGLISH_LINES
  const activeLine =
    ASHA_HINGLISH_LINES.find(
      (line) => frame >= line.localStartFrame && frame < line.localEndFrame + 10,
    ) ?? ASHA_HINGLISH_LINES[ASHA_HINGLISH_LINES.length - 1];
  const showTranscript = frame >= ASHA_HINGLISH_LINES[0].localStartFrame - 2;
  const lineFade = activeLine
    ? interpolate(
        frame,
        [activeLine.localStartFrame - 2, activeLine.localStartFrame + 10],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
      )
    : 1;

  // Center-weighted editorial framing on the glowing terracotta Asha orb (61.67%, 54.92%)
  const focusX = 61.67;
  const focusY = isVertical ? 54 - gentleDrift * 1.2 : 53 - gentleDrift * 1.2;
  const zoom = isVertical ? 1.22 + gentleDrift * 0.04 : 1.36 + gentleDrift * 0.04;

  const elapsedSec = Math.max(0, Math.floor((frame - 6) / 30));
  const timerLabel = `00:0${Math.min(9, elapsedSec)}`;

  const orbRings = (
    <>
      {/* Outer luminous terracotta acoustic wash */}
      <div
        style={{
          position: "absolute",
          left: "61.67%",
          top: "54.92%",
          width: "11.2%",
          height: "17.9%",
          transform: `translate(-50%, -50%) scale(${1.18 + amp * 0.62})`,
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(194,82,44,${0.16 + amp * 0.22}) 0%, rgba(194,82,44,0) 70%)`,
          pointerEvents: "none",
        }}
      />
      {/* Mid crisp organic acoustic ripple ring */}
      <div
        style={{
          position: "absolute",
          left: "61.67%",
          top: "54.92%",
          width: "11.2%",
          height: "17.9%",
          transform: `translate(-50%, -50%) scale(${1.08 + amp * 0.42})`,
          borderRadius: "50%",
          border: `2px solid rgba(194, 82, 44, ${0.22 + amp * 0.55})`,
          pointerEvents: "none",
        }}
      />
      {/* Inner tight terracotta breathing ring */}
      <div
        style={{
          position: "absolute",
          left: "61.67%",
          top: "54.92%",
          width: "11.2%",
          height: "17.9%",
          transform: `translate(-50%, -50%) scale(${1.01 + amp * 0.2})`,
          borderRadius: "50%",
          border: `2.5px solid rgba(210, 97, 57, ${0.38 + amp * 0.52})`,
          boxShadow: `0 0 ${24 + amp * 34}px rgba(194, 82, 44, ${0.24 + amp * 0.36})`,
          pointerEvents: "none",
        }}
      />
      {/* Full-width opaque white cover over "Ready to call with Asha" + pre-call buttons row */}
      <div
        style={{
          position: "absolute",
          left: "34%",
          top: "66.2%",
          width: "55.5%",
          height: "14.5%",
          backgroundColor: CARD_WHITE,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
          paddingTop: 10,
          gap: 10,
        }}
      >
        <div
          style={{
            backgroundColor: PARCHMENT,
            padding: "8px 26px",
            borderRadius: 999,
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            border: `1.2px solid ${STONE_BORDER}`,
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              backgroundColor: TERRACOTTA,
              transform: `scale(${0.9 + amp * 0.45})`,
            }}
          />
          <span
            style={{
              fontFamily: SANS,
              fontSize: 18,
              fontWeight: 600,
              color: ESPRESSO,
              whiteSpace: "nowrap",
            }}
          >
            Asha speaking · Hinglish
          </span>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 16,
              fontWeight: 500,
              color: MUTED_STONE,
              marginLeft: 6,
            }}
          >
            {timerLabel}
          </span>
        </div>
      </div>
    </>
  );

  if (isVertical) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: STAGE_STONE,
          opacity: op,
          padding: "110px 40px 260px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 28,
        }}
      >
        <VerticalEditorialHeader
          eyebrow="03 · UNEDITED HINGLISH VOICE"
          headline="Natural voice conversation powered by Bulbul v4 Flash."
        />

        <EditorialUiStage
          src="day3-film-ui/film-04-aarav-live-call.png"
          zoom={zoom}
          focusX={focusX}
          focusY={focusY}
          viewportWidth={1000}
          viewportHeight={820}
          borderRadius={26}
        >
          {orbRings}
        </EditorialUiStage>

        {/* Serene Warm-White Editorial Transcript Card (below orb, above Reels dead zone) */}
        <div
          style={{
            minHeight: 248,
            backgroundColor: CARD_WHITE,
            border: `1.5px solid ${STONE_BORDER}`,
            borderRadius: 22,
            padding: "26px 32px",
            boxShadow: "0 18px 46px rgba(28,25,23,0.08)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 12,
            opacity: showTranscript ? 1 : 0,
            borderLeft: `5px solid ${TERRACOTTA}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 18,
                fontWeight: 700,
                color: TERRACOTTA,
                letterSpacing: "0.06em",
              }}
            >
              ASHA · LIVE HINGLISH TRANSCRIPT
            </span>
            <span style={{ fontFamily: MONO, fontSize: 17, color: MUTED_STONE }}>
              BULBUL v4 FLASH
            </span>
          </div>
          <div
            style={{
              fontFamily: SERIF,
              fontSize: 36,
              fontWeight: 600,
              color: ESPRESSO,
              lineHeight: 1.24,
              opacity: lineFade,
            }}
          >
            &ldquo;{activeLine.text}&rdquo;
          </div>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 22,
              fontWeight: 500,
              color: MUTED_STONE,
              lineHeight: 1.3,
              opacity: lineFade * 0.92,
            }}
          >
            {activeLine.englishGloss}
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: Full calm editorial UI frame + serene floating transcript card at bottom
  return (
    <AbsoluteFill
      style={{
        backgroundColor: STAGE_STONE,
        opacity: op,
        alignItems: "center",
        justifyContent: "center",
        padding: "42px 68px",
      }}
    >
      <EditorialUiStage
        src="day3-film-ui/film-04-aarav-live-call.png"
        zoom={zoom}
        focusX={focusX}
        focusY={focusY}
        viewportWidth={1784}
        viewportHeight={996}
        borderRadius={20}
      >
        {orbRings}
      </EditorialUiStage>

      {/* Serene Editorial Transcript Card hovering cleanly over lower transcript region */}
      {showTranscript && (
        <div
          style={{
            position: "absolute",
            bottom: 66,
            left: "50%",
            transform: "translateX(-50%)",
            width: 1120,
            backgroundColor: "rgba(255, 255, 255, 0.96)",
            border: `1.5px solid ${STONE_BORDER}`,
            borderLeft: `5px solid ${TERRACOTTA}`,
            borderRadius: 18,
            padding: "20px 34px",
            boxShadow: "0 24px 64px rgba(28, 25, 23, 0.14)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: TERRACOTTA,
                  transform: `scale(${0.9 + amp * 0.5})`,
                }}
              />
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 16,
                  fontWeight: 700,
                  color: TERRACOTTA,
                  letterSpacing: "0.08em",
                }}
              >
                ASHA · REAL UNEDITED HINGLISH CALL
              </span>
            </div>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 15,
                fontWeight: 500,
                color: MUTED_STONE,
              }}
            >
              BULBUL v4 FLASH
            </span>
          </div>
          <div
            style={{
              fontFamily: SERIF,
              fontSize: 36,
              fontWeight: 600,
              color: ESPRESSO,
              lineHeight: 1.24,
              opacity: lineFade,
            }}
          >
            &ldquo;{activeLine.text}&rdquo;
          </div>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 21,
              fontWeight: 500,
              color: MUTED_STONE,
              opacity: lineFade * 0.9,
            }}
          >
            {activeLine.englishGloss}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5: Candidate Dignity + Translate JD + AI Inspector (1348..1676)
// ---------------------------------------------------------------------------

const Scene5DignityAndEvidence: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene5-dignity"].durationFrames; // 328

  const sceneOp = fadeInOut(frame, dur, 14, 16);

  // 3 graceful sub-movements:
  // 5A (0..157): film-05-candidate-view.png ("No trick tests and no keyword rejections...")
  // 5B (157..242): film-07-role-brief-top.png (Translate JD click @ local f227 = global 1575)
  // 5C (242..328): film-08-ai-inspector.png (/api/health ok, 6 Sarvam endpoints + restrained pills)
  const blendB = interpolate(frame, [148, 166], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const blendC = interpolate(frame, [234, 252], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });

  // 5A serene zoom onto centered candidate dignity card (fits 100% unclipped in 9:16!)
  const tA = interpolate(frame, [0, 154], [0, 1], { extrapolateRight: "clamp" });
  const zoomA = isVertical ? 1.24 + tA * 0.06 : 1.06 + tA * 0.16;
  const focusXA = 49.6;
  const focusYA = 50 - tA * 3;

  // 5B Translate JD drawer glide + cursor click at local f227 (global 1575 = scene5-translate-click)
  const tB = interpolate(frame, [156, 236], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const zoomB = isVertical ? 1.56 : 1.24 + tB * 0.14;
  const focusXB = isVertical ? 82.5 : 70 + tB * 8;
  const focusYB = isVertical ? 40 + tB * 4 : 42 - tB * 4;

  const cursorMove = interpolate(frame, [196, 224], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const cursorX = interpolate(cursorMove, [0, 1], [72, 80.5]);
  const cursorY = interpolate(cursorMove, [0, 1], [48, 38.6]);
  const isClicked = frame >= 227 && frame <= 234;
  const clickRipple = interpolate(frame, [227, 244], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 5C AI Inspector drawer glide
  const tC = interpolate(frame, [240, 326], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const zoomC = isVertical ? 1.58 : 1.22 + tC * 0.14;
  const focusXC = isVertical ? 82.5 : 72 + tC * 6;
  const focusYC = isVertical ? 58 + tC * 8 : 54 + tC * 12;

  const pillsOp = interpolate(frame, [252, 272], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const vpW = isVertical ? 1000 : 1784;
  const vpH = isVertical ? 1040 : 988;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: STAGE_STONE,
        opacity: sceneOp,
        alignItems: "center",
        justifyContent: "center",
        padding: isVertical ? "110px 40px 250px" : "46px 68px",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: isVertical ? 28 : 0,
        }}
      >
        {isVertical && (
          <div style={{ width: "100%" }}>
            <VerticalEditorialHeader
              eyebrow={blendB < 0.5 ? "04 · CANDIDATE DIGNITY" : "04 · EVIDENCE & TRANSLATION"}
              headline={
                blendB < 0.5
                  ? "No trick tests. No silent keyword rejections."
                  : blendC < 0.5
                    ? "One-click role translation powered by Mayura."
                    : "Verified Sarvam AI telemetry and Prism scoring."
              }
            />
          </div>
        )}

        <div style={{ position: "relative", width: vpW, height: vpH }}>
          {/* 5A: Candidate View */}
          {blendB < 0.99 && (
            <div style={{ position: "absolute", inset: 0, opacity: 1 - blendB }}>
              <EditorialUiStage
                src="day3-film-ui/film-05-candidate-view.png"
                zoom={zoomA}
                focusX={focusXA}
                focusY={focusYA}
                viewportWidth={vpW}
                viewportHeight={vpH}
                borderRadius={isVertical ? 26 : 20}
              />
            </div>
          )}

          {/* 5B: Role Brief + Translate JD */}
          {blendB > 0.01 && blendC < 0.99 && (
            <div style={{ position: "absolute", inset: 0, opacity: blendB * (1 - blendC) }}>
              <EditorialUiStage
                src="day3-film-ui/film-07-role-brief-top.png"
                zoom={zoomB}
                focusX={focusXB}
                focusY={focusYB}
                viewportWidth={vpW}
                viewportHeight={vpH}
                borderRadius={isVertical ? 26 : 20}
              >
                {frame >= 192 && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${cursorX}%`,
                      top: `${cursorY}%`,
                      transform: `translate(-3px, -3px) scale(${isClicked ? 0.88 : 1})`,
                      opacity: interpolate(frame, [192, 204], [0, 1], { extrapolateRight: "clamp" }),
                      pointerEvents: "none",
                    }}
                  >
                    {clickRipple > 0 && clickRipple < 1 && (
                      <div
                        style={{
                          position: "absolute",
                          left: -16,
                          top: -16,
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          border: `2.5px solid ${TERRACOTTA}`,
                          transform: `scale(${0.4 + clickRipple * 1.5})`,
                          opacity: 1 - clickRipple,
                        }}
                      />
                    )}
                    <MacCursorSvg size={32} />
                  </div>
                )}
              </EditorialUiStage>
            </div>
          )}

          {/* 5C: AI Inspector + Restrained Editorial Telemetry Pills */}
          {blendC > 0.01 && (
            <div style={{ position: "absolute", inset: 0, opacity: blendC }}>
              <EditorialUiStage
                src="day3-film-ui/film-08-ai-inspector.png"
                zoom={zoomC}
                focusX={focusXC}
                focusY={focusYC}
                viewportWidth={vpW}
                viewportHeight={vpH}
                borderRadius={isVertical ? 26 : 20}
              />

              {/* Restrained editorial proof pills positioned calmly over the dimmed left side (16:9) */}
              {!isVertical && pillsOp > 0.01 && (
                <div
                  style={{
                    position: "absolute",
                    left: 44,
                    bottom: 44,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    opacity: pillsOp,
                    transform: `translateY(${(1 - pillsOp) * 10}px)`,
                  }}
                >
                  {[
                    { label: "80ms Prism Gate", color: TERRACOTTA },
                    { label: "97.1% 105B KV Cache", color: SAGE },
                    { label: "1-Click Mayura Translate", color: AMBER_TEXT },
                  ].map((pill) => (
                    <div
                      key={pill.label}
                      style={{
                        backgroundColor: "rgba(250, 247, 242, 0.96)",
                        border: `1.5px solid ${STONE_BORDER}`,
                        borderRadius: 999,
                        padding: "11px 22px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 12,
                        boxShadow: "0 12px 30px rgba(28,25,23,0.10)",
                        alignSelf: "flex-start",
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: pill.color,
                        }}
                      />
                      <span
                        style={{
                          fontFamily: MONO,
                          fontSize: 19,
                          fontWeight: 700,
                          color: ESPRESSO,
                        }}
                      >
                        {pill.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Restrained bottom pills strip in 9:16 during 5C */}
        {isVertical && blendC > 0.2 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 10,
              opacity: pillsOp,
            }}
          >
            {["80ms Prism Gate", "97.1% 105B KV Cache", "1-Click Mayura Translate"].map((txt) => (
              <span
                key={txt}
                style={{
                  backgroundColor: PARCHMENT,
                  border: `1.5px solid ${STONE_BORDER}`,
                  borderRadius: 999,
                  padding: "9px 18px",
                  fontFamily: MONO,
                  fontSize: 18,
                  fontWeight: 700,
                  color: ESPRESSO,
                }}
              >
                {txt}
              </span>
            ))}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 6: Ten Indian Languages (1676..1895, Red Pen Typographic Tribute)
// ---------------------------------------------------------------------------

const LANG_TAPESTRY_ROWS = [
  "हिन्दी   தமிழ்   తెలుగు   বাংলা   ಕನ್ನಡ   मराठी   ગુજરાતી   മലയാളം   ਪੰਜਾਬੀ   ଓଡ଼ିଆ",
  "मराठी   ગુજરાતી   മലയാളം   ਪੰਜਾਬੀ   ଓଡ଼ିଆ   Hinglish   हिन्दी   தமிழ்   తెలుగు   বাংলা",
  "ಕನ್ನಡ   বাংলা   हिन्दी   English   தமிழ்   മലയാളം   ગુજરાતી   मराठी   ଓଡ଼ିଆ   ਪੰਜਾਬੀ",
  "తెలుగు   ਪੰਜਾਬੀ   मराठी   हिन्दी   ಕನ್ನಡ   தமிழ்   বাংলা   Hinglish   ગુજરાતી   മലയാളം",
  "ଓଡ଼ିଆ   മലയാളം   বাংলা   ಕನ್ನಡ   தமிழ்   हिन्दी   తెలుగు   ਪੰਜਾਬੀ   मराठी   ગુજરાતી",
  "বাংলা   हिन्दी   ગુજરાતી   English   मराठी   ଓଡ଼ିଆ   தமிழ்   తెలుగు   ಕನ್ನಡ   മലയാളം",
  "தமிழ்   ಕನ್ನಡ   ਪੰਜਾਬੀ   हिन्दी   Hinglish   বাংলা   मराठी   മലയാളം   తెలుగు   ଓଡ଼ିଆ",
  "ગુજરાતી   తెలుగు   ଓଡ଼ିଆ   मराठी   हिन्दी   മലയാളം   ಕನ್ನಡ   தமிழ்   বাংলা   ਪੰਜਾਬੀ",
] as const;

const Scene6TenLanguages: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene6-langs"].durationFrames; // 219

  const sceneOp = fadeInOut(frame, dur, 14, 16);

  // 6A (0..89): Tight graceful glide over film-06-lang-popover.png
  // 6B (89..219): Serene espresso-ink Red Pen typographic field ("10 Indian languages")
  const blendField = interpolate(frame, [82, 100], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });

  const tA = interpolate(frame, [0, 92], [0, 1], {
    extrapolateRight: "clamp",
    easing: EASE_IN_OUT,
  });
  const zoomA = isVertical ? 1.44 + tA * 0.08 : 1.16 + tA * 0.16;
  const focusXA = isVertical ? 72.2 : 66 + tA * 5;
  const focusYA = isVertical ? 35 + tA * 2 : 34 + tA * 3;

  // 6B typographic entrance
  const fieldAge = Math.max(0, frame - 86);
  const titleT = interpolate(fieldAge, [4, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const underlineT = interpolate(fieldAge, [16, 46], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const listT = interpolate(fieldAge, [22, 50], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });

  return (
    <AbsoluteFill style={{ backgroundColor: ESPRESSO, opacity: sceneOp }}>
      {/* Part 6A: Live 10-Language Native Script Popover */}
      {blendField < 0.99 && (
        <AbsoluteFill
          style={{
            backgroundColor: STAGE_STONE,
            opacity: 1 - blendField,
            alignItems: "center",
            justifyContent: "center",
            padding: isVertical ? "110px 40px 260px" : "46px 68px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              gap: isVertical ? 34 : 0,
            }}
          >
            {isVertical && (
              <div style={{ width: "100%" }}>
                <VerticalEditorialHeader
                  eyebrow="05 · BHARAT LANGUAGES"
                  headline="Every applicant speaks in the language they know best."
                />
              </div>
            )}
            <EditorialUiStage
              src="day3-film-ui/film-06-lang-popover.png"
              zoom={zoomA}
              focusX={focusXA}
              focusY={focusYA}
              viewportWidth={isVertical ? 1000 : 1784}
              viewportHeight={isVertical ? 1120 : 988}
              borderRadius={isVertical ? 26 : 20}
            />
          </div>
        </AbsoluteFill>
      )}

      {/* Part 6B: Red Pen Tribute: Serene Espresso-Ink 10-Script Typographic Field */}
      {blendField > 0.01 && (
        <AbsoluteFill
          style={{
            backgroundColor: ESPRESSO,
            opacity: blendField,
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Floating muted native-script background rows */}
          <div
            style={{
              position: "absolute",
              inset: -80,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: isVertical ? 54 : 36,
              opacity: 0.17,
              pointerEvents: "none",
            }}
          >
            {LANG_TAPESTRY_ROWS.map((row, idx) => {
              const dir = idx % 2 === 0 ? 1 : -1;
              const driftX = dir * fieldAge * 0.45 - (idx % 2 === 0 ? 80 : 20);
              return (
                <div
                  key={idx}
                  style={{
                    fontFamily: INDIC_FONT_STACK,
                    fontSize: isVertical ? 44 : 48,
                    fontWeight: 500,
                    color: PARCHMENT,
                    whiteSpace: "nowrap",
                    letterSpacing: "0.08em",
                    transform: `translateX(${driftX}px)`,
                  }}
                >
                  {row}   {row}
                </div>
              );
            })}
          </div>

          {/* Soft espresso center vignette mask so hero text reads effortlessly */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(ellipse at 50% 50%, rgba(28,25,23,0.92) 0%, rgba(28,25,23,0.72) 44%, rgba(28,25,23,0.18) 85%)",
              pointerEvents: "none",
            }}
          />

          {/* Warm subtle terracotta aura */}
          <div
            style={{
              position: "absolute",
              width: isVertical ? 760 : 980,
              height: isVertical ? 540 : 480,
              borderRadius: "50%",
              background:
                "radial-gradient(circle, rgba(194,82,44,0.16) 0%, rgba(28,25,23,0) 70%)",
              pointerEvents: "none",
            }}
          />

          {/* Crisp Foreground Centerpiece */}
          <div
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              padding: isVertical ? "0 64px" : "0 120px",
              gap: 24,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                opacity: titleT,
                transform: `translateY(${(1 - titleT) * 16}px)`,
              }}
            >
              <div
                style={{
                  fontFamily: SERIF,
                  fontSize: isVertical ? 78 : 104,
                  fontWeight: 600,
                  color: PARCHMENT,
                  letterSpacing: "-0.02em",
                  lineHeight: 1.04,
                }}
              >
                10 Indian languages
              </div>
              {/* Hand-drawn terracotta underline gliding beneath title */}
              <svg
                width={isVertical ? 480 : 620}
                height={18}
                viewBox="0 0 620 18"
                fill="none"
              >
                <path
                  d="M 10 11 Q 310 3, 610 10"
                  stroke={TERRACOTTA}
                  strokeWidth="5"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={100}
                  strokeDashoffset={100 * (1 - underlineT)}
                />
              </svg>
            </div>

            {/* Clean centered 10-script showcase */}
            <div
              style={{
                fontFamily: INDIC_FONT_STACK,
                fontSize: isVertical ? 30 : 32,
                fontWeight: 500,
                color: "#EAE2D7",
                lineHeight: 1.7,
                maxWidth: isVertical ? 880 : 1240,
                opacity: listT,
                transform: `translateY(${(1 - listT) * 10}px)`,
              }}
            >
              हिन्दी · தமிழ் · తెలుగు · বাংলা · ಕನ್ನಡ · मराठी · ગુજરાતી · മലയാളം · ਪੰਜਾਬੀ · ଓଡ଼ିଆ
            </div>

            <div
              style={{
                fontFamily: SANS,
                fontSize: isVertical ? 24 : 25,
                fontWeight: 500,
                color: "#9E958A",
                letterSpacing: "0.03em",
                opacity: listT,
              }}
            >
              Plus Hinglish and Indian English
            </div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 7: Minimalist Editorial Finale (1895..2190, fade to black final 18f)
// ---------------------------------------------------------------------------

const SARVAM_SIX = [
  "Doc AI",
  "Saaras v4",
  "Sarvam Prism",
  "Sarvam 105B",
  "Bulbul v4 Flash",
  "Mayura Translate",
] as const;

const Scene7Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const dur = FILM_SCENE_MAP["scene7-outro"].durationFrames; // 295

  const fadeIn = interpolate(frame, [0, 16], [0, 1], { extrapolateRight: "clamp" });
  const fadeToBlack = interpolate(frame, [dur - 20, dur - 2], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Movement 7A (0..124): "Six Sarvam AI products. One fair chance."
  const productsOp = interpolate(frame, [8, 30, 114, 134], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Movement 7B (122..295): "Parakh. Every applicant deserves to be heard." + sfx-warm-swell @ local 133
  const finaleAge = Math.max(0, frame - 122);
  const markT = interpolate(finaleAge, [0, 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const wordmarkT = interpolate(finaleAge, [8, 32], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const ctaT = interpolate(finaleAge, [20, 46], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: ESPRESSO,
        alignItems: "center",
        justifyContent: "center",
        opacity: fadeIn,
      }}
    >
      {/* Subtle warm radial terracotta aura */}
      <div
        style={{
          position: "absolute",
          width: isVertical ? 840 : 1120,
          height: isVertical ? 840 : 1120,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(194,82,44,0.16) 0%, rgba(194,82,44,0.04) 44%, rgba(28,25,23,0) 70%)",
        }}
      />

      {/* Beat 7A: Six Sarvam AI products quiet editorial showcase */}
      {productsOp > 0.01 && (
        <div
          style={{
            position: "absolute",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 28,
            padding: isVertical ? "0 56px" : "0 120px",
            opacity: productsOp,
            transform: `translateY(${(1 - productsOp) * 10}px)`,
          }}
        >
          <span
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 20 : 22,
              fontWeight: 700,
              color: TERRACOTTA_LIGHT,
              letterSpacing: "0.1em",
            }}
          >
            BUILT ON SARVAM AI · MUMBAI BOM1
          </span>

          <div
            style={{
              fontFamily: SERIF,
              fontSize: isVertical ? 60 : 72,
              fontWeight: 600,
              color: PARCHMENT,
              lineHeight: 1.14,
              letterSpacing: "-0.02em",
            }}
          >
            Six Sarvam AI products. One fair chance.
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 14,
              maxWidth: isVertical ? 860 : 1160,
              marginTop: 6,
            }}
          >
            {SARVAM_SIX.map((name, idx) => {
              const itemT = interpolate(frame, [14 + idx * 7, 30 + idx * 7], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT,
              });
              return (
                <span
                  key={name}
                  style={{
                    fontFamily: MONO,
                    fontSize: isVertical ? 21 : 22,
                    fontWeight: 500,
                    color: "#E4DCD2",
                    backgroundColor: "rgba(250,247,242,0.06)",
                    border: "1px solid rgba(250,247,242,0.14)",
                    borderRadius: 999,
                    padding: "10px 22px",
                    opacity: itemT,
                    transform: `translateY(${(1 - itemT) * 8}px)`,
                  }}
                >
                  {name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Beat 7B: Apple / Red Pen Minimalist Brand Finale */}
      {frame >= 120 && (
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            padding: isVertical ? "0 56px 120px" : "0 120px",
            gap: isVertical ? 28 : 26,
          }}
        >
          {/* Mark */}
          <div
            style={{
              opacity: markT,
              transform: `translateY(${(1 - markT) * 14}px) scale(${0.92 + markT * 0.08})`,
              boxShadow: "0 20px 56px rgba(194,82,44,0.36)",
              borderRadius: 24,
            }}
          >
            <ParakhMarkSvg size={isVertical ? 88 : 92} />
          </div>

          {/* Wordmark */}
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: isVertical ? 18 : 26,
              opacity: wordmarkT,
              transform: `translateY(${(1 - wordmarkT) * 12}px)`,
            }}
          >
            <span
              style={{
                fontFamily: SERIF,
                fontSize: isVertical ? 96 : 118,
                fontWeight: 600,
                color: PARCHMENT,
                letterSpacing: "-0.02em",
                lineHeight: 1.0,
              }}
            >
              Parakh
            </span>
            <span
              style={{
                fontFamily: DEVANAGARI,
                fontSize: isVertical ? 58 : 70,
                fontWeight: 600,
                color: TERRACOTTA_LIGHT,
                lineHeight: 1.0,
              }}
            >
              परख
            </span>
          </div>

          {/* Tagline */}
          <div
            style={{
              fontFamily: SANS,
              fontSize: isVertical ? 32 : 36,
              fontWeight: 500,
              color: "#DDD5CA",
              lineHeight: 1.32,
              maxWidth: isVertical ? 780 : 960,
              opacity: wordmarkT,
            }}
          >
            Every applicant deserves a real conversation.
          </div>

          {/* Single Solid Terracotta Pill (Red Pen finale signature) */}
          <div
            style={{
              marginTop: 10,
              backgroundColor: TERRACOTTA,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: isVertical ? 30 : 32,
              fontWeight: 700,
              padding: isVertical ? "18px 40px" : "18px 46px",
              borderRadius: 14,
              boxShadow: "0 16px 42px rgba(194,82,44,0.38)",
              letterSpacing: "0.01em",
              opacity: ctaT,
              transform: `translateY(${(1 - ctaT) * 10}px)`,
            }}
          >
            parakh-voice.vercel.app
          </div>

          {/* Quiet Sub-footer */}
          <div
            style={{
              marginTop: 18,
              fontFamily: MONO,
              fontSize: isVertical ? 19 : 20,
              fontWeight: 500,
              color: "#948C82",
              letterSpacing: "0.04em",
              opacity: ctaT * 0.9,
            }}
          >
            6 Sarvam AI APIs · Open Source (MIT) · Mumbai bom1
          </div>
        </div>
      )}

      {/* Smooth final fade to black over last 18 frames */}
      {fadeToBlack > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: "#0B0A09",
            opacity: fadeToBlack,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Main Editorial Film Composition (16:9 & 9:16 Reusable)
// ---------------------------------------------------------------------------

export const ParakhDay3Film: React.FC = () => {
  const s1a = FILM_SCENE_MAP["scene1a-open"];
  const s1b = FILM_SCENE_MAP["scene1b-brand"];
  const s2 = FILM_SCENE_MAP["scene2-hero"];
  const s3 = FILM_SCENE_MAP["scene3-probe"];
  const s4a = FILM_SCENE_MAP["scene4a-lead"];
  const s4b = FILM_SCENE_MAP["scene4b-asha"];
  const s5 = FILM_SCENE_MAP["scene5-dignity"];
  const s6 = FILM_SCENE_MAP["scene6-langs"];
  const s7 = FILM_SCENE_MAP["scene7-outro"];

  // Scene 4B Asha unedited audio window for gentle BGM ducking
  const ashaStart = s4b.startFrame; // 1103
  const ashaEnd = s4b.endFrame; // 1348

  return (
    <AbsoluteFill style={{ backgroundColor: ESPRESSO }}>
      {/* Warm Minimalist Felt-Piano & Pad Bed: 0.28 under narrator, softly ducked to 0.15 during Scene 4B Asha call, 75f fade-out */}
      <Audio
        src={staticFile(FILM_AUDIO.bgm)}
        volume={(f) => {
          if (f < 24) {
            return interpolate(f, [0, 24], [0.02, 0.28], { extrapolateRight: "clamp" });
          }
          if (f < ashaStart - 18) {
            return 0.28;
          }
          if (f < ashaStart + 4) {
            return interpolate(f, [ashaStart - 18, ashaStart + 4], [0.28, 0.15], {
              extrapolateRight: "clamp",
            });
          }
          if (f < ashaEnd - 4) {
            return 0.15;
          }
          if (f < ashaEnd + 18) {
            return interpolate(f, [ashaEnd - 4, ashaEnd + 18], [0.15, 0.28], {
              extrapolateRight: "clamp",
            });
          }
          if (f < FILM_TOTAL_FRAMES - 75) {
            return 0.28;
          }
          return interpolate(f, [FILM_TOTAL_FRAMES - 75, FILM_TOTAL_FRAMES], [0.28, 0.0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
        }}
      />

      {/* All 8 Speech Tracks (7 calm narrator clips + Scene 4B real unedited Asha Hinglish call at 1.0) */}
      {FILM_SCENES.map((scene) =>
        scene.audioFile ? (
          <Sequence
            key={`audio-${scene.id}`}
            from={scene.startFrame + scene.audioDelayFrames}
            durationInFrames={scene.durationFrames}
          >
            <Audio src={staticFile(scene.audioFile)} volume={1.0} />
          </Sequence>
        ) : null,
      )}

      {/* Subtle Tactile Micro-SFX from FILM_SFX_CUES */}
      {FILM_SFX_CUES.map((cue) => (
        <Sequence key={cue.id} from={cue.frame} durationInFrames={60}>
          <Audio src={staticFile(cue.file)} volume={cue.volume} />
        </Sequence>
      ))}

      {/* Additional synced tactile pen-circle SFX for Scene 3 "? Ask on Call" circle (f874) */}
      <Sequence from={874} durationInFrames={45}>
        <Audio src={staticFile(FILM_AUDIO.sfx.penCircle)} volume={0.55} />
      </Sequence>

      {/* Subtle tactile click on Scene 2 Open Recruiter Workspace (f649) & Scene 4A Start Voice Call (f1037) */}
      <Sequence from={649} durationInFrames={20}>
        <Audio src={staticFile(FILM_AUDIO.sfx.softClick)} volume={0.4} />
      </Sequence>
      <Sequence from={1037} durationInFrames={20}>
        <Audio src={staticFile(FILM_AUDIO.sfx.softClick)} volume={0.42} />
      </Sequence>

      {/* Visual Movements 1A .. 7 */}
      <Sequence from={s1a.startFrame} durationInFrames={s1a.durationFrames}>
        <Scene1AOpen />
      </Sequence>
      <Sequence from={s1b.startFrame} durationInFrames={s1b.durationFrames}>
        <Scene1BBrand />
      </Sequence>
      <Sequence from={s2.startFrame} durationInFrames={s2.durationFrames}>
        <Scene2HeroLanding />
      </Sequence>
      <Sequence from={s3.startFrame} durationInFrames={s3.durationFrames}>
        <Scene3ProbeAndPlan />
      </Sequence>
      <Sequence from={s4a.startFrame} durationInFrames={s4a.durationFrames}>
        <Scene4ALead />
      </Sequence>
      <Sequence from={s4b.startFrame} durationInFrames={s4b.durationFrames}>
        <Scene4BAshaLive />
      </Sequence>
      <Sequence from={s5.startFrame} durationInFrames={s5.durationFrames}>
        <Scene5DignityAndEvidence />
      </Sequence>
      <Sequence from={s6.startFrame} durationInFrames={s6.durationFrames}>
        <Scene6TenLanguages />
      </Sequence>
      <Sequence from={s7.startFrame} durationInFrames={s7.durationFrames}>
        <Scene7Outro />
      </Sequence>
    </AbsoluteFill>
  );
};
