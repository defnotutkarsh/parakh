/**
 * Did anyone actually speak in this phone recording? Speech-to-text turns silence, line
 * noise or a knock into "हाँ" ("yes"), which would count as an answer the applicant never
 * gave. So the Silero speech model listens first, the same one the browser calls use.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as ort from "onnxruntime-web";

/** Silero takes 32 ms at a time, plus the last 4 ms of the piece before. */
const FRAMES_BY_RATE: Record<number, { frame: number; context: number }> = {
  8_000: { frame: 256, context: 32 },
  16_000: { frame: 512, context: 64 },
};
const SPEECH_CHANCE = 0.5;
/** Fewer than this (about 100 ms) is a click or a cough, not a word. */
const MIN_SPEECH_FRAMES = 3;
/** Only used when the model cannot run: louder than an ordinary phone line's hiss. */
const LOUD_ENOUGH = 0.02;

export interface PcmClip {
  sampleRate: number;
  samples: Float32Array;
}

/** Reads an uncompressed 16-bit wav file, or returns null for anything else. */
export function readWav(bytes: ArrayBuffer): PcmClip | null {
  const view = new DataView(bytes);
  const tag = (at: number) =>
    at + 4 <= bytes.byteLength ? String.fromCharCode(...new Uint8Array(bytes, at, 4)) : "";
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;

  let format: { channels: number; sampleRate: number } | null = null;
  for (let at = 12; at + 8 <= bytes.byteLength; ) {
    const body = at + 8;
    const size = view.getUint32(at + 4, true);
    if (tag(at) === "fmt " && body + 16 <= bytes.byteLength) {
      const isPcm16 = view.getUint16(body, true) === 1 && view.getUint16(body + 14, true) === 16;
      if (!isPcm16) return null;
      format = {
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
      };
    }
    if (tag(at) === "data" && format && format.channels > 0) {
      const step = format.channels * 2;
      const available = Math.min(size, bytes.byteLength - body);
      const samples = new Float32Array(Math.floor(available / step));
      for (let i = 0; i < samples.length; i += 1) {
        samples[i] = view.getInt16(body + i * step, true) / 0x8000;
      }
      return { sampleRate: format.sampleRate, samples };
    }
    at = body + size + (size % 2);
  }
  return null;
}

let session: Promise<ort.InferenceSession> | null = null;

/** Takes a moment the first time, so call it early. Later calls reuse the model. */
export function loadSpeechModel(): Promise<ort.InferenceSession> {
  session ??= (async () => {
    ort.env.wasm.numThreads = 1;
    // Bundling moves the library away from its engine, so say where that is. Naming each
    // file in full also tells the build to deploy exactly these, not the whole 140 MB.
    ort.env.wasm.wasmPaths = {
      mjs: pathToFileURL(
        path.join(
          process.cwd(),
          "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
        ),
      ).href,
      wasm: pathToFileURL(
        path.join(
          process.cwd(),
          "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
        ),
      ).href,
    };
    const model = await readFile(
      path.join(process.cwd(), "src/assets/silero-vad/silero_vad.onnx"),
    );
    return ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
  })();
  session.catch(() => {
    session = null; // Try again next time
  });
  return session;
}

async function countSpeechFrames({ sampleRate, samples }: PcmClip): Promise<number> {
  const { frame, context } = FRAMES_BY_RATE[sampleRate];
  const model = await loadSpeechModel();
  const rate = new ort.Tensor("int64", BigInt64Array.from([BigInt(sampleRate)]), []);
  let memory: ort.Tensor = new ort.Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);
  const input = new Float32Array(context + frame);
  let speechFrames = 0;
  for (let at = 0; at + frame <= samples.length; at += frame) {
    input.copyWithin(0, frame);
    input.set(samples.subarray(at, at + frame), context);
    const result = await model.run({
      input: new ort.Tensor("float32", input, [1, input.length]),
      state: memory,
      sr: rate,
    });
    memory = result.stateN;
    if ((result.output.data as Float32Array)[0] >= SPEECH_CHANCE) speechFrames += 1;
  }
  return speechFrames;
}

export async function hasSpeech(recording: Blob): Promise<boolean> {
  const clip = readWav(await recording.arrayBuffer());
  // Not a file we can look into, so leave it to speech-to-text
  if (!clip) return true;
  try {
    if (!FRAMES_BY_RATE[clip.sampleRate]) throw new Error(`Unexpected ${clip.sampleRate} Hz.`);
    return (await countSpeechFrames(clip)) >= MIN_SPEECH_FRAMES;
  } catch (err) {
    console.error("[phone] Speech model unavailable, going by loudness:", err);
    const peak = clip.samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    return peak > LOUD_ENOUGH;
  }
}
