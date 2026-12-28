import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

type RecordingsModule = typeof import("../src/lib/recordings");
const {
  MAX_CLIP_BYTES,
  RECORDINGS_BUCKET,
  clipFileName,
  deleteRecording,
  isRecordingConfigured,
  isRecordingId,
  loadRecordingClips,
  newRecordingId,
  parseClipFileName,
  saveTurnClips,
} = (await import(new URL("../src/lib/recordings.ts", import.meta.url).href)) as RecordingsModule;

const CALL_ID = "3f2b8c1e-5a4d-4e6f-8a7b-9c0d1e2f3a4b";
const OTHER_CALL_ID = "00000000-5a4d-4e6f-8a7b-9c0d1e2f3a4b";
const NOW = Date.UTC(2026, 11, 29, 20, 5); // 01:35 the next morning in India
const SECRET = "sb_secret_test";
const realFetch = globalThis.fetch;

/** Files by path, answering the five Storage endpoints the way Supabase documents them. */
let files: Map<string, { type: string; bytes: number }>;
let failUploadsOf: string | null;

async function fakeStorage(input: unknown, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input)).pathname.replace("/storage/v1", "");
  const headers = new Headers(init?.headers);
  assert.equal(headers.get("apikey"), SECRET);
  const objects = `/object/${RECORDINGS_BUCKET}`;

  if (path === `/object/list/${RECORDINGS_BUCKET}`) {
    const { prefix } = JSON.parse(String(init?.body));
    const names = [...files.keys()].filter((f) => f.startsWith(`${prefix}/`)).sort();
    return Response.json(names.map((f) => ({ name: f.slice(prefix.length + 1) })));
  }
  if (path === `/object/sign/${RECORDINGS_BUCKET}`) {
    const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
    return Response.json(
      paths.map((p) => ({ path: p, error: null, signedURL: `/object/sign/b/${p}?token=t` })),
    );
  }
  if (path === objects && init?.method === "DELETE") {
    const { prefixes } = JSON.parse(String(init.body)) as { prefixes: string[] };
    prefixes.forEach((p) => files.delete(p));
    return Response.json([]);
  }
  if (path.startsWith(`${objects}/`) && init?.method === "POST") {
    const file = path.slice(objects.length + 1);
    if (failUploadsOf && file.includes(failUploadsOf)) {
      return new Response("storage is down", { status: 500 });
    }
    assert.equal(headers.get("x-upsert"), "true");
    files.set(file, {
      type: headers.get("content-type") ?? "",
      bytes: (init.body as Blob).size,
    });
    return Response.json({ Key: file });
  }
  throw new Error(`Unexpected request: ${init?.method} ${path}`);
}

const wav = (bytes = 3) => new Blob([new Uint8Array(bytes)], { type: "audio/wav" });
const saveTurn = (recordingId: string, turnNumber: number, candidateAudio?: Blob) =>
  saveTurnClips({
    recordingId,
    turnNumber,
    candidateAudio,
    ashaAudioBase64: Buffer.from("asha").toString("base64"),
    ashaMimeType: "audio/mpeg",
  });

describe("call recordings", () => {
  const recordingId = newRecordingId(CALL_ID, NOW);
  const logged = mock.method(console, "error", () => {});

  beforeEach(() => {
    process.env.SUPABASE_URL = "https://demo.supabase.co/";
    process.env.SUPABASE_SECRET_KEY = SECRET;
    files = new Map();
    failUploadsOf = null;
    logged.mock.resetCalls();
    globalThis.fetch = fakeStorage as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
  });

  it("is off unless the project address and a secret key are both set", () => {
    assert.equal(isRecordingConfigured(), true);
    for (const wrongKey of [" ", "sb_publishable_test"]) {
      process.env.SUPABASE_SECRET_KEY = wrongKey;
      assert.equal(isRecordingConfigured(), false, wrongKey);
    }
  });

  it("names folders by India time and accepts nothing that could reach other files", () => {
    assert.equal(recordingId, `2026-12-30_0135_${CALL_ID}`);
    assert.equal(isRecordingId(recordingId), true);
    for (const bad of ["", null, CALL_ID, "..", `${recordingId}/..`, `../${recordingId}`, "2026-12-30_0135_"]) {
      assert.equal(isRecordingId(bad), false, String(bad));
    }
  });

  it("names clips in speaking order and reads the names back", () => {
    const spoken = [
      ["interviewer", 0],
      ["candidate", 1],
      ["interviewer", 1],
      ["candidate", 14],
      ["interviewer", 14],
    ] as const;
    const names = spoken.map(([role, turn]) => clipFileName(role, turn, "wav"));
    assert.deepEqual(names, [...names].sort());
    assert.deepEqual(names.map(parseClipFileName), spoken.map(([role, turnNumber]) => ({ role, turnNumber })));
    assert.equal(parseClipFileName(".emptyFolderPlaceholder"), null);
  });

  it("saves both voices and plays them back in order with temporary links", async () => {
    await saveTurn(recordingId, 0);
    await saveTurn(recordingId, 1, wav());
    await saveTurn(recordingId, 2); // typed reply: no candidate audio
    await saveTurn(newRecordingId(OTHER_CALL_ID, NOW), 0);

    const clips = await loadRecordingClips(recordingId);
    assert.deepEqual(
      clips.map((c) => [c.role, c.turnNumber]),
      [["interviewer", 0], ["candidate", 1], ["interviewer", 1], ["interviewer", 2]],
    );
    assert.equal(
      clips[1].url,
      `https://demo.supabase.co/storage/v1/object/sign/b/${recordingId}/01-candidate.wav?token=t`,
    );
    assert.equal(files.get(`${recordingId}/01-candidate.wav`)?.type, "audio/wav");
    assert.equal(files.get(`${recordingId}/02-asha.mp3`)?.type, "audio/mpeg");
  });

  it("never breaks the call: a failed clip is logged and the other one is kept", async () => {
    failUploadsOf = "candidate";
    await saveTurn(recordingId, 1, wav());
    assert.deepEqual([...files.keys()], [`${recordingId}/02-asha.mp3`]);
    assert.equal(logged.mock.callCount(), 1);
  });

  it("refuses files that are not audio, and oversized ones", async () => {
    await saveTurn(recordingId, 1, new Blob(["<script>"], { type: "text/html" }));
    await saveTurn(recordingId, 2, wav(MAX_CLIP_BYTES + 1));
    assert.deepEqual([...files.keys()].filter((f) => f.includes("candidate")), []);
    assert.equal(logged.mock.callCount(), 2);
  });

  it("deletes one call and leaves the others", async () => {
    const other = newRecordingId(OTHER_CALL_ID, NOW);
    await saveTurn(recordingId, 1, wav());
    await saveTurn(other, 0);
    await deleteRecording(recordingId);
    assert.deepEqual([...files.keys()], [`${other}/00-asha.mp3`]);
    assert.deepEqual(await loadRecordingClips(recordingId), []);
  });
});
