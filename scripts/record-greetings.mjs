#!/usr/bin/env node
/**
 * Records Asha's hello in every language on the front page, in the same voice she uses
 * on real calls. Writes public/audio/greeting-<language>.mp3 and the bar heights in
 * src/lib/asha-greeting-clips.json.
 *
 *   node scripts/record-greetings.mjs              # all languages
 *   node scripts/record-greetings.mjs ta-IN kn-IN  # only these
 *
 * Needs SARVAM_API_KEY in .env.local, and ffmpeg. Uses a few Sarvam credits.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { GREETINGS, greetingAudioSrc } from "../src/lib/asha-greetings.ts";
import { LANGUAGE_PRESETS } from "../src/lib/types.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const CLIPS_PATH = path.join(ROOT, "src/lib/asha-greeting-clips.json");
const BAR_COUNT = 52;
const QUIETEST_BAR = 8;
const SAMPLE_RATE = 22_050;

function loadApiKey() {
  if (process.env.SARVAM_API_KEY) return process.env.SARVAM_API_KEY.trim();
  const envPath = path.join(ROOT, ".env.local");
  const raw = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const match = raw.match(/^SARVAM_API_KEY=(.+)$/m);
  if (!match) throw new Error("SARVAM_API_KEY not found in env or .env.local");
  return match[1].trim().replace(/^["']|["']$/g, "");
}

/** Same request as sarvamTts in src/lib/sarvam.ts. */
async function speak(greeting, apiKey) {
  const preset = LANGUAGE_PRESETS[greeting.id];
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "bulbul:v4-flash",
      text: greeting.text,
      target_language_code: preset.ttsLanguageCode,
      speaker: preset.speaker,
      pace: preset.pace,
      temperature: preset.temperature,
      enable_preprocessing: false,
      output_audio_codec: "mp3",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Sarvam HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const audio = (await res.json()).audios?.[0];
  if (!audio) throw new Error("Sarvam returned no audio");
  return Buffer.from(audio, "base64");
}

/** Length, and loudness in equal slices as a percent of the loudest slice. */
function measure(file) {
  const pcm = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", file, "-f", "s16le", "-ac", "1", "-ar", String(SAMPLE_RATE), "-"],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const total = Math.floor(pcm.length / 2);
  const loudness = Array.from({ length: BAR_COUNT }, (_, bar) => {
    const from = Math.floor((bar * total) / BAR_COUNT);
    const to = Math.floor(((bar + 1) * total) / BAR_COUNT);
    let sum = 0;
    for (let i = from; i < to; i++) sum += pcm.readInt16LE(i * 2) ** 2;
    return Math.sqrt(sum / Math.max(1, to - from));
  });
  const loudest = Math.max(...loudness);
  if (!(loudest > 0)) throw new Error(`${file} is silent`);
  return {
    seconds: Math.round(total / SAMPLE_RATE),
    peaks: loudness.map((value) => Math.max(QUIETEST_BAR, Math.round((value / loudest) * 100))),
  };
}

const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !GREETINGS.some((greeting) => greeting.id === id));
if (unknown.length) throw new Error(`No greeting for: ${unknown.join(", ")}`);

const apiKey = loadApiKey();
const clips = fs.existsSync(CLIPS_PATH) ? JSON.parse(fs.readFileSync(CLIPS_PATH, "utf8")) : {};
for (const greeting of GREETINGS) {
  if (wanted.length && !wanted.includes(greeting.id)) continue;
  const file = path.join(ROOT, "public", greetingAudioSrc(greeting.id));
  fs.writeFileSync(file, await speak(greeting, apiKey));
  clips[greeting.id] = measure(file);
  console.log(`✓ ${greeting.english}: ${clips[greeting.id].seconds}s`);
}

const lines = GREETINGS.filter(({ id }) => clips[id]).map(
  ({ id }) => `  ${JSON.stringify(id)}: ${JSON.stringify(clips[id])}`,
);
fs.writeFileSync(CLIPS_PATH, `{\n${lines.join(",\n")}\n}\n`);
