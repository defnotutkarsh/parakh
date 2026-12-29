import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { describe, it } from "node:test";
import type { PhoneStep } from "../src/lib/phone-calls";
import type { TranscriptTurn } from "../src/lib/types";

// These files import through the "@/" alias, which plain Node does not know.
type ResolveHook = (
  specifier: string,
  context: unknown,
  next: (specifier: string, context: unknown) => unknown,
) => unknown;
const srcUrl = new URL("../src/", import.meta.url).href;
(
  nodeModule as unknown as { registerHooks(hooks: { resolve: ResolveHook }): void }
).registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith("@/") ? `${srcUrl}${specifier.slice(2)}.ts` : specifier, context),
});

type LineModule = typeof import("../src/lib/phone-line");
type CallsModule = typeof import("../src/lib/phone-calls");
const {
  downloadAnswer,
  hangUpXml,
  listenXml,
  lockPhoneLine,
  phoneLink,
  readPhoneAnswer,
  unlockPhoneLine,
  validatePlivoRecordingUrl,
} = (await import(`${srcUrl}lib/phone-line.ts`)) as LineModule;
const { describePhoneCall, isPhoneAudioFile, isPhoneCallId, phoneAudioUrl } = (await import(
  `${srcUrl}lib/phone-calls.ts`
)) as CallsModule;

const callId = "0f8fad5b-d9cb-469f-a165-70867728950e";
const twilioRecording = `RE${"0123456789abcdef".repeat(2)}`;
const line = {
  provider: "twilio" as const,
  accountId: "AC1",
  authToken: "secret-token",
  sarvamKey: "sk_test",
  origin: "https://parakh.example.com",
};

describe("locked phone logins", () => {
  it("opens only with its own key, and shows nothing without it", () => {
    const { locked, key } = lockPhoneLine(line);
    assert.deepEqual(unlockPhoneLine(locked, key), line);
    assert.equal(unlockPhoneLine(locked, lockPhoneLine(line).key), null);
    assert.equal(unlockPhoneLine(locked, "short"), null);
    assert.equal(unlockPhoneLine(`${locked.slice(0, -4)}AAAA`, key), null);
    assert.ok(!Buffer.from(locked, "base64url").toString("latin1").includes("secret-token"));
  });
});

describe("phone instructions", () => {
  const answerUrl = phoneLink(line.origin, { callId, key: "k" }, {
    event: "answer",
    step: 2,
    silences: 1,
  });

  it("plays Asha, records the answer, and comes back when nobody speaks", () => {
    const xml = listenXml({ provider: "twilio", playUrl: "https://a.b/s.mp3?t=1&x=2", answerUrl });
    assert.match(xml, /<Play>https:\/\/a\.b\/s\.mp3\?t=1&amp;x=2<\/Play>/);
    assert.match(xml, /<Record action="[^"]*step=2&amp;silences=1"/);
    assert.match(xml, /playBeep="false"/);
    assert.ok(xml.indexOf("<Record") < xml.indexOf("<Redirect"));
    assert.doesNotMatch(xml, /fileFormat/);
  });

  it("asks Plivo for a wav file, and can listen without repeating the question", () => {
    const xml = listenXml({ provider: "plivo", answerUrl });
    assert.match(xml, /fileFormat="wav" recordChannelType="mono"/);
    assert.doesNotMatch(xml, /<Play>/);
  });

  it("says goodbye before hanging up", () => {
    const xml = hangUpXml("https://a.b/bye.mp3");
    assert.ok(xml.indexOf("<Play>") < xml.indexOf("<Hangup/>"));
  });
});

describe("recorded answers", () => {
  const form = (values: Record<string, string>) => new URLSearchParams(values);

  it("reads the recording and whether the caller hung up", () => {
    const RecordingUrl = `https://api.twilio.com/2010-04-01/Accounts/AC1/Recordings/${twilioRecording}`;
    assert.deepEqual(readPhoneAnswer("twilio", form({ RecordingUrl })), {
      recordingId: twilioRecording,
      hungUp: false,
    });
    assert.equal(
      readPhoneAnswer("twilio", form({ RecordingUrl, Digits: "hangup" }))?.hungUp,
      true,
    );
    assert.deepEqual(
      readPhoneAnswer("plivo", form({ RecordingID: callId, CallStatus: "in-progress" })),
      { recordingId: callId, hungUp: false },
    );
  });

  it("treats a request without a real recording as silence", () => {
    assert.equal(readPhoneAnswer("twilio", form({})), null);
    assert.equal(readPhoneAnswer("twilio", form({ RecordingUrl: "https://evil.example/x" })), null);
    assert.equal(readPhoneAnswer("plivo", form({ RecordingID: "../../Call" })), null);
  });

  it("sends the login only to the phone company, whatever address the request names", async (t) => {
    const asked: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string) => {
      asked.push(url);
      return asked.length === 1
        ? new Response("not ready", { status: 404 })
        : new Response(new Uint8Array([1, 2, 3]));
    });
    const answer = readPhoneAnswer(
      "twilio",
      form({ RecordingUrl: `https://evil.example/${twilioRecording}` }),
    );
    const audio = await downloadAnswer(line, answer?.recordingId ?? "");
    assert.equal(audio.size, 3);
    assert.equal(asked.length, 2, "asks again while the recording is not ready");
    assert.ok(asked.every((url) => url.startsWith("https://api.twilio.com/")));
  });

  it("captures regional Plivo RecordUrl and rejects spoofed or unsafe URLs", () => {
    const accountId = "MA_TEST_ACCOUNT_01";
    const regionalUrl = `https://aps1.media.plivo.com/v1/Account/${accountId}/Recording/${callId}.wav`;
    const globalMp3Url = `https://media.plivo.com/v1/Account/${accountId}/Recording/${callId}.mp3`;

    assert.deepEqual(
      readPhoneAnswer(
        "plivo",
        form({ RecordingID: callId, CallStatus: "in-progress", RecordUrl: regionalUrl }),
      ),
      { recordingId: callId, hungUp: false, recordingUrl: regionalUrl },
    );

    // Invalid or spoofed RecordUrl is dropped rather than attached
    assert.deepEqual(
      readPhoneAnswer(
        "plivo",
        form({
          RecordingID: callId,
          CallStatus: "in-progress",
          RecordUrl: `https://aps1.media.plivo.com.evil.com/v1/Account/${accountId}/Recording/${callId}.wav`,
        }),
      ),
      { recordingId: callId, hungUp: false },
    );

    // Strict SSRF + account/id validation
    assert.equal(validatePlivoRecordingUrl(regionalUrl, accountId, callId), regionalUrl);
    assert.equal(validatePlivoRecordingUrl(globalMp3Url, accountId, callId), globalMp3Url);
    assert.equal(
      validatePlivoRecordingUrl(
        `https://APS1.MEDIA.PLIVO.COM/v1/Account/${accountId}/Recording/${callId}.WAV`,
        accountId,
        callId,
      ),
      `https://aps1.media.plivo.com/v1/Account/${accountId}/Recording/${callId}.WAV`,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `https://aps1.media.plivo.com.evil.com/v1/Account/${accountId}/Recording/${callId}.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `https://aps1.media.plivo.com/v1/Account/OTHER_ACCOUNT/Recording/${callId}.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `https://aps1.media.plivo.com/v1/Account/${accountId}/Recording/00000000-0000-4000-8000-000000000000.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `http://aps1.media.plivo.com/v1/Account/${accountId}/Recording/${callId}.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(`${regionalUrl}?token=leak`, accountId, callId),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(`${regionalUrl}#frag`, accountId, callId),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `https://user:pass@aps1.media.plivo.com/v1/Account/${accountId}/Recording/${callId}.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(
      validatePlivoRecordingUrl(
        `https://aps1.media.plivo.com/v1/Account/${accountId}/Recording/../Recording/${callId}.wav`,
        accountId,
        callId,
      ),
      null,
    );
    assert.equal(validatePlivoRecordingUrl("", accountId, callId), null);
    assert.equal(validatePlivoRecordingUrl(null, accountId, callId), null);
  });

  it("downloads Plivo recordings from validated regional URL directly", async (t) => {
    const plivoLine = {
      ...line,
      provider: "plivo" as const,
      accountId: "MA_TEST_ACCOUNT_01",
    };
    const regionalUrl = `https://aps1.media.plivo.com/v1/Account/${plivoLine.accountId}/Recording/${callId}.wav`;
    const asked: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string) => {
      asked.push(url);
      return new Response(new Uint8Array([9, 8, 7, 6]));
    });

    const answer = readPhoneAnswer(
      "plivo",
      form({ RecordingID: callId, RecordUrl: regionalUrl }),
    );
    assert.ok(answer);
    const audio = await downloadAnswer(plivoLine, answer);
    assert.equal(audio.size, 4);
    assert.equal(audio.type, "audio/wav");
    assert.deepEqual(asked, [regionalUrl]);
  });

  it("resolves regional Plivo recording_url via metadata API when RecordUrl is absent", async (t) => {
    const plivoLine = {
      ...line,
      provider: "plivo" as const,
      accountId: "MA_TEST_ACCOUNT_01",
    };
    const metadataUrl = `https://api.plivo.com/v1/Account/${plivoLine.accountId}/Recording/${callId}/`;
    const regionalMp3Url = `https://aps1.media.plivo.com/v1/Account/${plivoLine.accountId}/Recording/${callId}.mp3`;
    const asked: string[] = [];
    let metaCalls = 0;

    t.mock.method(globalThis, "fetch", async (url: string) => {
      asked.push(url);
      if (url === metadataUrl) {
        metaCalls += 1;
        if (metaCalls === 1) return new Response("finalizing", { status: 404 });
        return Response.json({ recording_url: regionalMp3Url });
      }
      if (url === regionalMp3Url) {
        return new Response(new Uint8Array([4, 5, 6]));
      }
      return new Response("unexpected", { status: 500 });
    });

    const audio = await downloadAnswer(plivoLine, { recordingId: callId, hungUp: false });
    assert.equal(audio.size, 3);
    assert.equal(audio.type, "audio/mpeg");
    assert.deepEqual(asked, [metadataUrl, metadataUrl, regionalMp3Url]);
  });

  it("refuses spoofed recording_url from Plivo metadata and falls back safely", async (t) => {
    const plivoLine = {
      ...line,
      provider: "plivo" as const,
      accountId: "MA_TEST_ACCOUNT_01",
    };
    const metadataUrl = `https://api.plivo.com/v1/Account/${plivoLine.accountId}/Recording/${callId}/`;
    const fallbackUrl = `https://media.plivo.com/v1/Account/${plivoLine.accountId}/Recording/${callId}.wav`;
    const asked: string[] = [];

    t.mock.method(globalThis, "fetch", async (url: string) => {
      asked.push(url);
      if (url === metadataUrl) {
        return Response.json({
          recording_url: `https://aps1.media.plivo.com.evil.com/v1/Account/${plivoLine.accountId}/Recording/${callId}.wav`,
        });
      }
      if (url === fallbackUrl) {
        return new Response(new Uint8Array([1, 2]));
      }
      return new Response("unexpected", { status: 500 });
    });

    const audio = await downloadAnswer(plivoLine, callId);
    assert.equal(audio.size, 2);
    assert.equal(audio.type, "audio/wav");
    assert.deepEqual(asked, [metadataUrl, fallbackUrl]);
  });
});

describe("how a call is going", () => {
  const now = Date.parse("2026-12-29T10:30:00Z");
  const turn = (role: TranscriptTurn["role"]): TranscriptTurn => ({
    role,
    text: "x",
    stage: 1,
    turnNumber: 1,
  });
  const step = (transcript: TranscriptTurn[], agoMs = 60_000) =>
    ({
      startedAt: now - agoMs,
      recordingId: `2026-12-29_1600_${callId}`,
      state: { transcript, stage: 1 },
    }) as unknown as PhoneStep;
  const statusOf = (...args: [PhoneStep | null, number | null]) =>
    describePhoneCall(
      callId,
      args[0],
      args[1] === null ? null : { at: now - args[1], status: "completed" },
      now,
    ).status;

  it("follows a call from ringing to finished", () => {
    const greeting = [turn("interviewer")];
    const answered = [...greeting, turn("candidate")];
    assert.equal(statusOf(null, null), "not_found");
    assert.equal(statusOf(step(greeting), null), "calling");
    assert.equal(statusOf(step(answered), null), "talking");
    assert.equal(statusOf(step(answered), 2_000), "talking", "the last answer may be in the works");
    assert.equal(statusOf(step(answered), 20_000), "finished");
    assert.equal(statusOf(step(greeting), 20_000), "no_answer");
  });

  it("marks a call as cut off unless Asha said goodbye", () => {
    const last = step([turn("interviewer"), turn("candidate")]);
    const ended = { at: now - 20_000, status: "completed" };
    assert.equal(describePhoneCall(callId, last, ended, now).cutOff, true);
    assert.equal(
      describePhoneCall(callId, { ...last, isLast: true }, ended, now).cutOff,
      undefined,
    );
  });

  it("gives up on a call whose end was never reported", () => {
    assert.equal(statusOf(step([turn("interviewer")], 25 * 60_000), null), "no_answer");
  });

  it("accepts only random call ids, because they are used in file paths", () => {
    assert.equal(isPhoneCallId(callId), true);
    assert.equal(isPhoneCallId("../other"), false);
    assert.equal(isPhoneCallId(`${callId}/..`), false);
  });

  it("builds clean .mp3 audio proxy URLs with zero query string and validates filenames", () => {
    const fileName = `say-0-${callId}.mp3`;
    const url = phoneAudioUrl(`${line.origin}/`, { callId, key: "secretKey_1" }, fileName);
    assert.equal(
      url,
      `${line.origin}/api/telephony/audio/${callId}/secretKey_1/${fileName}`,
    );
    assert.equal(new URL(url).search, "");
    assert.ok(url.endsWith(".mp3"));

    assert.equal(isPhoneAudioFile(fileName), true);
    assert.equal(isPhoneAudioFile("say-12-abcdef01-2345.MP3"), true);
    assert.equal(isPhoneAudioFile(`../${fileName}`), false);
    assert.equal(isPhoneAudioFile(`${fileName}?token=1`), false);
    assert.equal(isPhoneAudioFile("say-0-abc.wav"), false);
    assert.equal(isPhoneAudioFile("line.json"), false);
    assert.equal(isPhoneAudioFile(null), false);
  });
});
