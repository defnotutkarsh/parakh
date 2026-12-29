/**
 * The hackathon demo: the opening and ending of "Heard" around a real, spoken interview.
 * The screen recording comes from scripts/record-demo.mjs, the timing from scripts/build-demo.mjs.
 */
import React from "react";
import { AbsoluteFill, Audio, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import {
  BlackLine, C, Cursor, DISPLAY, HeardFilm, OUT, SMOOTH, Spotlight, TEXT, clamp, inOut, ramp, useCamera, type CameraKey,
} from "./HeardFilm";
import film from "./timeline.json";
import demo from "./demo-timeline.json";
import resumeEvents from "../../public/demo/resume.json";
import callEvents from "../../public/demo/call.json";
import phoneEvents from "../../public/demo/phone.json";

const { t, lines, takes, fps, rate } = demo;
export const DEMO_FRAMES = t.total;
const CALL = "demo/call.mp4";
const RESUME = "demo/resume.mp4";
const PHONE = "demo/phone.mp4";

const Between: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  return frame >= from && frame < to ? <>{children}</> : null;
};

/** A stretch of the finished film, moved to `at`. */
const FromFilm: React.FC<{ from: number; to: number; at: number }> = ({ from, to, at }) => (
  <Sequence from={at} durationInFrames={to - from} layout="none">
    <Sequence from={-from} layout="none"><HeardFilm silent /></Sequence>
  </Sequence>
);

/** Part of a recording. `source` is in seconds; after `hold` frames the picture stands still. */
const Take: React.FC<{ src: string; from: number; to: number; source: number; speed?: number; hold?: number }> = ({
  src, from, to, source, speed = 1, hold,
}) => {
  const video = (
    <OffthreadVideo muted src={staticFile(src)} startFrom={Math.max(0, Math.round(source * fps))} playbackRate={speed}
      style={{ position: "absolute", width: 1600, height: 900 }} />
  );
  const still = hold ?? to - from;
  return (
    <Sequence from={from} durationInFrames={to - from} layout="none">
      <HoldAfter frames={still}>{video}</HoldAfter>
    </Sequence>
  );
};
const HoldAfter: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const frame = useCurrentFrame();
  return frame >= frames ? <Freeze frame={frames}>{children}</Freeze> : <>{children}</>;
};

/** The recorded app under a moving camera. x and y are in the app's own pixels (1600 x 900). */
const App: React.FC<{ keys: CameraKey[]; children: React.ReactNode }> = ({ keys, children }) => {
  const { scale, left, top } = useCamera(keys, 1600, 900);
  return (
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <div style={{ position: "absolute", width: 1600, height: 900, transformOrigin: "0 0", transform: `translate(${left}px, ${top}px) scale(${scale})` }}>
        {children}
      </div>
    </AbsoluteFill>
  );
};

const box = {
  background: "rgba(28,25,23,0.95)", color: "#FAFAF9", borderRadius: 18, fontFamily: DISPLAY, fontWeight: 600,
  letterSpacing: "-0.015em", boxShadow: "0 18px 50px rgba(28,25,23,0.28)",
} as const;

const Caption: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  if (frame < from || frame >= to) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 54, display: "flex", justifyContent: "center", opacity: inOut(frame, from, to, 8) }}>
      <div style={{ ...box, padding: "21px 36px", fontSize: 40, transform: `translateY(${(1 - ramp(frame, from, 14)) * 18}px)` }}>{children}</div>
    </div>
  );
};

const RecruiterSide: React.FC = () => {
  const half = t.many + 48;
  return (
    <>
      <Between from={t.many} to={half}><BlackLine from={t.many} to={half}>300 resumes for one job.</BlackLine></Between>
      <Between from={half} to={t.back}><BlackLine from={half} to={t.back}>Nobody can call everyone.</BlackLine></Between>
    </>
  );
};

type Aim = { x?: number; y?: number };
const aimOf = (events: { what: string; text?: string }[], text: string) => {
  const e = events.find((item) => item.what === "click" && item.text === text) as Aim;
  return { x: e.x ?? 0, y: e.y ?? 0 };
};
const Pointer: React.FC<{ at: number; to: Aim; from: Aim }> = ({ at, to, from }) => {
  const frame = useCurrentFrame();
  const move = ramp(frame, at - 24, 20, SMOOTH);
  return (
    <Cursor
      x={interpolate(move, [0, 1], [from.x ?? 0, to.x ?? 0])}
      y={interpolate(move, [0, 1], [from.y ?? 0, to.y ?? 0])}
      press={ramp(frame, at, 14)}
      opacity={Math.min(ramp(frame, at - 24, 6), 1 - ramp(frame, at + 12, 8))}
    />
  );
};

const AddResume: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: ramp(frame, t.resume, 10, SMOOTH) }}>
      <App
        keys={[
          { f: t.resume, x: 800, y: 450, z: 1 },
          { f: t.addClick - 4, x: 1010, y: 300, z: 1.35 },
          { f: t.drop - 14, x: 1010, y: 300, z: 1.35 },
          { f: t.drop + 12, x: 420, y: 330, z: 1.6 },
          { f: t.priyaClick, x: 420, y: 330, z: 1.6 },
          { f: t.priyaClick + 26, x: 930, y: 480, z: 1.24 },
          { f: t.overview, x: 930, y: 480, z: 1.27 },
        ]}
      >
        <Take src={RESUME} from={t.resume} to={t.overview + 10} source={t.resumeFrom} hold={t.priyaClick - t.resume + 26} />
        <Pointer at={t.addClick} from={{ x: 900, y: 420 }} to={aimOf(resumeEvents, "Add resumes")} />
        <Pointer at={t.priyaClick} from={{ x: 420, y: 520 }} to={aimOf(resumeEvents, "Priya Nair")} />
      </App>
      <Caption from={t.addClick + 6} to={t.priyaClick - 4}>Add a resume. Sarvam Document AI reads it.</Caption>
      <Caption from={t.priyaClick + 20} to={t.overview + 4}>Parakh finds what the resume leaves out.</Caption>
    </AbsoluteFill>
  );
};

const VikramOverview: React.FC = () => {
  const frame = useCurrentFrame();
  const start = aimOf(callEvents, "Start voice screen");
  return (
    <AbsoluteFill style={{ opacity: ramp(frame, t.overview, 10, SMOOTH) }}>
      <App
        keys={[
          { f: t.overview, x: 930, y: 440, z: 1.2 },
          { f: t.overview + 40, x: 700, y: 500, z: 1.62 },
          { f: t.startClick - 58, x: 700, y: 510, z: 1.64 },
          { f: t.startClick - 34, x: 690, y: 640, z: 1.6 },
        ]}
      >
        <Take src={CALL} from={t.overview} to={t.startClick - 60} source={0.4} hold={0} />
        <Take src={CALL} from={t.startClick - 60} to={t.call} source={t.overviewFrom + (t.startClick - 60 - t.overview) / fps} />
        <Pointer at={t.startClick} from={{ x: 860, y: 860 }} to={start} />
      </App>
      <Caption from={t.overview + 12} to={t.startClick - 48}>Vikram has 4 months of experience. The job asks for a year.</Caption>
      <Caption from={t.startClick - 44} to={t.call + 4}>A filter would drop him. Asha calls.</Caption>
    </AbsoluteFill>
  );
};

const Subtitle: React.FC = () => {
  const frame = useCurrentFrame();
  const line = [...lines].reverse().find((l) => frame >= l.start - 5);
  if (!line) return null;
  const part = [...line.parts].reverse().find((p) => frame >= p.start - 5) ?? line.parts[0];
  const asha = line.who === "asha";
  const show = ramp(frame, line.start - 5, 7);
  return (
    <div style={{ position: "absolute", left: 72, bottom: 30, width: 1000, ...box, borderRadius: 20, padding: "18px 32px 21px", opacity: show }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: TEXT, fontSize: 24, letterSpacing: 0, marginBottom: 9 }}>
        <span style={{ width: 14, height: 14, borderRadius: 9, background: asha ? C.brandBright : C.greenBright }} />
        <span style={{ color: asha ? C.brandBright : C.greenBright, fontWeight: 600 }}>{asha ? "Asha" : "Vikram"}</span>
        <span style={{ color: C.soft, fontWeight: 500 }}>
          {asha ? "Sarvam 105B writes, Bulbul v4 Flash speaks" : "Saaras v4 hears mixed Hindi and English"}
        </span>
      </div>
      <div style={{ fontSize: 36, lineHeight: 1.26, minHeight: 45, opacity: ramp(frame, part.start - 5, 6) }}>{part.english}</div>
    </div>
  );
};

const Call: React.FC = () => {
  const frame = useCurrentFrame();
  const role = inOut(frame, t.roleplay + 4, t.roleplay + 118, 10);
  return (
    <AbsoluteFill>
      <App
        keys={[
          { f: t.call - 6, x: 690, y: 640, z: 1.6 },
          { f: t.call + 26, x: 949, y: 534, z: 1.23 },
          { f: t.score, x: 949, y: 534, z: 1.26 },
        ]}
      >
        {lines.map((line, i) => (
          <Take key={line.file} src={CALL} from={line.cut} to={lines[i + 1]?.cut ?? t.score} source={line.clipFrom} speed={rate} />
        ))}
      </App>
      <div
        style={{
          position: "absolute", right: 72, top: 36, ...box, borderRadius: 14, padding: "13px 24px", fontFamily: TEXT, fontWeight: 500,
          letterSpacing: 0, fontSize: 25, opacity: ramp(frame, t.call + 20, 12),
        }}
      >
        Real call on the live site. Pauses trimmed.
      </div>
      {role > 0 && (
        <div style={{ position: "absolute", left: 72, top: 26, opacity: role }}>
          <div style={{ ...box, background: C.brand, padding: "17px 30px", fontSize: 34 }}>Sarvam Prism has heard enough. Part 2: a role-play.</div>
        </div>
      )}
      <Subtitle />
    </AbsoluteFill>
  );
};

const Score: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <App
        keys={[
          { f: t.score, x: 949, y: 534, z: 1.26 },
          { f: t.endClick, x: 949, y: 534, z: 1.26 },
          { f: t.card + 24, x: 945, y: 425, z: 1.33 },
          { f: t.quotes - 4, x: 945, y: 425, z: 1.36 },
          { f: t.quotes + 22, x: 700, y: 300, z: 1.62 },
          { f: t.proof - 6, x: 700, y: 300, z: 1.64 },
          { f: t.proof + 18, x: 1240, y: 440, z: 1.72 },
          { f: t.models, x: 1240, y: 440, z: 1.75 },
        ]}
      >
        <Take src={CALL} from={t.score} to={t.quotes - 18} source={t.scoreFrom} hold={t.quotes - 22 - t.score} />
        <Take src={CALL} from={t.quotes - 18} to={t.models + 10} source={t.scoreFrom + (t.quotes - 36 - t.score) / fps} hold={90} />
        <Pointer at={t.endClick} from={{ x: 700, y: 560 }} to={aimOf(callEvents, "End and score")} />
        <Spotlight x={1022} y={404} w={512} h={134} amount={inOut(frame, t.proof + 14, t.models + 2, 8)} color={C.greenBright} />
      </App>
      <Caption from={t.card + 8} to={t.quotes - 4}>Prism scores the call. Fixed rules decide, and show why.</Caption>
      <Caption from={t.quotes + 14} to={t.proof + 2}>Vikram’s own words, for the recruiter to judge.</Caption>
      <Caption from={t.proof + 18} to={t.models + 2}>Missing from his resume. Confirmed on the call.</Caption>
    </AbsoluteFill>
  );
};

const MODELS = [
  ["Document AI", "reads the resumes"],
  ["Sarvam 105B", "writes Asha’s questions, picks the quotes"],
  ["Saaras v4", "hears mixed speech like Hinglish"],
  ["Prism", "scores answers, starts the role-play"],
  ["Bulbul v4 Flash", "is Asha’s voice"],
  ["Mayura and Sarvam Translate", "translate transcripts and scorecards"],
];
const Models: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, opacity: ramp(frame, t.models, 10, SMOOTH), justifyContent: "center", padding: "0 170px" }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 84, letterSpacing: "-0.03em", color: "#FAFAF9", marginBottom: 46, opacity: ramp(frame, t.models + 6, 12) }}>
        Built on Sarvam
      </div>
      {MODELS.map(([model, job], i) => {
        const show = ramp(frame, t.models + 16 + i * 9, 14, OUT);
        return (
          <div
            key={model}
            style={{
              display: "flex", alignItems: "baseline", padding: "19px 0", borderTop: "1.5px solid #3A3531", opacity: show,
              transform: `translateX(${(1 - show) * -26}px)`,
            }}
          >
            <span style={{ width: 760, fontFamily: DISPLAY, fontWeight: 600, fontSize: 45, letterSpacing: "-0.02em", color: C.brandBright }}>{model}</span>
            <span style={{ fontFamily: TEXT, fontSize: 38, color: "#E7E2DC" }}>{job}</span>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- a normal phone call ----------

const OnThePhone: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence from={t.phone} durationInFrames={t.plivo - t.phone} layout="none">
        <div style={{ position: "absolute", left: 0, top: 138, width: 1920, height: 804, overflow: "hidden" }}>
          <OffthreadVideo muted src={staticFile("heard/flow/3-smile.mp4")} style={{ position: "absolute", width: 1920, height: 900, top: -40 }} />
        </div>
      </Sequence>
      <div
        style={{
          position: "absolute", left: 0, right: 0, bottom: 0, height: 138, display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: DISPLAY, fontWeight: 600, fontSize: 58, letterSpacing: "-0.02em", color: "#F4F1EC",
          opacity: inOut(frame, t.phone + 4, t.plivo, 8),
        }}
      >
        It works on a normal phone call, too.
      </div>
    </AbsoluteFill>
  );
};

const PhoneApp: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: ramp(frame, t.plivo, 8, SMOOTH) }}>
      <App
        keys={[
          { f: t.plivo, x: 760, y: 380, z: 1.3 },
          { f: t.connectClick + 4, x: 760, y: 390, z: 1.34 },
          { f: t.connectClick + 32, x: 1300, y: 640, z: 2.25 },
          { f: t.ring - 16, x: 1300, y: 645, z: 2.3 },
          { f: t.ring + 12, x: 800, y: 420, z: 1.5 },
          { f: t.ringClick + 10, x: 740, y: 430, z: 1.6 },
          { f: t.ready - 38, x: 740, y: 440, z: 1.62 },
          { f: t.ready - 20, x: 740, y: 545, z: 1.62 },
          { f: t.flow, x: 740, y: 545, z: 1.66 },
        ]}
      >
        {takes.map((take) => <Take key={take.from} src={PHONE} {...take} />)}
        <Pointer at={t.connectClick} from={{ x: 930, y: 600 }} to={aimOf(phoneEvents, "Connect your phone line")} />
        <Pointer at={t.callClick} from={{ x: 760, y: 620 }} to={aimOf(phoneEvents, "Call 3 applicants")} />
        <Pointer at={t.ringClick} from={{ x: 640, y: 560 }} to={aimOf(phoneEvents, "Ring 3 phones")} />
      </App>
      <div
        style={{
          position: "absolute", right: 40, bottom: 44, ...box, borderRadius: 14, padding: "13px 24px", fontFamily: TEXT, fontWeight: 500,
          letterSpacing: 0, fontSize: 24, lineHeight: 1.35, opacity: ramp(frame, t.ringClick + 4, 8),
        }}
      >
        Ringing is simulated here.
        <br />
        Names and numbers are made up.
      </div>
      <Caption from={t.connectClick + 22} to={t.ring - 2}>Connect your own Plivo or Twilio number.</Caption>
      <Caption from={t.ringClick + 6} to={t.ready - 26}>Asha rings everyone at the same time.</Caption>
      <Caption from={t.ready - 20} to={t.flow + 4}>The scorecards come back by themselves.</Caption>
    </AbsoluteFill>
  );
};

const STEPS = [
  ["Plivo", "rings the phone, records the answer", false],
  ["Saaras v4", "turns the speech into text", true],
  ["105B and Prism", "decide what to ask next", true],
  ["Bulbul v4 Flash", "says it in Asha’s voice", true],
  ["Plivo", "plays it to the applicant", false],
] as const;
const PhoneFlow: React.FC = () => {
  const frame = useCurrentFrame();
  const lit = Math.floor((frame - t.flow - 34) / 14);
  return (
    <AbsoluteFill style={{ background: C.ink, opacity: ramp(frame, t.flow, 10, SMOOTH) }}>
      <div style={{ position: "absolute", left: 100, right: 100, top: 150, fontFamily: DISPLAY, fontWeight: 700, fontSize: 72, letterSpacing: "-0.03em", color: "#FAFAF9", opacity: ramp(frame, t.flow + 6, 12) }}>
        One answer on the phone
      </div>
      <div style={{ position: "absolute", left: 100, right: 100, top: 350, display: "flex", gap: 44 }}>
        {STEPS.map(([name, job, sarvam], i) => {
          const show = ramp(frame, t.flow + 14 + i * 6, 14, OUT);
          const on = lit === i || (lit > i && lit >= STEPS.length);
          const color = sarvam ? C.brandBright : C.amber;
          return (
            <div key={i} style={{ position: "relative", flex: 1, opacity: show, transform: `translateY(${(1 - show) * 24}px)` }}>
              <div
                style={{
                  height: 326, borderRadius: 20, padding: "32px 28px", background: on ? "#3A322D" : "#292524", border: `2.5px solid ${on ? color : "#4B4540"}`,
                }}
              >
                <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 23, color: C.soft }}>{sarvam ? "Sarvam" : "Phone company"}</div>
                <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 700, fontSize: 37, lineHeight: 1.15, letterSpacing: "-0.02em", color, minHeight: 86 }}>{name}</div>
                <div style={{ marginTop: 12, fontFamily: TEXT, fontSize: 28, lineHeight: 1.32, color: "#E7E2DC" }}>{job}</div>
              </div>
              {i < STEPS.length - 1 && (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={C.soft} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: -38, top: 147 }}>
                  <path d="M4 12h15M13 6l6 6-6 6" />
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 100, right: 100, top: 750, display: "flex", alignItems: "center", gap: 26, opacity: ramp(frame, t.flow + 62, 14) }}>
        <span style={{ width: 64, height: 64, borderRadius: 40, background: C.greenBright, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 12.5 10 18 19.5 7" /></svg>
        </span>
        <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 41, lineHeight: 1.3, letterSpacing: "-0.02em", color: "#FAFAF9" }}>
          Tried on a real phone: it rang, Asha held the interview, and the scorecard came back.
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const HeardDemo: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Audio src={staticFile("demo/mix.wav")} />
      <FromFilm from={0} to={film.t.mic} at={0} />
      <RecruiterSide />
      <FromFilm from={film.t.mic} to={film.t.overview} at={t.back} />
      <Between from={t.resume - 2} to={t.resume + 12}><AbsoluteFill style={{ background: "#F5F3E6" }} /></Between>
      <Between from={t.resume} to={t.overview + 10}><AddResume /></Between>
      <Between from={t.overview} to={t.call}><VikramOverview /></Between>
      <Between from={t.call} to={t.score}><Call /></Between>
      <Between from={t.score} to={t.models + 10}><Score /></Between>
      <Between from={t.models} to={t.phone}><Models /></Between>
      <Between from={t.phone} to={t.plivo + 8}><OnThePhone /></Between>
      <Between from={t.plivo} to={t.flow + 10}><PhoneApp /></Between>
      <Between from={t.flow} to={t.list}><PhoneFlow /></Between>
      <FromFilm from={film.t.list} to={film.t.total} at={t.list} />
      <Between from={t.list} to={t.list + 10}>
        <AbsoluteFill style={{ background: C.ink, opacity: interpolate(frame, [t.list, t.list + 10], [1, 0], clamp) }} />
      </Between>
    </AbsoluteFill>
  );
};
