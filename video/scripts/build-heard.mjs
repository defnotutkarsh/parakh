/**
 * Builds the timing and the sound for the film "Heard".
 *
 *   node scripts/build-heard.mjs      (run inside video/)
 *
 * Reads  public/heard/voice/*.mp3|wav   Replace vikram-1..3 with your own voice and run
 *                                       this again: every later scene moves by itself.
 * Writes src/heard/timeline.json        where each scene and spoken line starts
 *        public/heard/mix.wav           voices, sound effects and music in one file
 *
 * All music and effects are made here from plain maths, so there is nothing to license.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  FPS, NOTE, SR, buzz, clean, click, levelsPerFrame, load, make, noise, pad, piano, reverb, sec, seconds, slice, splitAtPauses, thud, tighten,
} from "./heard-sound.mjs";

// Everyone talks a touch faster than recorded (same pitch) and pauses are kept short.
const TEMPO = 1.08;
const speak = (name) => tighten(clean(load(name, `highpass=f=85,atempo=${TEMPO}`)));
// Asha's real opening line, up to "hiring team". The rest is left out for pace.
const hello = clean(slice(load("asha-1-hello", `highpass=f=85,atempo=${TEMPO}`), 0, 3.17 / TEMPO));
// Vikram's second answer without its last sentence ("Thirty sponsors..."), which repeats the point.
const tracker = speak("vikram-2");
const trackerEnd = splitAtPauses(tracker, [["CRM तो नहीं था।"], ["मैंने Google Sheets में tracker बनाया था।"], ["तीस sponsors थे, हर एक का status उसी में था।"]])[2];

const LINES = [
  {
    who: "asha",
    audio: hello,
    gap: 0,
    parts: [["हैलो विक्रम! मैं आशा बोल रही हूँ, hiring team से।", "Hello Vikram! I’m Asha, from the hiring team."]],
  },
  { who: "vikram", audio: speak("vikram-1"), gap: 0.15, parts: [["हाँ जी, बोलिए।", "Yes, go ahead."]] },
  {
    who: "asha",
    audio: speak("asha-2-followups"),
    gap: 0.28,
    parts: [["उस दौरान follow-ups कैसे track किए?", "How did you track your follow-ups back then?"]],
  },
  {
    who: "vikram",
    audio: clean(slice(tracker, 0, trackerEnd)),
    gap: 0.3,
    parts: [
      ["CRM तो नहीं था।", "We had no CRM."],
      ["मैंने Google Sheets में tracker बनाया था।", "I built a tracker in Google Sheets."],
    ],
  },
  {
    who: "asha",
    audio: speak("asha-3-price"),
    gap: 0.28,
    parts: [["कोई tough price objection आया था क्या?", "Did anyone push back hard on price?"]],
  },
  {
    who: "vikram",
    audio: speak("vikram-3"),
    gap: 0.35,
    parts: [
      ["एक café owner ने बोला, budget नहीं है।", "A café owner told me, there’s no budget."],
      ["मैंने कहा, पहले छोटा stall लीजिए, result देखिए।", "I said, take a small stall first. See the result."],
      ["वो मान गए।", "He agreed."],
    ],
  },
];

const HELLOS = ["hi", "ta", "bn", "te", "mr", "kn", "gu", "ml", "pa", "od"].map((id) => ({
  id,
  audio: clean(load(`hello-${id}`, "highpass=f=85,atempo=1.12"), -20),
}));

// ---------- timing, in frames ----------

// 100 beats a minute is exactly 18 frames a beat, so the cuts can land on the music.
const BEAT_F = 18;
const t = {};
t.paper = 6;
t.stamp = 66;
t.nobody = t.stamp + 48;
t.ring = t.nobody + 48;
t.mic = t.ring + 4;
t.did = t.mic + 52;
t.overview = t.did + 48; // the line everything turns on: leave it time to land
t.startClick = t.overview + 96;
t.call = t.startClick + 9;
let cursor = sec(t.call) + 0.3;
const lines = LINES.map((line, index) => {
  cursor += line.gap;
  const start = cursor;
  const starts = splitAtPauses(line.audio, line.parts);
  const length = seconds(line.audio);
  cursor += length;
  return {
    index,
    who: line.who,
    start: Math.round(start * FPS),
    end: Math.round((start + length) * FPS),
    levels: levelsPerFrame(line.audio),
    parts: line.parts.map(([text, english], i) => ({
      text,
      english,
      start: Math.round((start + starts[i]) * FPS),
      end: Math.round((start + (starts[i + 1] ?? length)) * FPS),
    })),
  };
});
t.stage = lines[0].end - 20; // the app gives way to the sound alone
t.chip = lines[2].start - 10; // "Missing from his resume" appears with the question about it
t.confirmed = lines.at(-1).end + 4;
t.score = t.confirmed + 2 * BEAT_F;
t.scoreQuote = t.score + 5 * BEAT_F;
t.scoreProof = t.scoreQuote + 4 * BEAT_F;
t.list = t.scoreProof + 3 * BEAT_F;
t.listClick = t.list + 2 * BEAT_F;
t.langs = t.listClick + 6 * BEAT_F;
const hellos = HELLOS.map(({ id, audio }, i) => ({
  id,
  start: t.langs + 4 + i * 12,
  end: t.langs + 4 + i * 12 + Math.round(seconds(audio) * FPS),
  levels: levelsPerFrame(audio),
}));
t.silence = t.listClick + 16 * BEAT_F; // four full turns of the chords, then nothing
t.back = t.silence + 12;
t.heard = t.silence + 5 * BEAT_F;
t.gotHeard = t.heard + BEAT_F;
t.end = t.heard + 5 * BEAT_F;
t.total = t.end + 104;

writeFileSync("src/heard/timeline.json", `${JSON.stringify({ fps: FPS, t, lines, hellos }, null, 1)}\n`);

// ---------- sound ----------

const N = Math.ceil(sec(t.total) * SR);
const bus = () => [new Float32Array(N), new Float32Array(N)];
const voice = bus();
const fx = bus();
const music = bus();
const wet = bus(); // goes through the reverb

function add(target, samples, at, gain = 1, pan = 0) {
  const from = Math.round(at * SR);
  const left = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const right = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < samples.length && from + i < N; i += 1) {
    if (from + i < 0) continue;
    target[0][from + i] += samples[i] * left;
    target[1][from + i] += samples[i] * right;
  }
}
// The room: almost nothing, so the first voice lands.
let low = 0;
const room = make(sec(t.total), (x) => {
  low += (noise() - low) * 0.02;
  const inPaper = x < sec(t.did) || (x > sec(t.silence) && x < sec(t.end));
  return low * (inPaper ? 0.05 : 0.012);
});
add(fx, room, 0);

// Paper, red stamp, phone buzzing on the desk
add(fx, make(0.5, (x) => { low += (noise() - low) * 0.3; return low * Math.sin(Math.PI * Math.min(1, x / 0.5)) ** 2 * 0.09; }), sec(t.paper) + 0.1, 1, -0.3);
add(fx, thud(1), sec(t.stamp), 0.95);
add(wet, thud(0.6), sec(t.stamp), 0.35);
for (const at of [0, 0.52]) {
  add(fx, buzz, sec(t.ring) + at, 0.62, 0.15);
  add(wet, buzz, sec(t.ring) + at, 0.12);
}
for (const at of [t.startClick, t.listClick]) add(fx, click, sec(at), 0.55);

// Pick-up tone
[587.33, 880].forEach((f, i) =>
  add(wet, make(0.5, (x) => Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 9) * Math.min(1, x / 0.004) * 0.2), sec(t.call) + 0.06 + i * 0.11, 0.6));

lines.forEach((line, i) => add(voice, LINES[i].audio, sec(line.start), 1, line.who === "asha" ? -0.1 : 0.1));
hellos.forEach((h, i) => add(voice, HELLOS[i].audio, sec(h.start), 0.82, ((i % 5) - 2) * 0.24));
hellos.forEach((h, i) => add(wet, HELLOS[i].audio, sec(h.start), 0.1, ((i % 5) - 2) * 0.3));

// Music in D major, 100 beats a minute
const BEAT = BEAT_F / FPS;
const play = (names, at, gain, spread = 0) => names.forEach((n, i) => {
  const p = piano(NOTE[n]);
  add(music, p, at + i * spread, gain, (i - names.length / 2) * 0.12);
  add(wet, p, at + i * spread, gain * 0.45, (i - names.length / 2) * 0.2);
});
const drone = (names, from, to, gain) => {
  const p = pad(names.map((n) => NOTE[n]), to - from);
  add(music, p, from, gain);
  add(wet, p, from, gain * 0.4);
};

// "Parakh did."
play(["D3", "A3", "Fs4"], sec(t.did), 0.62, 0.07);
drone(["D3", "A3"], sec(t.did), sec(t.call) + 1.5, 0.12);
[["Fs4", 2], ["E4", 3.5], ["D4", 4.5], ["A3", 6]].forEach(([n, b]) => {
  const at = sec(t.did) + b * BEAT;
  if (at < sec(t.startClick) - 0.2) play([n], at, 0.4);
});
// Under the call: barely there
drone(["D2", "A2", "D3"], sec(t.call) + 0.8, sec(t.confirmed) + 0.6, 0.055);
// The gap is filled
play(["G3", "B3", "D4", "Fs4"], sec(t.confirmed), 0.5, 0.05);
drone(["G2", "D3", "B3"], sec(t.confirmed), sec(t.list) + 1, 0.12);
const motif = [["A4", 0], ["Fs4", 1], ["E4", 2], ["D4", 3.5], ["B3", 4.5], ["A3", 6], ["D4", 7.5], ["E4", 8.5], ["Fs4", 9.5]];
motif.forEach(([n, b]) => {
  const at = sec(t.score) + b * BEAT;
  if (at < sec(t.list) - 0.1) play([n], at, 0.42);
});
// A soft heartbeat on every beat, from "Confirmed" until it is all cut off
const kick = make(0.34, (x) => Math.sin(2 * Math.PI * (47 * x + 3.1 * (1 - Math.exp(-x * 34)))) * Math.exp(-x * 11) * Math.min(1, x / 0.002) * 0.8);
for (let f = t.score; f < t.silence; f += BEAT_F) add(music, kick, sec(f), f < t.listClick ? 0.34 : 0.42 + 0.26 * ((f - t.listClick) / (t.silence - t.listClick)));
// Everyone: the same notes, now a pulse that keeps growing until it is cut off
const chords = [["D2", ["D3", "A3", "D4", "Fs4"]], ["B2", ["B2", "Fs3", "B3", "D4"]], ["G2", ["G3", "B3", "D4", "Fs4"]], ["A2", ["A3", "Cs4", "E4", "A4"]]];
const buildFrom = sec(t.listClick);
const buildTo = sec(t.silence);
for (let step = 0; ; step += 1) {
  const at = buildFrom + step * (BEAT / 2);
  if (at > buildTo - 0.1) break;
  const grow = (at - buildFrom) / (buildTo - buildFrom);
  const [bass, notes] = chords[Math.floor(step / 8) % 4];
  play([notes[[0, 2, 1, 3, 2, 3, 1, 2][step % 8]]], at, 0.2 + grow * 0.26);
  if (step % 8 === 0) add(music, piano(NOTE[bass], 3.4, 0.7), at, 0.62 + grow * 0.3);
  if (grow > 0.45 && step % 2 === 0) add(music, piano(NOTE[notes[3]] * 2, 1.6, 0.8), at, 0.1 + grow * 0.08, 0.3);
}
drone(["D3", "A3", "Fs4"], buildFrom, buildTo + 1.6, 0.15);
// One soft tick per person checked
const times = JSON.parse(readFileSync("public/heard/run/times.json", "utf8"));
const runLength = (t.langs + 12 - t.listClick) / FPS;
for (let i = 0; i < 15; i += 1) {
  const at = sec(t.listClick) + ((i + 0.9) / 15.6) * runLength * (times.at(-1)[1] / (times.at(-1)[1] + 300));
  add(wet, make(0.12, (x) => Math.sin(2 * Math.PI * (980 + i * 32) * x) * Math.exp(-x * 55) * 0.12), at, 0.5, -0.2 + i * 0.03);
}

// ---------- reverb ----------

// The build-up has to stop dead, so its echo is made separately from the ending's.
const cutAt = Math.round(sec(t.silence) * SR);
const tail = [reverb(wet[0], [2143, 2473, 2801, 3203], 0.8), reverb(wet[1], [2203, 2539, 2887, 3301], 0.8)];

// The ending, added after the cut
const ending = bus();
const endWet = bus();
const endPlay = (names, at, gain, spread = 0) => names.forEach((n, i) => {
  const p = piano(NOTE[n], 4.5);
  add(ending, p, at + i * spread, gain, (i - names.length / 2) * 0.12);
  add(endWet, p, at + i * spread, gain * 0.5, (i - names.length / 2) * 0.2);
});
add(ending, thud(1.1), sec(t.heard), 1);
add(endWet, thud(0.6), sec(t.heard), 0.4);
endPlay(["D3", "A3", "D4", "Fs4"], sec(t.gotHeard), 0.55, 0.06);
endPlay(["A4"], sec(t.gotHeard) + 2 * BEAT, 0.4);
endPlay(["G2", "D3", "B3", "D4"], sec(t.end), 0.5, 0.05);
endPlay(["Fs4"], sec(t.end) + 1.5 * BEAT, 0.4);
endPlay(["D3", "A3", "Fs4", "D5"], sec(t.end) + 3 * BEAT, 0.5, 0.07);
const endPad = pad([NOTE.D3, NOTE.A3, NOTE.Fs4], sec(t.total - t.gotHeard), 1, 2.2);
add(ending, endPad, sec(t.gotHeard), 0.13);
const endTail = [reverb(endWet[0], [2143, 2473, 2801, 3203], 0.82), reverb(endWet[1], [2203, 2539, 2887, 3301], 0.82)];

// ---------- mix ----------

// Music steps back whenever someone speaks
const duck = new Float32Array(N).fill(1);
let level = 0;
for (let i = 0; i < N; i += 1) {
  const v = Math.abs(voice[0][i]) + Math.abs(voice[1][i]);
  level += (v - level) * (v > level ? 0.004 : 0.00006);
  duck[i] = 1 / (1 + level * 9);
}
const out = Buffer.alloc(44 + N * 4);
out.write("RIFF", 0); out.writeUInt32LE(36 + N * 4, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28);
out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(N * 4, 40);
const fadeCut = SR * 0.05;
const fadeOut = SR * 1.2;
for (let i = 0; i < N; i += 1) {
  const before = Math.max(0, Math.min(1, (cutAt - i) / fadeCut));
  const close = Math.min(1, (N - i) / fadeOut);
  for (const c of [0, 1]) {
    const bed = (music[c][i] + tail[c][i] * 0.85) * duck[i] * before;
    const v = voice[c][i] * 1.25 + fx[c][i] + bed + ending[c][i] + endTail[c][i] * 0.85;
    out.writeInt16LE(Math.round(Math.tanh(v * 1.36) * 0.86 * close * 32767), 44 + i * 4 + c * 2);
  }
}
writeFileSync("public/heard/mix.wav", out);
console.log(`Film: ${sec(t.total).toFixed(1)} s, ${t.total} frames`);
console.log(Object.entries(t).map(([k, v]) => `${k} ${sec(v).toFixed(1)}`).join("  "));
