/**
 * Timing and sound for the 2-minute demo: the opening and ending of "Heard" around a real call.
 *
 *   node scripts/build-demo.mjs      (run inside video/, after record-demo.mjs and demo-clips.mjs)
 *
 * Writes src/heard/demo-timeline.json and public/demo/mix.wav.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { FPS, NOTE, SR, buzz, click, db, envelope, levelsPerFrame, load, make, pad, piano, reverb, sec, seconds, slice, splitAtPauses, wav } from "./heard-sound.mjs";

const film = JSON.parse(readFileSync("src/heard/timeline.json", "utf8")).t;
const call = JSON.parse(readFileSync("public/demo/call.json", "utf8"));
const resume = JSON.parse(readFileSync("public/demo/resume.json", "utf8"));
const phone = JSON.parse(readFileSync("public/demo/phone.json", "utf8"));
const RATE = 1.08; // picture and voices together, a touch faster than life
const eventAt = (list, what, text) => list.find((e) => e.what === what && (!text || e.text === text)).at;
const ashaAt = (turn) => call.find((e) => e.what === "asha-audio" && e.turn === turn).at;
const vikramAt = (file) => call.find((e) => e.what === "vikram" && e.file === file).at;

/** Same loudness for everyone, without moving anything in time. */
function level(samples, targetDb = -19) {
  const env = envelope(samples);
  const loud = [...env].filter((v) => v > Math.max(...env) * 0.06);
  const gain = db(targetDb) / Math.sqrt(loud.reduce((a, v) => a + v * v, 0) / loud.length);
  const fade = SR * 0.012;
  return samples.map((v, i) => Math.tanh(v * gain * 1.05) * Math.min(1, i / fade, (samples.length - i) / fade));
}
/** Where the talking starts and stops inside a clip, in seconds. */
function talk(samples) {
  const env = envelope(samples);
  const on = (v) => v > Math.max(...env) * 0.04;
  return [Math.max(0, env.findIndex(on) / 100 - 0.03), Math.min(env.length, env.findLastIndex(on) + 8) / 100];
}

// [who, voice file, when it plays in the recording, sentences, which of them to keep]
const LINES = [
  ["asha", "asha-0", ashaAt(0), [["हैलो विक्रम! मैं आशा बोल रही हूँ, hiring team से।", "Hello Vikram! I’m Asha, from the hiring team."], ["आपने Inside Sales Associate role के लिए apply किया था... अभी दो minute बात हो सकती है?", ""]], [0]],
  ["vikram", "v-go", vikramAt("v-go"), [["हाँ जी, बोलिए।", "Yes, go ahead."]]],
  ["asha", "asha-2", ashaAt(2), [["उस process में follow-ups कैसे track किए?", "How did you keep track of your follow-ups?"]]],
  ["vikram", "v-track", vikramAt("v-track"), [["CRM तो नहीं था।", "We had no CRM."], ["मैंने Google Sheets में tracker बनाया था, हर sponsor की follow-up date उसी में थी।", "I built a tracker in Google Sheets, with a date for every sponsor."]]],
  ["asha", "asha-3", ashaAt(3), [["कोई tough pricing objection आया था क्या, और उसे कैसे handle किया?", "Did anyone push back hard on price? How did you handle it?"]]],
  ["vikram", "v-price", vikramAt("v-price"), [["एक café owner ने बोला, budget नहीं है।", "A café owner told me, there’s no budget."], ["मैंने कहा, पहले छोटा stall लीजिए, result देखिए।", "I said, take a small stall first. See the result."], ["वो मान गए।", "He agreed."]]],
  ["asha", "asha-4", ashaAt(4), [["Vikram sir, आप Inside Sales Associate की role play करेंगी।", ""], ["मैं café owner की counterpart बनूँगी। क्या आप ready हैं?", "Now a role-play. I’ll be a café owner. Are you ready?"]], [1]],
  ["vikram", "v-ready", vikramAt("v-ready"), [["हाँ जी, ready हूँ।", "Yes, I’m ready."]]],
  ["asha", "asha-5", ashaAt(5), [["मैं अभी notebook से ही bill track करती हूँ।", "I track my bills in a notebook."], ["आपको क्या extra मिलेगा?", "What more would I get?"]]],
  ["vikram", "v-pitch", vikramAt("v-pitch"), [["मैं समझता हूँ सर। हिसाब मिलाने में रोज़ कितना time जाता है?", "I understand. How long does the tallying take every day?"], ["एक महीना छोटा plan try कीजिए, फिर result देखिए।", "Try the small plan for a month, then look at the result."]]],
  ["asha", "asha-6", ashaAt(6), [["999 rupees महीने का plan अभी भी बहुत ज़्यादा लग रहा है।", "999 rupees a month still feels like too much."]]],
  ["vikram", "v-close", vikramAt("v-close"), [["सही बात है सर। रोज़ एक घंटा भी बचा, तो खर्चा निकल आएगा।", "Fair point. Save even an hour a day and it pays for itself."], ["कल पंद्रह मिनट का demo रख लें?", "Shall we do a 15-minute demo tomorrow?"]]],
];

// ---------- timing, in frames ----------

const t = {};
t.many = film.mic; // the film's first scenes, then two lines about the recruiter's side
t.back = t.many + 96;
t.resume = t.back + (film.overview - film.mic);
t.resumeFrom = 0.9; // seconds into the recording
const inResume = (at) => t.resume + Math.round((at - t.resumeFrom) * FPS);
t.addClick = inResume(eventAt(resume, "click", "Add resumes"));
t.drop = inResume(eventAt(resume, "drop"));
t.added = inResume(eventAt(resume, "added"));
t.priyaClick = inResume(eventAt(resume, "click", "Priya Nair"));
t.overview = t.priyaClick + 78;
t.startClick = t.overview + 126;
t.overviewFrom = eventAt(call, "click", "Start voice screen") - 126 / FPS;
t.call = t.startClick + 6;

let cursor = sec(t.call) + 0.35;
const lines = LINES.map(([who, file, at, parts, keep], index) => {
  const raw = load(`../../demo/voice/${file}`);
  let [from, to] = talk(raw);
  if (keep) {
    const starts = splitAtPauses(raw, parts);
    if (keep[0] === 0) to = starts[1] + 0.06; else from = starts[keep[0]] - 0.02;
  }
  const kept = keep ? keep.map((k) => parts[k]) : parts;
  const audio = level(load(`../../demo/voice/${file}`, `highpass=f=85,atrim=${from}:${to},asetpts=PTS-STARTPTS,atempo=${RATE}`));
  cursor += index === 0 ? 0 : who === "asha" ? 0.62 : 0.4;
  const start = cursor;
  const length = seconds(audio);
  cursor += length;
  const starts = splitAtPauses(audio, kept);
  return {
    index, who, file, audio, source: at + from,
    start: Math.round(start * FPS), end: Math.round((start + length) * FPS),
    parts: kept.map(([, english], i) => ({ english, start: Math.round((start + starts[i]) * FPS), end: Math.round((start + (starts[i + 1] ?? length)) * FPS) })),
  };
});
// Each line brings its own piece of the recording, cut in the pause before it.
lines.forEach((line, i) => {
  line.cut = i === 0 ? t.call : Math.round(line.start - (line.who === "asha" ? 13 : 7));
  line.clipFrom = line.source - ((line.start - line.cut) / FPS) * RATE;
});
t.roleplay = lines[6].cut;
t.score = lines.at(-1).end + 10;
t.endClick = t.score + 24;
t.scoreFrom = eventAt(call, "click", "End and score") - 24 / FPS;
t.card = t.endClick + Math.round((eventAt(call, "score") - eventAt(call, "click", "End and score")) * FPS);
t.quotes = t.card + Math.round((eventAt(call, "quotes") - eventAt(call, "score")) * FPS) + 18; // 18 frames held
t.proof = t.quotes + 100;
t.models = t.proof + 112;
const BEAT_F = 18;
t.phone = t.models + 9 * BEAT_F; // a normal phone call: 33 beats in four short scenes
t.plivo = t.phone + 90;
t.ring = t.plivo + 132;
t.flow = t.ring + 222;
t.list = t.phone + 33 * BEAT_F;
// Pieces of the phone recording: [starts at frame, from second, speed]
const PHONE_RATE = 1.15;
const inPhone = (what, text) => eventAt(phone, what, text);
t.connectClick = t.plivo + 14;
const plivoFrom = inPhone("click", "Connect your phone line") - (14 / FPS) * PHONE_RATE;
t.callClick = t.ring + 26;
const ringFrom = inPhone("click", "Call 3 applicants") - (26 / FPS) * PHONE_RATE;
t.ringClick = t.ring + Math.round(((inPhone("click", "Ring 3 phones") - ringFrom) / PHONE_RATE) * FPS);
t.talking = t.ringClick + 40;
t.ready = t.talking + 88;
const takes = [
  { from: t.plivo, to: t.ring, source: plivoFrom, speed: PHONE_RATE },
  { from: t.ring, to: t.talking - 14, source: ringFrom, speed: PHONE_RATE },
  { from: t.talking - 14, to: t.ready - 24, source: inPhone("talking") - 14 / FPS, speed: 1 },
  { from: t.ready - 24, to: t.flow + 10, source: inPhone("ready") - 24 / FPS, speed: 1 },
];
t.shift = t.list - film.list; // the rest is the film again, this much later
t.total = film.total + t.shift;
lines.forEach((line) => { if (line.cut < 0) throw new Error("bad cut"); });
writeFileSync("src/heard/demo-timeline.json", `${JSON.stringify({ fps: FPS, rate: RATE, t, takes, lines: lines.map(({ audio, ...line }) => ({ ...line, levels: levelsPerFrame(audio) })) }, null, 1)}\n`);

// ---------- sound ----------

const N = Math.ceil(sec(t.total) * SR);
const bus = () => [new Float32Array(N), new Float32Array(N)];
const voice = bus();
const music = bus();
const wet = bus();
const fx = bus();
function add(target, samples, at, gain = 1, pan = 0) {
  const from = Math.round(at * SR);
  const side = [Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain, Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain];
  for (let i = Math.max(0, -from); i < samples.length && from + i < N; i += 1) for (const c of [0, 1]) target[c][from + i] += samples[i] * side[c];
}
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
lines.forEach((line) => add(voice, line.audio, sec(line.start), 1, line.who === "asha" ? -0.1 : 0.1));
for (const at of [t.addClick, t.priyaClick, t.startClick, t.endClick, t.connectClick, t.callClick, t.ringClick]) add(fx, click, sec(at), 0.55);
[587.33, 880].forEach((f, i) =>
  add(wet, make(0.5, (x) => Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 9) * Math.min(1, x / 0.004) * 0.2), sec(t.call) + 0.02 + i * 0.11, 0.6));
add(wet, make(0.4, (x) => Math.sin(2 * Math.PI * 880 * x) * Math.exp(-x * 12) * Math.min(1, x / 0.004) * 0.16), sec(t.added), 0.6);

// The phone section: a phone buzzing, Asha heard down the line, three phones ringing, a scorecard landing
for (const at of [t.phone - 9, t.ringClick + 8, t.ringClick + 26]) {
  add(fx, buzz, sec(at), at < t.plivo ? 0.6 : 0.34, 0.15);
  add(wet, buzz, sec(at), 0.12);
}
const hello = load("../../demo/voice/asha-0", "highpass=f=350,lowpass=f=3200");
const helloEnd = splitAtPauses(hello, LINES[0][3])[1];
add(voice, level(slice(hello, talk(hello)[0], helloEnd), -21), sec(t.phone) + 0.45, 0.85);
add(wet, make(0.4, (x) => Math.sin(2 * Math.PI * 880 * x) * Math.exp(-x * 12) * Math.min(1, x / 0.004) * 0.16), sec(t.ready), 0.7);

const BEAT = BEAT_F / FPS;
// Finding out who still needs to be asked
drone(["D3", "A3"], sec(t.resume) + 1, sec(t.call) + 1.2, 0.11);
play(["G3", "B3", "D4"], sec(t.added), 0.42, 0.05);
play(["B2", "Fs3", "D4"], sec(t.overview), 0.42, 0.05);
for (const [n, b] of [["Fs4", 1], ["E4", 2.5], ["D4", 3.5], ["A3", 5]]) {
  play([n], sec(t.added) + b * BEAT, 0.34);
  if (sec(t.overview) + b * BEAT < sec(t.startClick) - 0.2) play([n], sec(t.overview) + b * BEAT, 0.34);
}
// Under the call: barely there, a little warmer for the role-play
drone(["D2", "A2", "D3"], sec(t.call) + 0.8, sec(t.roleplay) + 1, 0.055);
play(["G3", "B3"], sec(t.roleplay), 0.24, 0.05);
drone(["G2", "D3", "A3"], sec(t.roleplay), sec(t.score) + 1, 0.06);
// The result, with the film's heartbeat already lined up for the list that follows
play(["G3", "B3", "D4", "Fs4"], sec(t.card), 0.5, 0.05);
drone(["G2", "D3", "B3"], sec(t.card), sec(t.phone) + 0.6, 0.12);
drone(["D3", "A3", "Fs4"], sec(t.phone), sec(t.list) + 0.4, 0.1);
const kick = make(0.34, (x) => Math.sin(2 * Math.PI * (47 * x + 3.1 * (1 - Math.exp(-x * 34)))) * Math.exp(-x * 11) * Math.min(1, x / 0.002) * 0.8);
const firstBeat = t.list - Math.floor((t.list - t.card - 4) / BEAT_F) * BEAT_F;
for (let f = firstBeat; f < t.list; f += BEAT_F) add(music, kick, sec(f), 0.34);
const motif = [["A4", 0], ["Fs4", 1], ["E4", 2], ["D4", 3.5], ["B3", 4.5], ["A3", 6], ["D4", 7.5], ["E4", 8.5], ["Fs4", 9.5]];
for (let bar = 0; bar < 8; bar += 1) motif.forEach(([n, b]) => {
  const at = sec(firstBeat) + (bar * 12 + b) * BEAT;
  if (at < sec(t.phone) - 0.3) play([n], at, 0.4);
});
// From the phone on, the pulse that the film's own build-up then takes over
const chords = [["D2", ["D3", "A3", "D4", "Fs4"]], ["B2", ["B2", "Fs3", "B3", "D4"]], ["G2", ["G3", "B3", "D4", "Fs4"]], ["A2", ["A3", "Cs4", "E4", "A4"]]];
for (let step = 0; step < 66; step += 1) {
  const at = sec(t.phone) + step * (BEAT / 2);
  const [bass, notes] = chords[Math.floor(step / 8) % 4];
  play([notes[[0, 2, 1, 3, 2, 3, 1, 2][step % 8]]], at, 0.17 + (step / 66) * 0.05);
  if (step % 8 === 0) add(music, piano(NOTE[bass], 3.4, 0.7), at, 0.5);
}

const tail = [reverb(wet[0], [2143, 2473, 2801, 3203], 0.8), reverb(wet[1], [2203, 2539, 2887, 3301], 0.8)];
const duck = new Float32Array(N).fill(1);
let loud = 0;
for (let i = 0; i < N; i += 1) {
  const v = Math.abs(voice[0][i]) + Math.abs(voice[1][i]);
  loud += (v - loud) * (v > loud ? 0.004 : 0.00006);
  duck[i] = 1 / (1 + loud * 9);
}

// The film's own finished sound, around it: [from in film, to in film, where, fade in, fade out]
const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", "public/heard/mix.wav", "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 28 });
const filmSound = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength));
const reuse = bus();
for (const [a, b, at, fadeIn, fadeOut] of [
  [0, sec(film.ring) - 0.02, 0, 0.001, 0.25],
  [sec(film.ring), sec(film.startClick) - 0.1, sec(t.back) - (sec(film.mic) - sec(film.ring)), 0.004, 1.6],
  [sec(film.list), sec(film.total), sec(t.list), 0.25, 0.001],
]) {
  const count = Math.round((b - a) * SR);
  const [src, dst] = [Math.round(a * SR), Math.round(at * SR)];
  for (let i = 0; i < count && dst + i < N; i += 1) {
    const g = Math.min(1, i / (fadeIn * SR), (count - i) / (fadeOut * SR));
    for (const c of [0, 1]) reuse[c][dst + i] += (filmSound[(src + i) * 2 + c] ?? 0) * g;
  }
}
const middleEnd = Math.round((sec(t.list) + 0.3) * SR);
writeFileSync("public/demo/mix.wav", wav(N, (c, i) => {
  const fade = Math.max(0, Math.min(1, (middleEnd - i) / (SR * 0.4)));
  const mine = voice[c][i] * 1.25 + fx[c][i] + (music[c][i] + tail[c][i] * 0.85) * duck[i] * fade;
  return Math.max(-0.98, Math.min(0.98, Math.tanh(mine * 1.36) * 0.86 + reuse[c][i]));
}));
console.log(`Demo: ${sec(t.total).toFixed(1)} s, ${t.total} frames`);
console.log(Object.entries(t).map(([k, v]) => `${k} ${k.endsWith("From") ? v.toFixed(2) : sec(v).toFixed(1)}`).join("  "));
for (const l of lines) console.log(l.who.padEnd(7), l.file.padEnd(8), sec(l.start).toFixed(1), sec(l.end).toFixed(1), l.parts.map((p) => `${sec(p.start).toFixed(1)} ${p.english}`).join(" | "));
