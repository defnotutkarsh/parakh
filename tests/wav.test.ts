import assert from "node:assert/strict";
import { describe, it } from "node:test";

type WavModule = typeof import("../src/lib/client/wav");
const { createStreamingResampler } = (await import(
  new URL("../src/lib/client/wav.ts", import.meta.url).href
)) as WavModule;

const OUT_RATE = 16_000;
const MIC_BLOCK = 128; // AudioWorklet hands over 128 samples at a time

function tone(hz: number, rate: number, seconds: number): Float32Array {
  return Float32Array.from(
    { length: Math.round(rate * seconds) },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
  );
}

function convert(input: Float32Array, fromRate: number, blockSize: number): Float32Array {
  const resampler = createStreamingResampler(fromRate, OUT_RATE);
  const out: number[] = [];
  for (let i = 0; i < input.length; i += blockSize) {
    out.push(...resampler.process(input.subarray(i, i + blockSize)));
  }
  out.push(...resampler.flush());
  return Float32Array.from(out);
}

const rms = (x: Float32Array) =>
  Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
const decibels = (ratio: number) => 20 * Math.log10(ratio);

describe("createStreamingResampler", () => {
  for (const rate of [48_000, 44_100, 96_000]) {
    it(`keeps the length of a clip from a ${rate} Hz microphone`, () => {
      const out = convert(tone(440, rate, 2), rate, MIC_BLOCK);
      assert.ok(Math.abs(out.length - OUT_RATE * 2) <= 1, `got ${out.length} samples`);
    });

    it(`keeps speech tones clean from ${rate} Hz`, () => {
      for (const hz of [500, 3000, 6000]) {
        const out = convert(tone(hz, rate, 0.5), rate, MIC_BLOCK).subarray(400, 7600);
        const ideal = tone(hz, OUT_RATE, 0.5).subarray(400, 7600);
        const error = out.map((v, i) => v - ideal[i]);
        const cleanness = decibels(rms(ideal) / rms(error));
        assert.ok(cleanness > 55, `${hz} Hz: only ${cleanness.toFixed(1)} dB clean`);
      }
    });

    it(`removes sounds that cannot exist at 16 kHz from ${rate} Hz`, () => {
      for (const hz of [9000, 10_000, 12_000]) {
        const input = tone(hz, rate, 0.5);
        const out = convert(input, rate, MIC_BLOCK).subarray(400, 7600);
        const leak = decibels(rms(out) / rms(input));
        assert.ok(leak < -60, `${hz} Hz leaks at ${leak.toFixed(1)} dB`);
      }
    });

    it(`gives the same audio whatever the block size from ${rate} Hz`, () => {
      const input = tone(1234, rate, 0.25);
      const whole = convert(input, rate, input.length);
      for (const block of [1, 128, 2048]) {
        assert.deepEqual(convert(input, rate, block), whole, `block size ${block}`);
      }
    });
  }

  it("also raises an 8 kHz Bluetooth headset to 16 kHz", () => {
    const out = convert(tone(1000, 8000, 0.5), 8000, MIC_BLOCK);
    assert.ok(Math.abs(out.length - 8000) <= 1);
    const ideal = tone(1000, OUT_RATE, 0.5).subarray(400, 7600);
    const error = out.subarray(400, 7600).map((v, i) => v - ideal[i]);
    assert.ok(decibels(rms(ideal) / rms(error)) > 55);
  });

  it("passes 16 kHz audio through as a separate copy", () => {
    const input = tone(500, OUT_RATE, 0.01);
    const out = createStreamingResampler(OUT_RATE, OUT_RATE).process(input);
    assert.deepEqual(out, input);
    assert.notEqual(out.buffer, input.buffer);
  });
});
