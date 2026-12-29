import assert from "node:assert/strict";
import { describe, it } from "node:test";

type DetectorModule = typeof import("../src/lib/client/speech-detector");
const {
  FRAME_SAMPLES,
  createEchoMeter,
  createSpeechDetector,
  echoSamplesInClip,
  isTalkingOver,
  soundsLikeSpeech,
  stillSpeaking,
} = (await import(
  new URL("../src/lib/client/speech-detector.ts", import.meta.url).href
)) as DetectorModule;

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Stand-in model: a frame filled with 0.9 is "90% speech". */
const readFirstSample = async (frame: Float32Array) => frame[0];

async function detectorHearing(chances: number[], model = readFirstSample) {
  const detector = createSpeechDetector(async () => model);
  await settle();
  for (const chance of chances) {
    detector.push(new Float32Array(FRAME_SAMPLES).fill(chance));
    await settle();
  }
  return detector;
}

const times = (n: number, chance: number) => new Array<number>(n).fill(chance);

describe("createSpeechDetector", () => {
  it("finds the speech in a clip and keeps a margin on both sides", async () => {
    const detector = await detectorHearing([
      ...times(20, 0),
      ...times(10, 1),
      ...times(30, 0),
    ]);
    assert.deepEqual(detector.findSpeech(0, 60 * FRAME_SAMPLES), {
      start: 20 * FRAME_SAMPLES - 8000, // 500 ms before
      end: 30 * FRAME_SAMPLES + 4800, // 300 ms after
    });
  });

  it("measures from where the clip started, not from the start of the call", async () => {
    const detector = await detectorHearing([...times(60, 0), ...times(20, 1)]);
    const clipStart = 40 * FRAME_SAMPLES;
    const speech = detector.findSpeech(clipStart, detector.position() - clipStart);
    assert.deepEqual(speech, {
      start: 20 * FRAME_SAMPLES - 8000,
      end: 40 * FRAME_SAMPLES, // the clip ends before the 300 ms margin does
    });
  });

  it("keeps a soft word ending that is below the starting bar", async () => {
    const detector = await detectorHearing([
      ...times(10, 1),
      ...times(5, 0.4),
      ...times(30, 0),
    ]);
    const speech = detector.findSpeech(0, 45 * FRAME_SAMPLES);
    assert.ok(speech && speech !== "none");
    assert.equal(speech.end, 15 * FRAME_SAMPLES + 4800);
  });

  it("does not take a click for a word", async () => {
    const detector = await detectorHearing([...times(10, 0), 1, 1, ...times(10, 0)]);
    assert.equal(detector.findSpeech(0, 22 * FRAME_SAMPLES), "none");
  });

  it("gives no answer for a clip that began before the model was ready", async () => {
    let finishLoading = () => {};
    const detector = createSpeechDetector(
      () => new Promise((resolve) => (finishLoading = () => resolve(readFirstSample))),
    );
    detector.push(new Float32Array(10 * FRAME_SAMPLES).fill(1));
    assert.equal(detector.speechChance(), null);

    finishLoading();
    await settle();
    for (let i = 0; i < 10; i += 1) {
      detector.push(new Float32Array(FRAME_SAMPLES).fill(1));
      await settle();
    }
    assert.equal(detector.speechChance(), 1);
    assert.equal(detector.findSpeech(0, detector.position()), null);
    assert.notEqual(detector.findSpeech(10 * FRAME_SAMPLES, 10 * FRAME_SAMPLES), null);
  });

  it("goes quiet and reports once when the model cannot load", async () => {
    const reasons: unknown[] = [];
    const detector = createSpeechDetector(
      () => Promise.reject(new Error("offline")),
      (reason) => reasons.push(reason),
    );
    await settle();
    detector.push(new Float32Array(100 * FRAME_SAMPLES).fill(1));
    assert.equal(detector.speechChance(), null);
    assert.equal(detector.findSpeech(0, detector.position()), null);
    assert.equal(reasons.length, 1);
  });

  it("stops using the model on a device that cannot keep up", async () => {
    let reported = 0;
    const detector = createSpeechDetector(
      async () => () => new Promise(() => {}),
      () => (reported += 1),
    );
    await settle();
    detector.push(new Float32Array(40 * FRAME_SAMPLES).fill(1));
    assert.equal(reported, 1);
    assert.equal(detector.speechChance(), null);
  });

  it("handles microphone blocks that do not line up with frames", async () => {
    const detector = createSpeechDetector(async () => readFirstSample);
    await settle();
    for (let i = 0; i < 48; i += 1) {
      detector.push(new Float32Array(43).fill(1));
      await settle();
    }
    assert.equal(detector.position(), 48 * 43);
    assert.equal(detector.speechChance(), 1);
  });
});

describe("speech rules", () => {
  const quietRoom = 0.005;

  it("trusts the model over loudness", () => {
    const loudFan = { rms: 0.06, noiseFloor: 0.02, speechChance: 0.05 };
    assert.equal(soundsLikeSpeech(loudFan), false);
    assert.equal(stillSpeaking(loudFan), false);

    const softVoice = { rms: 0.015, noiseFloor: quietRoom, speechChance: 0.9 };
    assert.equal(soundsLikeSpeech(softVoice), true);
    assert.equal(soundsLikeSpeech({ ...softVoice, speechChance: null }), false);
  });

  it("ignores faint voices such as a TV in another room", () => {
    const farTv = { rms: 0.004, noiseFloor: 0.004, speechChance: 0.95 };
    assert.equal(soundsLikeSpeech(farTv), false);
    assert.equal(stillSpeaking(farTv), false);
  });

  it("keeps the previous loudness limits when there is no model answer", () => {
    const at = (rms: number) => ({ rms, noiseFloor: quietRoom, speechChance: null });
    assert.equal(soundsLikeSpeech(at(0.025)), true);
    assert.equal(soundsLikeSpeech(at(0.023)), false);
    assert.equal(stillSpeaking(at(0.015)), true);
    assert.equal(stillSpeaking(at(0.014)), false);
    assert.equal(isTalkingOver(at(0.08), 0), true);
    assert.equal(isTalkingOver(at(0.07), 0), false);
  });

  it("interrupts Asha only for a voice that is also loud", () => {
    const heard = { noiseFloor: quietRoom };
    assert.equal(isTalkingOver({ ...heard, rms: 0.1, speechChance: 0.9 }, 0), true);
    assert.equal(isTalkingOver({ ...heard, rms: 0.1, speechChance: 0.1 }, 0), false); // door slam
    assert.equal(isTalkingOver({ ...heard, rms: 0.03, speechChance: 0.9 }, 0), false); // Asha's echo
  });
});

describe("Asha's echo", () => {
  const voice = (rms: number) => ({ rms, noiseFloor: 0.005, speechChance: 0.9 });
  const silence = { rms: 0.002, noiseFloor: 0.005, speechChance: 0.02 };
  const afterGreeting = (heard: typeof silence) => {
    const meter = createEchoMeter();
    for (let tick = 0; tick < 80; tick += 1) meter.hear(heard, true); // about 5 s
    return meter;
  };
  const speakers = afterGreeting(voice(0.1)).level();
  const headphones = afterGreeting(silence).level();

  it("does not let her interrupt herself on loud speakers", () => {
    assert.equal(isTalkingOver(voice(0.12), 0), true); // what used to happen
    assert.equal(isTalkingOver(voice(0.12), speakers), false);
    assert.equal(isTalkingOver(voice(0.3), speakers), true); // someone right at the mic
  });

  it("lets a candidate on headphones cut in, even after talking softly for a while", () => {
    const meter = afterGreeting(silence);
    for (let tick = 0; tick < 60; tick += 1) meter.hear(voice(0.07), false);
    assert.equal(isTalkingOver(voice(0.1), meter.level()), true);
  });

  it("forgets the echo when the candidate puts headphones on", () => {
    const meter = afterGreeting(voice(0.1));
    for (let tick = 0; tick < 300; tick += 1) meter.hear(silence, false);
    assert.equal(isTalkingOver(voice(0.1), meter.level()), true);
  });

  const clip = { startedAt: 10_000, echoTailMs: 300 };

  it("drops her voice and its tail from the start of a clip on speakers", () => {
    const cutIn = { ...clip, ashaStoppedAt: 10_500, echoLevel: speakers };
    assert.equal(echoSamplesInClip({ ...cutIn, talkedOver: true }), 800 * 16);
    const answer = { ...clip, ashaStoppedAt: 9_900, echoLevel: speakers };
    assert.equal(echoSamplesInClip({ ...answer, talkedOver: false }), 200 * 16);
  });

  it("keeps the first word of a candidate who cuts in on headphones", () => {
    const cutIn = { ...clip, ashaStoppedAt: 10_500, echoLevel: headphones };
    assert.equal(echoSamplesInClip({ ...cutIn, talkedOver: true }), 0);
    // Pressing the button is different: nobody speaks before they press it
    assert.equal(echoSamplesInClip({ ...cutIn, talkedOver: false }), 500 * 16);
  });

  it("drops nothing when she stopped long before the clip", () => {
    const later = { ...clip, ashaStoppedAt: 5_000, talkedOver: false };
    assert.equal(echoSamplesInClip({ ...later, echoLevel: speakers }), 0);
    assert.equal(echoSamplesInClip({ ...later, echoLevel: headphones }), 0);
  });

  it("finds no speech in a clip that held only her voice", async () => {
    // 500 ms of Asha, a 300 ms tail, then a silent room
    const detector = await detectorHearing([...times(24, 1), ...times(30, 0)]);
    const length = 54 * FRAME_SAMPLES;
    assert.notEqual(detector.findSpeech(0, length), "none"); // what used to be sent
    const echo = 800 * 16;
    assert.equal(detector.findSpeech(echo, length - echo), "none");
  });
});
