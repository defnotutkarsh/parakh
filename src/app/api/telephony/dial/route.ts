import { normalizeIndianPhone, sanitizeValue } from "@/lib/policy";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import { createErrorResponse, handleRouteError } from "@/lib/sarvam";
import {
  dialPlivoCall,
  dialTwilioCall,
  TelephonyUpstreamError,
  validateTelephonyDialInput,
} from "@/lib/telephony";
import {
  TELEPHONY_FROM_HEADER,
  TELEPHONY_ID_HEADER,
  TELEPHONY_PROVIDER_HEADER,
  TELEPHONY_STREAM_URL_HEADER,
  TELEPHONY_TOKEN_HEADER,
  type TelephonyDialRequest,
  type TelephonyDialResponse,
} from "@/lib/types";

export const maxDuration = 30;

function resolvePublicHttpsOrigin(request: Request): string | null {
  try {
    const parsed = new URL(request.url);
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const proto = forwardedProto || parsed.protocol.replace(/:$/, "");
    const host = (forwardedHost || parsed.host).toLowerCase();
    if (proto !== "https") return null;
    if (!host || host.startsWith("localhost") || host.startsWith("127.0.0.1")) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    // Always enforce per-IP rate limiting on outbound telephony endpoints to prevent proxy abuse.
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "telephony-dial",
      isByok: false,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Too many telephony dial requests from this IP. Wait a moment before retrying.",
        { retryAfterSec: rl.retryAfterSec },
      );
    }

    let body: Partial<TelephonyDialRequest>;
    try {
      body = (await request.json()) as Partial<TelephonyDialRequest>;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }

    // BYOK-ONLY headers — NEVER read server PSTN fallback credentials from process.env.
    const providerHeader = request.headers.get(TELEPHONY_PROVIDER_HEADER);
    const accountId = request.headers.get(TELEPHONY_ID_HEADER)?.trim() ?? "";
    const authToken = request.headers.get(TELEPHONY_TOKEN_HEADER)?.trim() ?? "";
    const fromHeader = request.headers.get(TELEPHONY_FROM_HEADER)?.trim() ?? "";
    const streamHeader = request.headers.get(TELEPHONY_STREAM_URL_HEADER)?.trim() ?? "";

    const validated = validateTelephonyDialInput({
      provider: body?.provider ?? providerHeader,
      toNumber: body?.toNumber,
      fromNumber: body?.fromNumber ?? fromHeader,
      candidateName: body?.candidateName,
      roleTitle: body?.roleTitle,
      streamWssUrl: body?.streamWssUrl ?? streamHeader,
      dryRun: body?.dryRun,
      indianNormalizer: normalizeIndianPhone,
      sanitize: sanitizeValue,
    });
    if (!validated.ok) {
      return createErrorResponse(400, "BAD_REQUEST", validated.error);
    }

    const {
      provider,
      toNumber,
      fromNumber,
      candidateName,
      roleTitle,
      streamWssUrl,
      streamUrlRedacted,
      answerXml,
      dryRun,
    } = validated.data;

    // Dry-run validates every parameter & generates provider XML with ZERO outbound HTTP / ₹0 spend.
    if (dryRun) {
      const payload: TelephonyDialResponse = {
        dryRun: true,
        provider,
        status: "dry_run_valid",
        answerXml,
        streamUrlRedacted,
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    if (!accountId || !authToken) {
      return createErrorResponse(
        401,
        "INVALID_BYOK_KEY",
        `Live ${provider} dialing requires your own ${TELEPHONY_ID_HEADER} and ${TELEPHONY_TOKEN_HEADER} headers (server holds zero PSTN keys). Use dryRun: true to test without credentials.`,
        { canUseByok: true },
      );
    }

    let dialResult;
    if (provider === "plivo") {
      const origin = resolvePublicHttpsOrigin(request);
      if (!origin) {
        return createErrorResponse(
          400,
          "BAD_REQUEST",
          "Live Plivo dialing requires a public HTTPS deployment origin for the /api/telephony/xml Answer webhook. Use dryRun: true locally.",
        );
      }
      const xmlUrl = new URL("/api/telephony/xml", origin);
      xmlUrl.searchParams.set("provider", "plivo");
      xmlUrl.searchParams.set("stream", streamWssUrl);
      xmlUrl.searchParams.set("candidate", candidateName);
      xmlUrl.searchParams.set("role", roleTitle);

      dialResult = await dialPlivoCall({
        authId: accountId,
        authToken,
        fromNumber,
        toNumber,
        answerUrl: xmlUrl.toString(),
      });
    } else {
      dialResult = await dialTwilioCall({
        accountSid: accountId,
        authToken,
        fromNumber,
        toNumber,
        twiml: answerXml,
      });
    }

    const payload: TelephonyDialResponse = {
      dryRun: false,
      provider,
      callId: dialResult.callId,
      status: dialResult.status,
      answerXml,
      streamUrlRedacted,
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof TelephonyUpstreamError) {
      const code = err.isAuthError
        ? "INVALID_BYOK_KEY"
        : err.isTimeout
          ? "UPSTREAM_TIMEOUT"
          : "UPSTREAM_ERROR";
      return createErrorResponse(err.status, code, err.message, {
        canUseByok: err.isAuthError || undefined,
      });
    }
    return handleRouteError(err);
  }
}
