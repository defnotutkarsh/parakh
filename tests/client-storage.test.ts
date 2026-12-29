import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { beforeEach, describe, it } from "node:test";
import type { CandidateRecord, PrismScorecard, TranscriptTurn } from "../src/lib/types";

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

type CacheModule = typeof import("../src/lib/client/transcript-cache");
type CampaignsModule = typeof import("../src/lib/client/campaigns");
const {
  adoptLegacyTranscripts,
  deleteCandidateTranscript,
  forgetRecording,
  getClientTranscriptCacheSnapshot,
  markTranscriptScored,
  saveCandidateTranscript,
  MAX_TRANSCRIPT_CACHE_ENTRIES,
  transcriptKey,
} = (await import(`${srcUrl}lib/client/transcript-cache.ts`)) as CacheModule;
const { dedupeCampaignCandidates, mergeUploadedCandidate } = (await import(
  `${srcUrl}lib/client/campaigns.ts`
)) as CampaignsModule;

const said = (text: string): TranscriptTurn[] => [
  { role: "candidate", text, stage: 2, turnNumber: 1 },
];
const scorecard: PrismScorecard = {
  verdict: "SHORTLIST",
  scores: { roleFit: 80, communication: 80, appliedRound: 80, policyMatch: 100 },
  quotes: [],
  policyReasons: [],
};
const person = (extra: Partial<CandidateRecord> = {}): CandidateRecord => ({
  id: "cand-abc",
  name: "Asha Rao",
  phone: "",
  fileName: "asha.pdf",
  status: "Pending",
  flags: [],
  probeQuestions: [],
  resumeHash: "hash-1",
  ...extra,
});
const entryFor = (jobId: string, id = "cand-abc") =>
  getClientTranscriptCacheSnapshot()[transcriptKey(jobId, id)];

describe("saved call transcripts", () => {
  beforeEach(() => {
    for (const entry of Object.values(getClientTranscriptCacheSnapshot())) {
      if (entry.campaignId) deleteCandidateTranscript(entry.campaignId, entry.candidateId);
    }
  });

  it("keeps one transcript per job for the same resume", () => {
    saveCandidateTranscript({ campaignId: "job-a", candidateId: "cand-abc", transcript: said("A"), stageReached: 2 });
    saveCandidateTranscript({ campaignId: "job-b", candidateId: "cand-abc", transcript: said("B"), stageReached: 1 });
    assert.equal(entryFor("job-a").transcript[0].text, "A");
    assert.equal(entryFor("job-b").transcript[0].text, "B");

    deleteCandidateTranscript("job-a", "cand-abc");
    assert.equal(entryFor("job-a"), undefined);
    assert.equal(entryFor("job-b").transcript[0].text, "B");
  });

  it("stores a call as unscored first, on disk, with the stage it reached", () => {
    saveCandidateTranscript({ campaignId: "job-a", candidateId: "cand-abc", transcript: said("A"), stageReached: 2 });
    assert.equal(entryFor("job-a").awaitingScore, true);
    assert.equal(entryFor("job-a").stageReached, 2);
    const onDisk = JSON.parse(stored.get("parakh.transcript-cache.v1") ?? "{}");
    assert.equal(onDisk[transcriptKey("job-a", "cand-abc")].awaitingScore, true);

    markTranscriptScored("job-a", "cand-abc");
    assert.equal(entryFor("job-a").awaitingScore, false);
    // Scoring that finishes after the applicant was removed must not bring them back.
    deleteCandidateTranscript("job-a", "cand-abc");
    markTranscriptScored("job-a", "cand-abc");
    assert.equal(entryFor("job-a"), undefined);
  });

  it("remembers where the audio is, and keeps the transcript when the audio is deleted", () => {
    const recordingId = "2026-12-30_0135_3f2b8c1e-5a4d-4e6f-8a7b-9c0d1e2f3a4b";
    saveCandidateTranscript({ campaignId: "job-a", candidateId: "cand-abc", transcript: said("A"), stageReached: 1, recordingId });
    markTranscriptScored("job-a", "cand-abc");
    assert.equal(entryFor("job-a").recordingId, recordingId);

    forgetRecording("job-a", "cand-abc");
    assert.equal(entryFor("job-a").recordingId, undefined);
    assert.equal(entryFor("job-a").transcript[0].text, "A");
  });

  it("drops scored calls before unscored ones when the cache is full", () => {
    saveCandidateTranscript({ campaignId: "job-a", candidateId: "unscored", transcript: said("keep"), stageReached: 1 });
    for (let i = 0; i < MAX_TRANSCRIPT_CACHE_ENTRIES + 10; i += 1) {
      saveCandidateTranscript({ campaignId: "job-a", candidateId: `c${i}`, transcript: said("x"), stageReached: 1 });
      markTranscriptScored("job-a", `c${i}`);
    }
    assert.ok(entryFor("job-a", "unscored"));
    assert.ok(entryFor("job-a", `c${MAX_TRANSCRIPT_CACHE_ENTRIES + 9}`));
    assert.equal(entryFor("job-a", "c0"), undefined);
  });

  it("moves transcripts saved by the old version to the job they belong to", () => {
    const legacy = { candidateId: "cand-abc", transcript: said("old"), stageReached: 2 as const, savedAt: 1 };
    const jobs = (a: Partial<CandidateRecord>, b?: Partial<CandidateRecord>) => [
      { id: "job-a", candidates: [person(a)] },
      ...(b ? [{ id: "job-b", candidates: [person(b)] }] : []),
    ];

    const single = adoptLegacyTranscripts({ "cand-abc": legacy }, jobs({}));
    assert.deepEqual(Object.keys(single), [transcriptKey("job-a", "cand-abc")]);

    // Two jobs share the resume, but only job B was scored: the call was job B's.
    const scored = adoptLegacyTranscripts({ "cand-abc": legacy }, jobs({}, { scorecard }));
    assert.deepEqual(Object.keys(scored), [transcriptKey("job-b", "cand-abc")]);

    // Cannot tell which job it belongs to: keep it stored, attach it to neither.
    const unclear = adoptLegacyTranscripts({ "cand-abc": legacy }, jobs({ scorecard }, { scorecard }));
    assert.deepEqual(Object.keys(unclear), ["cand-abc"]);
  });
});

describe("mergeUploadedCandidate", () => {
  it("keeps a screened applicant untouched when the same resume is uploaded again", () => {
    const screened = person({ status: "Shortlisted", scorecard });
    const out = mergeUploadedCandidate([screened], person());
    assert.equal(out.keptExisting, true);
    assert.equal(out.candidates[0], screened);
    assert.equal(out.candidateId, "cand-abc");
  });

  it("refreshes an applicant who has not been screened, and adds new ones first", () => {
    const refreshed = mergeUploadedCandidate([person({ id: "cand-old" })], person({ name: "Asha R" }));
    assert.equal(refreshed.keptExisting, false);
    assert.equal(refreshed.candidates.length, 1);
    assert.equal(refreshed.candidates[0].name, "Asha R");
    // Same id as before, so a saved call stays attached.
    assert.equal(refreshed.candidates[0].id, "cand-old");

    const added = mergeUploadedCandidate([person()], person({ id: "cand-new", resumeHash: "hash-2" }));
    assert.deepEqual(added.candidates.map((c) => c.id), ["cand-new", "cand-abc"]);
  });

  it("keeps the duplicate whose call is saved when neither is scored", () => {
    const rows = [person({ id: "no-call" }), person({ id: "called" })];
    assert.deepEqual(dedupeCampaignCandidates(rows).removedIds, ["called"]);
    const out = dedupeCampaignCandidates(rows, (id) => id === "called");
    assert.deepEqual(out.removedIds, ["no-call"]);
  });
});
