import assert from "node:assert/strict";
import { describe, it } from "node:test";

type RateLimitModule = typeof import("../src/lib/ratelimit");
const {
  BYOK_TURN_CAP,
  checkCallRequestBudget,
  checkSessionTurnCap,
  DEMO_TURN_CAP,
  extractClientIp,
  getMaxTurnsForSession,
  isSpeakableText,
  SlidingWindowRateLimiter,
  TTS_CACHE_MAX_ENTRIES,
  TtsAudioLruCache,
} = (await import(
  new URL("../src/lib/ratelimit.ts", import.meta.url).href
)) as RateLimitModule;

describe("SlidingWindowRateLimiter", () => {
  it("enforces per-IP sliding window and frees quota once window slides", () => {
    const limiter = new SlidingWindowRateLimiter({
      "voice-turn": { maxRequests: 2, windowMs: 10_000 },
      "parse-resume": { maxRequests: 2, windowMs: 10_000 },
      "compile-jd": { maxRequests: 2, windowMs: 10_000 },
      scorecard: { maxRequests: 2, windowMs: 10_000 },
      translate: { maxRequests: 2, windowMs: 10_000 },
      "telephony-dial": { maxRequests: 2, windowMs: 10_000 },
      "phone-results": { maxRequests: 30, windowMs: 60_000 },
      recordings: { maxRequests: 30, windowMs: 60_000 },
      "voice-call": { maxRequests: 2, windowMs: 10_000 },
    });

    const r1 = limiter.check({ ip: "10.0.0.1", bucket: "voice-turn", isByok: false, nowMs: 1000 });
    const r2 = limiter.check({ ip: "10.0.0.1", bucket: "voice-turn", isByok: false, nowMs: 2000 });
    const r3 = limiter.check({ ip: "10.0.0.1", bucket: "voice-turn", isByok: false, nowMs: 3000 });

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.equal(r3.retryAfterSec, 8);

    // Different IP stays unaffected
    const otherIp = limiter.check({ ip: "10.0.0.2", bucket: "voice-turn", isByok: false, nowMs: 3000 });
    assert.equal(otherIp.allowed, true);

    // Once window passes first timestamp (1000 + 10000 = 11000), request succeeds again
    const r4 = limiter.check({ ip: "10.0.0.1", bucket: "voice-turn", isByok: false, nowMs: 11_001 });
    assert.equal(r4.allowed, true);
  });

  it("bypasses per-IP rate limits completely when BYOK is active", () => {
    const limiter = new SlidingWindowRateLimiter({
      "voice-turn": { maxRequests: 1, windowMs: 60_000 },
      "parse-resume": { maxRequests: 1, windowMs: 60_000 },
      "compile-jd": { maxRequests: 1, windowMs: 60_000 },
      scorecard: { maxRequests: 1, windowMs: 60_000 },
      translate: { maxRequests: 1, windowMs: 60_000 },
      "telephony-dial": { maxRequests: 1, windowMs: 60_000 },
      "phone-results": { maxRequests: 30, windowMs: 60_000 },
      recordings: { maxRequests: 30, windowMs: 60_000 },
      "voice-call": { maxRequests: 1, windowMs: 60_000 },
    });

    for (let i = 0; i < 5; i++) {
      const res = limiter.check({ ip: "10.0.0.9", bucket: "voice-turn", isByok: true, nowMs: 1000 + i });
      assert.equal(res.allowed, true);
      assert.equal(res.bypassedByByok, true);
    }

    // Translate bucket enforces per-IP demo cap and bypasses when BYOK is active
    assert.equal(limiter.check({ ip: "10.0.0.8", bucket: "translate", isByok: false, nowMs: 1000 }).allowed, true);
    assert.equal(limiter.check({ ip: "10.0.0.8", bucket: "translate", isByok: false, nowMs: 1001 }).allowed, false);
    assert.equal(limiter.check({ ip: "10.0.0.8", bucket: "translate", isByok: true, nowMs: 1002 }).allowed, true);
  });
});

describe("session turn caps (8 demo vs 14 BYOK)", () => {
  it("flags turn 8 as final closing turn and blocks turn 9 for public demo", () => {
    assert.equal(getMaxTurnsForSession(false), DEMO_TURN_CAP);
    assert.equal(DEMO_TURN_CAP, 8);

    const turn7 = checkSessionTurnCap(6, false);
    assert.equal(turn7.allowed, true);
    assert.equal(turn7.isFinalTurn, false);

    const turn8 = checkSessionTurnCap(7, false);
    assert.equal(turn8.allowed, true);
    assert.equal(turn8.isFinalTurn, true);

    const turn9 = checkSessionTurnCap(8, false);
    assert.equal(turn9.allowed, false);
    assert.equal(turn9.code, "TURN_LIMIT_REACHED");
  });

  it("raises turn cap to 14 for BYOK sessions", () => {
    assert.equal(getMaxTurnsForSession(true), BYOK_TURN_CAP);
    assert.equal(BYOK_TURN_CAP, 14);

    assert.equal(checkSessionTurnCap(8, true).allowed, true);
    assert.equal(checkSessionTurnCap(13, true).isFinalTurn, true);
    assert.equal(checkSessionTurnCap(14, true).allowed, false);
  });
});

describe("extractClientIp", () => {
  it("reads first IP from x-forwarded-for or falls back cleanly", () => {
    const h1 = new Headers({ "x-forwarded-for": "203.0.113.4, 10.0.0.1" });
    assert.equal(extractClientIp(h1), "203.0.113.4");

    const h2 = new Headers({ "x-real-ip": "198.51.100.7" });
    assert.equal(extractClientIp(h2), "198.51.100.7");

    assert.equal(extractClientIp(new Headers()), "127.0.0.1");
  });
});

describe("Bulbul TTS speakable guard & !isByok LRU cache", () => {
  it("rejects punctuation-only text and accepts Latin, Devanagari, Tamil, Kannada, and digits", () => {
    assert.equal(isSpeakableText(""), false);
    assert.equal(isSpeakableText("..."), false);
    assert.equal(isSpeakableText("  ?! — "), false);
    assert.equal(isSpeakableText(".,!?;:()[]{}।"), false);
    assert.equal(isSpeakableText("♪ ♪ ---"), false);
    assert.equal(isSpeakableText("Hello"), true);
    assert.equal(isSpeakableText("नमस्ते"), true);
    assert.equal(isSpeakableText("தமிழ்"), true);
    assert.equal(isSpeakableText("ಕನ್ನಡ"), true);
    assert.equal(isSpeakableText("తెలుగు"), true);
    assert.equal(isSpeakableText("বাংলা"), true);
    assert.equal(isSpeakableText("ગુજરાતી"), true);
    assert.equal(isSpeakableText("മലയാളം"), true);
    assert.equal(isSpeakableText("ਪੰਜਾਬੀ"), true);
    assert.equal(isSpeakableText("ଓଡ଼ିଆ"), true);
    assert.equal(isSpeakableText("999"), true);
  });

  it("caches demo audio with LRU eviction and strictly bypasses cache when isByok=true", () => {
    assert.equal(TTS_CACHE_MAX_ENTRIES, 64);
    const cache = new TtsAudioLruCache(2);

    cache.set("k1", { audioBase64: "b64_1", speaker: "ritu_hi_customer_warm" }, false);
    cache.set("k2", { audioBase64: "b64_2", speaker: "ritu_hi_customer_warm" }, false);

    // Demo traffic hits cache and refreshes k1 recency
    assert.equal(cache.get("k1", false)?.audioBase64, "b64_1");

    // BYOK traffic MUST NEVER hit demo cache or write to cache
    assert.equal(cache.get("k1", true), null);
    cache.set("k_byok", { audioBase64: "b64_byok", speaker: "simran_en_customer" }, true);
    assert.equal(cache.get("k_byok", false), null);
    assert.equal(cache.size, 2);

    // Inserting k3 evicts least-recently-used k2 (not k1!)
    cache.set("k3", { audioBase64: "b64_3", speaker: "ritu_hi_customer_warm" }, false);
    assert.equal(cache.get("k2", false), null);
    assert.equal(cache.get("k1", false)?.audioBase64, "b64_1");
    assert.equal(cache.get("k3", false)?.audioBase64, "b64_3");
  });
});

describe("checkCallRequestBudget", () => {
  it("stops one call token from being replayed forever without affecting other calls", () => {
    let allowed = 0;
    for (let i = 0; i < 200; i += 1) {
      if (checkCallRequestBudget("call-replayed", 1000 + i).allowed) allowed += 1;
    }
    // Room for every turn plus retries, but far below 200.
    assert.ok(allowed >= DEMO_TURN_CAP * 2 && allowed <= DEMO_TURN_CAP * 4, `allowed ${allowed}`);
    assert.equal(checkCallRequestBudget("call-other", 2000).allowed, true);
  });
});
