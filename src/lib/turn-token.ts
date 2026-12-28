/**
 * Signed call token. The server has no database, so the browser carries the turn
 * count between requests. The signature (HMAC: a checksum only the holder of the
 * server's key can make) is what stops the browser from changing that count.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const CALL_TOKEN_TTL_MS = 60 * 60_000;

export interface CallTicket {
  callId: string;
  /** Candidate turns the server has answered so far. */
  turnCount: number;
  expiresAt: number;
  /** Set when this call is recorded. Signed, so a browser cannot switch it on or off. */
  recordingId?: string;
}

export function startCallTicket(nowMs: number = Date.now()): CallTicket {
  return {
    callId: randomUUID(),
    turnCount: 0,
    expiresAt: nowMs + CALL_TOKEN_TTL_MS,
  };
}

function signature(body: string, secret: string): Buffer {
  // The prefix keeps this signature useless for anything else signed with the key.
  return createHmac("sha256", secret).update(`parakh-call-v1.${body}`).digest();
}

export function signCallToken(ticket: CallTicket, secret: string): string {
  const body = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return `${body}.${signature(body, secret).toString("base64url")}`;
}

/** Returns null for anything this server did not sign, or signed too long ago. */
export function readCallToken(
  token: unknown,
  secret: string,
  nowMs: number = Date.now(),
): CallTicket | null {
  if (typeof token !== "string") return null;
  const [body, given, ...extra] = token.split(".");
  if (!body || !given || extra.length > 0) return null;

  const expected = signature(body, secret).toString("base64url");
  if (
    given.length !== expected.length ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  ) {
    return null;
  }

  // The signature matched, so this is exactly what signCallToken wrote.
  const ticket = JSON.parse(
    Buffer.from(body, "base64url").toString("utf8"),
  ) as CallTicket;
  return ticket.expiresAt > nowMs ? ticket : null;
}
