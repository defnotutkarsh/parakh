import { checkRequestRateLimit } from "@/lib/ratelimit";
import {
  deleteRecording,
  isRecordingConfigured,
  isRecordingId,
  loadRecordingClips,
} from "@/lib/recordings";
import { createErrorResponse } from "@/lib/sarvam";
import type { RecordingResponse } from "@/lib/types";

export const maxDuration = 60;

/**
 * Returns the recording id, or the error to send back. The id travels in the body,
 * not the address, because web servers write addresses to their logs.
 */
async function readRecordingId(request: Request): Promise<string | Response> {
  const limit = checkRequestRateLimit({
    headers: request.headers,
    bucket: "recordings",
    isByok: false,
  });
  if (!limit.allowed) {
    return createErrorResponse(
      429,
      "RATE_LIMITED",
      "Too many recording requests. Wait a minute and try again.",
      { retryAfterSec: limit.retryAfterSec },
    );
  }
  if (!isRecordingConfigured()) {
    return createErrorResponse(
      503,
      "INTERNAL_ERROR",
      "Call recording is not set up on this server.",
    );
  }
  const body = (await request.json().catch(() => null)) as {
    recordingId?: unknown;
  } | null;
  if (!isRecordingId(body?.recordingId)) {
    return createErrorResponse(400, "BAD_REQUEST", "Missing or invalid 'recordingId'.");
  }
  return body.recordingId;
}

function storageFailure(err: unknown, message: string): Response {
  console.error("[recordings]", err instanceof Error ? err.message : err);
  return createErrorResponse(502, "UPSTREAM_ERROR", message);
}

/** Lists one call's clips with temporary links. */
export async function POST(request: Request) {
  const recordingId = await readRecordingId(request);
  if (recordingId instanceof Response) return recordingId;
  try {
    const payload: RecordingResponse = { clips: await loadRecordingClips(recordingId) };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return storageFailure(err, "Could not load this recording. Try again.");
  }
}

export async function DELETE(request: Request) {
  const recordingId = await readRecordingId(request);
  if (recordingId instanceof Response) return recordingId;
  try {
    await deleteRecording(recordingId);
    return new Response(null, { status: 204 });
  } catch (err) {
    return storageFailure(err, "Could not delete this recording. Try again.");
  }
}
