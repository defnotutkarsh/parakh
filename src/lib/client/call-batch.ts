import { ParakhApiError, type TelephonyByokConfig } from "@/lib/client/api";
import type { CandidateRecord } from "@/lib/types";

/** Twilio starts one outbound call per second by default, so go no faster. */
export const LIVE_CALL_GAP_MS = 1_100;
const MAX_RATE_LIMIT_RETRIES = 5;

/** "test" checks each number and prepares the call. Only "live" rings phones. */
export type CallBatchMode = "test" | "live";

export function isValidE164(value: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(value.trim());
}

export function isValidWssUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith("wss://")) return false;
  try {
    return new URL(trimmed).hostname.length > 0;
  } catch {
    return false;
  }
}

export function isPhoneLineReady(config: TelephonyByokConfig): boolean {
  return (
    config.accountId.trim().length > 0 &&
    config.authToken.trim().length > 0 &&
    isValidE164(config.fromNumber) &&
    isValidWssUrl(config.streamWssUrl)
  );
}

/** The number in +country form, or "" if the dial route would refuse it. */
export function toCallablePhone(raw: string): string {
  const compact = raw.replace(/[\s().-]+/g, "");
  const indian = /^(?:\+91|0091|91|0)?([6-9]\d{9})$/.exec(compact);
  if (indian) return `+91${indian[1]}`;
  return /^\+(?!91)[1-9]\d{7,14}$/.test(compact) ? compact : "";
}

export interface CallListRow {
  candidate: CandidateRecord;
  /** Set when this person cannot be called at all. */
  blocked?: string;
  /** Set when this person is left out unless the recruiter ticks them. */
  leftOut?: string;
}

/** Everyone in the job, with who gets called by default and why the rest don't. */
export function buildCallList(
  candidates: CandidateRecord[],
  hasUnscoredCall: (candidateId: string) => boolean = () => false,
): CallListRow[] {
  const nameByPhone = new Map<string, string>();

  return candidates.map((candidate) => {
    const phone = toCallablePhone(candidate.phone ?? "");
    if (!phone) {
      return {
        candidate,
        blocked: candidate.phone?.trim()
          ? "Phone number looks wrong"
          : "No phone number on the resume",
      };
    }
    const sameNumberAs = nameByPhone.get(phone);
    if (sameNumberAs) {
      return { candidate, blocked: `Same number as ${sameNumberAs}` };
    }
    nameByPhone.set(phone, candidate.name);

    if (hasUnscoredCall(candidate.id)) {
      return { candidate, leftOut: "Already called, waiting for a score" };
    }
    if (candidate.scorecard && !candidate.scorecard.shortCallGuardTriggered) {
      return { candidate, leftOut: "Already screened" };
    }
    if (candidate.phoneCallAt) {
      return { candidate, leftOut: "Phone call already placed" };
    }
    return { candidate };
  });
}

export type CallRowStatus =
  | "waiting"
  | "calling"
  | "done"
  | "failed"
  /** The request broke off midway, so the phone may have rung. */
  | "unsure"
  | "not_called";

export interface CallRowState {
  status: CallRowStatus;
  message?: string;
}

function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
  });
}

function describeFailure(err: unknown): CallRowState {
  if (err instanceof ParakhApiError && err.status < 500) {
    return { status: "failed", message: err.message };
  }
  return {
    status: "unsure",
    message: "The line dropped midway. Check if it rang before calling again.",
  };
}

/** A bad login or caller number fails for everyone, so don't try the whole list. */
function failsForEveryone(err: unknown): boolean {
  return (
    err instanceof ParakhApiError &&
    (err.code === "INVALID_BYOK_KEY" || err.code === "BAD_REQUEST")
  );
}

/**
 * Starts one call after another without waiting for anyone to hang up, so the
 * interviews overlap. Returns why it gave up early, or null.
 */
export async function runCallBatch({
  candidates,
  dial,
  onRow,
  signal,
  gapMs,
  isStillListed = () => true,
  wait = waitFor,
}: {
  candidates: CandidateRecord[];
  dial: (candidate: CandidateRecord) => Promise<unknown>;
  onRow: (candidateId: string, state: CallRowState) => void;
  signal: AbortSignal;
  gapMs: number;
  /** Checked right before each call: the recruiter may have removed someone. */
  isStillListed?: (candidateId: string) => boolean;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Promise<string | null> {
  let started = 0;

  for (const candidate of candidates) {
    if (started > 0 && gapMs > 0 && !signal.aborted) await wait(gapMs, signal);
    if (signal.aborted) return null;
    if (!isStillListed(candidate.id)) {
      onRow(candidate.id, { status: "not_called" });
      continue;
    }

    started += 1;
    for (let attempt = 0; ; attempt += 1) {
      onRow(candidate.id, { status: "calling" });
      try {
        await dial(candidate);
        onRow(candidate.id, { status: "done" });
        break;
      } catch (err) {
        // Our own limit answers before anything is dialled, so retrying is safe.
        if (
          err instanceof ParakhApiError &&
          err.code === "RATE_LIMITED" &&
          attempt < MAX_RATE_LIMIT_RETRIES
        ) {
          const seconds = Math.max(1, err.retryAfterSec ?? 5);
          onRow(candidate.id, {
            status: "waiting",
            message: `Going too fast. Trying again in ${seconds} seconds.`,
          });
          await wait(seconds * 1000, signal);
          if (signal.aborted) return null;
          continue;
        }

        const failure = describeFailure(err);
        onRow(candidate.id, failure);
        if (failsForEveryone(err)) return failure.message ?? "The calls could not start.";
        break;
      }
    }
  }
  return null;
}
