import type { UseVoiceSessionReturn } from "@/hooks/useVoiceSession";

export interface RecordingNoticeProps {
  session: Pick<
    UseVoiceSessionReturn,
    "callAudioAvailable" | "keepCallAudio" | "setKeepCallAudio"
  >;
  audience: "applicant" | "recruiter";
}

/** Shown before a call. Asha also says it out loud, for calls started by the recruiter. */
export function RecordingNotice({ session, audience }: RecordingNoticeProps) {
  if (!session.callAudioAvailable) return null;
  const forApplicant = audience === "applicant";

  return (
    <div className="space-y-2 text-sm leading-relaxed text-ink-secondary">
      <p>
        {!session.keepCallAudio
          ? `${forApplicant ? "This" : "The next"} call won’t be recorded. Only the written transcript is kept.`
          : forApplicant
            ? "This call is recorded so the hiring team can listen to it later. By starting it, you agree to that."
            : "New calls are recorded. Asha tells the applicant so at the start."}
      </p>
      <label className="inline-flex min-h-9 items-center gap-2.5 font-medium text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={!session.keepCallAudio}
          onChange={(event) => session.setKeepCallAudio(!event.target.checked)}
          className="h-4 w-4 accent-ink"
        />
        {forApplicant ? "Don’t record my call" : "Don’t record the next call"}
      </label>
    </div>
  );
}

/** Small reminder that stays visible for the whole recorded call. */
export function RecordedBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-danger-text">
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-danger" />
      Recorded
    </span>
  );
}
