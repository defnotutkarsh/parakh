import { after } from "next/server";
import { runInterviewStep, validateSessionState } from "@/lib/interview-step";
import { boundCallTranscript } from "@/lib/policy";
import {
  checkCallRequestBudget,
  checkRequestRateLimit,
  checkSessionTurnCap,
} from "@/lib/ratelimit";
import {
  isRecordingConfigured,
  newRecordingId,
  saveTurnClips,
} from "@/lib/recordings";
import {
  createErrorResponse,
  getByokHeader,
  handleRouteError,
  resolveSarvamAuth,
} from "@/lib/sarvam";
import { readCallToken, signCallToken, startCallTicket } from "@/lib/turn-token";
import {
  MAX_UPLOAD_BYTES,
  type VoiceTurnMode,
  type VoiceTurnResponse,
  type VoiceTurnSessionState,
} from "@/lib/types";

export const maxDuration = 60;

interface ParsedVoiceRequest {
  mode: VoiceTurnMode;
  state: VoiceTurnSessionState;
  audioBlob?: Blob;
  audioFileName?: string;
  candidateText?: string;
}

async function parseVoiceTurnRequest(request: Request): Promise<ParsedVoiceRequest | Response> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > MAX_UPLOAD_BYTES + 512 * 1024) {
      return createErrorResponse(
        413,
        "PAYLOAD_TOO_LARGE",
        "Voice turn payload exceeds the 4 MB limit. Keep each spoken turn under 25 seconds.",
      );
    }
  }

  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Invalid multipart/form-data payload.");
    }

    const modeRaw = String(formData.get("mode") ?? "turn").trim().toLowerCase();
    const mode: VoiceTurnMode = modeRaw === "start" ? "start" : "turn";

    const stateRaw = formData.get("state");
    if (typeof stateRaw !== "string" || !stateRaw.trim()) {
      return createErrorResponse(400, "BAD_REQUEST", "Missing 'state' JSON in form data.");
    }
    let parsedState: unknown;
    try {
      parsedState = JSON.parse(stateRaw);
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "'state' must be valid JSON.");
    }
    const state = validateSessionState(parsedState);
    if (!state) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "'state' must include compiledJd and candidate context.",
      );
    }

    const audioEntry = formData.get("audio");
    let audioBlob: Blob | undefined;
    let audioFileName: string | undefined;
    if (audioEntry instanceof Blob) {
      if (audioEntry.size > MAX_UPLOAD_BYTES) {
        return createErrorResponse(
          413,
          "PAYLOAD_TOO_LARGE",
          `Audio clip is ${(audioEntry.size / (1024 * 1024)).toFixed(1)} MB; maximum allowed is 4 MB.`,
        );
      }
      audioBlob = audioEntry;
      audioFileName = audioEntry instanceof File && audioEntry.name ? audioEntry.name : "turn.webm";
    }

    const textEntry = formData.get("candidateText");
    const candidateText = typeof textEntry === "string" ? textEntry.trim() : undefined;

    return { mode, state, audioBlob, audioFileName, candidateText };
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return createErrorResponse(
      400,
      "BAD_REQUEST",
      "Request must be JSON ({ mode, state }) or multipart/form-data.",
    );
  }

  const mode: VoiceTurnMode = body.mode === "start" ? "start" : "turn";
  const state = validateSessionState(body.state);
  if (!state) {
    return createErrorResponse(
      400,
      "BAD_REQUEST",
      "'state' must include compiledJd and candidate context.",
    );
  }

  const candidateText =
    typeof body.candidateText === "string" ? body.candidateText.trim() : undefined;

  return { mode, state, candidateText };
}

export async function POST(request: Request) {
  try {
    const byokHeader = getByokHeader(request.headers);
    const { isByok } = resolveSarvamAuth(byokHeader);

    const parsed = await parseVoiceTurnRequest(request);
    if (parsed instanceof Response) return parsed;

    const { mode, state, audioBlob, audioFileName, candidateText } = parsed;

    // Sliding-window per-IP rate limit (automatically bypassed for BYOK)
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "voice-turn",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Voice turn rate limit reached for this IP. Wait briefly or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    // The server's own key signs the turn count. Calls on the caller's key get a token
    // too (when there is one), so removing that key mid-call does not break the call.
    const signingKey = process.env.SARVAM_API_KEY?.trim();
    const ticket =
      signingKey && mode === "turn"
        ? readCallToken(state.callToken, signingKey)
        : startCallTicket();
    const issueCallToken = (turnCount: number): string | undefined =>
      signingKey && ticket
        ? signCallToken({ ...ticket, turnCount }, signingKey)
        : undefined;

    if (
      mode === "start" &&
      ticket &&
      signingKey &&
      state.recordCall &&
      isRecordingConfigured()
    ) {
      ticket.recordingId = newRecordingId(ticket.callId);
    }
    const recordingId = ticket?.recordingId;
    // Runs after the reply is sent, so saving never makes the applicant wait
    const recordTurn = (
      turnNumber: number,
      asha: { audioBase64: string; audioMimeType: string },
    ): void => {
      if (!recordingId) return;
      after(() =>
        saveTurnClips({
          recordingId,
          turnNumber,
          candidateAudio: audioBlob,
          ashaAudioBase64: asha.audioBase64,
          ashaMimeType: asha.audioMimeType,
        }),
      );
    };

    if (mode === "turn") {
      if (!isByok) {
        if (!ticket) {
          return createErrorResponse(
            409,
            "CALL_EXPIRED",
            "This call has expired. End it to score what you have, or start a new call.",
          );
        }
        if (!checkCallRequestBudget(ticket.callId).allowed) {
          return createErrorResponse(
            429,
            "TURN_LIMIT_REACHED",
            "This call has used all its demo requests. End it to score what you have, or start a new call.",
            { canUseByok: true },
          );
        }
        // Never the browser's number: it can say anything
        state.turnCount = ticket.turnCount;
      }
      state.transcript = boundCallTranscript(state.transcript, state.turnCount);

      const turnCap = checkSessionTurnCap(state.turnCount, isByok);
      if (!turnCap.allowed) {
        return createErrorResponse(
          429,
          turnCap.code ?? "TURN_LIMIT_REACHED",
          turnCap.message ?? "Turn limit reached.",
          { canUseByok: !isByok },
        );
      }
    }

    const step = await runInterviewStep({
      mode,
      state,
      apiKey: byokHeader,
      isByok,
      recorded: Boolean(recordingId),
      audioBlob,
      audioFileName,
      candidateText,
    });
    // An empty answer is not recorded, because it adds no line to the transcript
    if (!step.emptyAudio) recordTurn(step.turnCount, step);

    const payload: VoiceTurnResponse = {
      ...step,
      callToken: issueCallToken(step.turnCount),
      ...(mode === "start" ? { recordingId } : {}),
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
