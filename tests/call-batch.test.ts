import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { describe, it } from "node:test";
import type { CandidateRecord, PrismScorecard } from "../src/lib/types";

// Client files import through the "@/" alias, which plain Node does not know.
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

type BatchModule = typeof import("../src/lib/client/call-batch");
type ApiModule = typeof import("../src/lib/client/api");
type CampaignsModule = typeof import("../src/lib/client/campaigns");
type PolicyModule = typeof import("../src/lib/policy");
type TelephonyModule = typeof import("../src/lib/telephony");
const { buildCallList, isPhoneLineReady, runCallBatch, toCallablePhone } = (await import(
  `${srcUrl}lib/client/call-batch.ts`
)) as BatchModule;
const { EMPTY_TELEPHONY_CONFIG, ParakhApiError } = (await import(
  `${srcUrl}lib/client/api.ts`
)) as ApiModule;
const { mergeUploadedCandidate } = (await import(
  `${srcUrl}lib/client/campaigns.ts`
)) as CampaignsModule;
const { normalizeIndianPhone } = (await import(`${srcUrl}lib/policy.ts`)) as PolicyModule;
const { normalizeE164Phone } = (await import(`${srcUrl}lib/telephony.ts`)) as TelephonyModule;

const scorecard: PrismScorecard = {
  verdict: "HOLD",
  scores: { roleFit: 50, communication: 50, appliedRound: 50, policyMatch: 50 },
  quotes: [],
  policyReasons: [],
};
const person = (id: string, extra: Partial<CandidateRecord> = {}): CandidateRecord => ({
  id,
  name: id,
  phone: `+9198765432${id.padStart(2, "0")}`,
  fileName: `${id}.pdf`,
  status: "Pending",
  flags: [],
  probeQuestions: [],
  ...extra,
});
const three = [person("10"), person("11"), person("12")];
const apiError = (status: number, code: string, retryAfterSec?: number) =>
  new ParakhApiError({ status, code: code as never, message: code, retryAfterSec });

/** Runs a batch without real waiting and records what happened. */
async function run(
  dial: (candidate: CandidateRecord, controller: AbortController) => Promise<unknown>,
  options: { isStillListed?: (id: string) => boolean; gapMs?: number } = {},
) {
  const controller = new AbortController();
  const dialled: string[] = [];
  const waits: number[] = [];
  const last: Record<string, string> = {};
  const stopReason = await runCallBatch({
    candidates: three,
    dial: (candidate) => {
      dialled.push(candidate.id);
      return dial(candidate, controller);
    },
    onRow: (id, state) => void (last[id] = state.status),
    signal: controller.signal,
    gapMs: options.gapMs ?? 0,
    isStillListed: options.isStillListed,
    wait: async (ms) => void waits.push(ms),
  });
  return { dialled, waits, last, stopReason };
}

describe("call list", () => {
  it("calls everyone waiting and says why the others are left out", () => {
    const rows = buildCallList(
      [
        person("10"),
        person("11", { scorecard }),
        person("12", { scorecard: { ...scorecard, shortCallGuardTriggered: true } }),
        person("13", { phoneCallAt: "2026-12-29T10:00:00.000Z" }),
        person("14"),
        person("15", { phone: "" }),
        person("16", { phone: "12345" }),
        person("17", { phone: "098765 43210" }),
      ],
      (id) => id === "14",
    );
    const summary = rows.map((r) => r.blocked ?? r.leftOut ?? "call");
    assert.deepEqual(summary, [
      "call",
      "Already screened",
      "call",
      "Phone call already placed",
      "Already called, waiting for a score",
      "No phone number on the resume",
      "Phone number looks wrong",
      "Same number as 10",
    ]);
  });

  it("agrees with the dial route about which numbers can be called", () => {
    for (const raw of [
      "9876543210",
      "+91 98765-43210",
      "09876543210",
      "00919876543210",
      "+1 (650) 555-1234",
      "+911234567890",
      "+12345",
      "+9198765abcde",
      "1234567890",
      "",
    ]) {
      assert.equal(
        toCallablePhone(raw),
        normalizeE164Phone(raw, normalizeIndianPhone).normalized,
        raw,
      );
    }
  });

  it("needs every phone line detail before real calls", () => {
    const line = {
      provider: "twilio" as const,
      accountId: "AC1",
      authToken: "t",
      fromNumber: "+14155552671",
      streamWssUrl: "wss://bridge.example.com/s",
    };
    assert.equal(isPhoneLineReady(line), true);
    assert.equal(isPhoneLineReady({ ...line, authToken: " " }), false);
    assert.equal(isPhoneLineReady({ ...line, streamWssUrl: "ws://x.com" }), false);
    assert.equal(isPhoneLineReady(EMPTY_TELEPHONY_CONFIG), false);
  });

  it("remembers a placed call when the same resume is added again", () => {
    const called = person("10", { phoneCallAt: "2026-12-29T10:00:00.000Z" });
    const merged = mergeUploadedCandidate([called], person("10"));
    assert.equal(merged.candidates[0].phoneCallAt, called.phoneCallAt);
  });
});

describe("calling the list", () => {
  it("calls everyone once, with a gap between calls", async () => {
    const result = await run(async () => {}, { gapMs: 1100 });
    assert.deepEqual(result.dialled, ["10", "11", "12"]);
    assert.deepEqual(result.waits, [1100, 1100]);
    assert.deepEqual(result.last, { "10": "done", "11": "done", "12": "done" });
    assert.equal(result.stopReason, null);
  });

  it("carries on after one bad number, and never redials an unclear one", async () => {
    const result = await run(async ({ id }) => {
      if (id === "10") throw apiError(422, "UPSTREAM_ERROR");
      if (id === "11") throw apiError(504, "UPSTREAM_TIMEOUT");
    });
    assert.deepEqual(result.dialled, ["10", "11", "12"]);
    assert.deepEqual(result.last, { "10": "failed", "11": "unsure", "12": "done" });
  });

  it("gives up at once when the login is wrong", async () => {
    const result = await run(async () => {
      throw apiError(401, "INVALID_BYOK_KEY");
    });
    assert.deepEqual(result.dialled, ["10"]);
    assert.equal(result.stopReason, "INVALID_BYOK_KEY");
  });

  it("waits and retries the same person when going too fast", async () => {
    let refused = false;
    const result = await run(async ({ id }) => {
      if (id === "11" && !refused) {
        refused = true;
        throw apiError(429, "RATE_LIMITED", 7);
      }
    });
    assert.deepEqual(result.dialled, ["10", "11", "11", "12"]);
    assert.deepEqual(result.waits, [7000]);
    assert.equal(result.last["11"], "done");
  });

  it("stops when told to, and skips people removed from the job", async () => {
    const stopped = await run(async (_candidate, controller) => controller.abort());
    assert.deepEqual(stopped.dialled, ["10"]);

    const removed = await run(async () => {}, { isStillListed: (id) => id !== "11" });
    assert.deepEqual(removed.dialled, ["10", "12"]);
    assert.equal(removed.last["11"], "not_called");
  });
});
