#!/usr/bin/env node
/**
 * Day 1 Smoke Test: Verifies all 5 Sarvam AI REST APIs live with timing telemetry.
 *  1. Sarvam 105B (POST /v2/chat/completions)
 *  2. Sarvam Prism (POST /v2/systemone)
 *  3. Bulbul v4 Flash TTS (POST /text-to-speech) -> also saves real WAV for Remotion teaser
 *  4. Saaras v4 STT (POST /speech-to-text, mode=codemix) -> transcribes the WAV from #3
 *  5. Sarvam Document AI (POST /doc-ai/v1/job/parse -> poll status -> results)
 */

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.sarvam.ai";

function loadApiKey() {
  if (process.env.SARVAM_API_KEY) return process.env.SARVAM_API_KEY.trim();
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    const m = raw.match(/^SARVAM_API_KEY=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("SARVAM_API_KEY not found in env or .env.local");
}

function makeMinimalResumePdf() {
  const lines = [
    "Aarav Sharma - Inside Sales Associate",
    "Phone: +91 98765 43210 | Bengaluru, India",
    "Experience: 2 years outbound SaaS demos & escalation handling (2024 - Present)",
    "Languages: Hinglish, Hindi, English | Tools: CRM, Excel",
  ];
  const contentStream = [
    "BT",
    "/F1 12 Tf",
    "50 750 Td",
    "18 TL",
    ...lines.map((l, i) => `${i === 0 ? "" : "T* "}(${l.replace(/[()\\]/g, "\\$&")}) Tj`),
    "ET",
  ].join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "utf8")} >>\nstream\n${contentStream}\nendstream\nendobj`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj + "\n";
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function timed(name, fn) {
  const t0 = performance.now();
  try {
    const out = await fn();
    const ms = Math.round(performance.now() - t0);
    console.log(`PASS [${name}] (${ms} ms) -> ${out.summary}`);
    return { name, ok: true, ms, ...out };
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    console.error(`FAIL [${name}] (${ms} ms) -> ${err.message}`);
    return { name, ok: false, ms, error: err.message };
  }
}

async function main() {
  const apiKey = loadApiKey();
  const authHeaders = { "api-subscription-key": apiKey };
  const results = [];

  // 1. Sarvam 105B Chat Completions
  results.push(
    await timed("1. Sarvam 105B", async () => {
      const res = await fetch(`${BASE}/v2/chat/completions`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.2,
          max_tokens: 80,
          messages: [
            { role: "system", content: "You are Parakh, a concise Hinglish hiring screener. Reply in one short sentence." },
            { role: "user", content: "Hi, main Aarav bol raha hoon, interview ke liye ready hoon." },
          ],
        }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text);
      const reply = data.choices?.[0]?.message?.content?.trim() || "(empty)";
      return { summary: reply.slice(0, 110), data };
    }),
  );

  // 2. Sarvam Prism (44ms System 1 Decision API)
  results.push(
    await timed("2. Sarvam Prism", async () => {
      const res = await fetch(`${BASE}/v2/systemone`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "sarvam-prism",
          state:
            "Stage 1 Resume Screening complete: candidate confirmed 2 years inside sales, 40+ daily calls, Bengaluru relocation ready, and fluent Hinglish.",
          questions: {
            ready_for_roleplay: {
              type: "noul",
              instructions: "Have all resume verification basics been covered so we can transition to Stage 2 live role-play?",
            },
            stage_route: {
              type: "choice",
              instructions: "Choose the next interview action.",
              criteria: {
                probe_more: "Need more resume clarification",
                start_roleplay: "Move to Stage 2 applied role-play",
                wrap_up: "End screening call",
              },
            },
            role_fit: {
              type: "score",
              instructions: "Rate candidate fit so far.",
              criteria: ["poor", "weak", "moderate", "strong", "exceptional"],
            },
          },
        }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text);
      return { summary: JSON.stringify(data.answers ?? data).slice(0, 140), data };
    }),
  );

  // 3. Bulbul v4 Flash TTS
  let wavBuffer = null;
  results.push(
    await timed("3. Bulbul v4-flash", async () => {
      const introText =
        "Namaste! Main Parakh hoon, Sarvam AI hiring screener. Aapke resume ke hisaab se, chaliye do minute ka quick screening call shuru karte hain.";
      const res = await fetch(`${BASE}/text-to-speech`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "bulbul:v4-flash",
          text: introText,
          target_language_code: "hi-IN",
          speaker: "kavya_hi_conversational",
        }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text);
      const b64 = data.audios?.[0];
      if (!b64) throw new Error(`No audio in response: ${text.slice(0, 200)}`);
      wavBuffer = Buffer.from(b64, "base64");

      const outDir = path.resolve(process.cwd(), "public", "audio");
      fs.mkdirSync(outDir, { recursive: true });
      const localOut = path.join(outDir, "parakh-intro-smoke.wav");
      fs.writeFileSync(localOut, wavBuffer);

      const videoPublic = path.resolve(process.cwd(), "video", "public");
      if (fs.existsSync(videoPublic)) {
        fs.writeFileSync(path.join(videoPublic, "parakh-intro.wav"), wavBuffer);
      }
      return { summary: `saved ${wavBuffer.length} bytes WAV -> ${localOut}` };
    }),
  );

  // 4. Saaras v4 STT (codemix) using real WAV from #3
  results.push(
    await timed("4. Saaras v4 STT", async () => {
      if (!wavBuffer) throw new Error("Skipped because Bulbul TTS failed");
      const form = new FormData();
      form.append("file", new Blob([wavBuffer], { type: "audio/wav" }), "parakh-intro.wav");
      form.append("model", "saaras:v4");
      form.append("mode", "codemix");

      const res = await fetch(`${BASE}/speech-to-text`, {
        method: "POST",
        headers: authHeaders,
        body: form,
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text);
      return { summary: `lang=${data.language_code ?? "?"} | "${(data.transcript ?? "").slice(0, 100)}"`, data };
    }),
  );

  // 5. Sarvam Document AI (Parse minimal synthetic resume PDF)
  results.push(
    await timed("5. Sarvam Doc AI", async () => {
      const pdfBytes = makeMinimalResumePdf();
      const form = new FormData();
      form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "sample-resume.pdf");
      form.append("language", "en-IN");
      form.append("output_format", "md");

      const createRes = await fetch(`${BASE}/doc-ai/v1/job/parse`, {
        method: "POST",
        headers: authHeaders,
        body: form,
      });
      const createText = await createRes.text();
      if (!createRes.ok) throw new Error(`Create HTTP ${createRes.status}: ${createText.slice(0, 300)}`);
      const created = JSON.parse(createText);
      const jobId = created.job_id || created.id;
      if (!jobId) throw new Error(`No job_id in create response: ${createText.slice(0, 200)}`);

      let status = created.status || "pending";
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const stRes = await fetch(`${BASE}/doc-ai/v1/job/${jobId}/status`, { headers: authHeaders });
        const stText = await stRes.text();
        if (!stRes.ok) throw new Error(`Status HTTP ${stRes.status}: ${stText.slice(0, 200)}`);
        const st = JSON.parse(stText);
        status = (st.status || st.job_state || "").toLowerCase();
        if (["completed", "succeeded", "done", "partially_completed"].includes(status)) break;
        if (["failed", "error"].includes(status)) throw new Error(`Doc AI job failed: ${stText.slice(0, 200)}`);
      }

      const resRes = await fetch(`${BASE}/doc-ai/v1/job/${jobId}/results`, { headers: authHeaders });
      const resText = await resRes.text();
      if (!resRes.ok) throw new Error(`Results HTTP ${resRes.status}: ${resText.slice(0, 200)}`);
      return { summary: `job=${jobId} status=${status} len=${resText.length} sample=${resText.slice(0, 120)}` };
    }),
  );

  const passed = results.filter((r) => r.ok).length;
  console.log(`\nSummary: ${passed}/${results.length} Sarvam APIs passed.`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
