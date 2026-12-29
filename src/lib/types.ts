export type SarvamLanguageCode =
  | "en-IN"
  | "hi-IN"
  | "ta-IN"
  | "kn-IN"
  | "te-IN"
  | "bn-IN"
  | "mr-IN"
  | "gu-IN"
  | "ml-IN"
  | "pa-IN"
  | "od-IN";

export type LanguageMode = "hinglish" | SarvamLanguageCode;

export const BYOK_HEADER = "x-sarvam-key";
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (under Vercel 4.5 MB limit)
export const DEMO_MAX_TURNS = 8;
export const BYOK_MAX_TURNS = 14;
export const MAYURA_MAX_CHARS = 1000;
export const SARVAM_TRANSLATE_MAX_CHARS = 2000;

export interface LanguagePreset {
  id: LanguageMode;
  label: string;
  shortLabel: string;
  nativeLabel?: string;
  speakerLabel?: string;
  ttsLanguageCode: SarvamLanguageCode;
  sttMode: "codemix" | "transcribe";
  speaker: string;
  pace?: number;
  temperature?: number;
  promptHint: string;
}

export const LANGUAGE_PRESETS: Record<LanguageMode, LanguagePreset> = {
  hinglish: {
    id: "hinglish",
    label: "Hinglish",
    shortLabel: "Hinglish",
    nativeLabel: "Hinglish",
    speakerLabel: "Ritu · Warm Hinglish",
    ttsLanguageCode: "hi-IN",
    sttMode: "codemix",
    speaker: "ritu_hi_customer_warm",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural urban Hinglish. Write all Hindi words in Devanagari script and all English words in Latin script so Bulbul speech synthesis pronounces both natively.",
  },
  "en-IN": {
    id: "en-IN",
    label: "Indian English",
    shortLabel: "EN",
    nativeLabel: "English",
    speakerLabel: "Simran · Indian English",
    ttsLanguageCode: "en-IN",
    sttMode: "codemix",
    speaker: "simran_en_customer",
    pace: 1.03,
    temperature: 0.65,
    promptHint: "Speak crisp, warm Indian English suitable for a professional phone screen.",
  },
  "hi-IN": {
    id: "hi-IN",
    label: "Hindi",
    shortLabel: "HI",
    nativeLabel: "हिन्दी",
    speakerLabel: "Ritu · Warm Hindi",
    ttsLanguageCode: "hi-IN",
    sttMode: "codemix",
    speaker: "ritu_hi_customer_warm",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak polite, natural conversational Hindi with common workplace English terms where natural. Write all Hindi words in Devanagari script and English workplace words in Latin script so Bulbul speech synthesis pronounces both natively.",
  },
  "ta-IN": {
    id: "ta-IN",
    label: "Tamil",
    shortLabel: "TA",
    nativeLabel: "தமிழ்",
    speakerLabel: "Nila · Tamil",
    ttsLanguageCode: "ta-IN",
    sttMode: "codemix",
    speaker: "nila_ta_customer",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Tamil in Tamil script with standard workplace English terms in Latin script.",
  },
  "kn-IN": {
    id: "kn-IN",
    label: "Kannada",
    shortLabel: "KN",
    nativeLabel: "ಕನ್ನಡ",
    speakerLabel: "Chaitra · Kannada",
    ttsLanguageCode: "kn-IN",
    sttMode: "codemix",
    speaker: "chaitra_kn_conversation",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Kannada in Kannada script with standard workplace English terms in Latin script.",
  },
  "te-IN": {
    id: "te-IN",
    label: "Telugu",
    shortLabel: "TE",
    nativeLabel: "తెలుగు",
    speakerLabel: "Bindu · Telugu",
    ttsLanguageCode: "te-IN",
    sttMode: "codemix",
    speaker: "bindu_te_customer",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Telugu in Telugu script with standard workplace English terms in Latin script.",
  },
  "bn-IN": {
    id: "bn-IN",
    label: "Bengali",
    shortLabel: "BN",
    nativeLabel: "বাংলা",
    speakerLabel: "Roopa · Bengali",
    ttsLanguageCode: "bn-IN",
    sttMode: "codemix",
    speaker: "roopa_bn_conversational",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Bengali in Bengali script with standard workplace English terms in Latin script.",
  },
  "mr-IN": {
    id: "mr-IN",
    label: "Marathi",
    shortLabel: "MR",
    nativeLabel: "मराठी",
    speakerLabel: "Ishita · Marathi",
    ttsLanguageCode: "mr-IN",
    sttMode: "codemix",
    speaker: "ishita_mr_conversational",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Marathi in Devanagari script with standard workplace English terms in Latin script.",
  },
  "gu-IN": {
    id: "gu-IN",
    label: "Gujarati",
    shortLabel: "GU",
    nativeLabel: "ગુજરાતી",
    speakerLabel: "Pooja · Gujarati",
    ttsLanguageCode: "gu-IN",
    sttMode: "codemix",
    speaker: "pooja_gu_customer",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Gujarati in Gujarati script with standard workplace English terms in Latin script.",
  },
  "ml-IN": {
    id: "ml-IN",
    label: "Malayalam",
    shortLabel: "ML",
    nativeLabel: "മലയാളം",
    speakerLabel: "Anagha · Malayalam",
    ttsLanguageCode: "ml-IN",
    sttMode: "codemix",
    speaker: "anagha_ml_companion",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Malayalam in Malayalam script with standard workplace English terms in Latin script.",
  },
  "pa-IN": {
    id: "pa-IN",
    label: "Punjabi",
    shortLabel: "PA",
    nativeLabel: "ਪੰਜਾਬੀ",
    speakerLabel: "Ritu · Punjabi",
    ttsLanguageCode: "pa-IN",
    sttMode: "codemix",
    speaker: "ritu_hi_customer_warm",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Punjabi in Gurmukhi script with standard workplace English terms in Latin script.",
  },
  "od-IN": {
    id: "od-IN",
    label: "Odia",
    shortLabel: "OD",
    nativeLabel: "ଓଡ଼ିଆ",
    speakerLabel: "Ipsita · Odia",
    ttsLanguageCode: "od-IN",
    sttMode: "codemix",
    speaker: "ipsita_or_customer",
    pace: 1.03,
    temperature: 0.65,
    promptHint:
      "Speak natural, polite conversational Odia in Odia script with standard workplace English terms in Latin script.",
  },
};

export const LANGUAGE_MODE_LIST: readonly LanguageMode[] = Object.keys(
  LANGUAGE_PRESETS,
) as LanguageMode[];

export type ThreeValued = "true" | "false" | "unknown";

export type Stage2Type = "roleplay" | "scenario";

export type InterviewStage = 1 | 2;

export type CandidateGender = "male" | "female" | "unknown";

export type Honorific = "sir" | "ma'am" | "ji";

export interface CompiledCriterion {
  id: string;
  label: string;
  required: boolean;
  probeHint: string;
}

export interface CompiledJD {
  roleTitle: string;
  summary: string;
  criteria: CompiledCriterion[];
  stage2Enabled: boolean;
  stage2Type: Stage2Type;
  stage2Brief: string;
  keyterms: string[];
  rawJd?: string;
}

export interface PolicyFlag {
  criterionId: string;
  label: string;
  status: ThreeValued;
  evidence: string;
  required?: boolean;
  /**
   * The candidate said on a call that they won't or can't accept this job condition.
   * A plain `"false"` is only a gap (e.g. too little experience) and never rejects alone.
   */
  refusedOnCall?: boolean;
}

/** Scores that come from the call itself (policy match is computed from flags). */
export type CallScoreKey = "roleFit" | "communication" | "appliedRound";

export interface LatencyBreakdown {
  saarasMs?: number;
  prismMs?: number;
  llmMs?: number;
  bulbulMs?: number;
  docAiMs?: number;
  translateMs?: number;
  totalMs?: number;
  cachedTokens?: number;
  promptTokens?: number;
}

export interface PrismScorecard {
  verdict: "SHORTLIST" | "HOLD" | "REJECT";
  scores: {
    roleFit: number;
    communication: number;
    appliedRound: number;
    policyMatch: number;
  };
  /** Scores the model did not return. They read 0 in `scores`, but 0 is not their value. */
  missingScores?: CallScoreKey[];
  /** The call ended before the applicant answered in it, so `appliedRound` means nothing. */
  practicalRoundNotReached?: boolean;
  confidences?: {
    roleFit: number;
    communication: number;
    appliedRound: number;
  };
  probabilities?: {
    roleFit: number[];
    communication: number[];
    appliedRound: number[];
  };
  quotes: string[];
  policyReasons: string[];
  candidateTurns?: number;
  shortCallGuardTriggered?: boolean;
  updatedFlags?: PolicyFlag[];
}

export type CandidateStatus =
  | "Pending"
  | "Needs Probe"
  | "Screened"
  | "Shortlisted"
  | "Hold"
  | "Reject";

export interface CandidateCriterionClaim {
  status: ThreeValued;
  evidence: string;
  /** Months of this kind of work, only for a criterion that asks for a length of experience. */
  months?: number | null;
}

export interface CandidateFacts {
  name: string | null;
  phone: string | null;
  email: string | null;
  location: string | null;
  totalExperienceMonths: number | null;
  relevantExperienceMonths: number | null;
  currentOrLastRole: string | null;
  skills: string[];
  languages: string[];
  shiftAvailability: ThreeValued;
  noticePeriodDays: number | null;
  highlights: string[];
  criterionClaims: Record<string, CandidateCriterionClaim>;
  gender?: CandidateGender;
  genderBasis?: "stated" | "name" | "unknown";
  honorific?: Honorific;
  spokenName?: string | null;
  highestQualification?: string | null;
  probeTopic?: string | null;
  probeLine?: string | null;
  extractionNotes?: string | null;
}

export interface PhoneCallRecord {
  /** Made up by the browser before dialling. Whoever holds it can read the answers. */
  id: string;
  at: string;
  /** "finished" means there are answers to score; "no_answer" that there are none. */
  status: "calling" | "talking" | "finished" | "no_answer";
  /** The call ended before Asha said goodbye, for example because the line dropped. */
  cutOff?: boolean;
}

export interface CandidateRecord {
  id: string;
  name: string;
  phone: string;
  fileName: string;
  status: CandidateStatus;
  flags: PolicyFlag[];
  probeQuestions: string[];
  scorecard?: PrismScorecard;
  facts?: CandidateFacts;
  resumeHash?: string;
  resumeText?: string;
  cached?: boolean;
  isSample?: boolean;
  /** The last real phone call to this person. */
  phoneCall?: PhoneCallRecord;
  parseLatencyMs?: LatencyBreakdown;
}

// --- Unified API Error Contract ---

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "INVALID_BYOK_KEY"
  | "MISSING_API_KEY"
  /** Phones cannot be rung from this server. Browser calls still work. */
  | "NOT_SET_UP"
  /** The phone company refused the login. Browser calls still work. */
  | "PHONE_LOGIN_REJECTED"
  | "RATE_LIMITED"
  | "TURN_LIMIT_REACHED"
  | "CALL_EXPIRED"
  | "UPSTREAM_AUTH_ERROR"
  | "UPSTREAM_RATE_LIMITED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "DOC_AI_FAILED"
  | "DOC_AI_TIMEOUT"
  | "INTERNAL_ERROR";

export interface ApiErrorDetail {
  code: ApiErrorCode;
  message: string;
  retryAfterSec?: number;
  canUseByok?: boolean;
}

export interface ApiErrorResponse {
  error: ApiErrorDetail;
}

// --- GET /api/health ---

export interface HealthResponse {
  app: string;
  status: "ok";
  sarvamKeyConfigured: boolean;
  byokProvided: boolean;
  /** Storage for call recordings is set up on this server. */
  recordingEnabled: boolean;
  limits: {
    maxUploadBytes: number;
    demoMaxTurns: number;
    byokMaxTurns?: number;
  };
  models: {
    docAi: string;
    stt: string;
    decision: string;
    llm: string;
    tts: string;
    translate?: string;
  };
}

// --- POST /api/compile-jd ---

export interface CompileJdRequest {
  jdText: string;
}

export interface CompileJdResponse {
  compiledJd: CompiledJD;
  latency: LatencyBreakdown;
  cached: boolean;
}

// --- POST /api/parse-resume ---
// Request: multipart/form-data { file: File, compiledJd: JSON string, language?: LanguageMode }

export interface ParseResumeResponse {
  candidate: CandidateRecord;
  cached: boolean;
  latency: LatencyBreakdown;
}

// --- POST /api/voice-turn ---

export type VoiceTurnMode = "start" | "turn";

export interface TranscriptTurn {
  role: "interviewer" | "candidate";
  text: string;
  stage: InterviewStage;
  turnNumber: number;
  languageCode?: string;
}

export type PrismStageRoute = "probe_more" | "start_stage2" | "wrap_up";

export interface PrismGateSnapshot {
  readyForStage2: boolean;
  readyScore: number;
  stageRoute: PrismStageRoute;
  offTopic: boolean;
  offTopicScore: number;
  answerClarityPct: number;
  confidence: number;
  resumeContradiction?: boolean;
  resumeContradictionScore?: number;
  promptInjection?: boolean;
  promptInjectionScore?: number;
  routeProbabilities?: Record<string, number>;
}

export type VoiceTurnCandidateContext = Pick<
  CandidateRecord,
  "id" | "name" | "flags" | "probeQuestions" | "facts"
>;

export interface VoiceTurnSessionState {
  compiledJd: CompiledJD;
  candidate: VoiceTurnCandidateContext;
  language: LanguageMode;
  stage: InterviewStage;
  stage2Enabled?: boolean;
  stage2Type?: Stage2Type;
  /** Only trusted with the caller's own key; demo calls use the count in callToken. */
  turnCount: number;
  transcript: TranscriptTurn[];
  /** Signed by the server; send back the one from the latest response. */
  callToken?: string;
  /** Only read when a call starts. After that the signed callToken decides. */
  recordCall?: boolean;
}

export interface VoiceTurnStartRequest {
  mode: "start";
  state: VoiceTurnSessionState;
}

export interface VoiceTurnTextRequest {
  mode: "turn";
  state: VoiceTurnSessionState;
  candidateText: string;
}

export interface VoiceTurnResponse {
  mode: VoiceTurnMode;
  candidateTranscript: string;
  detectedLanguage?: string;
  emptyAudio: boolean;
  interviewerText: string;
  audioBase64: string;
  audioMimeType: "audio/mpeg";
  speaker: string;
  stage: InterviewStage;
  stageTransitioned: boolean;
  stage2Type: Stage2Type;
  turnCount: number;
  maxTurns: number | null;
  isCallComplete: boolean;
  completionReason?: "turn_limit" | "wrap_up";
  prismGate?: PrismGateSnapshot;
  latency: LatencyBreakdown;
  byokUsed: boolean;
  callToken?: string;
  /** Sent when a recorded call starts. Whoever holds it can play the call back. */
  recordingId?: string;
}

// --- POST & DELETE /api/recordings ---

export interface RecordingResponse {
  clips: Array<Pick<TranscriptTurn, "role" | "turnNumber"> & { url: string }>;
}

// --- POST /api/scorecard ---

export interface ScorecardRequest {
  compiledJd: CompiledJD;
  candidate: Pick<
    CandidateRecord,
    "id" | "name" | "phone" | "flags" | "probeQuestions" | "facts"
  >;
  transcript: TranscriptTurn[];
  language: LanguageMode;
  stageReached: InterviewStage;
  /** A phone call that ended early. Low scores then go to a person, not to a rejection. */
  callCutOff?: boolean;
}

export interface ScorecardResponse {
  scorecard: PrismScorecard;
  candidateStatus: CandidateStatus;
  latency: LatencyBreakdown;
}

// --- POST /api/translate (Mayura / Sarvam Translate) ---

export type TranslateModel = "mayura:v1" | "sarvam-translate:v1";

export type TranslateMode =
  | "formal"
  | "modern-colloquial"
  | "classic-colloquial"
  | "code-mixed";

export type TranslateOutputScript =
  | "roman"
  | "fully-native"
  | "spoken-form-in-native"
  | null;

export type TranslateSourceLanguage = SarvamLanguageCode | LanguageMode | "auto";

export interface TranslateRequest {
  text: string;
  targetLanguage: LanguageMode | SarvamLanguageCode;
  sourceLanguage?: TranslateSourceLanguage;
  model?: TranslateModel;
  mode?: TranslateMode;
  speakerGender?: "Male" | "Female";
  outputScript?: TranslateOutputScript;
  numeralsFormat?: "international" | "native";
}

export interface TranslateResponse {
  translatedText: string;
  sourceLanguageCode: string;
  targetLanguageCode: SarvamLanguageCode;
  model: TranslateModel;
  mode: TranslateMode;
  cached: boolean;
  byokUsed: boolean;
  requestId?: string | null;
  latency: LatencyBreakdown;
}

// --- POST /api/telephony/dial & /api/telephony/xml (BYOK-Only PSTN Adapter) ---

export const TELEPHONY_PROVIDER_HEADER = "x-telephony-provider";
export const TELEPHONY_ID_HEADER = "x-telephony-id";
export const TELEPHONY_TOKEN_HEADER = "x-telephony-token";
export const TELEPHONY_FROM_HEADER = "x-telephony-from";
export const TELEPHONY_STREAM_URL_HEADER = "x-telephony-stream-url";

export type TelephonyProvider = "plivo" | "twilio";

export interface TelephonyDialRequest {
  provider: TelephonyProvider;
  toNumber: string;
  fromNumber: string;
  candidateName: string;
  roleTitle: string;
  streamWssUrl: string;
  dryRun?: boolean;
}

export interface TelephonyDialResponse {
  dryRun: boolean;
  provider: TelephonyProvider;
  callId?: string;
  status: string;
  answerXml: string;
  streamUrlRedacted: string;
}

// --- POST & DELETE /api/telephony/interview, POST /api/telephony/interview/results ---

export interface PhoneInterviewRequest {
  callId: string;
  provider: TelephonyProvider;
  toNumber: string;
  fromNumber: string;
  compiledJd: CompiledJD;
  candidate: VoiceTurnCandidateContext;
  language: LanguageMode;
  /** Checks everything that can be checked without ringing anyone. */
  dryRun?: boolean;
}

export interface PhoneInterviewResponse {
  dryRun: boolean;
  callId: string;
}

export const MAX_PHONE_RESULTS = 20;

export interface PhoneCallResult {
  callId: string;
  /** "not_found": this call was never dialled, or its answers were already collected. */
  status: PhoneCallRecord["status"] | "not_found";
  /** Only once the call is over and there are answers. */
  transcript?: TranscriptTurn[];
  stageReached?: InterviewStage;
  recordingId?: string;
  cutOff?: boolean;
}

export interface PhoneResultsResponse {
  results: PhoneCallResult[];
}
