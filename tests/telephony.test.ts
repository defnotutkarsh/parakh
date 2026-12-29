import assert from "node:assert/strict";
import { describe, it } from "node:test";

type PolicyModule = typeof import("../src/lib/policy");
type TelephonyModule = typeof import("../src/lib/telephony");

const { normalizeIndianPhone } = (await import(
  new URL("../src/lib/policy.ts", import.meta.url).href
)) as PolicyModule;

const {
  buildAnswerXml,
  computeHmacSha256Base64,
  escapeXml,
  normalizeCallerIdE164,
  normalizeE164Phone,
  parseTelephonyProvider,
  redactStreamUrl,
  validateStreamWssUrl,
  validateTelephonyDialInput,
  verifyHmacSha256Signature,
} = (await import(
  new URL("../src/lib/telephony.ts", import.meta.url).href
)) as TelephonyModule;

describe("telephony E.164 phone validation", () => {
  it("normalizes Indian mobile formats via policy.ts and accepts strict international E.164", () => {
    assert.equal(normalizeE164Phone("9876543210", normalizeIndianPhone).normalized, "+919876543210");
    assert.equal(
      normalizeE164Phone("+91 98765-43210", normalizeIndianPhone).normalized,
      "+919876543210",
    );
    assert.equal(
      normalizeE164Phone("09876543210", normalizeIndianPhone).normalized,
      "+919876543210",
    );
    // Explicit non-Indian international E.164 must NOT be rewritten to +91
    assert.equal(
      normalizeE164Phone("+1 (650) 555-1234", normalizeIndianPhone).normalized,
      "+16505551234",
    );
    assert.equal(
      normalizeE164Phone("+44 7700 900123", normalizeIndianPhone).normalized,
      "+447700900123",
    );
  });

  it("rejects malformed, alphabetic, short, or invalid +91 numbers", () => {
    assert.equal(normalizeE164Phone("", normalizeIndianPhone).normalized, "");
    assert.equal(normalizeE164Phone("+911234567890", normalizeIndianPhone).normalized, "");
    assert.equal(normalizeE164Phone("+912240001234", normalizeIndianPhone).normalized, "");
    assert.equal(normalizeE164Phone("+911140001234", normalizeIndianPhone).normalized, "");
    assert.equal(normalizeE164Phone("+12345", normalizeIndianPhone).normalized, "");
    assert.equal(normalizeE164Phone("+9198765abcde", normalizeIndianPhone).normalized, "");
  });
});

describe("telephony caller-ID (fromNumber) E.164 validation", () => {
  it("accepts Indian landline/virtual DIDs and international E.164 caller IDs", () => {
    assert.equal(normalizeCallerIdE164("+912240001234").normalized, "+912240001234");
    assert.equal(normalizeCallerIdE164("+91 11 4000-1234").normalized, "+911140001234");
    assert.equal(normalizeCallerIdE164("02240001234").normalized, "+912240001234");
    assert.equal(normalizeCallerIdE164("+14155552671").normalized, "+14155552671");
  });

  it("rejects invalid lengths, leading-zero +91, empty, or alphabetic caller IDs", () => {
    for (const invalid of [
      null,
      undefined,
      "",
      "   ",
      "+91221234",
      "+9122400012345",
      "+910123456789",
      "+91224000abcd",
    ]) {
      const res = normalizeCallerIdE164(invalid);
      assert.equal(res.normalized, "", `Expected normalizeCallerIdE164 to reject ${String(invalid)}`);
      assert.ok(res.error.length > 0);
    }
  });
});

describe("telephony wss:// SSRF guard & redaction", () => {
  it("accepts public wss:// media stream URLs and redacts query tokens", () => {
    const ok = validateStreamWssUrl("wss://bridge.example.com/media/stream?token=secret123");
    assert.equal(ok.valid, true);
    assert.equal(ok.redacted, "wss://bridge.example.com/media/stream?[redacted]");
    assert.equal(ok.redacted.includes("secret123"), false);

    assert.equal(
      redactStreamUrl("wss://bridge.example.com:8443/ws"),
      "wss://bridge.example.com:8443/ws",
    );
  });

  it("blocks http://, ws://, localhost, RFC1918, metadata, IPv6 loopback/ULA, and embedded creds", () => {
    const blockedUrls = [
      "http://bridge.example.com/ws",
      "https://bridge.example.com/ws",
      "ws://bridge.example.com/ws",
      "wss://localhost/ws",
      "wss://localhost:8080/ws",
      "wss://sub.localhost/ws",
      "wss://127.0.0.1/ws",
      "wss://127.0.1.1/ws",
      "wss://10.0.0.5/ws",
      "wss://172.16.0.1/ws",
      "wss://172.31.255.254/ws",
      "wss://192.168.1.10/ws",
      "wss://169.254.169.254/latest/meta-data",
      "wss://100.64.0.1/ws",
      "wss://0.0.0.0/ws",
      "wss://[::1]/ws",
      "wss://[fc00::1]/ws",
      "wss://[fe80::1]/ws",
      "wss://[::ffff:127.0.0.1]/ws",
      "wss://metadata.google.internal/ws",
      "wss://internal-service.local/ws",
      "wss://redis/ws",
      "wss://user:pass@bridge.example.com/ws",
      "wss://bridge.example.com/ws#frag",
    ];

    for (const bad of blockedUrls) {
      const res = validateStreamWssUrl(bad);
      assert.equal(res.valid, false, `Expected SSRF guard to reject ${bad}`);
    }
  });
});

describe("telephony XML/TwiML escaping & dry-run answer builder", () => {
  it("escapes XML special characters cleanly", () => {
    assert.equal(
      escapeXml(`Aarav & <script>"quote"'single'`),
      "Aarav &amp; &lt;script&gt;&quot;quote&quot;&apos;single&apos;",
    );
  });

  it("generates escaped Plivo XML and Twilio TwiML <Stream> markup and rejects unsafe URLs", () => {
    assert.equal(parseTelephonyProvider("Plivo"), "plivo");
    assert.equal(parseTelephonyProvider("twilio"), "twilio");
    assert.equal(parseTelephonyProvider("unknown"), null);

    const plivoXml = buildAnswerXml({
      provider: "plivo",
      streamWssUrl: "wss://voice.example.com/stream?a=1&b=2",
      candidateName: 'Aarav <"Test">',
      roleTitle: "Sales & Ops",
    });
    assert.match(plivoXml, /<Stream bidirectional="true"/);
    assert.ok(plivoXml.includes("wss://voice.example.com/stream?a=1&amp;b=2"));
    assert.equal(plivoXml.includes("<script>"), false);
    assert.ok(plivoXml.includes("Sales &amp; Ops"));

    const twilioXml = buildAnswerXml({
      provider: "twilio",
      streamWssUrl: "wss://voice.example.com/twilio?x=1&y=2",
      candidateName: "Vikram & Co",
      roleTitle: 'Support <"L1">',
    });
    assert.match(twilioXml, /<Connect>/);
    assert.ok(twilioXml.includes('url="wss://voice.example.com/twilio?x=1&amp;y=2"'));
    assert.ok(twilioXml.includes('value="Vikram &amp; Co"'));
    assert.ok(twilioXml.includes('value="Support &lt;&quot;L1&quot;&gt;"'));

    assert.throws(() =>
      buildAnswerXml({
        provider: "twilio",
        streamWssUrl: "http://127.0.0.1/bad",
      }),
    );
  });
});

describe("telephony HMAC-SHA256 webhook signature verification", () => {
  it("accepts valid signatures and rejects tampered payloads or wrong secrets", () => {
    const payload = "https://parakh-voice.vercel.app/api/telephony/xml123456";
    const secret = "test_byok_auth_token";
    const sig = computeHmacSha256Base64(payload, secret);

    assert.equal(verifyHmacSha256Signature({ payload, signature: sig, secret }), true);
    assert.equal(
      verifyHmacSha256Signature({ payload: `${payload}x`, signature: sig, secret }),
      false,
    );
    assert.equal(
      verifyHmacSha256Signature({ payload, signature: sig, secret: "wrong_token" }),
      false,
    );
    assert.equal(verifyHmacSha256Signature({ payload, signature: "", secret }), false);
  });
});

describe("telephony dry-run dial validation", () => {
  it("validates dryRun requests with zero HTTP calls and rejects unsafe stream URLs", () => {
    const ok = validateTelephonyDialInput({
      provider: "plivo",
      toNumber: "9876543210",
      fromNumber: "+91 80456 78901",
      candidateName: "Aarav Sharma",
      roleTitle: "Inside Sales Associate",
      streamWssUrl: "wss://voice.example.com/bridge?key=secret",
      dryRun: true,
      indianNormalizer: normalizeIndianPhone,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.dryRun, true);
      assert.equal(ok.data.toNumber, "+919876543210");
      assert.equal(ok.data.fromNumber, "+918045678901");
      assert.equal(ok.data.streamUrlRedacted, "wss://voice.example.com/bridge?[redacted]");
      assert.match(ok.data.answerXml, /<Stream bidirectional="true"/);
    }

    const badSsrf = validateTelephonyDialInput({
      provider: "twilio",
      toNumber: "+919876543210",
      fromNumber: "+14155552671",
      streamWssUrl: "ws://169.254.169.254/stream",
      dryRun: true,
      indianNormalizer: normalizeIndianPhone,
    });
    assert.equal(badSsrf.ok, false);
  });

  it("accepts Indian landline/virtual DIDs and US E.164 as fromNumber while keeping toNumber strict", () => {
    for (const [rawFrom, expectedFrom] of [
      ["+912240001234", "+912240001234"],
      ["+91 11 4000-1234", "+911140001234"],
      ["02240001234", "+912240001234"],
      ["+14155552671", "+14155552671"],
    ] as const) {
      const ok = validateTelephonyDialInput({
        provider: "plivo",
        toNumber: "+919876543210",
        fromNumber: rawFrom,
        streamWssUrl: "wss://voice.example.com/bridge",
        dryRun: true,
        indianNormalizer: normalizeIndianPhone,
      });
      assert.equal(ok.ok, true, `Expected fromNumber ${rawFrom} to be accepted`);
      if (ok.ok) {
        assert.equal(ok.data.fromNumber, expectedFrom);
        assert.equal(ok.data.toNumber, "+919876543210");
      }
    }

    for (const landlineTo of ["+912240001234", "+911140001234"]) {
      const rejected = validateTelephonyDialInput({
        provider: "plivo",
        toNumber: landlineTo,
        fromNumber: "+912240001234",
        streamWssUrl: "wss://voice.example.com/bridge",
        dryRun: true,
        indianNormalizer: normalizeIndianPhone,
      });
      assert.equal(rejected.ok, false, `Expected toNumber ${landlineTo} to be rejected`);
      if (!rejected.ok) {
        assert.match(rejected.error, /^Invalid toNumber:/);
      }
    }
  });
});
