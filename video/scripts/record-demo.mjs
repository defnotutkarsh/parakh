/**
 * Records the real app for the demo video, in a headless browser.
 *
 *   node scripts/record-demo.mjs call      a full voice interview with the sample applicant
 *   node scripts/record-demo.mjs resume    adding a resume and watching it being read
 *   SITE=http://localhost:3000 node scripts/record-demo.mjs phone
 *                                          connecting Plivo and ringing a list. Nobody is rung: the
 *                                          login is made up and every ring request is answered here.
 *
 * The applicant's voice goes into the app's microphone, so listening, turn-taking, replies and
 * scoring are all the live site doing its job. Writes frames and events to out/demo-raw/<name>/.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [name = "call"] = process.argv.slice(2);
const SITE = process.env.SITE ?? "https://parakh-voice.vercel.app";
const SCALE = Number(process.env.SCALE ?? 1.5);
const out = resolve("out/demo-raw", name);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "frames"), { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shellDir = "node_modules/.remotion/chrome-headless-shell";
const binary = readdirSync(shellDir, { recursive: true }).find((f) => f.endsWith("/chrome-headless-shell"));
const profile = mkdtempSync(join(tmpdir(), "parakh-demo-"));
const chrome = spawn(join(shellDir, binary), [
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--window-size=1600,900", `--force-device-scale-factor=${SCALE}`,
  "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--hide-scrollbars", "--lang=en-US", "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, fail) => {
  let log = "";
  chrome.stderr.on("data", (d) => { log += d; const m = log.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
  chrome.on("exit", () => fail(new Error(log.slice(-800))));
});
const port = new URL(wsUrl).port;
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));

let id = 0;
const waiting = new Map();
const frames = [];
let recording = false;
const send = (method, params = {}) => new Promise((ok, fail) => {
  id += 1;
  waiting.set(id, { ok, fail });
  ws.send(JSON.stringify({ id, method, params }));
});
ws.addEventListener("message", ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w.fail(new Error(m.error.message)); else w.ok(m.result);
  } else if (m.method === "Page.screencastFrame") {
    send("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {});
    if (!recording) return;
    const file = `f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(out, "frames", file), Buffer.from(m.params.data, "base64"));
    frames.push([file, Math.round(m.params.metadata.timestamp * 1000)]);
  } else if (m.method === "Fetch.requestPaused") {
    answer(m.params).catch((error) => console.log("intercept:", error.message));
  } else if (m.method === "Runtime.exceptionThrown") {
    console.log("page error:", m.params.exceptionDetails.text);
  }
});
const run = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (expression, ms, what) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await run(expression)) return;
  throw new Error(`Waited ${ms / 1000}s for: ${what}\n${(await run("document.body.innerText")).slice(0, 1500)}`);
};
// ---------- a phone company that never rings anyone, for the "phone" recording ----------

const rung = new Map(); // call id -> the number that was "rung"
let firstRing = 0;
const LINE_UP = ["+919711445566", "+919876543210", "+919820112233"]; // Vikram first, then the others
let phoneTranscript = [];
const reply = (requestId, body) => send("Fetch.fulfillRequest", {
  requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
  body: Buffer.from(JSON.stringify(body)).toString("base64"),
});
async function answer({ requestId, request }) {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/telephony/interview/results") {
    const { callIds } = JSON.parse(request.postData);
    const age = firstRing ? Date.now() - firstRing : 0;
    return reply(requestId, { results: callIds.map((callId) => {
      const turn = LINE_UP.indexOf(rung.get(callId));
      if (turn < 0 || age < 3000 + turn * 1100) return { callId, status: "calling" };
      if (turn > 0 || age < 6200) return { callId, status: "talking" };
      return { callId, status: "finished", transcript: phoneTranscript, stageReached: 2, recordingId: `demo-${callId}` };
    }) });
  }
  if (pathname.startsWith("/api/telephony/")) {
    if (request.method === "POST") {
      const { callId, toNumber } = JSON.parse(request.postData);
      await sleep(350);
      firstRing ||= Date.now();
      rung.set(callId, toNumber);
      return reply(requestId, { dryRun: false, callId });
    }
    return reply(requestId, {});
  }
  // Scoring is real. Only the made-up key is taken out, so the local server uses its own.
  const headers = Object.entries(request.headers).filter(([key]) => key.toLowerCase() !== "x-sarvam-key").map(([name, value]) => ({ name, value }));
  return send("Fetch.continueRequest", { requestId, headers });
}

const events = [];
const mark = (what, more = {}) => { events.push({ at: Date.now(), what, ...more }); console.log(what, more.text ?? more.file ?? ""); };

await send("Page.enable");
await send("Runtime.enable");
await send("DOM.enable");
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
  // A microphone we can talk into: quiet room tone plus whatever __say() plays.
  let mic;
  const openMic = () => {
    if (mic) return mic;
    const ctx = new AudioContext({ sampleRate: 48000 });
    const out = ctx.createMediaStreamDestination();
    const room = ctx.createBuffer(1, 48000 * 4, 48000);
    const d = room.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 0.002;
    const src = ctx.createBufferSource(); src.buffer = room; src.loop = true; src.connect(out); src.start();
    return (mic = { ctx, out });
  };
  navigator.mediaDevices.getUserMedia = async () => { const m = openMic(); await m.ctx.resume(); return m.out.stream.clone(); };
  window.__say = async (b64) => {
    const { ctx, out } = openMic();
    const buf = await ctx.decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(out); src.start();
    const at = Date.now();
    await new Promise((r) => { src.onended = r; });
    return { at, ms: Math.round(buf.duration * 1000) };
  };
  // Keep a copy of every reply Asha speaks, and when it started and stopped.
  window.__asha = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const item = { at: 0, end: 0, src: this.src, b64: "" };
    window.__asha.push(item);
    fetch(this.src).then((r) => r.arrayBuffer()).then((a) => { let s = ""; new Uint8Array(a).forEach((c) => { s += String.fromCharCode(c); }); item.b64 = btoa(s); });
    this.addEventListener("playing", () => { item.at ||= Date.now(); });
    for (const e of ["ended", "pause"]) this.addEventListener(e, () => { item.end ||= Date.now(); });
    return play.call(this);
  };
  // Sample phone numbers stay blurred, as in the film.
  setInterval(() => document.querySelectorAll("main li, main span, main p, main td").forEach((el) => {
    if (!el.children.length && /^\\D{0,3}\\+91[ \\d-]{10,}\\D{0,10}$/.test(el.textContent)) el.style.filter = "blur(5px)";
  }), 60);
  // The same for numbers inside a longer sentence, and in input fields.
  setInterval(() => {
    document.querySelectorAll("input").forEach((el) => { el.style.filter = /^\\+91\\d{6,}/.test(el.value) ? "blur(4px)" : ""; });
    document.querySelectorAll(".demo-blur").forEach((el) => el.remove());
    const walk = document.createTreeWalker(document.querySelector("main") ?? document.body, NodeFilter.SHOW_TEXT);
    const spots = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const hit = /\\+91\\d{10}/.exec(n.data);
      if (!hit || n.parentElement.style.filter) continue;
      const range = document.createRange();
      range.setStart(n, hit.index); range.setEnd(n, hit.index + hit[0].length);
      spots.push(...range.getClientRects());
    }
    for (const r of spots) {
      const d = document.createElement("div");
      d.className = "demo-blur";
      d.style.cssText = "position:fixed;z-index:9;pointer-events:none;backdrop-filter:blur(5px);left:" + r.x + "px;top:" + r.y + "px;width:" + r.width + "px;height:" + r.height + "px";
      document.body.append(d);
    }
  }, 50);
` });

const button = (text) => `[...document.querySelectorAll("button,[role=tab],label")].filter((b) => b.offsetParent && (b.innerText.trim().includes(${JSON.stringify(text)}) || (b.getAttribute("aria-label") || "").includes(${JSON.stringify(text)})))[0]`;
/** Clicks like a person: a real mouse move and press at the centre of the button. */
async function click(text, record = true) {
  await until(`!!${button(text)}`, 15_000, `button ${text}`);
  const box = await run(`(() => { const b = ${button(text)}; b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
  if (record) mark("aim", { text, ...box });
  await sleep(record ? 700 : 60);
  if (record) mark("click", { text, ...box });
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  }
}
const startRecording = async () => {
  recording = true;
  await send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1600 * SCALE, maxHeight: 900 * SCALE });
};

async function call() {
  await click("Open recruiter workspace", false);
  await click("Vikram Singh", false);
  await click("Live call", false);
  await sleep(500);
  await click("Don’t record the next call", false);
  await click("Overview", false);
  await sleep(600);
  await run("scrollTo(0,0)");
  await startRecording();
  mark("overview");
  await sleep(2600);
  await click("Start voice screen");
  const files = Object.fromEntries(readdirSync("public/demo/voice").map((f) => [f.replace(".mp3", ""), readFileSync(join("public/demo/voice", f)).toString("base64")]));
  const used = new Set();
  const pick = (asha, stage2) => {
    const has = (k, re) => !used.has(k) && re.test(asha);
    if (!used.size) return "v-go";
    if (stage2) return ["v-ready", "v-pitch", "v-close"].find((k) => !used.has(k) && (k !== "v-ready" || /ready|तैयार|शुरू/i.test(asha)));
    if (has("v-price", /objection|price|महंग|महँग|budget|मना|convince|discount/i)) return "v-price";
    if (has("v-track", /track|follow|CRM|record/i)) return "v-track";
    return ["v-process", "v-track", "v-price"].find((k) => !used.has(k));
  };
  for (let turn = 0; turn < 8; turn += 1) {
    await until(`window.__asha.length > ${turn} && window.__asha[${turn}].end > 0`, 45_000, `Asha's line ${turn + 1} to finish`);
    const text = await run(`(document.querySelector("[role=log]")?.innerText || "").split("\\n").filter(Boolean).at(-1)`);
    const stage2 = await run(`document.querySelector("main").innerText.includes("Part 2 of 2")`);
    mark("asha", { turn, text, stage2 });
    const file = pick(text, stage2);
    if (!file) break;
    used.add(file);
    await sleep(1000); // the app ignores the mic briefly after she stops, so it does not hear itself
    const said = await run(`window.__say(${JSON.stringify(files[file])})`);
    events.push({ what: "vikram", turn, file, stage2, at: said.at, ms: said.ms });
    console.log("vikram", file);
  }
  await click("End and score");
  await until(`!!document.querySelector("main").innerText.match(/Hold for review|Not a fit|Shortlist\\b/) && document.querySelector("main").innerText.includes("own words")`, 45_000, "scorecard");
  mark("score");
  await sleep(4000);
  await run(`(() => { const h = [...document.querySelectorAll("h2,h3,h4,p")].find((e) => /own words/.test(e.innerText)); h?.scrollIntoView({ behavior: "smooth", block: "start" }); })()`);
  mark("quotes");
  await sleep(5000);
  writeFileSync(join(out, "score.txt"), await run(`document.querySelector("main").innerText`));
  const asha = await run("window.__asha");
  asha.forEach((a, i) => { writeFileSync(join(out, `asha-${i}.mp3`), Buffer.from(a.b64, "base64")); events.push({ what: "asha-audio", turn: i, at: a.at, end: a.end }); });
}

async function resume() {
  await click("Open recruiter workspace", false);
  await sleep(800);
  await startRecording();
  mark("workspace");
  await sleep(1200);
  await click("Add resumes");
  await sleep(1200);
  const { root } = await send("DOM.getDocument", { depth: -1, pierce: true });
  const { nodeIds } = await send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "input[type=file]" });
  mark("drop");
  await send("DOM.setFileInputFiles", { nodeId: nodeIds.at(-1), files: [resolve("public/demo/Priya_Nair_Resume.pdf")] });
  await until(`document.body.innerText.includes("Priya Nair")`, 35_000, "the new applicant");
  mark("added");
  await sleep(1500);
  await click("Priya Nair");
  await sleep(4000);
}

async function phone() {
  const { SAMPLE_CANDIDATES, SAMPLE_COMPILED_JD, SAMPLE_JD_TEXT } = await import("../../src/lib/sample-fixture.ts");
  const spoken = JSON.parse(readFileSync("public/demo/call.json", "utf8")).filter((e) => e.what === "asha" || e.what === "vikram");
  const said = Object.fromEntries([...readFileSync("scripts/make-demo-voice.mjs", "utf8").matchAll(/"(v-\w+)": "(.+)"/g)].map((m) => [m[1], m[2]]));
  phoneTranscript = spoken.map((e) => ({ role: e.what === "asha" ? "interviewer" : "candidate", text: e.text ?? said[e.file], stage: e.stage2 ? 2 : 1, turnNumber: e.turn }));
  const now = new Date().toISOString();
  const people = ["Vikram Singh", "Aarav Sharma", "Neha Patel"].map((who) => SAMPLE_CANDIDATES.find((c) => c.name === who));
  const job = {
    id: "campaign-demo", name: "Inside Sales · CloudBreeze", createdAt: now, updatedAt: now, language: "hinglish", jdText: SAMPLE_JD_TEXT,
    compiledJd: SAMPLE_COMPILED_JD, isSample: false, selectedCandidateId: "demo-0",
    candidates: people.map((c, i) => ({ ...c, id: `demo-${i}`, isSample: false, cached: false })),
  };
  await run(`localStorage.setItem("parakh.campaigns.v1", ${JSON.stringify(JSON.stringify({ activeCampaignId: job.id, campaigns: [job] }))})`);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/telephony/*" }, { urlPattern: "*/api/scorecard*" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    // Ask how the calls are going more often than every 6 seconds: this is a film
    const later = window.setTimeout;
    window.setTimeout = (fn, ms, ...rest) => later(fn, ms === 6000 ? 500 : ms === 2000 ? 300 : ms, ...rest);
    addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>"));
  ` });
  await send("Page.navigate", { url: SITE });
  await sleep(1500);
  await click("Open recruiter workspace", false);
  const type = async (label, text, delay = 28) => {
    const box = await run(`(() => { const l = [...document.querySelectorAll("label")].find((e) => e.innerText.trim().startsWith(${JSON.stringify(label)}) || e.textContent.trim() === ${JSON.stringify(label)}); const i = document.getElementById(l.htmlFor); i.focus(); const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
    if (recording) mark("type", { text: label, ...box });
    for (const c of text) { await send("Input.insertText", { text: c }); await sleep(delay); }
  };
  await click("Model settings", false);
  await sleep(500);
  await type("Sarvam API Key", "made-up-key-for-the-demo", 1);
  await click("Save Key", false);
  await sleep(200);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(400);
  await click("Call everyone waiting", false);
  await sleep(700);
  await startRecording();
  mark("no-line");
  await sleep(900);
  await click("Connect your phone line");
  await sleep(900);
  mark("drawer", await run(`(() => { const r = document.querySelector('[aria-label="Phone line"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`));
  await type("Auth ID", "MADEMO00000000000000");
  await sleep(200);
  await type("Auth Token", "made-up-token-for-the-demo", 18);
  await sleep(200);
  await type("Caller ID", "+918045678900");
  await sleep(700);
  mark("connected");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await until(`document.body.innerText.includes("Plivo, calling from")`, 5000, "the phone line on the list");
  mark("list");
  await sleep(1200);
  await click("Call 3 applicants");
  await sleep(900);
  mark("confirm");
  await click("Ring 3 phones");
  await until(`/Ringing/.test(document.querySelector("main").innerText)`, 10_000, "Ringing");
  mark("ringing");
  await until(`/Talking to Asha/.test(document.querySelector("main").innerText)`, 15_000, "Talking to Asha");
  mark("talking");
  await until(`/Scorecard ready/.test(document.querySelector("main").innerText)`, 30_000, "Scorecard ready");
  mark("ready");
  await sleep(1600);
  await click("Open the scorecard of Vikram");
  await until(`document.querySelector("main").innerText.includes("own words")`, 10_000, "scorecard");
  mark("opened");
  await sleep(1800);
  writeFileSync(join(out, "score.txt"), await run(`document.querySelector("main").innerText`));
}

let failed;
try {
  await send("Page.navigate", { url: SITE });
  await until(`document.readyState === "complete" && !!${button("Open recruiter workspace")}`, 20_000, "home page");
  await sleep(800);
  await ({ call, resume, phone })[name]();
} catch (error) {
  failed = error;
}
recording = false;
writeFileSync(join(out, "events.json"), JSON.stringify({ frames, events: events.sort((a, b) => a.at - b.at) }, null, 1));
ws.close();
chrome.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
const length = (frames.at(-1)?.[1] - frames[0]?.[1]) / 1000;
console.log(`${frames.length} frames over ${length.toFixed(1)}s (${(frames.length / length).toFixed(1)} a second)`);
if (failed) { console.error(String(failed.message).slice(0, 1800)); process.exit(1); }
