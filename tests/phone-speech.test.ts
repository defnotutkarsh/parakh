import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { describe, it } from "node:test";

// This file imports through the "@/" alias, which plain Node does not know.
type ResolveHook = (
  specifier: string,
  context: unknown,
  next: (specifier: string, context: unknown) => unknown,
) => unknown;
const srcUrl = new URL("../src/", import.meta.url).href;
(
  nodeModule as unknown as { registerHooks(hooks: { resolve: ResolveHook }): void }
).registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith("@/") ? `${srcUrl}${specifier.slice(2)}.ts` : specifier, context),
});

type SpeechModule = typeof import("../src/lib/phone-speech");
type WavModule = typeof import("../src/lib/client/wav");
const { hasSpeech, readWav } = (await import(`${srcUrl}lib/phone-speech.ts`)) as SpeechModule;
const { encodeMonoPcm16Wav } = (await import(`${srcUrl}lib/client/wav.ts`)) as WavModule;

const RATE = 8_000;
const wavOf = (seconds: number, sound: (t: number) => number) =>
  encodeMonoPcm16Wav(
    Float32Array.from({ length: seconds * RATE }, (_, i) => sound(i / RATE)),
    RATE,
  );
const noise = () => Math.random() * 2 - 1;

describe("speech check on phone recordings", () => {
  // Speech-to-text writes "हाँ" ("yes") for each of these
  it("hears no speech in silence, line noise or a knock", async () => {
    const sounds = {
      silence: () => 0,
      hiss: () => noise() * 0.002,
      "loud hiss": () => noise() * 0.08,
      knock: (t: number) => (t > 0.8 && t < 0.86 ? noise() * 0.3 : 0),
    };
    for (const [name, sound] of Object.entries(sounds)) {
      assert.equal(await hasSpeech(new Blob([wavOf(2, sound)])), false, name);
    }
  });

  it("leaves files it cannot read to speech-to-text", async () => {
    assert.equal(await hasSpeech(new Blob(["ID3 an mp3 file"])), true);
  });

  it("reads wav files with extra blocks, and only the first channel of stereo", () => {
    const plain = wavOf(1, () => 0.5);
    const clip = readWav(plain);
    assert.equal(clip?.sampleRate, RATE);
    assert.equal(clip?.samples.length, RATE);
    assert.ok(Math.abs((clip?.samples[0] ?? 0) - 0.5) < 0.001);

    // A "LIST" note between the format and the sound, as many programs write it
    const bytes = new Uint8Array(plain);
    const note = new TextEncoder().encode("LIST\u0004\u0000\u0000\u0000INFO");
    const withNote = new Uint8Array([...bytes.slice(0, 36), ...note, ...bytes.slice(36)]);
    assert.equal(readWav(withNote.buffer)?.samples.length, RATE);

    const stereo = plain.slice(0);
    new DataView(stereo).setUint16(22, 2, true);
    assert.equal(readWav(stereo)?.samples.length, RATE / 2);
  });
});
