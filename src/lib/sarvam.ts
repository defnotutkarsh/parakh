import { transcribeWithHints } from "./hint-leak";
import { computePrismScorePct, extractPrismScoreProbabilities } from "./policy";
import { defaultTtsCache, isSpeakableText } from "./ratelimit";
import {
  BYOK_HEADER,
  LANGUAGE_PRESETS,
  MAYURA_MAX_CHARS,
  SARVAM_TRANSLATE_MAX_CHARS,
  type ApiErrorCode,
  type ApiErrorResponse,
  type LanguageMode,
  type SarvamLanguageCode,
  type TranslateMode,
  type TranslateModel,
  type TranslateOutputScript,
} from "./types";

const SARVAM_BASE = "https://api.sarvam.ai";

// Worst-case voice-turn chain: stt (9s) + prism (5s) + chat (11s) + tts (8s) = 33s
// Even with one 5xx retry (+~4s) and a transcript re-check (+5s), stays <= 43s, safely
// under Vercel's 60s maxDuration.
const DEFAULT_TIMEOUTS_MS = {
  chat: 11_000,
  prism: 5_000,
  tts: 8_000,
  stt: 9_000,
  translate: 8_000,
  docAiCreate: 10_000,
  docAiStatus: 5_000,
  docAiResults: 8_000,
} as const;

/** Second transcription, only when hint words leaked into the first (see hint-leak.ts). */
const STT_RECHECK_TIMEOUT_MS = 5_000;

const DOC_AI_POLL_SCHEDULE_MS = [350, 450, 600, 750, 900, 1000] as const;
const DOC_AI_MAX_ELAPSED_MS = 32_000;
const RETRY_5XX_BACKOFF_MS = 300;

export interface TimedResult<T> {
  data: T;
  latencyMs: number;
}

export class SarvamApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly retryAfterSec?: number;
  readonly canUseByok?: boolean;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    options?: { retryAfterSec?: number; canUseByok?: boolean },
  ) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSec = options?.retryAfterSec;
    this.canUseByok = options?.canUseByok;
  }
}

export function createErrorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  options?: { retryAfterSec?: number; canUseByok?: boolean },
): Response {
  const payload: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(options?.retryAfterSec !== undefined ? { retryAfterSec: options.retryAfterSec } : {}),
      ...(options?.canUseByok !== undefined ? { canUseByok: options.canUseByok } : {}),
    },
  };
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (options?.retryAfterSec !== undefined) {
    headers["Retry-After"] = String(Math.max(1, Math.ceil(options.retryAfterSec)));
  }
  return Response.json(payload, { status, headers });
}

export function handleRouteError(err: unknown): Response {
  if (err instanceof SarvamApiError) {
    return createErrorResponse(err.status, err.code, err.message, {
      retryAfterSec: err.retryAfterSec,
      canUseByok: err.canUseByok,
    });
  }
  const message =
    err instanceof Error && err.message
      ? err.message
      : "Unexpected server error while processing request.";
  return createErrorResponse(500, "INTERNAL_ERROR", message);
}

export function getByokHeader(headers: Headers): string | null {
  return headers.get(BYOK_HEADER);
}

/**
 * Resolves the Sarvam API key with strict BYOK semantics:
 * - If `x-sarvam-key` header is present (even if blank/whitespace), trims it
 *   and NEVER falls back to `process.env.SARVAM_API_KEY`.
 * - If header is absent (`null` or `undefined`), uses `process.env.SARVAM_API_KEY`.
 */
export function resolveSarvamAuth(byokHeader?: string | null): {
  key: string;
  isByok: boolean;
} {
  if (byokHeader !== undefined && byokHeader !== null) {
    const trimmed = byokHeader.trim();
    if (!trimmed) {
      throw new SarvamApiError(
        401,
        "INVALID_BYOK_KEY",
        "The provided x-sarvam-key header is empty. Enter a valid Sarvam API key or clear it to use the demo key.",
        { canUseByok: true },
      );
    }
    return { key: trimmed, isByok: true };
  }

  const envKey = process.env.SARVAM_API_KEY?.trim();
  if (!envKey) {
    throw new SarvamApiError(
      503,
      "MISSING_API_KEY",
      "Server SARVAM_API_KEY is not configured. Add your own key in BYOK settings to continue.",
      { canUseByok: true },
    );
  }
  return { key: envKey, isByok: false };
}

export function resolveSarvamKey(byokHeader?: string | null): string {
  return resolveSarvamAuth(byokHeader).key;
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const parsed = Number(headerValue.trim());
  if (Number.isFinite(parsed) && parsed > 0) return Math.ceil(parsed);
  return undefined;
}

function isTimeoutOrAbort(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "TimeoutError" || err.name === "AbortError";
}

function parseJsonSafe(rawText: string, label: string): unknown {
  try {
    return JSON.parse(rawText);
  } catch {
    throw new SarvamApiError(
      502,
      "UPSTREAM_ERROR",
      `${label} returned invalid JSON: ${rawText.slice(0, 180)}`,
    );
  }
}

/**
 * Extracts a JSON object from an LLM completion string, stripping optional
 * markdown code fences and surrounding commentary safely.
 */
export function extractJsonFromLlm<T = Record<string, unknown>>(
  rawText: string,
  label = "Sarvam 105B JSON",
): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      const slice = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(slice) as T;
      } catch {
        // fall through to structured error
      }
    }
    const preview =
      cleaned.length <= 220
        ? cleaned
        : `${cleaned.slice(0, 90)} ... [len=${cleaned.length}] ... ${cleaned.slice(-90)}`;
    throw new SarvamApiError(
      502,
      "UPSTREAM_ERROR",
      `${label} returned non-JSON output: ${preview}`,
    );
  }
}

async function sarvamFetchJson(params: {
  url: string;
  init: RequestInit;
  timeoutMs: number;
  label: string;
  isByok: boolean;
  maxRetries?: number;
}): Promise<unknown> {
  const maxRetries = params.maxRetries ?? 1;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let res: Response;
    try {
      res = await fetch(params.url, {
        ...params.init,
        signal: AbortSignal.timeout(params.timeoutMs),
      });
    } catch (err) {
      if (isTimeoutOrAbort(err)) {
        throw new SarvamApiError(
          504,
          "UPSTREAM_TIMEOUT",
          `${params.label} timed out after ${Math.round(params.timeoutMs / 1000)}s.`,
        );
      }
      const detail = err instanceof Error ? err.message : "Network error";
      throw new SarvamApiError(502, "UPSTREAM_ERROR", `${params.label} request failed: ${detail}`);
    }

    const text = await res.text();
    if (!res.ok) {
      const snippet = text.slice(0, 300);
      if (res.status >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, RETRY_5XX_BACKOFF_MS));
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new SarvamApiError(
          401,
          params.isByok ? "INVALID_BYOK_KEY" : "UPSTREAM_AUTH_ERROR",
          params.isByok
            ? `${params.label} rejected your BYOK key (HTTP ${res.status}). Check your key and try again.`
            : `${params.label} rejected server credentials (HTTP ${res.status}).`,
          { canUseByok: true },
        );
      }
      if (res.status === 402) {
        throw new SarvamApiError(
          402,
          "UPSTREAM_RATE_LIMITED",
          params.isByok
            ? `${params.label} reported insufficient credits on your BYOK key (HTTP 402).`
            : `${params.label} demo credits are temporarily exhausted (HTTP 402). Add your own Sarvam API key in BYOK settings to continue.`,
          { canUseByok: true },
        );
      }
      if (res.status === 429) {
        const retryAfterSec = parseRetryAfter(res.headers.get("retry-after"));
        throw new SarvamApiError(
          429,
          "UPSTREAM_RATE_LIMITED",
          `${params.label} rate limit exceeded. Try again shortly or provide your own Sarvam API key.`,
          { retryAfterSec, canUseByok: !params.isByok },
        );
      }
      const status = res.status >= 500 ? 502 : res.status;
      throw new SarvamApiError(status, "UPSTREAM_ERROR", `${params.label} HTTP ${res.status}: ${snippet}`);
    }

    return parseJsonSafe(text, params.label);
  }

  throw new SarvamApiError(502, "UPSTREAM_ERROR", `${params.label} failed after retry.`);
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatUsage {
  promptTokens?: number;
  completionTokens?: number;
  cachedTokens?: number;
}

export async function sarvamChat(params: {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormat?: { type: "json_object" };
  frequencyPenalty?: number;
  seed?: number;
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<TimedResult<{ content: string; usage?: ChatUsage; raw: unknown }>> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);

  const requestBody: Record<string, unknown> = {
    model: "sarvam-105b-conversations",
    temperature: params.temperature ?? 0.25,
    max_tokens: params.maxTokens ?? 400,
    messages: params.messages,
  };
  if (params.responseFormat !== undefined) {
    requestBody.response_format = params.responseFormat;
  }
  if (params.frequencyPenalty !== undefined) {
    requestBody.frequency_penalty = params.frequencyPenalty;
  }
  if (params.seed !== undefined) {
    requestBody.seed = params.seed;
  }

  const raw = await sarvamFetchJson({
    url: `${SARVAM_BASE}/v2/chat/completions`,
    init: {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    },
    timeoutMs: params.timeoutMs ?? DEFAULT_TIMEOUTS_MS.chat,
    label: "Sarvam 105B",
    isByok,
  });

  const parsed = raw as {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: {
      prompt_tokens?: unknown;
      completion_tokens?: unknown;
      cached_tokens?: unknown;
      prompt_tokens_details?: { cached_tokens?: unknown };
    };
  };
  const content = String(parsed?.choices?.[0]?.message?.content ?? "").trim();
  const rawUsage = parsed?.usage;
  const promptTokens =
    typeof rawUsage?.prompt_tokens === "number" ? rawUsage.prompt_tokens : undefined;
  const completionTokens =
    typeof rawUsage?.completion_tokens === "number" ? rawUsage.completion_tokens : undefined;
  const rawCached =
    rawUsage?.prompt_tokens_details?.cached_tokens ?? rawUsage?.cached_tokens;
  const cachedTokens = typeof rawCached === "number" ? rawCached : undefined;
  const usage: ChatUsage | undefined =
    promptTokens !== undefined || completionTokens !== undefined || cachedTokens !== undefined
      ? { promptTokens, completionTokens, cachedTokens }
      : undefined;

  return { data: { content, usage, raw }, latencyMs: Math.round(performance.now() - t0) };
}

export type PrismQuestion =
  | { type: "noul"; instructions: string; criteria?: { true: string; false: string } }
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "score"; instructions: string; criteria: string[] };

export interface PrismNoulAnswer {
  type: "noul";
  noul: number;
}

export interface PrismChoiceAnswer {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface PrismScoreAnswer {
  type: "score";
  score: number;
  confidence: number;
  legend: Record<string, string> | string[];
  probabilities: Record<string, number> | number[];
}

export type PrismAnswer = PrismNoulAnswer | PrismChoiceAnswer | PrismScoreAnswer;

export interface PrismUsage {
  input_tokens?: number;
  prompt_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
}

export function prismScoreToPct(
  answer: PrismAnswer | undefined,
  criteriaCount?: number,
): number {
  if (!answer || answer.type !== "score") {
    return 0;
  }
  return computePrismScorePct(answer.score, answer.legend, criteriaCount);
}

export function prismConfidenceFloat(answer: PrismAnswer | undefined): number {
  if (!answer || !("confidence" in answer) || typeof answer.confidence !== "number") {
    return 0;
  }
  const clamped = Math.max(0, Math.min(1, answer.confidence));
  return Math.round(clamped * 1000) / 1000;
}

export function prismChoiceProbability(
  answer: PrismAnswer | undefined,
  choiceKey: string,
): number {
  if (!answer || answer.type !== "choice") {
    return 0;
  }
  const raw = answer.probabilities?.[choiceKey];
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const clamped = Math.max(0, Math.min(1, raw));
    return Math.round(clamped * 1000) / 1000;
  }
  return prismConfidenceFloat(answer);
}

export function prismConfidencePct(answer: PrismAnswer | undefined): number {
  return Math.round(prismConfidenceFloat(answer) * 100);
}

/**
 * Extracts normalized 0..1 score-bin probabilities in legend order for 5-bin SVG bars.
 */
export function prismProbabilitiesArray(
  answer: PrismAnswer | undefined,
  criteriaCount = 5,
): number[] {
  if (!answer || answer.type !== "score") {
    return Array.from({ length: criteriaCount }, () => 0);
  }
  return extractPrismScoreProbabilities(answer.probabilities, answer.legend, criteriaCount);
}

export async function sarvamPrism(params: {
  state: string;
  questions: Record<string, PrismQuestion>;
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<TimedResult<{ answers: Record<string, PrismAnswer>; usage?: PrismUsage; raw: unknown }>> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);

  const raw = await sarvamFetchJson({
    url: `${SARVAM_BASE}/v2/systemone`,
    init: {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-prism",
        state: params.state,
        questions: params.questions,
      }),
    },
    timeoutMs: params.timeoutMs ?? DEFAULT_TIMEOUTS_MS.prism,
    label: "Sarvam Prism",
    isByok,
  });

  const parsed = raw as { answers?: Record<string, PrismAnswer>; usage?: PrismUsage };
  return {
    data: {
      answers: parsed?.answers ?? {},
      usage: parsed?.usage,
      raw,
    },
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function sarvamTts(params: {
  text: string;
  language: LanguageMode;
  speaker?: string;
  pace?: number;
  temperature?: number;
  speechSampleRate?: 8000 | 16000 | 22050 | 24000 | 44100;
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<TimedResult<{ audioBase64: string; audioMimeType: "audio/mpeg"; speaker: string }>> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);
  const trimmedText = params.text.trim();
  if (!isSpeakableText(trimmedText)) {
    throw new SarvamApiError(
      400,
      "BAD_REQUEST",
      "TTS input contains no speakable letters or numbers.",
    );
  }

  const preset = LANGUAGE_PRESETS[params.language] ?? LANGUAGE_PRESETS.hinglish;
  const speaker = params.speaker ?? preset.speaker;
  const pace = params.pace ?? preset.pace ?? 1.03;
  const temperature = params.temperature ?? preset.temperature ?? 0.65;

  const cacheKey = `${preset.ttsLanguageCode}|${speaker}|${pace}|${temperature}|${params.speechSampleRate ?? "default"}|${trimmedText}`;
  const cached = defaultTtsCache.get(cacheKey, isByok);
  if (cached) {
    return {
      data: {
        audioBase64: cached.audioBase64,
        audioMimeType: "audio/mpeg",
        speaker: cached.speaker,
      },
      latencyMs: 0,
    };
  }

  const raw = await sarvamFetchJson({
    url: `${SARVAM_BASE}/text-to-speech`,
    init: {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "bulbul:v4-flash",
        text: trimmedText,
        target_language_code: preset.ttsLanguageCode,
        speaker,
        pace,
        temperature,
        enable_preprocessing: false,
        output_audio_codec: "mp3",
        ...(params.speechSampleRate ? { speech_sample_rate: params.speechSampleRate } : {}),
      }),
    },
    timeoutMs: params.timeoutMs ?? DEFAULT_TIMEOUTS_MS.tts,
    label: "Bulbul v4-flash",
    isByok,
  });

  const audios = (raw as { audios?: unknown[] })?.audios;
  const audioBase64 = String(audios?.[0] ?? "");
  if (!audioBase64) {
    throw new SarvamApiError(502, "UPSTREAM_ERROR", "Bulbul v4-flash returned no audio payload.");
  }

  defaultTtsCache.set(cacheKey, { audioBase64, speaker }, isByok);

  return {
    data: {
      audioBase64,
      audioMimeType: "audio/mpeg",
      speaker,
    },
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function sarvamStt(params: {
  audioBlob: Blob;
  fileName?: string;
  language?: LanguageMode;
  keyterms?: string[];
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<TimedResult<{ transcript: string; languageCode: string }>> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);
  const preset = LANGUAGE_PRESETS[params.language ?? "hinglish"] ?? LANGUAGE_PRESETS.hinglish;
  const firstTimeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUTS_MS.stt;

  const hints = Array.from(
    new Set(
      (params.keyterms ?? [])
        .flatMap((t) => String(t ?? "").split(/[,;]+/))
        .map((t) => t.replace(/\s+/g, " ").trim().slice(0, 64).trim())
        .filter((t) => t.length > 0),
    ),
  ).slice(0, 50);

  const data = await transcribeWithHints(hints, async (keyterms) => {
    const isRecheck = keyterms.length === 0 && hints.length > 0;
    const form = new FormData();
    form.append("file", params.audioBlob, params.fileName ?? "turn.webm");
    form.append("model", "saaras:v4");
    form.append("mode", preset.sttMode);
    form.append("language_code", preset.ttsLanguageCode);
    if (keyterms.length > 0) {
      form.append("keyterms", JSON.stringify(keyterms));
    }

    const raw = await sarvamFetchJson({
      url: `${SARVAM_BASE}/speech-to-text`,
      init: {
        method: "POST",
        headers: { "api-subscription-key": key },
        body: form,
      },
      timeoutMs: isRecheck ? STT_RECHECK_TIMEOUT_MS : firstTimeoutMs,
      label: "Saaras v4",
      isByok,
    });

    const parsed = raw as { transcript?: unknown; language_code?: unknown };
    return {
      transcript: String(parsed?.transcript ?? "").trim(),
      languageCode: String(parsed?.language_code ?? "unknown"),
    };
  });

  return { data, latencyMs: Math.round(performance.now() - t0) };
}

interface DocAiBlock {
  text?: unknown;
  reading_order?: unknown;
  layout_tag?: unknown;
}

interface DocAiPage {
  page_num?: unknown;
  blocks?: DocAiBlock[];
}

interface DocAiDocument {
  pages?: DocAiPage[];
}

interface DocAiResultsPayload {
  documents?: DocAiDocument[];
  pages?: DocAiPage[];
  markdown?: unknown;
  text?: unknown;
}

function toOrderNumber(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Extracts ordered plain text from Sarvam Doc AI `/doc-ai/v1/job/{id}/results`:
 * `{ documents: [{ pages: [{ page_num, blocks: [{ text, reading_order, layout_tag }] }] }] }`.
 */
export function extractDocAiText(rawResults: unknown): {
  text: string;
  pageCount: number;
} {
  if (!rawResults || typeof rawResults !== "object") {
    return { text: "", pageCount: 0 };
  }
  const payload = rawResults as DocAiResultsPayload;

  const allPages: DocAiPage[] = [];
  if (Array.isArray(payload.documents)) {
    for (const doc of payload.documents) {
      if (Array.isArray(doc?.pages)) {
        allPages.push(...doc.pages);
      }
    }
  } else if (Array.isArray(payload.pages)) {
    allPages.push(...payload.pages);
  }

  if (allPages.length > 0) {
    const sortedPages = allPages
      .map((page, idx) => ({ page, order: toOrderNumber(page?.page_num, idx + 1), idx }))
      .sort((a, b) => a.order - b.order || a.idx - b.idx);

    const pageTexts: string[] = [];
    for (const { page } of sortedPages) {
      const blocks = Array.isArray(page?.blocks) ? page.blocks : [];
      const sortedBlocks = blocks
        .map((block, idx) => ({
          block,
          order: toOrderNumber(block?.reading_order, idx),
          idx,
        }))
        .sort((a, b) => a.order - b.order || a.idx - b.idx);

      const lines = sortedBlocks
        .map(({ block }) => String(block?.text ?? "").trim())
        .filter((line) => line.length > 0);

      if (lines.length > 0) {
        pageTexts.push(lines.join("\n"));
      }
    }

    return {
      text: pageTexts.join("\n\n").trim(),
      pageCount: allPages.length,
    };
  }

  const fallback = String(payload.markdown ?? payload.text ?? "").trim();
  return { text: fallback, pageCount: fallback ? 1 : 0 };
}

const DOC_AI_DONE_STATES = new Set(["completed", "succeeded", "done", "partially_completed"]);
const DOC_AI_FAIL_STATES = new Set(["failed", "error", "rejected", "cancelled"]);

export async function sarvamParseDocument(params: {
  fileBlob: Blob;
  fileName: string;
  languageCode?: string;
  apiKey?: string | null;
  maxDurationMs?: number;
}): Promise<
  TimedResult<{
    jobId: string;
    text: string;
    pageCount: number;
    partiallyCompleted: boolean;
    rawResults: unknown;
  }>
> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);
  const headers = { "api-subscription-key": key };

  const form = new FormData();
  form.append("file", params.fileBlob, params.fileName);
  form.append("language", params.languageCode ?? "en-IN");
  form.append("output_format", "md");

  const created = (await sarvamFetchJson({
    url: `${SARVAM_BASE}/doc-ai/v1/job/parse`,
    init: { method: "POST", headers, body: form },
    timeoutMs: DEFAULT_TIMEOUTS_MS.docAiCreate,
    label: "Sarvam Doc AI create",
    isByok,
  })) as { job_id?: unknown; id?: unknown; status?: unknown; job_state?: unknown };

  const jobId = String(created?.job_id ?? created?.id ?? "").trim();
  if (!jobId) {
    throw new SarvamApiError(502, "DOC_AI_FAILED", "Sarvam Doc AI returned no job_id.");
  }

  const initialState = String(created?.status ?? created?.job_state ?? "").toLowerCase();
  if (DOC_AI_FAIL_STATES.has(initialState)) {
    throw new SarvamApiError(
      422,
      "DOC_AI_FAILED",
      `Sarvam Doc AI job ${jobId} ${initialState} immediately.`,
    );
  }

  let completed = DOC_AI_DONE_STATES.has(initialState);
  let lastState = initialState || "pending";
  const maxElapsedMs = params.maxDurationMs ?? DOC_AI_MAX_ELAPSED_MS;
  let pollIdx = 0;

  while (!completed && performance.now() - t0 < maxElapsedMs) {
    const delayMs =
      DOC_AI_POLL_SCHEDULE_MS[
        Math.min(pollIdx, DOC_AI_POLL_SCHEDULE_MS.length - 1)
      ];
    const remainingMs = maxElapsedMs - (performance.now() - t0);
    if (remainingMs <= 0) break;
    await new Promise((r) => setTimeout(r, Math.min(delayMs, remainingMs)));
    pollIdx += 1;

    const st = (await sarvamFetchJson({
      url: `${SARVAM_BASE}/doc-ai/v1/job/${jobId}/status`,
      init: { method: "GET", headers },
      timeoutMs: DEFAULT_TIMEOUTS_MS.docAiStatus,
      label: "Sarvam Doc AI status",
      isByok,
      maxRetries: 0,
    })) as { status?: unknown; job_state?: unknown; error?: unknown; message?: unknown };

    lastState = String(st?.status ?? st?.job_state ?? "").toLowerCase();
    if (DOC_AI_DONE_STATES.has(lastState)) {
      completed = true;
      break;
    }
    if (DOC_AI_FAIL_STATES.has(lastState)) {
      const reason = String(st?.error ?? st?.message ?? lastState).slice(0, 200);
      throw new SarvamApiError(
        422,
        "DOC_AI_FAILED",
        `Sarvam Doc AI job ${jobId} ${lastState}: ${reason}`,
      );
    }
  }

  if (!completed) {
    throw new SarvamApiError(
      504,
      "DOC_AI_TIMEOUT",
      `Sarvam Doc AI job ${jobId} timed out after ${Math.round((performance.now() - t0) / 1000)}s (last state: ${lastState}).`,
    );
  }

  const rawResults = await sarvamFetchJson({
    url: `${SARVAM_BASE}/doc-ai/v1/job/${jobId}/results`,
    init: { method: "GET", headers },
    timeoutMs: DEFAULT_TIMEOUTS_MS.docAiResults,
    label: "Sarvam Doc AI results",
    isByok,
  });

  const { text, pageCount } = extractDocAiText(rawResults);
  const partiallyCompleted = lastState === "partially_completed";
  return {
    data: { jobId, text, pageCount, partiallyCompleted, rawResults },
    latencyMs: Math.round(performance.now() - t0),
  };
}

/**
 * Calls Sarvam Mayura / Sarvam Translate (`POST /translate`).
 * Strictly adheres to public OpenAPI schema (no `enable_preprocessing`,
 * 1,000-char cap on `mayura:v1`, 2,000-char formal-only cap on `sarvam-translate:v1`).
 */
export async function sarvamTranslate(params: {
  input: string;
  sourceLanguageCode: SarvamLanguageCode | "auto";
  targetLanguageCode: SarvamLanguageCode;
  model?: TranslateModel;
  mode?: TranslateMode;
  speakerGender?: "Male" | "Female";
  outputScript?: TranslateOutputScript;
  numeralsFormat?: "international" | "native";
  apiKey?: string | null;
  timeoutMs?: number;
}): Promise<
  TimedResult<{
    translatedText: string;
    sourceLanguageCode: string;
    requestId: string | null;
    model: TranslateModel;
    mode: TranslateMode;
  }>
> {
  const t0 = performance.now();
  const { key, isByok } = resolveSarvamAuth(params.apiKey);
  const input = params.input.trim();
  const model: TranslateModel = params.model ?? "mayura:v1";
  const maxChars = model === "sarvam-translate:v1" ? SARVAM_TRANSLATE_MAX_CHARS : MAYURA_MAX_CHARS;

  if (!input) {
    throw new SarvamApiError(400, "BAD_REQUEST", "Text to translate cannot be empty.");
  }
  if (input.length > maxChars) {
    throw new SarvamApiError(
      400,
      "BAD_REQUEST",
      `Translation input exceeds ${maxChars} characters for ${model}.`,
    );
  }
  if (model === "sarvam-translate:v1" && params.sourceLanguageCode === "auto") {
    throw new SarvamApiError(
      400,
      "BAD_REQUEST",
      'Automatic source detection ("auto") is only supported by mayura:v1.',
    );
  }

  const mode: TranslateMode =
    model === "sarvam-translate:v1" ? "formal" : (params.mode ?? "modern-colloquial");

  const payload: Record<string, unknown> = {
    input,
    source_language_code: params.sourceLanguageCode,
    target_language_code: params.targetLanguageCode,
    model,
    mode,
    ...(params.speakerGender ? { speaker_gender: params.speakerGender } : {}),
    ...(params.numeralsFormat ? { numerals_format: params.numeralsFormat } : {}),
    ...(model === "mayura:v1" && params.outputScript !== undefined
      ? { output_script: params.outputScript }
      : {}),
  };

  const raw = await sarvamFetchJson({
    url: `${SARVAM_BASE}/translate`,
    init: {
      method: "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
    timeoutMs: params.timeoutMs ?? DEFAULT_TIMEOUTS_MS.translate,
    label: model === "sarvam-translate:v1" ? "Sarvam Translate" : "Sarvam Mayura",
    isByok,
  });

  const parsed = raw as {
    request_id?: unknown;
    translated_text?: unknown;
    source_language_code?: unknown;
  };
  const translatedText = String(parsed?.translated_text ?? "").trim();
  if (!translatedText) {
    throw new SarvamApiError(502, "UPSTREAM_ERROR", "Sarvam Translate returned an empty translation.");
  }

  return {
    data: {
      translatedText,
      sourceLanguageCode: String(parsed?.source_language_code ?? params.sourceLanguageCode),
      requestId: typeof parsed?.request_id === "string" ? parsed.request_id : null,
      model,
      mode,
    },
    latencyMs: Math.round(performance.now() - t0),
  };
}
