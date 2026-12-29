/**
 * What a phone interview has to remember between two requests, kept in a private
 * Supabase Storage bucket. One folder per call:
 *
 *   line.json     the recruiter's logins, locked (see phone-line.ts)
 *   step-000.json the interview so far, after Asha's 1st line, 2nd line, ...
 *   say-*.mp3     the audio of those lines
 *   ended.json    written when the call is over
 *
 * line.json goes away when the call ends, the rest once the browser has the answers.
 * Nothing is ever overwritten. The phone company may send the same request twice, and
 * the second one then finds the finished step instead of asking the next question.
 */
import { randomUUID } from "node:crypto";
import {
  RecordingStorageError,
  storageConfig,
  storageFetch,
  storageJson,
} from "@/lib/recordings";
import { CALL_LIMIT_SEC } from "@/lib/telephony";
import type { PhoneCallResult, VoiceTurnSessionState } from "@/lib/types";

export const PHONE_CALLS_BUCKET = "phone-calls";

/** The last answer may still be in the works when the caller hangs up. */
export const SETTLE_MS = 15_000;
/** If we never hear that a call ended, it surely has by now. */
const GIVE_UP_MS = (CALL_LIMIT_SEC + 5 * 60) * 1000;

const CALL_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const PHONE_AUDIO_FILE_RE = /^say-\d+-[0-9a-f-]+\.mp3$/i;

export function isPhoneCallId(value: unknown): value is string {
  return typeof value === "string" && CALL_ID_RE.test(value);
}

export function isPhoneAudioFile(value: unknown): value is string {
  return typeof value === "string" && PHONE_AUDIO_FILE_RE.test(value);
}

/** Clean .mp3 proxy URL with zero query string so telephony players accept it directly. */
export function phoneAudioUrl(
  origin: string,
  call: { callId: string; key: string },
  fileName: string,
): string {
  return `${origin.replace(/\/+$/, "")}/api/telephony/audio/${call.callId}/${call.key}/${fileName}`;
}

export interface PhoneStep {
  startedAt: number;
  /** Folder of the saved audio in the recordings bucket. */
  recordingId: string;
  /** Includes everything said so far. */
  state: VoiceTurnSessionState;
  playUrl: string;
  /** Asha said goodbye. If a call ends without this, it was cut off. */
  isLast: boolean;
}

export interface PhoneCallEnd {
  at: number;
  status: string;
}

const stepName = (step: number) => `step-${String(step).padStart(3, "0")}.json`;
const STEP_RE = /^step-(\d{3})\.json$/;

/** Storage reports both of these with status 400, so the words have to decide. */
const isMissing = (err: unknown) =>
  err instanceof RecordingStorageError &&
  (err.status === 404 || /not.?found/i.test(err.message));
const isDuplicate = (err: unknown) =>
  err instanceof RecordingStorageError &&
  (err.status === 409 || /duplicate|already exists/i.test(err.message));

async function save(path: string, type: string, body: BodyInit): Promise<boolean> {
  try {
    await storageFetch(`/object/${PHONE_CALLS_BUCKET}/${path}`, {
      method: "POST",
      headers: { "Content-Type": type, "x-upsert": "false" },
      body,
    });
    return true;
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
}

async function load<T>(path: string): Promise<T | null> {
  try {
    const res = await storageFetch(`/object/${PHONE_CALLS_BUCKET}/${path}`, { method: "GET" });
    return (await res.json()) as T;
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

async function listNames(callId: string): Promise<string[]> {
  const res = await storageJson(`/object/list/${PHONE_CALLS_BUCKET}`, "POST", {
    prefix: callId,
    limit: 200,
  });
  return ((await res.json()) as Array<{ name: string }>).map((file) => file.name);
}

let bucketSeen = false;

/** Phone interviews need Supabase and the bucket that setup-recordings.mjs creates. */
export async function isPhoneStorageReady(): Promise<boolean> {
  if (!storageConfig()) return false;
  if (bucketSeen) return true;
  try {
    await storageFetch(`/bucket/${PHONE_CALLS_BUCKET}`, { method: "GET" });
    bucketSeen = true;
    return true;
  } catch (err) {
    if (isMissing(err)) return false;
    throw err;
  }
}

/** False when this call id was used before, so the same call is never dialled twice. */
export function saveLockedLine(callId: string, locked: string): Promise<boolean> {
  return save(`${callId}/line.json`, "application/json", JSON.stringify({ locked }));
}

export async function loadLockedLine(callId: string): Promise<string | null> {
  return (await load<{ locked: string }>(`${callId}/line.json`))?.locked ?? null;
}

/** Stores one of Asha's lines and returns a clean .mp3 link the phone company can play. */
export async function savePhoneAudio(
  call: { origin: string; callId: string; key: string },
  step: number,
  audioBase64: string,
): Promise<string> {
  // The random part keeps two attempts at one step from mixing up text and audio
  const fileName = `say-${step}-${randomUUID()}.mp3`;
  await save(`${call.callId}/${fileName}`, "audio/mpeg", Buffer.from(audioBase64, "base64"));
  return phoneAudioUrl(call.origin, call, fileName);
}

/** Returns the step that counts: this one, or the one that got there first. */
export async function savePhoneStep(
  callId: string,
  step: number,
  value: PhoneStep,
): Promise<PhoneStep> {
  const path = `${callId}/${stepName(step)}`;
  const isFirst = await save(path, "application/json", JSON.stringify(value));
  return isFirst ? value : ((await load<PhoneStep>(path)) ?? value);
}

export function loadPhoneStep(callId: string, step: number): Promise<PhoneStep | null> {
  return load<PhoneStep>(`${callId}/${stepName(step)}`);
}

export async function savePhoneCallEnd(callId: string, status: string): Promise<void> {
  const end: PhoneCallEnd = { at: Date.now(), status };
  await save(`${callId}/ended.json`, "application/json", JSON.stringify(end));
}

export function describePhoneCall(
  callId: string,
  step: PhoneStep | null,
  end: PhoneCallEnd | null,
  nowMs: number,
): PhoneCallResult {
  if (!step) return { callId, status: "not_found" };
  const { transcript, stage } = step.state;
  const hasAnswers = transcript.some((turn) => turn.role === "candidate");
  const isOver = end
    ? nowMs - end.at >= SETTLE_MS
    : nowMs - step.startedAt >= GIVE_UP_MS;
  if (!isOver) return { callId, status: hasAnswers ? "talking" : "calling" };
  if (!hasAnswers) return { callId, status: "no_answer" };
  return {
    callId,
    status: "finished",
    transcript,
    stageReached: stage,
    recordingId: step.recordingId,
    ...(step.isLast ? {} : { cutOff: true }),
  };
}

export async function loadPhoneResult(callId: string): Promise<PhoneCallResult> {
  const names = await listNames(callId);
  const lastStep = names.reduce(
    (max, name) => Math.max(max, Number(STEP_RE.exec(name)?.[1] ?? -1)),
    -1,
  );
  const [step, end] = await Promise.all([
    lastStep >= 0 ? loadPhoneStep(callId, lastStep) : null,
    names.includes("ended.json") ? load<PhoneCallEnd>(`${callId}/ended.json`) : null,
  ]);
  return describePhoneCall(callId, step, end, Date.now());
}

/** The logins are only needed during the call, so they don't wait to be collected. */
export async function deleteLockedLine(callId: string): Promise<void> {
  await storageJson(`/object/${PHONE_CALLS_BUCKET}`, "DELETE", {
    prefixes: [`${callId}/line.json`],
  });
}

/** Removes the working files. The saved audio in the recordings bucket stays. */
export async function deletePhoneCall(callId: string): Promise<void> {
  const names = await listNames(callId);
  if (names.length === 0) return;
  await storageJson(`/object/${PHONE_CALLS_BUCKET}`, "DELETE", {
    prefixes: names.map((name) => `${callId}/${name}`),
  });
}
