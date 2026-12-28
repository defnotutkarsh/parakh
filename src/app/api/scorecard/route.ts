import {
  applyPrismCriterionFallback,
  computeDeterministicVerdict,
  countCandidateTurns,
  MIN_CANDIDATE_TURNS_FOR_VERDICT,
  normalizeThreeValued,
  reconcileCandidateCriteria,
  sanitizeValue,
  type PrismCriterionSignal,
} from "@/lib/policy";
import {
  buildPrismScorecardQuestions,
  buildPrismScorecardState,
  buildScorecardQuotesMessages,
} from "@/lib/prompts";
import { checkRequestRateLimit } from "@/lib/ratelimit";
import {
  createErrorResponse,
  extractJsonFromLlm,
  getByokHeader,
  handleRouteError,
  prismChoiceProbability,
  prismConfidenceFloat,
  prismProbabilitiesArray,
  prismScoreToPct,
  resolveSarvamAuth,
  sarvamChat,
  sarvamPrism,
} from "@/lib/sarvam";
import type {
  PolicyFlag,
  PrismScorecard,
  ScorecardRequest,
  ScorecardResponse,
  TranscriptTurn,
} from "@/lib/types";

export const maxDuration = 60;

function normalizeForQuoteCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Keeps only quotes grounded in actual candidate utterances so fabricated quotes
 * never reach the recruiter scorecard. Falls back to top substantive candidate turns.
 */
function groundVerbatimQuotes(
  rawQuotes: unknown,
  transcript: TranscriptTurn[],
): string[] {
  const candidateLines = transcript
    .filter((t) => t.role === "candidate" && t.text.trim().length > 0)
    .map((t) => t.text.trim());

  if (candidateLines.length === 0) return [];

  const normalizedCorpus = candidateLines.map(normalizeForQuoteCheck).join(" ");
  const grounded: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawQuotes)) {
    for (const item of rawQuotes) {
      if (grounded.length >= 4) break;
      const q = sanitizeValue(item, 220);
      if (q.length < 8) continue;
      const norm = normalizeForQuoteCheck(q);
      if (norm.length < 6 || seen.has(norm)) continue;
      if (normalizedCorpus.includes(norm)) {
        seen.add(norm);
        grounded.push(q);
      }
    }
  }

  if (grounded.length > 0) return grounded;

  // Fallback: take up to 3 longest real candidate lines verbatim
  return [...candidateLines]
    .sort((a, b) => b.length - a.length)
    .slice(0, 3)
    .map((line) => sanitizeValue(line, 220));
}

function mergeUpdatedFlags(
  originalFlags: PolicyFlag[],
  rawUpdates: unknown,
): PolicyFlag[] {
  if (!rawUpdates || typeof rawUpdates !== "object") {
    return originalFlags;
  }
  const updates = rawUpdates as Record<string, unknown>;
  return originalFlags.map((flag) => {
    const entry = updates[flag.criterionId];
    if (!entry || typeof entry !== "object") return flag;
    const obj = entry as Record<string, unknown>;
    const nextStatus = normalizeThreeValued(obj.status);
    const nextEvidence = sanitizeValue(obj.evidence, 160);
    return {
      ...flag,
      status: nextStatus,
      evidence: nextEvidence || flag.evidence,
    };
  });
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const byokHeader = getByokHeader(request.headers);
    const { isByok } = resolveSarvamAuth(byokHeader);

    let body: Partial<ScorecardRequest>;
    try {
      body = (await request.json()) as Partial<ScorecardRequest>;
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }

    if (!body?.compiledJd?.roleTitle || !Array.isArray(body.compiledJd.criteria)) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Missing valid 'compiledJd' in scorecard request.",
      );
    }
    if (!body.candidate || typeof body.candidate.name !== "string") {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Missing valid 'candidate' context in scorecard request.",
      );
    }

    const transcript = Array.isArray(body.transcript) ? body.transcript : [];
    const reconciled = reconcileCandidateCriteria({
      compiledJd: body.compiledJd,
      flags: Array.isArray(body.candidate.flags) ? body.candidate.flags : [],
      probeQuestions: Array.isArray(body.candidate.probeQuestions)
        ? body.candidate.probeQuestions
        : [],
      facts: body.candidate.facts,
    });
    const flags = reconciled.flags;
    const stageReached = body.stageReached === 2 ? 2 : 1;
    const stage2Enabled = body.compiledJd.stage2Enabled ?? true;

    // 1. Short-call guard (<2 substantive candidate turns): 0 credits spent -> deterministic HOLD
    const candidateTurnCount = countCandidateTurns(transcript);
    if (candidateTurnCount < MIN_CANDIDATE_TURNS_FOR_VERDICT) {
      const verdictOut = computeDeterministicVerdict({
        flags,
        scores: { roleFit: 0, communication: 0, appliedRound: 0 },
        transcript,
        stage2Enabled,
        stageReached,
      });

      const scorecard: PrismScorecard = {
        verdict: verdictOut.verdict,
        scores: {
          roleFit: 0,
          communication: 0,
          appliedRound: 0,
          policyMatch: verdictOut.policyMatch,
        },
        confidences: {
          roleFit: 0,
          communication: 0,
          appliedRound: 0,
        },
        probabilities: {
          roleFit: [0, 0, 0, 0, 0],
          communication: [0, 0, 0, 0, 0],
          appliedRound: [0, 0, 0, 0, 0],
        },
        quotes: groundVerbatimQuotes([], transcript),
        policyReasons: verdictOut.policyReasons,
        candidateTurns: verdictOut.candidateTurns,
        shortCallGuardTriggered: true,
        updatedFlags: flags,
      };

      const payload: ScorecardResponse = {
        scorecard,
        candidateStatus: verdictOut.candidateStatus,
        latency: {
          prismMs: 0,
          llmMs: 0,
          totalMs: Math.round(performance.now() - t0),
        },
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    // Rate-limit live scorecard generation (BYOK bypassed)
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "scorecard",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Scorecard rate limit reached for this IP. Wait briefly or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    // 2. Run calibrated Sarvam Prism rubric (+ unknown required criterion fallback) + Sarvam 105B verbatim quote audit in parallel
    // Promise.allSettled guarantees a 105B hiccup never drops the calibrated Prism scorecard.
    const unknownRequiredFlags = flags.filter(
      (f) => f.required !== false && f.status === "unknown",
    );
    const [prismSettled, quotesSettled] = await Promise.allSettled([
      sarvamPrism({
        state: buildPrismScorecardState({
          compiledJd: body.compiledJd,
          candidateName: body.candidate.name,
          flags,
          transcript,
          stageReached,
        }),
        questions: buildPrismScorecardQuestions(stage2Enabled, unknownRequiredFlags),
        apiKey: byokHeader,
      }),
      sarvamChat({
        messages: buildScorecardQuotesMessages({
          compiledJd: body.compiledJd,
          candidateName: body.candidate.name,
          flags,
          transcript,
        }),
        temperature: 0.1,
        maxTokens: 700,
        responseFormat: { type: "json_object" },
        timeoutMs: 14_000,
        apiKey: byokHeader,
      }),
    ]);

    if (prismSettled.status === "rejected") {
      throw prismSettled.reason;
    }
    const prismRes = prismSettled.value;

    const pAnswers = prismRes.data.answers;
    const roleFit = prismScoreToPct(pAnswers.role_fit, 5);
    const communication = prismScoreToPct(pAnswers.communication, 5);
    const appliedRound = prismScoreToPct(pAnswers.applied_round, 5);

    // 0..1 floats matching Frontend ScorecardColumn (`conf * 100`)
    const confidences = {
      roleFit: prismConfidenceFloat(pAnswers.role_fit),
      communication: prismConfidenceFloat(pAnswers.communication),
      appliedRound: prismConfidenceFloat(pAnswers.applied_round),
    };

    const probabilities = {
      roleFit: prismProbabilitiesArray(pAnswers.role_fit, 5),
      communication: prismProbabilitiesArray(pAnswers.communication, 5),
      appliedRound: prismProbabilitiesArray(pAnswers.applied_round, 5),
    };

    let quotes: string[] = [];
    let updatedFlags: PolicyFlag[] = flags;
    let llmMs = 0;
    let cachedTokens: number | undefined;
    let promptTokens: number | undefined;

    if (quotesSettled.status === "fulfilled") {
      const quotesRes = quotesSettled.value;
      llmMs = quotesRes.latencyMs;
      cachedTokens = quotesRes.data.usage?.cachedTokens;
      promptTokens = quotesRes.data.usage?.promptTokens;
      try {
        const parsedAudit = extractJsonFromLlm<Record<string, unknown>>(
          quotesRes.data.content,
          "Scorecard Audit (105B)",
        );
        quotes = groundVerbatimQuotes(parsedAudit.quotes, transcript);
        updatedFlags = mergeUpdatedFlags(flags, parsedAudit.criterionUpdates);
      } catch {
        // Never fail the scorecard on malformed 105B JSON; ground directly from real lines
        quotes = groundVerbatimQuotes([], transcript);
        updatedFlags = flags;
      }
    } else {
      // 105B timed out or errored — preserve full Prism scorecard with verbatim fallback quotes
      quotes = groundVerbatimQuotes([], transcript);
      updatedFlags = flags;
    }

    // Apply Prism choice fallback ONLY when 105B failed or left an unknown required criterion unchanged
    if (unknownRequiredFlags.length > 0) {
      const prismSignals: Record<string, PrismCriterionSignal> = {};
      for (const flag of unknownRequiredFlags) {
        const answer = pAnswers[`crit_${flag.criterionId}`];
        if (answer?.type === "choice") {
          prismSignals[flag.criterionId] = {
            choice: answer.choice,
            probability: prismChoiceProbability(answer, answer.choice),
          };
        }
      }
      updatedFlags = applyPrismCriterionFallback(updatedFlags, prismSignals);
    }

    // 3. Deterministic policy verdict
    const verdictOut = computeDeterministicVerdict({
      flags,
      updatedFlags,
      scores: { roleFit, communication, appliedRound },
      transcript,
      stage2Enabled,
      stageReached,
    });

    const scorecard: PrismScorecard = {
      verdict: verdictOut.verdict,
      scores: {
        roleFit,
        communication,
        appliedRound,
        policyMatch: verdictOut.policyMatch,
      },
      confidences,
      probabilities,
      quotes,
      policyReasons: verdictOut.policyReasons,
      candidateTurns: verdictOut.candidateTurns,
      shortCallGuardTriggered: verdictOut.shortCallGuardTriggered,
      updatedFlags,
    };

    const payload: ScorecardResponse = {
      scorecard,
      candidateStatus: verdictOut.candidateStatus,
      latency: {
        prismMs: prismRes.latencyMs,
        llmMs,
        totalMs: Math.round(performance.now() - t0),
        ...(cachedTokens !== undefined ? { cachedTokens } : {}),
        ...(promptTokens !== undefined ? { promptTokens } : {}),
      },
    };

    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
