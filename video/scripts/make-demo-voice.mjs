/**
 * Speaks the sample applicant's answers for the demo recording with Bulbul v4 Flash.
 *   node scripts/make-demo-voice.mjs      (run inside video/, uses a few Sarvam credits)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "public/demo/voice/";
const key = readFileSync("../.env.local", "utf8").match(/^SARVAM_API_KEY=(.+)$/m)[1].trim().replace(/^["']|["']$/g, "");
const LINES = {
  "v-go": "हाँ जी, बोलिए।",
  "v-process": "पहले area की दुकानों की list बनाई, फिर रोज़ पंद्रह-बीस calls. चार महीने तक यही किया।",
  "v-track": "CRM तो नहीं था। मैंने Google Sheets में tracker बनाया था, हर sponsor की follow-up date उसी में थी।",
  "v-price": "एक café owner ने बोला, budget नहीं है। मैंने कहा, पहले छोटा stall लीजिए, result देखिए। वो मान गए।",
  "v-ready": "हाँ जी, ready हूँ।",
  "v-pitch": "मैं समझता हूँ सर। हिसाब मिलाने में रोज़ कितना time जाता है? एक महीना छोटा plan try कीजिए, फिर result देखिए।",
  "v-close": "सही बात है सर। रोज़ एक घंटा भी बचा, तो खर्चा निकल आएगा। कल पंद्रह मिनट का demo रख लें?",
};
mkdirSync(OUT, { recursive: true });
await Promise.all(Object.entries(LINES).map(async ([name, text]) => {
  if (existsSync(`${OUT}${name}.mp3`)) return;
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "bulbul:v4-flash", text, target_language_code: "hi-IN", speaker: "rahul_hi_conversational",
      pace: 1.08, temperature: 0.6, enable_preprocessing: false, output_audio_codec: "mp3",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  writeFileSync(`${OUT}${name}.mp3`, Buffer.from((await res.json()).audios[0], "base64"));
}));
