/**
 * In-memory per-IP sliding-window rate limiter + session turn-cap enforcement.
 * Pure TypeScript (`import type` only from `./types`) so `node --test` runs zero-config.
 *
 * Policy (from Parakh Master Plan):
 * - Public demo traffic: per-IP sliding window + 8-turn/call cap (`DEMO_TURN_CAP`).
 * - Valid `x-sarvam-key` BYOK header: bypasses per-IP window limits and raises
 *   the per-call cap to 14 turns (`BYOK_TURN_CAP`).
 */
import type { ApiErrorCode } from "./types";

export const DEMO_TURN_CAP = 8;
export const BYOK_TURN_CAP = 14;

export type RateLimitBucket =
  | "voice-turn"
  | "parse-resume"
  | "compile-jd"
  | "scorecard"
  | "translate"
  | "telephony-dial"
  | "phone-results"
  | "recordings"
  | "voice-call";

export interface BucketRule {
  maxRequests: number;
  windowMs: number;
}

export const DEFAULT_BUCKET_RULES: Record<RateLimitBucket, BucketRule> = {
  "voice-turn": { maxRequests: 24, windowMs: 60_000 }, // 24 turns/min (~3 calls)
  "parse-resume": { maxRequests: 10, windowMs: 60_000 }, // 10 uncached parses/min
  "compile-jd": { maxRequests: 12, windowMs: 60_000 }, // 12 uncached JD compiles/min
  scorecard: { maxRequests: 12, windowMs: 60_000 }, // 12 scorecards/min
  translate: { maxRequests: 20, windowMs: 60_000 }, // 20 uncached translations/min
  // One a second, the pace of a "call everyone" run (and Twilio's default call rate)
  "telephony-dial": { maxRequests: 60, windowMs: 60_000 },
  // The workspace asks every few seconds while phone interviews are running
  "phone-results": { maxRequests: 60, windowMs: 60_000 },
  recordings: { maxRequests: 30, windowMs: 60_000 }, // 30 playback/delete requests/min per IP
  // Per call, not per IP: 8 turns plus room for retries, over a call token's lifetime
  "voice-call": { maxRequests: 24, windowMs: 60 * 60_000 },
};

const MAX_STORE_KEYS = 2000;

export interface RateLimitCheckResult {
  allowed: boolean;
  bypassedByByok: boolean;
  remaining: number;
  limit: number;
  retryAfterSec?: number;
}

export interface TurnCapCheckResult {
  allowed: boolean;
  maxTurns: number;
  isFinalTurn: boolean;
  code?: ApiErrorCode;
  message?: string;
}

/**
 * Extracts best-effort client IP from reverse-proxy headers (Vercel / Cloudflare / local).
 */
export function extractClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  return "127.0.0.1";
}

export function getMaxTurnsForSession(isByok: boolean): number {
  return isByok ? BYOK_TURN_CAP : DEMO_TURN_CAP;
}

/**
 * Evaluates whether the incoming candidate turn (0-indexed completed count so far)
 * is allowed under the demo (8) or BYOK (14) turn cap.
 *
 * Example (demo cap = 8):
 * - `turnCount = 0..6` -> allowed, not final
 * - `turnCount = 7` -> allowed, `isFinalTurn = true` (graceful spoken wrap-up on turn 8)
 * - `turnCount >= 8` -> blocked (`429 TURN_LIMIT_REACHED`)
 */
export function checkSessionTurnCap(
  completedTurnCount: number,
  isByok: boolean,
): TurnCapCheckResult {
  const safeCount = Number.isFinite(completedTurnCount) && completedTurnCount > 0
    ? Math.floor(completedTurnCount)
    : 0;
  const maxTurns = getMaxTurnsForSession(isByok);

  if (safeCount >= maxTurns) {
    return {
      allowed: false,
      maxTurns,
      isFinalTurn: false,
      code: "TURN_LIMIT_REACHED",
      message: isByok
        ? `Session reached the ${maxTurns}-turn safety limit. Generate the Prism Scorecard to review this call.`
        : `Public demo limit of ${maxTurns} turns reached. Generate your scorecard now, or add your own Sarvam API key in BYOK settings for up to ${BYOK_TURN_CAP} turns.`,
    };
  }

  return {
    allowed: true,
    maxTurns,
    isFinalTurn: safeCount + 1 === maxTurns,
  };
}

export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, number[]>();
  private readonly rules: Record<RateLimitBucket, BucketRule>;

  constructor(rules: Record<RateLimitBucket, BucketRule> = DEFAULT_BUCKET_RULES) {
    this.rules = rules;
  }

  private pruneOldKeys(nowMs: number): void {
    if (this.store.size < MAX_STORE_KEYS) return;
    for (const [key, stamps] of this.store.entries()) {
      const bucket = key.slice(0, key.indexOf(":")) as RateLimitBucket;
      const fresh = stamps.filter((t) => nowMs - t < this.rules[bucket].windowMs);
      if (fresh.length === 0) {
        this.store.delete(key);
      } else {
        this.store.set(key, fresh);
      }
    }
    while (this.store.size >= MAX_STORE_KEYS) {
      const oldestKey = this.store.keys().next().value;
      if (!oldestKey) break;
      this.store.delete(oldestKey);
    }
  }

  check(params: {
    ip: string;
    bucket: RateLimitBucket;
    isByok: boolean;
    nowMs?: number;
  }): RateLimitCheckResult {
    const rule = this.rules[params.bucket];
    if (params.isByok) {
      return {
        allowed: true,
        bypassedByByok: true,
        remaining: rule.maxRequests,
        limit: rule.maxRequests,
      };
    }

    const nowMs = params.nowMs ?? Date.now();
    this.pruneOldKeys(nowMs);

    const storeKey = `${params.bucket}:${params.ip}`;
    const existing = this.store.get(storeKey) ?? [];
    const windowStart = nowMs - rule.windowMs;
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= rule.maxRequests) {
      this.store.set(storeKey, recent);
      const oldestInWindow = recent[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestInWindow + rule.windowMs - nowMs);
      return {
        allowed: false,
        bypassedByByok: false,
        remaining: 0,
        limit: rule.maxRequests,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(nowMs);
    this.store.set(storeKey, recent);

    return {
      allowed: true,
      bypassedByByok: false,
      remaining: Math.max(0, rule.maxRequests - recent.length),
      limit: rule.maxRequests,
    };
  }

  reset(): void {
    this.store.clear();
  }
}

export const defaultRateLimiter = new SlidingWindowRateLimiter();

export function checkRequestRateLimit(params: {
  headers: Headers;
  bucket: RateLimitBucket;
  isByok: boolean;
  nowMs?: number;
}): RateLimitCheckResult {
  const ip = extractClientIp(params.headers);
  return defaultRateLimiter.check({
    ip,
    bucket: params.bucket,
    isByok: params.isByok,
    nowMs: params.nowMs,
  });
}

// Separate store, so a flood of new calls cannot push out the per-IP counts.
const callLimiter = new SlidingWindowRateLimiter();

/**
 * Limits how often one demo call can hit the server. The signed count alone cannot
 * stop someone from sending the same early token again and again.
 */
export function checkCallRequestBudget(
  callId: string,
  nowMs?: number,
): RateLimitCheckResult {
  return callLimiter.check({
    ip: callId,
    bucket: "voice-call",
    isByok: false,
    nowMs,
  });
}

// --- Bulbul TTS Speakable Guard & 64-Entry `!isByok` LRU Cache ---

export const TTS_CACHE_MAX_ENTRIES = 64;

const SPEAKABLE_CHAR_RE = /[\p{L}\p{N}]/u;

/**
 * Ensures TTS payloads contain at least one letter or digit in any Unicode script
 * so bare punctuation ("..." or "?") never triggers a Bulbul HTTP 400.
 */
export function isSpeakableText(text: string): boolean {
  return SPEAKABLE_CHAR_RE.test(text);
}

export interface CachedTtsAudio {
  audioBase64: string;
  speaker: string;
}

/**
 * Bounded 64-entry LRU cache for Bulbul MP3 audio.
 * Strictly bypassed whenever `isByok === true` so invalid BYOK keys always reach
 * Sarvam upstream and surface HTTP 401 instead of returning stale demo audio.
 */
export class TtsAudioLruCache {
  private readonly store = new Map<string, CachedTtsAudio>();
  private readonly maxEntries: number;

  constructor(maxEntries: number = TTS_CACHE_MAX_ENTRIES) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: string, isByok: boolean): CachedTtsAudio | null {
    if (isByok) return null;
    const hit = this.store.get(key);
    if (!hit) return null;
    // Refresh recency for true LRU eviction
    this.store.delete(key);
    this.store.set(key, hit);
    return hit;
  }

  set(key: string, value: CachedTtsAudio, isByok: boolean): void {
    if (isByok) return;
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export const defaultTtsCache = new TtsAudioLruCache(TTS_CACHE_MAX_ENTRIES);
