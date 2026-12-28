"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  Minus,
  Phone,
  PhoneCall,
  Square,
  Upload,
} from "lucide-react";
import { countHandled, type CallBatchRun } from "@/hooks/useCallBatch";
import type { TelephonyByokConfig } from "@/lib/client/api";
import {
  isPhoneLineReady,
  type CallBatchMode,
  type CallListRow,
  type CallRowState,
} from "@/lib/client/call-batch";
import type { CandidateRecord } from "@/lib/types";

export interface CallEveryoneStageProps {
  rows: CallListRow[];
  /** The current or last run for this job. */
  run: CallBatchRun | null;
  /** Another job's list is still being called. */
  isBusyElsewhere: boolean;
  phoneLine: TelephonyByokConfig;
  onStart: (mode: CallBatchMode, candidates: CandidateRecord[]) => void;
  onStop: () => void;
  onConnectPhoneLine: () => void;
  onAddResumes: () => void;
  onBack: () => void;
}

const BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer";
const PRIMARY = `${BUTTON} bg-action text-white hover:bg-action-hover`;
const SECONDARY = `${BUTTON} border border-line-strong bg-white text-ink hover:bg-subtle`;

const people = (count: number) =>
  `${count} ${count === 1 ? "applicant" : "applicants"}`;
const phones = (count: number) => `${count} ${count === 1 ? "phone" : "phones"}`;

/** Set outside normal waking hours, so nobody is rung at 4 am by accident. */
function getLateHourNote(now: Date): string | null {
  const hour = now.getHours();
  if (hour >= 9 && hour < 21) return null;
  const time = now.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `It’s ${time}, so you may wake people up.`;
}

/** One list, one button: rings everyone in the job who still needs a call. */
export function CallEveryoneStage({
  rows,
  run,
  isBusyElsewhere,
  phoneLine,
  onStart,
  onStop,
  onConnectPhoneLine,
  onAddResumes,
  onBack,
}: CallEveryoneStageProps) {
  // Only what the recruiter changed; everyone else follows the default.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState<{ lateNote: string | null } | null>(
    null,
  );

  const lineReady = isPhoneLineReady(phoneLine);
  const providerName = phoneLine.provider === "plivo" ? "Plivo" : "Twilio";
  const isRunning = run?.running === true;
  const isLocked = isRunning || isBusyElsewhere;

  const isTicked = ({ candidate, blocked, leftOut }: CallListRow) =>
    !blocked && (ticked[candidate.id] ?? !leftOut);
  const chosen = rows.filter(isTicked).map((row) => row.candidate);
  const ringable = chosen.filter((candidate) => !candidate.isSample);
  const callable = rows.filter((row) => !row.blocked);
  const showConnect = !lineReady && ringable.length > 0;
  const showCall = lineReady && ringable.length > 0;

  const begin = (mode: CallBatchMode, candidates: CandidateRecord[]) => {
    setConfirming(null);
    if (mode === "live") setTicked({});
    onStart(mode, candidates);
  };

  const runTotal = run ? Object.keys(run.rows).length : 0;
  const handled = run ? countHandled(run) : 0;

  const title = isRunning
    ? run.mode === "live"
      ? `Calling ${people(runTotal)}`
      : `Checking ${people(runTotal)}`
    : chosen.length > 0
      ? `Call ${people(chosen.length)}${chosen.length > 1 ? " in one go" : ""}`
      : "Tick the people you want to call";

  return (
    <div className="flex-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to one applicant
        </button>

        <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
          <section
            aria-labelledby="call-everyone-heading"
            className="min-w-0 overflow-hidden rounded-xl border border-line bg-white text-ink"
          >
            <div className="space-y-5 p-6 sm:p-8">
              <div className="space-y-2">
                <h1
                  id="call-everyone-heading"
                  className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[32px]"
                >
                  {title}
                </h1>
                <p className="max-w-prose text-base leading-relaxed text-ink-secondary">
                  Press once and Parakh dials the whole list, a new call every
                  second or two. Calls overlap, so nobody waits for the person
                  before them to finish.
                </p>
              </div>

              {isRunning ? (
                <RunProgress
                  handled={handled}
                  total={runTotal}
                  isLive={run.mode === "live"}
                  onStop={onStop}
                />
              ) : confirming ? (
                <div
                  role="alertdialog"
                  aria-labelledby="confirm-calls-title"
                  aria-describedby="confirm-calls-body"
                  className="space-y-4 rounded-lg border border-warm-border bg-warm-soft p-5"
                >
                  <div className="space-y-1">
                    <h2
                      id="confirm-calls-title"
                      className="font-display text-lg font-bold tracking-[-0.02em]"
                    >
                      Ring {phones(ringable.length)} now?
                    </h2>
                    <p
                      id="confirm-calls-body"
                      className="text-base leading-relaxed text-ink-secondary"
                    >
                      These are real calls from {phoneLine.fromNumber.trim()},
                      charged to your {providerName} account.
                      {confirming.lateNote && (
                        <strong className="font-semibold text-warm-text">
                          {" "}
                          {confirming.lateNote}
                        </strong>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={ringable.length === 0}
                      onClick={() => begin("live", ringable)}
                      className={PRIMARY}
                    >
                      Ring {phones(ringable.length)}
                    </button>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setConfirming(null)}
                      className={SECONDARY}
                    >
                      Not yet
                    </button>
                  </div>
                </div>
              ) : callable.length === 0 ? (
                <button type="button" onClick={onAddResumes} className={PRIMARY}>
                  <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
                  Add resumes
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3">
                    {showConnect && (
                      <button
                        type="button"
                        onClick={onConnectPhoneLine}
                        className={PRIMARY}
                      >
                        <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                        Connect your phone line
                      </button>
                    )}
                    {showCall && (
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          setConfirming({ lateNote: getLateHourNote(new Date()) })
                        }
                        className={PRIMARY}
                      >
                        <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
                        Call {people(ringable.length)}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isLocked || chosen.length === 0}
                      onClick={() => begin("test", chosen)}
                      className={showConnect || showCall ? SECONDARY : PRIMARY}
                    >
                      Do a test run
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {isBusyElsewhere
                      ? "Another job’s list is being called. Wait for it to finish first."
                      : "A test run checks every number and prepares each call. No phone rings and it costs nothing."}
                    {chosen.length > ringable.length &&
                      " Sample applicants have made-up numbers, so they only get test runs."}
                  </p>
                </div>
              )}

              {run && !isRunning && !confirming && <RunSummary run={run} />}
            </div>

            {rows.length > 0 && (
              <ul
                aria-label="Who gets called"
                className="divide-y divide-line border-t border-line"
              >
                {rows.map((row) => (
                  <CallRow
                    key={row.candidate.id}
                    row={row}
                    checked={
                      isRunning
                        ? row.candidate.id in run.rows
                        : isTicked(row)
                    }
                    disabled={isLocked || Boolean(row.blocked)}
                    state={run?.rows[row.candidate.id]}
                    isLive={run?.mode === "live"}
                    onToggle={(checked) =>
                      setTicked((prev) => ({
                        ...prev,
                        [row.candidate.id]: checked,
                      }))
                    }
                  />
                ))}
              </ul>
            )}
          </section>

          <aside className="min-w-0 space-y-7 xl:pt-3">
            <section aria-labelledby="phone-line-heading" className="space-y-2 px-1">
              <h2
                id="phone-line-heading"
                className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
              >
                Your phone line
              </h2>
              {lineReady ? (
                <p className="flex items-start gap-2 text-base leading-relaxed text-ink">
                  <Check
                    className="mt-1 h-4 w-4 shrink-0 text-success"
                    aria-hidden="true"
                  />
                  {providerName}, calling from {phoneLine.fromNumber.trim()}
                </p>
              ) : (
                <p className="text-base leading-relaxed text-ink-secondary">
                  Not connected. Use your own Plivo or Twilio account: calls come
                  from your number and are billed to you. Your login stays in
                  this tab and is gone when you refresh.
                </p>
              )}
              {!showConnect && (
                <button
                  type="button"
                  onClick={onConnectPhoneLine}
                  className="text-sm font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  {lineReady ? "Change phone line" : "Connect it"}
                </button>
              )}
            </section>

            <section aria-labelledby="before-heading" className="space-y-2 px-1">
              <h2
                id="before-heading"
                className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
              >
                Before you ring real people
              </h2>
              <p className="text-base leading-relaxed text-ink-secondary">
                Asha&rsquo;s voice reaches the phone through your audio bridge,
                the wss:// address in the phone line settings. If it isn&rsquo;t
                running, the phone rings but nobody speaks.
              </p>
              <p className="text-base leading-relaxed text-ink-secondary">
                Scorecards come from browser calls for now. Answers given on a
                phone call don&rsquo;t reach this page yet.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function RunProgress({
  handled,
  total,
  isLive,
  onStop,
}: {
  handled: number;
  total: number;
  isLive: boolean;
  onStop: () => void;
}) {
  return (
    <div className="space-y-3">
      <div
        role="progressbar"
        aria-label={isLive ? "Calls placed" : "Numbers checked"}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={handled}
        className="h-2.5 overflow-hidden rounded-full bg-subtle"
      >
        <div
          className="h-full origin-left rounded-full bg-action transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${total > 0 ? handled / total : 0})` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-base text-ink-secondary tabular-nums">
          {handled} of {total} done
          {isLive ? ". Keep this tab open." : ""}
        </p>
        <button type="button" onClick={onStop} className={SECONDARY}>
          <Square className="h-4 w-4 shrink-0" aria-hidden="true" />
          {isLive ? "Stop calling" : "Stop"}
        </button>
      </div>
    </div>
  );
}

function RunSummary({ run }: { run: CallBatchRun }) {
  const states = Object.values(run.rows);
  const count = (status: CallRowState["status"]) =>
    states.filter((state) => state.status === status).length;
  const done = count("done");
  const problems = count("failed") + count("unsure");
  const notCalled = count("not_called");
  const isLive = run.mode === "live";

  const parts = [
    isLive
      ? `${done} of ${states.length} calls placed.`
      : `Test run finished: ${done} of ${states.length} ready to call. No phones rang.`,
    problems > 0
      ? `${problems} had a problem, see the list below.`
      : "",
    notCalled > 0
      ? `${notCalled} ${isLive ? "not called" : "not checked"}.`
      : "",
  ].filter(Boolean);
  const allGood = problems === 0 && notCalled === 0 && !run.stopReason;

  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-lg border px-4 py-3.5 text-base leading-relaxed ${
        allGood
          ? "border-success-border bg-success-soft text-success-text"
          : "border-warm-border bg-warm-soft text-warm-text"
      }`}
    >
      {allGood ? (
        <Check className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0">
        <p className="font-semibold">{parts.join(" ")}</p>
        {run.stopReason && (
          <p className="break-words">
            Stopped early because this would fail for everyone: {run.stopReason}
          </p>
        )}
      </div>
    </div>
  );
}

function describeState(
  state: CallRowState,
  isLive: boolean,
): { text: string; className: string } {
  switch (state.status) {
    case "waiting":
      return {
        text: state.message ?? "Waiting",
        className: "text-ink-secondary",
      };
    case "calling":
      return {
        text: isLive ? "Placing the call" : "Checking",
        className: "text-ink",
      };
    case "done":
      return {
        text: isLive ? "Call placed" : "Ready to call",
        className: "text-success-text",
      };
    case "failed":
      return {
        text: state.message ?? "The call didn’t go through",
        className: "text-danger-text",
      };
    case "unsure":
      return {
        text: isLive
          ? (state.message ?? "Check if it rang before calling again")
          : "Couldn’t check this one. Try again.",
        className: "text-warm-text",
      };
    case "not_called":
      return {
        text: isLive ? "Not called" : "Not checked",
        className: "text-ink-secondary",
      };
  }
}

function CallRow({
  row: { candidate, blocked, leftOut },
  checked,
  disabled,
  state,
  isLive,
  onToggle,
}: {
  row: CallListRow;
  checked: boolean;
  disabled: boolean;
  state: CallRowState | undefined;
  isLive: boolean;
  onToggle: (checked: boolean) => void;
}) {
  const openCount = candidate.flags.filter((f) => f.status !== "true").length;
  const reason =
    blocked ??
    leftOut ??
    (openCount > 0
      ? `${openCount} open ${openCount === 1 ? "question" : "questions"}`
      : "Ready to call");
  const result = state ? describeState(state, isLive) : null;

  return (
    <li>
      <label
        className={`flex min-h-16 items-center gap-4 px-6 py-3.5 sm:px-8 ${
          disabled ? "" : "transition-colors hover:bg-canvas cursor-pointer"
        }`}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onToggle(event.target.checked)}
          className="h-5 w-5 shrink-0 accent-action disabled:opacity-50"
        />
        <span className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 sm:grid-cols-[1fr_1.1fr] sm:items-center">
          <span className="min-w-0">
            <span
              className={`block break-words text-base font-semibold leading-snug ${
                blocked ? "text-ink-secondary" : "text-ink"
              }`}
            >
              {candidate.name}
            </span>
            <span className="block text-sm text-ink-secondary tabular-nums">
              {candidate.phone || "No number"}
              {candidate.isSample ? ", sample" : ""}
            </span>
          </span>
          <span
            className={`flex min-w-0 items-start gap-2 text-sm leading-snug sm:justify-end sm:text-right ${
              result ? `font-semibold ${result.className}` : "text-ink-secondary"
            }`}
          >
            {state?.status === "calling" && (
              <Loader2
                className="mt-px h-4 w-4 shrink-0 animate-spin"
                aria-hidden="true"
              />
            )}
            {state?.status === "done" && (
              <Check className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!state && blocked && (
              <Minus className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 break-words">{result?.text ?? reason}</span>
          </span>
        </span>
      </label>
    </li>
  );
}
