import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { beforeEach, describe, it } from "node:test";
import type { CandidateRecord, PhoneCallRecord, PhoneCallResult } from "../src/lib/types";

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

const stored = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  },
  addEventListener: () => {},
  removeEventListener: () => {},
};

type ResultsModule = typeof import("../src/lib/client/phone-results");
type CampaignsModule = typeof import("../src/lib/client/campaigns");
type CacheModule = typeof import("../src/lib/client/transcript-cache");
const { applyPhoneResult, findUnscoredPhoneCall, listRunningCalls, scoreAnswers, setPhoneCall } =
  (await import(`${srcUrl}lib/client/phone-results.ts`)) as ResultsModule;
const { createEmptyCampaign, getClientCampaignSnapshot, updateCampaignStore } = (await import(
  `${srcUrl}lib/client/campaigns.ts`
)) as CampaignsModule;
const { getClientTranscriptCacheSnapshot, markTranscriptScored, saveCandidateTranscript } =
  (await import(`${srcUrl}lib/client/transcript-cache.ts`)) as CacheModule;

const { ParakhApiError } = (await import(
  `${srcUrl}lib/client/api.ts`
)) as typeof import("../src/lib/client/api");

const callId = "0f8fad5b-d9cb-469f-a165-70867728950e";
const placedAt = Date.parse("2026-12-29T10:00:00.000Z");
const call: PhoneCallRecord = {
  id: callId,
  at: new Date(placedAt).toISOString(),
  status: "calling",
};
const person = (id: string, phoneCall?: PhoneCallRecord): CandidateRecord => ({
  id,
  name: id,
  phone: "+919876543210",
  fileName: `${id}.pdf`,
  status: "Pending",
  flags: [],
  probeQuestions: [],
  phoneCall,
});
const finished: PhoneCallResult = {
  callId,
  status: "finished",
  transcript: [{ role: "candidate", text: "Yes", stage: 1, turnNumber: 1 }],
  stageReached: 2,
  recordingId: `2026-12-29_1530_${callId}`,
};

let jobId = "";
const statusOf = (id: string) =>
  getClientCampaignSnapshot()
    .campaigns.find((camp) => camp.id === jobId)
    ?.candidates.find((c) => c.id === id)?.phoneCall?.status;
const report = (result: PhoneCallResult, afterMs = 60_000) => {
  for (const followed of listRunningCalls()) applyPhoneResult(followed, result, placedAt + afterMs);
};
const nextToScore = (tried: string[] = []) =>
  findUnscoredPhoneCall(
    getClientCampaignSnapshot().campaigns,
    getClientTranscriptCacheSnapshot(),
    new Set(tried),
  );

describe("bringing phone calls back", () => {
  beforeEach(() => {
    globalThis.fetch = async () => new Response(null, { status: 204 });
    const job = createEmptyCampaign("Sales", "hinglish");
    jobId = job.id;
    const other = createEmptyCampaign("Other", "hinglish");
    updateCampaignStore(() => ({
      // The calls belong to a job that is not on screen
      activeCampaignId: other.id,
      campaigns: [other, { ...job, candidates: [person("a", call), person("b")] }],
    }));
  });

  it("saves the answers of a finished call and queues them for scoring once", () => {
    report({ callId, status: "talking" });
    assert.equal(statusOf("a"), "talking");
    assert.equal(nextToScore(), null);

    report(finished);
    assert.equal(statusOf("a"), "finished");
    assert.equal(listRunningCalls().length, 0);
    const next = nextToScore();
    assert.equal(next?.answers.campaignId, jobId);
    assert.equal(next?.answers.stageReached, 2);
    assert.equal(nextToScore([callId]), null);

    markTranscriptScored(jobId, "a");
    assert.equal(nextToScore(), null);
  });

  it("remembers that the line dropped", () => {
    report({ ...finished, cutOff: true });
    const saved = getClientCampaignSnapshot().campaigns.find((camp) => camp.id === jobId);
    assert.equal(saved?.candidates[0].phoneCall?.cutOff, true);
  });

  it("tries again when scoring fails for a moment, but not forever", async () => {
    const failure = (status: number) =>
      new ParakhApiError({ status, code: "UPSTREAM_ERROR", message: "x" });
    /** Scores until there is nothing left to do. Returns the waits between tries. */
    const runWith = async (errors: unknown[]) => {
      const controller = new AbortController();
      const waits: number[] = [];
      let tries = 0;
      await scoreAnswers(
        controller.signal,
        async () => errors[Math.min(tries++, errors.length - 1)],
        async (ms) => {
          if (ms < 5_000) controller.abort();
          else waits.push(ms);
        },
      );
      return { tries, waits };
    };
    report(finished);
    assert.deepEqual(await runWith([failure(504)]), { tries: 3, waits: [10_000, 20_000] });
    assert.deepEqual(await runWith([new TypeError("offline")]), {
      tries: 3,
      waits: [10_000, 20_000],
    });
    assert.deepEqual(await runWith([failure(400)]), { tries: 1, waits: [] });
    // "Too fast" is not a failure, so it does not use up a try
    const busy = failure(429);
    assert.deepEqual(await runWith([busy, busy, busy, busy, failure(400)]), {
      tries: 5,
      waits: [5_000, 5_000, 5_000, 5_000],
    });
  });

  it("leaves a later browser call by the same person alone", () => {
    report(finished);
    saveCandidateTranscript({
      campaignId: jobId,
      candidateId: "a",
      transcript: finished.transcript ?? [],
      stageReached: 1,
    });
    assert.equal(nextToScore(), null);
  });

  it("gives a call time to be placed before saying nobody answered", () => {
    report({ callId, status: "not_found" }, 30_000);
    assert.equal(statusOf("a"), "calling");
    report({ callId, status: "not_found" }, 3 * 60_000);
    assert.equal(statusOf("a"), "no_answer");
  });

  it("never lets an old call overwrite a newer one", () => {
    const [followed] = listRunningCalls();
    const newer = { ...call, id: "7c9e6679-7425-40de-944b-e07fc1f90ae7" };
    setPhoneCall(jobId, "a", newer);
    applyPhoneResult(followed, { callId, status: "no_answer" }, placedAt);
    assert.equal(statusOf("a"), "calling");
  });
});
