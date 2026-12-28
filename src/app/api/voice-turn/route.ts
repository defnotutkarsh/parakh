import {
  boundCallTranscript,
  buildTurnKeyterms,
  chooseHonorific,
  countCandidateTurns,
  isOffTopicForStage,
  reconcileCandidateCriteria,
  sanitizeValue,
  shouldStartStage2,
  shouldWrapUpRoute,
  spokenExperience,
} from "@/lib/policy";
import {
  buildClosingLine,
  buildEmptyAudioRetryLine,
  buildOpeningLine,
  buildPrismStageGateQuestions,
  buildPrismStageGateState,
  buildStage1SystemPrompt,
  buildStage1TurnDirective,
  buildStage2IsolatedSystemPrompt,
  buildStage2TurnDirective,
  sanitizeSpokenReply,
} from "@/lib/prompts";
import {
  checkCallRequestBudget,
  checkRequestRateLimit,
  checkSessionTurnCap,
  getMaxTurnsForSession,
  isSpeakableText,
} from "@/lib/ratelimit";
import {
  createErrorResponse,
  getByokHeader,
  handleRouteError,
  prismChoiceProbability,
  prismConfidenceFloat,
  prismScoreToPct,
  resolveSarvamAuth,
  sarvamChat,
  sarvamPrism,
  sarvamStt,
  sarvamTts,
  type ChatMessage,
  type PrismAnswer,
} from "@/lib/sarvam";
import { readCallToken, signCallToken, startCallTicket } from "@/lib/turn-token";
import {
  LANGUAGE_PRESETS,
  MAX_UPLOAD_BYTES,
  type InterviewStage,
  type LanguageMode,
  type LatencyBreakdown,
  type PrismGateSnapshot,
  type PrismStageRoute,
  type Stage2Type,
  type TranscriptTurn,
  type VoiceTurnMode,
  type VoiceTurnResponse,
  type VoiceTurnSessionState,
} from "@/lib/types";

export const maxDuration = 60;

const MIN_AUDIO_BYTES = 200;

function parseLanguage(raw: unknown): LanguageMode {
  if (typeof raw === "string" && raw in LANGUAGE_PRESETS) {
    return raw as LanguageMode;
  }
  return "hinglish";
}

function parseStageRoute(raw: unknown): PrismStageRoute {
  if (raw === "start_stage2" || raw === "wrap_up" || raw === "probe_more") {
    return raw;
  }
  return "probe_more";
}

function getNoulScore(answer: PrismAnswer | undefined): number {
  if (!answer || answer.type !== "noul" || typeof answer.noul !== "number") {
    return 0;
  }
  return Math.round(Math.max(0, Math.min(1, answer.noul)) * 1000) / 1000;
}

function validateSessionState(raw: unknown): VoiceTurnSessionState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<VoiceTurnSessionState>;
  if (!s.compiledJd?.roleTitle || !Array.isArray(s.compiledJd.criteria)) return null;
  if (!s.candidate || typeof s.candidate.name !== "string") return null;
  const reconciled = reconcileCandidateCriteria({
    compiledJd: s.compiledJd,
    flags: Array.isArray(s.candidate.flags) ? s.candidate.flags : [],
    probeQuestions: Array.isArray(s.candidate.probeQuestions) ? s.candidate.probeQuestions : [],
    facts: s.candidate.facts,
  });
  return {
    compiledJd: s.compiledJd,
    candidate: {
      id: String(s.candidate.id || "candidate"),
      name: s.candidate.name,
      flags: reconciled.flags,
      probeQuestions: reconciled.probeQuestions,
      facts: s.candidate.facts,
    },
    language: parseLanguage(s.language),
    stage: s.stage === 2 ? 2 : 1,
    stage2Enabled:
      typeof s.stage2Enabled === "boolean"
        ? s.stage2Enabled
        : s.compiledJd.stage2Enabled,
    stage2Type:
      s.stage2Type === "scenario" || s.stage2Type === "roleplay"
        ? s.stage2Type
        : s.compiledJd.stage2Type,
    turnCount:
      typeof s.turnCount === "number" && Number.isFinite(s.turnCount) && s.turnCount >= 0
        ? Math.floor(s.turnCount)
        : 0,
    transcript: Array.isArray(s.transcript) ? s.transcript : [],
    callToken: typeof s.callToken === "string" ? s.callToken : undefined,
  };
}

interface ParsedVoiceRequest {
  mode: VoiceTurnMode;
  state: VoiceTurnSessionState;
  audioBlob?: Blob;
  audioFileName?: string;
  candidateText?: string;
}

async function parseVoiceTurnRequest(request: Request): Promise<ParsedVoiceRequest | Response> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > MAX_UPLOAD_BYTES + 512 * 1024) {
      return createErrorResponse(
        413,
        "PAYLOAD_TOO_LARGE",
        "Voice turn payload exceeds the 4 MB limit. Keep each spoken turn under 25 seconds.",
      );
    }
  }

  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "Invalid multipart/form-data payload.");
    }

    const modeRaw = String(formData.get("mode") ?? "turn").trim().toLowerCase();
    const mode: VoiceTurnMode = modeRaw === "start" ? "start" : "turn";

    const stateRaw = formData.get("state");
    if (typeof stateRaw !== "string" || !stateRaw.trim()) {
      return createErrorResponse(400, "BAD_REQUEST", "Missing 'state' JSON in form data.");
    }
    let parsedState: unknown;
    try {
      parsedState = JSON.parse(stateRaw);
    } catch {
      return createErrorResponse(400, "BAD_REQUEST", "'state' must be valid JSON.");
    }
    const state = validateSessionState(parsedState);
    if (!state) {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "'state' must include compiledJd and candidate context.",
      );
    }

    const audioEntry = formData.get("audio");
    let audioBlob: Blob | undefined;
    let audioFileName: string | undefined;
    if (audioEntry instanceof Blob) {
      if (audioEntry.size > MAX_UPLOAD_BYTES) {
        return createErrorResponse(
          413,
          "PAYLOAD_TOO_LARGE",
          `Audio clip is ${(audioEntry.size / (1024 * 1024)).toFixed(1)} MB; maximum allowed is 4 MB.`,
        );
      }
      audioBlob = audioEntry;
      audioFileName = audioEntry instanceof File && audioEntry.name ? audioEntry.name : "turn.webm";
    }

    const textEntry = formData.get("candidateText");
    const candidateText = typeof textEntry === "string" ? textEntry.trim() : undefined;

    return { mode, state, audioBlob, audioFileName, candidateText };
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return createErrorResponse(
      400,
      "BAD_REQUEST",
      "Request must be JSON ({ mode, state }) or multipart/form-data.",
    );
  }

  const mode: VoiceTurnMode = body.mode === "start" ? "start" : "turn";
  const state = validateSessionState(body.state);
  if (!state) {
    return createErrorResponse(
      400,
      "BAD_REQUEST",
      "'state' must include compiledJd and candidate context.",
    );
  }

  const candidateText =
    typeof body.candidateText === "string" ? body.candidateText.trim() : undefined;

  return { mode, state, candidateText };
}

function buildConversationMessages(
  turns: TranscriptTurn[],
  filterStage?: InterviewStage,
): ChatMessage[] {
  const filtered = filterStage ? turns.filter((t) => t.stage === filterStage) : turns;
  const messages: ChatMessage[] = [];
  for (const turn of filtered) {
    const text = turn.text.trim();
    if (!text) continue;
    const role: "assistant" | "user" =
      turn.role === "interviewer" ? "assistant" : "user";
    const prev = messages[messages.length - 1];
    if (prev && prev.role === role) {
      prev.content = `${prev.content}\n${text}`;
    } else {
      messages.push({ role, content: text });
    }
  }
  return messages;
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const byokHeader = getByokHeader(request.headers);
    const { isByok } = resolveSarvamAuth(byokHeader);

    const parsed = await parseVoiceTurnRequest(request);
    if (parsed instanceof Response) return parsed;

    const { mode, state, audioBlob, audioFileName, candidateText } = parsed;
    const language = state.language;
    const stage2Enabled = state.stage2Enabled ?? state.compiledJd.stage2Enabled ?? true;
    const stage2Type: Stage2Type = state.stage2Type ?? state.compiledJd.stage2Type ?? "roleplay";
    const maxTurns = getMaxTurnsForSession(isByok);
    const honorific =
      state.candidate.facts?.honorific ??
      chooseHonorific(state.candidate.facts?.gender);

    // Sliding-window per-IP rate limit (automatically bypassed for BYOK)
    const rl = checkRequestRateLimit({
      headers: request.headers,
      bucket: "voice-turn",
      isByok,
    });
    if (!rl.allowed) {
      return createErrorResponse(
        429,
        "RATE_LIMITED",
        "Voice turn rate limit reached for this IP. Wait briefly or add your own Sarvam API key in BYOK settings.",
        { retryAfterSec: rl.retryAfterSec, canUseByok: true },
      );
    }

    // The server's own key signs the turn count. Calls on the caller's key get a token
    // too (when there is one), so removing that key mid-call does not break the call.
    const signingKey = process.env.SARVAM_API_KEY?.trim();
    const ticket =
      signingKey && mode === "turn"
        ? readCallToken(state.callToken, signingKey)
        : startCallTicket();
    const issueCallToken = (turnCount: number): string | undefined =>
      signingKey && ticket
        ? signCallToken({ ...ticket, turnCount }, signingKey)
        : undefined;

    // --- MODE: START (0 LLM/STT/Prism credits — deterministic human opener + Bulbul MP3) ---
    if (mode === "start") {
      const openerText = buildOpeningLine({
        candidateName: state.candidate.name,
        spokenName: state.candidate.facts?.spokenName,
        roleTitle: state.compiledJd.roleTitle,
        language,
        honorific,
      });

      const tts = await sarvamTts({
        text: openerText,
        language,
        apiKey: byokHeader,
      });

      const payload: VoiceTurnResponse = {
        mode: "start",
        candidateTranscript: "",
        emptyAudio: false,
        interviewerText: openerText,
        audioBase64: tts.data.audioBase64,
        audioMimeType: tts.data.audioMimeType,
        speaker: tts.data.speaker,
        stage: 1,
        stageTransitioned: false,
        stage2Type,
        turnCount: 0,
        callToken: issueCallToken(0),
        maxTurns,
        isCallComplete: false,
        latency: {
          bulbulMs: tts.latencyMs,
          totalMs: Math.round(performance.now() - t0),
        },
        byokUsed: isByok,
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    // --- MODE: TURN ---
    if (!isByok) {
      if (!ticket) {
        return createErrorResponse(
          409,
          "CALL_EXPIRED",
          "This call has expired. End it to score what you have, or start a new call.",
        );
      }
      if (!checkCallRequestBudget(ticket.callId).allowed) {
        return createErrorResponse(
          429,
          "TURN_LIMIT_REACHED",
          "This call has used all its demo requests. End it to score what you have, or start a new call.",
          { canUseByok: true },
        );
      }
      // Never the browser's number: it can say anything
      state.turnCount = ticket.turnCount;
    }
    state.transcript = boundCallTranscript(state.transcript, state.turnCount);

    const turnCap = checkSessionTurnCap(state.turnCount, isByok);
    if (!turnCap.allowed) {
      return createErrorResponse(
        429,
        turnCap.code ?? "TURN_LIMIT_REACHED",
        turnCap.message ?? "Turn limit reached.",
        { canUseByok: !isByok },
      );
    }

    // 1. Speech-to-Text via Saaras v4 (with compiled JD keyterms), or mic-free text reply
    let candidateTranscript = "";
    let detectedLanguage: string | undefined;
    let saarasMs: number | undefined;

    if (audioBlob) {
      if (audioBlob.size >= MIN_AUDIO_BYTES) {
        const stt = await sarvamStt({
          audioBlob,
          fileName: audioFileName,
          language,
          keyterms: buildTurnKeyterms(state),
          apiKey: byokHeader,
        });
        candidateTranscript = stt.data.transcript;
        detectedLanguage = stt.data.languageCode;
        saarasMs = stt.latencyMs;
      } else {
        saarasMs = 0;
      }
    } else if (candidateText !== undefined) {
      candidateTranscript = sanitizeValue(candidateText, 600);
      saarasMs = 0;
    } else {
      return createErrorResponse(
        400,
        "BAD_REQUEST",
        "Provide an 'audio' recording or 'candidateText' for mode 'turn'.",
      );
    }

    // 2. Empty-STT / noise-only short-circuit: do NOT burn turnCount, Prism, or 105B
    if (!candidateTranscript.trim() || !isSpeakableText(candidateTranscript)) {
      const retryText = buildEmptyAudioRetryLine(language);
      const tts = await sarvamTts({
        text: retryText,
        language,
        apiKey: byokHeader,
      });

      const payload: VoiceTurnResponse = {
        mode: "turn",
        candidateTranscript: "",
        detectedLanguage,
        emptyAudio: true,
        interviewerText: retryText,
        audioBase64: tts.data.audioBase64,
        audioMimeType: tts.data.audioMimeType,
        speaker: tts.data.speaker,
        stage: state.stage,
        stageTransitioned: false,
        stage2Type,
        turnCount: state.turnCount,
        callToken: issueCallToken(state.turnCount),
        maxTurns,
        isCallComplete: false,
        latency: {
          ...(saarasMs !== undefined ? { saarasMs } : {}),
          bulbulMs: tts.latencyMs,
          totalMs: Math.round(performance.now() - t0),
        },
        byokUsed: isByok,
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    const nextTurnCount = state.turnCount + 1;
    const updatedTranscript: TranscriptTurn[] = [
      ...state.transcript,
      {
        role: "candidate",
        text: candidateTranscript,
        stage: state.stage,
        turnNumber: nextTurnCount,
        ...(detectedLanguage ? { languageCode: detectedLanguage } : {}),
      },
    ];

    // 3. Graceful closing on the final allowed turn (turn 8 demo / turn 14 BYOK)
    if (turnCap.isFinalTurn) {
      const closingText = buildClosingLine({
        language,
        honorific,
        fromStage2: state.stage === 2,
      });
      const tts = await sarvamTts({
        text: closingText,
        language,
        apiKey: byokHeader,
      });

      const payload: VoiceTurnResponse = {
        mode: "turn",
        candidateTranscript,
        detectedLanguage,
        emptyAudio: false,
        interviewerText: closingText,
        audioBase64: tts.data.audioBase64,
        audioMimeType: tts.data.audioMimeType,
        speaker: tts.data.speaker,
        stage: state.stage,
        stageTransitioned: false,
        stage2Type,
        turnCount: nextTurnCount,
        callToken: issueCallToken(nextTurnCount),
        maxTurns,
        isCallComplete: true,
        completionReason: "turn_limit",
        latency: {
          ...(saarasMs !== undefined ? { saarasMs } : {}),
          bulbulMs: tts.latencyMs,
          totalMs: Math.round(performance.now() - t0),
        },
        byokUsed: isByok,
      };
      return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
    }

    // 4 & 5. Prism Stage Gate + Sarvam 105B Reply
    // Optimization: On Stage 1 Turn 1 and Stage 2 Turns 1-2, routing cannot yet transition
    // or wrap up, so run Prism + 105B concurrently via Promise.all (~180ms saved, 0 wasted tokens).
    const stage2CandidateTurns = updatedTranscript.filter(
      (t) => t.stage === 2 && t.role === "candidate",
    ).length;
    const substantiveTurns = countCandidateTurns(updatedTranscript);

    const buildStage1Messages = (directive: string | null): ChatMessage[] => {
      const immutableStage1System = buildStage1SystemPrompt({
        compiledJd: state.compiledJd,
        candidateName: state.candidate.name,
        honorific,
        spokenExperienceText: spokenExperience(
          state.candidate.facts?.totalExperienceMonths,
        ),
        flags: state.candidate.flags,
        probeQuestions: state.candidate.probeQuestions,
        facts: state.candidate.facts,
        language,
      });
      const history = buildConversationMessages(updatedTranscript, 1);
      const msgs: ChatMessage[] = [{ role: "system", content: immutableStage1System }, ...history];
      if (directive) {
        msgs.push({ role: "system", content: directive });
      }
      return msgs;
    };

    const buildStage2Messages = (params: {
      isTransition: boolean;
      turnsSoFar: number;
      offTopic?: boolean;
      promptInjection?: boolean;
    }): ChatMessage[] => {
      const immutableStage2System = buildStage2IsolatedSystemPrompt({
        compiledJd: state.compiledJd,
        candidateName: state.candidate.name,
        honorific,
        stage2Type,
        language,
      });
      const directive = buildStage2TurnDirective({
        stage2Type,
        stage2TurnsSoFar: params.turnsSoFar,
        isTransitionTurn: params.isTransition,
        isClosingTurn: false,
        offTopicDetected: params.offTopic,
        promptInjectionDetected: params.promptInjection,
      });
      if (params.isTransition) {
        return [
          { role: "system", content: immutableStage2System },
          {
            role: "user",
            content:
              directive ??
              "Stage 1 is complete. Deliver ONLY the brief Stage 2 setup now and ask if the candidate is ready.",
          },
        ];
      }
      const stage2History = buildConversationMessages(updatedTranscript, 2);
      const msgs: ChatMessage[] = [
        { role: "system", content: immutableStage2System },
        ...stage2History,
      ];
      if (directive) {
        msgs.push({ role: "system", content: directive });
      }
      return msgs;
    };

    const parsePrismSnapshot = (
      answers: Record<string, PrismAnswer>,
      allowReadyFlag: boolean,
    ): {
      prismGate: PrismGateSnapshot;
      stageRoute: PrismStageRoute;
      routeConfidence: number;
      routeProb: number;
      readyScore: number;
    } => {
      const readyScore = getNoulScore(answers.ready_for_stage2);
      const offTopicScore = getNoulScore(answers.off_topic_guard);
      const resumeContradictionScore = getNoulScore(answers.resume_contradiction);
      const promptInjectionScore = getNoulScore(answers.prompt_injection);
      const routeAnswer = answers.stage_route;
      const stageRoute = parseStageRoute(
        routeAnswer?.type === "choice" ? routeAnswer.choice : "probe_more",
      );
      const routeConfidence = prismConfidenceFloat(routeAnswer);
      const routeProb = prismChoiceProbability(routeAnswer, stageRoute);
      const routeProbabilities =
        routeAnswer?.type === "choice" ? routeAnswer.probabilities : undefined;
      const answerClarityPct = prismScoreToPct(answers.answer_clarity, 5);

      const prismGate: PrismGateSnapshot = {
        readyForStage2:
          allowReadyFlag &&
          stage2Enabled &&
          shouldStartStage2(stageRoute, routeProb, readyScore),
        readyScore,
        stageRoute,
        offTopic: isOffTopicForStage(state.stage, offTopicScore),
        offTopicScore,
        answerClarityPct,
        confidence: routeConfidence,
        resumeContradiction: state.stage === 1 && resumeContradictionScore >= 0.65,
        resumeContradictionScore,
        promptInjection: promptInjectionScore >= 0.65,
        promptInjectionScore,
        ...(routeProbabilities ? { routeProbabilities } : {}),
      };

      return { prismGate, stageRoute, routeConfidence, routeProb, readyScore };
    };

    const prismRequestParams = {
      state: buildPrismStageGateState({
        compiledJd: state.compiledJd,
        flags: state.candidate.flags,
        probeQuestions: state.candidate.probeQuestions,
        stage: state.stage,
        turnCount: nextTurnCount,
        transcript: updatedTranscript,
      }),
      questions: buildPrismStageGateQuestions(stage2Enabled, state.stage),
      apiKey: byokHeader,
    };

    const canRunParallelStage1Turn1 = state.stage === 1 && nextTurnCount === 1;
    const canRunParallelStage2Early = state.stage === 2 && stage2CandidateTurns <= 2;

    let nextStage: InterviewStage = state.stage;
    let stageTransitioned = false;
    let prismGate: PrismGateSnapshot;
    let prismMs: number;
    let chatRes: Awaited<ReturnType<typeof sarvamChat>>;

    if (canRunParallelStage1Turn1 || canRunParallelStage2Early) {
      const parallelMessages = canRunParallelStage1Turn1
        ? buildStage1Messages(null)
        : buildStage2Messages({
            isTransition: false,
            turnsSoFar: Math.max(0, stage2CandidateTurns - 1),
          });

      const [prismRes, parallelChatRes] = await Promise.all([
        sarvamPrism(prismRequestParams),
        sarvamChat({
          messages: parallelMessages,
          temperature: state.stage === 2 ? 0.35 : 0.25,
          maxTokens: state.stage === 2 ? 140 : 120,
          ...(state.stage === 2 ? { frequencyPenalty: 0.25 } : {}),
          apiKey: byokHeader,
        }),
      ]);

      const parsedPrism = parsePrismSnapshot(
        prismRes.data.answers,
        !canRunParallelStage1Turn1 && substantiveTurns >= 1,
      );
      prismGate = parsedPrism.prismGate;
      prismMs = prismRes.latencyMs;
      chatRes = parallelChatRes;
    } else {
      const prismRes = await sarvamPrism(prismRequestParams);
      prismMs = prismRes.latencyMs;
      const canEnterStage2Now = nextTurnCount >= 2 && substantiveTurns >= 1;
      const parsedPrism = parsePrismSnapshot(prismRes.data.answers, canEnterStage2Now);
      prismGate = parsedPrism.prismGate;

      let shouldWrapUp = false;

      if (state.stage === 1) {
        if (
          shouldWrapUpRoute(parsedPrism.stageRoute, parsedPrism.routeProb) &&
          nextTurnCount >= 2 &&
          substantiveTurns >= 1
        ) {
          shouldWrapUp = true;
        } else if (stage2Enabled && canEnterStage2Now) {
          const prismWantsStage2 = shouldStartStage2(
            parsedPrism.stageRoute,
            parsedPrism.routeProb,
            parsedPrism.readyScore,
          );
          const budgetRequiresStage2 = nextTurnCount >= Math.min(4, Math.max(2, maxTurns - 3));
          if (prismWantsStage2 || budgetRequiresStage2) {
            nextStage = 2;
            stageTransitioned = true;
          }
        }
      } else if (
        shouldWrapUpRoute(parsedPrism.stageRoute, parsedPrism.routeProb) &&
        stage2CandidateTurns >= 3
      ) {
        shouldWrapUp = true;
      }

      if (shouldWrapUp) {
        const closingText = buildClosingLine({
          language,
          honorific,
          fromStage2: state.stage === 2,
        });
        const tts = await sarvamTts({
          text: closingText,
          language,
          apiKey: byokHeader,
        });
        const payload: VoiceTurnResponse = {
          mode: "turn",
          candidateTranscript,
          detectedLanguage,
          emptyAudio: false,
          interviewerText: closingText,
          audioBase64: tts.data.audioBase64,
          audioMimeType: tts.data.audioMimeType,
          speaker: tts.data.speaker,
          stage: state.stage,
          stageTransitioned: false,
          stage2Type,
          turnCount: nextTurnCount,
          callToken: issueCallToken(nextTurnCount),
          maxTurns,
          isCallComplete: true,
          completionReason: "wrap_up",
          prismGate,
          latency: {
            ...(saarasMs !== undefined ? { saarasMs } : {}),
            prismMs,
            bulbulMs: tts.latencyMs,
            totalMs: Math.round(performance.now() - t0),
          },
          byokUsed: isByok,
        };
        return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
      }

      const messages =
        nextStage === 1
          ? buildStage1Messages(
              buildStage1TurnDirective({
                offTopicDetected: prismGate.offTopic,
                promptInjectionDetected: prismGate.promptInjection,
                resumeContradictionDetected: prismGate.resumeContradiction,
              }),
            )
          : buildStage2Messages({
              isTransition: stageTransitioned,
              turnsSoFar: stageTransitioned ? 0 : Math.max(0, stage2CandidateTurns - 1),
              offTopic: prismGate.offTopic,
              promptInjection: prismGate.promptInjection,
            });

      chatRes = await sarvamChat({
        messages,
        temperature: nextStage === 2 ? 0.35 : 0.25,
        maxTokens: nextStage === 2 ? 140 : 120,
        ...(nextStage === 2 ? { frequencyPenalty: 0.25 } : {}),
        apiKey: byokHeader,
      });
    }

    const sanitizedReply = sanitizeSpokenReply(chatRes.data.content, {
      singleQuestion: nextStage === 1,
      maxChars: nextStage === 1 ? 240 : 280,
    });
    const interviewerText = isSpeakableText(sanitizedReply)
      ? sanitizedReply
      : buildEmptyAudioRetryLine(language);

    // 6. Synthesize interviewer MP3 via Bulbul v4 Flash
    const tts = await sarvamTts({
      text: interviewerText,
      language,
      apiKey: byokHeader,
    });

    const latency: LatencyBreakdown = {
      ...(saarasMs !== undefined ? { saarasMs } : {}),
      prismMs,
      llmMs: chatRes.latencyMs,
      bulbulMs: tts.latencyMs,
      totalMs: Math.round(performance.now() - t0),
      ...(chatRes.data.usage?.cachedTokens !== undefined
        ? { cachedTokens: chatRes.data.usage.cachedTokens }
        : {}),
      ...(chatRes.data.usage?.promptTokens !== undefined
        ? { promptTokens: chatRes.data.usage.promptTokens }
        : {}),
    };

    const payload: VoiceTurnResponse = {
      mode: "turn",
      candidateTranscript,
      detectedLanguage,
      emptyAudio: false,
      interviewerText,
      audioBase64: tts.data.audioBase64,
      audioMimeType: tts.data.audioMimeType,
      speaker: tts.data.speaker,
      stage: nextStage,
      stageTransitioned,
      stage2Type,
      turnCount: nextTurnCount,
      callToken: issueCallToken(nextTurnCount),
      maxTurns,
      isCallComplete: false,
      prismGate,
      latency,
      byokUsed: isByok,
    };

    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleRouteError(err);
  }
}
