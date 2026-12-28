import assert from "node:assert/strict";
import { describe, it } from "node:test";

type HintLeakModule = typeof import("../src/lib/hint-leak");
const { countHintsUsed, transcribeWithHints } = (await import(
  new URL("../src/lib/hint-leak.ts", import.meta.url).href
)) as HintLeakModule;

// The hints the app sends for its sample job and applicant
const HINTS = [
  "Vikram Singh",
  "BTM Layout",
  "Bengaluru",
  "SaaS",
  "SMB",
  "CRM",
  "Hinglish",
  "CTC",
  "LPA",
];

// Both are real Saaras v4 answers for the same recording, with and without hints
const LEAKED =
  "जी हाँ, मैंने 3 साल BTM Layout में काम किया है, mostly SaaS में, CRM, Hinglish, CTC, LPA, SMB, ये सब software products बेचे हैं।";
const SPOKEN =
  "जी हाँ, मैंने 3 साल inside sales में काम किया है, mostly software products बेचे हैं।";

function fakeSaaras(withHints: string, withoutHints: string | Error) {
  const calls: string[][] = [];
  const transcribe = async (hints: string[]) => {
    calls.push(hints);
    const answer = hints.length > 0 ? withHints : withoutHints;
    if (answer instanceof Error) throw answer;
    return { transcript: answer };
  };
  return { calls, transcribe };
}

describe("countHintsUsed", () => {
  it("counts each hint once, whatever its case", () => {
    assert.equal(countHintsUsed(LEAKED, HINTS), 7);
    assert.equal(countHintsUsed("crm, CRM and Crm", HINTS), 1);
    assert.equal(countHintsUsed(SPOKEN, HINTS), 0);
  });

  it("matches whole words only", () => {
    assert.equal(countHintsUsed("LPAs CRMs SMBs", HINTS), 0);
    assert.equal(countHintsUsed("पुणे में", ["पुण"]), 0);
    assert.equal(countHintsUsed("मैं पुणे, में", ["पुणे"]), 1);
  });

  it("does not count a hint inside a longer one", () => {
    assert.equal(countHintsUsed("Zoho CRM use किया", ["CRM", "Zoho CRM"]), 1);
  });

  it("copes with symbols in a hint", () => {
    assert.equal(countHintsUsed("I know C++ (basic)", ["C++", "(basic)", ".*"]), 2);
  });
});

describe("transcribeWithHints", () => {
  it("uses the answer without hints when hints leaked", async () => {
    const saaras = fakeSaaras(LEAKED, SPOKEN);
    const result = await transcribeWithHints(HINTS, saaras.transcribe);
    assert.equal(result.transcript, SPOKEN);
    assert.deepEqual(saaras.calls, [HINTS, []]);
  });

  it("asks only once for a normal answer that uses a hint or two", async () => {
    const normal = "मेरा नाम Vikram Singh है और मैं BTM Layout में रहता हूँ।";
    const saaras = fakeSaaras(normal, "should not be asked");
    const result = await transcribeWithHints(HINTS, saaras.transcribe);
    assert.equal(result.transcript, normal);
    assert.equal(saaras.calls.length, 1);
  });

  it("keeps the first answer when the second try fails or is empty", async () => {
    for (const second of [new Error("timed out"), ""]) {
      const saaras = fakeSaaras(LEAKED, second);
      const result = await transcribeWithHints(HINTS, saaras.transcribe);
      assert.equal(result.transcript, LEAKED);
      assert.equal(saaras.calls.length, 2);
    }
  });

  it("passes on a failure of the first try", async () => {
    await assert.rejects(
      transcribeWithHints(HINTS, async () => {
        throw new Error("rate limited");
      }),
      /rate limited/,
    );
  });

  it("asks once when there are no hints at all", async () => {
    const saaras = fakeSaaras("unused", SPOKEN);
    await transcribeWithHints([], saaras.transcribe);
    assert.equal(saaras.calls.length, 1);
  });
});
