import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { describe, it } from "node:test";
import type { CandidateRecord, PhoneCallRecord, PrismScorecard } from "../src/lib/types";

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
const { buildCallList, isPhoneLineReady, runCallBatch, toCallablePhone, whyPhoneIsOff } =
  (await import(`${srcUrl}lib/client/call-batch.ts`)) as BatchModule;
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
const phoneCall = (status: PhoneCallRecord["status"]): PhoneCallRecord => ({
  id: "0f8fad5b-d9cb-469f-a165-70867728950e",
  at: "2026-12-29T10:00:00.000Z",
  status,
});
const three = [person("10"), person("11"), person("12")];
const apiError = (status: number, code: string, retryAfterSec?: number) =>
  new ParakhApiError({ status, code: code as never, message: code, retryAfterSec });

/** Runs a batch without real waiting and records what happened. */
async function run(
  dial: (candidate: CandidateRecord, controller: AbortController) => Promise<unknown>,
  options: { isStillListed?: (id: string) => boolean; hasRoom?: () => boolean } = {},
) {
  const controller = new AbortController();
  const dialled: string[] = [];
  const waits: number[] = [];
  const last: Record<string, string> = {};
  const stop = await runCallBatch({
    candidates: three,
    dial: (candidate) => {
      dialled.push(candidate.id);
      return dial(candidate, controller);
    },
    onRow: (id, state) => void (last[id] = state.status),
    signal: controller.signal,
    hasRoom: options.hasRoom,
    isStillListed: options.isStillListed,
    wait: async (ms) => void waits.push(ms),
  });
  return { dialled, waits, last, stop };
}

describe("call list", () => {
  it("calls everyone waiting and says why the others are left out", () => {
    const rows = buildCallList(
      [
        person("10"),
        person("11", { scorecard }),
        person("12", { scorecard: { ...scorecard, shortCallGuardTriggered: true } }),
        person("13", { phoneCall: phoneCall("talking") }),
        person("14"),
        person("15", { phone: "" }),
        person("16", { phone: "12345" }),
        person("17", { phone: "098765 43210" }),
        person("18", { phoneCall: phoneCall("no_answer") }),
        person("19", { scorecard, phoneCall: { ...phoneCall("finished"), cutOff: true } }),
      ],
      (id) => id === "14",
    );
    const summary = rows.map((r) => r.blocked ?? r.leftOut ?? `call: ${r.note ?? "first time"}`);
    assert.deepEqual(summary, [
      "call: first time",
      "Already screened",
      "call: Last call was too short",
      "On a call now",
      "Already called, waiting for a score",
      "No phone number on the resume",
      "Phone number looks wrong",
      "Same number as 10",
      "call: No answer last time",
      "Last call was cut off",
    ]);
  });

  it("ignores phone numbers when the calls happen in the browser", () => {
    const rows = buildCallList(
      [
        person("10"),
        person("11", { phone: "" }),
        person("12", { phone: "+919876543210" }),
        person("13", { scorecard }),
        person("14", { phoneCall: phoneCall("talking") }),
      ],
      undefined,
      false,
    );
    assert.deepEqual(
      rows.map((r) => r.blocked ?? r.leftOut ?? "call"),
      ["call", "call", "call", "Already screened", "On a call now"],
    );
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

  it("needs the login and caller number before real calls, but no audio bridge", () => {
    const line = {
      provider: "twilio" as const,
      accountId: "AC1",
      authToken: "t",
      fromNumber: "+14155552671",
      streamWssUrl: "",
    };
    assert.equal(isPhoneLineReady(line), true);
    assert.equal(isPhoneLineReady({ ...line, authToken: " " }), false);
    assert.equal(isPhoneLineReady({ ...line, fromNumber: "4155552671" }), false);
    assert.equal(isPhoneLineReady(EMPTY_TELEPHONY_CONFIG), false);
  });

  it("says what is missing before anyone is rung", () => {
    const line = {
      ...EMPTY_TELEPHONY_CONFIG,
      provider: "plivo" as const,
      accountId: "MA1",
      authToken: "t",
      fromNumber: "+918045678900",
    };
    assert.equal(whyPhoneIsOff(line, true), null);
    assert.equal(whyPhoneIsOff(EMPTY_TELEPHONY_CONFIG, true)?.title, "No phone line connected");
    assert.match(
      whyPhoneIsOff({ ...line, authToken: "", fromNumber: "80456" }, true)?.detail ?? "",
      /^Still needed: Auth Token, Caller ID/,
    );
    assert.equal(whyPhoneIsOff(line, false)?.fix.opens, "sarvam key");
    const refused = whyPhoneIsOff(line, true, "Plivo refused the login");
    assert.equal(refused?.detail, "Plivo refused the login");
    assert.equal(refused?.canRetry, true);
  });

  it("remembers a placed call when the same resume is added again", () => {
    const called = person("10", { phoneCall: phoneCall("calling") });
    const merged = mergeUploadedCandidate([called], person("10"));
    assert.deepEqual(merged.candidates[0].phoneCall, called.phoneCall);
  });
});

describe("calling the list", () => {
  it("calls everyone once, and waits while too many calls are running", async () => {
    const roomAnswers = [true, false, false, true, true];
    const result = await run(async () => {}, { hasRoom: () => roomAnswers.shift() ?? true });
    assert.deepEqual(result.dialled, ["10", "11", "12"]);
    assert.equal(result.waits.length, 2);
    assert.deepEqual(result.last, { "10": "done", "11": "done", "12": "done" });
    assert.equal(result.stop, null);
  });

  it("carries on after one bad number, and never redials an unclear one", async () => {
    const result = await run(async ({ id }) => {
      if (id === "10") throw apiError(422, "UPSTREAM_ERROR");
      if (id === "11") throw apiError(504, "UPSTREAM_TIMEOUT");
    });
    assert.deepEqual(result.dialled, ["10", "11", "12"]);
    assert.deepEqual(result.last, { "10": "failed", "11": "unsure", "12": "done" });
  });

  it("gives up at once when it would fail for everyone", async () => {
    // Only trouble with the phone line leaves browser calls as a way out
    for (const [status, code, isPhoneProblem] of [
      [401, "PHONE_LOGIN_REJECTED", true],
      [424, "NOT_SET_UP", true],
      [401, "INVALID_BYOK_KEY", false],
      [402, "UPSTREAM_RATE_LIMITED", false],
    ] as const) {
      const result = await run(async () => {
        throw apiError(status, code);
      });
      assert.deepEqual(result.dialled, ["10"]);
      assert.deepEqual(result.stop, { reason: code, isPhoneProblem });
    }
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
