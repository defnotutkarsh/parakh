import { isRecordingConfigured } from "@/lib/recordings";
import {
  BYOK_HEADER,
  BYOK_MAX_TURNS,
  DEMO_MAX_TURNS,
  MAX_UPLOAD_BYTES,
  type HealthResponse,
} from "@/lib/types";

export const maxDuration = 60;

export async function GET(request: Request) {
  // Reading request.headers opts this GET handler into dynamic execution
  // under Next.js 16 cacheComponents without exporting `dynamic` or `runtime`.
  const byokProvided = Boolean(request.headers.get(BYOK_HEADER)?.trim());

  const sarvamKeyConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());

  const payload: HealthResponse = {
    app: "Parakh",
    status: "ok",
    sarvamKeyConfigured,
    byokProvided,
    // The server's Sarvam key signs the call token that carries the recording id
    recordingEnabled: sarvamKeyConfigured && isRecordingConfigured(),
    limits: {
      maxUploadBytes: MAX_UPLOAD_BYTES,
      demoMaxTurns: DEMO_MAX_TURNS,
      byokMaxTurns: BYOK_MAX_TURNS,
    },
    models: {
      docAi: "sarvam-vision (/doc-ai/v1/job/parse)",
      stt: "saaras:v4 (codemix + keyterms)",
      decision: "sarvam-prism (/v2/systemone)",
      llm: "sarvam-105b-conversations (/v2/chat/completions)",
      tts: "bulbul:v4-flash (mp3 /text-to-speech)",
      translate: "mayura:v1 (/translate)",
    },
  };

  return Response.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
