"use client";

import { useEffect, useState } from "react";
import { loadRecordingApi } from "@/lib/client/api";
import type { RecordingResponse, TranscriptTurn } from "@/lib/types";

type Clip = RecordingResponse["clips"][number];

interface LoadedRecording {
  recordingId: string;
  clips: Clip[];
  error: string | null;
}

export interface CallRecording {
  status: "none" | "loading" | "ready" | "error";
  clips: Clip[];
  error: string | null;
  /** Position in `clips` of the one playing now. */
  playingIndex: number | null;
  /** Plays from this clip to the end of the call. */
  playFrom: (index: number) => void;
  /** Moves on to the next clip, or stops after the last one. */
  playNext: () => void;
  stop: () => void;
  reportPlaybackError: () => void;
  reload: () => void;
  /** -1 when that line has no audio, for example a typed reply. */
  indexOfTurn: (turn: Pick<TranscriptTurn, "role" | "turnNumber">) => number;
}

const NO_CLIPS: Clip[] = [];

/** Loads and steps through one saved call. Pass null while there is nothing to play. */
export function useCallRecording(recordingId: string | null): CallRecording {
  const [loaded, setLoaded] = useState<LoadedRecording | null>(null);
  const [playing, setPlaying] = useState<{ recordingId: string; index: number } | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!recordingId) return;
    let cancelled = false;
    loadRecordingApi(recordingId)
      .then(({ clips }) => {
        if (!cancelled) setLoaded({ recordingId, clips, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoaded({
          recordingId,
          clips: [],
          error:
            err instanceof Error ? err.message : "Could not load this recording.",
        });
      });
    return () => {
      cancelled = true;
      setPlaying(null);
    };
  }, [recordingId, attempt]);

  // Ignore whatever still belongs to the previous applicant
  const current = loaded && loaded.recordingId === recordingId ? loaded : null;
  const clips = current?.clips ?? NO_CLIPS;
  const playingIndex =
    playing && playing.recordingId === recordingId ? playing.index : null;

  const playFrom = (index: number) => {
    if (recordingId && clips[index]) setPlaying({ recordingId, index });
  };

  return {
    status: !recordingId
      ? "none"
      : !current
        ? "loading"
        : current.error
          ? "error"
          : "ready",
    clips,
    error: current?.error ?? null,
    playingIndex,
    playFrom,
    playNext: () => {
      if (playingIndex !== null && clips[playingIndex + 1]) playFrom(playingIndex + 1);
      else setPlaying(null);
    },
    stop: () => setPlaying(null),
    reportPlaybackError: () => {
      setPlaying(null);
      setLoaded((prev) =>
        prev
          ? { ...prev, error: "This clip could not be played. The link may have expired." }
          : prev,
      );
    },
    reload: () => {
      setLoaded(null);
      setAttempt((n) => n + 1);
    },
    indexOfTurn: (turn) =>
      clips.findIndex(
        (clip) => clip.role === turn.role && clip.turnNumber === turn.turnNumber,
      ),
  };
}
