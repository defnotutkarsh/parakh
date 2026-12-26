import type { InterviewStage, TranscriptTurn } from "@/lib/types";

export interface CachedTranscriptEntry {
  candidateId: string;
  transcript: TranscriptTurn[];
  stageReached: InterviewStage;
  savedAt: number;
}

const TRANSCRIPT_CACHE_STORAGE_KEY = "parakh.transcript-cache.v1";
const MAX_TRANSCRIPT_CACHE_ENTRIES = 30;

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
    return count > 0 ? clean : SERVER_TRANSCRIPT_SNAPSHOT;
  } catch {
    return SERVER_TRANSCRIPT_SNAPSHOT;
  }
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

export function saveCandidateTranscript(
  candidateId: string,
  transcript: TranscriptTurn[],
  stageReached: InterviewStage,
): void {
  const id = candidateId.trim();
  if (!id) return;

  const current = getClientTranscriptCacheSnapshot();
  const next: Record<string, CachedTranscriptEntry> = {
    ...current,
    [id]: {
      candidateId: id,
      transcript: transcript.map((turn) => ({ ...turn })),
      stageReached,
      savedAt: Date.now(),
    },
  };

  const keys = Object.keys(next);
  if (keys.length > MAX_TRANSCRIPT_CACHE_ENTRIES) {
    keys
      .sort((a, b) => (next[a]?.savedAt ?? 0) - (next[b]?.savedAt ?? 0))
      .slice(0, keys.length - MAX_TRANSCRIPT_CACHE_ENTRIES)
      .forEach((oldestKey) => {
        delete next[oldestKey];
      });
  }

  clientTranscriptSnapshot = next;
  writeToLocalStorage(next);
  listeners.forEach((fn) => fn());
}

export function deleteCandidateTranscript(candidateId: string): void {
  const id = candidateId.trim();
  if (!id) return;

  const current = getClientTranscriptCacheSnapshot();
  if (!(id in current)) return;

  const next: Record<string, CachedTranscriptEntry> = { ...current };
  delete next[id];

  clientTranscriptSnapshot =
    Object.keys(next).length > 0 ? next : SERVER_TRANSCRIPT_SNAPSHOT;
  writeToLocalStorage(clientTranscriptSnapshot);
  listeners.forEach((fn) => fn());
}
