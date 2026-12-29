/** Voice clean-up, instruments and effects shared by the two cuts of "Heard". Plain maths, nothing to license. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

export const FPS = 30;
export const SR = 48_000;
export const VOICE = "public/heard/voice/";
export const sec = (frame) => frame / FPS;
export const db = (value) => 10 ** (value / 20);

// ---------- voices ----------

export function load(name, filter = "highpass=f=85") {
  const file = [".wav", ".m4a", ".mp3"].map((ext) => VOICE + name + ext).find(existsSync);
  if (!file) throw new Error(`Missing voice file: ${VOICE}${name}.mp3`);
  const raw = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", file, "-af", filter, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"],
    { maxBuffer: 1 << 28 },
  );
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

export const HOP = SR / 100; // 10 ms
export function envelope(samples) {
  const out = new Float32Array(Math.ceil(samples.length / HOP));
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    const end = Math.min(samples.length, (i + 1) * HOP);
    for (let j = i * HOP; j < end; j += 1) sum += samples[j] ** 2;
    out[i] = Math.sqrt(sum / HOP);
  }
  return out;
}

/** Cuts the silence at both ends and brings every speaker to the same loudness. */
export function clean(samples, targetDb = -19) {
  const env = envelope(samples);
  const floor = Math.max(...env) * 0.03;
  const first = Math.max(0, env.findIndex((v) => v > floor) - 3);
  let last = env.length - 1;
  while (last > first && env[last] <= floor) last -= 1;
  const cut = samples.slice(first * HOP, Math.min(samples.length, (last + 8) * HOP));
  const loud = [...envelope(cut)].filter((v) => v > floor * 2);
  const rms = Math.sqrt(loud.reduce((a, v) => a + v * v, 0) / loud.length);
  const gain = db(targetDb) / rms;
  const fade = SR * 0.012;
  return cut.map(
    (v, i) => Math.tanh(v * gain * 1.05) * Math.min(1, i / fade, (cut.length - i) / fade),
  );
}

/** Shortens every pause longer than `keep` seconds, so a speaker sounds quicker without being rushed. */
export function tighten(samples, keep = 0.2) {
  const env = envelope(samples);
  const floor = Math.max(...env) * 0.05;
  const half = Math.round((keep * SR) / 2);
  const fade = SR * 0.01;
  const kept = [];
  let from = 0;
  let quiet = -1;
  env.forEach((v, i) => {
    if (v < floor && quiet < 0) quiet = i;
    if (v >= floor && quiet >= 0) {
      if (quiet > 0 && (i - quiet) * HOP > half * 2) {
        kept.push(samples.slice(from, quiet * HOP + half));
        from = i * HOP - half;
      }
      quiet = -1;
    }
  });
  kept.push(samples.slice(from));
  const out = new Float32Array(kept.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  kept.forEach((piece, k) => {
    piece.forEach((v, i) => {
      const up = k > 0 ? Math.min(1, i / fade) : 1;
      const down = k < kept.length - 1 ? Math.min(1, (piece.length - i) / fade) : 1;
      out[at + i] = v * up * down;
    });
    at += piece.length;
  });
  return out;
}

/** Start times of the sentences in one clip: the pause closest to where each should fall. */
export function splitAtPauses(samples, parts) {
  if (parts.length === 1) return [0];
  const env = envelope(samples);
  const floor = Math.max(...env) * 0.05;
  const pauses = [];
  let from = -1;
  env.forEach((v, i) => {
    if (v < floor && from < 0) from = i;
    if (v >= floor && from >= 0) {
      if (from > 20 && i - from >= 8) pauses.push(i / 100 - 0.05);
      from = -1;
    }
  });
  const total = parts.reduce((sum, [text]) => sum + text.length, 0);
  let chars = 0;
  return parts.map(([text], i) => {
    const expected = (chars / total) * (samples.length / SR);
    chars += text.length;
    if (i === 0) return 0;
    const nearest = pauses.reduce((a, p) => (Math.abs(p - expected) < Math.abs(a - expected) ? p : a), Infinity);
    return Math.abs(nearest - expected) < 1.2 ? nearest : expected;
  });
}

export const seconds = (samples) => samples.length / SR;
export const slice = (samples, a, b) => samples.slice(Math.round(a * SR), Math.round(b * SR));

/** How loud each video frame is, 0 to 1. Drives the sound bars on screen. */
export function levelsPerFrame(samples) {
  const env = envelope(samples);
  const peak = Math.max(...env);
  return Array.from({ length: Math.ceil(seconds(samples) * FPS) }, (_, f) => {
    const at = Math.floor((f / FPS) * 100);
    return Number((Math.max(0, ...env.slice(Math.max(0, at - 2), at + 4)) / peak).toFixed(3));
  });
}

// ---------- instruments and effects ----------

let seed = 7;
export const noise = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
};

export const make = (length, fn) => Float32Array.from({ length: Math.round(length * SR) }, (_, i) => fn(i / SR, i));

/** A soft felt piano: a few harmonics that die away, the high ones first. */
export function piano(freq, length = 3.2, bright = 1) {
  const parts = [1, 0.42, 0.2, 0.1, 0.05, 0.025];
  return make(length, (x) => {
    let v = 0;
    parts.forEach((amp, k) => {
      const n = k + 1;
      v += amp * bright ** k * Math.sin(2 * Math.PI * freq * n * (1 + 0.0004 * n * n) * x) * Math.exp(-x * (1.1 + 0.9 * k));
    });
    return v * Math.min(1, x / 0.006) * Math.min(1, (length - x) / 0.2) * 0.32;
  });
}
export function pad(freqs, length, attack = 1.6, release = 1.8) {
  return make(length, (x) => {
    let v = 0;
    freqs.forEach((f, k) => {
      v += Math.sin(2 * Math.PI * f * x + k) + 0.6 * Math.sin(2 * Math.PI * f * 1.003 * x + k * 2) + 0.16 * Math.sin(4 * Math.PI * f * x);
    });
    return (v / freqs.length) * Math.min(1, x / attack) * Math.min(1, (length - x) / release) * 0.3;
  });
}
export const thud = (weight = 1) =>
  make(0.9, (x) => {
    const body = Math.sin(2 * Math.PI * (46 * x + 5.2 * (1 - Math.exp(-x * 26)))) * Math.exp(-x * 7.5);
    const knock = Math.sin(2 * Math.PI * 212 * x) * Math.exp(-x * 48) * 0.45;
    const slap = noise() * Math.exp(-x * 95) * 0.5;
    return (body * weight + knock + slap) * 0.8;
  });
export const click = make(0.05, (x) => (noise() * Math.exp(-x * 420) + Math.sin(2 * Math.PI * 1900 * x) * Math.exp(-x * 190) * 0.4) * 0.4);
export const buzz = make(0.42, (x) => {
  const shape = Math.min(1, x / 0.03) * Math.min(1, (0.42 - x) / 0.05);
  const s = Math.sin(2 * Math.PI * 158 * x) + 0.5 * Math.sin(2 * Math.PI * 316 * x + 0.4) + 0.24 * Math.sin(2 * Math.PI * 474 * x);
  return Math.tanh(s * (0.8 + 0.25 * Math.sin(2 * Math.PI * 27 * x))) * shape * 0.34;
});

export const NOTE = { D2: 73.42, G2: 98, A2: 110, B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185, G3: 196, A3: 220, B3: 246.94, Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440, B4: 493.88, Cs5: 554.37, D5: 587.33, E5: 659.26, Fs5: 739.99 };

export function reverb(input, combs, decay) {
  const out = new Float32Array(input.length);
  for (const size of combs) {
    const buffer = new Float32Array(size);
    let damp = 0;
    for (let i = 0, k = 0; i < input.length; i += 1, k = (k + 1) % size) {
      const y = buffer[k];
      damp += (y - damp) * 0.42;
      buffer[k] = input[i] + damp * decay;
      out[i] += y / combs.length;
    }
  }
  for (const size of [1051, 337]) {
    const buffer = new Float32Array(size);
    for (let i = 0, k = 0; i < input.length; i += 1, k = (k + 1) % size) {
      const y = buffer[k];
      const x = out[i];
      buffer[k] = x + y * 0.5;
      out[i] = y - x * 0.5;
    }
  }
  return out;
}

/** Writes a 16-bit stereo WAV. `at(c, i)` gives sample i of channel c. */
export function wav(length, at) {
  const out = Buffer.alloc(44 + length * 4);
  out.write("RIFF", 0); out.writeUInt32LE(36 + length * 4, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(length * 4, 40);
  for (let i = 0; i < length; i += 1) for (const c of [0, 1]) out.writeInt16LE(Math.round(at(c, i) * 32767), 44 + i * 4 + c * 2);
  return out;
}
