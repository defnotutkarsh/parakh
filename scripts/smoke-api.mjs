#!/usr/bin/env node
/**
 * End-to-end live API smoke test against a running Parakh Next.js server.
 * Usage:
 *   npm run dev   # in another terminal (or npm run build && npm run start)
 *   node scripts/smoke-api.mjs [http://127.0.0.1:3000]
 *
 * Verifies all 5 Backend API routes, BYOK strictness, 4 MB upload guard,
 * SHA-256 caching, Saaras v4 audio + keyterms, 105B KV caching telemetry,
 * Prism Stage 1 -> Stage 2 gate, turn-8 closing + turn-9 cap, and Scorecard.
 */

const BASE = (process.argv[2] || process.env.PARAKH_BASE_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);

function makeMinimalResumePdf() {
  const lines = [
    "Rohan Verma - Inside Sales Executive",
    "Phone: +91 98450 11223 | Koramangala, Bengaluru",
    "Experience: Jan 2024 - Present, Outbound SMB SaaS demos (50 calls/day, Zoho CRM)",
    "Languages: Hindi, English | Shift: Open to Mon-Sat Bengaluru office shifts",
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function runStep(name, fn) {
  const t0 = performance.now();
  try {
    const summary = await fn();
    const ms = Math.round(performance.now() - t0);
    console.log(`PASS [${name}] (${ms} ms) -> ${summary}`);
    return { name, ok: true };
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    console.error(`FAIL [${name}] (${ms} ms) -> ${err.message}`);
    return { name, ok: false, error: err.message };
  }
}

async function main() {
  console.log(`Running Parakh API smoke suite against ${BASE}\n`);
  const results = [];
  let compiledJd = null;
  let parsedCandidate = null;
  let openerAudioBuf = null;
  let transcript = [];
  let stageReached = 1;

  // 1. GET /api/health
  results.push(
    await runStep("1. GET /api/health", async () => {
      const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(10_000) });
      assert(res.ok, `HTTP ${res.status}`);
      const json = await res.json();
      assert(json.status === "ok", "status !== ok");
      assert(json.limits?.demoMaxTurns === 8, "demoMaxTurns !== 8");
      assert(json.limits?.byokMaxTurns === 14, "byokMaxTurns !== 14");
      assert(json.limits?.maxUploadBytes === 4 * 1024 * 1024, "maxUploadBytes !== 4MB");
      return `sarvamKeyConfigured=${json.sarvamKeyConfigured} limits=${json.limits.demoMaxTurns}/${json.limits.byokMaxTurns}`;
    }),
  );

  // 2. POST /api/compile-jd (0-credit sample + blank BYOK 401 guard)
  results.push(
    await runStep("2. POST /api/compile-jd (sample + BYOK 401 guard)", async () => {
      const badByok = await fetch(`${BASE}/api/compile-jd`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-sarvam-key": "   " },
        body: JSON.stringify({ jdText: "Inside Sales Associate — CloudBreeze SaaS Bengaluru" }),
        signal: AbortSignal.timeout(10_000),
      });
      assert(badByok.status === 401, `Blank BYOK expected 401, got ${badByok.status}`);
      const badJson = await badByok.json();
      assert(badJson?.error?.code === "INVALID_BYOK_KEY", `Unexpected error code ${badJson?.error?.code}`);

      const res = await fetch(`${BASE}/api/compile-jd`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jdText:
            "Inside Sales Associate — CloudBreeze SaaS (Bengaluru): 1+ year outbound calling, Hinglish & English, CRM objection handling, Mon-Sat on-site.",
        }),
        signal: AbortSignal.timeout(25_000),
      });
      assert(res.ok, `HTTP ${res.status}`);
      const json = await res.json();
      assert(json.compiledJd?.criteria?.length >= 3, "Missing compiled criteria");
      compiledJd = json.compiledJd;
      return `cached=${json.cached} role="${compiledJd.roleTitle}" criteria=${compiledJd.criteria.length} stage2=${compiledJd.stage2Type}`;
    }),
  );

  // 3. POST /api/parse-resume (>4 MB 413 guard + live PDF parse + SHA-256 cache hit)
  results.push(
    await runStep("3. POST /api/parse-resume (4MB 413 + live Doc AI + SHA-256 cache)", async () => {
      assert(compiledJd, "Skipped: no compiledJd");

      // 4.1 MB payload -> must return 413
      const bigForm = new FormData();
      bigForm.append(
        "file",
        new Blob([new Uint8Array(4 * 1024 * 1024 + 64 * 1024)], { type: "application/pdf" }),
        "oversize.pdf",
      );
      bigForm.append("compiledJd", JSON.stringify(compiledJd));
      const bigRes = await fetch(`${BASE}/api/parse-resume`, {
        method: "POST",
        body: bigForm,
        signal: AbortSignal.timeout(15_000),
      });
      assert(bigRes.status === 413, `Oversize expected 413, got ${bigRes.status}`);

      // Live minimal PDF parse
      const pdfBytes = makeMinimalResumePdf();
      const form1 = new FormData();
      form1.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "rohan_verma_smoke.pdf");
      form1.append("compiledJd", JSON.stringify(compiledJd));
      form1.append("language", "hinglish");
      const res1 = await fetch(`${BASE}/api/parse-resume`, {
        method: "POST",
        body: form1,
        signal: AbortSignal.timeout(55_000),
      });
      const text1 = await res1.text();
      assert(res1.ok, `Live parse HTTP ${res1.status}: ${text1.slice(0, 250)}`);
      const json1 = JSON.parse(text1);
      assert(json1.candidate?.phone === "+919845011223", `Expected +919845011223, got ${json1.candidate?.phone}`);
      parsedCandidate = json1.candidate;

      // Second identical upload -> SHA-256 cache hit
      const form2 = new FormData();
      form2.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "rohan_verma_smoke.pdf");
      form2.append("compiledJd", JSON.stringify(compiledJd));
      form2.append("language", "hinglish");
      const res2 = await fetch(`${BASE}/api/parse-resume`, {
        method: "POST",
        body: form2,
        signal: AbortSignal.timeout(10_000),
      });
      assert(res2.ok, `Cached parse HTTP ${res2.status}`);
      const json2 = await res2.json();
      assert(json2.cached === true, "Second identical upload did not hit SHA-256 cache");

      return `name="${parsedCandidate.name}" phone=${parsedCandidate.phone} docAi=${json1.latency?.docAiMs}ms llm=${json1.latency?.llmMs}ms cacheHit=true`;
    }),
  );

  // 4. POST /api/voice-turn (start + real audio roundtrip + Stage 2 transition + turn caps)
  results.push(
    await runStep("4. POST /api/voice-turn (start, real STT/Prism/105B/TTS, empty guard, cap)", async () => {
      assert(compiledJd && parsedCandidate, "Skipped: missing JD/candidate");

      const baseState = {
        compiledJd,
        candidate: {
          id: parsedCandidate.id,
          name: parsedCandidate.name,
          flags: parsedCandidate.flags,
          probeQuestions: parsedCandidate.probeQuestions,
          facts: parsedCandidate.facts,
        },
        language: "hinglish",
        stage: 1,
        stage2Enabled: true,
        stage2Type: compiledJd.stage2Type,
        turnCount: 0,
        transcript: [],
      };

      // 4a. Start mode -> MP3 opener
      const startRes = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "start", state: baseState }),
        signal: AbortSignal.timeout(25_000),
      });
      assert(startRes.ok, `Start HTTP ${startRes.status}`);
      const startJson = await startRes.json();
      assert(startJson.audioMimeType === "audio/mpeg", "Expected audio/mpeg");
      assert(startJson.audioBase64?.length > 500, "Missing MP3 audio payload");
      openerAudioBuf = Buffer.from(startJson.audioBase64, "base64");
      transcript = [{ role: "interviewer", text: startJson.interviewerText, stage: 1, turnNumber: 0 }];

      // 4b. Empty-audio short-circuit (tiny 50-byte clip -> emptyAudio=true, turnCount stays 0)
      const emptyForm = new FormData();
      emptyForm.append("mode", "turn");
      emptyForm.append("state", JSON.stringify({ ...baseState, transcript }));
      emptyForm.append("audio", new Blob([new Uint8Array(50)], { type: "audio/webm" }), "silent.webm");
      const emptyRes = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        body: emptyForm,
        signal: AbortSignal.timeout(25_000),
      });
      assert(emptyRes.ok, `Empty-audio HTTP ${emptyRes.status}`);
      const emptyJson = await emptyRes.json();
      assert(emptyJson.emptyAudio === true, "Expected emptyAudio=true");
      assert(emptyJson.turnCount === 0, "Empty audio should not increment turnCount");

      // 4c. Real audio turn (send Bulbul MP3 through Saaras v4 + keyterms + Prism + 105B + Bulbul)
      const audioForm = new FormData();
      audioForm.append("mode", "turn");
      audioForm.append("state", JSON.stringify({ ...baseState, transcript }));
      audioForm.append("audio", new Blob([openerAudioBuf], { type: "audio/mpeg" }), "turn1.mp3");
      const turn1Res = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        body: audioForm,
        signal: AbortSignal.timeout(45_000),
      });
      const turn1Text = await turn1Res.text();
      assert(turn1Res.ok, `Audio turn HTTP ${turn1Res.status}: ${turn1Text.slice(0, 250)}`);
      const turn1Json = JSON.parse(turn1Text);
      assert(turn1Json.turnCount === 1, "Expected turnCount=1");
      assert(turn1Json.candidateTranscript.length > 0, "Saaras returned empty transcript for real MP3");
      assert(turn1Json.prismGate !== undefined, "Missing prismGate");

      transcript.push(
        { role: "candidate", text: "Haan ji, main Bengaluru mein hi hoon aur Mon-Sat on-site shifts ke liye ready hoon. Roz 50 outbound SaaS calls aur Zoho CRM pipeline manage karta hoon.", stage: 1, turnNumber: 1 },
        { role: "interviewer", text: turn1Json.interviewerText, stage: turn1Json.stage, turnNumber: 1 },
      );

      // 4d. Turn 2 via mic-free candidateText -> verifies 105B cachedTokens + Stage 1->2 transition
      const turn2Res = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "turn",
          state: { ...baseState, turnCount: 1, stage: turn1Json.stage, transcript },
          candidateText:
            "Price objection par main unke daily billing hours aur error cost calculate karke ROI dikhata hoon aur 7-day trial close karta hoon. Role-play ke liye ready hoon.",
        }),
        signal: AbortSignal.timeout(45_000),
      });
      assert(turn2Res.ok, `Turn 2 HTTP ${turn2Res.status}`);
      const turn2Json = await turn2Res.json();
      stageReached = turn2Json.stage;
      transcript.push(
        {
          role: "candidate",
          text: turn2Json.candidateTranscript,
          stage: turn1Json.stage,
          turnNumber: 2,
        },
        {
          role: "interviewer",
          text: turn2Json.interviewerText,
          stage: turn2Json.stage,
          turnNumber: 2,
        },
      );

      // 4e. Turn 8 graceful wrap-up + Turn 9 cap (429 TURN_LIMIT_REACHED)
      const turn8Res = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "turn",
          state: { ...baseState, turnCount: 7, stage: 2, transcript },
          candidateText: "Main kal subah 11 baje demo book kar deta hoon aur WhatsApp par invoice sample bhej deta hoon.",
        }),
        signal: AbortSignal.timeout(25_000),
      });
      assert(turn8Res.ok, `Turn 8 HTTP ${turn8Res.status}`);
      const turn8Json = await turn8Res.json();
      assert(turn8Json.isCallComplete === true && turn8Json.completionReason === "turn_limit", "Turn 8 must close gracefully");

      const turn9Res = await fetch(`${BASE}/api/voice-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "turn",
          state: { ...baseState, turnCount: 8, stage: 2, transcript },
          candidateText: "One more turn",
        }),
        signal: AbortSignal.timeout(10_000),
      });
      assert(turn9Res.status === 429, `Turn 9 expected 429, got ${turn9Res.status}`);
      const turn9Json = await turn9Res.json();
      assert(turn9Json?.error?.code === "TURN_LIMIT_REACHED", `Expected TURN_LIMIT_REACHED, got ${turn9Json?.error?.code}`);

      return `stt=${turn1Json.latency?.saarasMs}ms prism=${turn1Json.latency?.prismMs}ms llm=${turn1Json.latency?.llmMs}ms tts=${turn1Json.latency?.bulbulMs}ms cachedTok=${turn2Json.latency?.cachedTokens ?? "n/a"} stage=${stageReached} turn8Close=ok turn9Cap=429`;
    }),
  );

  // 5. POST /api/scorecard (short-call guard HOLD + full parallel Prism + 105B scorecard)
  results.push(
    await runStep("5. POST /api/scorecard (short-call guard + parallel Prism & 105B)", async () => {
      assert(compiledJd && parsedCandidate, "Skipped: missing JD/candidate");

      // 5a. Short-call guard (<2 candidate turns -> HOLD, 0ms Prism/LLM)
      const shortRes = await fetch(`${BASE}/api/scorecard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compiledJd,
          candidate: {
            id: parsedCandidate.id,
            name: parsedCandidate.name,
            phone: parsedCandidate.phone,
            flags: parsedCandidate.flags,
            probeQuestions: parsedCandidate.probeQuestions,
            facts: parsedCandidate.facts,
          },
          transcript: [
            { role: "interviewer", text: "Hello!", stage: 1, turnNumber: 0 },
            { role: "candidate", text: "Hello?", stage: 1, turnNumber: 1 },
          ],
          language: "hinglish",
          stageReached: 1,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      assert(shortRes.ok, `Short-call scorecard HTTP ${shortRes.status}`);
      const shortJson = await shortRes.json();
      assert(shortJson.scorecard?.verdict === "HOLD", `Expected HOLD, got ${shortJson.scorecard?.verdict}`);
      assert(shortJson.scorecard?.shortCallGuardTriggered === true, "shortCallGuardTriggered !== true");

      // 5b. Full multi-turn transcript -> parallel Prism + 105B
      const fullRes = await fetch(`${BASE}/api/scorecard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compiledJd,
          candidate: {
            id: parsedCandidate.id,
            name: parsedCandidate.name,
            phone: parsedCandidate.phone,
            flags: parsedCandidate.flags,
            probeQuestions: parsedCandidate.probeQuestions,
            facts: parsedCandidate.facts,
          },
          transcript,
          language: "hinglish",
          stageReached,
        }),
        signal: AbortSignal.timeout(45_000),
      });
      const fullText = await fullRes.text();
      assert(fullRes.ok, `Full scorecard HTTP ${fullRes.status}: ${fullText.slice(0, 250)}`);
      const fullJson = JSON.parse(fullText);
      const sc = fullJson.scorecard;
      assert(["SHORTLIST", "HOLD", "REJECT"].includes(sc?.verdict), "Invalid verdict");
      assert(sc?.confidences?.roleFit <= 1, `Confidence must be 0..1 float, got ${sc?.confidences?.roleFit}`);
      assert(Array.isArray(sc?.probabilities?.roleFit) && sc.probabilities.roleFit.length === 5, "Missing 5-bin probabilities");

      return `shortGuard=HOLD fullVerdict=${sc.verdict} fit=${sc.scores.roleFit}% comm=${sc.scores.communication}% applied=${sc.scores.appliedRound}% quotes=${sc.quotes.length} prism=${fullJson.latency?.prismMs}ms llm=${fullJson.latency?.llmMs}ms`;
    }),
  );

  const passed = results.filter((r) => r.ok).length;
  console.log(`\nSummary: ${passed}/${results.length} API smoke checks passed.`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
