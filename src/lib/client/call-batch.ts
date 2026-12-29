import { ParakhApiError, type TelephonyByokConfig } from "@/lib/client/api";
import type { CandidateRecord } from "@/lib/types";

/**
 * Every call needs about three replies a minute from Sarvam 105B, and the basic plan
 * allows 60. More calls than this and Asha would go quiet in the middle of them.
 */
export const MAX_CALLS_AT_ONCE = 15;
const ROOM_CHECK_MS = 1_000;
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
    isValidE164(config.fromNumber)
  );
}

export interface PhoneOff {
  title: string;
  detail: string;
  /** What puts it right, as a button. */
  fix: { label: string; opens: "phone line" | "sarvam key" };
  /** Everything is filled in, so trying again may be enough. */
  canRetry?: boolean;
}

/** Why Asha cannot ring phones right now, or null when she can. Browser calls work either way. */
export function whyPhoneIsOff(
  line: TelephonyByokConfig,
  hasSarvamKey: boolean,
  /** Why the last calls with this same login stopped. */
  lastProblem: string | null = null,
): PhoneOff | null {
  const { accountId, authToken, fromNumber } = line;
  if (![accountId, authToken, fromNumber].some((value) => value.trim())) {
    return {
      title: "No phone line connected",
      detail: "Asha can’t ring phones without your own Plivo or Twilio login.",
      fix: { label: "Connect your phone line", opens: "phone line" },
    };
  }
  if (!isPhoneLineReady(line)) {
    const missing = [
      !accountId.trim() && (line.provider === "plivo" ? "Auth ID" : "Account SID"),
      !authToken.trim() && "Auth Token",
      !isValidE164(fromNumber) && "Caller ID with its country code, like +918045678900",
    ].filter(Boolean);
    return {
      title: "Your phone login isn’t finished",
      detail: `Still needed: ${missing.join(", ")}.`,
      fix: { label: "Finish the phone login", opens: "phone line" },
    };
  }
  if (!hasSarvamKey) {
    return {
      title: "Your Sarvam key is missing",
      detail: "The phone line is connected, but real calls also need your own Sarvam key.",
      fix: { label: "Add your Sarvam key", opens: "sarvam key" },
    };
  }
  if (lastProblem) {
    return {
      title: "The phone line didn’t work",
      detail: lastProblem,
      fix: { label: "Change phone line", opens: "phone line" },
      canRetry: true,
    };
  }
  return null;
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
  /** Why someone who was called before is on the list again. */
  note?: string;
}

/** Everyone in the job, with who gets called by default and why the rest don't. */
export function buildCallList(
  candidates: CandidateRecord[],
  hasUnscoredCall: (candidateId: string) => boolean = () => false,
  /** Browser calls ring nobody, so a missing or shared number does not matter. */
  byPhone = true,
): CallListRow[] {
  const nameByPhone = new Map<string, string>();

  return candidates.map((candidate) => {
    if (byPhone) {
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
    }

    if (hasUnscoredCall(candidate.id)) {
      return { candidate, leftOut: "Already called, waiting for a score" };
    }
    const call = candidate.phoneCall?.status;
    if (call === "calling" || call === "talking") {
      return { candidate, blocked: "On a call now" };
    }
    if (candidate.scorecard && !candidate.scorecard.shortCallGuardTriggered) {
      return {
        candidate,
        leftOut: candidate.phoneCall?.cutOff ? "Last call was cut off" : "Already screened",
      };
    }
    if (call === "no_answer") return { candidate, note: "No answer last time" };
    if (candidate.scorecard) return { candidate, note: "Last call was too short" };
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

export function waitFor(ms: number, signal: AbortSignal): Promise<void> {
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

/** The server answers below 500 only when it is certain that no phone rang. */
export function mayHaveRung(err: unknown): boolean {
  return !(err instanceof ParakhApiError && err.status < 500);
}

function describeFailure(err: unknown): CallRowState {
  if (err instanceof ParakhApiError && !mayHaveRung(err)) {
    return { status: "failed", message: err.message };
  }
  return { status: "unsure", message: "Lost the connection. Checking if it rang." };
}

/** Only ringing phones is out of the question. Browser calls still work. */
function isPhoneProblem(err: unknown): boolean {
  return (
    err instanceof ParakhApiError &&
    (err.code === "PHONE_LOGIN_REJECTED" || err.code === "NOT_SET_UP")
  );
}

/** A bad login or empty Sarvam balance fails for everyone, so stop there. */
function failsForEveryone(err: unknown): boolean {
  return (
    isPhoneProblem(err) ||
    (err instanceof ParakhApiError &&
      (err.code === "INVALID_BYOK_KEY" ||
        err.code === "BAD_REQUEST" ||
        err.status === 402))
  );
}

export interface CallBatchStop {
  reason: string;
  /** The same calls would work in the browser. */
  isPhoneProblem: boolean;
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
  hasRoom = () => true,
  isStillListed = () => true,
  wait = waitFor,
}: {
  candidates: CandidateRecord[];
  dial: (candidate: CandidateRecord) => Promise<unknown>;
  onRow: (candidateId: string, state: CallRowState) => void;
  signal: AbortSignal;
  /** False while as many calls are running as Asha can handle. */
  hasRoom?: () => boolean;
  /** Checked right before each call: the recruiter may have removed someone. */
  isStillListed?: (candidateId: string) => boolean;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Promise<CallBatchStop | null> {
  for (const candidate of candidates) {
    while (!signal.aborted && !hasRoom()) {
      onRow(candidate.id, { status: "waiting", message: "Next, when a call ends" });
      await wait(ROOM_CHECK_MS, signal);
    }
    if (signal.aborted) return null;
    if (!isStillListed(candidate.id)) {
      onRow(candidate.id, { status: "not_called" });
      continue;
    }

    for (let attempt = 0; ; attempt += 1) {
      onRow(candidate.id, { status: "calling" });
      try {
        await dial(candidate);
        onRow(candidate.id, { status: "done" });
        break;
      } catch (err) {
        // "Too fast" always comes before the phone rings, so retrying is safe.
        if (
          err instanceof ParakhApiError &&
          err.status === 429 &&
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
        if (failsForEveryone(err)) {
          return {
            reason: failure.message ?? "The calls could not start.",
            isPhoneProblem: isPhoneProblem(err),
          };
        }
        break;
      }
    }
  }
  return null;
}
