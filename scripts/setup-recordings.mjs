#!/usr/bin/env node
/**
 * Sets up the storage for call recordings and phone interviews: creates the two private
 * Supabase buckets if they are missing, then proves each one works by saving, playing
 * back and deleting one tiny test file.
 *
 *   node scripts/setup-recordings.mjs
 *
 * Needs SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local. Safe to run again.
 */
import fs from "node:fs";
import path from "node:path";

const BUCKETS = [
  // same as RECORDINGS_BUCKET in src/lib/recordings.ts
  { id: "call-recordings", types: ["audio/*"], test: { ext: "wav", type: "audio/wav" } },
  // same as PHONE_CALLS_BUCKET in src/lib/phone-calls.ts
  {
    id: "phone-calls",
    types: ["application/json", "audio/mpeg"],
    test: { ext: "json", type: "application/json" },
  },
];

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

for (const { id, types, test } of BUCKETS) {
  const existing = buckets.data.find((bucket) => bucket.id === id);
  if (existing?.public) {
    fail(`The "${id}" bucket is public, so anyone with a link could open it. Make it private in the dashboard, then run this again.`);
  }
  if (existing) {
    console.log(`✓ Private bucket "${id}" already exists`);
  } else {
    const created = await storage("POST", "/bucket/", {
      json: {
        id,
        name: id,
        public: false,
        file_size_limit: 2 * 1024 * 1024,
        allowed_mime_types: types,
      },
    });
    if (!created.ok) fail(`Could not create "${id}" (${created.status}): ${created.text}`);
    console.log(`✓ Created private bucket "${id}"`);
  }

  const testFile = `setup-check/${Date.now()}.${test.ext}`;
  const testBody = Buffer.from('"parakh storage check"');

  const saved = await storage("POST", `/object/${id}/${testFile}`, {
    headers: { "Content-Type": test.type, "x-upsert": "true" },
    body: testBody,
  });
  if (!saved.ok) fail(`Could not save a test file in "${id}" (${saved.status}): ${saved.text}`);

  const signed = await storage("POST", `/object/sign/${id}`, {
    json: { expiresIn: 60, paths: [testFile] },
  });
  const link = signed.data?.[0]?.signedURL;
  const opened = link ? await fetch(`${projectUrl}/storage/v1${link}`) : null;
  const isSame = opened?.ok
    ? Buffer.from(await opened.arrayBuffer()).equals(testBody)
    : false;

  const removed = await storage("DELETE", `/object/${id}`, {
    json: { prefixes: [testFile] },
  });
  if (!isSame) fail(`Saved a test file in "${id}" but could not open it again: ${signed.text}`);
  if (!removed.ok) fail(`Could not delete the test file in "${id}" (${removed.status}): ${removed.text}`);
  console.log(`✓ Saved, opened and deleted a test file in "${id}"`);
}
console.log("Recordings and phone interviews are ready. Restart the app if it is running.");
