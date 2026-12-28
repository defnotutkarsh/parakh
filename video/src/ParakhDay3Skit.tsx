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
import {
  ASHA_BARS,
  ASHA_BARS_48,
  ASHA_CAPTIONS,
  BEATS,
  BEAT_MAP,
  DAY3_AUDIO,
  DAY3_SFX_CUES,
  DAY3_TOTAL_FRAMES,
  WORD_CAPTIONS,
} from "./day3Timeline";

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

// Parakh warm-paper editorial brand tokens
const PAPER = "#FAF8F5";
const INK = "#141413";
const MUTED = "#5C574F";
const SAFFRON = "#E85D04";
const SAFFRON_SOFT = "#FFF1E6";
const GREEN = "#1B7F5C";
const GREEN_SOFT = "#E7F6F0";
const BORDER = "#E6E1D8";
const ALERT_RED = "#D92D20";
const WIN_BODY = "#ECE9D8";

// ---------------------------------------------------------------------------
// Shared Comic / Editorial Primitives
// ---------------------------------------------------------------------------

const RetroWindowsAtsPopup: React.FC<{
  width: number;
  pressed?: boolean;
  showBadge?: boolean;
  compact?: boolean;
}> = ({ width, pressed = false, showBadge = false, compact = false }) => {
  const pad = compact ? 18 : 26;
  return (
    <div
      style={{
        width,
        backgroundColor: WIN_BODY,
        border: "3.5px solid #083D99",
        borderRadius: "10px 10px 4px 4px",
        boxShadow: "10px 14px 0 rgba(10,12,28,0.55), 0 22px 48px rgba(0,0,0,0.45)",
        overflow: "visible",
        position: "relative",
        fontFamily: SANS,
      }}
    >
      {/* Classic blue XP/2000 title bar */}
      <div
        style={{
          background:
            "linear-gradient(180deg, #3D95FF 0%, #0D5FD6 22%, #0746AD 86%, #0B56CC 100%)",
          padding: compact ? "8px 12px" : "11px 16px",
          borderRadius: "6px 6px 0 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "2px solid #063382",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: compact ? 22 : 26,
              height: compact ? 22 : 26,
              borderRadius: 4,
              backgroundColor: "#FFFFFF",
              border: "1.5px solid #063382",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: MONO,
              fontSize: compact ? 14 : 16,
              fontWeight: 700,
              color: ALERT_RED,
            }}
          >
            !
          </div>
          <span
            style={{
              fontFamily: SANS,
              fontSize: compact ? 22 : 28,
              fontWeight: 800,
              color: "#FFFFFF",
              textShadow: "1.5px 1.5px 0 rgba(0,0,0,0.45)",
              letterSpacing: "0.01em",
            }}
          >
            ATS.exe
          </span>
        </div>

        {/* Classic red close button */}
        <div
          style={{
            width: compact ? 28 : 34,
            height: compact ? 28 : 34,
            borderRadius: 4,
            background: "linear-gradient(180deg, #F47264 0%, #D92D20 55%, #B42318 100%)",
            border: "2px solid #FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFFFFF",
            fontSize: compact ? 18 : 22,
            fontWeight: 800,
            lineHeight: 1,
          }}
        >
          X
        </div>
      </div>

      {/* Dialog body */}
      <div
        style={{
          padding: `${pad}px ${pad + 4}px ${pad - 2}px`,
          display: "flex",
          flexDirection: "column",
          gap: compact ? 18 : 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: compact ? 16 : 24 }}>
          {/* Classic Windows [i] icon SVG */}
          <svg
            width={compact ? 54 : 68}
            height={compact ? 54 : 68}
            viewBox="0 0 64 64"
            style={{ flexShrink: 0 }}
          >
            <circle cx="32" cy="30" r="26" fill="#FFFFFF" stroke="#2B5EA7" strokeWidth="4" />
            <polygon points="18,48 12,60 28,53" fill="#FFFFFF" stroke="#2B5EA7" strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="32" cy="30" r="22" fill="#EBF3FF" />
            <circle cx="32" cy="19" r="4.2" fill="#185ABC" />
            <rect x="28.5" y="27" width="7" height="17" rx="3.5" fill="#185ABC" />
          </svg>

          <div
            style={{
              fontFamily: SANS,
              fontSize: compact ? 22 : 30,
              fontWeight: 700,
              color: INK,
              lineHeight: 1.32,
            }}
          >
            <div>
              Missing keyword:{" "}
              <span
                style={{
                  color: ALERT_RED,
                  fontFamily: MONO,
                  backgroundColor: "#FEE4E2",
                  padding: "2px 8px",
                  borderRadius: 6,
                }}
              >
                &apos;5 yrs exp&apos;
              </span>
              .
            </div>
            <div style={{ marginTop: 6 }}>Application ghosted successfully.</div>
          </div>
        </div>

        {/* Classic beveled OK button */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: compact ? 138 : 176,
              height: compact ? 44 : 54,
              borderRadius: 5,
              background: pressed
                ? "linear-gradient(180deg, #D5D2C6 0%, #E7E4D8 100%)"
                : "linear-gradient(180deg, #FFFFFF 0%, #ECE9D8 65%, #D9D5C4 100%)",
              border: "2.5px solid #003C74",
              boxShadow: pressed
                ? "inset 2px 2px 4px rgba(0,0,0,0.35)"
                : "inset 0 0 0 2px #96C0F8, 0 2px 0 rgba(0,0,0,0.22)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: SANS,
              fontSize: compact ? 22 : 26,
              fontWeight: 800,
              color: INK,
              transform: pressed ? "translateY(2px)" : "none",
            }}
          >
            OK
          </div>
        </div>
      </div>

      {/* 2ms badge */}
      {showBadge && (
        <div
          style={{
            position: "absolute",
            top: -26,
            right: compact ? 48 : 58,
            backgroundColor: ALERT_RED,
            color: "#FFFFFF",
            fontFamily: MONO,
            fontSize: compact ? 18 : 22,
            fontWeight: 700,
            padding: "8px 16px",
            borderRadius: 10,
            border: `3px solid ${INK}`,
            boxShadow: "4px 4px 0 #141413",
            transform: "rotate(5deg)",
          }}
        >
          GHOSTED IN 2ms
        </div>
      )}
    </div>
  );
};

const CursorArrowSvg: React.FC<{ size?: number }> = ({ size = 48 }) => (
  <svg width={size} height={Math.round(size * 1.2)} viewBox="0 0 40 48" fill="none">
    <path
      d="M4 3L35 24L20.5 26.5L27 41L20.5 44L14 29.5L4 38V3Z"
      fill="#FFFFFF"
      stroke="#141413"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
  </svg>
);

const CoffeeIvDripSvg: React.FC<{
  localFrame: number;
  width: number;
  height: number;
  isVertical: boolean;
}> = ({ localFrame, width, height, isVertical }) => {
  // Pendulum swing with subtle impact kick at local frame 58 (sfx-thud)
  const impactKick =
    localFrame >= 58
      ? Math.exp(-(localFrame - 58) / 14) * Math.sin((localFrame - 58) * 0.7) * 7
      : 0;
  const swayDeg = Math.sin(localFrame * 0.11) * 4.2 + impactKick;
  const dropPhase = (localFrame % 18) / 18;
  const dropY = 308 + dropPhase * 34;
  const dropOp = dropPhase > 0.85 ? 1 - (dropPhase - 0.85) / 0.15 : 1;
  const sloshY = Math.sin(localFrame * 0.14) * 3.5;

  return (
    <svg width={width} height={height} viewBox="0 0 360 660" fill="none">
      {/* Vertical IV stand pole */}
      <rect
        x="166"
        y="28"
        width="16"
        height="620"
        rx="6"
        fill="#BDB7AE"
        stroke={INK}
        strokeWidth="4.5"
      />
      {/* Top T-bar */}
      <rect
        x="116"
        y="24"
        width="116"
        height="16"
        rx="8"
        fill="#D6D1C8"
        stroke={INK}
        strokeWidth="4.5"
      />

      {/* Swinging IV Bag Assembly */}
      <g transform={`rotate(${swayDeg} 174 36)`}>
        {/* Hanging loop */}
        <path
          d="M174 38 V60"
          stroke={INK}
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* IV Bag Outer Rounded Body */}
        <rect
          x="52"
          y="60"
          width="244"
          height="232"
          rx="26"
          fill="#F6F3EC"
          stroke={INK}
          strokeWidth="5.5"
        />

        {/* Subtle bag highlight */}
        <path
          d="M72 82 V270"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Dark espresso header band */}
        <rect
          x="68"
          y="78"
          width="212"
          height="46"
          rx="10"
          fill="#5C2D0C"
        />
        <text
          x="174"
          y="110"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily={SANS}
          fontSize="30"
          fontWeight="800"
          letterSpacing="2"
        >
          COFFEE
        </text>

        {/* Crisp white center volume panel */}
        <rect
          x="68"
          y="124"
          width="212"
          height="112"
          fill="#FFFFFF"
          stroke={INK}
          strokeWidth="2.5"
        />
        <text
          x="174"
          y="194"
          textAnchor="middle"
          fill={INK}
          fontFamily={SANS}
          fontSize="50"
          fontWeight="800"
        >
          500 ml
        </text>

        {/* Bottom espresso pool */}
        <path
          d={`M68 ${248 + sloshY} Q174 ${240 - sloshY} 280 ${248 + sloshY} L280 268 Q280 278 270 278 L78 278 Q68 278 68 268 Z`}
          fill="#5C2D0C"
        />

        {/* Connector nozzle */}
        <rect
          x="156"
          y="292"
          width="36"
          height="14"
          rx="4"
          fill="#D6D1C8"
          stroke={INK}
          strokeWidth="4"
        />

        {/* Drip chamber */}
        <rect
          x="146"
          y="306"
          width="56"
          height="68"
          rx="10"
          fill="rgba(255,255,255,0.72)"
          stroke={INK}
          strokeWidth="4.5"
        />
        {/* Coffee pool in drip chamber */}
        <rect
          x="150"
          y="344"
          width="48"
          height="26"
          rx="4"
          fill="#6B3410"
        />
        {/* Animated falling coffee droplet */}
        <circle
          cx="174"
          cy={dropY}
          r="5.5"
          fill="#6B3410"
          opacity={dropOp}
        />

        {/* Curved IV drip tube sweeping right toward recruiter */}
        <path
          d={
            isVertical
              ? "M174 374 C174 470, 225 535, 345 505"
              : "M174 374 C174 510, 235 585, 355 540"
          }
          stroke={INK}
          strokeWidth="15"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={
            isVertical
              ? "M174 374 C174 470, 225 535, 345 505"
              : "M174 374 C174 510, 235 585, 355 540"
          }
          stroke="#7A3E14"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Beat 1: Fresher + ATS.exe Popup Gag (frames 0..178)
// ---------------------------------------------------------------------------

const Beat1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  // Gentle camera push on illustration
  const camScale = interpolate(frame, [0, 178], [1.0, 1.045], {
    extrapolateRight: "clamp",
  });

  // Counter pops on "50 jobs." (frame 34) and shakes on "Zero replies." (frame 58)
  const fiftyPulse =
    frame >= 34 && frame < 52
      ? 1 + Math.sin(((frame - 34) / 18) * Math.PI) * 0.1
      : 1;
  const zeroShake =
    frame >= 58 && frame < 76
      ? Math.sin((frame - 58) * 1.9) * 7 * (1 - (frame - 58) / 18)
      : 0;

  // ATS.exe popup at local frame 90 (global 90 = sfx-error.mp3)
  const popupVisible = frame >= 90;
  const popupSpring = spring({
    frame: Math.max(0, frame - 90),
    fps,
    config: { damping: 12, stiffness: 280 },
  });
  const popupScale = interpolate(popupSpring, [0, 1], [0.55, 1]);

  // Cursor swoop frames 104..130, click on OK at frame 132 (sfx-click.mp3)
  const cursorVisible = frame >= 104;
  const cursorT = interpolate(frame, [104, 130], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const easedCursor = 1 - Math.pow(1 - cursorT, 3);
  const cursorDx = interpolate(easedCursor, [0, 1], [300, 0]);
  const cursorDy = interpolate(easedCursor, [0, 1], [190, 0]);
  const isClicking = frame >= 132 && frame <= 140;
  const clickRipple =
    frame >= 132 && frame <= 152
      ? interpolate(frame, [132, 152], [0, 1], { extrapolateRight: "clamp" })
      : 0;
  const showGhostedBadge = frame >= 135;

  if (isVertical) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#141834" }}>
        {/* Top framed comic panel: Vikram at desk */}
        <div
          style={{
            position: "absolute",
            top: 90,
            left: 44,
            right: 44,
            height: 670,
            borderRadius: 28,
            overflow: "hidden",
            border: "5px solid #2A315E",
            boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
          }}
        >
          <Img
            src={staticFile("day3-art/01-fresher-desk.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "22% 52%",
              transform: `scale(${camScale})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 20,
              left: 22,
              backgroundColor: "rgba(20,20,19,0.82)",
              border: `2px solid ${SAFFRON}`,
              borderRadius: 999,
              padding: "8px 20px",
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: PAPER,
            }}
          >
            VIKRAM · FRESHER · 11:42 PM
          </div>
        </div>

        {/* Wall Counter Board */}
        <div
          style={{
            position: "absolute",
            top: 790,
            left: 56,
            right: 56,
            backgroundColor: PAPER,
            border: `5px solid ${INK}`,
            borderRadius: 22,
            boxShadow: "8px 10px 0 rgba(0,0,0,0.45)",
            padding: "22px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-around",
          }}
        >
          <div style={{ textAlign: "center", transform: `scale(${fiftyPulse})` }}>
            <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: MUTED }}>
              APPLICATIONS
            </div>
            <div
              style={{
                fontFamily: SANS,
                fontSize: 82,
                fontWeight: 800,
                color: INK,
                lineHeight: 1.05,
              }}
            >
              50
            </div>
          </div>
          <div style={{ width: 4, height: 96, backgroundColor: BORDER }} />
          <div style={{ textAlign: "center", transform: `translateX(${zeroShake}px)` }}>
            <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: MUTED }}>
              REPLIES
            </div>
            <div
              style={{
                fontFamily: SANS,
                fontSize: 82,
                fontWeight: 800,
                color: ALERT_RED,
                lineHeight: 1.05,
              }}
            >
              0
            </div>
          </div>
        </div>

        {/* Retro ATS.exe Popup */}
        {popupVisible && (
          <div
            style={{
              position: "absolute",
              top: 1020,
              left: "50%",
              transform: `translateX(-50%) scale(${popupScale})`,
            }}
          >
            <RetroWindowsAtsPopup
              width={860}
              pressed={isClicking}
              showBadge={showGhostedBadge}
              compact
            />
            {cursorVisible && (
              <div
                style={{
                  position: "absolute",
                  left: 425 + cursorDx,
                  top: 188 + cursorDy,
                  transform: `scale(${isClicking ? 0.84 : 1})`,
                  transformOrigin: "4px 4px",
                  zIndex: 20,
                }}
              >
                {clickRipple > 0 && (
                  <div
                    style={{
                      position: "absolute",
                      left: -22,
                      top: -22,
                      width: 52,
                      height: 52,
                      borderRadius: "50%",
                      border: `4px solid ${SAFFRON}`,
                      transform: `scale(${0.4 + clickRipple * 1.6})`,
                      opacity: 1 - clickRipple,
                    }}
                  />
                )}
                <CursorArrowSvg size={50} />
              </div>
            )}
          </div>
        )}
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: pinned cleanly inside dark-indigo right wall safe zone
  return (
    <AbsoluteFill style={{ backgroundColor: "#141834" }}>
      <Img
        src={staticFile("day3-art/01-fresher-desk.png")}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${camScale})`,
          transformOrigin: "26% 52%",
        }}
      />

      {/* Wall Counter Board (upper-right dark wall safe zone: x=54%..95%, y=5%..28%) */}
      <div
        style={{
          position: "absolute",
          right: 92,
          top: 56,
          width: 740,
          backgroundColor: PAPER,
          border: `5px solid ${INK}`,
          borderRadius: 20,
          boxShadow: "10px 10px 0 rgba(10,12,28,0.52)",
          padding: "20px 36px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-around",
          transform: "rotate(-0.8deg)",
        }}
      >
        <div style={{ textAlign: "center", transform: `scale(${fiftyPulse})` }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 24,
              fontWeight: 700,
              color: MUTED,
              letterSpacing: "0.05em",
            }}
          >
            APPLICATIONS
          </div>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 88,
              fontWeight: 800,
              color: INK,
              lineHeight: 1.0,
              marginTop: 4,
            }}
          >
            50
          </div>
        </div>

        <div style={{ width: 4, height: 108, backgroundColor: BORDER }} />

        <div style={{ textAlign: "center", transform: `translateX(${zeroShake}px)` }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 24,
              fontWeight: 700,
              color: MUTED,
              letterSpacing: "0.05em",
            }}
          >
            REPLIES
          </div>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 88,
              fontWeight: 800,
              color: ALERT_RED,
              lineHeight: 1.0,
              marginTop: 4,
            }}
          >
            0
          </div>
        </div>
      </div>

      {/* Retro ATS.exe Popup (mid-right safe zone: x=49%..93%, y=32%..73%) */}
      {popupVisible && (
        <div
          style={{
            position: "absolute",
            left: 940,
            top: 344,
            transform: `scale(${popupScale})`,
            transformOrigin: "50% 45%",
          }}
        >
          <RetroWindowsAtsPopup
            width={850}
            pressed={isClicking}
            showBadge={showGhostedBadge}
          />
          {cursorVisible && (
            <div
              style={{
                position: "absolute",
                left: 428 + cursorDx,
                top: 238 + cursorDy,
                transform: `scale(${isClicking ? 0.84 : 1})`,
                transformOrigin: "4px 4px",
                zIndex: 20,
              }}
            >
              {clickRipple > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: -22,
                    top: -22,
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    border: `4px solid ${SAFFRON}`,
                    transform: `scale(${0.4 + clickRipple * 1.7})`,
                    opacity: 1 - clickRipple,
                  }}
                />
              )}
              <CursorArrowSvg size={52} />
            </div>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 2: Recruiter Coffee IV Gag (frames 178..357, local 0..178)
// ---------------------------------------------------------------------------

const Beat2Recruiter: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  const camScale = interpolate(frame, [0, 179], [1.0, 1.038], {
    extrapolateRight: "clamp",
  });

  // NEW INBOX +47 slams at local frame 58 (global 236 = sfx-thud.mp3)
  const slamFrame = 58;
  const slamVisible = frame >= slamFrame;
  const slamSpring = spring({
    frame: Math.max(0, frame - slamFrame),
    fps,
    config: { damping: 10, stiffness: 260 },
  });
  const slamY = interpolate(slamSpring, [0, 1], [-220, 0]);
  const slamScale = interpolate(slamSpring, [0, 1], [1.22, 1]);

  // Brief impact micro-shake on frame 58..64
  const impactShakeY =
    frame >= slamFrame && frame < slamFrame + 7
      ? Math.sin((frame - slamFrame) * 2.4) * 5 * (1 - (frame - slamFrame) / 7)
      : 0;

  if (isVertical) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: "#E8D9C5",
          transform: `translateY(${impactShakeY}px)`,
        }}
      >
        {/* Top panel: Burned-out recruiter buried in resume towers */}
        <div
          style={{
            position: "absolute",
            top: 90,
            left: 44,
            right: 44,
            height: 670,
            borderRadius: 28,
            overflow: "hidden",
            border: `5px solid ${INK}`,
            boxShadow: "0 18px 44px rgba(20,20,19,0.22)",
          }}
        >
          <Img
            src={staticFile("day3-art/02-recruiter-buried.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "78% 54%",
              transform: `scale(${camScale})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 20,
              left: 22,
              backgroundColor: INK,
              borderRadius: 999,
              padding: "8px 20px",
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: PAPER,
            }}
          >
            HIRING TEAM · 1 BRAIN
          </div>
        </div>

        {/* Lower-middle comic gag row: Coffee IV left + Counters right */}
        <div
          style={{
            position: "absolute",
            top: 780,
            left: 44,
            right: 44,
            height: 640,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 24,
          }}
        >
          <div style={{ width: 350, flexShrink: 0 }}>
            <CoffeeIvDripSvg
              localFrame={frame}
              width={350}
              height={620}
              isVertical
            />
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: 32,
              paddingTop: 34,
            }}
          >
            {/* 312 UNREAD RESUMES board */}
            <div
              style={{
                backgroundColor: PAPER,
                border: `5px solid ${INK}`,
                borderRadius: 22,
                boxShadow: "8px 10px 0 #141413",
                padding: "24px 28px",
              }}
            >
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 22,
                  fontWeight: 700,
                  color: MUTED,
                }}
              >
                ATS QUEUE
              </div>
              <div
                style={{
                  fontFamily: SANS,
                  fontSize: 82,
                  fontWeight: 800,
                  color: INK,
                  lineHeight: 1.0,
                  marginTop: 6,
                }}
              >
                312
              </div>
              <div
                style={{
                  fontFamily: SANS,
                  fontSize: 30,
                  fontWeight: 800,
                  color: SAFFRON,
                  marginTop: 4,
                }}
              >
                UNREAD RESUMES
              </div>
            </div>

            {/* Bouncing red/paper stack NEW INBOX +47 */}
            {slamVisible && (
              <div
                style={{
                  position: "relative",
                  transform: `translateY(${slamY}px) scale(${slamScale}) rotate(-2.5deg)`,
                }}
              >
                {/* Stacked paper sheets underneath */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: "#FFFFFF",
                    border: `4px solid ${INK}`,
                    borderRadius: 18,
                    transform: "translate(10px, 14px) rotate(3deg)",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: PAPER,
                    border: `4px solid ${INK}`,
                    borderRadius: 18,
                    transform: "translate(5px, 7px) rotate(1.5deg)",
                  }}
                />
                <div
                  style={{
                    position: "relative",
                    backgroundColor: ALERT_RED,
                    border: `4.5px solid ${INK}`,
                    borderRadius: 18,
                    padding: "22px 28px",
                    boxShadow: "6px 8px 0 #141413",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: MONO,
                        fontSize: 22,
                        fontWeight: 700,
                        color: "#FEE4E2",
                      }}
                    >
                      NEW INBOX
                    </div>
                    <div
                      style={{
                        fontFamily: SANS,
                        fontSize: 64,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        lineHeight: 1.0,
                      }}
                    >
                      +47
                    </div>
                  </div>
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 14,
                      backgroundColor: "#FFFFFF",
                      border: `3.5px solid ${INK}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: SANS,
                      fontSize: 38,
                      fontWeight: 800,
                      color: ALERT_RED,
                    }}
                  >
                    !
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: Coffee IV + 312 counter + +47 slam inside clean left office wall safe zone
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#E8D9C5",
        transform: `translateY(${impactShakeY}px)`,
      }}
    >
      <Img
        src={staticFile("day3-art/02-recruiter-buried.png")}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${camScale})`,
          transformOrigin: "68% 52%",
        }}
      />

      {/* Swinging COFFEE 500 ml IV Drip Bag on clean left wall (x=3%..23%) */}
      <div
        style={{
          position: "absolute",
          left: 48,
          top: 56,
        }}
      >
        <CoffeeIvDripSvg
          localFrame={frame}
          width={360}
          height={680}
          isVertical={false}
        />
      </div>

      {/* Bold Counter: 312 UNREAD RESUMES (clean upper-left/center wall x=23%..53%, y=6%..29%) */}
      <div
        style={{
          position: "absolute",
          left: 446,
          top: 58,
          width: 556,
          backgroundColor: PAPER,
          border: `5px solid ${INK}`,
          borderRadius: 20,
          boxShadow: "10px 10px 0 rgba(20,20,19,0.32)",
          padding: "20px 30px",
          display: "flex",
          alignItems: "center",
          gap: 24,
          transform: "rotate(-1deg)",
        }}
      >
        <div
          style={{
            fontFamily: SANS,
            fontSize: 92,
            fontWeight: 800,
            color: INK,
            lineHeight: 0.95,
          }}
        >
          312
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: MUTED,
            }}
          >
            HIRING INBOX
          </span>
          <span
            style={{
              fontFamily: SANS,
              fontSize: 34,
              fontWeight: 800,
              color: SAFFRON,
              lineHeight: 1.08,
            }}
          >
            UNREAD RESUMES
          </span>
        </div>
      </div>

      {/* Bouncing red/paper stack NEW INBOX +47 slamming in at local frame 58 */}
      {slamVisible && (
        <div
          style={{
            position: "absolute",
            left: 432,
            top: 316,
            width: 310,
            transform: `translateY(${slamY}px) scale(${slamScale}) rotate(-3.5deg)`,
          }}
        >
          {/* Paper stack layers underneath */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#FFFFFF",
              border: `4px solid ${INK}`,
              borderRadius: 16,
              transform: "translate(12px, 16px) rotate(4deg)",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: PAPER,
              border: `4px solid ${INK}`,
              borderRadius: 16,
              transform: "translate(6px, 8px) rotate(2deg)",
            }}
          />
          <div
            style={{
              position: "relative",
              backgroundColor: ALERT_RED,
              border: `4.5px solid ${INK}`,
              borderRadius: 16,
              padding: "18px 24px",
              boxShadow: "6px 8px 0 rgba(20,20,19,0.4)",
            }}
          >
            <div
              style={{
                fontFamily: MONO,
                fontSize: 20,
                fontWeight: 700,
                color: "#FEE4E2",
                letterSpacing: "0.04em",
              }}
            >
              NEW INBOX
            </div>
            <div
              style={{
                fontFamily: SANS,
                fontSize: 66,
                fontWeight: 800,
                color: "#FFFFFF",
                lineHeight: 1.0,
                marginTop: 2,
              }}
            >
              +47
            </div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 3: Whiteboard Pointer Explainer (frames 357..558, local 0..200)
// ---------------------------------------------------------------------------

const WHITEBOARD_BOXES = [
  {
    num: "1",
    title: "? UNKNOWN -> ASK LIVE",
    sub: "Never auto-reject a missing resume detail",
    popFrame: 115, // global 472 (sfx-pop)
    bg: SAFFRON_SOFT,
    accent: SAFFRON,
  },
  {
    num: "2",
    title: "CALL IN THEIR LANGUAGE",
    sub: "10 Indian languages + Hinglish & EN voice screen",
    popFrame: 153, // global 510 (sfx-pop)
    bg: GREEN_SOFT,
    accent: GREEN,
  },
  {
    num: "3",
    title: "LIVE ROLE-PLAY",
    sub: "Prove real job skill on a 2-min voice call",
    popFrame: 181, // global 538 (sfx-pop)
    bg: "#F3EFE8",
    accent: INK,
  },
] as const;

const Beat3Whiteboard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  // Shared subtle zoom so overlay stays 100% locked onto whiteboard surface
  const camScale = interpolate(frame, [0, 201], [1.0, 1.028], {
    extrapolateRight: "clamp",
  });

  // Header pops at local frame 18 (right on "Parakh." at global 378)
  const headerSpring = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 16, stiffness: 220 },
  });

  // Early teaser badge before Box 1 pops ("Missing resume detail? Never auto-reject.")
  const showNoAutoReject = frame >= 38 && frame < 113;
  const noRejectSpring = spring({
    frame: Math.max(0, frame - 38),
    fps,
    config: { damping: 12, stiffness: 240 },
  });
  const noRejectStrike = interpolate(frame, [74, 88], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Active box index for animated pointer highlight
  const activeIdx =
    frame >= 181 ? 2 : frame >= 153 ? 1 : frame >= 115 ? 0 : -1;

  if (isVertical) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#E8D9C5" }}>
        {/* Top comic panel: Host pointing cleanly */}
        <div
          style={{
            position: "absolute",
            top: 90,
            left: 44,
            right: 44,
            height: 540,
            borderRadius: 28,
            overflow: "hidden",
            border: `5px solid ${INK}`,
            boxShadow: "0 18px 40px rgba(20,20,19,0.2)",
          }}
        >
          <Img
            src={staticFile("day3-art/03-whiteboard-host.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "12% 24%",
              transform: `scale(${camScale})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 20,
              right: 22,
              backgroundColor: SAFFRON,
              borderRadius: 999,
              padding: "8px 20px",
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: "#FFFFFF",
            }}
          >
            HOW PARAKH WORKS
          </div>
        </div>

        {/* Crisp framed Whiteboard below host */}
        <div
          style={{
            position: "absolute",
            top: 660,
            left: 44,
            right: 44,
            height: 760,
            backgroundColor: "#FFFFFF",
            border: "10px solid #8A8D93",
            borderRadius: 22,
            boxShadow: "0 18px 44px rgba(20,20,19,0.22)",
            padding: "30px 34px",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {/* Whiteboard Header */}
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              borderBottom: `5px solid ${SAFFRON}`,
              paddingBottom: 14,
              opacity: interpolate(headerSpring, [0, 1], [0.2, 1]),
              transform: `translateY(${interpolate(headerSpring, [0, 1], [12, 0])}px)`,
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontFamily: SERIF, fontSize: 56, fontWeight: 700, color: INK }}>
                PARAKH
              </span>
              <span style={{ fontFamily: DEVANAGARI, fontSize: 44, fontWeight: 700, color: SAFFRON }}>
                (परख)
              </span>
            </div>
            <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: MUTED }}>
              3-STEP ENGINE
            </span>
          </div>

          {showNoAutoReject && (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 26,
                transform: `scale(${interpolate(noRejectSpring, [0, 1], [0.82, 1])})`,
              }}
            >
              <div
                style={{
                  fontFamily: MONO,
                  fontSize: 26,
                  fontWeight: 700,
                  color: MUTED,
                }}
              >
                MISSING RESUME DETAIL?
              </div>
              <div style={{ position: "relative", display: "inline-block" }}>
                <div
                  style={{
                    fontFamily: SANS,
                    fontSize: 64,
                    fontWeight: 800,
                    color: ALERT_RED,
                    border: `5px solid ${ALERT_RED}`,
                    borderRadius: 16,
                    padding: "14px 36px",
                    opacity: 1 - noRejectStrike * 0.45,
                  }}
                >
                  AUTO-REJECT
                </div>
                {noRejectStrike > 0.02 && (
                  <div
                    style={{
                      position: "absolute",
                      left: -18,
                      right: -18,
                      top: "48%",
                      height: 12,
                      backgroundColor: INK,
                      borderRadius: 99,
                      transform: `scaleX(${noRejectStrike}) rotate(-6deg)`,
                      transformOrigin: "left center",
                    }}
                  />
                )}
              </div>
              {noRejectStrike > 0.5 && (
                <div
                  style={{
                    backgroundColor: GREEN,
                    color: "#FFFFFF",
                    fontFamily: SANS,
                    fontSize: 38,
                    fontWeight: 800,
                    padding: "10px 28px",
                    borderRadius: 999,
                  }}
                >
                  NEVER. PROBE IT LIVE.
                </div>
              )}
            </div>
          )}

          {/* 3 Chunky Boxes */}
          {!showNoAutoReject && (
            <div style={{ display: "flex", flexDirection: "column", gap: 24, flex: 1, justifyContent: "center" }}>
              {WHITEBOARD_BOXES.map((box, idx) => {
                if (frame < box.popFrame) return null;
                const s = spring({
                  frame: frame - box.popFrame,
                  fps,
                  config: { damping: 16, stiffness: 260 },
                });
                const isActive = activeIdx === idx;
                const boxScale = interpolate(s, [0, 1], [0.82, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                });
                return (
                  <div
                    key={box.num}
                    style={{
                      backgroundColor: box.bg,
                      border: `5px solid ${box.accent}`,
                      borderRadius: 20,
                      padding: "22px 26px",
                      display: "flex",
                      alignItems: "center",
                      gap: 22,
                      transform: `scale(${boxScale})`,
                      boxShadow: isActive
                        ? `0 0 0 6px rgba(232,93,4,0.25), 6px 8px 0 ${INK}`
                        : `4px 5px 0 rgba(20,20,19,0.18)`,
                    }}
                  >
                    <div
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: "50%",
                        backgroundColor: box.accent,
                        color: "#FFFFFF",
                        fontFamily: MONO,
                        fontSize: 34,
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {box.num}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontFamily: SANS,
                          fontSize: 36,
                          fontWeight: 800,
                          color: INK,
                          lineHeight: 1.12,
                        }}
                      >
                        {box.title}
                      </div>
                      <div
                        style={{
                          fontFamily: SANS,
                          fontSize: 24,
                          fontWeight: 600,
                          color: MUTED,
                          marginTop: 4,
                        }}
                      >
                        {box.sub}
                      </div>
                    </div>
                    {isActive && (
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: "50%",
                          backgroundColor: SAFFRON,
                          boxShadow: `0 0 0 10px rgba(232,93,4,0.28)`,
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: motion-locked inside the blank whiteboard safe zone!
  // Whiteboard interior: x=40.5%..91.2% (778..1751px), y=15.5%..77.5% (168..837px)
  // Pointer tip at (x=48.5%, y=37.5%) = (931px, 405px)
  const pointerTargetY = activeIdx === 0 ? 372 : activeIdx === 1 ? 506 : 640;
  const activeBox =
    activeIdx === 0
      ? WHITEBOARD_BOXES[0]
      : activeIdx === 1
        ? WHITEBOARD_BOXES[1]
        : activeIdx === 2
          ? WHITEBOARD_BOXES[2]
          : null;
  const tapAge = activeBox ? Math.max(0, frame - activeBox.popFrame) : 99;
  const tapRipple = interpolate(tapAge, [0, 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "#E8D9C5", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${camScale})`,
          transformOrigin: "45% 48%",
        }}
      >
        <Img
          src={staticFile("day3-art/03-whiteboard-host.png")}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />

        {/* Whiteboard Header: x=42%..90% (808..1722), y=17%..27.5% (184..297) */}
        <div
          style={{
            position: "absolute",
            left: 816,
            top: 186,
            width: 896,
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            borderBottom: `5px solid ${SAFFRON}`,
            paddingBottom: 10,
            opacity: interpolate(headerSpring, [0, 1], [0.15, 1]),
            transform: `translateY(${interpolate(headerSpring, [0, 1], [10, 0])}px)`,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
            <span
              style={{
                fontFamily: SERIF,
                fontSize: 56,
                fontWeight: 700,
                color: INK,
                letterSpacing: "-0.01em",
              }}
            >
              PARAKH
            </span>
            <span
              style={{
                fontFamily: DEVANAGARI,
                fontSize: 44,
                fontWeight: 700,
                color: SAFFRON,
              }}
            >
              (परख)
            </span>
          </div>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: MUTED,
            }}
          >
            FAIR-CHANCE ENGINE
          </span>
        </div>

        {/* Early whiteboard gag (frames 38..112) before 3 step boxes pop */}
        {showNoAutoReject && (
          <div
            style={{
              position: "absolute",
              left: 960,
              top: 344,
              width: 730,
              height: 410,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 24,
              transform: `scale(${interpolate(noRejectSpring, [0, 1], [0.8, 1])})`,
            }}
          >
            <div style={{ fontFamily: MONO, fontSize: 26, fontWeight: 700, color: MUTED }}>
              MISSING RESUME DETAIL?
            </div>
            <div style={{ position: "relative" }}>
              <div
                style={{
                  fontFamily: SANS,
                  fontSize: 64,
                  fontWeight: 800,
                  color: ALERT_RED,
                  border: `5px solid ${ALERT_RED}`,
                  borderRadius: 16,
                  padding: "14px 36px",
                  backgroundColor: "#FEF3F2",
                  opacity: 1 - noRejectStrike * 0.4,
                }}
              >
                AUTO-REJECT
              </div>
              {noRejectStrike > 0.02 && (
                <div
                  style={{
                    position: "absolute",
                    left: -18,
                    right: -18,
                    top: "47%",
                    height: 12,
                    backgroundColor: INK,
                    borderRadius: 99,
                    transform: `scaleX(${noRejectStrike}) rotate(-5deg)`,
                    transformOrigin: "left center",
                  }}
                />
              )}
            </div>
            {noRejectStrike > 0.45 && (
              <div
                style={{
                  backgroundColor: GREEN,
                  color: "#FFFFFF",
                  fontFamily: SANS,
                  fontSize: 34,
                  fontWeight: 800,
                  padding: "10px 28px",
                  borderRadius: 999,
                  boxShadow: "4px 4px 0 #141413",
                }}
              >
                NEVER. ASK LIVE INSTEAD.
              </div>
            )}
          </div>
        )}

        {/* 3 Chunky Color-Coded Step Boxes inside x=50%..87.5% (962..1678), y=30%..75% */}
        {!showNoAutoReject && (
          <div
            style={{
              position: "absolute",
              left: 962,
              top: 312,
              width: 716,
              display: "flex",
              flexDirection: "column",
              gap: 22,
            }}
          >
            {WHITEBOARD_BOXES.map((box, idx) => {
              if (frame < box.popFrame) return null;
              const s = spring({
                frame: frame - box.popFrame,
                fps,
                config: { damping: 16, stiffness: 260 },
              });
              const isActive = activeIdx === idx;
              const boxScale = interpolate(s, [0, 1], [0.8, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              return (
                <div
                  key={box.num}
                  style={{
                    backgroundColor: box.bg,
                    border: `4.5px solid ${box.accent}`,
                    borderRadius: 18,
                    padding: "18px 24px",
                    display: "flex",
                    alignItems: "center",
                    gap: 20,
                    transform: `scale(${boxScale})`,
                    transformOrigin: "left center",
                    boxShadow: isActive
                      ? `0 0 0 6px rgba(232,93,4,0.24), 7px 7px 0 ${INK}`
                      : `4px 5px 0 rgba(20,20,19,0.2)`,
                  }}
                >
                  <div
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: "50%",
                      backgroundColor: box.accent,
                      color: "#FFFFFF",
                      fontFamily: MONO,
                      fontSize: 30,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {box.num}
                  </div>
                  <div>
                    <div
                      style={{
                        fontFamily: SANS,
                        fontSize: 34,
                        fontWeight: 800,
                        color: INK,
                        lineHeight: 1.12,
                      }}
                    >
                      {box.title}
                    </div>
                    <div
                      style={{
                        fontFamily: SANS,
                        fontSize: 21,
                        fontWeight: 600,
                        color: MUTED,
                        marginTop: 4,
                      }}
                    >
                      {box.sub}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Animated Pointer Highlight Dot + Tap Ripple connecting from wooden pointer tip */}
        {activeIdx >= 0 && (
          <svg
            width={1920}
            height={1080}
            viewBox="0 0 1920 1080"
            style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
          >
            {/* Dashed laser/guide line from wooden pointer tip (931, 405) to active box */}
            <line
              x1={931}
              y1={405}
              x2={962}
              y2={pointerTargetY}
              stroke={SAFFRON}
              strokeWidth={4}
              strokeDasharray="8 6"
              opacity={0.85}
            />
            {/* Expanding tap ripple */}
            {tapRipple < 1 && (
              <circle
                cx={962}
                cy={pointerTargetY}
                r={16 + tapRipple * 36}
                fill="none"
                stroke={SAFFRON}
                strokeWidth={4.5}
                opacity={1 - tapRipple}
              />
            )}
            {/* Glowing saffron tap dot */}
            <circle
              cx={962}
              cy={pointerTargetY}
              r={12}
              fill={SAFFRON}
              stroke="#FFFFFF"
              strokeWidth={3.5}
            />
          </svg>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 4: HERO PAYOFF - Live Studio + Real Asha Hinglish Audio (frames 558..824)
// ---------------------------------------------------------------------------

const Beat4LiveAsha: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;
  const beatStart = BEAT_MAP["beat4-asha-live"].startFrame; // 558
  const audioDelay = BEAT_MAP["beat4-asha-live"].audioDelayFrames; // 36
  const globalFrame = beatStart + frame;

  // Sub-beat 4A: 0..33 = 1.13s real fresher-vikram-probe.png flash
  // Sub-beat 4B: 34..265 = real studio-overview.png + loud Asha Hinglish audio
  const isVikramFlash = frame < 34;

  if (isVikramFlash) {
    const enter = spring({ frame, fps, config: { damping: 16, stiffness: 220 } });
    const zoom = interpolate(frame, [0, 34], [1.0, 1.05], { extrapolateRight: "clamp" });

    return (
      <AbsoluteFill
        style={{
          backgroundColor: PAPER,
          padding: isVertical ? "90px 40px 440px" : "36px 56px 56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 22,
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div
            style={{
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: isVertical ? 26 : 30,
              fontWeight: 700,
              padding: "10px 24px",
              borderRadius: 999,
              boxShadow: "4px 4px 0 #141413",
            }}
          >
            ● FRESHER STILL GETS A CALL
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 22 : 28,
              fontWeight: 700,
              color: MUTED,
            }}
          >
            VIKRAM SINGH · NEEDS PROBE · Q1-Q3
          </div>
        </div>

        {/* Real UI screenshot: fresher-vikram-probe.png (100% contain, zero cropped text) */}
        <div
          style={{
            flex: isVertical ? undefined : 1,
            height: isVertical ? 635 : undefined,
            position: "relative",
            borderRadius: 22,
            border: `4px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: PAPER,
            boxShadow: "0 20px 46px rgba(20,20,19,0.14)",
            transform: `scale(${interpolate(enter, [0, 1], [0.95, 1])})`,
          }}
        >
          <Img
            src={staticFile("day3-art/fresher-vikram-probe.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              transform: `scale(${isVertical ? 1.0 : zoom})`,
            }}
          />

          {/* Highlight callout badge (16:9 only; 9:16 gets dedicated full card below) */}
          {!isVertical && (
            <div
              style={{
                position: "absolute",
                bottom: 24,
                right: 24,
                backgroundColor: INK,
                color: PAPER,
                border: `3px solid ${SAFFRON}`,
                borderRadius: 16,
                padding: "16px 26px",
                fontFamily: SANS,
                fontSize: 30,
                fontWeight: 800,
                boxShadow: "6px 6px 0 rgba(232,93,4,0.4)",
              }}
            >
              Fresher · Fair chance · Q1-Q3 Probes Ready
            </div>
          )}
        </div>

        {/* 9:16 dedicated crisp Fresher Probe card */}
        {isVertical && (
          <div
            style={{
              flex: 1,
              backgroundColor: "#FFFFFF",
              border: `4px solid ${INK}`,
              borderRadius: 24,
              padding: "28px 32px",
              boxShadow: "8px 10px 0 rgba(20,20,19,0.14)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontFamily: SERIF, fontSize: 44, fontWeight: 700, color: INK }}>
                Vikram Singh
              </span>
              <span
                style={{
                  backgroundColor: SAFFRON_SOFT,
                  color: SAFFRON,
                  border: `2.5px solid ${SAFFRON}`,
                  fontFamily: MONO,
                  fontSize: 22,
                  fontWeight: 700,
                  padding: "6px 16px",
                  borderRadius: 999,
                }}
              >
                FRESHER · FAIR CHANCE
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {[
                "Q1  How did you handle follow-ups & price objections?",
                "Q2  Walk through campus sponsor outreach calls.",
                "Q3  Daily call volume, quota, and sales process.",
              ].map((q) => (
                <div
                  key={q}
                  style={{
                    backgroundColor: PAPER,
                    border: `2px solid ${BORDER}`,
                    borderRadius: 14,
                    padding: "14px 18px",
                    fontFamily: SANS,
                    fontSize: 26,
                    fontWeight: 700,
                    color: INK,
                  }}
                >
                  {q}
                </div>
              ))}
            </div>
            <div
              style={{
                backgroundColor: GREEN_SOFT,
                border: `2.5px solid ${GREEN}`,
                borderRadius: 14,
                padding: "12px 20px",
                fontFamily: MONO,
                fontSize: 22,
                fontWeight: 700,
                color: GREEN,
                textAlign: "center",
              }}
            >
              MISSING ON RESUME -&gt; ASKED LIVE ON CALL
            </div>
          </div>
        )}
      </AbsoluteFill>
    );
  }

  // Sub-beat 4B: Real Studio Overview + Real Asha Hinglish Audio + Reactive Waveform
  const localB = frame - 34;
  const audioFrame = Math.max(0, frame - audioDelay);
  const currentAmp =
    frame >= audioDelay
      ? (ASHA_BARS[Math.min(audioFrame, ASHA_BARS.length - 1)] ?? 0.05)
      : 0.05;

  const cutEnter = spring({
    frame: localB,
    fps,
    config: { damping: 18, stiffness: 240 },
  });
  const playheadPct = interpolate(audioFrame, [0, ASHA_BARS.length - 1], [4, 96], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const livePulse = 0.5 + 0.5 * Math.sin(frame * 0.32);
  const ringScale = 1 + currentAmp * 0.14;
  const barCount = isVertical ? 28 : 24;

  if (isVertical) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: PAPER,
          padding: "88px 40px 440px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
          opacity: interpolate(cutEnter, [0, 1], [0.4, 1]),
        }}
      >
        {/* Top Live Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 24,
              fontWeight: 700,
              padding: "10px 22px",
              borderRadius: 999,
            }}
          >
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                opacity: 0.45 + livePulse * 0.55,
              }}
            />
            LIVE ASHA · BULBUL v4 FLASH
          </div>
          <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: GREEN }}>
            REAL AUDIO
          </span>
        </div>

        {/* Real Studio UI Screenshot (Col 2 + Col 3 Aarav Sharma) */}
        <div
          style={{
            height: 620,
            position: "relative",
            borderRadius: 22,
            border: `4px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: PAPER,
            boxShadow: "0 16px 38px rgba(20,20,19,0.12)",
          }}
        >
          <Img
            src={staticFile("day3-art/studio-overview.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "74% 34%",
            }}
          />
          {/* Saffron spotlight badge highlighting Aarav Sharma ? Bengaluru relocation */}
          <div
            style={{
              position: "absolute",
              bottom: 18,
              left: 18,
              right: 18,
              backgroundColor: "rgba(20,20,19,0.92)",
              border: `3px solid ${SAFFRON}`,
              borderRadius: 16,
              padding: "14px 20px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontFamily: SERIF, fontSize: 30, fontWeight: 700, color: PAPER }}>
              Aarav Sharma
            </span>
            <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: SAFFRON }}>
              ? Bengaluru relocation
            </span>
          </div>
        </div>

        {/* Live Reactive Waveform Card */}
        <div
          style={{
            backgroundColor: "#FFFFFF",
            border: `4px solid ${INK}`,
            borderRadius: 22,
            padding: "22px 26px",
            boxShadow: "6px 8px 0 rgba(20,20,19,0.12)",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  backgroundColor: SAFFRON_SOFT,
                  border: `3px solid ${SAFFRON}`,
                  transform: `scale(${ringScale})`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: SAFFRON }} />
              </div>
              <span style={{ fontFamily: MONO, fontSize: 24, fontWeight: 700, color: INK }}>
                ASHA · HINGLISH VOICE
              </span>
            </div>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 20,
                fontWeight: 700,
                color: GREEN,
                backgroundColor: GREEN_SOFT,
                padding: "4px 12px",
                borderRadius: 999,
              }}
            >
              LIVE CALL
            </span>
          </div>

          {/* Reactive waveform bars driven by ASHA_BARS */}
          <div
            style={{
              height: 112,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
            }}
          >
            {Array.from({ length: barCount }).map((_, i) => {
              const sampleIdx = Math.max(
                0,
                Math.min(ASHA_BARS.length - 1, audioFrame - Math.floor(barCount / 2) + i),
              );
              const sample = frame >= audioDelay ? (ASHA_BARS[sampleIdx] ?? 0.05) : 0.05;
              const profile = ASHA_BARS_48[Math.floor((i / barCount) * ASHA_BARS_48.length)] ?? 0.5;
              const centerWeight = 1 - Math.abs(i - barCount / 2) / (barCount * 0.68);
              const h = Math.max(
                14,
                Math.round((sample * 0.72 + currentAmp * profile * 0.36) * centerWeight * 102),
              );
              const isCenter = Math.abs(i - barCount / 2) < 5;
              return (
                <div
                  key={i}
                  style={{
                    width: 14,
                    height: h,
                    borderRadius: 99,
                    backgroundColor: isCenter ? SAFFRON : INK,
                  }}
                />
              );
            })}
          </div>

          {/* Live progress bar */}
          <div
            style={{
              height: 8,
              borderRadius: 99,
              backgroundColor: BORDER,
              overflow: "hidden",
            }}
          >
            <div style={{ width: `${playheadPct}%`, height: "100%", backgroundColor: SAFFRON }} />
          </div>
        </div>

        {/* Active phrase preview card */}
        <div
          style={{
            backgroundColor: SAFFRON_SOFT,
            border: `2.5px solid ${SAFFRON}`,
            borderRadius: 18,
            padding: "18px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {ASHA_CAPTIONS.map((c, idx) => {
            const active = globalFrame >= c.startFrame && globalFrame < c.endFrame;
            const spoken = globalFrame >= c.endFrame;
            return (
              <div
                key={idx}
                style={{
                  fontFamily: SERIF,
                  fontSize: 30,
                  fontWeight: active ? 700 : 600,
                  color: active ? SAFFRON : spoken ? INK : "#B8B1A6",
                  lineHeight: 1.22,
                }}
              >
                {c.text}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: Real studio-overview.png left + Reactive Asha Live Call panel right
  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "30px 52px 128px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
        opacity: interpolate(cutEnter, [0, 1], [0.45, 1]),
      }}
    >
      {/* Top HUD */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 26,
              fontWeight: 700,
              padding: "9px 22px",
              borderRadius: 999,
            }}
          >
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                opacity: 0.4 + livePulse * 0.6,
              }}
            />
            LIVE ASHA CALL · BULBUL v4 FLASH
          </div>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: GREEN,
              backgroundColor: GREEN_SOFT,
              border: `2px solid ${GREEN}`,
              padding: "6px 16px",
              borderRadius: 999,
            }}
          >
            UNEDITED HINGLISH AUDIO
          </span>
        </div>

        <span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 700, color: MUTED }}>
          AARAV SHARMA · ? BENGALURU RELOCATION
        </span>
      </div>

      {/* Main Split: Real Studio Screenshot + Live Reactive Voice Panel */}
      <div style={{ flex: 1, display: "flex", gap: 30, alignItems: "stretch", minHeight: 0 }}>
        {/* Left: Real studio-overview.png (1024x640 = 16:10) */}
        <div
          style={{
            width: 1170,
            flexShrink: 0,
            position: "relative",
            borderRadius: 20,
            border: `3.5px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: PAPER,
            boxShadow: "0 18px 42px rgba(20,20,19,0.10)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Exact 16:10 inner wrapper so spotlight coordinates align pixel-perfectly */}
          <div style={{ position: "relative", width: 1160, height: 725 }}>
            <Img
              src={staticFile("day3-art/studio-overview.png")}
              style={{ width: "100%", height: "100%", display: "block" }}
            />

            {/* Animated Saffron Spotlight Ring around "? Bengaluru on-site availability" in Col 3 */}
            <div
              style={{
                position: "absolute",
                left: "69.8%",
                top: "63.8%",
                width: "28.8%",
                height: "8.2%",
                borderRadius: 12,
                border: `4px solid ${SAFFRON}`,
                boxShadow: `0 0 0 ${4 + livePulse * 6}px rgba(232,93,4,${0.26 - livePulse * 0.14}), 0 8px 20px rgba(232,93,4,0.22)`,
                backgroundColor: "rgba(232,93,4,0.06)",
              }}
            />

            {/* Live playhead bar aligned over Col 2 waveform rail */}
            <div
              style={{
                position: "absolute",
                left: "26.2%",
                top: "44.8%",
                width: "40.5%",
                height: 6,
                borderRadius: 99,
                backgroundColor: "rgba(232,93,4,0.20)",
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

            {/* Pulsing Saffron Ring over Col 2 live speaker indicator */}
            <div
              style={{
                position: "absolute",
                left: "25.8%",
                top: "37.8%",
                width: 34,
                height: 34,
                borderRadius: "50%",
                border: `3.5px solid ${SAFFRON}`,
                transform: `scale(${ringScale})`,
                opacity: 0.75 + currentAmp * 0.25,
              }}
            />
          </div>
        </div>

        {/* Right: Reactive Asha Voice Panel */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            border: `3.5px solid ${INK}`,
            boxShadow: "0 18px 42px rgba(20,20,19,0.08)",
            padding: "24px 26px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: SAFFRON }}>
                ASHA · REAL HINGLISH CALL
              </span>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  backgroundColor: SAFFRON_SOFT,
                  border: `3px solid ${SAFFRON}`,
                  transform: `scale(${ringScale})`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: SAFFRON }} />
              </div>
            </div>

            {/* Live highlighted Hinglish script */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
              {ASHA_CAPTIONS.map((c, idx) => {
                const active = globalFrame >= c.startFrame && globalFrame < c.endFrame;
                const spoken = globalFrame >= c.endFrame;
                return (
                  <div
                    key={idx}
                    style={{
                      fontFamily: SERIF,
                      fontSize: 34,
                      fontWeight: active ? 700 : 600,
                      lineHeight: 1.22,
                      color: active ? SAFFRON : spoken ? INK : "#C8C1B6",
                      transform: active ? "translateX(6px)" : "none",
                    }}
                  >
                    {c.text}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reactive Audio Waveform driven by ASHA_BARS */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                height: 118,
                backgroundColor: PAPER,
                border: `2.5px solid ${BORDER}`,
                borderRadius: 16,
                padding: "0 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                overflow: "hidden",
              }}
            >
              {Array.from({ length: barCount }).map((_, i) => {
                const sampleIdx = Math.max(
                  0,
                  Math.min(ASHA_BARS.length - 1, audioFrame - Math.floor(barCount / 2) + i),
                );
                const sample = frame >= audioDelay ? (ASHA_BARS[sampleIdx] ?? 0.04) : 0.04;
                const profile = ASHA_BARS_48[Math.floor((i / barCount) * ASHA_BARS_48.length)] ?? 0.5;
                const centerWeight = 1 - Math.abs(i - barCount / 2) / (barCount * 0.66);
                const h = Math.max(
                  14,
                  Math.round((sample * 0.72 + currentAmp * profile * 0.35) * centerWeight * 98),
                );
                const isCenter = Math.abs(i - barCount / 2) < 4;
                return (
                  <div
                    key={i}
                    style={{
                      width: 9,
                      height: h,
                      borderRadius: 99,
                      backgroundColor: isCenter ? SAFFRON : INK,
                      flexShrink: 0,
                    }}
                  />
                );
              })}
            </div>

            <div
              style={{
                backgroundColor: GREEN_SOFT,
                border: `2px solid ${GREEN}`,
                borderRadius: 12,
                padding: "10px 16px",
                fontFamily: MONO,
                fontSize: 20,
                fontWeight: 700,
                color: GREEN,
                textAlign: "center",
              }}
            >
              UNKNOWN ON RESUME -&gt; VERIFIED LIVE
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 5: Skill Over Paper + Trash ATS.exe + Fair Chance Stamp (frames 824..986)
// ---------------------------------------------------------------------------

const TrashBinSvg: React.FC<{ lidOpen: number; size?: number }> = ({ lidOpen, size = 110 }) => (
  <svg width={size} height={size} viewBox="0 0 110 110" fill="none">
    {/* Lid rotating open */}
    <g transform={`rotate(${-lidOpen * 38} 22 28)`}>
      <rect x="18" y="20" width="74" height="12" rx="5" fill="#5C574F" stroke={INK} strokeWidth="4" />
      <rect x="42" y="10" width="26" height="12" rx="4" fill="#5C574F" stroke={INK} strokeWidth="4" />
    </g>
    {/* Bin body */}
    <path
      d="M26 34 H84 L78 96 C77.5 100 74.5 102 70.5 102 H39.5 C35.5 102 32.5 100 32 96 Z"
      fill="#D6D1C8"
      stroke={INK}
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    <line x1="43" y1="48" x2="45" y2="88" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    <line x1="55" y1="48" x2="55" y2="88" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    <line x1="67" y1="48" x2="65" y2="88" stroke={INK} strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const FairChanceStamp: React.FC<{ scale: number; compact?: boolean }> = ({
  scale,
  compact = false,
}) => (
  <div
    style={{
      transform: `scale(${scale}) rotate(-11deg)`,
      backgroundColor: "rgba(250, 248, 245, 0.94)",
      border: `${compact ? 6 : 8}px solid ${GREEN}`,
      borderRadius: 18,
      padding: compact ? "10px 20px" : "12px 26px",
      boxShadow: "0 14px 36px rgba(27,127,92,0.30)",
      display: "inline-flex",
      flexDirection: "column",
      alignItems: "center",
    }}
  >
    <div
      style={{
        border: `2.5px dashed ${GREEN}`,
        borderRadius: 10,
        padding: compact ? "8px 20px" : "10px 28px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontFamily: SANS,
          fontSize: compact ? 52 : 66,
          fontWeight: 800,
          color: GREEN,
          letterSpacing: "0.06em",
          lineHeight: 1.0,
          whiteSpace: "nowrap",
        }}
      >
        FAIR CHANCE
      </div>
      <div
        style={{
          fontFamily: MONO,
          fontSize: compact ? 19 : 22,
          fontWeight: 700,
          color: SAFFRON,
          letterSpacing: "0.14em",
          marginTop: 6,
        }}
      >
        SKILL OVER PAPER
      </div>
    </div>
  </div>
);

const Beat5SkillOverPaper: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  // Trash ATS.exe gag: frames 0..32 (sfx-whoosh at local frame 2)
  const trashT = interpolate(frame, [2, 26], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const showTrashGag = frame < 36;
  const atsSpin = trashT * 540;
  const atsScale = interpolate(trashT, [0, 0.85, 1], [1.0, 0.22, 0.05]);
  const atsOpacity = interpolate(trashT, [0.85, 1], [1, 0], { extrapolateLeft: "clamp" });
  const lidOpen =
    frame < 28
      ? interpolate(frame, [2, 12, 26], [0, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  // Main cards reveal cleanly right behind the trashing gag
  const cardsSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 16, stiffness: 200 },
  });
  const cardsOp = interpolate(cardsSpring, [0, 1], [0.15, 1]);
  const cardsY = interpolate(cardsSpring, [0, 1], [30, 0]);

  // FAIR CHANCE rubber stamp slams at local frame 92 (global 916 = sfx-thud.mp3)
  const stampFrame = 92;
  const stampVisible = frame >= stampFrame;
  const stampSpring = spring({
    frame: Math.max(0, frame - stampFrame),
    fps,
    config: { damping: 10, stiffness: 310 },
  });
  const stampScale = interpolate(stampSpring, [0, 1], [2.7, 1.0]);
  const impactShake =
    frame >= stampFrame && frame < stampFrame + 7
      ? Math.sin((frame - stampFrame) * 2.5) * 6 * (1 - (frame - stampFrame) / 7)
      : 0;

  if (isVertical) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: PAPER,
          padding: "88px 40px 480px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          transform: `translateY(${impactShake}px)`,
        }}
      >
        {/* Top pill */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              backgroundColor: GREEN,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 24,
              fontWeight: 700,
              padding: "9px 22px",
              borderRadius: 999,
            }}
          >
            REAL SKILL &gt; RESUME FORMAT
          </div>
          <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: MUTED }}>
            2-STAGE CALL
          </span>
        </div>

        {/* Real candidate-self-screen.png (100% contain, zero cropped edges) */}
        <div
          style={{
            height: 585,
            borderRadius: 22,
            border: `4px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: PAPER,
            boxShadow: "0 16px 36px rgba(20,20,19,0.12)",
            opacity: cardsOp,
            transform: `translateY(${cardsY}px)`,
          }}
        >
          <Img
            src={staticFile("day3-art/candidate-self-screen.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />
        </div>

        {/* Warm sunlit Vikram call card (04-fair-chance-call.png) */}
        <div
          style={{
            flex: 1,
            position: "relative",
            borderRadius: 24,
            border: `5px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            boxShadow: "8px 10px 0 rgba(20,20,19,0.22)",
            opacity: cardsOp,
            transform: `translateY(${cardsY}px)`,
          }}
        >
          <Img
            src={staticFile("day3-art/04-fair-chance-call.png")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "56% 42%",
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 18,
              left: 18,
              backgroundColor: "rgba(250,248,245,0.95)",
              border: `3px solid ${INK}`,
              borderRadius: 12,
              padding: "8px 18px",
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: GREEN,
            }}
          >
            VIKRAM · FINALLY HEARD
          </div>
        </div>

        {/* Trash ATS.exe opening gag overlay */}
        {showTrashGag && (
          <AbsoluteFill
            style={{
              pointerEvents: "none",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: interpolate(trashT, [0, 1], [110, 770]),
                top: interpolate(trashT, [0, 1], [560, 1180]),
                transform: `rotate(${atsSpin}deg) scale(${atsScale})`,
                opacity: atsOpacity,
              }}
            >
              <RetroWindowsAtsPopup width={740} compact />
            </div>
            <div
              style={{
                position: "absolute",
                right: 70,
                top: 1170,
                opacity: interpolate(frame, [28, 35], [1, 0], { extrapolateLeft: "clamp" }),
              }}
            >
              <TrashBinSvg lidOpen={lidOpen} size={130} />
            </div>
          </AbsoluteFill>
        )}

        {/* FAIR CHANCE stamp */}
        {stampVisible && (
          <div
            style={{
              position: "absolute",
              top: 760,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 15,
            }}
          >
            <FairChanceStamp scale={stampScale} compact />
          </div>
        )}
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout
  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        padding: "36px 60px 136px",
        display: "flex",
        flexDirection: "column",
        gap: 24,
        transform: `translateY(${impactShake}px)`,
      }}
    >
      {/* Top editorial header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span
            style={{
              backgroundColor: GREEN,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 26,
              fontWeight: 700,
              padding: "9px 22px",
              borderRadius: 999,
            }}
          >
            STAGE 01 PROBE + STAGE 02 ROLE-PLAY
          </span>
        </div>
        <span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 700, color: MUTED }}>
          SKILL OVER PAPER
        </span>
      </div>

      {/* Main Split: Real Candidate Self-Screen left + Sunlit Vikram Call inset card right */}
      <div
        style={{
          flex: 1,
          display: "flex",
          gap: 36,
          alignItems: "center",
          opacity: cardsOp,
          transform: `translateY(${cardsY}px)`,
        }}
      >
        {/* Left: Real candidate-self-screen.png */}
        <div
          style={{
            flex: 1.25,
            height: "100%",
            borderRadius: 22,
            border: `4px solid ${INK}`,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            boxShadow: "0 20px 46px rgba(20,20,19,0.12)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              backgroundColor: INK,
              color: PAPER,
              padding: "10px 22px",
              fontFamily: MONO,
              fontSize: 20,
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>CANDIDATE VOICE SCREEN · REAL UI</span>
            <span style={{ color: SAFFRON }}>HINGLISH · HANDS-FREE</span>
          </div>
          <div style={{ flex: 1, overflow: "hidden", backgroundColor: PAPER, padding: 8 }}>
            <Img
              src={staticFile("day3-art/candidate-self-screen.png")}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
              }}
            />
          </div>
        </div>

        {/* Right: Warm golden morning 04-fair-chance-call.png inset card */}
        <div
          style={{
            flex: 1,
            backgroundColor: "#FFFFFF",
            border: `4.5px solid ${INK}`,
            borderRadius: 24,
            padding: 18,
            boxShadow: "12px 14px 0 rgba(20,20,19,0.22)",
            transform: "rotate(1.4deg)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div
            style={{
              width: "100%",
              height: 455,
              borderRadius: 14,
              overflow: "hidden",
              border: `3px solid ${INK}`,
            }}
          >
            <Img
              src={staticFile("day3-art/04-fair-chance-call.png")}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "54% 40%",
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "4px 8px",
            }}
          >
            <span style={{ fontFamily: SERIF, fontSize: 34, fontWeight: 700, color: INK }}>
              Vikram gets a real call.
            </span>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 20,
                fontWeight: 700,
                color: GREEN,
                backgroundColor: GREEN_SOFT,
                padding: "6px 14px",
                borderRadius: 999,
              }}
            >
              ● HEARD
            </span>
          </div>
        </div>
      </div>

      {/* Retro ATS.exe shrinking/spinning into Trash Bin on Beat 5 open (frames 0..35) */}
      {showTrashGag && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <div
            style={{
              position: "absolute",
              left: interpolate(trashT, [0, 1], [540, 1610]),
              top: interpolate(trashT, [0, 1], [290, 740]),
              transform: `rotate(${atsSpin}deg) scale(${atsScale})`,
              opacity: atsOpacity,
            }}
          >
            <RetroWindowsAtsPopup width={760} />
          </div>
          <div
            style={{
              position: "absolute",
              right: 84,
              bottom: 136,
              opacity: interpolate(frame, [28, 35], [1, 0], { extrapolateLeft: "clamp" }),
            }}
          >
            <TrashBinSvg lidOpen={lidOpen} size={134} />
          </div>
        </AbsoluteFill>
      )}

      {/* Slamming FAIR CHANCE rubber stamp at local frame 92 */}
      {stampVisible && (
        <div
          style={{
            position: "absolute",
            left: "52%",
            top: "42%",
            transform: "translate(-50%, -50%)",
            zIndex: 15,
          }}
        >
          <FairChanceStamp scale={stampScale} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 6: 6 Sarvam AI APIs + 10 Indian Languages + Mumbai bom1 (frames 986..1233)
// ---------------------------------------------------------------------------

const SARVAM_TILES = [
  {
    step: "01 / INGEST",
    name: "Doc AI",
    metric: "PDF Parse",
    sub: "Messy resumes -> structured facts",
    popFrame: 6, // global 992 (sfx-pop)
    bg: "#1F1E1C",
    border: "#383530",
  },
  {
    step: "02 / SPEECH-TO-TEXT",
    name: "Saaras v4",
    metric: "155ms",
    sub: "Real-time 10-language Indic ASR",
    popFrame: 30, // global 1016 (sfx-pop)
    bg: "#1F1E1C",
    border: "#383530",
  },
  {
    step: "03 / CALIBRATED GATE",
    name: "Sarvam Prism",
    metric: "80ms",
    sub: "Fast turn & role score gate",
    popFrame: 54, // global 1040 (sfx-pop)
    bg: SAFFRON,
    border: "#FF8533",
  },
  {
    step: "04 / REASONING",
    name: "Sarvam 105B",
    metric: "97.1% KV",
    sub: "Live probe & verbatim dossier",
    popFrame: 80, // global 1066 (sfx-pop)
    bg: GREEN,
    border: "#34B387",
  },
  {
    step: "05 / NEURAL VOICE",
    name: "Bulbul v4 Flash",
    metric: "Voice",
    sub: "Natural human Indian voice",
    popFrame: 111, // global 1097 (sfx-pop)
    bg: "#1F1E1C",
    border: SAFFRON,
  },
  {
    step: "06 / TRANSLATION",
    name: "Mayura Translate",
    metric: "1-Click",
    sub: "Instant JD & scorecard translate",
    popFrame: 149, // global 1135 (sfx-pop)
    bg: "#262320",
    border: "#48C798",
  },
] as const;

const Beat6SarvamGrid: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  // 10 Indian languages popover pops right on "10 Indian languages." (local 71 = global 1057)
  const langVisible = frame >= 68;
  const langSpring = spring({
    frame: Math.max(0, frame - 68),
    fps,
    config: { damping: 13, stiffness: 240 },
  });

  // Mumbai bom1 saffron pill pops on "on Vercel Mumbai," (local 149 = global 1135)
  const bom1Visible = frame >= 145;
  const bom1Spring = spring({
    frame: Math.max(0, frame - 145),
    fps,
    config: { damping: 12, stiffness: 260 },
  });
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.28);

  const renderTile = (tile: (typeof SARVAM_TILES)[number]) => {
    const visible = frame >= tile.popFrame;
    const s = spring({
      frame: Math.max(0, frame - tile.popFrame),
      fps,
      config: { damping: 12, stiffness: 290 },
    });
    const scale = visible ? interpolate(s, [0, 1], [0.74, 1]) : 0.74;
    const op = visible ? interpolate(s, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }) : 0.08;
    const isSolid = tile.bg === SAFFRON || tile.bg === GREEN;

    return (
      <div
        key={tile.name}
        style={{
          backgroundColor: visible ? tile.bg : "#1B1A18",
          border: `3px solid ${visible ? tile.border : "#2A2825"}`,
          borderRadius: 20,
          padding: isVertical ? "18px 20px" : "22px 24px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 8,
          opacity: op,
          transform: `scale(${scale})`,
          boxShadow: visible ? "0 14px 30px rgba(0,0,0,0.35)" : "none",
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: isVertical ? 17 : 18,
            fontWeight: 700,
            color: isSolid ? "rgba(255,255,255,0.88)" : SAFFRON,
            letterSpacing: "0.05em",
          }}
        >
          {tile.step}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <span
            style={{
              fontFamily: SERIF,
              fontSize: isVertical ? 32 : 34,
              fontWeight: 700,
              color: "#FFFFFF",
              lineHeight: 1.08,
            }}
          >
            {tile.name}
          </span>
          <span
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 30 : 34,
              fontWeight: 700,
              color: isSolid ? "#FFFFFF" : SAFFRON,
              lineHeight: 1.05,
            }}
          >
            {tile.metric}
          </span>
        </div>
        <div
          style={{
            fontFamily: SANS,
            fontSize: isVertical ? 19 : 19,
            fontWeight: 500,
            color: isSolid ? "rgba(255,255,255,0.92)" : "#C4BEB4",
            lineHeight: 1.25,
          }}
        >
          {tile.sub}
        </div>
      </div>
    );
  };

  if (isVertical) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: INK,
          padding: "92px 40px 490px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
          backgroundImage:
            "radial-gradient(rgba(250,248,245,0.08) 1.5px, transparent 1.5px)",
          backgroundSize: "34px 34px",
        }}
      >
        {/* Header + Pills */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 22,
              fontWeight: 700,
              color: SAFFRON,
              letterSpacing: "0.06em",
            }}
          >
            6 SARVAM AI APIs · PRODUCTION STACK
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span
              style={{
                backgroundColor: GREEN,
                color: "#FFFFFF",
                fontFamily: MONO,
                fontSize: 22,
                fontWeight: 700,
                padding: "9px 20px",
                borderRadius: 999,
                opacity: langVisible ? 1 : 0.25,
                transform: `scale(${langVisible ? interpolate(langSpring, [0, 1], [0.82, 1]) : 0.9})`,
              }}
            >
              10 INDIAN LANGUAGES
            </span>
            <span
              style={{
                backgroundColor: SAFFRON,
                color: "#FFFFFF",
                fontFamily: MONO,
                fontSize: 22,
                fontWeight: 700,
                padding: "9px 20px",
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                opacity: bom1Visible ? 1 : 0.25,
                transform: `scale(${bom1Visible ? interpolate(bom1Spring, [0, 1], [0.82, 1]) : 0.9})`,
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  backgroundColor: "#FFFFFF",
                  opacity: 0.45 + pulse * 0.55,
                }}
              />
              100% Vercel Mumbai (bom1)
            </span>
          </div>
        </div>

        {/* 2x3 Grid of all 6 Sarvam AI APIs */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
          }}
        >
          {SARVAM_TILES.map((t) => renderTile(t))}
        </div>

        {/* Live 10-Language Native Script Popover Strip */}
        <div
          style={{
            height: 356,
            borderRadius: 22,
            border: `3.5px solid ${SAFFRON}`,
            backgroundColor: PAPER,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 24px",
            gap: 20,
            opacity: langVisible ? 1 : 0.15,
            transform: `scale(${langVisible ? interpolate(langSpring, [0, 1], [0.9, 1]) : 0.9})`,
            boxShadow: "0 14px 32px rgba(0,0,0,0.45)",
          }}
        >
          {/* Exact crisp crop of 10-language popover from lang-popover-10-langs.png */}
          <div
            style={{
              width: 320,
              height: 318,
              position: "relative",
              overflow: "hidden",
              borderRadius: 14,
              border: `2.5px solid ${INK}`,
              backgroundColor: "#FFFFFF",
              flexShrink: 0,
            }}
          >
            <Img
              src={staticFile("day3-art/lang-popover-10-langs.png")}
              style={{
                position: "absolute",
                width: 1368,
                height: 855,
                left: -868,
                top: -4,
                maxWidth: "none",
              }}
            />
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontFamily: MONO, fontSize: 20, fontWeight: 700, color: SAFFRON }}>
              LIVE IN PARAKH UI
            </div>
            <div style={{ fontFamily: SERIF, fontSize: 40, fontWeight: 700, color: INK, lineHeight: 1.08 }}>
              10 Indian Languages + 1-Click Translate
            </div>
            <div style={{ fontFamily: SANS, fontSize: 22, fontWeight: 600, color: MUTED, lineHeight: 1.3 }}>
              Hindi, Tamil, Kannada, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia.
            </div>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // 16:9 Landscape layout: Left 3x2 grid of 6 Sarvam APIs + Right 10-Lang Native Popover & bom1 Proof
  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        padding: "38px 56px 144px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 24,
        backgroundImage:
          "radial-gradient(rgba(250,248,245,0.08) 1.5px, transparent 1.5px)",
        backgroundSize: "34px 34px",
      }}
    >
      {/* Header Row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 23,
              fontWeight: 700,
              color: SAFFRON,
              letterSpacing: "0.06em",
            }}
          >
            6 SARVAM AI APIs · FULL PRODUCTION STACK
          </div>
          <div
            style={{
              fontFamily: SERIF,
              fontSize: 58,
              fontWeight: 700,
              color: PAPER,
              lineHeight: 1.05,
              marginTop: 4,
            }}
          >
            Built for real Bharat speed.
          </div>
        </div>

        {/* Bold 10 INDIAN LANGUAGES + 100% Vercel Mumbai (bom1) pills */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              backgroundColor: GREEN,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 25,
              fontWeight: 700,
              padding: "12px 24px",
              borderRadius: 999,
              opacity: langVisible ? 1 : 0.15,
              transform: `scale(${langVisible ? interpolate(langSpring, [0, 1], [0.75, 1]) : 0.85})`,
              boxShadow: "0 10px 26px rgba(27,127,92,0.4)",
            }}
          >
            10 INDIAN LANGUAGES
          </div>

          <div
            style={{
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: 25,
              fontWeight: 700,
              padding: "12px 24px",
              borderRadius: 999,
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              opacity: bom1Visible ? 1 : 0.15,
              transform: `scale(${bom1Visible ? interpolate(bom1Spring, [0, 1], [0.75, 1]) : 0.85})`,
              boxShadow: "0 10px 28px rgba(232,93,4,0.45)",
            }}
          >
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                opacity: 0.45 + pulse * 0.55,
              }}
            />
            100% Vercel Mumbai (bom1)
          </div>
        </div>
      </div>

      {/* Main Split: Left 3x2 Sarvam API Grid + Right Real 10-Language Native Script Popover */}
      <div style={{ flex: 1, display: "flex", gap: 28, alignItems: "stretch", minHeight: 0 }}>
        {/* Left: 3x2 Kinetic Grid of all 6 Sarvam AI APIs */}
        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gridTemplateRows: "repeat(2, 1fr)",
            gap: 20,
          }}
        >
          {SARVAM_TILES.map((t) => renderTile(t))}
        </div>

        {/* Right: Real Phase 3B Native-Script 10-Language Popover Card */}
        <div
          style={{
            width: 472,
            flexShrink: 0,
            backgroundColor: PAPER,
            borderRadius: 22,
            border: `4px solid ${SAFFRON}`,
            padding: 18,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 14,
            opacity: langVisible ? 1 : 0.12,
            transform: `scale(${langVisible ? interpolate(langSpring, [0, 1], [0.88, 1]) : 0.88})`,
            boxShadow: "0 18px 44px rgba(0,0,0,0.45)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 700, color: SAFFRON }}>
              LIVE IN PARAKH STUDIO
            </span>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 18,
                fontWeight: 700,
                color: GREEN,
                backgroundColor: GREEN_SOFT,
                padding: "4px 10px",
                borderRadius: 999,
              }}
            >
              10 + EN
            </span>
          </div>

          {/* Crisp pixel-aligned crop of native-script language popover from lang-popover-10-langs.png */}
          <div
            style={{
              width: 416,
              height: 414,
              position: "relative",
              overflow: "hidden",
              borderRadius: 14,
              border: `2.5px solid ${INK}`,
              backgroundColor: "#FFFFFF",
              alignSelf: "center",
            }}
          >
            <Img
              src={staticFile("day3-art/lang-popover-10-langs.png")}
              style={{
                position: "absolute",
                width: 1768,
                height: 1105,
                left: -1122,
                top: -6,
                maxWidth: "none",
              }}
            />
          </div>

          <div
            style={{
              fontFamily: SANS,
              fontSize: 21,
              fontWeight: 700,
              color: INK,
              textAlign: "center",
              lineHeight: 1.25,
            }}
          >
            Speak &amp; 1-click translate across 10 Indian languages
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Beat 7: Warm Paper Brand Outro (frames 1195..1320, local 0..124)
// ---------------------------------------------------------------------------

const Beat7Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 200 } });
  const cardY = interpolate(enter, [0, 1], [24, 0]);
  const op = interpolate(frame, [0, 8], [0.25, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PAPER,
        opacity: op,
      }}
    >
      {/* Signature Saffron Accent Bar */}
      <div
        style={
          isVertical
            ? {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 18,
                backgroundColor: SAFFRON,
              }
            : {
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: 22,
                backgroundColor: SAFFRON,
              }
        }
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: isVertical ? "150px 56px 460px" : "74px 110px 180px 124px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          transform: `translateY(${cardY}px)`,
        }}
      >
        {/* Eyebrow */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <span
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 26 : 30,
              fontWeight: 700,
              color: SAFFRON,
              letterSpacing: "0.06em",
            }}
          >
            FAIR-CHANCE VOICE SCREENER
          </span>
          <span
            style={{
              fontFamily: MONO,
              fontSize: isVertical ? 22 : 26,
              fontWeight: 700,
              color: MUTED,
            }}
          >
            10 INDIAN LANGUAGES · 6 SARVAM APIs
          </span>
        </div>

        {/* Center Brand Hero */}
        <div style={{ display: "flex", flexDirection: "column", gap: isVertical ? 28 : 26 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: isVertical ? 22 : 34, flexWrap: "wrap" }}>
            <span
              style={{
                fontFamily: SERIF,
                fontSize: isVertical ? 124 : 158,
                fontWeight: 700,
                color: INK,
                lineHeight: 0.96,
                letterSpacing: "-0.02em",
              }}
            >
              Parakh
            </span>
            <span
              style={{
                fontFamily: DEVANAGARI,
                fontSize: isVertical ? 76 : 94,
                fontWeight: 700,
                color: SAFFRON,
                lineHeight: 1.0,
              }}
            >
              (परख)
            </span>
          </div>

          <div
            style={{
              fontFamily: SANS,
              fontSize: isVertical ? 40 : 48,
              fontWeight: 700,
              color: INK,
              lineHeight: 1.24,
              maxWidth: isVertical ? "100%" : 1320,
            }}
          >
            Hope for freshers. Fair chance for every applicant.
          </div>

          {/* URL Strip */}
          <div
            style={{
              display: "flex",
              flexDirection: isVertical ? "column" : "row",
              gap: isVertical ? 16 : 24,
              marginTop: 8,
            }}
          >
            <div
              style={{
                backgroundColor: "#FFFFFF",
                border: `3.5px solid ${INK}`,
                borderRadius: 16,
                padding: isVertical ? "18px 24px" : "18px 30px",
                display: "inline-flex",
                alignItems: "center",
                gap: 14,
                boxShadow: "6px 6px 0 #141413",
              }}
            >
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: "50%",
                  backgroundColor: SAFFRON,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: isVertical ? 32 : 34,
                  fontWeight: 700,
                  color: INK,
                }}
              >
                parakh-voice.vercel.app
              </span>
            </div>

            <div
              style={{
                backgroundColor: "#FFFFFF",
                border: `3.5px solid ${BORDER}`,
                borderRadius: 16,
                padding: isVertical ? "18px 24px" : "18px 30px",
                display: "inline-flex",
                alignItems: "center",
                gap: 14,
              }}
            >
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: "50%",
                  backgroundColor: GREEN,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: isVertical ? 28 : 30,
                  fontWeight: 700,
                  color: MUTED,
                }}
              >
                github.com/defnotutkarsh/parakh
              </span>
            </div>
          </div>
        </div>

        {/* Hashtag Row */}
        <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
          <span
            style={{
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: isVertical ? 28 : 30,
              fontWeight: 700,
              padding: "12px 26px",
              borderRadius: 999,
            }}
          >
            #SarvamYearEndHackathon
          </span>
          <span
            style={{
              backgroundColor: INK,
              color: PAPER,
              fontFamily: MONO,
              fontSize: isVertical ? 24 : 26,
              fontWeight: 700,
              padding: "12px 24px",
              borderRadius: 999,
            }}
          >
            MIT OPEN SOURCE
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Signature Bottom Captions (Bold 1-2 Word Comic Punch + Clean Beat 4 Hinglish Pill)
// ---------------------------------------------------------------------------

const BottomCaptions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;

  const active = WORD_CAPTIONS.find(
    (cap) => frame >= cap.startFrame && frame < cap.endFrame,
  );
  if (!active) return null;

  const pop = spring({
    frame: frame - active.startFrame,
    fps,
    config: { damping: 14, stiffness: 360 },
  });

  if (active.style === "hinglish") {
    const scale = interpolate(pop, [0, 1], [0.92, 1]);
    return (
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: isVertical ? 320 : 28,
          display: "flex",
          justifyContent: "center",
          padding: "0 36px",
          pointerEvents: "none",
          zIndex: 50,
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(20, 20, 19, 0.94)",
            border: `3.5px solid ${SAFFRON}`,
            borderRadius: 18,
            padding: isVertical ? "16px 26px" : "15px 34px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.34)",
            display: "inline-flex",
            alignItems: "center",
            gap: 16,
            maxWidth: isVertical ? "94%" : "86%",
            transform: `scale(${scale})`,
          }}
        >
          <span
            style={{
              backgroundColor: SAFFRON,
              color: "#FFFFFF",
              fontFamily: MONO,
              fontSize: isVertical ? 20 : 22,
              fontWeight: 700,
              padding: "5px 12px",
              borderRadius: 8,
              flexShrink: 0,
            }}
          >
            ASHA
          </span>
          <span
            style={{
              fontFamily: SANS,
              fontSize: isVertical ? 33 : 38,
              fontWeight: 700,
              color: "#FFFFFF",
              lineHeight: 1.24,
            }}
          >
            {active.text}
          </span>
        </div>
      </div>
    );
  }

  // Bold 1-2 word comic punch caption modeled directly on reference video
  const punchScale = active.highlight
    ? interpolate(pop, [0, 1], [0.78, 1.04])
    : interpolate(pop, [0, 1], [0.88, 1.0]);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: isVertical ? 345 : 36,
        display: "flex",
        justifyContent: "center",
        padding: "0 44px",
        pointerEvents: "none",
        zIndex: 50,
      }}
    >
      <div
        style={{
          fontFamily: SANS,
          fontSize: isVertical ? 84 : 88,
          fontWeight: 800,
          color: "#FFFFFF",
          textAlign: "center",
          lineHeight: 1.05,
          letterSpacing: "-0.015em",
          WebkitTextStroke: isVertical ? "15px #0D0D0C" : "16px #0D0D0C",
          paintOrder: "stroke fill",
          textShadow: active.highlight
            ? "0 7px 0 #0D0D0C, 0 14px 28px rgba(232,93,4,0.45)"
            : "0 7px 0 #0D0D0C, 0 12px 24px rgba(0,0,0,0.45)",
          transform: `scale(${punchScale})`,
        }}
      >
        {active.text}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main Composition: Reusable for both 1920x1080 (16:9) & 1080x1920 (9:16)
// ---------------------------------------------------------------------------

export const ParakhDay3Skit: React.FC = () => {
  const b1 = BEAT_MAP["beat1-hook"];
  const b2 = BEAT_MAP["beat2-recruiter"];
  const b3 = BEAT_MAP["beat3-parakh"];
  const b4 = BEAT_MAP["beat4-asha-live"];
  const b5 = BEAT_MAP["beat5-skill"];
  const b6 = BEAT_MAP["beat6-sarvam"];
  const b7 = BEAT_MAP["beat7-outro"];

  // Exact Beat 4 Asha voice audio window for crisp BGM ducking
  const ashaStart = b4.startFrame + b4.audioDelayFrames; // 594
  const ashaEnd = b5.startFrame; // 824

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      {/* Upbeat Comedy BGM: 0.13 during VO, smoothly ducked to 0.06 under real Asha voice, clean fade-out */}
      <Audio
        src={staticFile(DAY3_AUDIO.bgm)}
        volume={(f) => {
          if (f < 10) {
            return interpolate(f, [0, 10], [0.02, 0.13], { extrapolateRight: "clamp" });
          }
          if (f < ashaStart - 16) {
            return 0.13;
          }
          if (f < ashaStart) {
            return interpolate(f, [ashaStart - 16, ashaStart], [0.13, 0.06], {
              extrapolateRight: "clamp",
            });
          }
          if (f < ashaEnd - 4) {
            return 0.06;
          }
          if (f < ashaEnd + 14) {
            return interpolate(f, [ashaEnd - 4, ashaEnd + 14], [0.06, 0.13], {
              extrapolateRight: "clamp",
            });
          }
          if (f < DAY3_TOTAL_FRAMES - 32) {
            return 0.13;
          }
          return interpolate(f, [DAY3_TOTAL_FRAMES - 32, DAY3_TOTAL_FRAMES], [0.13, 0.0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
        }}
      />

      {/* All 7 Speech Tracks (VO + Real Asha Hinglish Audio at full 1.0 volume) */}
      {BEATS.map((beat) => (
        <Sequence
          key={`audio-${beat.id}`}
          from={beat.startFrame + beat.audioDelayFrames}
          durationInFrames={beat.durationFrames}
        >
          <Audio src={staticFile(beat.audioFile)} volume={1.0} />
        </Sequence>
      ))}

      {/* Comedy SFX Cues synced to exact visual gags */}
      {DAY3_SFX_CUES.map((cue) => (
        <Sequence key={cue.id} from={cue.frame} durationInFrames={45}>
          <Audio src={staticFile(cue.file)} volume={cue.volume} />
        </Sequence>
      ))}

      {/* Visual Beats 1..7 */}
      <Sequence from={b1.startFrame} durationInFrames={b1.durationFrames}>
        <Beat1Hook />
      </Sequence>
      <Sequence from={b2.startFrame} durationInFrames={b2.durationFrames}>
        <Beat2Recruiter />
      </Sequence>
      <Sequence from={b3.startFrame} durationInFrames={b3.durationFrames}>
        <Beat3Whiteboard />
      </Sequence>
      <Sequence from={b4.startFrame} durationInFrames={b4.durationFrames}>
        <Beat4LiveAsha />
      </Sequence>
      <Sequence from={b5.startFrame} durationInFrames={b5.durationFrames}>
        <Beat5SkillOverPaper />
      </Sequence>
      <Sequence from={b6.startFrame} durationInFrames={b6.durationFrames}>
        <Beat6SarvamGrid />
      </Sequence>
      <Sequence from={b7.startFrame} durationInFrames={b7.durationFrames}>
        <Beat7Outro />
      </Sequence>

      {/* Signature Bottom Captions */}
      <BottomCaptions />
    </AbsoluteFill>
  );
};
