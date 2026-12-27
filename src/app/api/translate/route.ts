import { checkRequestRateLimit } from "@/lib/ratelimit";
import {
  createErrorResponse,
  getByokHeader,
  handleRouteError,
  resolveSarvamAuth,
  sarvamTranslate,
} from "@/lib/sarvam";
import {
  LANGUAGE_PRESETS,
  MAYURA_MAX_CHARS,
  SARVAM_TRANSLATE_MAX_CHARS,
  type LanguageMode,
  type SarvamLanguageCode,
  type TranslateMode,
  type TranslateModel,
  type TranslateOutputScript,
  type TranslateRequest,
  type TranslateResponse,
} from "@/lib/types";

export const maxDuration = 30;

const TRANSLATE_CACHE_LIMIT = 64;

interface CachedTranslation {
  translatedText: string;
  sourceLanguageCode: string;
  requestId: string | null;
}

const translateCache = new Map<string, CachedTranslation>();

function getCachedTranslation(key: string, isByok: boolean): CachedTranslation | null {
  if (isByok) return null;
  const hit = translateCache.get(key);
  if (!hit) return null;
  translateCache.delete(key);
  translateCache.set(key, hit);
  return hit;
}

function setCachedTranslation(key: string, value: CachedTranslation, isByok: boolean): void {
  if (isByok) return;
  if (translateCache.has(key)) {
    translateCache.delete(key);
  } else if (translateCache.size >= TRANSLATE_CACHE_LIMIT) {
    const oldestKey = translateCache.keys().next().value;
    if (oldestKey !== undefined) translateCache.delete(oldestKey);
  }
  translateCache.set(key, value);
}

const VALID_MODELS = new Set<TranslateModel>(["mayura:v1", "sarvam-translate:v1"]);
const VALID_MODES = new Set<TranslateMode>([
  "formal",
  "modern-colloquial",
  "classic-colloquial",
  "code-mixed",
]);
const VALID_OUTPUT_SCRIPTS = new Set<Exclude<TranslateOutputScript, null>>([
  "roman",
  "fully-native",
  "spoken-form-in-native",
]);

function resolveLanguageMode(raw: unknown): LanguageMode | null {
  if (typeof raw === "string" && raw in LANGUAGE_PRESETS) {
    return raw as LanguageMode;
  }
  return null;
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const byokHeader = getByokHeader(request.headers);
    // Validate auth immediately so blank BYOK headers never fall back to demo key or demo cache.
    const { isByok } = resolveSarvamAuth(byokHeader);

    let body: Partial<TranslateRequest>;
    try {
      body = (await request.json()) as Partial<TranslateRequest>;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return createErrorResponse(400, "BAD_REQUEST", "Provide non-empty text to translate.");
    }

    const targetMode = resolveLanguageMode(body?.targetLanguage);
    if (!targetMode) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Unsupported targetLanguage. Pass a valid LanguageMode (e.g., hi-IN, ta-IN, od-IN, hinglish, en-IN).",
      );
    }
    const targetLanguageCode: SarvamLanguageCode = LANGUAGE_PRESETS[targetMode].ttsLanguageCode;

    const model: TranslateModel =
      typeof body?.model === "string" && VALID_MODELS.has(body.model as TranslateModel)
        ? (body.model as TranslateModel)
        : "mayura:v1";

    const maxChars =
      model === "sarvam-translate:v1" ? SARVAM_TRANSLATE_MAX_CHARS : MAYURA_MAX_CHARS;
    if (text.length > maxChars) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        `Text exceeds the ${maxChars}-character limit for ${model}. Shorten the excerpt and try again.`,
      );
    }

    let sourceLanguageCode: SarvamLanguageCode | "auto" =
      model === "sarvam-translate:v1" ? "en-IN" : "auto";
    if (body?.sourceLanguage !== undefined && body.sourceLanguage !== null) {
      if (body.sourceLanguage === "auto") {
        if (model === "sarvam-translate:v1") {
          return createErrorResponse(
            400,
            "BAD_REQUEST",
            'sourceLanguage "auto" is only supported by mayura:v1. Specify a source language code or use mayura:v1.',
          );
        }
        sourceLanguageCode = "auto";
      } else {
        const parsedSource = resolveLanguageMode(body.sourceLanguage);
        if (!parsedSource) {
          return createErrorResponse(
            400,
            "BAD_REQUEST",
            'Unsupported sourceLanguage. Use "auto" or a valid LanguageMode.',
          );
        }
        sourceLanguageCode = LANGUAGE_PRESETS[parsedSource].ttsLanguageCode;
      }
    }

    const requestedMode =
      typeof body?.mode === "string" && VALID_MODES.has(body.mode as TranslateMode)
        ? (body.mode as TranslateMode)
        : undefined;
    const mode: TranslateMode =
      model === "sarvam-translate:v1"
        ? "formal"
        : (requestedMode ?? (targetMode === "hinglish" ? "code-mixed" : "modern-colloquial"));

    const speakerGender: "Male" | "Female" =
      body?.speakerGender === "Male" ? "Male" : "Female";

    let outputScript: TranslateOutputScript | undefined;
    if (model === "mayura:v1" && body?.outputScript !== undefined) {
      if (
        body.outputScript === null ||
        VALID_OUTPUT_SCRIPTS.has(body.outputScript as Exclude<TranslateOutputScript, null>)
      ) {
        outputScript = body.outputScript;
      }
    }

    const numeralsFormat: "international" | "native" | undefined =
      body?.numeralsFormat === "native"
        ? "native"
        : body?.numeralsFormat === "international"
          ? "international"
          : undefined;

    // Short-circuit explicit no-op same-language pairs (avoids upstream 422 and saves credits)
    if (
      !isByok &&
      sourceLanguageCode !== "auto" &&
      sourceLanguageCode === targetLanguageCode &&
      mode !== "code-mixed"
    ) {
      const payload: TranslateResponse = {
        translatedText: text,
        sourceLanguageCode,
        targetLanguageCode,
        model,
        mode,
        cached: true,
        byokUsed: false,
        requestId: null,
        latency: { translateMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const cacheKey = JSON.stringify([
      model,
      sourceLanguageCode,
      targetLanguageCode,
      mode,
      speakerGender,
      outputScript ?? null,
      numeralsFormat ?? "international",
      text,
    ]);
    const cachedHit = getCachedTranslation(cacheKey, isByok);
    if (cachedHit) {
      const payload: TranslateResponse = {
        translatedText: cachedHit.translatedText,
        sourceLanguageCode: cachedHit.sourceLanguageCode,
        targetLanguageCode,
        model,
        mode,
        cached: true,
        byokUsed: false,
        requestId: cachedHit.requestId,
        latency: { translateMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "translate",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Too many translation requests from this IP. Wait a moment or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    const res = await sarvamTranslate({
      input: text,
      sourceLanguageCode,
      targetLanguageCode,
      model,
      mode,
      speakerGender,
      outputScript,
      numeralsFormat,
      apiKey: byokHeader,
    });

    setCachedTranslation(
      cacheKey,
      {
        translatedText: res.data.translatedText,
        sourceLanguageCode: res.data.sourceLanguageCode,
        requestId: res.data.requestId,
      },
      isByok,
    );

    const payload: TranslateResponse = {
      translatedText: res.data.translatedText,
      sourceLanguageCode: res.data.sourceLanguageCode,
      targetLanguageCode,
      model: res.data.model,
      mode: res.data.mode,
      cached: false,
      byokUsed: isByok,
      requestId: res.data.requestId,
      latency: {
        translateMs: res.latencyMs,
        totalMs: Math.round(performance.now() - t0),
      },
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
