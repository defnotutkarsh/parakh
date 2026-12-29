/**
 * The fast cut of "Heard", about 32 s, for feeds. Works wide (1920x1080) and vertical (1080x1920).
 * Timing comes from short.json, which scripts/build-heard-short.mjs makes.
 * Google Flow shots are optional: each one falls back to a built-in shot until its file exists.
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  random,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import short from "./short.json";
import runTimes from "../../public/heard/run/times.json";
import {
  Bars, C, Cursor, DISPLAY, LANGUAGES, Mark, SMOOTH, Spotlight, Stamp, TEXT, Wordmark, clamp, inOut, levelAt, ramp,
} from "./HeardFilm";

const { t, lines, hellos } = short;
const flow = short.flow as Partial<Record<"stamp" | "phone" | "talk" | "smile" | "crowd", { file: string; from: number; length: number }>>;

export const SHORT_FRAMES = t.total;

const useTall = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

const Between: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  return frame >= from && frame < to ? <>{children}</> : null;
};

// ---------- cinema shots ----------

const BAND = 804;
const bandTop = (tall: boolean) => (tall ? 470 : 138);

const Band: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <div style={{ position: "absolute", left: 0, right: 0, top: bandTop(useTall()), height: BAND, overflow: "hidden" }}>{children}</div>
  </AbsoluteFill>
);

/** Words under a cinema shot. */
const Under: React.FC<{ children: string; from: number; to: number; mark?: boolean }> = ({ children, from, to, mark }) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  return (
    <div
      style={{
        position: "absolute",
        left: tall ? 70 : 0,
        right: tall ? 70 : 0,
        top: bandTop(tall) + BAND + (tall ? 64 : 0),
        height: tall ? undefined : 138,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: tall ? "column" : "row",
        gap: 28,
        textAlign: "center",
        textWrap: "balance",
        fontFamily: DISPLAY,
        fontWeight: 700,
        fontSize: tall ? 88 : 68,
        lineHeight: 1.12,
        letterSpacing: "-0.03em",
        color: "#F4F1EC",
        opacity: inOut(frame, from, to, 5),
      }}
    >
      {mark && <Mark size={tall ? 104 : 74} level={0.8} />}
      {children}
    </div>
  );
};

/** The resume. Plain, or with the green stamp landing on frame `hit`. */
const PaperShot: React.FC<{ from: number; to: number; hit?: number }> = ({ from, to, hit }) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  const since = hit === undefined ? -1 : frame - hit;
  const shake = since >= 0 && since < 7 ? 1 - since / 7 : 0;
  const push = interpolate(frame, [from, to], tall ? [1, 1.05] : [1.06, 1.15], clamp) + shake * 0.008;
  const stamp = tall ? { x: 1190, y: 520, size: 0.76 } : { x: 1530, y: 475, size: 0.82 };
  return (
    <Band>
      <div
        style={{
          position: "absolute",
          left: tall ? 540 - 1035 : 0,
          width: 1920,
          height: BAND,
          transformOrigin: tall ? "1060px 420px" : "1440px 442px",
          transform: `translate(${shake * 5 * (random(`x${frame}`) - 0.5)}px, ${shake * 4 * (random(`y${frame}`) - 0.5)}px) scale(${push})`,
        }}
      >
        <Img src={staticFile("heard/clips/paper.png")} style={{ width: 1920, height: BAND }} />
        {hit !== undefined && <Stamp word="HEARD" color="#1C6B47" hit={hit} {...stamp} />}
      </div>
    </Band>
  );
};

/** A video filling the cinema band. `focus` is the point to keep in the middle when the frame is narrow, 0 to 1. */
const BandClip: React.FC<{ src: string; from: number; to: number; start?: number; rate?: number; focus?: number }> = ({
  src, from, to, start = 0, rate = 1, focus = 0.5,
}) => {
  const { fps } = useVideoConfig();
  return (
    <Sequence from={from} durationInFrames={to - from} layout="none">
      <Band>
        <OffthreadVideo
          muted
          src={staticFile(src)}
          startFrom={Math.round(start * fps)}
          playbackRate={rate}
          style={{ width: "100%", height: BAND, objectFit: "cover", objectPosition: `${focus * 100}% 50%` }}
        />
      </Band>
    </Sequence>
  );
};

const BlackLine: React.FC<{ children: string; from: number; to: number }> = ({ children, from, to }) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  return (
    <AbsoluteFill style={{ background: "#000", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          padding: "0 80px", textAlign: "center", textWrap: "balance", fontFamily: DISPLAY, fontWeight: 700,
          fontSize: tall ? 104 : 96, lineHeight: 1.12, letterSpacing: "-0.03em", color: "#F4F1EC",
          opacity: inOut(frame, from, to, 5), transform: `scale(${interpolate(frame, [from, to], [1, 1.04], clamp)})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

// ---------- the real app ----------

interface Key {
  f: number;
  x: number;
  y: number;
  /** How many app pixels fit across the picture. Smaller is closer. */
  span: number;
}

/** Full screen when wide; a rounded panel under the headline when vertical. */
const AppView: React.FC<{ src: string; height: number; wide: Key[]; tall: Key[]; children?: React.ReactNode }> = ({
  src, height, wide, tall, children,
}) => {
  const frame = useCurrentFrame();
  const isTall = useTall();
  const box = isTall ? { left: 40, top: 560, w: 1000, h: 1020 } : { left: 0, top: 0, w: 1920, h: 1080 };
  const keys = isTall ? tall : wide;
  const at = (pick: (key: Key) => number) =>
    keys.length === 1 ? pick(keys[0]) : interpolate(frame, keys.map((k) => k.f), keys.map(pick), { ...clamp, easing: SMOOTH });
  const scale = box.w / at((k) => k.span);
  const left = Math.min(0, Math.max(box.w - 1600 * scale, box.w / 2 - at((k) => k.x) * scale));
  const top = Math.min(0, Math.max(box.h - height * scale, box.h / 2 - at((k) => k.y) * scale));
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div
        style={{
          position: "absolute", left: box.left, top: box.top, width: box.w, height: box.h, overflow: "hidden",
          borderRadius: isTall ? 44 : 0, background: C.paper,
        }}
      >
        <div style={{ position: "absolute", width: 1600, height, transformOrigin: "0 0", transform: `translate(${left}px, ${top}px) scale(${scale})` }}>
          <Img src={staticFile(src)} style={{ width: 1600, height, display: "block" }} />
          {children}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** The line that explains a scene: a pill over the app when wide, a headline above it when vertical. */
const Say: React.FC<{ from: number; to: number; children: string; tag?: string; who?: string; hindi?: string }> = ({
  from, to, children, tag, who, hindi,
}) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  const show = inOut(frame, from, to, 5);
  const lift = `translateY(${(1 - ramp(frame, from, 9)) * 22}px)`;
  if (tall) {
    return (
      <div style={{ position: "absolute", left: 60, right: 60, top: 190, height: 330, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 18, textAlign: "center", opacity: show, transform: lift }}>
        {(who || tag) && <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 38, color: who ? C.brandBright : C.amber }}>{who ?? tag}</span>}
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 82, lineHeight: 1.12, letterSpacing: "-0.03em", color: "#FAFAF9", textWrap: "balance" }}>{children}</span>
        {hindi && <span style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 42, color: C.soft }}>{hindi}</span>}
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 60, display: "flex", justifyContent: "center", opacity: show }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26, padding: "24px 44px", borderRadius: 24, background: "rgba(28,25,23,0.96)", boxShadow: "0 18px 50px rgba(28,25,23,0.3)", transform: lift, whiteSpace: "nowrap" }}>
        {who && <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: C.brandBright }}>{who}</span>}
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 56, letterSpacing: "-0.025em", color: "#FAFAF9" }}>{children}</span>
        {tag && <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, color: C.amber }}>{tag}</span>}
      </div>
    </div>
  );
};

const AshaAsks: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <AppView
        src="heard/ui/ui-speaking.png"
        height={900}
        wide={[{ f: t.call, x: 690, y: 492, span: 940 }, { f: t.answer, x: 680, y: 480, span: 760 }]}
        tall={[{ f: t.call, x: 680, y: 530, span: 630 }, { f: t.answer, x: 680, y: 505, span: 560 }]}
      >
        <div style={{ position: "absolute", left: 440, top: 384, width: 480, height: 160, background: "#fff" }}>
          <Bars level={levelAt(lines[0], frame)} color={C.brand} height={160} />
        </div>
      </AppView>
      <Say from={lines[0].start - 4} to={t.answer + 4} who="Asha" hindi={lines[0].parts[0].text}>{lines[0].parts[0].english}</Say>
    </>
  );
};

const Chip: React.FC<{ stacked?: boolean; style?: React.CSSProperties }> = ({ stacked, style }) => {
  const frame = useCurrentFrame();
  const tall = stacked ?? useTall();
  const done = frame >= t.confirmed;
  const pop = done ? 1 + 0.16 * Math.exp(-(frame - t.confirmed) / 5) : 1;
  const color = done ? C.greenBright : C.amber;
  return (
    <div
      style={{
        position: "absolute", left: "50%", bottom: tall ? 380 : 76, transform: `translateX(-50%) scale(${pop})`,
        display: "flex", flexDirection: tall ? "column" : "row", alignItems: "center", gap: tall ? 10 : 24,
        padding: tall ? "30px 48px" : "24px 38px", borderRadius: 24, whiteSpace: "nowrap", fontFamily: TEXT, fontSize: tall ? 40 : 36,
        background: done ? "#1D3A2D" : "#292524", border: `3px solid ${done ? C.greenBright : "#4B4540"}`,
        boxShadow: done ? `0 0 ${90 * Math.exp(-(frame - t.confirmed) / 12) + 20}px rgba(127,209,166,0.45)` : "none",
        ...style,
      }}
    >
      <span style={{ color: "#FAFAF9", fontWeight: 500 }}>Handles pricing objections</span>
      <span style={{ color, fontWeight: 700 }}>{done ? "✓ Confirmed on the call" : "Missing from his resume"}</span>
    </div>
  );
};

const Draft: React.FC = () => {
  const tall = useTall();
  return (
    <div style={{ position: "absolute", top: tall ? 150 : 40, left: 0, right: tall ? 0 : 52, textAlign: tall ? "center" : "right", fontFamily: TEXT, fontSize: 25, color: C.amber }}>
      Draft: computer voice standing in for Vikram
    </div>
  );
};

/** The person on the other end. Listening and starting to answer, then smiling when it lands. */
const Face: React.FC<{ standIn: boolean }> = ({ standIn }) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  const smiling = frame >= t.smile;
  const answering = frame >= lines[1].start - 2;
  const line = answering ? lines[1] : lines[0];
  // The smile belongs to the last sentence from its very first frame
  const part = smiling ? line.parts[line.parts.length - 1] : [...line.parts].reverse().find((p) => frame >= p.start - 2) ?? line.parts[0];
  const words = part.text.split(" ");
  let passed = 0;
  const lit = words.map((word) => {
    const at = part.start + (passed / part.text.length) * (part.end - part.start) * 0.9;
    passed += word.length + 1;
    return 0.35 + 0.65 * ramp(frame, at - 2, 4);
  });
  const hindi = words.map((word, i) => <span key={`${part.start}-${i}`} style={{ opacity: lit[i] }}>{word} </span>);
  const top = bandTop(tall);
  return (
    <>
      {smiling
        ? flow.smile && <BandClip src={flow.smile.file} from={t.smile} to={t.score} start={flow.smile.from} focus={0.74} />
        : flow.talk && <BandClip src={flow.talk.file} from={t.face} to={t.faceEnd} start={flow.talk.from} focus={0.74} />}
      {smiling && !tall ? (
        // The dark window on his left is the place for the words
        <div style={{ position: "absolute", left: 186, width: 600, top: top + 150, textAlign: "center" }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 112, lineHeight: 1.25, color: "#FAFAF9", whiteSpace: "nowrap", textShadow: "0 4px 30px rgba(0,0,0,0.7)" }}>{hindi}</div>
          <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 48, color: "#E3DED8", textShadow: "0 2px 16px rgba(0,0,0,0.8)" }}>{part.english}</div>
        </div>
      ) : (
        <div
          style={{
            position: "absolute", left: 60, right: 60, top: top + BAND + (tall ? 46 : 0), height: tall ? undefined : 138,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: tall ? 14 : 0, textAlign: "center",
          }}
        >
          {tall && <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: answering ? C.greenBright : C.brandBright }}>{answering ? "Vikram" : "Asha"}</span>}
          <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: tall ? (smiling ? 104 : 72) : 54, lineHeight: 1.24, color: "#FAFAF9", textWrap: "balance" }}>{hindi}</span>
          <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: tall ? 46 : 36, lineHeight: 1.25, color: "#D9D3CC", textWrap: "balance" }}>{part.english}</span>
        </div>
      )}
      {smiling && <Chip stacked style={tall ? { bottom: "auto", top: 262 } : { left: 486, bottom: 230 }} />}
      {standIn && answering && <Draft />}
    </>
  );
};

const HeAnswers: React.FC<{ standIn: boolean }> = ({ standIn }) => {
  const frame = useCurrentFrame();
  const tall = useTall();
  const line = lines[1];
  const level = levelAt(line, frame);
  const part = [...line.parts].reverse().find((p) => frame >= p.start - 2) ?? line.parts[0];
  const last = part === line.parts[line.parts.length - 1];
  const words = part.text.split(" ");
  let passed = 0;
  const punch = 1 + 0.07 * Math.exp(-Math.max(0, frame - part.start + 2) / 4);
  const size = (tall ? 88 : 92) * (last ? 1.45 : 1);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 46% at 50% ${tall ? 30 : 28}%, ${C.greenBright}30, transparent 72%)`, opacity: 0.35 + level * 0.65 }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: tall ? 330 : 60 }}>
        <Bars level={level} color={C.greenBright} height={tall ? 460 : 420} bar={tall ? 17 : 24} gap={tall ? 11 : 17} seed={3} />
      </div>
      <div style={{ position: "absolute", left: tall ? 60 : 120, right: tall ? 60 : 120, top: tall ? 860 : 500, textAlign: "center", transform: `scale(${punch})` }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: size, lineHeight: 1.25, letterSpacing: "-0.015em", color: "#FAFAF9", textWrap: "balance" }}>
          {words.map((word, i) => {
            const at = part.start + (passed / part.text.length) * (part.end - part.start) * 0.9;
            passed += word.length + 1;
            return <span key={`${part.start}-${i}`} style={{ opacity: 0.25 + 0.75 * ramp(frame, at - 2, 4) }}>{word} </span>;
          })}
        </div>
        <div style={{ marginTop: tall ? 28 : 18, fontFamily: TEXT, fontWeight: 500, fontSize: tall ? 52 : 50, lineHeight: 1.3, color: "#E3DED8", textWrap: "balance" }}>{part.english}</div>
      </div>
      <Chip />
      {standIn && <Draft />}
    </AbsoluteFill>
  );
};

const Verdict: React.FC = () => {
  const frame = useCurrentFrame();
  const line = ramp(frame, t.score + 14, 16, SMOOTH);
  const second = ramp(frame, t.score + 28, 8, SMOOTH);
  return (
    <>
      <AppView
        src="heard/ui/ui-score-tall.png"
        height={1800}
        wide={[
          { f: t.score, x: 690, y: 462, span: 940 },
          { f: t.quote - 6, x: 690, y: 462, span: 860 },
          { f: t.quote + 6, x: 684, y: 915, span: 960 },
          { f: t.list, x: 684, y: 915, span: 900 },
        ]}
        tall={[
          { f: t.score, x: 684, y: 548, span: 680 },
          { f: t.quote - 6, x: 684, y: 548, span: 660 },
          { f: t.quote + 6, x: 684, y: 905, span: 680 },
          { f: t.list, x: 684, y: 905, span: 660 },
        ]}
      >
        <div style={{ position: "absolute", left: 612, top: 555, height: 4, width: 318 * line, background: C.brand, borderRadius: 4 }} />
        <div style={{ position: "absolute", left: 405, top: 581, height: 4, width: 156 * second, background: C.brand, borderRadius: 4 }} />
        <Spotlight x={373} y={865} w={621} h={84} amount={ramp(frame, t.quote + 4, 6)} color={C.greenBright} />
      </AppView>
      <Say from={t.score + 4} to={t.quote + 2}>One gap doesn’t reject him.</Say>
      <Say from={t.quote + 4} to={t.list + 2}>His words. Your decision.</Say>
    </>
  );
};

/** Blurs a strip of the screenshot under it. Used on phone numbers. */
const Blur: React.FC<{ x: number; y: number; w: number; h: number }> = ({ x, y, w, h }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, backdropFilter: "blur(5px)" }} />
);

const WholeList: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const last = runTimes[runTimes.length - 1][1] as number;
  const now = interpolate(frame, [t.listClick + 2, t.langs - 6], [0, last], clamp);
  const running = frame >= t.listClick + 2;
  const shot = [...runTimes].reverse().find(([, ms]) => (ms as number) <= now) ?? runTimes[0];
  const src = running ? `heard/run/${(shot[0] as string).replace(".png", ".jpg")}` : "heard/ui/list-before.png";
  const firstNumber = running ? 471 : 484;
  const move = ramp(frame, t.list - 4, 15, SMOOTH);
  const scroll = (span: number, x: number, from: number, to: number): Key[] => [
    { f: t.list, x, y: from, span: span * 1.08 },
    { f: t.listClick + 14, x, y: from, span },
    { f: t.langs, x, y: to, span },
  ];
  return (
    <>
      <AppView src={src} height={1500} wide={scroll(1060, 719, 470, 1180)} tall={scroll(720, 716, 530, 1120)}>
        {Array.from({ length: 15 }, (_, i) => <Blur key={i} x={438} y={firstNumber + i * 71 - 9} w={128} h={18} />)}
        <Blur x={1256} y={220} w={138} h={22} />
        <Cursor
          x={interpolate(move, [0, 1], [860, 715])}
          y={interpolate(move, [0, 1], [470, 350])}
          press={ramp(frame, t.listClick, 10)}
          opacity={1 - ramp(frame, t.listClick + 12, 8)}
        />
      </AppView>
      {flow.crowd && (
        <Sequence from={t.crowd} durationInFrames={t.langs - t.crowd}>
          <OffthreadVideo muted src={staticFile(flow.crowd.file)} startFrom={Math.round(flow.crowd.from * fps)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </Sequence>
      )}
      <Say from={t.list + 4} to={t.langs} tag="Test run">Then the whole list.</Say>
    </>
  );
};

const Languages: React.FC = () => {
  const frame = useCurrentFrame();
  const tall = useTall();
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div
        style={{
          position: "absolute", inset: tall ? "500px 50px 330px" : "50px 70px 210px", display: "grid",
          gridTemplateColumns: `repeat(${tall ? 2 : 5}, 1fr)`, gridTemplateRows: `repeat(${tall ? 5 : 2}, 1fr)`,
          transform: `scale(${interpolate(frame, [t.langs, t.silence], [1, 1.05], clamp)})`,
        }}
      >
        {hellos.map((hello, i) => {
          const lit = ramp(frame, hello.start - 1, 4);
          const level = Math.max(levelAt(hello, frame), frame > hello.end ? 0.4 : 0);
          return (
            <div key={hello.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: tall ? 4 : 22, transform: `scale(${1 + 0.14 * lit * Math.exp(-Math.max(0, frame - hello.start) / 5)})` }}>
              <Bars level={level} color={lit > 0.5 ? C.brandBright : "#4B4540"} count={17} bar={tall ? 9 : 10} gap={tall ? 7 : 8} height={tall ? 130 : 210} seed={i * 1.3} />
              <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: tall ? 60 : 64, lineHeight: 1.35, color: "#FAFAF9", opacity: 0.2 + 0.8 * lit }}>{LANGUAGES[hello.id]}</div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute", left: 60, right: 60, ...(tall ? { top: 250 } : { bottom: 72 }), textAlign: "center", textWrap: "balance",
          fontFamily: DISPLAY, fontWeight: 700, fontSize: tall ? 84 : 72, lineHeight: 1.12, letterSpacing: "-0.03em", color: "#FAFAF9",
        }}
      >
        Everyone gets asked. In their language.
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const tall = useTall();
  const rise = (delay: number) => {
    const v = ramp(frame, t.end + delay, 12);
    return { opacity: v, transform: `translateY(${(1 - v) * 16}px)` };
  };
  return (
    <AbsoluteFill style={{ background: C.paper, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ display: "flex", flexDirection: tall ? "column" : "row", alignItems: "center", gap: tall ? 40 : 38, ...rise(-6) }}>
        <Mark size={tall ? 190 : 136} level={0.7} />
        <Wordmark size={tall ? 140 : 130} />
      </div>
      <div style={{ marginTop: 44, padding: "0 90px", fontFamily: DISPLAY, fontWeight: 700, fontSize: tall ? 68 : 58, lineHeight: 1.2, letterSpacing: "-0.025em", color: C.ink, textWrap: "balance", ...rise(6) }}>
        Hear the candidate, not just the PDF.
      </div>
      <div style={{ marginTop: 50, padding: "24px 46px", borderRadius: 20, background: C.ink, color: "#fff", fontFamily: TEXT, fontWeight: 600, fontSize: tall ? 50 : 44, ...rise(16) }}>
        parakh-voice.vercel.app
      </div>
      <div style={{ position: "absolute", bottom: tall ? 330 : 66, left: 90, right: 90, fontFamily: TEXT, fontSize: tall ? 34 : 30, lineHeight: 1.5, color: C.muted, ...rise(26) }}>
        Built on Sarvam AI. Every voice here is Bulbul v4 Flash.
        <br />
        Vikram is a sample applicant. #SarvamYearEndHackathon
      </div>
    </AbsoluteFill>
  );
};

export interface HeardShortProps extends Record<string, unknown> {
  /** Turn off once the real voice is in. */
  standIn: boolean;
}

export const HeardShort: React.FC<HeardShortProps> = ({ standIn }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Audio src={staticFile("heard/short.wav")} />

    {/* Hook: a quiet page, stamped within the first second */}
    {flow.stamp ? (
      <BandClip src={flow.stamp.file} from={0} to={t.stamp} start={flow.stamp.from} />
    ) : (
      <Between from={0} to={t.stamp}><PaperShot from={0} to={t.stamp + 40} /></Between>
    )}
    <BandClip src="heard/clips/stamp-slow.mp4" from={t.stamp} to={t.phone} focus={0.515} />
    <Between from={t.stamp + 7} to={t.phone}><Under from={t.stamp + 7} to={t.phone + 6}>Nobody asked him a thing.</Under></Between>

    {flow.phone ? (
      <BandClip src={flow.phone.file} from={t.phone} to={t.call} start={flow.phone.from} />
    ) : (
      <BandClip src="heard/clips/mic-logo.mp4" from={t.phone} to={t.call} rate={0.7} focus={0.35} />
    )}
    <Between from={t.phone} to={t.call}><Under mark from={t.phone + 4} to={t.call + 6}>So Parakh called him.</Under></Between>

    <Between from={t.call} to={t.answer}><AshaAsks /></Between>
    <Between from={t.answer} to={t.score}><HeAnswers standIn={standIn} /></Between>
    {flow.talk && <Between from={t.face} to={t.faceEnd}><Face standIn={standIn} /></Between>}
    {flow.smile && <Between from={t.smile} to={t.score}><Face standIn={standIn} /></Between>}
    <Between from={t.score} to={t.list}><Verdict /></Between>
    <Between from={t.list} to={t.langs}><WholeList /></Between>
    <Between from={t.langs} to={t.silence}><Languages /></Between>

    <Between from={t.silence} to={t.paper}><BlackLine from={t.back} to={t.paper}>He may not get the job.</BlackLine></Between>
    <Between from={t.paper} to={t.end}>
      <PaperShot hit={t.heard} from={t.paper} to={t.end} />
      <Under from={t.gotHeard} to={t.end + 6}>But he got heard.</Under>
    </Between>
    <Between from={t.end} to={t.total}><EndCard /></Between>
  </AbsoluteFill>
);
