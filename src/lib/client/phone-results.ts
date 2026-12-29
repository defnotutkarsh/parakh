/**
 * Follows phone interviews from the browser: asks the server how they are going, saves
 * the answers of those that ended, and gets each one scored. All of it is kept in the
 * browser's storage, so it carries on after a refresh.
 */
import { ParakhApiError, deletePhoneCallApi, phoneResultsApi } from "@/lib/client/api";
import { waitFor } from "@/lib/client/call-batch";
import {
  getClientCampaignSnapshot,
  updateCampaignStore,
  type CampaignRecord,
} from "@/lib/client/campaigns";
import {
  getClientTranscriptCacheSnapshot,
  saveCandidateTranscript,
  transcriptKey,
  type CachedTranscriptEntry,
} from "@/lib/client/transcript-cache";
import {
  MAX_PHONE_RESULTS,
  type InterviewStage,
  type PhoneCallRecord,
  type PhoneCallResult,
  type TranscriptTurn,
} from "@/lib/types";

const POLL_MS = 6_000;
const SCORE_CHECK_MS = 2_000;
const SCORE_TRIES = 3;
/** A call the server does not know after this long was never placed. */
const PLACING_LIMIT_MS = 2 * 60_000;

export interface FollowedCall {
  campaignId: string;
  candidateId: string;
  call: PhoneCallRecord;
}

/** Calls that are ringing or being answered, in every job. The oldest comes first. */
export function listRunningCalls(
  campaigns: CampaignRecord[] = getClientCampaignSnapshot().campaigns,
): FollowedCall[] {
  return campaigns
    .flatMap((camp) =>
      camp.candidates.flatMap(({ id, phoneCall }) =>
        phoneCall?.status === "calling" || phoneCall?.status === "talking"
          ? [{ campaignId: camp.id, candidateId: id, call: phoneCall }]
          : [],
      ),
    )
    .sort((a, b) => a.call.at.localeCompare(b.call.at));
}

/** `onlyIf` guards against overwriting a newer call to the same person. */
export function setPhoneCall(
  campaignId: string,
  candidateId: string,
  phoneCall: PhoneCallRecord | undefined,
  onlyIf?: string,
): void {
  updateCampaignStore((prev) => ({
    ...prev,
    campaigns: prev.campaigns.map((camp) =>
      camp.id === campaignId
        ? {
            ...camp,
            candidates: camp.candidates.map((c) =>
              c.id === candidateId && (!onlyIf || c.phoneCall?.id === onlyIf)
                ? { ...c, phoneCall }
                : c,
            ),
          }
        : camp,
    ),
  }));
}

export function applyPhoneResult(
  { campaignId, candidateId, call }: FollowedCall,
  result: PhoneCallResult,
  nowMs: number,
): void {
  let status = result.status;
  if (status === "not_found") {
    if (nowMs - Date.parse(call.at) < PLACING_LIMIT_MS) return;
    status = "no_answer";
  }
  if (status === "finished" && result.transcript) {
    saveCandidateTranscript({
      campaignId,
      candidateId,
      transcript: result.transcript,
      stageReached: result.stageReached ?? 1,
      recordingId: result.recordingId,
    });
  }
  if (status !== call.status) {
    setPhoneCall(
      campaignId,
      candidateId,
      { ...call, status, ...(result.cutOff ? { cutOff: true } : {}) },
      call.id,
    );
  }
  if (status === "no_answer") {
    // Nothing left to collect. If this fails, all that stays behind is a greeting.
    void deletePhoneCallApi(call.id).catch(() => undefined);
  }
}

export interface PhoneAnswers {
  campaignId: string;
  candidateId: string;
  transcript: TranscriptTurn[];
  stageReached: InterviewStage;
  recordingId?: string;
}

/** The next phone interview that ended but has no score yet. */
export function findUnscoredPhoneCall(
  campaigns: CampaignRecord[],
  transcripts: Record<string, CachedTranscriptEntry>,
  tried: ReadonlySet<string>,
): { callId: string; answers: PhoneAnswers } | null {
  for (const camp of campaigns) {
    for (const { id: candidateId, phoneCall } of camp.candidates) {
      if (phoneCall?.status !== "finished" || tried.has(phoneCall.id)) continue;
      const saved = transcripts[transcriptKey(camp.id, candidateId)];
      // The recording id ends in the call id. A later browser call has another one.
      if (!saved?.awaitingScore || !saved.recordingId?.endsWith(phoneCall.id)) continue;
      return {
        callId: phoneCall.id,
        answers: {
          campaignId: camp.id,
          candidateId,
          transcript: saved.transcript,
          stageReached: saved.stageReached,
          recordingId: saved.recordingId,
        },
      };
    }
  }
  return null;
}

async function collectAnswers(signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    const running = listRunningCalls().slice(0, MAX_PHONE_RESULTS);
    if (running.length > 0) {
      try {
        const results = await phoneResultsApi(running.map(({ call }) => call.id));
        const byId = new Map(results.map((result) => [result.callId, result]));
        for (const followed of running) {
          const result = byId.get(followed.call.id);
          if (result) applyPhoneResult(followed, result, Date.now());
        }
      } catch {
        // Offline or too busy. The answers wait on the server for the next round.
      }
    }
    await waitFor(POLL_MS, signal);
  }
}

/** Trouble that usually passes: Sarvam timed out or had an error, or the network dropped. */
function canPass(error: unknown): boolean {
  return !(error instanceof ParakhApiError) || error.status >= 500;
}

export async function scoreAnswers(
  signal: AbortSignal,
  score: (answers: PhoneAnswers) => Promise<unknown>,
  wait: (ms: number, signal: AbortSignal) => Promise<void> = waitFor,
): Promise<void> {
  const tried = new Set<string>();
  const failures = new Map<string, number>();
  while (!signal.aborted) {
    const next = findUnscoredPhoneCall(
      getClientCampaignSnapshot().campaigns,
      getClientTranscriptCacheSnapshot(),
      tried,
    );
    if (!next) {
      await wait(SCORE_CHECK_MS, signal);
      continue;
    }
    tried.add(next.callId);
    const error = await score(next.answers);
    if (!error) continue;
    if (error instanceof ParakhApiError && error.status === 429) {
      tried.delete(next.callId);
      await wait(Math.max(5, error.retryAfterSec ?? 0) * 1000, signal);
      continue;
    }
    // After the last try, the answers stay saved with a button to score them.
    const failed = (failures.get(next.callId) ?? 0) + 1;
    failures.set(next.callId, failed);
    if (canPass(error) && failed < SCORE_TRIES) {
      tried.delete(next.callId);
      await wait(failed * 10_000, signal);
    }
  }
}

/** Runs until aborted. `score` resolves to the error, or to null when it worked. */
export async function followPhoneCalls(
  signal: AbortSignal,
  score: (answers: PhoneAnswers) => Promise<unknown>,
): Promise<void> {
  const follow = async () => {
    await Promise.all([collectAnswers(signal), scoreAnswers(signal, score)]);
  };
  // With the app open in two tabs, one of them does the work, or people get scored twice
  if (!navigator.locks) return follow();
  await navigator.locks
    .request("parakh-phone-calls", { signal }, follow)
    .catch((err: unknown) => {
      if (!signal.aborted) throw err;
    });
}
