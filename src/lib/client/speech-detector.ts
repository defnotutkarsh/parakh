/**
 * Decides when someone is speaking, using a speech model (Silero) on 16 kHz mono audio.
 * This file holds the bookkeeping and the rules; loading the model is in silero.ts.
 *
 * Every rule takes `speechChance: null` to mean "no model answer right now" (still
 * downloading, failed, or too slow on this device) and then falls back to loudness.
 */

const SAMPLE_RATE = 16_000;
export const FRAME_SAMPLES = 512; // 32 ms, the only size Silero accepts at 16 kHz

/** Chance of speech at which a frame counts as someone talking (Silero's own default). */
const SPEECH_CHANCE = 0.5;
/** Lower bar once they are talking, so soft word endings do not count as silence. */
const STILL_SPEAKING_CHANCE = 0.35;

/**
 * Quieter than this is a TV or a person across the room, not the candidate. Not tied to
 * the room's noise: the model can pick out a soft voice that is below a loud fan.
 */
const FAINT_VOICE_RMS = 0.006;

/** Fewer speech frames than this (~100 ms) in a clip is a click or cough, not a word. */
const MIN_SPEECH_FRAMES = 3;
/** Generous, because in noise the model notices the first word a little late. */
const PAD_BEFORE_SAMPLES = 0.5 * SAMPLE_RATE;
const PAD_AFTER_SAMPLES = 0.3 * SAMPLE_RATE;

/** About 1 s of audio waiting means the device cannot keep up, so stop using the model. */
const MAX_WAITING_FRAMES = 32;
/** An answer older than this many samples (250 ms) no longer describes "now". */
const FRESH_SAMPLES = 0.25 * SAMPLE_RATE;
/** The last few frames of a clip may not be scored yet when it ends. */
const MAX_UNSCORED_TAIL_SAMPLES = 4 * FRAME_SAMPLES;
/** 35 s of scores: longer than the longest clip (25 s) plus its pre-roll. */
const MAX_SCORES = Math.ceil((35 * SAMPLE_RATE) / FRAME_SAMPLES);

/** Returns the chance (0 to 1) that this 512-sample frame contains speech. */
export type SpeechModel = (frame: Float32Array) => Promise<number>;

export interface SpeechDetector {
  /** Feed every microphone block, in order, whether or not a clip is being recorded. */
  push: (pcm16k: Float32Array) => void;
  /** How many samples have been fed so far: the detector's clock. */
  position: () => number;
  /** Chance that someone is speaking now, or null when there is no fresh answer. */
  speechChance: () => number | null;
  /**
   * Where the speech is in the clip that started at `clipStart` on the detector's clock.
   * "none" means the model heard no speech. Null means it did not hear the whole clip.
   */
  findSpeech: (
    clipStart: number,
    clipLength: number,
  ) => { start: number; end: number } | "none" | null;
}

export function createSpeechDetector(
  loadModel: () => Promise<SpeechModel>,
  onUnavailable: (reason: unknown) => void = () => {},
): SpeechDetector {
  let model: SpeechModel | null = null;
  let failed = false;
  let running = false;
  let fed = 0;

  let frame = new Float32Array(FRAME_SAMPLES);
  let frameFilled = 0;
  const waiting: Array<{ samples: Float32Array; end: number }> = [];
  const scores: Array<{ end: number; chance: number }> = [];

  const giveUp = (reason: unknown) => {
    if (failed) return;
    failed = true;
    model = null;
    waiting.length = 0;
    scores.length = 0;
    onUnavailable(reason);
  };

  loadModel().then((loaded) => {
    model = loaded;
  }, giveUp);

  // One frame at a time: the model carries memory from each frame to the next
  const scoreWaitingFrames = async () => {
    if (running) return;
    running = true;
    try {
      for (let next = waiting.shift(); next && model; next = waiting.shift()) {
        const chance = await model(next.samples);
        if (failed) return;
        scores.push({ end: next.end, chance });
        if (scores.length > MAX_SCORES) scores.shift();
      }
    } catch (err) {
      giveUp(err);
    } finally {
      running = false;
    }
  };

  return {
    push: (pcm16k) => {
      let offset = 0;
      while (offset < pcm16k.length) {
        const take = Math.min(FRAME_SAMPLES - frameFilled, pcm16k.length - offset);
        frame.set(pcm16k.subarray(offset, offset + take), frameFilled);
        frameFilled += take;
        offset += take;
        fed += take;
        if (frameFilled === FRAME_SAMPLES) {
          if (model) waiting.push({ samples: frame, end: fed });
          frame = new Float32Array(FRAME_SAMPLES);
          frameFilled = 0;
        }
      }
      if (waiting.length > MAX_WAITING_FRAMES) {
        giveUp(new Error("This device is too slow to run the speech model live."));
        return;
      }
      if (waiting.length > 0) void scoreWaitingFrames();
    },

    position: () => fed,

    speechChance: () => {
      const latest = scores[scores.length - 1];
      return latest && fed - latest.end <= FRESH_SAMPLES ? latest.chance : null;
    },

    findSpeech: (clipStart, clipLength) => {
      const clipEnd = clipStart + clipLength;
      const inClip = scores.filter(
        (s) => s.end > clipStart && s.end - FRAME_SAMPLES < clipEnd,
      );
      const first = inClip[0];
      const last = inClip[inClip.length - 1];
      if (
        !first ||
        first.end - FRAME_SAMPLES > clipStart ||
        clipEnd - last.end > MAX_UNSCORED_TAIL_SAMPLES
      ) {
        return null;
      }

      if (inClip.filter((s) => s.chance >= SPEECH_CHANCE).length < MIN_SPEECH_FRAMES) {
        return "none";
      }
      const speech = inClip.filter((s) => s.chance >= STILL_SPEAKING_CHANCE);
      const speechStart = speech[0].end - FRAME_SAMPLES - clipStart;
      const speechEnd = speech[speech.length - 1].end - clipStart;
      return {
        start: Math.max(0, speechStart - PAD_BEFORE_SAMPLES),
        end: Math.min(clipLength, speechEnd + PAD_AFTER_SAMPLES),
      };
    },
  };
}

export interface HeardNow {
  /** Loudness of the voice band right now. */
  rms: number;
  /** Usual loudness of this room when nobody is speaking. */
  noiseFloor: number;
  speechChance: number | null;
}

/** Has the candidate started talking? */
export function soundsLikeSpeech({ rms, noiseFloor, speechChance }: HeardNow): boolean {
  if (speechChance === null) return rms > Math.max(0.024, noiseFloor * 2.6);
  return speechChance >= SPEECH_CHANCE && rms > FAINT_VOICE_RMS;
}

/** Are they still talking? */
export function stillSpeaking({ rms, noiseFloor, speechChance }: HeardNow): boolean {
  if (speechChance === null) return rms >= Math.max(0.015, noiseFloor * 1.75);
  return speechChance >= STILL_SPEAKING_CHANCE && rms > FAINT_VOICE_RMS;
}

/** Assume Asha can be heard until a few quiet seconds of her greeting show otherwise. */
const START_ECHO_LEVEL = 0.01;

export interface EchoMeter {
  /**
   * Call on every tick while Asha's audio plays. `learning` means the candidate cannot
   * cut in right now, so a voice in the microphone is taken to be hers.
   */
  hear: (heard: HeardNow, learning: boolean) => void;
  /** How loud Asha usually is in the microphone. */
  level: () => number;
}

/** Without headphones the microphone also hears Asha from the speakers. Measures how loud. */
export function createEchoMeter(): EchoMeter {
  let level = START_ECHO_LEVEL;
  let highestLearned = START_ECHO_LEVEL;
  return {
    hear: (heard, learning) => {
      const next = soundsLikeSpeech(heard)
        ? level + 0.05 * (heard.rms - level)
        : level * 0.99;
      if (learning) highestLearned = next;
      // Otherwise a candidate talking over her would count as echo and never be let in
      level = Math.min(next, highestLearned);
    },
    level: () => level,
  };
}

/**
 * Is the candidate talking over Asha? Always needs a loud voice, clearly louder than her
 * echo: to the model, Asha's own voice from the speakers is speech too.
 */
export function isTalkingOver(
  { rms, noiseFloor, speechChance }: HeardNow,
  echoLevel: number,
): boolean {
  return (
    rms > Math.max(0.075, noiseFloor * 4.2, echoLevel * 2.5) &&
    (speechChance === null || speechChance >= SPEECH_CHANCE)
  );
}

/**
 * How many samples at the start of a clip may hold Asha's voice. They must not be
 * transcribed, or her words end up in the candidate's answer. Times are in milliseconds.
 */
export function echoSamplesInClip(clip: {
  startedAt: number;
  ashaStoppedAt: number;
  /** How long her voice lingers in the room after her audio stops. */
  echoTailMs: number;
  echoLevel: number;
  /** The clip started because the candidate spoke while Asha was speaking. */
  talkedOver: boolean;
}): number {
  const ashaIsHeard = clip.echoLevel > FAINT_VOICE_RMS;
  // On headphones, what was heard before she stopped is the candidate's first word
  if (clip.talkedOver && !ashaIsHeard) return 0;
  const cleanFrom = clip.ashaStoppedAt + (ashaIsHeard ? clip.echoTailMs : 0);
  return Math.max(0, Math.round(((cleanFrom - clip.startedAt) * SAMPLE_RATE) / 1000));
}
