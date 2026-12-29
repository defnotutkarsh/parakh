import {
  SAMPLE_CANDIDATES,
  SAMPLE_COMPILED_JD,
  SAMPLE_JD_TEXT,
} from "@/lib/sample-fixture";
import {
  LANGUAGE_PRESETS,
  type CandidateRecord,
  type CompiledJD,
  type LanguageMode,
} from "@/lib/types";

export interface CampaignRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  language: LanguageMode;
  jdText: string;
  compiledJd: CompiledJD | null;
  candidates: CandidateRecord[];
  selectedCandidateId: string | null;
  isSample?: boolean;
}

export interface CampaignStoreState {
  activeCampaignId: string;
  campaigns: CampaignRecord[];
}

export interface CampaignKpis {
  total: number;
  ready: number;
  screened: number;
  shortlisted: number;
  retry: number;
}

export interface PreCampaignValidation {
  valid: boolean;
  missingPhoneCount: number;
  duplicatePhoneCount: number;
  duplicateNameCount: number;
  unknownRequiredCount: number;
  warnings: string[];
  candidateWarnings: Record<string, string[]>;
}

const CAMPAIGNS_STORAGE_KEY = "parakh.campaigns.v1";
// v2: v1 could hold resumes where a few busy months had passed as "1+ yr"
const PARSE_CACHE_STORAGE_KEY = "parakh.parse-cache.v2";
const MAX_PARSE_CACHE_ENTRIES = 36;
const SAMPLE_CAMPAIGN_ID = "campaign-sample-cloudbreeze";
const FIXED_SAMPLE_ISO = "2026-12-26T00:00:00.000Z";

export function normalizeUiLanguage(lang: LanguageMode | string | undefined): LanguageMode {
  if (
    typeof lang === "string" &&
    Object.prototype.hasOwnProperty.call(LANGUAGE_PRESETS, lang)
  ) {
    return lang as LanguageMode;
  }
  return "hinglish";
}

export function createSampleCampaign(): CampaignRecord {
  const candidates = structuredClone(SAMPLE_CANDIDATES);
  return {
    id: SAMPLE_CAMPAIGN_ID,
    name: "Inside Sales · CloudBreeze (Sample)",
    createdAt: FIXED_SAMPLE_ISO,
    updatedAt: FIXED_SAMPLE_ISO,
    language: "hinglish",
    jdText: SAMPLE_JD_TEXT,
    compiledJd: structuredClone(SAMPLE_COMPILED_JD),
    candidates,
    selectedCandidateId: candidates[0]?.id ?? null,
    isSample: true,
  };
}

export function createEmptyCampaign(
  name = "Untitled Role Campaign",
  language: LanguageMode = "hinglish",
): CampaignRecord {
  const now = new Date().toISOString();
  return {
    id: `campaign-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    createdAt: now,
    updatedAt: now,
    language: normalizeUiLanguage(language),
    jdText: "",
    compiledJd: null,
    candidates: [],
    selectedCandidateId: null,
    isSample: false,
  };
}

const SERVER_SNAPSHOT: CampaignStoreState = (() => {
  const sample = createSampleCampaign();
  return {
    activeCampaignId: sample.id,
    campaigns: [sample],
  };
})();

let clientSnapshot: CampaignStoreState | null = null;
const listeners = new Set<() => void>();

function sanitizeCandidateForStorage(c: CandidateRecord): CandidateRecord {
  // Keep localStorage lean by trimming long raw resume markdown
  if (!c.resumeText || c.resumeText.length <= 1200) return c;
  return { ...c, resumeText: c.resumeText.slice(0, 1200) };
}

function readFromLocalStorage(): CampaignStoreState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    if (!raw) return SERVER_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<CampaignStoreState>;
    if (!Array.isArray(parsed.campaigns) || parsed.campaigns.length === 0) {
      return SERVER_SNAPSHOT;
    }
    const validCampaigns = parsed.campaigns
      .filter(
        (c): c is CampaignRecord =>
          Boolean(c && typeof c.id === "string" && typeof c.name === "string" && Array.isArray(c.candidates)),
      )
      .map((c) => ({
        ...c,
        language: normalizeUiLanguage(c.language),
      }));
    if (validCampaigns.length === 0) return SERVER_SNAPSHOT;
    const activeId = validCampaigns.some((c) => c.id === parsed.activeCampaignId)
      ? (parsed.activeCampaignId as string)
      : validCampaigns[0].id;
    return {
      activeCampaignId: activeId,
      campaigns: validCampaigns,
    };
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function writeToLocalStorage(state: CampaignStoreState): void {
  if (typeof window === "undefined") return;
  try {
    const slimState: CampaignStoreState = {
      activeCampaignId: state.activeCampaignId,
      campaigns: state.campaigns.map((camp) => ({
        ...camp,
        candidates: camp.candidates.map(sanitizeCandidateForStorage),
      })),
    };
    window.localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(slimState));
  } catch {
    // Ignore quota errors gracefully; state still holds in React memory
  }
}

export function getServerCampaignSnapshot(): CampaignStoreState {
  return SERVER_SNAPSHOT;
}

export function getClientCampaignSnapshot(): CampaignStoreState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!clientSnapshot) {
    clientSnapshot = readFromLocalStorage();
  }
  return clientSnapshot;
}

export function subscribeCampaignStore(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === CAMPAIGNS_STORAGE_KEY) {
      clientSnapshot = readFromLocalStorage();
      listeners.forEach((fn) => fn());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function updateCampaignStore(
  updater: (prev: CampaignStoreState) => CampaignStoreState,
): void {
  const current = getClientCampaignSnapshot();
  const next = updater(current);
  clientSnapshot = next;
  writeToLocalStorage(next);
  listeners.forEach((fn) => fn());
}

// --- SHA-256 Client Resume Parse Cache (localStorage) ---

interface ParseCacheEntry {
  cachedAt: number;
  candidate: CandidateRecord;
}

export function getCachedResumeParse(cacheKey: string): CandidateRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PARSE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, ParseCacheEntry>;
    const hit = map[cacheKey];
    if (!hit?.candidate) return null;
    return {
      ...structuredClone(hit.candidate),
      cached: true,
    };
  } catch {
    return null;
  }
}

export function saveCachedResumeParse(
  cacheKey: string,
  candidate: CandidateRecord,
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(PARSE_CACHE_STORAGE_KEY);
    const map: Record<string, ParseCacheEntry> = raw ? JSON.parse(raw) : {};
    map[cacheKey] = {
      cachedAt: Date.now(),
      candidate: sanitizeCandidateForStorage(candidate),
    };
    const keys = Object.keys(map);
    if (keys.length > MAX_PARSE_CACHE_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.cachedAt ?? 0) - (map[b]?.cachedAt ?? 0))
        .slice(0, keys.length - MAX_PARSE_CACHE_ENTRIES)
        .forEach((k) => {
          delete map[k];
        });
    }
    window.localStorage.setItem(PARSE_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

// --- Retry Decision, KPIs & Pre-Campaign Hygiene Validator ---

export function isRetryCandidate(candidate: CandidateRecord): boolean {
  if (candidate.scorecard?.shortCallGuardTriggered) return true;
  return (
    candidate.status === "Pending" ||
    candidate.status === "Needs Probe" ||
    candidate.status === "Hold"
  );
}

export function getRetryReason(candidate: CandidateRecord): string {
  if (candidate.scorecard?.shortCallGuardTriggered) {
    return "Short call (<2 candidate turns)";
  }
  if (candidate.status === "Hold") {
    return candidate.scorecard?.policyReasons?.[0] || "Hold verdict — follow-up needed";
  }
  if (candidate.status === "Needs Probe") {
    const unknownCount = candidate.flags.filter((f) => f.status === "unknown").length;
    return unknownCount > 0
      ? `${unknownCount} unverified JD criteria on resume`
      : "Unscreened — probe queued";
  }
  return "Not yet screened";
}

export function computeCampaignKpis(candidates: CandidateRecord[]): CampaignKpis {
  let ready = 0;
  let screened = 0;
  let shortlisted = 0;
  let retry = 0;

  for (const c of candidates) {
    if (c.status === "Pending" || c.status === "Needs Probe") {
      ready += 1;
    }
    if (
      c.status === "Screened" ||
      c.status === "Shortlisted" ||
      c.status === "Hold" ||
      c.status === "Reject"
    ) {
      screened += 1;
    }
    if (c.status === "Shortlisted") {
      shortlisted += 1;
    }
    if (isRetryCandidate(c)) {
      retry += 1;
    }
  }

  return {
    total: candidates.length,
    ready,
    screened,
    shortlisted,
    retry,
  };
}

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function validateCampaignRoster(
  candidates: CandidateRecord[],
): PreCampaignValidation {
  const phoneCounts = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  const candidateWarnings: Record<string, string[]> = {};

  let missingPhoneCount = 0;
  let unknownRequiredCount = 0;

  for (const c of candidates) {
    const digits = normalizePhoneDigits(c.phone || "");
    if (digits.length < 10) {
      missingPhoneCount += 1;
    } else {
      phoneCounts.set(digits, (phoneCounts.get(digits) ?? 0) + 1);
    }

    const normName = c.name.trim().toLowerCase();
    if (normName) {
      nameCounts.set(normName, (nameCounts.get(normName) ?? 0) + 1);
    }

    const reqUnknown = c.flags.filter(
      (f) => f.required !== false && f.status === "unknown",
    ).length;
    if (reqUnknown > 0) {
      unknownRequiredCount += 1;
    }
  }

  let duplicatePhoneCount = 0;
  let duplicateNameCount = 0;

  for (const c of candidates) {
    const notes: string[] = [];
    const digits = normalizePhoneDigits(c.phone || "");
    if (digits.length < 10) {
      notes.push("Missing 10-digit phone");
    } else if ((phoneCounts.get(digits) ?? 0) > 1) {
      duplicatePhoneCount += 1;
      notes.push("Duplicate phone in queue");
    }

    const normName = c.name.trim().toLowerCase();
    if (normName && (nameCounts.get(normName) ?? 0) > 1) {
      duplicateNameCount += 1;
      notes.push("Duplicate candidate name");
    }

    if (notes.length > 0) {
      candidateWarnings[c.id] = notes;
    }
  }

  const warnings: string[] = [];
  if (missingPhoneCount > 0) {
    warnings.push(`${missingPhoneCount} missing phone`);
  }
  if (duplicatePhoneCount > 0) {
    warnings.push(`${duplicatePhoneCount} duplicate phone rows`);
  }
  if (duplicateNameCount > 0) {
    warnings.push(`${duplicateNameCount} duplicate names`);
  }

  return {
    valid: warnings.length === 0,
    missingPhoneCount,
    duplicatePhoneCount,
    duplicateNameCount,
    unknownRequiredCount,
    warnings,
    candidateWarnings,
  };
}

function scorecardVerdictRank(candidate: CandidateRecord): number {
  if (
    candidate.status === "Shortlisted" ||
    candidate.scorecard?.verdict === "SHORTLIST"
  ) {
    return 3;
  }
  if (
    candidate.status === "Hold" ||
    candidate.status === "Screened" ||
    candidate.scorecard?.verdict === "HOLD"
  ) {
    return 2;
  }
  if (
    candidate.status === "Reject" ||
    candidate.scorecard?.verdict === "REJECT"
  ) {
    return 1;
  }
  return 0;
}

/**
 * Adds an uploaded resume to a job. If that person is already there and has been
 * screened, their record is kept as it is; otherwise the fresh parse replaces it
 * under the same id, so a saved call stays attached.
 */
export function mergeUploadedCandidate(
  candidates: CandidateRecord[],
  incoming: CandidateRecord,
): { candidates: CandidateRecord[]; candidateId: string; keptExisting: boolean } {
  const existing = candidates.find(
    (c) =>
      c.id === incoming.id ||
      (incoming.resumeHash && c.resumeHash === incoming.resumeHash),
  );
  if (!existing) {
    return {
      candidates: [incoming, ...candidates],
      candidateId: incoming.id,
      keptExisting: false,
    };
  }
  if (existing.scorecard) {
    return { candidates, candidateId: existing.id, keptExisting: true };
  }
  return {
    candidates: candidates.map((c) =>
      c === existing
        ? {
            ...incoming,
            id: existing.id,
            ...(existing.phoneCall ? { phoneCall: existing.phoneCall } : {}),
          }
        : c,
    ),
    candidateId: existing.id,
    keptExisting: false,
  };
}

/**
 * Deduplicates campaign candidates using the exact phone (last 10 digits) and
 * trimmed lowercase name matching rules from `validateCampaignRoster`.
 * Uses connected-component grouping so chained phone/name duplicates resolve to one winner.
 * `hasSavedCall` keeps an unscored applicant whose call is saved over one without a call.
 */
export function dedupeCampaignCandidates(
  candidates: CandidateRecord[],
  hasSavedCall: (candidateId: string) => boolean = () => false,
): {
  candidates: CandidateRecord[];
  removedCount: number;
  removedIds: string[];
  replacementMap: Record<string, string>;
} {
  const n = candidates.length;
  if (n <= 1) {
    return {
      candidates: [...candidates],
      removedCount: 0,
      removedIds: [],
      replacementMap: {},
    };
  }

  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) {
      root = parent[root];
    }
    let curr = x;
    while (parent[curr] !== root) {
      const next = parent[curr];
      parent[curr] = root;
      curr = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      if (ra < rb) parent[rb] = ra;
      else parent[ra] = rb;
    }
  };

  const firstByPhone = new Map<string, number>();
  const firstByName = new Map<string, number>();

  for (let i = 0; i < n; i += 1) {
    const c = candidates[i];
    const digits = normalizePhoneDigits(c.phone || "");
    if (digits.length === 10) {
      const prev = firstByPhone.get(digits);
      if (prev !== undefined) {
        union(prev, i);
      } else {
        firstByPhone.set(digits, i);
      }
    }

    const normName = c.name.trim().toLowerCase();
    if (normName) {
      const prev = firstByName.get(normName);
      if (prev !== undefined) {
        union(prev, i);
      } else {
        firstByName.set(normName, i);
      }
    }
  }

  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    const list = groups.get(root);
    if (list) {
      list.push(i);
    } else {
      groups.set(root, [i]);
    }
  }

  const winnerIndices = new Set<number>();
  const removedIds: string[] = [];
  const replacementMap: Record<string, string> = {};

  for (const indices of groups.values()) {
    if (indices.length === 1) {
      winnerIndices.add(indices[0]);
      continue;
    }

    const sorted = [...indices].sort((aIdx, bIdx) => {
      const a = candidates[aIdx];
      const b = candidates[bIdx];
      const aHasScore = Boolean(a.scorecard);
      const bHasScore = Boolean(b.scorecard);
      if (aHasScore !== bHasScore) {
        return aHasScore ? -1 : 1;
      }
      if (aHasScore && bHasScore) {
        const aTurns = a.scorecard?.candidateTurns ?? 0;
        const bTurns = b.scorecard?.candidateTurns ?? 0;
        if (aTurns !== bTurns) {
          return bTurns - aTurns;
        }
        const aRank = scorecardVerdictRank(a);
        const bRank = scorecardVerdictRank(b);
        if (aRank !== bRank) {
          return bRank - aRank;
        }
      }
      return (
        Number(hasSavedCall(b.id)) - Number(hasSavedCall(a.id)) || aIdx - bIdx
      );
    });

    const winnerIdx = sorted[0];
    const winnerId = candidates[winnerIdx].id;
    winnerIndices.add(winnerIdx);

    for (let k = 1; k < sorted.length; k += 1) {
      const loserId = candidates[sorted[k]].id;
      removedIds.push(loserId);
      replacementMap[loserId] = winnerId;
    }
  }

  const surviving = candidates.filter((_, idx) => winnerIndices.has(idx));
  return {
    candidates: surviving,
    removedCount: removedIds.length,
    removedIds,
    replacementMap,
  };
}

const PROBE_STOPWORDS = new Set([
  "about",
  "after",
  "also",
  "and",
  "ask",
  "candidate",
  "confirm",
  "daily",
  "directly",
  "experience",
  "from",
  "have",
  "into",
  "more",
  "must",
  "need",
  "needs",
  "only",
  "probe",
  "role",
  "that",
  "their",
  "them",
  "they",
  "this",
  "verify",
  "with",
  "work",
  "working",
  "year",
  "years",
  "your",
]);

function extractCriterionTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 4 && !PROBE_STOPWORDS.has(tok));
}

function normalizePromptText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Keeps every candidate's checklist flags, facts.criterionClaims, scorecard updatedFlags,
 * probeQuestions, and pre-call status strictly synced whenever Role Brief criteria are
 * edited, added, or deleted.
 */
export function syncCandidatesWithCompiledJd(
  candidates: CandidateRecord[],
  prevJd: CompiledJD | null,
  nextJd: CompiledJD,
): CandidateRecord[] {
  if (candidates.length === 0) return candidates;

  const nextCriteriaById = new Map(nextJd.criteria.map((c) => [c.id, c]));
  const survivingIds = new Set(nextCriteriaById.keys());
  const prevCriteria = prevJd?.criteria ?? [];
  const deletedCriteria = prevCriteria.filter((c) => !survivingIds.has(c.id));

  const survivingTokenSet = new Set<string>();
  for (const c of nextJd.criteria) {
    for (const tok of extractCriterionTokens(`${c.id} ${c.label} ${c.probeHint}`)) {
      survivingTokenSet.add(tok);
    }
  }

  const deletedHintsNormalized = new Set(
    deletedCriteria.map((c) => normalizePromptText(c.probeHint)).filter(Boolean),
  );
  const deletedUniqueTokens = deletedCriteria.map((c) => {
    const raw = extractCriterionTokens(`${c.id} ${c.label} ${c.probeHint}`);
    return new Set(raw.filter((tok) => !survivingTokenSet.has(tok)));
  });

  const isStaleProbeForDeletedCriterion = (probe: string): boolean => {
    if (deletedCriteria.length === 0) return false;
    const norm = normalizePromptText(probe);
    if (!norm) return true;
    if (deletedHintsNormalized.has(norm)) return true;

    const probeTokens = extractCriterionTokens(probe);
    if (probeTokens.length === 0) return false;

    for (const uniqueSet of deletedUniqueTokens) {
      if (uniqueSet.size === 0) continue;
      let uniqueHits = 0;
      for (const tok of probeTokens) {
        if (uniqueSet.has(tok)) uniqueHits += 1;
      }
      if (uniqueHits >= 2) return true;
      if (uniqueHits === 1 && uniqueSet.size <= 2) return true;
    }
    return false;
  };

  return candidates.map((candidate) => {
    const existingById = new Map(
      candidate.flags.map((flag) => [flag.criterionId, flag]),
    );

    const nextFlags = nextJd.criteria.map((criterion) => {
      const existing = existingById.get(criterion.id);
      if (existing) {
        return {
          ...existing,
          label: criterion.label,
          required: criterion.required,
        };
      }
      return {
        criterionId: criterion.id,
        label: criterion.label,
        status: "unknown" as const,
        evidence: "Added to role brief — Asha will confirm live.",
        required: criterion.required,
      };
    });

    const nextFacts = candidate.facts
      ? {
          ...candidate.facts,
          criterionClaims: Object.fromEntries(
            Object.entries(candidate.facts.criterionClaims ?? {}).filter(
              ([id]) => survivingIds.has(id),
            ),
          ),
        }
      : undefined;

    const nextScorecard = candidate.scorecard
      ? {
          ...candidate.scorecard,
          ...(candidate.scorecard.updatedFlags
            ? {
                updatedFlags: candidate.scorecard.updatedFlags
                  .filter((f) => survivingIds.has(f.criterionId))
                  .map((f) => {
                    const matched = nextCriteriaById.get(f.criterionId);
                    return matched
                      ? { ...f, label: matched.label, required: matched.required }
                      : f;
                  }),
              }
            : {}),
        }
      : undefined;

    const prunedProbes = candidate.probeQuestions.filter(
      (q) => !isStaleProbeForDeletedCriterion(q),
    );
    const seenProbeNorms = new Set(prunedProbes.map(normalizePromptText));

    // Ensure newly added or surviving unknown criteria have a concrete probe question
    for (const flag of nextFlags) {
      if (flag.status !== "unknown") continue;
      const criterion = nextCriteriaById.get(flag.criterionId);
      if (!criterion?.probeHint) continue;
      const hintNorm = normalizePromptText(criterion.probeHint);
      if (seenProbeNorms.has(hintNorm)) continue;

      const hintTokens = extractCriterionTokens(
        `${criterion.label} ${criterion.probeHint}`,
      );
      const alreadyCovered = prunedProbes.some((existingQ) => {
        const qTokens = new Set(extractCriterionTokens(existingQ));
        let overlap = 0;
        for (const tok of hintTokens) {
          if (qTokens.has(tok)) overlap += 1;
        }
        return overlap >= 2;
      });
      if (!alreadyCovered && prunedProbes.length < 4) {
        prunedProbes.push(criterion.probeHint);
        seenProbeNorms.add(hintNorm);
      }
    }

    let nextStatus = candidate.status;
    if (
      !candidate.scorecard &&
      (candidate.status === "Needs Probe" || candidate.status === "Pending")
    ) {
      const hasUnknown = nextFlags.some((f) => f.status === "unknown");
      nextStatus = hasUnknown ? "Needs Probe" : "Pending";
    }

    return {
      ...candidate,
      status: nextStatus,
      flags: nextFlags,
      probeQuestions: prunedProbes,
      ...(nextFacts ? { facts: nextFacts } : {}),
      ...(nextScorecard ? { scorecard: nextScorecard } : {}),
    };
  });
}
