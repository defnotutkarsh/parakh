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

/**
 * Downsamples mono PCM samples via linear interpolation (always returns a freshly
 * allocated Float32Array so live WebAudio callbacks cannot alias reused buffers).
 */
export function downsampleLinearMono(
  input: Float32Array,
  fromRate: number,
  toRate = TARGET_SAMPLE_RATE,
): Float32Array {
  if (input.length === 0) {
    return new Float32Array(0);
  }
  if (fromRate <= 0 || toRate <= 0 || fromRate === toRate) {
    return new Float32Array(input);
  }
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);
  const lastIdx = input.length - 1;
  for (let i = 0; i < outputLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx < lastIdx ? idx : lastIdx];
    const s1 = input[idx + 1 < lastIdx ? idx + 1 : lastIdx];
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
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
      // Fall back to deterministic linear resampling
    }
  }

  return downsampleLinearMono(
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
