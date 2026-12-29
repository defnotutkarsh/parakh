/**
 * Serves Asha's generated MP3 clips to the phone company over a clean `.mp3` path
 * (zero query string). The call's one-time AES key in the path authorizes the read
 * against `line.json`, keeping the Supabase bucket private.
 */
import {
  isPhoneAudioFile,
  isPhoneCallId,
  loadLockedLine,
  PHONE_CALLS_BUCKET,
} from "@/lib/phone-calls";
import { unlockPhoneLine } from "@/lib/phone-line";
import { RecordingStorageError, storageFetch } from "@/lib/recordings";

export const maxDuration = 30;

type AudioRouteContext = {
  params: Promise<{ callId: string; key: string; file: string }>;
};

const isMissing = (err: RecordingStorageError): boolean =>
  err.status === 404 || /not.?found/i.test(err.message);

async function servePhoneAudio(
  request: Request,
  context: AudioRouteContext,
  includeBody: boolean,
): Promise<Response> {
  // Reading request.headers opts GET/HEAD into dynamic execution under Next.js 16
  // cacheComponents without exporting `dynamic` or `runtime`.
  void request.headers.get("user-agent");

  const { callId, key, file } = await context.params;
  if (!isPhoneCallId(callId) || !isPhoneAudioFile(file)) {
    return new Response("Bad request", {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const locked = await loadLockedLine(callId);
    const line = locked ? unlockPhoneLine(locked, key) : null;
    if (!line) {
      return new Response("Forbidden", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const res = await storageFetch(`/object/${PHONE_CALLS_BUCKET}/${callId}/${file}`, {
      method: "GET",
    });
    const bytes = await res.arrayBuffer();
    return new Response(includeBody ? bytes : null, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof RecordingStorageError) {
      if (isMissing(err)) {
        return new Response("Not found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return new Response("Storage unavailable", {
        status: err.status === 503 ? 503 : 502,
        headers: { "Cache-Control": "no-store" },
      });
    }
    console.error(
      `[phone] Audio proxy failed for ${callId}/${file}:`,
      err instanceof Error ? err.message : err,
    );
    return new Response("Internal error", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export async function GET(request: Request, context: AudioRouteContext) {
  return servePhoneAudio(request, context, true);
}

export async function HEAD(request: Request, context: AudioRouteContext) {
  return servePhoneAudio(request, context, false);
}
