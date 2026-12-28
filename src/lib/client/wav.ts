const TARGET_SAMPLE_RATE = 16000;

const SAARAS_DIRECT_MIMES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
  "audio/x-aac",
  "audio/ogg",
  "audio/flac",
  "application/octet-stream",
]);

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodeMonoPcm16Wav(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataByteLength = samples.length * bytesPerSample;

  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, "WAVE");

  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM linear quantization
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeAscii(view, 36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 =
      clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return buffer;
}

export interface StreamingResampler {
  /** Converts the next block. Blocks may be any size; output has no seams between them. */
  process: (input: Float32Array) => Float32Array;
  /** Returns the last samples still inside the filter. Call once, at the end of a clip. */
  flush: () => Float32Array;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/**
 * Converts a live mono stream to another sample rate (windowed-sinc filter).
 *
 * Two things matter for speech-to-text here. Sounds above half the new rate are filtered
 * out first, otherwise they fold back into the speech range as false tones ("s" and "sh"
 * suffer most). And the read position is kept between blocks, because the microphone
 * delivers 128 samples at a time and restarting on each block adds hundreds of tiny
 * glitches per second.
 */
export function createStreamingResampler(
  fromRate: number,
  toRate = TARGET_SAMPLE_RATE,
): StreamingResampler {
  if (fromRate <= 0 || toRate <= 0 || fromRate === toRate) {
    return {
      process: (input) => new Float32Array(input),
      flush: () => new Float32Array(0),
    };
  }

  // Each output sample moves `step / phases` input samples forward (48 kHz -> 16 kHz: 3 / 1)
  const divisor = greatestCommonDivisor(Math.round(fromRate), Math.round(toRate));
  const step = Math.round(fromRate) / divisor;
  const phases = Math.round(toRate) / divisor;

  // Pass speech up to 90% of the usable range, fully blocked by 110%
  const usableHz = Math.min(fromRate, toRate) / 2;
  const cutoff = (0.9 * usableHz) / fromRate;
  const reach = Math.ceil((2.75 * fromRate) / (0.2 * usableHz));
  const taps = reach * 2;

  const kernels = new Map<number, Float32Array>();
  const kernelFor = (phase: number): Float32Array => {
    const cached = kernels.get(phase);
    if (cached) return cached;
    const kernel = new Float32Array(taps);
    let sum = 0;
    for (let i = 0; i < taps; i += 1) {
      const t = i - reach + 1 - phase / phases;
      const sinc =
        t === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * t) / (Math.PI * t);
      const x = (Math.PI * t) / reach;
      const blackman = 0.42 + 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
      kernel[i] = sinc * blackman;
      sum += kernel[i];
    }
    for (let i = 0; i < taps; i += 1) kernel[i] /= sum;
    kernels.set(phase, kernel);
    return kernel;
  };

  // Leading zeros let the first output sample line up with the first input sample
  let pending = new Float32Array(reach - 1);
  let readAt = 0;
  let phase = 0;

  const process = (input: Float32Array): Float32Array => {
    const joined = new Float32Array(pending.length + input.length);
    joined.set(pending, 0);
    joined.set(input, pending.length);

    const out: number[] = [];
    while (readAt + taps <= joined.length) {
      const kernel = kernelFor(phase);
      let value = 0;
      for (let i = 0; i < taps; i += 1) value += joined[readAt + i] * kernel[i];
      out.push(value);
      phase += step;
      readAt += Math.floor(phase / phases);
      phase %= phases;
    }

    const consumed = Math.min(readAt, joined.length);
    pending = joined.slice(consumed);
    readAt -= consumed;
    return Float32Array.from(out);
  };

  return { process, flush: () => process(new Float32Array(reach)) };
}

function resampleMono(
  input: Float32Array,
  fromRate: number,
  toRate = TARGET_SAMPLE_RATE,
): Float32Array {
  const resampler = createStreamingResampler(fromRate, toRate);
  const body = resampler.process(input);
  const tail = resampler.flush();
  const out = new Float32Array(body.length + tail.length);
  out.set(body, 0);
  out.set(tail, body.length);
  return out;
}

export interface TrimAndGateOptions {
  sampleRate?: number;
  frameMs?: number;
  minDurationMs?: number;
  minVoiceRms?: number;
  padFrames?: number;
}

export interface TrimAndGateResult {
  trimmed: Float32Array;
  passed: boolean;
  durationMs: number;
  peakRms: number;
  reason?: "too_short" | "below_floor";
}

/**
 * Trims leading/trailing silence from 16 kHz mono PCM using 20ms RMS frames,
 * preserves natural leading/trailing breath padding, and rejects clips that are
 * below the voice noise floor or shorter than `minDurationMs`.
 */
export function trimAndGatePcm16k(
  samples: Float32Array,
  options?: TrimAndGateOptions,
): TrimAndGateResult {
  const sampleRate = options?.sampleRate ?? TARGET_SAMPLE_RATE;
  const frameMs = options?.frameMs ?? 20;
  const minDurationMs = options?.minDurationMs ?? 400;
  const minVoiceRms = options?.minVoiceRms ?? 0.014;
  const padFrames = options?.padFrames ?? 5;

  if (samples.length === 0 || sampleRate <= 0) {
    return {
      trimmed: new Float32Array(0),
      passed: false,
      durationMs: 0,
      peakRms: 0,
      reason: "below_floor",
    };
  }

  const frameSize = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const numFrames = Math.ceil(samples.length / frameSize);

  let firstVoiceFrame = -1;
  let lastVoiceFrame = -1;
  let peakRms = 0;

  for (let f = 0; f < numFrames; f += 1) {
    const start = f * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    const count = end - start;
    if (count <= 0) continue;

    let sumSq = 0;
    for (let i = start; i < end; i += 1) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    if (rms > peakRms) {
      peakRms = rms;
    }
    if (rms >= minVoiceRms) {
      if (firstVoiceFrame === -1) {
        firstVoiceFrame = f;
      }
      lastVoiceFrame = f;
    }
  }

  if (firstVoiceFrame === -1) {
    return {
      trimmed: new Float32Array(0),
      passed: false,
      durationMs: 0,
      peakRms,
      reason: "below_floor",
    };
  }

  const trimStart = Math.max(0, (firstVoiceFrame - padFrames) * frameSize);
  const trimEnd = Math.min(
    samples.length,
    (lastVoiceFrame + 1 + padFrames) * frameSize,
  );
  const trimmed = samples.slice(trimStart, trimEnd);
  const durationMs = Math.round((trimmed.length / sampleRate) * 1000);

  if (durationMs < minDurationMs) {
    return {
      trimmed,
      passed: false,
      durationMs,
      peakRms,
      reason: "too_short",
    };
  }

  return {
    trimmed,
    passed: true,
    durationMs,
    peakRms,
  };
}

function mixToMono(audioBuffer: AudioBuffer): Float32Array {
  const { numberOfChannels, length } = audioBuffer;
  if (numberOfChannels === 1) {
    return audioBuffer.getChannelData(0);
  }
  const mixed = new Float32Array(length);
  for (let ch = 0; ch < numberOfChannels; ch += 1) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      mixed[i] += data[i] / numberOfChannels;
    }
  }
  return mixed;
}

async function resampleTo16kMono(audioBuffer: AudioBuffer): Promise<Float32Array> {
  if (audioBuffer.sampleRate === TARGET_SAMPLE_RATE) {
    return mixToMono(audioBuffer);
  }

  const OfflineCtx =
    typeof window !== "undefined"
      ? window.OfflineAudioContext ??
        (window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;

  if (OfflineCtx) {
    try {
      const targetFrames = Math.max(
        1,
        Math.ceil(audioBuffer.duration * TARGET_SAMPLE_RATE),
      );
      const offline = new OfflineCtx(1, targetFrames, TARGET_SAMPLE_RATE);
      const source = offline.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      return rendered.getChannelData(0);
    } catch {
      // Fall back to our own resampler
    }
  }

  return resampleMono(
    mixToMono(audioBuffer),
    audioBuffer.sampleRate,
    TARGET_SAMPLE_RATE,
  );
}

/**
 * Converts browser MediaRecorder audio (e.g. `audio/webm;codecs=opus` or `audio/mp4`)
 * into standard 16 kHz mono 16-bit PCM WAV (`audio/wav`) accepted natively by Saaras v4.
 * Falls back cleanly to a stripped/safe MIME Blob if browser decoding is unavailable.
 */
export async function prepareAudioForStt(
  recordedBlob: Blob,
  fallbackFileName: string,
  audioCtx: AudioContext | null,
): Promise<{ blob: Blob; fileName: string }> {
  const baseMime = (recordedBlob.type || "").split(";")[0].trim().toLowerCase();
  if (baseMime === "audio/wav" || baseMime === "audio/x-wav" || baseMime === "audio/wave") {
    return {
      blob: new Blob([recordedBlob], { type: "audio/wav" }),
      fileName: fallbackFileName.endsWith(".wav")
        ? fallbackFileName
        : `turn-${Date.now()}.wav`,
    };
  }

  if (audioCtx && audioCtx.state !== "closed") {
    try {
      const rawBytes = await recordedBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(rawBytes.slice(0));
      const pcm16k = await resampleTo16kMono(decoded);
      const wavBuffer = encodeMonoPcm16Wav(pcm16k, TARGET_SAMPLE_RATE);
      return {
        blob: new Blob([wavBuffer], { type: "audio/wav" }),
        fileName: `turn-${Date.now()}.wav`,
      };
    } catch {
      // Fall through to MIME-sanitized fallback
    }
  }

  const safeMime = SAARAS_DIRECT_MIMES.has(baseMime)
    ? baseMime
    : "application/octet-stream";
  return {
    blob: new Blob([recordedBlob], { type: safeMime }),
    fileName: fallbackFileName,
  };
}
