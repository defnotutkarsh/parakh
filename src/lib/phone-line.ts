/**
 * Phone interviews over Twilio or Plivo, without a server that stays connected. The
 * phone company plays Asha's audio, records the answer, then asks this app what to do
 * next. This file knows how the two companies talk; phone-calls.ts keeps the state.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { escapeXml } from "@/lib/telephony";
import type { TelephonyProvider } from "@/lib/types";

/** Silence that ends an answer. Shorter cuts people off, longer feels like a dead line. */
const END_OF_ANSWER_SEC = 2;
/** Saaras takes clips of up to 30 seconds. */
const MAX_ANSWER_SEC = 25;
/**
 * Silences in a row. People need time to think, so the question is only repeated on
 * every third one, and after the ninth we hang up.
 */
export const SILENCES_PER_REPEAT = 3;
export const MAX_SILENCES = 9;

const DOWNLOAD_TIMEOUT_MS = 5_000;
const DOWNLOAD_TRIES = 8;
const DOWNLOAD_RETRY_MS = 400;

// --- The recruiter's logins, locked ---

export interface PhoneLine {
  provider: TelephonyProvider;
  accountId: string;
  authToken: string;
  sarvamKey: string;
  /** This app's public address, for the links the phone company calls back. */
  origin: string;
}

/**
 * Locks the logins with a one-time key. The locked text is stored; the key only exists
 * in the links given to the phone company. Neither one is any use alone.
 */
export function lockPhoneLine(line: PhoneLine): { locked: string; key: string } {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const text = Buffer.concat([cipher.update(JSON.stringify(line), "utf8"), cipher.final()]);
  return {
    locked: Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64url"),
    key: key.toString("base64url"),
  };
}

/** Returns null for a wrong key, which also means the request is not from the phone company. */
export function unlockPhoneLine(locked: string, key: string): PhoneLine | null {
  try {
    const raw = Buffer.from(locked, "base64url");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(key, "base64url"),
      raw.subarray(0, 12),
      { authTagLength: 16 },
    );
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(text.toString("utf8")) as PhoneLine;
  } catch {
    return null;
  }
}

// --- Links the phone company calls back ---

export function phoneLink(
  origin: string,
  call: { callId: string; key: string },
  step: { event: "answer"; step: number; silences: number } | { event: "ask" | "ended" },
): string {
  const url = new URL("/api/telephony/answer", origin);
  url.searchParams.set("call", call.callId);
  url.searchParams.set("key", call.key);
  url.searchParams.set("event", step.event);
  if (step.event === "answer") {
    url.searchParams.set("step", String(step.step));
    url.searchParams.set("silences", String(step.silences));
  }
  return url.toString();
}

// --- What the phone should do next ---

const xmlResponse = (lines: string[]): string =>
  ['<?xml version="1.0" encoding="UTF-8"?>', "<Response>", ...lines, "</Response>"].join("\n");

export function hangUpXml(playUrl?: string): string {
  return xmlResponse([
    ...(playUrl ? [`  <Play>${escapeXml(playUrl)}</Play>`] : []),
    "  <Hangup/>",
  ]);
}

/** For when we could not answer properly: wait a second, then ask us again. */
export function tryAgainXml(link: string): string {
  return xmlResponse([
    '  <Pause length="1"/>',
    `  <Redirect method="POST">${escapeXml(link)}</Redirect>`,
  ]);
}

/** Plays Asha (unless we are just waiting longer), then records until the caller stops. */
export function listenXml(params: {
  provider: TelephonyProvider;
  playUrl?: string;
  /** Gets the recording, or nothing when the caller stayed silent. */
  answerUrl: string;
}): string {
  const answerUrl = escapeXml(params.answerUrl);
  const record = [
    `action="${answerUrl}"`,
    'method="POST"',
    `timeout="${END_OF_ANSWER_SEC}"`,
    `maxLength="${MAX_ANSWER_SEC}"`,
    'finishOnKey="#"',
    'playBeep="false"',
    ...(params.provider === "plivo"
      ? ['fileFormat="wav"', 'recordChannelType="mono"', 'redirect="true"']
      : ['trim="trim-silence"']),
  ].join(" ");
  return xmlResponse([
    ...(params.playUrl ? [`  <Play>${escapeXml(params.playUrl)}</Play>`] : []),
    `  <Record ${record}/>`,
    // Reached only when the phone company saw no recording worth sending
    `  <Redirect method="POST">${answerUrl}</Redirect>`,
  ]);
}

// --- Reading what the phone company sends ---

export interface PhoneAnswer {
  recordingId: string;
  /** The caller hung up while speaking, so nobody will hear a reply. */
  hungUp: boolean;
  /** Regional media URL reported by Plivo (validated before credentials are sent). */
  recordingUrl?: string;
}

const PLIVO_MEDIA_HOST_RE = /^(?:[a-z0-9-]+\.)?media\.plivo\.com$/i;
const PLIVO_MEDIA_EXT_RE = /\.(wav|mp3)$/i;

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function parsePlivoMediaParts(rawUrl: unknown): {
  normalized: string;
  path: string;
  ext: string;
} | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("\\")) return null;

  const match = /^https:\/\/([^/?#@:]+)(\/[^?#]+)$/i.exec(trimmed);
  if (!match) return null;
  const [, rawHost, rawPath] = match;
  if (!PLIVO_MEDIA_HOST_RE.test(rawHost)) return null;

  const extMatch = PLIVO_MEDIA_EXT_RE.exec(rawPath);
  if (!extMatch) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.search ||
    parsed.hash ||
    parsed.hostname !== rawHost.toLowerCase() ||
    parsed.pathname !== rawPath
  ) {
    return null;
  }

  return { normalized: parsed.toString(), path: rawPath, ext: extMatch[0] };
}

/**
 * Accepts only a clean HTTPS Plivo media URL for this exact account and recording id,
 * preventing SSRF or Basic Auth credential leakage to third-party or wrong-account hosts.
 */
export function validatePlivoRecordingUrl(
  rawUrl: unknown,
  accountId: string,
  recordingId: string,
): string | null {
  if (!accountId || !recordingId) return null;
  const parts = parsePlivoMediaParts(rawUrl);
  if (!parts) return null;
  const expectedBase = `/v1/Account/${encodeURIComponent(accountId)}/Recording/${encodeURIComponent(recordingId)}`;
  if (parts.path.slice(0, -parts.ext.length) !== expectedBase) return null;
  return parts.normalized;
}

function parsePlivoCallbackRecordingUrl(rawUrl: unknown, recordingId: string): string | null {
  const parts = parsePlivoMediaParts(rawUrl);
  if (!parts) return null;
  const basePath = parts.path.slice(0, -parts.ext.length);
  const pattern = new RegExp(
    `^/v1/Account/[^/?#]+/Recording/${escapeRegExp(encodeURIComponent(recordingId))}$`,
  );
  return pattern.test(basePath) ? parts.normalized : null;
}

export function readPhoneAnswer(
  provider: TelephonyProvider,
  form: URLSearchParams,
): PhoneAnswer | null {
  if (provider === "twilio") {
    const fromUrl = /\/(RE[0-9a-f]{32})(?:\.\w+)?$/i.exec(form.get("RecordingUrl") ?? "");
    return fromUrl
      ? { recordingId: fromUrl[1], hungUp: form.get("Digits") === "hangup" }
      : null;
  }
  const id = form.get("RecordingID") ?? "";
  if (!/^[0-9a-f-]{16,64}$/i.test(id)) return null;
  const recordingUrl = parsePlivoCallbackRecordingUrl(form.get("RecordUrl"), id);
  return {
    recordingId: id,
    hungUp: form.get("CallStatus") === "completed",
    ...(recordingUrl ? { recordingUrl } : {}),
  };
}

/**
 * The address is built here, never taken blindly from the request: it is fetched with the
 * recruiter's login, which must not go to an address someone else picked.
 */
function recordingAddress(
  line: PhoneLine,
  recordingId: string,
  use: "audio" | "delete" | "metadata",
): string {
  const account = encodeURIComponent(line.accountId);
  const id = encodeURIComponent(recordingId);
  if (line.provider === "twilio") {
    return `https://api.twilio.com/2010-04-01/Accounts/${account}/Recordings/${id}.${use === "audio" ? "wav" : "json"}`;
  }
  return use === "audio"
    ? `https://media.plivo.com/v1/Account/${account}/Recording/${id}.wav`
    : `https://api.plivo.com/v1/Account/${account}/Recording/${id}/`;
}

const loginHeader = (line: PhoneLine) => ({
  Authorization: `Basic ${Buffer.from(`${line.accountId}:${line.authToken}`).toString("base64")}`,
});

/** The recording is often not ready yet when we are told about it, so keep asking. */
export async function downloadAnswer(
  line: PhoneLine,
  answerOrId: PhoneAnswer | string,
): Promise<Blob> {
  const recordingId = typeof answerOrId === "string" ? answerOrId : answerOrId.recordingId;
  const rawRecordingUrl = typeof answerOrId === "string" ? undefined : answerOrId.recordingUrl;

  if (line.provider === "twilio") {
    let status = 0;
    for (let attempt = 0; attempt < DOWNLOAD_TRIES; attempt += 1) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, DOWNLOAD_RETRY_MS));
      const res = await fetch(recordingAddress(line, recordingId, "audio"), {
        headers: loginHeader(line),
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      });
      if (res.ok) return new Blob([await res.arrayBuffer()], { type: "audio/wav" });
      status = res.status;
      if (status === 401 || status === 403) break;
    }
    throw new Error(`Could not download the answer from ${line.provider} (HTTP ${status}).`);
  }

  // Plivo stores recordings on regional media hosts (e.g. aps1.media.plivo.com) and
  // rejects cross-region requests with HTTP 403. Prefer a validated callback URL, then
  // resolve the regional recording_url via Plivo's metadata API, falling back to default.
  let audioUrl = validatePlivoRecordingUrl(rawRecordingUrl, line.accountId, recordingId);
  let metadataChecked = audioUrl !== null;
  let status = 0;

  for (let attempt = 0; attempt < DOWNLOAD_TRIES; attempt += 1) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, DOWNLOAD_RETRY_MS));

    if (!metadataChecked) {
      try {
        const metaRes = await fetch(recordingAddress(line, recordingId, "metadata"), {
          headers: loginHeader(line),
          signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        });
        if (metaRes.ok) {
          const meta = (await metaRes.json().catch(() => null)) as {
            recording_url?: unknown;
          } | null;
          audioUrl = validatePlivoRecordingUrl(meta?.recording_url, line.accountId, recordingId);
          metadataChecked = true;
        } else if (metaRes.status === 404) {
          status = 404;
          continue;
        } else {
          metadataChecked = true;
        }
      } catch {
        metadataChecked = true;
      }
    }

    const downloadUrl = audioUrl ?? recordingAddress(line, recordingId, "audio");
    const res = await fetch(downloadUrl, {
      headers: loginHeader(line),
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (res.ok) {
      const contentType = /\.mp3$/i.test(downloadUrl) ? "audio/mpeg" : "audio/wav";
      return new Blob([await res.arrayBuffer()], { type: contentType });
    }
    status = res.status;
    if (status === 401 || status === 403) break;
  }
  throw new Error(`Could not download the answer from ${line.provider} (HTTP ${status}).`);
}

/** Parakh keeps its own copy, so the phone company's one is not left lying around. */
export async function deleteAnswer(line: PhoneLine, recordingId: string): Promise<void> {
  try {
    const res = await fetch(recordingAddress(line, recordingId, "delete"), {
      method: "DELETE",
      headers: loginHeader(line),
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.error(
      `[phone] ${line.provider} still has recording ${recordingId}:`,
      err instanceof Error ? err.message : err,
    );
  }
}
