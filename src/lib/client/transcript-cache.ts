import {
  getClientCampaignSnapshot,
  type CampaignRecord,
} from "@/lib/client/campaigns";
import type { InterviewStage, TranscriptTurn } from "@/lib/types";

export interface CachedTranscriptEntry {
  /**
   * The job this call was for. Missing on entries saved by older versions;
   * "" when an old entry could belong to more than one job.
   */
  campaignId?: string;
  candidateId: string;
  transcript: TranscriptTurn[];
  stageReached: InterviewStage;
  savedAt: number;
  /** True from the end of the call until its scorecard is ready. */
  awaitingScore?: boolean;
  /** Where the audio is stored. Missing when the call was not recorded. */
  recordingId?: string;
}

/** The same resume gets the same applicant id in every job, so the key needs both. */
export function transcriptKey(campaignId: string, candidateId: string): string {
  return `${campaignId}::${candidateId}`;
}

const TRANSCRIPT_CACHE_STORAGE_KEY = "parakh.transcript-cache.v1";
/** About 10 KB each, and browsers give a site 5 MB. */
export const MAX_TRANSCRIPT_CACHE_ENTRIES = 200;

const SERVER_TRANSCRIPT_SNAPSHOT: Record<string, CachedTranscriptEntry> = {};

let clientTranscriptSnapshot: Record<string, CachedTranscriptEntry> | null = null;
const listeners = new Set<() => void>();

function isValidEntry(value: unknown): value is CachedTranscriptEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<CachedTranscriptEntry>;
  return (
    typeof entry.candidateId === "string" &&
    entry.candidateId.length > 0 &&
    Array.isArray(entry.transcript) &&
    (entry.stageReached === 1 || entry.stageReached === 2) &&
    typeof entry.savedAt === "number" &&
    Number.isFinite(entry.savedAt)
  );
}

function readFromLocalStorage(): Record<string, CachedTranscriptEntry> {
  if (typeof window === "undefined") return SERVER_TRANSCRIPT_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(TRANSCRIPT_CACHE_STORAGE_KEY);
    if (!raw) return SERVER_TRANSCRIPT_SNAPSHOT;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return SERVER_TRANSCRIPT_SNAPSHOT;
    }
    const clean: Record<string, CachedTranscriptEntry> = {};
    let count = 0;
    for (const [key, val] of Object.entries(parsed)) {
      if (isValidEntry(val)) {
        clean[key] = val;
        count += 1;
      }
    }
    if (count === 0) return SERVER_TRANSCRIPT_SNAPSHOT;
    const adopted = adoptLegacyTranscripts(
      clean,
      getClientCampaignSnapshot().campaigns,
    );
    // Save at once: after a later upload, the owner could look ambiguous.
    if (adopted !== clean) writeToLocalStorage(adopted);
    return adopted;
  } catch {
    return SERVER_TRANSCRIPT_SNAPSHOT;
  }
}

/**
 * Older versions saved transcripts by applicant id alone. Gives each one to the
 * job it came from: the only job with that applicant, or the only one that scored
 * them. If that is still unclear, the entry stays stored but no job shows it.
 */
export function adoptLegacyTranscripts(
  map: Record<string, CachedTranscriptEntry>,
  campaigns: Pick<CampaignRecord, "id" | "candidates">[],
): Record<string, CachedTranscriptEntry> {
  if (Object.values(map).every((entry) => entry.campaignId !== undefined)) {
    return map;
  }

  const next: Record<string, CachedTranscriptEntry> = {};
  for (const [key, entry] of Object.entries(map)) {
    if (entry.campaignId !== undefined) {
      next[key] = entry;
      continue;
    }
    const owners = campaigns.filter((camp) =>
      camp.candidates.some((c) => c.id === entry.candidateId),
    );
    const scoredOwners = owners.filter((camp) =>
      camp.candidates.some((c) => c.id === entry.candidateId && c.scorecard),
    );
    const owner =
      owners.length === 1
        ? owners[0]
        : scoredOwners.length === 1
          ? scoredOwners[0]
          : null;
    if (owner) {
      next[transcriptKey(owner.id, entry.candidateId)] = {
        ...entry,
        campaignId: owner.id,
      };
    } else {
      next[key] = { ...entry, campaignId: "" };
    }
  }
  return next;
}

function writeToLocalStorage(
  map: Record<string, CachedTranscriptEntry>,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      TRANSCRIPT_CACHE_STORAGE_KEY,
      JSON.stringify(map),
    );
  } catch {
    // Ignore quota/storage errors gracefully; snapshot stays live in React memory
  }
}

export function getServerTranscriptCacheSnapshot(): Record<
  string,
  CachedTranscriptEntry
> {
  return SERVER_TRANSCRIPT_SNAPSHOT;
}

export function getClientTranscriptCacheSnapshot(): Record<
  string,
  CachedTranscriptEntry
> {
  if (typeof window === "undefined") return SERVER_TRANSCRIPT_SNAPSHOT;
  if (!clientTranscriptSnapshot) {
    clientTranscriptSnapshot = readFromLocalStorage();
  }
  return clientTranscriptSnapshot;
}

export function subscribeTranscriptCache(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === TRANSCRIPT_CACHE_STORAGE_KEY) {
      clientTranscriptSnapshot = readFromLocalStorage();
      listeners.forEach((fn) => fn());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function commit(next: Record<string, CachedTranscriptEntry>): void {
  clientTranscriptSnapshot = next;
  writeToLocalStorage(next);
  listeners.forEach((fn) => fn());
}

/** Call this before scoring, so a failed scoring can never lose the call. */
export function saveCandidateTranscript(call: {
  campaignId: string;
  candidateId: string;
  transcript: TranscriptTurn[];
  stageReached: InterviewStage;
  recordingId?: string;
}): void {
  const next: Record<string, CachedTranscriptEntry> = {
    ...getClientTranscriptCacheSnapshot(),
    [transcriptKey(call.campaignId, call.candidateId)]: {
      campaignId: call.campaignId,
      candidateId: call.candidateId,
      transcript: call.transcript.map((turn) => ({ ...turn })),
      stageReached: call.stageReached,
      savedAt: Date.now(),
      awaitingScore: true,
      ...(call.recordingId ? { recordingId: call.recordingId } : {}),
    },
  };

  // When full, drop scored calls first: an unscored one exists nowhere else.
  const keys = Object.keys(next);
  keys
    .sort(
      (a, b) =>
        Number(next[a].awaitingScore ?? false) -
          Number(next[b].awaitingScore ?? false) ||
        next[a].savedAt - next[b].savedAt,
    )
    .slice(0, Math.max(0, keys.length - MAX_TRANSCRIPT_CACHE_ENTRIES))
    .forEach((key) => {
      delete next[key];
    });

  commit(next);
}

export function markTranscriptScored(
  campaignId: string,
  candidateId: string,
): void {
  const key = transcriptKey(campaignId, candidateId);
  const current = getClientTranscriptCacheSnapshot();
  if (!current[key]?.awaitingScore) return;
  commit({ ...current, [key]: { ...current[key], awaitingScore: false } });
}

/** For when the audio was deleted: the transcript stays. */
export function forgetRecording(campaignId: string, candidateId: string): void {
  const key = transcriptKey(campaignId, candidateId);
  const current = getClientTranscriptCacheSnapshot();
  if (!current[key]?.recordingId) return;
  const entry = { ...current[key] };
  delete entry.recordingId;
  commit({ ...current, [key]: entry });
}

export function deleteCandidateTranscript(
  campaignId: string,
  candidateId: string,
): void {
  const key = transcriptKey(campaignId, candidateId);
  const current = getClientTranscriptCacheSnapshot();
  if (!(key in current)) return;
  const next = { ...current };
  delete next[key];
  commit(next);
}

/** For when a job is deleted, or all of its applicants are replaced. */
export function deleteCampaignTranscripts(campaignId: string): void {
  const current = getClientTranscriptCacheSnapshot();
  const kept = Object.entries(current).filter(
    ([, entry]) => entry.campaignId !== campaignId,
  );
  if (kept.length === Object.keys(current).length) return;
  commit(Object.fromEntries(kept));
}
