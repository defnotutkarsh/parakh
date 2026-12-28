/**
 * Call recordings, kept as one clip per spoken turn in a private Supabase Storage
 * bucket. Server only: the secret key used here can read and delete everything in
 * the Supabase project.
 */

export const RECORDINGS_BUCKET = "call-recordings";

/** A 25-second turn is about 0.8 MB, so this only stops oversized uploads. */
export const MAX_CLIP_BYTES = 2 * 1024 * 1024;

const SIGNED_URL_TTL_SEC = 60 * 60;
const STORAGE_TIMEOUT_MS = 15_000;
const INDIA_OFFSET_MS = 5.5 * 60 * 60_000;

const EXTENSION_BY_MIME: Record<string, string> = {
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "audio/ogg": "ogg",
};

const RECORDING_ID_RE =
  /^\d{4}-\d{2}-\d{2}_\d{4}_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CLIP_NAME_RE = /^(\d{2,3})-(asha|candidate)\.[a-z0-9]+$/;

export type ClipRole = "interviewer" | "candidate";

export interface RecordingClip {
  role: ClipRole;
  turnNumber: number;
  url: string;
}

export class RecordingStorageError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "RecordingStorageError";
    this.status = status;
  }
}

export function storageConfig(): { baseUrl: string; secretKey: string } | null {
  const projectUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  // Any other key cannot save audio, and applicants would be told they are recorded
  if (!projectUrl || !secretKey?.startsWith("sb_secret_")) return null;
  return { baseUrl: `${projectUrl}/storage/v1`, secretKey };
}

export function isRecordingConfigured(): boolean {
  return storageConfig() !== null;
}

/**
 * Folder name for one call: India date and time, then the call's random id. The app
 * has no login, so knowing this id is what lets a browser play the call back. The
 * random part makes it impossible to guess.
 */
export function newRecordingId(callId: string, nowMs: number = Date.now()): string {
  const stamp = new Date(nowMs + INDIA_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .replace("T", "_")
    .replace(":", "");
  return `${stamp}_${callId}`;
}

export function isRecordingId(value: unknown): value is string {
  return typeof value === "string" && RECORDING_ID_RE.test(value);
}

/**
 * Numbered in speaking order, so the folder also reads correctly in the Supabase
 * dashboard: 00-asha (greeting), 01-candidate, 02-asha, 03-candidate, ...
 */
export function clipFileName(
  role: ClipRole,
  turnNumber: number,
  extension: string,
): string {
  const order = role === "candidate" ? turnNumber * 2 - 1 : turnNumber * 2;
  const speaker = role === "candidate" ? "candidate" : "asha";
  return `${String(order).padStart(2, "0")}-${speaker}.${extension}`;
}

export function parseClipFileName(
  name: string,
): { role: ClipRole; turnNumber: number } | null {
  const match = CLIP_NAME_RE.exec(name);
  if (!match) return null;
  const order = Number(match[1]);
  return match[2] === "candidate"
    ? { role: "candidate", turnNumber: (order + 1) / 2 }
    : { role: "interviewer", turnNumber: order / 2 };
}

export async function storageFetch(
  path: string,
  init: { method: string; headers?: Record<string, string>; body?: BodyInit },
): Promise<Response> {
  const config = storageConfig();
  if (!config) {
    throw new RecordingStorageError(503, "Call recording is not set up on this server.");
  }
  const res = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: { ...init.headers, apikey: config.secretKey },
    signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new RecordingStorageError(
      res.status,
      `Recording storage answered ${res.status}: ${detail}`,
    );
  }
  return res;
}

export function storageJson(path: string, method: string, body: unknown): Promise<Response> {
  return storageFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function saveClip(
  recordingId: string,
  role: ClipRole,
  turnNumber: number,
  audio: Blob,
): Promise<void> {
  const mimeType = audio.type.split(";")[0].trim().toLowerCase();
  const extension = EXTENSION_BY_MIME[mimeType];
  if (!extension) {
    throw new RecordingStorageError(415, `Cannot store a "${mimeType}" clip.`);
  }
  if (audio.size > MAX_CLIP_BYTES) {
    throw new RecordingStorageError(413, `Clip is too large (${audio.size} bytes).`);
  }
  await storageFetch(
    `/object/${RECORDINGS_BUCKET}/${recordingId}/${clipFileName(role, turnNumber, extension)}`,
    {
      method: "POST",
      // A turn that is sent again after a dropped connection replaces its own clip
      headers: { "Content-Type": mimeType, "x-upsert": "true" },
      body: audio,
    },
  );
}

/**
 * Saves both sides of one turn. Never throws: the call must go on when storage is
 * down, so failures only reach the server log.
 */
export async function saveTurnClips(params: {
  recordingId: string;
  turnNumber: number;
  /** Missing for the greeting and for typed replies. */
  candidateAudio?: Blob;
  ashaAudioBase64: string;
  ashaMimeType: string;
}): Promise<void> {
  const { recordingId, turnNumber } = params;
  const ashaAudio = new Blob([Buffer.from(params.ashaAudioBase64, "base64")], {
    type: params.ashaMimeType,
  });
  const results = await Promise.allSettled([
    ...(params.candidateAudio
      ? [saveClip(recordingId, "candidate", turnNumber, params.candidateAudio)]
      : []),
    saveClip(recordingId, "interviewer", turnNumber, ashaAudio),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error(
        `[recordings] Turn ${turnNumber} was not saved:`,
        result.reason instanceof Error ? result.reason.message : result.reason,
      );
    }
  }
}

async function listClipNames(recordingId: string): Promise<string[]> {
  const res = await storageJson(`/object/list/${RECORDINGS_BUCKET}`, "POST", {
    prefix: recordingId,
    limit: 100,
    sortBy: { column: "name", order: "asc" },
  });
  const files = (await res.json()) as Array<{ name: string }>;
  return files.map((file) => file.name).filter((name) => parseClipFileName(name));
}

/** The clips of one call in speaking order, each with a link that works for an hour. */
export async function loadRecordingClips(recordingId: string): Promise<RecordingClip[]> {
  const names = await listClipNames(recordingId);
  if (names.length === 0) return [];

  const res = await storageJson(`/object/sign/${RECORDINGS_BUCKET}`, "POST", {
    expiresIn: SIGNED_URL_TTL_SEC,
    paths: names.map((name) => `${recordingId}/${name}`),
  });
  const signed = (await res.json()) as Array<{ path: string; signedURL: string | null }>;
  const linkByPath = new Map(signed.map((item) => [item.path, item.signedURL]));
  const baseUrl = storageConfig()?.baseUrl ?? "";

  return names.flatMap((name) => {
    const clip = parseClipFileName(name);
    const link = linkByPath.get(`${recordingId}/${name}`);
    return clip && link ? [{ ...clip, url: `${baseUrl}${link}` }] : [];
  });
}

export async function deleteRecording(recordingId: string): Promise<void> {
  const names = await listClipNames(recordingId);
  if (names.length === 0) return;
  await storageJson(`/object/${RECORDINGS_BUCKET}`, "DELETE", {
    prefixes: names.map((name) => `${recordingId}/${name}`),
  });
}
