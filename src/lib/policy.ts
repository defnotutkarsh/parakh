/**
 * Pure deterministic hiring policy & normalization layer.
 * Browser-safe (`import type` only from `./types`) and zero-config testable on Node 24.
 *
 * Principle: Models extract facts and calibrated rubric signals; this module owns
 * phone normalization, string sanitization, honorifics, 3-valued (`true`/`false`/`unknown`)
 * policy flags, probe generation, short-call guards, and final auditable verdicts.
 */
import type {
  CallScoreKey,
  CandidateCriterionClaim,
  CandidateFacts,
  CandidateGender,
  CandidateRecord,
  CandidateStatus,
  CompiledJD,
  Honorific,
  InterviewStage,
  PolicyFlag,
  PrismScorecard,
  PrismStageRoute,
  ThreeValued,
  TranscriptTurn,
} from "./types";

export const MAX_FIELD = 80;
export const MAX_PROBE_LINE = 220;
export const MIN_CANDIDATE_TURNS_FOR_VERDICT = 2;

/**
 * Flattens a model- or user-supplied value before injecting it into prompts or CSVs.
 * Normalizes NFC, strips control chars and template braces (`{{` / `}}`), collapses whitespace,
 * and caps length cleanly.
 */
export function sanitizeValue(input: unknown, limit: number = MAX_FIELD): string {
  if (input === null || input === undefined) return "";
  let s = String(input).normalize("NFC");
  let clean = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    clean += code >= 32 && code !== 127 ? s[i] : " ";
  }
  s = clean.replace(/\{\{/g, "").replace(/\}\}/g, "").replace(/\s+/g, " ").trim();
  if (limit > 0 && s.length > limit) {
    s = s.slice(0, Math.max(1, limit - 1)).trimEnd() + "…";
  }
  return s;
}

export interface NormalizedPhoneResult {
  normalized: string;
  error: string;
}

/**
 * Deterministic Indian mobile number normalizer -> `+91XXXXXXXXXX`.
 * Handles multiple listed numbers separated by `, ; / |` or newlines, strips
 * `0091`, `91` (12-digit), or leading `0` (11-digit), and requires starting digit 6-9.
 */
export function normalizeIndianPhone(raw: unknown): NormalizedPhoneResult {
  if (raw === null || raw === undefined) {
    return { normalized: "", error: "no number on resume" };
  }
  const text = String(raw).trim();
  if (!text) {
    return { normalized: "", error: "no number on resume" };
  }

  for (const rawChunk of text.split(/[,;/|\n\r]+/)) {
    const chunk = rawChunk.trim();
    // Skip Indian STD landlines formatted like "080-22334455" or "022 22334455"
    if (/^0[1-9]\d[\s-]+\d{7,8}$/.test(chunk)) {
      continue;
    }
    let digits = chunk.replace(/\D/g, "");
    if (digits.startsWith("0091") && digits.length >= 14) {
      digits = digits.slice(4);
    } else if (digits.startsWith("91") && digits.length === 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith("0") && digits.length === 11) {
      digits = digits.slice(1);
    }
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      return { normalized: `+91${digits}`, error: "" };
    }
  }

  const fallbackMatch = text.match(/(?:(?:\+?91|0)[\s-]?)?([6-9]\d{9})/);
  if (fallbackMatch?.[1]) {
    return { normalized: `+91${fallbackMatch[1]}`, error: "" };
  }

  const allDigits = text.replace(/\D/g, "");
  return { normalized: "", error: `got ${allDigits.length} digits, need 10` };
}

/**
 * Maps tri-state gender to a spoken Indian honorific.
 * Unknown stays gender-neutral `"ji"` so the caller never guesses sir/ma'am.
 */
export function chooseHonorific(
  gender?: CandidateGender | string | null,
  override?: CandidateGender | string | null,
): Honorific {
  const raw = (override ?? gender ?? "unknown").toString().trim().toLowerCase();
  if (raw === "male") return "sir";
  if (raw === "female") return "ma'am";
  return "ji";
}

/**
 * Converts whole experience months into natural spoken words for TTS.
 * Under 12 months stays in months; 12+ months rounds to nearest half year
 * ("1 and a half years", never "1.5"). Zero stays "0" so prompts can branch on freshers.
 */
export function spokenExperience(months: unknown): string {
  if (typeof months !== "number" || !Number.isInteger(months) || months < 0) {
    return "";
  }
  if (months === 0) return "0";
  if (months < 12) {
    return months === 1 ? "1 month" : `${months} months`;
  }
  const halfYears = Math.round(months / 6);
  const years = Math.floor(halfYears / 2);
  const hasHalf = halfYears % 2 === 1;
  if (hasHalf) {
    return `${years} and a half years`;
  }
  return years === 1 ? "1 year" : `${years} years`;
}

/**
 * Strict 3-valued normalizer: preserves `"unknown"` whenever a value is missing
 * or ambiguous instead of silently collapsing to `"false"`.
 */
export function normalizeThreeValued(value: unknown): ThreeValued {
  if (value === true) return "true";
  if (value === false) return "false";
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "true" || v === "yes") return "true";
    if (v === "false" || v === "no") return "false";
  }
  return "unknown";
}

/**
 * Formats a date in IST (`Asia/Kolkata`) for resume tenure prompt injection.
 */
export function formatIstDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);
}

/**
 * Computes deterministic 0..100 policy alignment score from 3-valued flags.
 * Required criteria carry weight 2; optional criteria carry weight 1.
 * `"true"` = 1.0, `"unknown"` = 0.45 (needs verification, not a failure), `"false"` = 0.0.
 */
export function computePolicyMatchPct(flags: PolicyFlag[]): number {
  if (flags.length === 0) return 50;
  let earned = 0;
  let possible = 0;
  for (const flag of flags) {
    const weight = flag.required === false ? 1 : 2;
    possible += weight;
    if (flag.status === "true") {
      earned += weight;
    } else if (flag.status === "unknown") {
      earned += weight * 0.45;
    }
  }
  if (possible === 0) return 50;
  return Math.max(0, Math.min(100, Math.round((earned / possible) * 100)));
}

export interface PolicyEvaluationResult {
  flags: PolicyFlag[];
  probeQuestions: string[];
  initialStatus: CandidateStatus;
  policyMatchPct: number;
  paperNotes: string[];
}

/** Checks a resume claim against the length of experience the criterion asks for, if any. */
function judgeClaimedLength(
  label: string,
  claim: CandidateCriterionClaim | undefined,
  facts: CandidateFacts,
): CandidateCriterionClaim | undefined {
  const neededMonths = requiredExperienceMonths(label);
  if (!claim || neededMonths === null) return claim;
  const status = normalizeThreeValued(claim.status);
  const months = claim.months ?? facts.relevantExperienceMonths;
  if (typeof months !== "number" || (months === 0 && status === "true")) {
    return status === "true"
      ? { status: "unknown", evidence: "The resume does not say how long. Ask on the call." }
      : claim;
  }
  // The role-wide figure can rule out a length, but only the criterion's own can prove one
  if (typeof claim.months !== "number" && status !== "true") return claim;
  return judgeExperienceLength(months, neededMonths, claim);
}

/**
 * Derives 3-valued policy flags and prioritized voice probe questions from
 * extracted resume facts against a compiled JD.
 *
 * Paper flags never auto-reject a candidate: resumes are snapshots, so unverified
 * or mismatched paper items become targeted voice probes.
 */
export function evaluateCandidatePolicy(params: {
  compiledJd: CompiledJD;
  facts: CandidateFacts;
  phoneNormalized: string;
  parseOk?: boolean;
}): PolicyEvaluationResult {
  const { compiledJd, facts, phoneNormalized, parseOk = true } = params;
  const paperNotes: string[] = [];

  if (!parseOk) paperNotes.push("unreadable");
  if (!phoneNormalized) paperNotes.push("no_phone");

  const claims = facts.criterionClaims ?? {};
  const flags: PolicyFlag[] = compiledJd.criteria.map((criterion) => {
    const rawClaim = judgeClaimedLength(criterion.label, claims[criterion.id], facts);
    const status = normalizeThreeValued(rawClaim?.status);
    const evidence = sanitizeValue(
      rawClaim?.evidence ||
        (status === "unknown" ? "Not stated on resume — verify on call." : ""),
      160,
    );
    return {
      criterionId: criterion.id,
      label: sanitizeValue(criterion.label, 80),
      status,
      evidence,
      required: criterion.required,
    };
  });

  const probeQuestions: string[] = [];
  const seen = new Set<string>();
  const addProbe = (q: string) => {
    const clean = sanitizeValue(q, 160);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || probeQuestions.length >= 4) return;
    seen.add(key);
    probeQuestions.push(clean);
  };

  // 1. Unknown required criteria first (highest value to clarify live)
  for (const criterion of compiledJd.criteria) {
    const flag = flags.find((f) => f.criterionId === criterion.id);
    if (criterion.required && flag?.status === "unknown") {
      addProbe(criterion.probeHint || `Confirm ${criterion.label} on the call.`);
    }
  }

  // 2. Concrete resume verification probe (authenticity check)
  const probeTopic = sanitizeValue(facts.probeTopic, 80);
  if (probeTopic) {
    addProbe(`Walk through how you handled "${probeTopic}" step by step.`);
  }

  // 3. Paper mismatches on required criteria (verify gently instead of silent ATS rejection)
  for (const criterion of compiledJd.criteria) {
    const flag = flags.find((f) => f.criterionId === criterion.id);
    if (criterion.required && flag?.status === "false") {
      addProbe(
        criterion.probeHint ||
          `Resume looks below bar on ${criterion.label} — verify current status.`,
      );
    }
  }

  // 4. Optional unknown criteria if probe budget remains
  for (const criterion of compiledJd.criteria) {
    const flag = flags.find((f) => f.criterionId === criterion.id);
    if (!criterion.required && flag?.status === "unknown") {
      addProbe(criterion.probeHint || `Ask about ${criterion.label}.`);
    }
  }

  const needsProbe =
    flags.some((f) => f.required !== false && f.status !== "true") ||
    probeQuestions.length > 0;

  return {
    flags,
    probeQuestions,
    initialStatus: needsProbe ? "Needs Probe" : "Pending",
    policyMatchPct: computePolicyMatchPct(flags),
    paperNotes,
  };
}

const NON_SUBSTANTIVE_TURN_RE =
  /^(?:hello|hi|hey|hlo|hallo|namaste|namaskar|vanakkam|namaskara|good\s+(?:morning|afternoon|evening)|can\s+you\s+hear\s+me|are\s+you\s+there|hello\s+can\s+you\s+hear\s+me|hello\s+are\s+you\s+there|audible|yes\s+audible|ok|okay|hmm+|umm+|uh+|ji|haan|han|yes|yeah|yep|no|nope|हैलो|हेलो|हलो|नमस्ते|नमस्कार|जी|हाँ|हां|आवाज़\s+आ\s+रही\s+है|क्या\s+आप\s+सुन\s+पा\s+रहे\s+हैं|ಹಲೋ|ನಮಸ್ಕಾರ|ஹலோ|வணக்கம்)$/iu;

/**
 * Returns true only when a candidate utterance carries real screening content
 * rather than a bare "hello", line-check, or hesitation filler.
 */
export function isSubstantiveCandidateText(text: string): boolean {
  const normalized = text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return false;
  if (NON_SUBSTANTIVE_TURN_RE.test(normalized)) return false;

  const words = normalized.split(" ").filter(Boolean);
  const speakableChars = normalized.replace(/\s+/g, "").length;
  return words.length >= 2 || speakableChars >= 6;
}

/**
 * Counts substantive candidate turns (excludes bare "hello" / line-check / filler turns
 * so dead or noisy calls cannot bypass the <2-turn short-call HOLD guard).
 */
export function countCandidateTurns(transcript: TranscriptTurn[]): number {
  let count = 0;
  for (const turn of transcript) {
    if (turn.role === "candidate" && isSubstantiveCandidateText(turn.text)) {
      count += 1;
    }
  }
  return count;
}

const MAX_TRANSCRIPT_LINE_CHARS = 2000;

/**
 * The browser sends the transcript, so keep only what a real call of this length can
 * hold: the opening line plus two lines per finished turn. Otherwise one request could
 * carry any amount of text into the paid models.
 */
export function boundCallTranscript(
  raw: unknown,
  turnCount: number,
): TranscriptTurn[] {
  if (!Array.isArray(raw)) return [];
  return (raw as (Partial<TranscriptTurn> | null)[])
    .filter(
      (turn): turn is TranscriptTurn =>
        (turn?.role === "candidate" || turn?.role === "interviewer") &&
        typeof turn.text === "string",
    )
    .slice(-(2 * turnCount + 1))
    .map((turn) => ({
      ...turn,
      text: turn.text.slice(0, MAX_TRANSCRIPT_LINE_CHARS),
    }));
}

export function verdictToCandidateStatus(
  verdict: PrismScorecard["verdict"],
): CandidateStatus {
  if (verdict === "SHORTLIST") return "Shortlisted";
  if (verdict === "REJECT") return "Reject";
  return "Hold";
}

export interface DeterministicVerdictInput {
  flags: PolicyFlag[];
  updatedFlags?: PolicyFlag[];
  scores: {
    roleFit: number;
    communication: number;
    appliedRound: number;
  };
  /** Scores the model failed to return; their value in `scores` must not be judged. */
  missingScores?: CallScoreKey[];
  transcript: TranscriptTurn[];
  stage2Enabled: boolean;
  stageReached: InterviewStage;
  /** The phone line dropped or the caller hung up before the end. */
  callCutOff?: boolean;
}

const CALL_SCORE_LABELS: Record<CallScoreKey, string> = {
  roleFit: "Role fit",
  communication: "Communication",
  appliedRound: "Practical round",
};

/** Shortlist floors for the two scores a candidate earns purely on the call. */
const STRONG_COMMUNICATION_PCT = 60;
const STRONG_APPLIED_ROUND_PCT = 60;

/**
 * Lists the call scores Prism left out or returned in an unusable shape.
 * A missing score is "no reading", which is different from a genuine 0.
 */
export function findMissingCallScores(answers: Record<string, unknown>): CallScoreKey[] {
  const isUsable = (raw: unknown): boolean => {
    if (!raw || typeof raw !== "object") return false;
    const answer = raw as { type?: unknown; score?: unknown };
    return answer.type === "score" && Number.isFinite(answer.score);
  };
  const missing: CallScoreKey[] = [];
  if (!isUsable(answers.role_fit)) missing.push("roleFit");
  if (!isUsable(answers.communication)) missing.push("communication");
  if (!isUsable(answers.applied_round)) missing.push("appliedRound");
  return missing;
}

/**
 * Asha introducing the practical round is not enough: the applicant has to answer in it.
 * The model scores a round nobody did as nearly 0, which would count against them.
 */
export function wasPracticalRoundReached(
  transcript: TranscriptTurn[],
  stageReached: InterviewStage,
): boolean {
  return (
    stageReached === 2 && countCandidateTurns(transcript.filter((t) => t.stage === 2)) > 0
  );
}

/** True when a scorecard has no real reading for this score, so its number must not be shown. */
export function isCallScoreMissing(
  scorecard: Pick<
    PrismScorecard,
    "missingScores" | "shortCallGuardTriggered" | "practicalRoundNotReached"
  >,
  key: CallScoreKey,
): boolean {
  return Boolean(
    scorecard.shortCallGuardTriggered ||
      scorecard.missingScores?.includes(key) ||
      (key === "appliedRound" && scorecard.practicalRoundNotReached),
  );
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** A length in one of these is an upper limit or something other than time worked. */
const NOT_EXPERIENCE_LENGTH =
  /\b(?:under|less than|up ?to|max(?:imum)?|within|join(?:ing)?|notice|contract|bond|commit(?:ment)?|stay|degree|diploma|course|age|aged|old|gap|freshers?)\b/i;

/**
 * Months of experience a requirement asks for: "1+ yr outbound calling" is 12, "2-4 years
 * in sales" is 24. Null when it does not ask for a length of experience.
 */
export function requiredExperienceMonths(label: string): number | null {
  if (NOT_EXPERIENCE_LENGTH.test(label)) return null;
  const match = new RegExp(
    `(?<![\\w.])(\\d+(?:\\.\\d+)?|${NUMBER_WORDS.join("|")})\\s*(?:(?:-|–|to)\\s*\\d+(?:\\.\\d+)?)?\\s*\\+?[\\s-]*(?:or more\\s+)?(years?|yrs?|months?|mos?)\\b`,
    "i",
  ).exec(label);
  if (!match) return null;
  const word = NUMBER_WORDS.indexOf(match[1].toLowerCase());
  const amount = word >= 0 ? word : Number(match[1]);
  const months = Math.round(/^y/i.test(match[2]) ? amount * 12 : amount);
  return months > 0 ? months : null;
}

function describeMonths(months: number): string {
  const [amount, unit] = months % 12 === 0 && months > 0 ? [months / 12, "year"] : [months, "month"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}

/** Whole months from model output, or null when it gave no usable number. */
export function readMonths(value: unknown): number | null {
  const isNumber = typeof value === "number" || (typeof value === "string" && value.trim() !== "");
  const months = isNumber ? Math.round(Number(value)) : NaN;
  return Number.isFinite(months) && months >= 0 ? months : null;
}

/**
 * The model reads how long someone worked, and this does the comparing: left to itself it
 * accepts 4 busy months as "1+ yr". Its own note is kept only when it reached the same answer.
 */
function judgeExperienceLength(
  months: number,
  neededMonths: number,
  model: { status?: unknown; evidence?: unknown },
): Pick<PolicyFlag, "status" | "evidence"> {
  const status = months >= neededMonths ? "true" : "false";
  const summary = `About ${describeMonths(months)} of experience. The job asks for ${describeMonths(neededMonths)}.`;
  const note = normalizeThreeValued(model.status) === status ? sanitizeValue(model.evidence) : "";
  const full = `${summary} ${note}`.trim();
  return { status, evidence: full.length <= 160 ? full : summary };
}

/**
 * Applies the post-call 105B audit onto the resume flags. `refusedOnCall` is set only
 * for an explicit refusal on a criterion that is `"false"`, and clears otherwise.
 */
export function mergeUpdatedFlags(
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
    const status = normalizeThreeValued(obj.status);
    const neededMonths = requiredExperienceMonths(flag.label);
    if (neededMonths !== null && flag.status !== "true") {
      const onPaper = readMonths(obj.paperMonths);
      const onCall = readMonths(obj.newMonths);
      return {
        ...flag,
        // They never said how long, so the call settled nothing
        ...(onPaper === null && onCall === null
          ? {}
          : judgeExperienceLength((onPaper ?? 0) + (onCall ?? 0), neededMonths, obj)),
        refusedOnCall: false,
      };
    }
    return {
      ...flag,
      status,
      evidence: sanitizeValue(obj.evidence, 160) || flag.evidence,
      refusedOnCall: status === "false" && obj.refused === true,
    };
  });
}

export interface DeterministicVerdictOutput {
  verdict: PrismScorecard["verdict"];
  policyMatch: number;
  policyReasons: string[];
  candidateTurns: number;
  shortCallGuardTriggered: boolean;
  candidateStatus: CandidateStatus;
}

/**
 * Deterministic final hiring gate combining 3-valued policy flags,
 * call-completeness guard (<2 candidate turns -> HOLD), and calibrated Prism scores.
 *
 * Automatic REJECT needs a refusal on the call or genuinely weak call scores.
 * A resume gap alone, a score the model never returned, or low scores from a phone call
 * that was cut off go to a human as HOLD.
 */
export function computeDeterministicVerdict(
  input: DeterministicVerdictInput,
): DeterministicVerdictOutput {
  const activeFlags = input.updatedFlags && input.updatedFlags.length > 0
    ? input.updatedFlags
    : input.flags;
  const policyMatch = computePolicyMatchPct(activeFlags);
  const candidateTurns = countCandidateTurns(input.transcript);
  const policyReasons: string[] = [];

  // Short-call guard: a call that did not happen is NEVER a rejection or shortlist
  if (candidateTurns < MIN_CANDIDATE_TURNS_FOR_VERDICT) {
    policyReasons.push(
      `Short-call guard: only ${candidateTurns} substantive candidate turn${candidateTurns === 1 ? "" : "s"} recorded (minimum ${MIN_CANDIDATE_TURNS_FOR_VERDICT} required for a final decision).`,
    );
    return {
      verdict: "HOLD",
      policyMatch,
      policyReasons,
      candidateTurns,
      shortCallGuardTriggered: true,
      candidateStatus: "Hold",
    };
  }

  const failedRequired = activeFlags.filter(
    (f) => f.required !== false && f.status === "false",
  );
  const refusedRequired = failedRequired.filter((f) => f.refusedOnCall);
  const gapRequired = failedRequired.filter((f) => !f.refusedOnCall);
  const unknownRequired = activeFlags.filter(
    (f) => f.required !== false && f.status === "unknown",
  );
  const passedRequired = activeFlags.filter(
    (f) => f.required !== false && f.status === "true",
  );

  const practicalRoundCounts =
    input.stage2Enabled && wasPracticalRoundReached(input.transcript, input.stageReached);
  const stage2Completed = !input.stage2Enabled || practicalRoundCounts;
  const composite = practicalRoundCounts
    ? Math.round(
        input.scores.roleFit * 0.4 +
          input.scores.communication * 0.25 +
          input.scores.appliedRound * 0.35,
      )
    : Math.round(input.scores.roleFit * 0.55 + input.scores.communication * 0.45);

  const missingScores = (input.missingScores ?? []).filter(
    (key) => key !== "appliedRound" || practicalRoundCounts,
  );
  const provedSkillOnCall =
    practicalRoundCounts &&
    input.scores.appliedRound >= STRONG_APPLIED_ROUND_PCT &&
    input.scores.communication >= STRONG_COMMUNICATION_PCT;

  if (missingScores.length > 0) {
    policyReasons.push(
      `${missingScores.map((key) => CALL_SCORE_LABELS[key]).join(", ")} could not be scored this time.`,
    );
  }
  if (refusedRequired.length > 0) {
    policyReasons.push(
      `Said no on the call to a must-have: ${refusedRequired.map((f) => f.label).join(", ")}.`,
    );
  }
  if (gapRequired.length > 0) {
    policyReasons.push(
      `Short of a must-have: ${gapRequired.map((f) => f.label).join(", ")}.`,
    );
  }
  if (unknownRequired.length > 0) {
    policyReasons.push(
      `Unverified required criteria remain unknown: ${unknownRequired.map((f) => f.label).join(", ")}.`,
    );
  }
  if (passedRequired.length > 0 && failedRequired.length === 0) {
    policyReasons.push(
      `Verified ${passedRequired.length} required ${passedRequired.length === 1 ? "criterion" : "criteria"} (${policyMatch}% policy alignment).`,
    );
  }
  if (input.stage2Enabled && !stage2Completed) {
    policyReasons.push("Stage 2 applied round was not reached before the call ended.");
  }

  // Role fit is already marked down for a gap, so it must not reject on its own
  // once the candidate has shown the skill in the practical round.
  const roleFitTooLow =
    input.scores.roleFit < 35 && !(gapRequired.length > 0 && provedSkillOnCall);
  const weakCallScores =
    missingScores.length === 0 &&
    (composite < 45 || roleFitTooLow || input.scores.communication < 35);

  // Deterministic REJECT branch
  const cutOffTooEarly = weakCallScores && input.callCutOff === true;
  if (refusedRequired.length > 0 || (weakCallScores && !cutOffTooEarly)) {
    if (refusedRequired.length === 0) {
      policyReasons.push(
        `Calibrated Prism score below threshold (composite ${composite}%, role fit ${input.scores.roleFit}%, communication ${input.scores.communication}%).`,
      );
    }
    return {
      verdict: "REJECT",
      policyMatch,
      policyReasons,
      candidateTurns,
      shortCallGuardTriggered: false,
      candidateStatus: "Reject",
    };
  }

  // Deterministic SHORTLIST branch
  if (
    missingScores.length === 0 &&
    failedRequired.length === 0 &&
    unknownRequired.length === 0 &&
    stage2Completed &&
    composite >= 70 &&
    input.scores.roleFit >= 65 &&
    input.scores.communication >= STRONG_COMMUNICATION_PCT &&
    (!input.stage2Enabled || input.scores.appliedRound >= STRONG_APPLIED_ROUND_PCT) &&
    policyMatch >= 70
  ) {
    policyReasons.push(
      `Strong Prism rubric performance (composite ${composite}%, applied round ${input.scores.appliedRound}%).`,
    );
    return {
      verdict: "SHORTLIST",
      policyMatch,
      policyReasons,
      candidateTurns,
      shortCallGuardTriggered: false,
      candidateStatus: "Shortlisted",
    };
  }

  // Otherwise HOLD for recruiter review
  if (cutOffTooEarly) {
    policyReasons.push(
      "The phone call was cut off, so the low scores reject nobody. Call again or decide yourself.",
    );
  } else if (missingScores.length > 0) {
    policyReasons.push("No automatic decision was made. Read the transcript or call again.");
  } else if (gapRequired.length > 0) {
    policyReasons.push(
      provedSkillOnCall
        ? `Did well in the practical round (${input.scores.appliedRound}%). A gap alone never rejects anyone, so this needs your decision.`
        : "A gap alone never rejects anyone, so this needs your decision.",
    );
  } else if (unknownRequired.length === 0 && stage2Completed) {
    policyReasons.push(
      `Borderline Prism score (composite ${composite}%) — held for human recruiter review.`,
    );
  }
  return {
    verdict: "HOLD",
    policyMatch,
    policyReasons,
    candidateTurns,
    shortCallGuardTriggered: false,
    candidateStatus: "Hold",
  };
}

// --- Campaign Retry Policy, Pre-Campaign Validator & Dual Row Builders ---

export const RETRY_OUTCOMES = new Set([
  "busy_callback",
  "unavailable_now",
  "voicemail",
  "hung_up",
  "no_usable_data",
]);

export const FINAL_OUTCOMES = new Set([
  "completed",
  "knockout_fail",
  "wrong_person",
  "not_interested",
  "do_not_call",
]);

export interface RetryDecisionInput {
  callOutcome?: string | null;
  disposition?: string | null;
  status?: CandidateStatus;
  shortCallGuardTriggered?: boolean;
}

export interface RetryDecision {
  retry: boolean;
  reason: string;
}

/**
 * Deterministic retry policy ported clean-room:
 * A call that did not happen or was cut short (<2 turns) is NEVER a rejection —
 * unknown outcomes default to retry rather than silently dropping a candidate.
 */
export function decideRetry(input: RetryDecisionInput): RetryDecision {
  if (input.shortCallGuardTriggered) {
    return { retry: true, reason: "short_call_guard" };
  }

  const outcome = String(input.callOutcome ?? "").trim().toLowerCase();
  if (outcome) {
    if (FINAL_OUTCOMES.has(outcome)) {
      return { retry: false, reason: "" };
    }
    if (RETRY_OUTCOMES.has(outcome)) {
      return { retry: true, reason: outcome };
    }
    return { retry: true, reason: `unknown_outcome:${outcome}` };
  }

  if (input.status === "Shortlisted" || input.status === "Reject") {
    return { retry: false, reason: "" };
  }
  if (input.status === "Hold") {
    return { retry: true, reason: "hold_review" };
  }
  if (input.status === "Pending" || input.status === "Needs Probe") {
    return { retry: true, reason: "not_yet_screened" };
  }

  const disposition = String(input.disposition ?? "").trim().toLowerCase() || "none";
  return { retry: true, reason: `no_rubric:${disposition}` };
}

export interface CampaignValidationSummary {
  valid: boolean;
  totalRows: number;
  dialableRows: number;
  missingPhoneIds: string[];
  invalidPhoneIds: string[];
  duplicatePhoneIds: string[];
  duplicateResumeIds: string[];
  unknownRequiredCount: number;
  problems: string[];
  warnings: string[];
}

const E164_PHONE_RE = /^\+\d{8,15}$/;

/**
 * Pure pre-campaign hygiene validator checking phone format, duplicate numbers,
 * duplicate resume hashes, and unverified required criteria coverage.
 */
export function validateCampaignCandidates(
  candidates: CandidateRecord[],
): CampaignValidationSummary {
  const seenPhones = new Map<string, string>();
  const seenHashes = new Map<string, string>();
  const missingPhoneIds: string[] = [];
  const invalidPhoneIds: string[] = [];
  const duplicatePhoneIds: string[] = [];
  const duplicateResumeIds: string[] = [];
  const problems: string[] = [];
  const warnings: string[] = [];

  let dialableRows = 0;
  let unknownRequiredCount = 0;

  for (const c of candidates) {
    const phone = (c.phone ?? "").trim();
    if (!phone) {
      missingPhoneIds.push(c.id);
      warnings.push(`${c.name}: missing phone number`);
    } else if (!E164_PHONE_RE.test(phone)) {
      invalidPhoneIds.push(c.id);
      problems.push(`${c.name}: '${phone}' is not E.164 (+ followed by 8-15 digits)`);
    } else if (seenPhones.has(phone)) {
      duplicatePhoneIds.push(c.id);
      problems.push(`${c.name}: duplicate phone number (${phone})`);
    } else {
      seenPhones.set(phone, c.id);
      dialableRows += 1;
    }

    const hash = (c.resumeHash ?? "").trim();
    if (hash) {
      if (seenHashes.has(hash)) {
        duplicateResumeIds.push(c.id);
        warnings.push(`${c.name}: duplicate resume content hash`);
      } else {
        seenHashes.set(hash, c.id);
      }
    }

    if (c.flags.some((f) => f.required !== false && f.status === "unknown")) {
      unknownRequiredCount += 1;
    }
  }

  return {
    valid: problems.length === 0,
    totalRows: candidates.length,
    dialableRows,
    missingPhoneIds,
    invalidPhoneIds,
    duplicatePhoneIds,
    duplicateResumeIds,
    unknownRequiredCount,
    problems,
    warnings,
  };
}

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * OWASP formula-safe CSV cell encoder (neutralizes spreadsheet injection `= + - @`),
 * while exempting valid E.164 phone numbers (`/^\+\d{8,15}$/`) so `+91...` numbers
 * never get corrupted by a leading apostrophe.
 */
export function escapeFormulaSafeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const flat = raw.replace(/\r?\n/g, " ").trim();
  const isE164Phone = E164_PHONE_RE.test(flat);
  const safe = !isE164Phone && CSV_FORMULA_PREFIX_RE.test(flat) ? `'${flat}` : flat;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export interface DualCampaignRowPair {
  /** Machine-safe calling context (only fields the voice agent should see). */
  campaignRow: Record<string, string>;
  /** Full human recruiter roster row (includes paper notes, scores, quotes). */
  rosterRow: Record<string, string>;
}

/**
 * Splits a CandidateRecord into a strict machine campaign row and a human roster row.
 */
export function buildDualCampaignRows(
  candidate: CandidateRecord,
  compiledJd: CompiledJD,
): DualCampaignRowPair {
  const honorific = chooseHonorific(candidate.facts?.gender, candidate.facts?.honorific === "sir"
    ? "male"
    : candidate.facts?.honorific === "ma'am"
      ? "female"
      : undefined);

  const paperFlags = candidate.flags
    .filter((f) => f.status !== "true")
    .map((f) => `${f.criterionId}:${f.status}`)
    .join(";");

  const campaignRow: Record<string, string> = {
    phone_number: candidate.phone ?? "",
    candidate_name: sanitizeValue(candidate.name, 80),
    candidate_name_spoken: sanitizeValue(candidate.facts?.spokenName, 40),
    honorific,
    role_title: sanitizeValue(compiledJd.roleTitle, 80),
    resume_city: sanitizeValue(candidate.facts?.location, 60),
    resume_experience: spokenExperience(candidate.facts?.totalExperienceMonths),
    resume_current_role: sanitizeValue(candidate.facts?.currentOrLastRole, 80),
    probe_topic: sanitizeValue(candidate.facts?.probeTopic, 60),
    probe_line: sanitizeValue(candidate.facts?.probeLine, MAX_PROBE_LINE),
    paper_flags: paperFlags,
    resume_file: sanitizeValue(candidate.fileName, 120),
  };

  const rosterRow: Record<string, string> = {
    ...campaignRow,
    status: candidate.status,
    verdict: candidate.scorecard?.verdict ?? "UNSCREENED",
    role_fit_pct: candidate.scorecard ? String(Math.round(candidate.scorecard.scores.roleFit)) : "",
    communication_pct: candidate.scorecard
      ? String(Math.round(candidate.scorecard.scores.communication))
      : "",
    applied_round_pct: candidate.scorecard
      ? String(Math.round(candidate.scorecard.scores.appliedRound))
      : "",
    policy_match_pct: candidate.scorecard
      ? String(Math.round(candidate.scorecard.scores.policyMatch))
      : String(computePolicyMatchPct(candidate.flags)),
    email: sanitizeValue(candidate.facts?.email, 120),
    extraction_notes: sanitizeValue(candidate.facts?.extractionNotes, 200),
    policy_reasons: (candidate.scorecard?.policyReasons ?? []).join(" | "),
    verbatim_quotes: (candidate.scorecard?.quotes ?? []).join(" | "),
  };

  return { campaignRow, rosterRow };
}

export const STAGE_START_STAGE2_MIN_PROB = 0.82;
export const STAGE_WRAP_UP_MIN_PROB = 0.86;

/**
 * Deterministic Stage 1 -> Stage 2 readiness gate shared by the Prism HUD snapshot
 * and server-side routing. Requires a minimum `readyScore >= 0.45` floor on the
 * `start_stage2` branch so high route probability never skips uncovered Stage 1 probes.
 */
export function shouldStartStage2(
  stageRoute: PrismStageRoute,
  routeProb: number,
  readyScore: number,
): boolean {
  return (
    (stageRoute === "start_stage2" &&
      routeProb >= STAGE_START_STAGE2_MIN_PROB &&
      readyScore >= 0.45) ||
    readyScore >= 0.65
  );
}

/**
 * Deterministic wrap-up threshold on raw `probabilities["wrap_up"]` from Prism `stage_route`.
 */
export function shouldWrapUpRoute(
  stageRoute: PrismStageRoute,
  routeProb: number,
): boolean {
  return stageRoute === "wrap_up" && routeProb >= STAGE_WRAP_UP_MIN_PROB;
}

export type PrismScoreLegend = Record<string, string> | string[];

function clampUnitProbability(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000
    : 0;
}

/**
 * Converts a 0..(N-1) Prism `score` answer into 0..100, handling both live object
 * legends (`{ "0": "...", ... }`) and array legends cleanly.
 */
export function computePrismScorePct(
  score: unknown,
  legend?: PrismScoreLegend,
  criteriaCount?: number,
): number {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return 0;
  }
  const legendCount = Array.isArray(legend)
    ? legend.length
    : legend && typeof legend === "object"
      ? Object.keys(legend).length
      : 0;
  const n = criteriaCount ?? (legendCount > 0 ? legendCount : 5);
  if (n <= 1) return score > 0 ? 100 : 0;
  const scaled = Math.round((score / (n - 1)) * 100);
  return Math.max(0, Math.min(100, scaled));
}

/**
 * Extracts normalized 0..1 score-bin probabilities ordered numerically 0..N-1
 * so 5-bin probability bars never scramble when Prism returns an object `legend`.
 */
export function extractPrismScoreProbabilities(
  probabilities: Record<string, number> | number[] | undefined,
  legend?: PrismScoreLegend,
  criteriaCount = 5,
): number[] {
  if (Array.isArray(probabilities)) {
    return probabilities.map((v) => clampUnitProbability(v));
  }
  if (probabilities && typeof probabilities === "object") {
    const probMap = probabilities as Record<string, unknown>;
    if (Array.isArray(legend) && legend.length > 0) {
      return legend.map((label, idx) => {
        const byLabel = probMap[label];
        if (typeof byLabel === "number" && Number.isFinite(byLabel)) {
          return clampUnitProbability(byLabel);
        }
        return clampUnitProbability(probMap[String(idx)]);
      });
    }
    if (legend && typeof legend === "object" && !Array.isArray(legend)) {
      const entries = Object.entries(legend);
      if (entries.length > 0) {
        const ordered = entries
          .map(([key, label], idx) => {
            const num = /^\d+$/.test(key.trim())
              ? Number(key.trim())
              : Number.POSITIVE_INFINITY;
            return { key, label, num, idx };
          })
          .sort((a, b) => a.num - b.num || a.idx - b.idx);
        return ordered.map(({ key, label }) => {
          const byLabel = probMap[label];
          if (typeof byLabel === "number" && Number.isFinite(byLabel)) {
            return clampUnitProbability(byLabel);
          }
          return clampUnitProbability(probMap[key]);
        });
      }
    }
    const keys = Object.keys(probMap);
    const allNumeric = keys.length > 0 && keys.every((k) => /^\d+$/.test(k.trim()));
    const orderedKeys = allNumeric
      ? [...keys].sort((a, b) => Number(a.trim()) - Number(b.trim()))
      : keys;
    return orderedKeys.map((k) => clampUnitProbability(probMap[k]));
  }
  return Array.from({ length: criteriaCount }, () => 0);
}

export const STAGE1_OFF_TOPIC_THRESHOLD = 0.65;
export const STAGE2_OFF_TOPIC_THRESHOLD = 0.82;

/**
 * Stage-aware off-topic threshold: Stage 2 practical/role-play turns allow richer
 * domain vocabulary without false-positive off-topic deflections.
 */
export function isOffTopicForStage(
  stage: InterviewStage,
  offTopicScore: number,
): boolean {
  const threshold = stage === 2 ? STAGE2_OFF_TOPIC_THRESHOLD : STAGE1_OFF_TOPIC_THRESHOLD;
  return offTopicScore >= threshold;
}

const PROBE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "your",
  "their",
  "about",
  "into",
  "have",
  "has",
  "been",
  "confirm",
  "ask",
  "verify",
  "check",
  "call",
  "resume",
  "role",
  "candidate",
  "work",
  "experience",
  "status",
  "current",
  "looks",
  "below",
  "bar",
  "step",
  "how",
  "you",
  "did",
  "are",
  "can",
  "will",
  "walk",
  "through",
  "handled",
  "they",
  "what",
]);

function extractProbeKeywords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/);
  const out = new Set<string>();
  for (const w of words) {
    if (w.length >= 3 && !PROBE_STOPWORDS.has(w)) {
      out.add(w);
    }
  }
  return out;
}

function hasKeywordOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const token of a) {
    if (b.has(token)) return true;
  }
  return false;
}

/**
 * Reconciles incoming candidate `flags` and `probeQuestions` against the current
 * `compiledJd.criteria` so deleting or editing a criterion in the Role Brief
 * guarantees Asha never probes or fails a candidate on a deleted criterion.
 */
export function reconcileCandidateCriteria(params: {
  compiledJd: CompiledJD;
  flags: PolicyFlag[];
  probeQuestions?: string[];
  facts?: CandidateFacts;
}): { flags: PolicyFlag[]; probeQuestions: string[] } {
  const activeCriteria = Array.isArray(params.compiledJd.criteria)
    ? params.compiledJd.criteria
    : [];
  const activeById = new Map(activeCriteria.map((c) => [c.id, c]));

  const keptFlags: PolicyFlag[] = [];
  const seenFlagIds = new Set<string>();
  const droppedFlags: PolicyFlag[] = [];

  for (const flag of Array.isArray(params.flags) ? params.flags : []) {
    const criterion = activeById.get(flag.criterionId);
    if (!criterion) {
      droppedFlags.push(flag);
      continue;
    }
    if (seenFlagIds.has(flag.criterionId)) continue;
    seenFlagIds.add(flag.criterionId);
    keptFlags.push({
      ...flag,
      label: criterion.label,
      required: criterion.required,
    });
  }

  const activeExactProbes = new Set<string>();
  const activeKeywords = new Set<string>();
  for (const c of activeCriteria) {
    if (c.probeHint) activeExactProbes.add(sanitizeValue(c.probeHint, 180).toLowerCase());
    if (c.label) activeExactProbes.add(sanitizeValue(c.label, 180).toLowerCase());
    for (const kw of extractProbeKeywords(`${c.id} ${c.label} ${c.probeHint ?? ""}`)) {
      activeKeywords.add(kw);
    }
  }

  const droppedOnlyKeywords = new Set<string>();
  for (const df of droppedFlags) {
    for (const kw of extractProbeKeywords(`${df.criterionId} ${df.label}`)) {
      if (!activeKeywords.has(kw)) {
        droppedOnlyKeywords.add(kw);
      }
    }
  }

  const probeTopic = sanitizeValue(params.facts?.probeTopic, 80);
  const topicKeywords = probeTopic ? extractProbeKeywords(probeTopic) : new Set<string>();
  const probeTopicLower = probeTopic.toLowerCase();

  const keptProbes: string[] = [];
  const seenProbes = new Set<string>();
  const pushProbe = (raw: string) => {
    const clean = sanitizeValue(raw, 180);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenProbes.has(key) || keptProbes.length >= 4) return;
    seenProbes.add(key);
    keptProbes.push(clean);
  };

  for (const rawProbe of Array.isArray(params.probeQuestions) ? params.probeQuestions : []) {
    const clean = sanitizeValue(rawProbe, 180);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const probeKeywords = extractProbeKeywords(clean);

    // Exact match to an active criterion hint/label always stays
    if (activeExactProbes.has(lower)) {
      pushProbe(clean);
      continue;
    }

    // Drop any probe referencing keywords unique to a deleted criterion
    if (droppedOnlyKeywords.size > 0 && hasKeywordOverlap(probeKeywords, droppedOnlyKeywords)) {
      continue;
    }

    // Keep concrete resume verification probes tied to facts.probeTopic
    const isResumeTopicProbe =
      lower.startsWith("walk through how you handled ") ||
      (probeTopicLower.length > 0 &&
        (lower.includes(probeTopicLower) || hasKeywordOverlap(probeKeywords, topicKeywords)));
    if (isResumeTopicProbe) {
      pushProbe(clean);
      continue;
    }

    // Otherwise keep only probes grounded in at least one active criterion
    if (activeCriteria.length > 0 && hasKeywordOverlap(probeKeywords, activeKeywords)) {
      pushProbe(clean);
    }
  }

  // If all incoming probes were orphaned/empty, rebuild probes strictly from active criteria + probeTopic
  if (keptProbes.length === 0) {
    for (const c of activeCriteria) {
      const f = keptFlags.find((x) => x.criterionId === c.id);
      if (c.required && f?.status === "unknown") {
        pushProbe(c.probeHint || `Confirm ${c.label} on the call.`);
      }
    }
    if (probeTopic) {
      pushProbe(`Walk through how you handled "${probeTopic}" step by step.`);
    }
    for (const c of activeCriteria) {
      const f = keptFlags.find((x) => x.criterionId === c.id);
      if (c.required && f?.status === "false") {
        pushProbe(c.probeHint || `Verify current status on ${c.label}.`);
      }
    }
    for (const c of activeCriteria) {
      const f = keptFlags.find((x) => x.criterionId === c.id);
      if (!c.required && f?.status === "unknown") {
        pushProbe(c.probeHint || `Ask about ${c.label}.`);
      }
    }
  }

  return { flags: keptFlags, probeQuestions: keptProbes };
}

export const MAX_SAARAS_KEYTERMS = 12;
export const MAX_SAARAS_KEYTERM_CHARS = 64;

const COMMON_INDIAN_HIRING_KEYTERMS = ["CTC", "LPA"] as const;

export interface TurnKeytermInput {
  compiledJd?: {
    keyterms?: string[] | null;
    roleTitle?: string | null;
  } | null;
  candidate?: {
    name?: string | null;
    facts?: {
      skills?: string[] | null;
      location?: string | null;
      currentOrLastRole?: string | null;
      probeTopic?: string | null;
    } | null;
  } | null;
}

/**
 * Builds a slim, high-signal keyterm list for Saaras v4 (`<= 12` terms, `<= 64` chars)
 * containing only proper nouns, locations, rare JD terms, and Indian hiring acronyms
 * (`CTC`, `LPA`) to avoid over-biasing STT on generic words or long phrases.
 */
export function buildTurnKeyterms(state: TurnKeytermInput): string[] {
  const candidates: Array<string | null | undefined> = [];

  candidates.push(state.candidate?.name);
  candidates.push(state.candidate?.facts?.location);
  if (Array.isArray(state.compiledJd?.keyterms)) {
    candidates.push(...state.compiledJd.keyterms.slice(0, 8));
  }
  candidates.push(...COMMON_INDIAN_HIRING_KEYTERMS);

  const out: string[] = [];
  const seen = new Set<string>();

  for (const raw of candidates) {
    if (out.length >= MAX_SAARAS_KEYTERMS) break;
    if (typeof raw !== "string") continue;
    for (const part of raw.split(/[,;]+/)) {
      if (out.length >= MAX_SAARAS_KEYTERMS) break;
      const cleaned = part
        .normalize("NFC")
        .replace(/[\u0000-\u001f\u007f]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_SAARAS_KEYTERM_CHARS)
        .trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
  }

  return out;
}

export const PRISM_CRITERION_FALLBACK_MIN_PROB = 0.8;

export interface PrismCriterionSignal {
  choice: string;
  probability: number;
}

/**
 * Applies batched Prism scorecard `crit_<criterionId>` fallback signals ONLY to
 * required criteria that remain `"unknown"` after 105B transcript audit (or when
 * 105B failed). Maps `met` -> `"true"` and `unmet` -> `"false"` when raw choice
 * probability >= 0.80; otherwise leaves `"unknown"` untouched.
 */
export function applyPrismCriterionFallback(
  flags: PolicyFlag[],
  prismSignals: Record<string, PrismCriterionSignal | undefined>,
): PolicyFlag[] {
  return flags.map((flag) => {
    if (flag.required === false || flag.status !== "unknown") {
      return flag;
    }
    const signal = prismSignals[flag.criterionId];
    if (!signal || !Number.isFinite(signal.probability)) {
      return flag;
    }
    if (signal.probability < PRISM_CRITERION_FALLBACK_MIN_PROB) {
      return flag;
    }
    const pct = Math.round(Math.max(0, Math.min(1, signal.probability)) * 100);
    // "Met" comes without a length, so it cannot settle how long someone worked
    if (signal.choice === "met" && requiredExperienceMonths(flag.label) === null) {
      return {
        ...flag,
        status: "true",
        evidence: `Verified on call (Prism fallback, ${pct}%).`,
      };
    }
    if (signal.choice === "unmet") {
      return {
        ...flag,
        status: "false",
        evidence: `Not met on call (Prism fallback, ${pct}%).`,
      };
    }
    return flag;
  });
}

export const DOC_AI_PARTIAL_OCR_NOTE =
  "Some resume pages were partially scanned by OCR; missing items will be verified live on the call.";

/**
 * Appends a factual extraction note onto `CandidateFacts.extractionNotes` without
 * dropping existing notes or duplicating identical text.
 */
export function appendExtractionNote(
  existing: string | null | undefined,
  note: string,
): string {
  const cleanNote = sanitizeValue(note, 180);
  const cleanExisting = sanitizeValue(existing, 160);
  if (!cleanExisting) return cleanNote;
  if (!cleanNote || cleanExisting.toLowerCase().includes(cleanNote.toLowerCase())) {
    return cleanExisting;
  }
  return `${cleanExisting} ${cleanNote}`;
}
