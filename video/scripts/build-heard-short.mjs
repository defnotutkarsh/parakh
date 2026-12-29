/**
 * Timing and sound for the fast cut of "Heard" (about 32 s).
 *
 *   node scripts/build-heard-short.mjs      (run inside video/)
 *
 * Reads  public/heard/voice/        only asha-3-price, vikram-3 and the ten hellos
 *        public/heard/flow/*.mp4    Google Flow shots, all optional: a missing one uses the built-in shot
 * Writes src/heard/short.json and public/heard/short.wav
 *
 * From "Confirmed" on, everything sits on a 120 BPM grid: one beat is exactly 15 frames.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  FPS, NOTE, SR, buzz, clean, click, levelsPerFrame, load, make, noise, pad, piano, reverb, sec, seconds, splitAtPauses, thud, wav,
} from "./heard-sound.mjs";

/** `from` is the second inside the clip where the good part starts. Change it after watching the clip. */
const FLOW = {
  // Already trimmed: frames 2 to 29 of the Flow clip, then the frame where the stamp touches, held.
  // The clip's next frame is where paper bits start flying, so nothing after it is used.
  stamp: { file: "heard/flow/1-stamp.mp4", from: 0 },
  phone: { file: "heard/flow/2-phone.mp4", from: 0 },
  // One Flow clip cut in two, black bars removed. In "talk" his first word is 1.0 s in; "smile" is slowed to 85%.
  talk: { file: "heard/flow/3-talk.mp4", from: 0 },
  smile: { file: "heard/flow/3-smile.mp4", from: 0 },
  crowd: { file: "heard/flow/4-crowd.mp4", from: 0 },
};
const flow = Object.fromEntries(
  Object.entries(FLOW).filter(([, shot]) => existsSync(`public/${shot.file}`)).map(([name, shot]) => {
    const length = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `public/${shot.file}`]));
    return [name, { ...shot, length }];
  }),
);

const BEAT = 15;
const spoken = [
  { who: "asha", audio: clean(load("asha-3-price")), parts: [["कोई tough price objection आया था क्या?", "Did anyone push back hard on price?"]] },
  {
    who: "vikram",
    audio: clean(load("vikram-3")),
    parts: [
      ["एक café owner ने बोला, budget नहीं है।", "A café owner told me, there’s no budget."],
      ["मैंने कहा, पहले छोटा stall लीजिए, result देखिए।", "I said, take a small stall first. See the result."],
      ["वो मान गए।", "He agreed."],
    ],
  },
];
const HELLOS = ["hi", "ta", "bn", "te", "mr", "kn", "gu", "ml", "pa", "od"].map((id) => ({ id, audio: clean(load(`hello-${id}`), -20) }));

// ---------- timing, in frames ----------

const t = {};
/** The stamp touches the paper. */
t.contact = 27;
/** Cut to the red ink. */
t.stamp = flow.stamp ? 32 : t.contact;
t.phone = t.stamp + 56;
t.call = t.phone + 54;
let cursor = t.call + 8;
const lines = spoken.map((line, index) => {
  const start = cursor;
  const starts = splitAtPauses(line.audio, line.parts);
  const length = seconds(line.audio);
  const end = Math.round(start + length * FPS);
  cursor = end + 10;
  return {
    index, who: line.who, start, end, levels: levelsPerFrame(line.audio),
    parts: line.parts.map(([text, english], i) => ({
      text, english,
      start: Math.round(start + starts[i] * FPS),
      end: Math.round(start + (starts[i + 1] ?? length) * FPS),
    })),
  };
});
t.answer = lines[1].start - 5;
/** His face: from one second before he speaks, then again for "He agreed." */
t.face = lines[1].start - FPS;
t.faceEnd = t.face + 78;
t.smile = lines[1].parts.at(-1).start - 3;
t.confirmed = lines[1].end + 2;
t.score = t.confirmed + 2 * BEAT;
t.quote = t.score + 4 * BEAT;
t.list = t.quote + 3 * BEAT;
t.listClick = t.list + BEAT;
t.crowd = t.listClick + 4 * BEAT;
t.langs = t.listClick + (flow.crowd ? 7 : 5) * BEAT;
const hellos = HELLOS.map(({ id, audio }, i) => {
  const start = t.langs + 2 + Math.round((i * BEAT) / 2);
  return { id, start, end: start + Math.round(seconds(audio) * FPS), levels: levelsPerFrame(audio) };
});
t.silence = t.langs + 8 * BEAT;
t.back = t.silence + 9;
t.paper = t.back + 44;
t.heard = t.paper + 11;
t.gotHeard = t.heard + 9;
t.end = t.heard + 62;
t.total = t.end + 88;
writeFileSync("src/heard/short.json", `${JSON.stringify({ fps: FPS, t, flow, lines, hellos }, null, 1)}\n`);

// ---------- sound ----------

const N = Math.ceil(sec(t.total) * SR);
const bus = () => [new Float32Array(N), new Float32Array(N)];
const [voice, fx, music, wet, ending, endWet] = Array.from({ length: 6 }, bus);
function add(target, samples, at, gain = 1, pan = 0) {
  const from = Math.round(at * SR);
  const left = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const right = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = Math.max(0, -from); i < samples.length && from + i < N; i += 1) {
    target[0][from + i] += samples[i] * left;
    target[1][from + i] += samples[i] * right;
  }
}
/** Air that swells and stops: pulls the ear into a cut. */
const rise = (length, gain) => {
  let low = 0;
  return make(length, (x) => { low += (noise() - low) * (0.03 + 0.3 * (x / length) ** 2); return low * (x / length) ** 2.4 * gain; });
};
const kick = make(0.34, (x) => Math.sin(2 * Math.PI * (47 * x + 3.1 * (1 - Math.exp(-x * 34)))) * Math.exp(-x * 11) * Math.min(1, x / 0.002) * 0.8);
let last = 0;
const hat = make(0.07, (x) => { const n = noise(); const v = n - last; last = n; return v * Math.exp(-x * 85) * 0.16; });

let low = 0;
add(fx, make(sec(t.total), (x) => { low += (noise() - low) * 0.02; return low * (x < sec(t.call) || (x > sec(t.silence) && x < sec(t.end)) ? 0.05 : 0.012); }), 0);

// Hook: a quiet page, then one plain stamp
add(fx, thud(0.9), sec(t.contact), 0.6);
add(wet, thud(0.5), sec(t.contact), 0.25);
for (const at of [0, 0.56]) { add(fx, buzz, sec(t.phone) + at, 0.72, 0.15); add(wet, buzz, sec(t.phone) + at, 0.14); }
[587.33, 880].forEach((f, i) => add(wet, make(0.5, (x) => Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 9) * Math.min(1, x / 0.004) * 0.2), sec(t.call) + i * 0.1, 0.7));
add(fx, click, sec(t.listClick), 0.6);

lines.forEach((line, i) => add(voice, spoken[i].audio, sec(line.start), 1, line.who === "asha" ? -0.1 : 0.1));
hellos.forEach((h, i) => { add(voice, HELLOS[i].audio, sec(h.start), 0.72, ((i % 5) - 2) * 0.3); add(wet, HELLOS[i].audio, sec(h.start), 0.1, ((i % 5) - 2) * 0.35); });

const play = (names, at, gain, spread = 0) => names.forEach((n, i) => {
  const p = piano(NOTE[n], 2.4);
  add(music, p, at + i * spread, gain, (i - names.length / 2) * 0.12);
  add(wet, p, at + i * spread, gain * 0.35, (i - names.length / 2) * 0.2);
});
const drone = (names, from, to, gain, attack = 0.6) => add(music, pad(names.map((n) => NOTE[n]), to - from, attack, 0.6), from, gain);

// Under the call: a heartbeat and one low note, so his voice stays in front
drone(["D2", "A2"], sec(t.call), sec(t.confirmed), 0.09);
for (let f = t.answer; f < t.confirmed - BEAT; f += 2 * BEAT) add(fx, kick, sec(f), 0.16);

// "Confirmed": the beat arrives
play(["D3", "A3", "D4", "Fs4"], sec(t.confirmed), 0.6, 0.03);
const chords = [["D2", ["D3", "A3", "D4", "Fs4"]], ["B2", ["B2", "Fs3", "B3", "D4"]], ["G2", ["G3", "B3", "D4", "Fs4"]], ["A2", ["A3", "Cs4", "E4", "A4"]]];
const steps = Math.round((t.silence - t.confirmed) / (BEAT / 2));
for (let step = 0; step < steps; step += 1) {
  const at = sec(t.confirmed + (step * BEAT) / 2);
  const grow = step / steps;
  const [bass, notes] = chords[Math.floor(step / 8) % 4];
  play([notes[[0, 2, 1, 3, 2, 3, 1, 2][step % 8]]], at, 0.26 + grow * 0.22);
  if (step % 8 === 0) add(music, piano(NOTE[bass], 2.6, 0.7), at, 0.75 + grow * 0.25);
  if (step % 2 === 0) add(fx, kick, at, 0.42 + grow * 0.24);
  if (step % 2 === 1) add(fx, hat, at, 0.35 + grow * 0.5, 0.2);
  if (grow > 0.5) add(music, piano(NOTE[notes[3]] * 2, 1.2, 0.8), at, 0.07 + grow * 0.08, step % 2 ? 0.35 : -0.35);
}
drone(["D3", "A3", "Fs4"], sec(t.confirmed), sec(t.silence) + 0.7, 0.15);
add(fx, rise(1.6, 0.42), sec(t.silence) - 1.6, 0.7);

const cutAt = Math.round(sec(t.silence) * SR);
const rooms = [[2143, 2473, 2801, 3203], [2203, 2539, 2887, 3301]];
const tail = [0, 1].map((c) => reverb(wet[c], rooms[c], 0.76));

const endPlay = (names, at, gain, spread = 0) => names.forEach((n, i) => {
  const p = piano(NOTE[n], 4);
  add(ending, p, at + i * spread, gain, (i - names.length / 2) * 0.12);
  add(endWet, p, at + i * spread, gain * 0.5, (i - names.length / 2) * 0.2);
});
add(ending, thud(1), sec(t.heard), 0.75);
add(endWet, thud(0.5), sec(t.heard), 0.32);
endPlay(["D3", "A3", "D4", "Fs4"], sec(t.gotHeard), 0.6, 0.05);
endPlay(["A4"], sec(t.gotHeard + 2 * BEAT), 0.42);
endPlay(["G2", "D3", "B3", "D4"], sec(t.end), 0.5, 0.04);
endPlay(["D3", "A3", "Fs4", "D5"], sec(t.end + 2 * BEAT), 0.5, 0.05);
add(ending, pad([NOTE.D3, NOTE.A3, NOTE.Fs4], sec(t.total - t.gotHeard), 1, 2), sec(t.gotHeard), 0.13);
const endTail = [0, 1].map((c) => reverb(endWet[c], rooms[c], 0.8));

const duck = new Float32Array(N);
let level = 0;
for (let i = 0; i < N; i += 1) {
  const v = Math.abs(voice[0][i]) + Math.abs(voice[1][i]);
  level += (v - level) * (v > level ? 0.004 : 0.00008);
  duck[i] = 1 / (1 + level * 6);
}
writeFileSync("public/heard/short.wav", wav(N, (c, i) => {
  // Voices, beat and music all stop dead at the silence; only the ending plays after it.
  const before = Math.max(0, Math.min(1, (cutAt - i) / (SR * 0.03)));
  const bed = (music[c][i] + tail[c][i] * 0.8) * duck[i] + voice[c][i] * 1.3;
  const v = bed * before + fx[c][i] * (i < cutAt ? before : 1) + ending[c][i] + endTail[c][i] * 0.85;
  return Math.tanh(v * 1.15) * 0.87 * Math.min(1, (N - i) / (SR * 0.9));
}));
console.log(`Short: ${sec(t.total).toFixed(1)} s, ${t.total} frames. Flow shots: ${Object.keys(flow).join(", ") || "none yet"}`);
console.log(Object.entries(t).map(([k, v]) => `${k} ${sec(v).toFixed(2)}`).join("  "));
