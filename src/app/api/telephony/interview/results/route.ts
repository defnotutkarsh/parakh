import { isPhoneCallId, loadPhoneResult } from "@/lib/phone-calls";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import { createErrorResponse, handleRouteError } from "@/lib/sarvam";
import { MAX_PHONE_RESULTS, type PhoneResultsResponse } from "@/lib/types";

export const maxDuration = 30;

/** How the given calls are going, with the answers of those that are over. */
export async function POST(request: Request) {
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
    const body = (await request.json().catch(() => null)) as { callIds?: unknown } | null;
    const callIds = body?.callIds;
    if (
      !Array.isArray(callIds) ||
      callIds.length === 0 ||
      callIds.length > MAX_PHONE_RESULTS ||
      !callIds.every(isPhoneCallId)
    ) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        `'callIds' must list 1 to ${MAX_PHONE_RESULTS} call ids.`,
      );
    }
    const payload: PhoneResultsResponse = {
      results: await Promise.all(callIds.map(loadPhoneResult)),
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
