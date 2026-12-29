/**
 * Clean-room BYOK-only PSTN outbound dial adapter (Plivo + Twilio).
 * Pure TypeScript (`import type` only from `./types` + `node:crypto`) so `node --test`
 * runs zero-config without a build step, while route handlers pass `normalizeIndianPhone`
 * and `sanitizeValue` from `policy.ts`.
 *
 * Security invariants:
 * - ZERO server PSTN env keys (`process.env.PLIVO_*` / `TWILIO_*` are NEVER read).
 * - Strict `wss://` SSRF guard blocking `http://`, `ws://`, localhost, RFC1918,
 *   link-local/cloud metadata, CGNAT, and private IPv6 literals.
 * - Constant-time HMAC-SHA256 webhook signature verification.
 * - Every outbound REST `fetch` uses `AbortSignal.timeout(10_000)`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { TelephonyProvider } from "./types";

export const TELEPHONY_FETCH_TIMEOUT_MS = 10_000;
const MAX_STREAM_URL_LENGTH = 512;
const RING_LIMIT_SEC = 45;
/** No interview needs longer, and a stuck call costs money by the minute. */
export const CALL_LIMIT_SEC = 15 * 60;

export interface E164ValidationResult {
  normalized: string;
  error: string;
}

export interface StreamUrlValidationResult {
  valid: boolean;
  url: string;
  redacted: string;
  error: string;
}

export interface TelephonyDialResult {
  callId: string;
  status: string;
  raw: unknown;
}

export class TelephonyUpstreamError extends Error {
  readonly status: number;
  readonly isAuthError: boolean;
  readonly isTimeout: boolean;

  constructor(
    status: number,
    message: string,
    options?: { isAuthError?: boolean; isTimeout?: boolean },
  ) {
    super(message);
    this.name = "TelephonyUpstreamError";
    this.status = status;
    this.isAuthError = options?.isAuthError ?? false;
    this.isTimeout = options?.isTimeout ?? false;
  }
}

/** This app's public https address, or null when the phone company could not reach it. */
export function resolvePublicHttpsOrigin(request: Request): string | null {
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

export function parseTelephonyProvider(raw: unknown): TelephonyProvider | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (s === "plivo" || s === "twilio") return s;
  return null;
}

function defaultIndianPhoneNormalizer(raw: unknown): E164ValidationResult {
  const text = String(raw ?? "").trim();
  if (!text) return { normalized: "", error: "missing phone number" };
  let digits = text.replace(/\D/g, "");
  if (digits.startsWith("0091") && digits.length >= 14) {
    digits = digits.slice(4);
  } else if (digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return { normalized: `+91${digits}`, error: "" };
  }
  return { normalized: "", error: `got ${digits.length} digits, expected valid Indian mobile` };
}

/**
 * Validates and normalizes `+91` Indian mobile numbers (via `policy.ts`
 * `normalizeIndianPhone`) as well as strict international E.164 numbers (`+CC...`, 8-15 digits).
 */
export function normalizeE164Phone(
  raw: unknown,
  indianNormalizer: (value: unknown) => E164ValidationResult = defaultIndianPhoneNormalizer,
): E164ValidationResult {
  if (raw === null || raw === undefined) {
    return { normalized: "", error: "Phone number is required." };
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return { normalized: "", error: "Phone number is required." };
  }

  // Reject alphabetic characters immediately
  if (/[a-zA-Z]/.test(trimmed)) {
    return { normalized: "", error: "Phone number cannot contain letters." };
  }

  const compact = trimmed.replace(/[\s().-]+/g, "");

  // Explicit international E.164 starting with "+"
  if (compact.startsWith("+")) {
    if (compact.startsWith("+91")) {
      if (!/^\+91[6-9]\d{9}$/.test(compact)) {
        return {
          normalized: "",
          error: "Invalid +91 Indian mobile number (must be +91 followed by 10 digits starting 6-9).",
        };
      }
      const ind = indianNormalizer(compact);
      if (ind.normalized) return ind;
      return {
        normalized: "",
        error: ind.error || "Invalid +91 Indian mobile number (must be 10 digits starting 6-9).",
      };
    }
    if (/^\+[1-9]\d{7,14}$/.test(compact)) {
      return { normalized: compact, error: "" };
    }
    return {
      normalized: "",
      error: "International phone number must be valid E.164 (+ followed by 8 to 15 digits).",
    };
  }

  // Local / national Indian input (strict length + leading 6-9 mobile guard)
  if (!/^(?:0091|91|0)?[6-9]\d{9}$/.test(compact)) {
    return {
      normalized: "",
      error: "Invalid phone number (use E.164 format like +919876543210).",
    };
  }
  const ind = indianNormalizer(compact);
  if (ind.normalized) {
    return ind;
  }
  return {
    normalized: "",
    error: `Invalid phone number (${ind.error || "use E.164 format like +919876543210"}).`,
  };
}

/**
 * Validates and normalizes outbound caller ID (`fromNumber`) values in E.164 format.
 * Unlike `normalizeE164Phone` (which restricts Indian destinations to mobile `[6-9]`),
 * this allows 10-digit Indian landline and virtual DID numbers (`+91[1-9]\d{9}`, e.g.
 * `+9122...`, `+9111...`, `+9144...`) as well as standard international E.164 numbers.
 */
export function normalizeCallerIdE164(raw: unknown): E164ValidationResult {
  if (raw === null || raw === undefined) {
    return { normalized: "", error: "Caller ID number is required." };
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return { normalized: "", error: "Caller ID number is required." };
  }

  // Reject alphabetic characters immediately
  if (/[a-zA-Z]/.test(trimmed)) {
    return { normalized: "", error: "Caller ID number cannot contain letters." };
  }

  const compact = trimmed.replace(/[\s().-]+/g, "");

  if (compact.startsWith("+91")) {
    if (/^\+91[1-9]\d{9}$/.test(compact)) {
      return { normalized: compact, error: "" };
    }
    return {
      normalized: "",
      error: "Invalid +91 Indian caller ID (must be +91 followed by 10 digits not starting with 0).",
    };
  }

  if (compact.startsWith("+")) {
    if (/^\+[1-9]\d{7,14}$/.test(compact)) {
      return { normalized: compact, error: "" };
    }
    return {
      normalized: "",
      error: "International caller ID must be valid E.164 (+ followed by 8 to 15 digits).",
    };
  }

  const localIndianMatch = /^(?:0091|91|0)?([1-9]\d{9})$/.exec(compact);
  if (localIndianMatch) {
    return { normalized: `+91${localIndianMatch[1]}`, error: "" };
  }

  return {
    normalized: "",
    error: "Invalid caller ID number (use E.164 format like +912240001234 or +14155552671).",
  };
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : Number.NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = nums;

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function isBlockedIpv6Literal(hostname: string): boolean {
  if (!hostname.startsWith("[") && !hostname.includes(":")) return false;
  const bare = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!bare || bare === "::" || bare === "::1" || /^0+(:0+)*:0*1?$/.test(bare)) {
    return true;
  }
  // Reject IPv4-mapped / IPv4-compatible IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (bare.startsWith("::ffff:") || bare.includes(".")) {
    return true;
  }
  // Reject ULA (fc00::/7 -> fc.. / fd..), link-local (fe80::/10 -> fe8..feb), multicast (ff..)
  if (/^(?:fc|fd|fe[89ab]|ff)/i.test(bare)) {
    return true;
  }
  return false;
}

function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.$/, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa") ||
    host === "metadata" ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  // Reject single-integer / hex / octal IP representations
  if (/^(?:\d+|0x[0-9a-f]+)$/i.test(host)) {
    return true;
  }

  if (isBlockedIpv6Literal(host)) {
    return true;
  }

  if (isPrivateOrReservedIpv4(host)) {
    return true;
  }

  // Require a multi-label public domain or non-private IPv4 (no bare internal hostnames like "redis")
  if (!host.includes(".")) {
    return true;
  }

  return false;
}

/**
 * Redacts query parameters and credentials from a WebSocket URL before returning
 * it in responses or logs so stream tokens never leak.
 */
export function redactStreamUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const hasQuery = parsed.search.length > 0;
    const hostPort = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
    return `${parsed.protocol}//${hostPort}${parsed.pathname}${hasQuery ? "?[redacted]" : ""}`;
  } catch {
    return "[invalid-url]";
  }
}

/**
 * Strictly validates a media-stream WebSocket URL:
 * - Requires `wss://` protocol (rejects `ws://`, `http://`, `https://`, etc.)
 * - Rejects embedded credentials, fragments, control chars, and private/loopback/metadata IPs
 */
export function validateStreamWssUrl(raw: unknown): StreamUrlValidationResult {
  if (typeof raw !== "string") {
    return { valid: false, url: "", redacted: "", error: "streamWssUrl is required." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, url: "", redacted: "", error: "streamWssUrl is required." };
  }
  if (trimmed.length > MAX_STREAM_URL_LENGTH) {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: `streamWssUrl exceeds ${MAX_STREAM_URL_LENGTH} characters.`,
    };
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: "streamWssUrl cannot contain whitespace or control characters.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, url: "", redacted: "", error: "streamWssUrl is not a valid URL." };
  }

  if (parsed.protocol !== "wss:") {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: "streamWssUrl must strictly use the wss:// protocol (ws:// and http:// are rejected).",
    };
  }
  if (parsed.username || parsed.password) {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: "streamWssUrl must not embed username or password credentials.",
    };
  }
  if (parsed.hash) {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: "streamWssUrl must not contain a URL fragment.",
    };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return {
      valid: false,
      url: "",
      redacted: "",
      error: "streamWssUrl host cannot target localhost, private networks, or internal IP ranges.",
    };
  }

  const normalized = parsed.toString();
  return {
    valid: true,
    url: normalized,
    redacted: redactStreamUrl(normalized),
    error: "",
  };
}

/**
 * Escapes XML special characters for safe interpolation inside XML text nodes and attributes.
 */
export function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cleanMetadataText(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Builds provider-specific XML / TwiML `<Stream>` answer markup after re-validating
 * the `wss://` bridge URL and XML-escaping every attribute and text node.
 */
export function buildAnswerXml(params: {
  provider: TelephonyProvider;
  streamWssUrl: string;
  candidateName?: string;
  roleTitle?: string;
}): string {
  const checked = validateStreamWssUrl(params.streamWssUrl);
  if (!checked.valid) {
    throw new Error(checked.error);
  }

  const candidate = cleanMetadataText(params.candidateName || "Candidate", 80);
  const role = cleanMetadataText(params.roleTitle || "Hiring Role", 80);
  const escapedUrl = escapeXml(checked.url);

  if (params.provider === "plivo") {
    // Plivo extraHeaders uses comma-separated key=value pairs; strip commas/equals inside values.
    const safeCand = candidate.replace(/[,=]/g, " ").trim() || "Candidate";
    const safeRole = role.replace(/[,=]/g, " ").trim() || "Hiring Role";
    const extraHeaders = escapeXml(`candidate=${safeCand},role=${safeRole}`);
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-mulaw;rate=8000" extraHeaders="${extraHeaders}">${escapedUrl}</Stream>`,
      "</Response>",
    ].join("\n");
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    "  <Connect>",
    `    <Stream url="${escapedUrl}">`,
    `      <Parameter name="candidate" value="${escapeXml(candidate)}" />`,
    `      <Parameter name="role" value="${escapeXml(role)}" />`,
    "    </Stream>",
    "  </Connect>",
    "</Response>",
  ].join("\n");
}

export interface ValidatedDialInput {
  provider: TelephonyProvider;
  toNumber: string;
  fromNumber: string;
  candidateName: string;
  roleTitle: string;
  streamWssUrl: string;
  streamUrlRedacted: string;
  answerXml: string;
  dryRun: boolean;
}

/**
 * Pure validation & dry-run XML builder for `POST /api/telephony/dial`.
 * Executes zero network calls so both live routes and unit tests verify identical logic.
 */
export function validateTelephonyDialInput(params: {
  provider: unknown;
  toNumber: unknown;
  fromNumber: unknown;
  candidateName?: unknown;
  roleTitle?: unknown;
  streamWssUrl: unknown;
  dryRun?: unknown;
  indianNormalizer?: (value: unknown) => E164ValidationResult;
  sanitize?: (value: unknown, limit?: number) => string;
}): { ok: true; data: ValidatedDialInput } | { ok: false; error: string } {
  const provider = parseTelephonyProvider(params.provider);
  if (!provider) {
    return {
      ok: false,
      error: 'Unsupported provider. Set provider or x-telephony-provider to "plivo" or "twilio".',
    };
  }

  const toCheck = normalizeE164Phone(params.toNumber, params.indianNormalizer);
  if (!toCheck.normalized) {
    return { ok: false, error: `Invalid toNumber: ${toCheck.error}` };
  }

  const fromCheck = normalizeCallerIdE164(params.fromNumber);
  if (!fromCheck.normalized) {
    return { ok: false, error: `Invalid fromNumber: ${fromCheck.error}` };
  }

  const streamCheck = validateStreamWssUrl(params.streamWssUrl);
  if (!streamCheck.valid) {
    return { ok: false, error: streamCheck.error };
  }

  const clean = params.sanitize ?? ((v: unknown, max = 80) => cleanMetadataText(v, max));
  const candidateName = clean(params.candidateName, 80) || "Candidate";
  const roleTitle = clean(params.roleTitle, 80) || "Hiring Role";
  const answerXml = buildAnswerXml({
    provider,
    streamWssUrl: streamCheck.url,
    candidateName,
    roleTitle,
  });

  return {
    ok: true,
    data: {
      provider,
      toNumber: toCheck.normalized,
      fromNumber: fromCheck.normalized,
      candidateName,
      roleTitle,
      streamWssUrl: streamCheck.url,
      streamUrlRedacted: streamCheck.redacted,
      answerXml,
      dryRun: params.dryRun === true,
    },
  };
}

/**
 * Computes base64-encoded HMAC-SHA256 digest for webhook payload verification.
 */
export function computeHmacSha256Base64(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("base64");
}

/**
 * Verifies an HMAC-SHA256 webhook signature (base64 or hex) in constant time.
 * Works with Plivo V2/V3 (`baseUrl + nonce` -> base64 HMAC-SHA256) and custom signed webhooks.
 */
export function verifyHmacSha256Signature(params: {
  payload: string;
  signature: string;
  secret: string;
  encoding?: "base64" | "hex";
}): boolean {
  const sig = params.signature.trim();
  const secret = params.secret.trim();
  if (!sig || !secret) return false;

  const encoding = params.encoding ?? "base64";
  const expected = createHmac("sha256", secret).update(params.payload, "utf8").digest(encoding);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sig, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAbortOrTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
}

function basicAuthHeader(id: string, token: string): string {
  return `Basic ${Buffer.from(`${id}:${token}`, "utf8").toString("base64")}`;
}

/**
 * Initiates an outbound Plivo REST call using strictly caller-supplied BYOK credentials.
 * Uses `AbortSignal.timeout(10_000)`.
 */
export async function dialPlivoCall(params: {
  authId: string;
  authToken: string;
  fromNumber: string;
  toNumber: string;
  answerUrl: string;
  /** Told when the call is over. Also limits how long it rings and lasts. */
  endedUrl?: string;
  timeoutMs?: number;
}): Promise<TelephonyDialResult> {
  const authId = params.authId.trim();
  const authToken = params.authToken.trim();
  if (!authId || !authToken) {
    throw new TelephonyUpstreamError(401, "Plivo BYOK auth ID and token are required.", {
      isAuthError: true,
    });
  }

  const endpoint = `https://api.plivo.com/v1/Account/${encodeURIComponent(authId)}/Call/`;
  const timeoutMs = params.timeoutMs ?? TELEPHONY_FETCH_TIMEOUT_MS;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: basicAuthHeader(authId, authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: params.fromNumber,
        to: params.toNumber,
        answer_url: params.answerUrl,
        answer_method: "POST",
        ...(params.endedUrl
          ? {
              hangup_url: params.endedUrl,
              hangup_method: "POST",
              ring_timeout: RING_LIMIT_SEC,
              time_limit: CALL_LIMIT_SEC,
            }
          : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (isAbortOrTimeout(err)) {
      throw new TelephonyUpstreamError(
        504,
        `Plivo REST dial timed out after ${Math.round(timeoutMs / 1000)}s.`,
        { isTimeout: true },
      );
    }
    const msg = err instanceof Error ? err.message : "Network error";
    throw new TelephonyUpstreamError(502, `Plivo REST dial request failed: ${msg}`);
  }

  const rawText = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    // preserve raw snippet for error reporting
  }

  if (!res.ok) {
    const isAuth = res.status === 401 || res.status === 403;
    const detail = String(parsed.error ?? parsed.message ?? rawText.slice(0, 200));
    throw new TelephonyUpstreamError(
      isAuth ? 401 : res.status >= 500 ? 502 : res.status,
      isAuth
        ? "Plivo refused this login. Check the Auth ID and Auth Token."
        : `Plivo dial failed (HTTP ${res.status}): ${detail}`,
      { isAuthError: isAuth },
    );
  }

  const reqUuid = Array.isArray(parsed.request_uuid)
    ? String(parsed.request_uuid[0] ?? "")
    : String(parsed.request_uuid ?? parsed.api_id ?? "");
  return {
    callId: reqUuid || "plivo-queued",
    status: String(parsed.message ?? "queued"),
    raw: parsed,
  };
}

/**
 * Initiates an outbound Twilio REST call using strictly caller-supplied BYOK credentials.
 * Uses `AbortSignal.timeout(10_000)`.
 */
export async function dialTwilioCall(params: {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  toNumber: string;
  /** What to do on the call: fixed instructions, or an address that gives them. */
  twiml?: string;
  answerUrl?: string;
  /** Told when the call is over. Also limits how long it rings and lasts. */
  endedUrl?: string;
  timeoutMs?: number;
}): Promise<TelephonyDialResult> {
  const accountSid = params.accountSid.trim();
  const authToken = params.authToken.trim();
  if (!accountSid || !authToken) {
    throw new TelephonyUpstreamError(401, "Twilio BYOK Account SID and Auth Token are required.", {
      isAuthError: true,
    });
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Calls.json`;
  const timeoutMs = params.timeoutMs ?? TELEPHONY_FETCH_TIMEOUT_MS;
  const form = new URLSearchParams({
    To: params.toNumber,
    From: params.fromNumber,
    ...(params.answerUrl ? { Url: params.answerUrl } : { Twiml: params.twiml ?? "" }),
    ...(params.endedUrl
      ? {
          StatusCallback: params.endedUrl,
          Timeout: String(RING_LIMIT_SEC),
          TimeLimit: String(CALL_LIMIT_SEC),
        }
      : {}),
  });

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: basicAuthHeader(accountSid, authToken),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (isAbortOrTimeout(err)) {
      throw new TelephonyUpstreamError(
        504,
        `Twilio REST dial timed out after ${Math.round(timeoutMs / 1000)}s.`,
        { isTimeout: true },
      );
    }
    const msg = err instanceof Error ? err.message : "Network error";
    throw new TelephonyUpstreamError(502, `Twilio REST dial request failed: ${msg}`);
  }

  const rawText = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    // preserve raw snippet for error reporting
  }

  if (!res.ok) {
    const isAuth = res.status === 401 || res.status === 403;
    const detail = String(parsed.message ?? rawText.slice(0, 200));
    throw new TelephonyUpstreamError(
      isAuth ? 401 : res.status >= 500 ? 502 : res.status,
      isAuth
        ? "Twilio refused this login. Check the Account SID and Auth Token."
        : `Twilio dial failed (HTTP ${res.status}): ${detail}`,
      { isAuthError: isAuth },
    );
  }

  return {
    callId: String(parsed.sid ?? "twilio-queued"),
    status: String(parsed.status ?? "queued"),
    raw: parsed,
  };
}
