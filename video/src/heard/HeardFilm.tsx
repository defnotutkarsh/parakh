/**
 * "Heard": one fresher, one call, one stamp.
 * Timing comes from timeline.json, which scripts/build-heard.mjs makes from the voice files.
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  random,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import timeline from "./timeline.json";
import runTimes from "../../public/heard/run/times.json";

const { fontFamily: jakarta } = loadJakarta("normal", { weights: ["500", "600", "700"], subsets: ["latin"] });
const { fontFamily: inter } = loadInter("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });

const INDIC = ["Devanagari", "Tamil", "Telugu", "Kannada", "Bengali", "Gujarati", "Malayalam", "Gurmukhi", "Oriya"]
  .map((script) => `"Noto Sans ${script}"`)
  .join(", ");
export const DISPLAY = `${jakarta}, ${INDIC}, sans-serif`;
export const TEXT = `${inter}, ${INDIC}, sans-serif`;

export const HEARD_FPS = timeline.fps;
export const HEARD_FRAMES = timeline.t.total;

const { t, lines, hellos } = timeline;
const W = 1920;
const H = 1080;

export const C = {
  ink: "#1C1917",
  paper: "#FAFAF9",
  soft: "#C9C4BF",
  brand: "#C25934",
  brandBright: "#DE7046",
  green: "#1F6E4A",
  greenBright: "#7FD1A6",
  amber: "#EBC766",
  muted: "#57534E",
};

export const SMOOTH = Easing.bezier(0.65, 0, 0.35, 1);
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const ramp = (frame: number, from: number, length: number, easing = OUT) =>
  interpolate(frame, [from, from + length], [0, 1], { ...clamp, easing });
/** Fades in at the start and out at the end of a scene. */
export const inOut = (frame: number, from: number, to: number, fade = 10) =>
  Math.min(ramp(frame, from, fade), 1 - ramp(frame, to - fade, fade));

// ---------- camera over a screenshot of the real app ----------

export interface CameraKey {
  f: number;
  x: number;
  y: number;
  z: number;
}

/** x and y are where to look, in the app's own pixels (1600 wide). z = 1 shows the full width. */
export function useCamera(keys: CameraKey[], width: number, height: number) {
  const frame = useCurrentFrame();
  const at = (pick: (key: CameraKey) => number) =>
    keys.length === 1
      ? pick(keys[0])
      : interpolate(frame, keys.map((k) => k.f), keys.map(pick), { ...clamp, easing: SMOOTH });
  const scale = at((k) => k.z) * (W / 1600);
  const left = Math.min(0, Math.max(W - width * scale, W / 2 - at((k) => k.x) * scale));
  const top = Math.min(0, Math.max(H - height * scale, H / 2 - at((k) => k.y) * scale));
  return { scale, left, top };
}

const Screen: React.FC<{
  src: string;
  height?: number;
  keys: CameraKey[];
  children?: React.ReactNode;
}> = ({ src, height = 900, keys, children }) => {
  const { scale, left, top } = useCamera(keys, 1600, height);
  return (
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 1600,
          height,
          transformOrigin: "0 0",
          transform: `translate(${left}px, ${top}px) scale(${scale})`,
        }}
      >
        <Img src={staticFile(src)} style={{ width: 1600, height, display: "block" }} />
        {children}
      </div>
      <AbsoluteFill
        style={{ background: "radial-gradient(ellipse at 50% 46%, transparent 58%, rgba(28,25,23,0.2) 100%)" }}
      />
    </AbsoluteFill>
  );
};

/** Blurs a strip of the screenshot under it. Used on phone numbers. */
const Blur: React.FC<{ x: number; y: number; w: number; h: number }> = ({ x, y, w, h }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, backdropFilter: "blur(5px)" }} />
);
/** The applicant's number, in the same place on all three of his screens. */
const HeaderNumber = <Blur x={1026} y={172} w={140} h={22} />;

/** Darkens everything except one part of the screen. */
export const Spotlight: React.FC<{ x: number; y: number; w: number; h: number; amount: number; color?: string }> = ({
  x, y, w, h, amount, color = C.brand,
}) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: 12,
      opacity: amount,
      boxShadow: `0 0 0 2.5px ${color}, 0 0 0 4000px rgba(28,25,23,0.62)`,
    }}
  />
);

export const Cursor: React.FC<{ x: number; y: number; press: number; opacity: number }> = ({ x, y, press, opacity }) => (
  <div style={{ position: "absolute", left: x, top: y, opacity }}>
    <div
      style={{
        position: "absolute",
        left: -26,
        top: -26,
        width: 52,
        height: 52,
        borderRadius: 99,
        border: `2px solid ${C.brandBright}`,
        opacity: press > 0 && press < 1 ? 1 - press : 0,
        transform: `scale(${0.3 + press})`,
      }}
    />
    <svg width="24" height="28" viewBox="0 0 24 28" style={{ filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" }}>
      <path d="M2 1.5 L2 21.5 L7.2 17 L10.6 25.2 L14.4 23.6 L11 15.6 L18 15.2 Z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  </div>
);

// ---------- sound bars, the shape that runs through the whole film ----------

export const Bars: React.FC<{
  level: number;
  color: string;
  count?: number;
  bar?: number;
  gap?: number;
  height: number;
  seed?: number;
}> = ({ level, color, count = 33, bar = 8, gap = 6, height, seed = 0 }) => {
  const frame = useCurrentFrame();
  const centre = (count - 1) / 2;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap, height }}>
      {Array.from({ length: count }, (_, i) => {
        const shape = 1 - Math.abs(i - centre) / (centre + 1);
        const wobble =
          0.56 +
          0.26 * Math.sin(frame * 0.41 + i * 1.7 + seed) +
          0.18 * Math.sin(frame * 0.73 + i * 0.83 + seed * 2);
        const size = 0.07 + level * wobble * (0.3 + shape * 0.7) * 0.93;
        return (
          <div key={i} style={{ width: bar, height: Math.max(bar, size * height), borderRadius: bar, background: color }} />
        );
      })}
    </div>
  );
};

export const levelAt = (item: { start: number; levels: number[] }, frame: number) => {
  const i = frame - item.start;
  if (i < 0 || i >= item.levels.length) return 0;
  const window = item.levels.slice(Math.max(0, i - 2), i + 1);
  return window.reduce((a, b) => a + b, 0) / window.length;
};

/** Same artwork as the app icon (src/app/icon.svg); the bars move with `level`. */
export const Mark: React.FC<{ size: number; level?: number }> = ({ size, level = 0 }) => {
  const frame = useCurrentFrame();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ display: "block", flexShrink: 0 }}>
      <rect width="32" height="32" rx="8" fill={C.brand} />
      <g stroke="#FAF6F0" strokeWidth="2.4" strokeLinecap="round">
        {[2.5, 5.75, 8.5, 5.75, 2.5].map((half, i) => {
          const h = half * (1 + level * 0.32 * Math.sin(frame * 0.33 + i * 1.5));
          return <line key={i} x1={8 + i * 4} x2={8 + i * 4} y1={16 - h} y2={16 + h} />;
        })}
      </g>
    </svg>
  );
};

export const Wordmark: React.FC<{ size: number }> = ({ size }) => (
  <div style={{ display: "flex", alignItems: "baseline", gap: size * 0.24, fontFamily: DISPLAY, whiteSpace: "nowrap" }}>
    <span style={{ fontSize: size, fontWeight: 700, letterSpacing: "-0.03em", color: C.ink }}>Parakh</span>
    <span style={{ fontSize: size * 0.72, fontWeight: 500, color: "#9E4220" }}>परख</span>
  </div>
);

// ---------- cinema shots ----------

/** Wide-screen frame with black bars, like the macro shots in the posted film. */
const Cinema: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <div style={{ position: "absolute", left: 0, top: 138, width: W, height: 804, overflow: "hidden" }}>{children}</div>
  </AbsoluteFill>
);

export const BlackLine: React.FC<{ children: string; from: number; to: number }> = ({ children, from, to }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 600,
          fontSize: 76,
          letterSpacing: "-0.025em",
          color: "#F4F1EC",
          opacity: inOut(frame, from, to, 8),
          transform: `scale(${interpolate(frame, [from, to], [1, 1.025], clamp)})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** An ink stamp, centred on x and y. */
export const Stamp: React.FC<{ word: string; color: string; hit: number; x: number; y: number; size: number; fontSize?: number }> = ({
  word, color, hit, x, y, size, fontSize = 158,
}) => {
  const frame = useCurrentFrame();
  const land = interpolate(frame, [hit - 3, hit], [0, 1], clamp);
  if (land === 0) return null;
  return (
    <svg
      width="760"
      height="280"
      viewBox="0 0 760 280"
      style={{
        position: "absolute",
        left: x - 380,
        top: y - 140,
        mixBlendMode: "multiply",
        opacity: land * 0.93,
        transform: `rotate(-10.5deg) skewX(-4deg) scale(${interpolate(land, [0, 1], [size * 1.53, size])})`,
      }}
    >
      <defs>
        <filter id="ink" x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4" result="wave" />
          <feDisplacementMap in="SourceGraphic" in2="wave" scale="7" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="2" seed="11" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.6" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" result="worn" />
          <feGaussianBlur in="worn" stdDeviation="0.7" />
        </filter>
      </defs>
      <g filter="url(#ink)">
        <rect x="24" y="24" width="712" height="232" rx="10" fill="none" stroke={color} strokeWidth="15" />
        <text
          x="380"
          y={140 + fontSize * 0.355}
          textAnchor="middle"
          textLength="600"
          lengthAdjust="spacingAndGlyphs"
          fontFamily={jakarta}
          fontWeight="700"
          fontSize={fontSize}
          fill={color}
        >
          {word}
        </text>
      </g>
    </svg>
  );
};

const PaperHeard: React.FC = () => {
  const frame = useCurrentFrame();
  const start = t.heard - 24;
  const push = interpolate(frame, [start, t.end], [1.05, 1.14], clamp);
  const since = frame - t.heard;
  const shake = since >= 0 && since < 9 ? (1 - since / 9) * 7 : 0;
  return (
    <Cinema>
      <div
        style={{
          position: "absolute",
          width: W,
          height: 804,
          transformOrigin: "75% 55%",
          transform: `translate(${shake * (random(`x${frame}`) - 0.5)}px, ${shake * random(`y${frame}`)}px) scale(${push + (shake / 7) * 0.012})`,
        }}
      >
        <Img src={staticFile("heard/clips/paper.png")} style={{ width: W, height: 804 }} />
        <Stamp word="HEARD" color="#1C6B47" hit={t.heard} x={1530} y={475} size={0.82} />
      </div>
      <AbsoluteFill
        style={{
          background: `linear-gradient(100deg, transparent 30%, rgba(255,240,214,0.14) ${interpolate(frame, [start, t.end], [35, 75])}%, transparent 90%)`,
        }}
      />
    </Cinema>
  );
};

/** One line of text in the lower black bar. */
const BarText: React.FC<{ children: string; from: number; to: number }> = ({ children, from, to }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 138,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: DISPLAY,
        fontWeight: 600,
        fontSize: 58,
        letterSpacing: "-0.02em",
        color: "#F4F1EC",
        opacity: inOut(frame, from, to, 8),
      }}
    >
      {children}
    </div>
  );
};

/** Caption over the app, for people who don't read Hindi or watch without sound. */
const Caption: React.FC<{ children: React.ReactNode; from: number; to: number; tag?: string }> = ({ children, from, to, tag }) => {
  const frame = useCurrentFrame();
  const show = inOut(frame, from, to, 9);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 58, display: "flex", justifyContent: "center", opacity: show }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 22,
          background: "rgba(28,25,23,0.94)",
          color: "#FAFAF9",
          borderRadius: 18,
          padding: "20px 34px",
          fontFamily: DISPLAY,
          fontWeight: 600,
          fontSize: 38,
          letterSpacing: "-0.015em",
          boxShadow: "0 18px 50px rgba(28,25,23,0.28)",
          transform: `translateY(${(1 - ramp(frame, from, 14)) * 18}px)`,
        }}
      >
        {children}
        {tag && (
          <span style={{ fontFamily: TEXT, fontSize: 25, fontWeight: 500, color: C.amber, letterSpacing: 0 }}>{tag}</span>
        )}
      </div>
    </div>
  );
};

// ---------- scenes ----------

const ParakhDid: React.FC = () => {
  const frame = useCurrentFrame();
  const open = ramp(frame, t.did, 16, SMOOTH);
  const text = ramp(frame, t.did + 5, 12);
  const settle = ramp(frame, t.did - 1, 11, SMOOTH); // picks the logo up at the size the microphone shot leaves it
  return (
    <AbsoluteFill style={{ background: "#F5F3E6", alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 40, opacity: 1 - ramp(frame, t.overview - 6, 7, SMOOTH) }}>
        <div style={{ transform: `scale(${interpolate(settle, [0, 1], [2.52, 1])})` }}>
          <Mark size={124} level={0.8 * (1 - ramp(frame, t.did + 10, 30))} />
        </div>
        <div
          style={{
            fontFamily: DISPLAY,
            fontWeight: 700,
            fontSize: 124,
            letterSpacing: "-0.035em",
            color: C.ink,
            opacity: text,
            clipPath: `inset(-20% ${(1 - text) * 100}% -20% 0)`,
            marginRight: `${(1 - text) * -660}px`,
          }}
        >
          Parakh did.
        </div>
      </div>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 138 * (1 - open), background: "#000" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 138 * (1 - open), background: "#000" }} />
    </AbsoluteFill>
  );
};

const Overview: React.FC = () => {
  const frame = useCurrentFrame();
  const click = t.startClick;
  const move = ramp(frame, click - 32, 24, SMOOTH);
  return (
    <Screen
      src="heard/ui/ui-overview.png"
      keys={[
        { f: t.overview + 4, x: 800, y: 450, z: 1 },
        { f: t.overview + 32, x: 685, y: 500, z: 1.74 },
        { f: click - 34, x: 680, y: 545, z: 1.78 },
        { f: click - 10, x: 660, y: 655, z: 1.7 },
      ]}
    >
      {HeaderNumber}
      <Spotlight x={405} y={532} w={537} h={79} amount={inOut(frame, t.overview + 27, click - 24, 8)} />
      <Cursor
        x={interpolate(move, [0, 1], [900, 530])}
        y={interpolate(move, [0, 1], [840, 750])}
        press={ramp(frame, click, 14)}
        opacity={ramp(frame, click - 32, 8)}
      />
    </Screen>
  );
};

/** The first seconds of the call in the real app, moving in until only the sound is left. */
const CallInApp: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Screen
      src="heard/ui/ui-speaking.png"
      keys={[
        { f: t.call + 4, x: 800, y: 450, z: 1.12 },
        { f: t.stage + 12, x: 680, y: 464, z: 1.95 },
      ]}
    >
      {HeaderNumber}
      <div style={{ position: "absolute", left: 440, top: 384, width: 480, height: 160, background: "#fff" }}>
        <Bars level={levelAt(lines[0], frame)} color={C.brand} height={160} />
      </div>
    </Screen>
  );
};

const STAGE_AT = t.stage;

const GapChip: React.FC = () => {
  const frame = useCurrentFrame();
  const flip = ramp(frame, t.confirmed, 12);
  const done = frame >= t.confirmed + 2;
  const color = done ? C.greenBright : C.amber;
  const pop = 1 + 0.045 * Math.sin(Math.PI * Math.min(1, flip));
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        bottom: 84,
        transform: `translateX(-50%) scale(${pop})`,
        opacity: ramp(frame, t.chip, 14),
        display: "flex",
        alignItems: "center",
        gap: 24,
        padding: "22px 34px",
        borderRadius: 18,
        background: "#292524",
        border: `2px solid ${done ? "#3C7A5C" : "#4B4540"}`,
        whiteSpace: "nowrap",
        fontFamily: TEXT,
        fontSize: 31,
      }}
    >
      <span
        style={{
          width: 44,
          height: 44,
          borderRadius: 99,
          background: color,
          color: C.ink,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 28,
        }}
      >
        {done ? (
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 12.5 L10 18 L19.5 7" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - flip} />
          </svg>
        ) : (
          "?"
        )}
      </span>
      <span style={{ color: "#FAFAF9", fontWeight: 500 }}>Handles pricing objections &amp; CRM follow-ups</span>
      <span style={{ color, fontWeight: 600 }}>{done ? "Confirmed on the call" : "Missing from his resume"}</span>
    </div>
  );
};

const CallStage: React.FC = () => {
  const frame = useCurrentFrame();
  const current = [...lines].reverse().find((line) => frame >= line.start - 3) ?? lines[0];
  const isVikram = current.who === "vikram";
  const color = isVikram ? C.greenBright : C.brandBright;
  const part = [...current.parts].reverse().find((p) => frame >= p.start - 3) ?? current.parts[0];
  const words = part.text.split(" ");
  const total = part.text.length;
  let passed = 0;
  const lift = ramp(frame, STAGE_AT + 6, 20, SMOOTH);
  const level = levelAt(current, frame);
  return (
    <AbsoluteFill style={{ background: C.ink, opacity: ramp(frame, STAGE_AT, 14, SMOOTH) }}>
      <AbsoluteFill style={{ opacity: 1 - ramp(frame, t.score - 8, 9, SMOOTH) }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 60% 46% at 50% ${interpolate(lift, [0, 1], [50, 32])}%, ${color}${isVikram ? "24" : "2E"}, transparent 72%)`,
          opacity: 0.55 + level * 0.45,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: interpolate(lift, [0, 1], [540, 330]) - 190 }}>
        <Bars level={level} color={color} height={380} bar={19} gap={14} seed={isVikram ? 3 : 0} />
      </div>
      {current.index > 0 && (
        <div style={{ position: "absolute", left: 160, right: 160, top: 560, textAlign: "center" }}>
          <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 30, color, marginBottom: 20 }}>
            {isVikram ? "Vikram" : "Asha"}
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 68, lineHeight: 1.3, color: "#FAFAF9", letterSpacing: "-0.01em" }}>
            {words.map((word, i) => {
              const at = part.start + (passed / total) * (part.end - part.start) * 0.92;
              passed += word.length + 1;
              return (
                <span key={`${part.start}-${i}`} style={{ opacity: 0.22 + 0.78 * ramp(frame, at - 2, 6) }}>
                  {word}{" "}
                </span>
              );
            })}
          </div>
          <div style={{ fontFamily: TEXT, fontSize: 38, color: C.soft, marginTop: 20, opacity: ramp(frame, part.start, 10) }}>
            {part.english}
          </div>
        </div>
      )}
      <GapChip />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Scorecard: React.FC = () => {
  const frame = useCurrentFrame();
  const line = ramp(frame, t.score + 24, 18, SMOOTH);
  const second = ramp(frame, t.score + 41, 10, SMOOTH);
  return (
    <Screen
      src="heard/ui/ui-score-tall.png"
      height={1800}
      keys={[
        { f: t.score, x: 690, y: 440, z: 1.66 },
        { f: t.scoreQuote - 10, x: 690, y: 452, z: 1.84 },
        { f: t.scoreQuote + 12, x: 684, y: 880, z: 1.84 },
        { f: t.scoreProof - 8, x: 684, y: 884, z: 1.88 },
        { f: t.scoreProof + 14, x: 1262, y: 1000, z: 1.84 },
        { f: t.list, x: 1262, y: 1004, z: 1.88 },
      ]}
    >
      {HeaderNumber}
      <div style={{ position: "absolute", left: 612, top: 555, height: 4, width: 318 * line, background: C.brand, borderRadius: 4 }} />
      <div style={{ position: "absolute", left: 405, top: 581, height: 4, width: 156 * second, background: C.brand, borderRadius: 4 }} />
      <Spotlight x={373} y={865} w={621} h={84} amount={inOut(frame, t.scoreQuote + 8, t.scoreProof - 5, 8)} color={C.greenBright} />
      <Spotlight x={1022} y={946} w={510} h={134} amount={ramp(frame, t.scoreProof + 10, 8)} color={C.greenBright} />
    </Screen>
  );
};

const CallEveryone: React.FC = () => {
  const frame = useCurrentFrame();
  const click = t.listClick;
  const end = t.langs + 12;
  const last = runTimes[runTimes.length - 1][1] as number;
  const now = interpolate(frame, [click + 2, end], [0, last + 300], clamp);
  const shot = [...runTimes].reverse().find(([, ms]) => (ms as number) <= now) ?? runTimes[0];
  const src = frame < click + 2 ? "heard/ui/list-before.png" : `heard/run/${(shot[0] as string).replace(".png", ".jpg")}`;
  const move = ramp(frame, click - 28, 22, SMOOTH);
  return (
    <Screen
      src={src}
      height={1500}
      keys={[
        { f: t.list + 4, x: 800, y: 450, z: 1 },
        { f: click - 4, x: 719, y: 420, z: 1.42 },
        { f: click + 22, x: 719, y: 470, z: 1.42 },
        { f: end, x: 719, y: 1180, z: 1.42 },
      ]}
    >
      {Array.from({ length: 15 }, (_, i) => (
        <Blur key={i} x={438} y={(frame < click + 2 ? 484 : 471) + i * 71 - 9} w={128} h={18} />
      ))}
      <Blur x={1256} y={220} w={138} h={22} />
      <Cursor
        x={interpolate(move, [0, 1], [980, 715])}
        y={interpolate(move, [0, 1], [560, 350])}
        press={ramp(frame, click, 14)}
        opacity={Math.min(ramp(frame, click - 28, 8), 1 - ramp(frame, click + 14, 8))}
      />
    </Screen>
  );
};

export const LANGUAGES: Record<string, string> = {
  hi: "हिन्दी", ta: "தமிழ்", bn: "বাংলা", te: "తెలుగు", mr: "मराठी",
  kn: "ಕನ್ನಡ", gu: "ગુજરાતી", ml: "മലയാളം", pa: "ਪੰਜਾਬੀ", od: "ଓଡ଼ିଆ",
};

const Languages: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, opacity: ramp(frame, t.langs, 12, SMOOTH) }}>
      <div
        style={{
          position: "absolute",
          inset: "120px 90px 210px",
          display: "grid",
          gridTemplateColumns: "repeat(5, 1fr)",
          gridTemplateRows: "1fr 1fr",
          transform: `scale(${interpolate(frame, [t.langs, t.silence], [1.06, 1], clamp)})`,
        }}
      >
        {hellos.map((hello, i) => {
          const lit = ramp(frame, hello.start - 2, 8);
          const level = levelAt(hello, frame);
          const after = frame > hello.end ? 0.22 : 0;
          return (
            <div key={hello.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 }}>
              <Bars level={Math.max(level, after)} color={lit > 0.5 ? C.brandBright : "#4B4540"} count={17} bar={8} gap={6} height={170} seed={i * 1.3} />
              <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 52, lineHeight: 1.4, color: "#FAFAF9", opacity: 0.2 + 0.8 * lit }}>
                {LANGUAGES[hello.id]}
              </div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute", left: 0, right: 0, bottom: 92, textAlign: "center", fontFamily: DISPLAY, fontWeight: 600,
          fontSize: 52, letterSpacing: "-0.02em", color: "#FAFAF9", opacity: ramp(frame, t.langs + 10, 12),
        }}
      >
        Everyone gets asked. In their own language.
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const rise = (delay: number) => {
    const v = ramp(frame, t.end + delay, 20);
    return { opacity: v, transform: `translateY(${(1 - v) * 16}px)` };
  };
  return (
    <AbsoluteFill style={{ background: C.paper, alignItems: "center", justifyContent: "center", opacity: 1 - ramp(frame, t.total - 8, 8, SMOOTH) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 34, ...rise(0) }}>
        <Mark size={118} level={0.7} />
        <Wordmark size={112} />
      </div>
      <div style={{ marginTop: 44, fontFamily: DISPLAY, fontWeight: 600, fontSize: 50, letterSpacing: "-0.02em", color: C.ink, ...rise(9) }}>
        Hear the candidate, not just the PDF.
      </div>
      <div style={{ marginTop: 46, padding: "20px 38px", borderRadius: 16, background: C.ink, color: "#fff", fontFamily: TEXT, fontWeight: 600, fontSize: 38, ...rise(18) }}>
        parakh-voice.vercel.app
      </div>
      <div style={{ position: "absolute", bottom: 74, textAlign: "center", fontFamily: TEXT, fontSize: 29, lineHeight: 1.6, color: C.muted, ...rise(27) }}>
        Built on Sarvam AI: Vision, Saaras, Prism, Sarvam 105B, Bulbul v4 Flash and Mayura
        <br />
        Every voice here is Bulbul v4 Flash. Vikram is a sample applicant. #SarvamYearEndHackathon
      </div>
    </AbsoluteFill>
  );
};

/** Shows its children only between two frames, without shifting their clock. */
const Between: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  return frame >= from && frame < to ? <>{children}</> : null;
};

const Clip: React.FC<{ from: number; to: number; src: string; rate: number }> = ({ from, to, src, rate }) => (
  <Sequence from={from} durationInFrames={to - from} layout="none">
    <Cinema>
      <OffthreadVideo muted playbackRate={rate} src={staticFile(src)} style={{ width: W, height: 804 }} />
    </Cinema>
  </Sequence>
);

/** `silent` is for the demo video, which reuses the opening and the ending with its own sound. */
export const HeardFilm: React.FC<{ silent?: boolean }> = ({ silent = false }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {!silent && <Audio src={staticFile("heard/mix.wav")} />}

      <Between from={0} to={t.stamp}>
        <Clip from={0} to={t.stamp} src="heard/clips/paper-slow.mp4" rate={1.65} />
      </Between>
      <Clip from={t.stamp} to={t.nobody} src="heard/clips/stamp-slow.mp4" rate={1.7} />
      <Between from={t.nobody} to={t.mic}>
        <BlackLine from={t.nobody + 2} to={t.mic}>Nobody asked him a thing.</BlackLine>
      </Between>
      <Clip from={t.mic} to={t.did} src="heard/clips/mic-logo.mp4" rate={1.55} />
      <Between from={t.did} to={t.overview + 10}><ParakhDid /></Between>

      <Between from={t.overview} to={t.call}>
        <div style={{ opacity: ramp(frame, t.overview, 10, SMOOTH) }}><Overview /></div>
      </Between>
      <Between from={t.call} to={STAGE_AT + 16}><CallInApp /></Between>
      <Between from={lines[0].start} to={STAGE_AT + 6}>
        <Caption from={lines[0].start} to={STAGE_AT + 6}>{lines[0].parts[0].english}</Caption>
      </Between>
      <Between from={STAGE_AT} to={t.score + 12}><CallStage /></Between>

      <Between from={t.score} to={t.list + 10}>
        <AbsoluteFill style={{ background: C.paper, opacity: ramp(frame, t.score, 12, SMOOTH) }}>
          <div style={{ opacity: 1 - ramp(frame, t.list - 7, 7, SMOOTH) }}><Scorecard /></div>
        </AbsoluteFill>
      </Between>
      <Between from={t.scoreQuote + 8} to={t.scoreProof + 4}>
        <Caption from={t.scoreQuote + 8} to={t.scoreProof + 4}>His own words, for the recruiter to judge</Caption>
      </Between>
      <Between from={t.list} to={t.langs + 14}>
        <div style={{ opacity: ramp(frame, t.list, 10, SMOOTH) }}><CallEveryone /></div>
      </Between>
      <Between from={t.listClick + 6} to={t.langs + 6}>
        <div
          style={{
            position: "absolute", left: 238, right: 0, bottom: 0, height: 300,
            background: `linear-gradient(to top, ${C.paper} 45%, rgba(250,250,249,0))`,
            opacity: ramp(frame, t.listClick + 6, 10),
          }}
        />
        <Caption from={t.listClick + 6} to={t.langs + 6} tag="Test run">One press goes down the whole list</Caption>
      </Between>
      <Between from={t.langs} to={t.silence}><Languages /></Between>

      <Between from={t.silence} to={t.heard - 24}>
        <BlackLine from={t.back} to={t.heard - 24}>He may not get the job.</BlackLine>
      </Between>
      <Between from={t.heard - 24} to={t.end}>
        <PaperHeard />
        <BarText from={t.gotHeard} to={t.end + 20}>But he got heard.</BarText>
      </Between>
      <Between from={t.end} to={t.total}><EndCard /></Between>
    </AbsoluteFill>
  );
};
