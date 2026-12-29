import { createHash } from "node:crypto";
import {
  appendExtractionNote,
  chooseHonorific,
  DOC_AI_PARTIAL_OCR_NOTE,
  evaluateCandidatePolicy,
  formatIstDate,
  MAX_PROBE_LINE,
  normalizeIndianPhone,
  normalizeThreeValued,
  readMonths,
  sanitizeValue,
} from "@/lib/policy";
import { buildResumeExtractionMessages } from "@/lib/prompts";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import { matchSampleCandidateByFileName } from "@/lib/sample-fixture";
import {
  createErrorResponse,
  extractJsonFromLlm,
  getByokHeader,
  handleRouteError,
  resolveSarvamAuth,
  SarvamApiError,
  sarvamChat,
  sarvamParseDocument,
} from "@/lib/sarvam";
import {
  LANGUAGE_PRESETS,
  MAX_UPLOAD_BYTES,
  type CandidateCriterionClaim,
  type CandidateFacts,
  type CandidateGender,
  type CandidateRecord,
  type CompiledJD,
  type LanguageMode,
  type ParseResumeResponse,
} from "@/lib/types";

export const maxDuration = 60;

const CACHE_SCHEMA_VERSION = "v2";
const CACHE_LIMIT = 64;

const ALLOWED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt"]);
const ALLOWED_MIME_PREFIXES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
];

interface CachedDocAiOcr {
  text: string;
  partiallyCompleted: boolean;
}

const parseCache = new Map<string, CandidateRecord>();
// Decoupled raw Doc AI OCR cache keyed by fileHash so JD edits reuse OCR with 0 Doc AI credits.
const docAiOcrCache = new Map<string, CachedDocAiOcr>();

function setBoundedDocAiCache(fileHash: string, entry: CachedDocAiOcr): void {
  if (docAiOcrCache.has(fileHash)) {
    docAiOcrCache.delete(fileHash);
  } else if (docAiOcrCache.size >= CACHE_LIMIT) {
    const oldestKey = docAiOcrCache.keys().next().value;
    if (oldestKey) docAiOcrCache.delete(oldestKey);
  }
  docAiOcrCache.set(fileHash, entry);
}

function getBoundedDocAiCache(fileHash: string): CachedDocAiOcr | null {
  const hit = docAiOcrCache.get(fileHash);
  if (!hit) return null;
  docAiOcrCache.delete(fileHash);
  docAiOcrCache.set(fileHash, hit);
  return hit;
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

function isSupportedResumeFile(file: File): boolean {
  const ext = getExtension(file.name || "");
  if (ALLOWED_EXTENSIONS.has(ext)) return true;
  const mime = (file.type || "").toLowerCase();
  return ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
}

function parseLanguageMode(raw: unknown): LanguageMode {
  if (typeof raw === "string" && raw in LANGUAGE_PRESETS) {
    return raw as LanguageMode;
  }
  return "hinglish";
}

function toNullableInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return Math.round(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

function toStringArray(value: unknown, maxItems = 12, itemLimit = 80): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((v) => sanitizeValue(v, itemLimit))
        .filter((v) => v.length > 0),
    ),
  ).slice(0, maxItems);
}

function normalizeGender(value: unknown): CandidateGender {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "male" || s === "female") return s;
  return "unknown";
}

function normalizeGenderBasis(value: unknown): "stated" | "name" | "unknown" {
  const s = String(value ?? "").trim().toLowerCase();
  if (s === "stated" || s === "name") return s;
  return "unknown";
}

function normalizeExtractedFacts(
  raw: Record<string, unknown>,
  compiledJd: CompiledJD,
): CandidateFacts {
  const gender = normalizeGender(raw.gender);
  const honorific = chooseHonorific(gender);

  const rawClaims =
    raw.criterionClaims && typeof raw.criterionClaims === "object"
      ? (raw.criterionClaims as Record<string, unknown>)
      : {};

  const criterionClaims: Record<string, CandidateCriterionClaim> = {};
  for (const criterion of compiledJd.criteria) {
    const entry = rawClaims[criterion.id];
    if (entry && typeof entry === "object") {
      const claimObj = entry as Record<string, unknown>;
      criterionClaims[criterion.id] = {
        status: normalizeThreeValued(claimObj.status),
        evidence: sanitizeValue(claimObj.evidence, 140),
        months: readMonths(claimObj.months),
      };
    } else {
      criterionClaims[criterion.id] = {
        status: "unknown",
        evidence: "",
      };
    }
  }

  return {
    name: sanitizeValue(raw.name, 80) || null,
    spokenName: sanitizeValue(raw.spokenName, 40) || null,
    phone: sanitizeValue(raw.phone, 60) || null,
    email: sanitizeValue(raw.email, 100) || null,
    location: sanitizeValue(raw.location, 80) || null,
    gender,
    genderBasis: normalizeGenderBasis(raw.genderBasis),
    honorific,
    highestQualification: sanitizeValue(raw.highestQualification, 80) || null,
    totalExperienceMonths: toNullableInt(raw.totalExperienceMonths),
    relevantExperienceMonths: toNullableInt(raw.relevantExperienceMonths),
    currentOrLastRole: sanitizeValue(raw.currentOrLastRole, 80) || null,
    skills: toStringArray(raw.skills, 15, 50),
    languages: toStringArray(raw.languages, 8, 30),
    shiftAvailability: normalizeThreeValued(raw.shiftAvailability),
    noticePeriodDays: toNullableInt(raw.noticePeriodDays),
    highlights: toStringArray(raw.highlights, 4, 140),
    probeLine: sanitizeValue(raw.probeLine, MAX_PROBE_LINE) || null,
    probeTopic: sanitizeValue(raw.probeTopic, 60) || null,
    extractionNotes: sanitizeValue(raw.extractionNotes, 160) || null,
    criterionClaims,
  };
}

function setBoundedCache(key: string, candidate: CandidateRecord): void {
  if (parseCache.size >= CACHE_LIMIT) {
    const oldestKey = parseCache.keys().next().value;
    if (oldestKey) parseCache.delete(oldestKey);
  }
  parseCache.set(key, candidate);
}

function fallbackNameFromFileName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b(cv|resume|profile|final|updated)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return sanitizeValue(base, 60) || "Unnamed Candidate";
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const byokHeader = getByokHeader(request.headers);
    // Strict BYOK validation even on cached paths
    if (byokHeader !== null) {
      resolveSarvamAuth(byokHeader);
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES + 256 * 1024) {
        return createErrorResponse(
          413,
          "PAYLOAD_TOO_LARGE",
          "Upload exceeds the 4 MB limit. Compress the PDF or upload a smaller resume.",
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Request must be multipart/form-data with 'file' and 'compiledJd'.",
      );
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return createErrorResponse(400, "BAD_REQUEST", "Missing resume 'file' in upload.");
    }
    if (fileEntry.size === 0) {
      return createErrorResponse(400, "BAD_REQUEST", "Uploaded resume file is empty.");
    }
    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return createErrorResponse(
        413,
        "PAYLOAD_TOO_LARGE",
        `Resume file is ${(fileEntry.size / (1024 * 1024)).toFixed(1)} MB; maximum allowed size is 4 MB.`,
      );
    }
    if (!isSupportedResumeFile(fileEntry)) {
      return createErrorResponse(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Unsupported file type. Upload a PDF, PNG, JPG, WEBP, or TXT resume.",
      );
    }

    const compiledJdRaw = formData.get("compiledJd");
    if (typeof compiledJdRaw !== "string" || !compiledJdRaw.trim()) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Missing 'compiledJd' JSON string in upload.",
      );
    }

    let compiledJd: CompiledJD;
    try {
      compiledJd = JSON.parse(compiledJdRaw) as CompiledJD;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "'compiledJd' must be valid JSON.");
    }
    if (!compiledJd?.roleTitle || !Array.isArray(compiledJd.criteria)) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "'compiledJd' must include roleTitle and criteria array.",
      );
    }

    const language = parseLanguageMode(formData.get("language"));
    const fileName = sanitizeValue(fileEntry.name || "resume.pdf", 120) || "resume.pdf";

    // 0-credit sample resume match when using bundled sample file name + criteria
    const sampleCandidate = matchSampleCandidateByFileName(fileName);
    if (
      sampleCandidate &&
      compiledJd.criteria.every((c) =>
        sampleCandidate.flags.some((f) => f.criterionId === c.id),
      )
    ) {
      const payload: ParseResumeResponse = {
        candidate: sampleCandidate,
        cached: true,
        latency: { docAiMs: 0, llmMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const fileHash = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
    const jdSignature = createHash("sha256")
      .update(
        JSON.stringify({
          roleTitle: compiledJd.roleTitle,
          criteria: compiledJd.criteria.map((c) => ({
            id: c.id,
            label: c.label,
            required: c.required,
          })),
          language,
          v: CACHE_SCHEMA_VERSION,
        }),
      )
      .digest("hex")
      .slice(0, 12);
    const cacheKey = `${fileHash}:${jdSignature}`;

    const cached = parseCache.get(cacheKey);
    if (cached) {
      const payload: ParseResumeResponse = {
        candidate: { ...structuredClone(cached), cached: true },
        cached: true,
        latency: { docAiMs: 0, llmMs: 0, totalMs: Math.round(performance.now() - t0) },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const { isByok } = resolveSarvamAuth(byokHeader);
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "parse-resume",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Too many resume parses from this IP. Wait a moment or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    // 1. Extract plain resume text (decoupled fileHash OCR cache -> Sarvam Doc AI; UTF-8 for .txt)
    let resumeText = "";
    let partiallyCompleted = false;
    let docAiMs = 0;
    const isPlainText =
      getExtension(fileName) === ".txt" ||
      (fileEntry.type || "").toLowerCase().startsWith("text/plain");

    if (isPlainText) {
      resumeText = new TextDecoder("utf-8").decode(bytes).trim();
    } else {
      const cachedOcr = getBoundedDocAiCache(fileHash);
      if (cachedOcr) {
        resumeText = cachedOcr.text;
        partiallyCompleted = cachedOcr.partiallyCompleted;
        docAiMs = 0;
      } else {
        const docRes = await sarvamParseDocument({
          fileBlob: new Blob([bytes], { type: fileEntry.type || "application/pdf" }),
          fileName,
          languageCode: "en-IN",
          apiKey: byokHeader,
        });
        resumeText = docRes.data.text;
        partiallyCompleted = docRes.data.partiallyCompleted;
        docAiMs = docRes.latencyMs;
        if (resumeText) {
          setBoundedDocAiCache(fileHash, { text: resumeText, partiallyCompleted });
        }
      }
    }

    if (!resumeText) {
      return createErrorResponse(
        422,
        "DOC_AI_FAILED",
        "Could not extract readable text from this resume. Try a clearer PDF or image.",
      );
    }

    // 2. Facts-only extraction via Sarvam 105B with explicit IST date injection
    const istDate = formatIstDate(new Date());
    const extractionMessages = buildResumeExtractionMessages({
      compiledJd,
      resumeText,
      istDate,
      language,
    });
    let extractRes!: Awaited<ReturnType<typeof sarvamChat>>;
    let parsedFactsRaw!: Record<string, unknown>;
    for (let attempt = 0; attempt < 2; attempt++) {
      extractRes = await sarvamChat({
        messages: extractionMessages,
        temperature: attempt === 0 ? 0.1 : 0.05,
        maxTokens: attempt === 0 ? 2200 : 2800,
        responseFormat: { type: "json_object" },
        timeoutMs: 18_000,
        apiKey: byokHeader,
      });
      try {
        parsedFactsRaw = extractJsonFromLlm<Record<string, unknown>>(
          extractRes.data.content,
          "Resume Facts Extractor (105B)",
        );
        break;
      } catch (err) {
        const isBadJson =
          err instanceof SarvamApiError && err.code === "UPSTREAM_ERROR";
        if (attempt === 0 && isBadJson) continue;
        throw err;
      }
    }
    const facts = normalizeExtractedFacts(parsedFactsRaw, compiledJd);
    if (partiallyCompleted) {
      facts.extractionNotes = appendExtractionNote(
        facts.extractionNotes,
        DOC_AI_PARTIAL_OCR_NOTE,
      );
    }

    // 3. Pure deterministic phone normalization + 3-valued policy evaluation
    const phoneResult = normalizeIndianPhone(facts.phone);
    const normalizedPhone = phoneResult.normalized;
    facts.phone = normalizedPhone || facts.phone;

    const policy = evaluateCandidatePolicy({
      compiledJd,
      facts,
      phoneNormalized: normalizedPhone,
      parseOk: true,
    });

    const totalMs = Math.round(performance.now() - t0);
    const candidate: CandidateRecord = {
      id: `cand-${fileHash.slice(0, 12)}`,
      name: facts.name || fallbackNameFromFileName(fileName),
      phone: normalizedPhone,
      fileName,
      status: policy.initialStatus,
      flags: policy.flags,
      probeQuestions: policy.probeQuestions,
      facts,
      resumeHash: fileHash,
      resumeText: resumeText.slice(0, 6000),
      cached: false,
      isSample: false,
      parseLatencyMs: {
        docAiMs,
        llmMs: extractRes.latencyMs,
        totalMs,
      },
    };

    setBoundedCache(cacheKey, candidate);

    const payload: ParseResumeResponse = {
      candidate,
      cached: false,
      latency: {
        docAiMs,
        llmMs: extractRes.latencyMs,
        totalMs,
        ...(extractRes.data.usage?.cachedTokens !== undefined
          ? { cachedTokens: extractRes.data.usage.cachedTokens }
          : {}),
        ...(extractRes.data.usage?.promptTokens !== undefined
          ? { promptTokens: extractRes.data.usage.promptTokens }
          : {}),
      },
    };
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
