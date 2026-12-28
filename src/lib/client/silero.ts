import type { SpeechModel } from "@/lib/client/speech-detector";

const CONTEXT_SAMPLES = 64; // Silero also wants the end of the previous frame
const MEMORY_SHAPE = [2, 1, 128];

async function openSession() {
  if (typeof window === "undefined") {
    throw new Error("The speech model only runs in a browser.");
  }

  const ort = await import("onnxruntime-web/wasm");
  // More threads need special page headers, and one thread is plenty for a model this small
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    wasm: new URL("onnxruntime-web/ort-wasm-simd-threaded.wasm", import.meta.url).href,
  };

  const session = await ort.InferenceSession.create(
    new URL("../../assets/silero-vad/silero_vad.onnx", import.meta.url).href,
    { executionProviders: ["wasm"] },
  );
  return { ort, session };
}

let opened: ReturnType<typeof openSession> | null = null;

/**
 * Loads the Silero speech model (about 5 MB with its engine) and runs it in this browser.
 * No audio leaves the device here. Call it when a call starts, not on page load.
 * Later calls reuse the loaded model but start with an empty memory.
 */
export async function loadSileroModel(): Promise<SpeechModel> {
  opened ??= openSession();
  const { ort, session } = await opened.catch((err) => {
    opened = null; // Try again on the next call
    throw err;
  });

  const sampleRate = new ort.Tensor("int64", BigInt64Array.from([BigInt(16_000)]), []);
  const input = new Float32Array(CONTEXT_SAMPLES + 512);
  let memory = new ort.Tensor("float32", new Float32Array(2 * 128), MEMORY_SHAPE);

  return async (frame) => {
    input.copyWithin(0, input.length - CONTEXT_SAMPLES);
    input.set(frame, CONTEXT_SAMPLES);
    const result = await session.run({
      input: new ort.Tensor("float32", input, [1, input.length]),
      state: memory,
      sr: sampleRate,
    });
    memory = result.stateN as typeof memory;
    return (result.output.data as Float32Array)[0];
  };
}
