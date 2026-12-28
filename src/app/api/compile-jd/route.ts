import { createHash } from "node:crypto";
import { sanitizeValue } from "@/lib/policy";
import { buildJdCompilerMessages } from "@/lib/prompts";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import { matchSampleCompiledJd } from "@/lib/sample-fixture";
import {
  createErrorResponse,
  extractJsonFromLlm,
  getByokHeader,
  handleRouteError,
  resolveSarvamAuth,
  sarvamChat,
} from "@/lib/sarvam";
import type {
  CompileJdRequest,
  CompileJdResponse,
  CompiledCriterion,
  CompiledJD,
  Stage2Type,
} from "@/lib/types";

export const maxDuration = 30;

const MAX_JD_CHARS = 12_000;
const MIN_JD_CHARS = 20;
const CACHE_LIMIT = 64;

const compiledJdCache = new Map<string, CompiledJD>();

function slugifyCriterionId(raw: unknown, fallbackIndex: number): string {
  const slug = String(raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return slug || `criterion_${fallbackIndex + 1}`;
}

function normalizeCompiledJd(raw: Record<string, unknown>, jdText: string): CompiledJD {
  const roleTitle = sanitizeValue(raw.roleTitle, 80) || "Hiring Role";
  const summary =
    sanitizeValue(raw.summary, 280) ||
    sanitizeValue(jdText.split(/\n+/)[0], 200) ||
    "Role compiled from pasted job description.";

  const rawCriteria = Array.isArray(raw.criteria) ? raw.criteria : [];
  const usedIds = new Set<string>();
  const criteria: CompiledCriterion[] = [];

  for (let i = 0; i < rawCriteria.length && criteria.length < 6; i++) {
    const item = rawCriteria[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const label = sanitizeValue(obj.label, 80);
    if (!label) continue;
    let id = slugifyCriterionId(obj.id ?? label, i);
    while (usedIds.has(id)) {
      id = `${id}_${i + 1}`;
    }
    usedIds.add(id);
    criteria.push({
      id,
      label,
      required: typeof obj.required === "boolean" ? obj.required : i < 3,
      probeHint:
        sanitizeValue(obj.probeHint, 140) ||
        `Ask the candidate directly about ${label}.`,
    });
  }

  if (criteria.length === 0) {
    criteria.push(
      {
        id: "relevant_experience",
        label: `Relevant experience for ${roleTitle}`,
        required: true,
        probeHint: "Ask about their recent hands-on work relevant to this role.",
      },
      {
        id: "communication_clarity",
        label: "Clear phone communication in role language",
        required: true,
        probeHint: "Evaluate clarity and structure across their spoken answers.",
      },
      {
        id: "availability_location",
        label: "Location and shift availability",
        required: true,
        probeHint: "Confirm work location, shift timing, and joining timeline.",
      },
    );
  }

  const stage2Type: Stage2Type = raw.stage2Type === "scenario" ? "scenario" : "roleplay";
  const stage2Enabled = typeof raw.stage2Enabled === "boolean" ? raw.stage2Enabled : true;
  const stage2Brief =
    sanitizeValue(raw.stage2Brief, 360) ||
    (stage2Type === "roleplay"
      ? `Simulate a brief customer call relevant to ${roleTitle} where the counterpart raises one realistic objection and expects a clear next step.`
      : `Walk through a short real-world operational or technical issue relevant to ${roleTitle} and diagnose the root cause step by step.`);

  const rawKeyterms = Array.isArray(raw.keyterms) ? raw.keyterms : [];
  const keyterms = Array.from(
    new Set(
      rawKeyterms
        .map((k) => sanitizeValue(k, 40))
        .filter((k) => k.length > 0),
    ),
  ).slice(0, 20);

  return {
    roleTitle,
    summary,
    criteria,
    stage2Enabled,
    stage2Type,
    stage2Brief,
    keyterms,
    rawJd: jdText.trim(),
  };
}

function setBoundedCache(key: string, value: CompiledJD): void {
  if (compiledJdCache.size >= CACHE_LIMIT) {
    const oldestKey = compiledJdCache.keys().next().value;
    if (oldestKey) compiledJdCache.delete(oldestKey);
  }
  compiledJdCache.set(key, value);
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const byokHeader = getByokHeader(request.headers);
    // Strict BYOK validation even on cached paths: blank header must never fall back
    if (byokHeader !== null) {
      resolveSarvamAuth(byokHeader);
    }

    let body: Partial<CompileJdRequest>;
    try {
      body = (await request.json()) as Partial<CompileJdRequest>;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }

    const jdText = typeof body?.jdText === "string" ? body.jdText.trim() : "";
    if (jdText.length < MIN_JD_CHARS) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        `Paste at least ${MIN_JD_CHARS} characters of a Job Description to compile.`,
      );
    }
    if (jdText.length > MAX_JD_CHARS) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        `Job Description exceeds ${MAX_JD_CHARS} characters. Trim it and try again.`,
      );
    }

    // 0-credit sample JD hit
    const sampleHit = matchSampleCompiledJd(jdText);
    if (sampleHit) {
      const payload: CompileJdResponse = {
        compiledJd: sampleHit,
        cached: true,
        latency: { llmMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const jdHash = createHash("sha256").update(jdText).digest("hex").slice(0, 24);
    const cachedJd = compiledJdCache.get(jdHash);
    if (cachedJd) {
      const payload: CompileJdResponse = {
        compiledJd: structuredClone(cachedJd),
        cached: true,
        latency: { llmMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const { isByok } = resolveSarvamAuth(byokHeader);
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "compile-jd",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Too many JD compilations from this IP. Wait a moment or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    const chatRes = await sarvamChat({
      messages: buildJdCompilerMessages(jdText),
      temperature: 0.15,
      maxTokens: 900,
      responseFormat: { type: "json_object" },
      apiKey: byokHeader,
    });

    const parsed = extractJsonFromLlm<Record<string, unknown>>(
      chatRes.data.content,
      "JD Compiler (105B)",
    );
    const compiledJd = normalizeCompiledJd(parsed, jdText);
    setBoundedCache(jdHash, compiledJd);

    const payload: CompileJdResponse = {
      compiledJd,
      cached: false,
      latency: {
        llmMs: chatRes.latencyMs,
        totalMs: Math.round(performance.now() - t0),
        ...(chatRes.data.usage?.cachedTokens !== undefined
          ? { cachedTokens: chatRes.data.usage.cachedTokens }
          : {}),
        ...(chatRes.data.usage?.promptTokens !== undefined
          ? { promptTokens: chatRes.data.usage.promptTokens }
          : {}),
      },
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
