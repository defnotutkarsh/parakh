import { sanitizeValue } from "@/lib/policy";
import { createErrorResponse } from "@/lib/sarvam";
import {
  buildAnswerXml,
  parseTelephonyProvider,
  validateStreamWssUrl,
  verifyHmacSha256Signature,
} from "@/lib/telephony";
import { TELEPHONY_TOKEN_HEADER } from "@/lib/types";

export const maxDuration = 15;

async function readOptionalBodyParams(request: Request): Promise<Record<string, string>> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  try {
    if (contentType.includes("application/json")) {
      const parsed = (await request.json()) as Record<string, unknown>;
      const out: Record<string, string> = {};
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string") out[k] = v;
        }
      }
      return out;
    }
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await request.text();
      const params = new URLSearchParams(text);
      const out: Record<string, string> = {};
      for (const [k, v] of params.entries()) {
        out[k] = v;
      }
      return out;
    }
  } catch {
    // Ignore malformed optional bodies when query parameters carry the webhook payload
  }
  return {};
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const bodyParams = await readOptionalBodyParams(request);

  // Optional HMAC-SHA256 verification when caller supplies a signature + BYOK token
  const plivoSig = request.headers.get("x-plivo-signature-v2")?.trim();
  const plivoNonce = request.headers.get("x-plivo-signature-v2-nonce")?.trim();
  const genericSig = request.headers.get("x-parakh-signature")?.trim();
  const tokenHeader = request.headers.get(TELEPHONY_TOKEN_HEADER)?.trim() ?? "";

  if (plivoSig && tokenHeader) {
    const baseUrl = `${url.origin}${url.pathname}`;
    const valid = verifyHmacSha256Signature({
      payload: `${baseUrl}${plivoNonce ?? ""}`,
      signature: plivoSig,
      secret: tokenHeader,
      encoding: "base64",
    });
    if (!valid) {
      return createErrorResponse(401, "INVALID_BYOK_KEY", "Invalid Plivo webhook HMAC-SHA256 signature.");
    }
  } else if (genericSig && tokenHeader) {
    const valid = verifyHmacSha256Signature({
      payload: url.toString(),
      signature: genericSig,
      secret: tokenHeader,
      encoding: "base64",
    });
    if (!valid) {
      return createErrorResponse(401, "INVALID_BYOK_KEY", "Invalid webhook HMAC-SHA256 signature.");
    }
  }

  const rawProvider =
    url.searchParams.get("provider") ?? bodyParams.provider ?? "plivo";
  const provider = parseTelephonyProvider(rawProvider);
  if (!provider) {
    return createErrorResponse(
      400,
      "BAD_REQUEST",
      'Unsupported telephony provider. Expected "plivo" or "twilio".',
    );
  }

  const rawStream =
    url.searchParams.get("stream") ??
    url.searchParams.get("streamWssUrl") ??
    bodyParams.streamWssUrl ??
    bodyParams.stream ??
    "";

  const streamCheck = validateStreamWssUrl(rawStream);
  if (!streamCheck.valid) {
    return createErrorResponse(400, "BAD_REQUEST", streamCheck.error);
  }

  const candidateName =
    sanitizeValue(
      url.searchParams.get("candidate") ??
        url.searchParams.get("candidateName") ??
        bodyParams.candidateName ??
        bodyParams.candidate,
      80,
    ) || "Candidate";
  const roleTitle =
    sanitizeValue(
      url.searchParams.get("role") ??
        url.searchParams.get("roleTitle") ??
        bodyParams.roleTitle ??
        bodyParams.role,
      80,
    ) || "Hiring Role";

  const xml = buildAnswerXml({
    provider,
    streamWssUrl: streamCheck.url,
    candidateName,
    roleTitle,
  });

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
