/**
 * One step of an interview: Asha's greeting, or her reply to an answer. Browser calls
 * and phone calls both run through here, so they ask and stop in the same way.
 */
import {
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
  checkSessionTurnCap,
  getMaxTurnsForSession,
  isSpeakableText,
} from "@/lib/ratelimit";
import {
  SarvamApiError,
  prismChoiceProbability,
  prismConfidenceFloat,
  prismScoreToPct,
  sarvamChat,
  sarvamPrism,
  sarvamStt,
  sarvamTts,
  type ChatMessage,
  type PrismAnswer,
} from "@/lib/sarvam";
import {
  LANGUAGE_PRESETS,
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

export function validateSessionState(raw: unknown): VoiceTurnSessionState | null {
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
    recordCall: s.recordCall === true,
  };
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

export interface InterviewStepInput {
  mode: VoiceTurnMode;
  /** Its turnCount and transcript are trusted: check them before calling this. */
  state: VoiceTurnSessionState;
  /** The caller's own Sarvam key, or null for the server's key. */
  apiKey: string | null;
  isByok: boolean;
  /** Makes the greeting say that the call is recorded. */
  recorded: boolean;
  audioBlob?: Blob;
  audioFileName?: string;
  candidateText?: string;
  ttsSampleRate?: 8000 | 16000 | 22050 | 24000 | 44100;
}

export async function runInterviewStep({
  mode,
  state,
  apiKey,
  isByok,
  recorded,
  audioBlob,
  audioFileName,
  candidateText,
  ttsSampleRate,
}: InterviewStepInput): Promise<
  Omit<VoiceTurnResponse, "callToken" | "recordingId">
> {
  const t0 = performance.now();
  const language = state.language;
  const stage2Enabled = state.stage2Enabled ?? state.compiledJd.stage2Enabled ?? true;
  const stage2Type: Stage2Type = state.stage2Type ?? state.compiledJd.stage2Type ?? "roleplay";
  const maxTurns = getMaxTurnsForSession(isByok);
  const honorific =
    state.candidate.facts?.honorific ??
    chooseHonorific(state.candidate.facts?.gender);

  // --- MODE: START (0 LLM/STT/Prism credits — deterministic human opener + Bulbul MP3) ---
  if (mode === "start") {
    const openerText = buildOpeningLine({
      candidateName: state.candidate.name,
      spokenName: state.candidate.facts?.spokenName,
      roleTitle: state.compiledJd.roleTitle,
      language,
      honorific,
      recorded,
    });

    const tts = await sarvamTts({
      text: openerText,
      language,
      apiKey: apiKey,
      ...(ttsSampleRate ? { speechSampleRate: ttsSampleRate } : {}),
    });

    return {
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
      maxTurns,
      isCallComplete: false,
      latency: {
        bulbulMs: tts.latencyMs,
        totalMs: Math.round(performance.now() - t0),
      },
      byokUsed: isByok,
    };
  }

  // --- MODE: TURN ---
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
        apiKey: apiKey,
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
    throw new SarvamApiError(
      400,
      "BAD_REQUEST",
      "Provide an 'audio' recording or 'candidateText' for mode 'turn'.",
    );
  }

  // 2. Empty-STT / noise-only short-circuit: do NOT burn turnCount, Prism, or 105B.
  if (!candidateTranscript.trim() || !isSpeakableText(candidateTranscript)) {
    const retryText = buildEmptyAudioRetryLine(language);
    const tts = await sarvamTts({
      text: retryText,
      language,
      apiKey: apiKey,
      ...(ttsSampleRate ? { speechSampleRate: ttsSampleRate } : {}),
    });

    return {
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
      maxTurns,
      isCallComplete: false,
      latency: {
        ...(saarasMs !== undefined ? { saarasMs } : {}),
        bulbulMs: tts.latencyMs,
        totalMs: Math.round(performance.now() - t0),
      },
      byokUsed: isByok,
    };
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
  if (checkSessionTurnCap(state.turnCount, isByok).isFinalTurn) {
    const closingText = buildClosingLine({
      language,
      honorific,
      fromStage2: state.stage === 2,
    });
    const tts = await sarvamTts({
      text: closingText,
      language,
      apiKey: apiKey,
      ...(ttsSampleRate ? { speechSampleRate: ttsSampleRate } : {}),
    });

    return {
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
    apiKey: apiKey,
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
        apiKey: apiKey,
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
        apiKey: apiKey,
        ...(ttsSampleRate ? { speechSampleRate: ttsSampleRate } : {}),
      });
      return {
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
      apiKey: apiKey,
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
    apiKey: apiKey,
    ...(ttsSampleRate ? { speechSampleRate: ttsSampleRate } : {}),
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

  return {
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
    maxTurns,
    isCallComplete: false,
    prismGate,
    latency,
    byokUsed: isByok,
  };
}
