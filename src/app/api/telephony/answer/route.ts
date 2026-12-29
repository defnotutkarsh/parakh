/**
 * The phone company calls this during a phone interview: when someone picks up, after
 * each answer, and when the call ends. It answers with what the phone should do next.
 */
import { after } from "next/server";
import { runInterviewStep } from "@/lib/interview-step";
import {
  deleteLockedLine,
  isPhoneCallId,
  loadLockedLine,
  loadPhoneStep,
  savePhoneAudio,
  savePhoneCallEnd,
  savePhoneStep,
  SETTLE_MS,
  type PhoneStep,
} from "@/lib/phone-calls";
import {
  deleteAnswer,
  downloadAnswer,
  hangUpXml,
  listenXml,
  MAX_SILENCES,
  phoneLink,
  readPhoneAnswer,
  SILENCES_PER_REPEAT,
  tryAgainXml,
  unlockPhoneLine,
  type PhoneAnswer,
  type PhoneLine,
} from "@/lib/phone-line";
import { hasSpeech, loadSpeechModel } from "@/lib/phone-speech";
import { saveTurnClips } from "@/lib/recordings";
import { resolvePublicHttpsOrigin } from "@/lib/telephony";
import type { TranscriptTurn } from "@/lib/types";

export const maxDuration = 60;

/** Both phone companies give up on us after 15 seconds and drop the call. */
const REPLY_DEADLINE_MS = 11_000;

interface PhoneCall {
  callId: string;
  key: string;
  line: PhoneLine;
}

const xmlReply = (xml: string) =>
  new Response(xml, {
    headers: { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store" },
  });

function listen(call: PhoneCall, step: number, silences: number, playUrl?: string): Response {
  if (silences >= MAX_SILENCES) return xmlReply(hangUpXml());
  return xmlReply(
    listenXml({
      provider: call.line.provider,
      playUrl,
      answerUrl: phoneLink(call.line.origin, call, { event: "answer", step, silences }),
    }),
  );
}

function say(call: PhoneCall, step: number, { playUrl, isLast }: PhoneStep): Response {
  return isLast ? xmlReply(hangUpXml(playUrl)) : listen(call, step, 0, playUrl);
}

/** Nobody spoke: keep listening, and now and then ask the question again. */
function listenOn(
  call: PhoneCall,
  step: number,
  silences: number,
  current: PhoneStep,
): Response {
  const count = silences + 1;
  const isRepeat = count % SILENCES_PER_REPEAT === 0;
  return listen(call, step, count, isRepeat ? current.playUrl : undefined);
}

/** Turns one recorded answer into Asha's next line. Null when nobody spoke. */
async function handleAnswer(
  call: PhoneCall,
  step: number,
  current: PhoneStep,
  answer: PhoneAnswer,
): Promise<{ next: PhoneStep } | { retryUrl: string } | null> {
  const { callId, line } = call;
  const { state, recordingId } = current;
  const audio = await downloadAnswer(line, answer);
  if (!(await hasSpeech(audio))) {
    after(() => deleteAnswer(line, answer.recordingId));
    return null;
  }
  const reply = await runInterviewStep({
    mode: "turn",
    state,
    apiKey: line.sarvamKey,
    isByok: true,
    recorded: true,
    audioBlob: audio,
    audioFileName: "answer.wav",
    ttsSampleRate: 44100,
  });
  const playUrl = await savePhoneAudio(
    { origin: line.origin, callId, key: call.key },
    reply.emptyAudio ? step : step + 1,
    reply.audioBase64,
  );
  if (reply.emptyAudio) {
    after(() => deleteAnswer(line, answer.recordingId));
    return { retryUrl: playUrl };
  }

  const turnNumber = reply.turnCount;
  const said: TranscriptTurn[] = [
    {
      role: "candidate",
      text: reply.candidateTranscript,
      stage: state.stage,
      turnNumber,
      ...(reply.detectedLanguage ? { languageCode: reply.detectedLanguage } : {}),
    },
  ];
  if (!answer.hungUp) {
    said.push({
      role: "interviewer",
      text: reply.interviewerText,
      stage: reply.stage,
      turnNumber,
    });
  }
  const next = await savePhoneStep(callId, step + 1, {
    ...current,
    state: {
      ...state,
      stage: reply.stage,
      turnCount: turnNumber,
      transcript: [...state.transcript, ...said],
    },
    playUrl,
    isLast: reply.isCallComplete,
  });
  // Another attempt at this step may have won; then its audio is the one to keep
  const isOurs = next.playUrl === playUrl;
  after(async () => {
    if (isOurs) {
      await saveTurnClips({
        recordingId,
        turnNumber,
        candidateAudio: audio,
        ashaAudioBase64: reply.audioBase64,
        ashaMimeType: reply.audioMimeType,
      });
    }
    await deleteAnswer(line, answer.recordingId);
  });
  return { next };
}

async function nextMove(
  call: PhoneCall,
  step: number,
  silences: number,
  form: URLSearchParams,
): Promise<Response> {
  const [current, next] = await Promise.all([
    loadPhoneStep(call.callId, step),
    loadPhoneStep(call.callId, step + 1),
  ]);
  // Either this request is a repeat, or the reply took longer than we could wait
  if (next) return say(call, step + 1, next);
  if (!current) return xmlReply(hangUpXml());

  const answer = readPhoneAnswer(call.line.provider, form);
  if (!answer) return listenOn(call, step, silences, current);

  const work = handleAnswer(call, step, current, answer);
  // Keeps the work alive after we have answered, so the next request finds its result
  after(() => work.catch(() => undefined));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<"too late">((resolve) => {
    timer = setTimeout(() => resolve("too late"), REPLY_DEADLINE_MS);
  });
  try {
    const result = await Promise.race([work, tooLate]);
    if (result === "too late") return listen(call, step, silences);
    if (!result) return listenOn(call, step, silences, current);
    if ("next" in result) return say(call, step + 1, result.next);
    return listen(call, step, silences + SILENCES_PER_REPEAT, result.retryUrl);
  } catch (err) {
    console.error(
      `[phone] Step ${step + 1} failed, asking again:`,
      err instanceof Error ? err.message : err,
    );
    return listen(call, step, silences + SILENCES_PER_REPEAT, current.playUrl);
  } finally {
    clearTimeout(timer);
  }
}

const readCount = (raw: string | null) =>
  raw && /^\d{1,2}$/.test(raw) ? Number(raw) : null;

interface CallbackLink {
  callId: string;
  key: string;
  event: "ask" | "answer" | "ended";
  step: number;
  silences: number;
}

function readLink(url: string): CallbackLink | null {
  const params = new URL(url).searchParams;
  const callId = params.get("call");
  const key = params.get("key");
  const event = params.get("event");
  const step = event === "answer" ? readCount(params.get("step")) : 0;
  const silences = event === "answer" ? readCount(params.get("silences")) : 0;
  if (!isPhoneCallId(callId) || !key || step === null || silences === null) return null;
  if (event !== "ask" && event !== "answer" && event !== "ended") return null;
  return { callId, key, event, step, silences };
}

async function reply(link: CallbackLink, form: URLSearchParams): Promise<Response> {
  const { callId, key, event } = link;
  const locked = await loadLockedLine(callId);
  // Only the links we gave to the phone company hold the key that opens this
  const line = locked ? unlockPhoneLine(locked, key) : null;
  if (!line) return new Response("Unknown call", { status: 403 });
  const call: PhoneCall = { callId, key, line };

  if (event === "ended") {
    await savePhoneCallEnd(callId, form.get("CallStatus") ?? "unknown");
    // The last answer can arrive a moment after this, and still needs the logins
    after(async () => {
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      await deleteLockedLine(callId).catch(console.error);
    });
    return xmlReply(hangUpXml());
  }
  if (event === "ask") {
    // Ready by the time the first answer comes in
    after(() => loadSpeechModel().catch(() => undefined));
    const greeting = await loadPhoneStep(callId, 0);
    return greeting ? say(call, 0, greeting) : xmlReply(hangUpXml());
  }
  return nextMove(call, link.step, link.silences, form);
}

export async function POST(request: Request) {
  const link = readLink(request.url);
  if (!link) return new Response("Bad link", { status: 400 });
  try {
    return await reply(link, new URLSearchParams(await request.text()));
  } catch (err) {
    console.error(
      `[phone] ${link.event} failed for call ${link.callId}:`,
      err instanceof Error ? err.message : err,
    );
    const origin = resolvePublicHttpsOrigin(request);
    if (link.event === "ended" || !origin) return new Response("Try again", { status: 503 });
    // An error reply would end the call. Lands just before a repeat of the question,
    // and always further on, so a lasting problem still ends in hanging up.
    const silences =
      SILENCES_PER_REPEAT * Math.floor((link.silences + 1) / SILENCES_PER_REPEAT) +
      SILENCES_PER_REPEAT - 1;
    if (silences >= MAX_SILENCES) return xmlReply(hangUpXml());
    return xmlReply(
      tryAgainXml(phoneLink(origin, link, { event: "answer", step: link.step, silences })),
    );
  }
}
