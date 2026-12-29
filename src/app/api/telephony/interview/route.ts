import { after } from "next/server";
import { runInterviewStep, validateSessionState } from "@/lib/interview-step";
import {
  deletePhoneCall,
  isPhoneCallId,
  isPhoneStorageReady,
  saveLockedLine,
  savePhoneAudio,
  savePhoneStep,
} from "@/lib/phone-calls";
import { lockPhoneLine, phoneLink, type PhoneLine } from "@/lib/phone-line";
import { normalizeIndianPhone } from "@/lib/policy";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import { newRecordingId, RecordingStorageError, saveTurnClips } from "@/lib/recordings";
import {
  createErrorResponse,
  getByokHeader,
  handleRouteError,
  SarvamApiError,
} from "@/lib/sarvam";
import {
  dialPlivoCall,
  dialTwilioCall,
  normalizeCallerIdE164,
  normalizeE164Phone,
  parseTelephonyProvider,
  resolvePublicHttpsOrigin,
  TelephonyUpstreamError,
} from "@/lib/telephony";
import {
  TELEPHONY_ID_HEADER,
  TELEPHONY_TOKEN_HEADER,
  type PhoneInterviewRequest,
  type PhoneInterviewResponse,
  type VoiceTurnSessionState,
} from "@/lib/types";

export const maxDuration = 60;

interface CallPlan {
  callId: string;
  provider: PhoneLine["provider"];
  toNumber: string;
  fromNumber: string;
  state: VoiceTurnSessionState;
  dryRun: boolean;
}

function readCallPlan(body: Partial<PhoneInterviewRequest>): CallPlan | string {
  if (!isPhoneCallId(body.callId)) return "'callId' must be a random UUID.";
  const provider = parseTelephonyProvider(body.provider);
  if (!provider) return "'provider' must be \"plivo\" or \"twilio\".";
  const to = normalizeE164Phone(body.toNumber, normalizeIndianPhone);
  if (!to.normalized) return `Applicant's number: ${to.error}`;
  const from = normalizeCallerIdE164(body.fromNumber);
  if (!from.normalized) return `Your caller number: ${from.error}`;
  const state = validateSessionState({
    compiledJd: body.compiledJd,
    candidate: body.candidate,
    language: body.language,
  });
  if (!state) return "'compiledJd' and 'candidate' are required.";
  return {
    callId: body.callId,
    provider,
    toNumber: to.normalized,
    fromNumber: from.normalized,
    state,
    dryRun: body.dryRun === true,
  };
}

/**
 * Gets everything ready before dialling: Asha's greeting plays the moment someone
 * picks up, and a wrong Sarvam key shows up before any phone rings.
 */
async function prepareCall(plan: CallPlan, line: PhoneLine, key: string): Promise<void> {
  const { callId, state } = plan;
  const recordingId = newRecordingId(callId);
  const greeting = await runInterviewStep({
    mode: "start",
    state,
    apiKey: line.sarvamKey,
    isByok: true,
    recorded: true,
    ttsSampleRate: 44100,
  });
  await savePhoneStep(callId, 0, {
    startedAt: Date.now(),
    recordingId,
    state: {
      ...state,
      transcript: [
        { role: "interviewer", text: greeting.interviewerText, stage: 1, turnNumber: 0 },
      ],
    },
    playUrl: await savePhoneAudio({ origin: line.origin, callId, key }, 0, greeting.audioBase64),
    isLast: false,
  });
  after(() =>
    saveTurnClips({
      recordingId,
      turnNumber: 0,
      ashaAudioBase64: greeting.audioBase64,
      ashaMimeType: greeting.audioMimeType,
    }),
  );
}

async function dial(plan: CallPlan, line: PhoneLine, key: string): Promise<void> {
  const call = { callId: plan.callId, key };
  const shared = {
    authToken: line.authToken,
    fromNumber: plan.fromNumber,
    toNumber: plan.toNumber,
    answerUrl: phoneLink(line.origin, call, { event: "ask" }),
    endedUrl: phoneLink(line.origin, call, { event: "ended" }),
  };
  if (line.provider === "plivo") {
    await dialPlivoCall({ ...shared, authId: line.accountId });
  } else {
    await dialTwilioCall({ ...shared, accountSid: line.accountId });
  }
}

/**
 * The browser takes any status below 500 as "nobody was rung". Everything that goes
 * wrong before dialling must therefore stay below 500.
 */
function notRungResponse(err: unknown): Response {
  if (err instanceof SarvamApiError) {
    return createErrorResponse(err.status >= 500 ? 424 : err.status, err.code, err.message, {
      retryAfterSec: err.retryAfterSec,
      canUseByok: err.canUseByok,
    });
  }
  console.error("[phone] Could not prepare a call:", err instanceof Error ? err.message : err);
  return createErrorResponse(
    424,
    "UPSTREAM_ERROR",
    err instanceof RecordingStorageError
      ? "Could not save the call, so nobody was rung. Try again in a minute."
      : "Could not prepare the call, so nobody was rung. Try again.",
  );
}

function dialErrorResponse(err: TelephonyUpstreamError): Response {
  if (err.isAuthError) {
    return createErrorResponse(401, "PHONE_LOGIN_REJECTED", err.message);
  }
  if (err.status === 429) {
    return createErrorResponse(429, "UPSTREAM_RATE_LIMITED", err.message, { retryAfterSec: 5 });
  }
  return createErrorResponse(
    err.status,
    err.isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_ERROR",
    err.message,
  );
}

/** Rings one applicant. Asha then holds the interview through /api/telephony/answer. */
export async function POST(request: Request) {
  try {
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "telephony-dial",
      isByok: false,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Too many calls started from this network. Wait a moment.",
        { retryAfterSec: rl.retryAfterSec },
      );
    }

    let body: Partial<PhoneInterviewRequest> | null;
    try {
      body = (await request.json()) as Partial<PhoneInterviewRequest> | null;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }
    const plan = readCallPlan(body ?? {});
    if (typeof plan === "string") return createErrorResponse(400, "BAD_REQUEST", plan);

    let storageReady: boolean;
    try {
      storageReady = await isPhoneStorageReady();
    } catch (err) {
      return notRungResponse(err);
    }
    if (!storageReady) {
      return createErrorResponse(
        424,
        "NOT_SET_UP",
        "Phone interviews are not set up on this server yet. It needs Supabase storage: run node scripts/setup-recordings.mjs.",
      );
    }

    const done = (dryRun: boolean) =>
      Response.json({ dryRun, callId: plan.callId } satisfies PhoneInterviewResponse, {
        headers: { "Cache-Control": "no-store" },
      });
    if (plan.dryRun) return done(true);

    // Phone interviews run on the recruiter's own accounts, never on the server's
    const accountId = request.headers.get(TELEPHONY_ID_HEADER)?.trim();
    const authToken = request.headers.get(TELEPHONY_TOKEN_HEADER)?.trim();
    if (!accountId || !authToken) {
      return createErrorResponse(
        401,
        "PHONE_LOGIN_REJECTED",
        `Add your ${plan.provider === "plivo" ? "Plivo" : "Twilio"} login to ring real phones.`,
      );
    }
    const sarvamKey = getByokHeader(request.headers)?.trim();
    if (!sarvamKey) {
      return createErrorResponse(
        401,
        "INVALID_BYOK_KEY",
        "Add your own Sarvam API key to ring real phones. The shared demo key only covers browser calls.",
        { canUseByok: true },
      );
    }
    const origin = resolvePublicHttpsOrigin(request);
    if (!origin) {
      return createErrorResponse(
        400,
        "NOT_SET_UP",
        "Phone calls only work on the deployed site, because the phone company has to reach it over https.",
      );
    }

    const line: PhoneLine = { provider: plan.provider, accountId, authToken, sarvamKey, origin };
    const { locked, key } = lockPhoneLine(line);
    try {
      if (!(await saveLockedLine(plan.callId, locked))) {
        return createErrorResponse(409, "BAD_REQUEST", "This call was already started.");
      }
    } catch (err) {
      return notRungResponse(err);
    }

    const forgetCall = () => after(() => deletePhoneCall(plan.callId).catch(console.error));
    try {
      await prepareCall(plan, line, key);
    } catch (err) {
      forgetCall();
      return notRungResponse(err);
    }
    try {
      await dial(plan, line, key);
    } catch (err) {
      if (!(err instanceof TelephonyUpstreamError)) throw err;
      // From 500 up the phone may ring all the same, so the call has to stay known
      if (err.status < 500) forgetCall();
      return dialErrorResponse(err);
    }
    return done(false);
  } catch (err) {
    return handleRouteError(err);
  }
}

/** The answers are scored and saved in the browser, so the working copy can go. */
export async function DELETE(request: Request) {
  try {
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "phone-results",
      isByok: false,
    });
    if (!rl.allowed) {
      return createErrorResponse(429, "RATE_LIMITED", "Too many requests. Wait a moment.", {
        retryAfterSec: rl.retryAfterSec,
      });
    }
    const body = (await request.json().catch(() => null)) as { callId?: unknown } | null;
    if (!isPhoneCallId(body?.callId)) {
      return createErrorResponse(400, "BAD_REQUEST", "'callId' must be a random UUID.");
    }
    await deletePhoneCall(body.callId);
    return new Response(null, { status: 204 });
  } catch (err) {
    return handleRouteError(err);
  }
}
