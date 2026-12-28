"use client";

import { useState } from "react";
import { Loader2, Play, Square, Trash2 } from "lucide-react";
import type { CallRecording } from "@/hooks/useCallRecording";
import { deleteRecordingApi } from "@/lib/client/api";

export interface CallRecordingPlayerProps {
  recordingId: string;
  recording: CallRecording;
  onDeleted: () => void;
}

/** Plays a saved call from start to end. The transcript has a play button per line. */
export function CallRecordingPlayer({
  recordingId,
  recording,
  onDeleted,
}: CallRecordingPlayerProps) {
  const [deleteStep, setDeleteStep] = useState<"idle" | "asking" | "deleting">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { clips, playingIndex, status } = recording;
  const isPlaying = playingIndex !== null;

  const handleDelete = async () => {
    recording.stop();
    setDeleteStep("deleting");
    setDeleteError(null);
    try {
      await deleteRecordingApi(recordingId);
      onDeleted();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete this recording.",
      );
      setDeleteStep("asking");
    }
  };

  if (status === "loading") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-ink-secondary">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading the recording…
      </p>
    );
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
      >
        <span>{recording.error}</span>
        <button
          type="button"
          onClick={recording.reload}
          className="min-h-9 font-semibold underline underline-offset-2 cursor-pointer"
        >
          Load it again
        </button>
      </div>
    );
  }

  if (clips.length === 0) {
    return (
      <p className="text-sm text-ink-secondary">
        This call was set to record, but no audio was saved.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => (isPlaying ? recording.stop() : recording.playFrom(0))}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
          >
            {isPlaying ? (
              <Square className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {isPlaying ? "Stop" : "Play call"}
          </button>
          <span className="text-sm text-ink-secondary tabular-nums">
            {isPlaying
              ? `Clip ${playingIndex + 1} of ${clips.length}`
              : `${clips.length} ${clips.length === 1 ? "clip" : "clips"}`}
          </span>
        </div>

        {deleteStep === "idle" && (
          <button
            type="button"
            onClick={() => setDeleteStep("asking")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-secondary transition-colors hover:text-danger-text cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Delete recording
          </button>
        )}
      </div>

      {isPlaying && (
        <audio
          controls
          autoPlay
          src={clips[playingIndex].url}
          onEnded={recording.playNext}
          onError={recording.reportPlaybackError}
          aria-label="Call recording"
          className="h-10 w-full"
        />
      )}

      {deleteStep !== "idle" && (
        <div
          role="alertdialog"
          aria-label="Delete this recording?"
          className="space-y-3 rounded-lg border border-line bg-canvas p-3.5"
        >
          <p className="text-sm leading-snug text-ink">
            Delete the audio of this call? The transcript stays. You can&rsquo;t undo
            this.
          </p>
          {deleteError && (
            <p role="alert" className="text-sm text-danger-text">
              {deleteError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={deleteStep === "deleting"}
              onClick={() => void handleDelete()}
              className="min-h-9 rounded-lg bg-danger px-3 text-sm font-semibold text-white transition-colors hover:bg-danger-hover disabled:opacity-50 cursor-pointer"
            >
              {deleteStep === "deleting" ? "Deleting…" : "Delete recording"}
            </button>
            <button
              type="button"
              disabled={deleteStep === "deleting"}
              onClick={() => setDeleteStep("idle")}
              className="min-h-9 rounded-lg border border-line-strong bg-white px-3 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-50 cursor-pointer"
            >
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
