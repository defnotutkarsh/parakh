import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

type GreetingsModule = typeof import("../src/lib/asha-greetings");
type TypesModule = typeof import("../src/lib/types");

const { GREETINGS, getGreeting, greetingAudioSrc } = (await import(
  new URL("../src/lib/asha-greetings.ts", import.meta.url).href
)) as GreetingsModule;
const { LANGUAGE_PRESETS } = (await import(
  new URL("../src/lib/types.ts", import.meta.url).href
)) as TypesModule;

const clips = JSON.parse(
  fs.readFileSync(new URL("../src/lib/asha-greeting-clips.json", import.meta.url), "utf8"),
) as Record<string, { seconds: number; peaks: number[] }>;

describe("Asha's recorded greetings", () => {
  it("has its own recording and bar heights for every language on the front page", () => {
    for (const { id } of GREETINGS) {
      const file = new URL(`../public${greetingAudioSrc(id)}`, import.meta.url);
      assert.ok(fs.existsSync(file), `${id} has no recording`);
      assert.ok(clips[id]?.seconds > 0, `${id} has no length`);
      assert.equal(clips[id].peaks.length, 52, `${id} has the wrong number of bars`);
    }
  });

  it("greets in the language that was picked, with Hindi and Hinglish sharing one", () => {
    for (const { id } of Object.values(LANGUAGE_PRESETS)) {
      assert.equal(getGreeting(id).id, id === "hi-IN" ? "hinglish" : id);
    }
  });
});
