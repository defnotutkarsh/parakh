#!/usr/bin/env node
/**
 * Sets up call recordings: creates the private Supabase bucket if it is missing, then
 * proves it works by saving, playing back and deleting one tiny test clip.
 *
 *   node scripts/setup-recordings.mjs
 *
 * Needs SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local. Safe to run again.
 */
import fs from "node:fs";
import path from "node:path";

const BUCKET = "call-recordings"; // same as RECORDINGS_BUCKET in src/lib/recordings.ts

function readSetting(name) {
  if (process.env[name]) return process.env[name].trim();
  const envPath = path.resolve(process.cwd(), ".env.local");
  const raw = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const match = raw.match(new RegExp(`^${name}=(.+)$`, "m"));
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const projectUrl = readSetting("SUPABASE_URL").replace(/\/+$/, "");
const secretKey = readSetting("SUPABASE_SECRET_KEY");
if (!projectUrl || !secretKey) {
  fail("Add SUPABASE_URL and SUPABASE_SECRET_KEY to .env.local first.");
}
if (!secretKey.startsWith("sb_secret_")) {
  fail("SUPABASE_SECRET_KEY must be the secret key, which starts with sb_secret_ (Settings > API Keys).");
}

async function storage(method, route, { json, body, headers } = {}) {
  let res;
  try {
    res = await fetch(`${projectUrl}/storage/v1${route}`, {
      method,
      headers: {
        apikey: secretKey,
        ...(json ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: json ? JSON.stringify(json) : body,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    fail(`Could not reach ${projectUrl}. Check SUPABASE_URL, and that the project is not paused. (${err.message})`);
  }
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Not JSON: the raw text is shown on failure
  }
  return { ok: res.ok, status: res.status, data, text: text.slice(0, 300) };
}

const buckets = await storage("GET", "/bucket/");
if (!buckets.ok) {
  fail(`Supabase refused the key (${buckets.status}): ${buckets.text}`);
}
const existing = buckets.data.find((bucket) => bucket.id === BUCKET);
if (existing?.public) {
  fail(`The "${BUCKET}" bucket is public, so anyone with a link could listen. Make it private in the dashboard, then run this again.`);
}
if (existing) {
  console.log(`✓ Private bucket "${BUCKET}" already exists`);
} else {
  const created = await storage("POST", "/bucket/", {
    json: {
      id: BUCKET,
      name: BUCKET,
      public: false,
      file_size_limit: 2 * 1024 * 1024,
      allowed_mime_types: ["audio/*"],
    },
  });
  if (!created.ok) fail(`Could not create the bucket (${created.status}): ${created.text}`);
  console.log(`✓ Created private bucket "${BUCKET}"`);
}

const testFile = `setup-check/${Date.now()}.wav`;
const testClip = Buffer.from("parakh recording check");

const saved = await storage("POST", `/object/${BUCKET}/${testFile}`, {
  headers: { "Content-Type": "audio/wav", "x-upsert": "true" },
  body: testClip,
});
if (!saved.ok) fail(`Could not save a test clip (${saved.status}): ${saved.text}`);

const signed = await storage("POST", `/object/sign/${BUCKET}`, {
  json: { expiresIn: 60, paths: [testFile] },
});
const link = signed.data?.[0]?.signedURL;
const played = link ? await fetch(`${projectUrl}/storage/v1${link}`) : null;
const playedBack = played?.ok
  ? Buffer.from(await played.arrayBuffer()).equals(testClip)
  : false;

const removed = await storage("DELETE", `/object/${BUCKET}`, {
  json: { prefixes: [testFile] },
});
if (!playedBack) fail(`Saved a test clip but could not play it back: ${signed.text}`);
if (!removed.ok) fail(`Could not delete the test clip (${removed.status}): ${removed.text}`);
console.log("✓ Saved, played back and deleted a test clip");
console.log("Recording is ready. Restart the app if it is running.");
