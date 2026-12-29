"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  KeyRound,
  Loader2,
  Mic,
  Minus,
  Phone,
  PhoneCall,
  Square,
  Upload,
} from "lucide-react";
import { countHandled, type CallBatchRun } from "@/hooks/useCallBatch";
import type { TelephonyByokConfig } from "@/lib/client/api";
import {
  MAX_CALLS_AT_ONCE,
  type CallBatchMode,
  type CallListRow,
  type CallRowState,
  type PhoneOff,
} from "@/lib/client/call-batch";
import type { CandidateRecord } from "@/lib/types";

export interface CallEveryoneStageProps {
  rows: CallListRow[];
  /** The current or last run for this job. */
  run: CallBatchRun | null;
  /** Another job's list is still being called. */
  isBusyElsewhere: boolean;
  phoneLine: TelephonyByokConfig;
  /** Set when phones cannot be rung. The page then offers browser calls instead. */
  phoneOff: PhoneOff | null;
  onRetryPhone: () => void;
  /** Who is on a browser call right now. */
  browserCallWith: CandidateRecord | null;
  onStartBrowserCall: (candidateId: string) => void;
  onReturnToBrowserCall: () => void;
  isScoring: (candidateId: string) => boolean;
  onStart: (mode: CallBatchMode, candidates: CandidateRecord[]) => void;
  onStop: () => void;
  onConnectPhoneLine: () => void;
  onAddSarvamKey: () => void;
  onOpenScorecard: (candidateId: string) => void;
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
  phoneOff,
  onRetryPhone,
  browserCallWith,
  onStartBrowserCall,
  onReturnToBrowserCall,
  isScoring,
  onStart,
  onStop,
  onConnectPhoneLine,
  onAddSarvamKey,
  onOpenScorecard,
  onAddResumes,
  onBack,
}: CallEveryoneStageProps) {
  // Only what the recruiter changed; everyone else follows the default.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState<{ lateNote: string | null } | null>(
    null,
  );

  const providerName = phoneLine.provider === "plivo" ? "Plivo" : "Twilio";
  const isRunning = run?.running === true;
  const isLocked = isRunning || isBusyElsewhere;

  const isTicked = ({ candidate, blocked, leftOut }: CallListRow) =>
    !blocked && (ticked[candidate.id] ?? !leftOut);
  const chosen = rows.filter(isTicked).map((row) => row.candidate);
  const ringable = chosen.filter((candidate) => !candidate.isSample);
  const callable = rows.filter((row) => !row.blocked);
  const onCallCount = rows.filter(({ candidate: { phoneCall } }) =>
    phoneCall?.status === "calling" || phoneCall?.status === "talking",
  ).length;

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
      : onCallCount > 0
        ? `${onCallCount} ${onCallCount === 1 ? "call" : "calls"} in progress`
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
            {phoneOff ? (
              <BrowserCalls
                phoneOff={phoneOff}
                rows={rows}
                onCallCount={onCallCount}
                browserCallWith={browserCallWith}
                onStart={onStartBrowserCall}
                onReturn={onReturnToBrowserCall}
                onFix={
                  phoneOff.fix.opens === "phone line"
                    ? onConnectPhoneLine
                    : onAddSarvamKey
                }
                onRetryPhone={onRetryPhone}
                onAddResumes={onAddResumes}
              />
            ) : (
              <div className="space-y-5 p-6 sm:p-8">
                <div className="space-y-2">
                  <h1
                    id="call-everyone-heading"
                    className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[32px]"
                  >
                    {title}
                  </h1>
                  <p className="max-w-prose text-base leading-relaxed text-ink-secondary">
                    Press once and Asha rings the whole list, up to{" "}
                    {MAX_CALLS_AT_ONCE} people at the same time. She interviews
                    each of them, and the scorecards come back here by themselves.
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
                        charged to your {providerName} and Sarvam accounts.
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
                ) : callable.length === 0 && onCallCount > 0 ? null : callable.length ===
                  0 ? (
                  <button type="button" onClick={onAddResumes} className={PRIMARY}>
                    <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
                    Add resumes
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-3">
                      {ringable.length > 0 && (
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
                        className={ringable.length > 0 ? SECONDARY : PRIMARY}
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
            )}

            {rows.length > 0 && (
              <ul
                aria-label="Who gets called"
                className="divide-y divide-line border-t border-line"
              >
                {rows.map((row) =>
                  phoneOff ? (
                    <BrowserCallRow
                      key={row.candidate.id}
                      row={row}
                      isScoring={isScoring(row.candidate.id)}
                      browserCallWith={browserCallWith}
                      onStart={() => onStartBrowserCall(row.candidate.id)}
                      onOpenScorecard={() => onOpenScorecard(row.candidate.id)}
                    />
                  ) : (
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
                      isScoring={isScoring(row.candidate.id)}
                      // Opening someone would end a browser call that is still going
                      onOpenScorecard={
                        browserCallWith
                          ? undefined
                          : () => onOpenScorecard(row.candidate.id)
                      }
                      onToggle={(checked) =>
                        setTicked((prev) => ({
                          ...prev,
                          [row.candidate.id]: checked,
                        }))
                      }
                    />
                  ),
                )}
              </ul>
            )}
          </section>

          {phoneOff ? (
            <aside className="min-w-0 space-y-2 px-1 xl:pt-3">
              <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
                Ring everyone in one go
              </h2>
              <p className="text-base leading-relaxed text-ink-secondary">
                Connect your own Plivo or Twilio account and your Sarvam key. Then
                one press rings the whole list, up to {MAX_CALLS_AT_ONCE} people at
                the same time, and the scorecards come back here by themselves.
              </p>
              <p className="text-base leading-relaxed text-ink-secondary">
                This tab forgets both when you refresh, so add them again after
                that.
              </p>
            </aside>
          ) : (
            <aside className="min-w-0 space-y-7 xl:pt-3">
              <section aria-labelledby="phone-line-heading" className="space-y-2 px-1">
                <h2
                  id="phone-line-heading"
                  className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
                >
                  Your phone line
                </h2>
                <p className="flex items-start gap-2 text-base leading-relaxed text-ink">
                  <Check
                    className="mt-1 h-4 w-4 shrink-0 text-success"
                    aria-hidden="true"
                  />
                  {providerName}, calling from {phoneLine.fromNumber.trim()}
                </p>
                <button
                  type="button"
                  onClick={onConnectPhoneLine}
                  className="text-sm font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  Change phone line
                </button>
              </section>

              <section aria-labelledby="before-heading" className="space-y-2 px-1">
                <h2
                  id="before-heading"
                  className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
                >
                  Before you ring real people
                </h2>
                <p className="text-base leading-relaxed text-ink-secondary">
                  Ring yourself first: add a resume with your own number on it.
                  Asha says the call is recorded, then asks one question at a time.
                  There is a short pause after each answer while she thinks.
                </p>
                <p className="text-base leading-relaxed text-ink-secondary">
                  Once everyone has been rung you can close this tab. Answers are
                  collected when you open it again in this browser.
                </p>
              </section>
            </aside>
          )}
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
  const allGood = problems === 0 && notCalled === 0 && !run.stop;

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
        {isLive && done > 0 && (
          <p>
            Each scorecard shows up in this list about a minute after the call
            ends.
          </p>
        )}
        {run.stop && (
          <p className="break-words">
            Stopped early because this would fail for everyone: {run.stop.reason}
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

/** How the phone interview itself is going, once the phone has been dialled. */
function describePhoneCall(
  { phoneCall, scorecard }: CandidateRecord,
  isScoring: boolean,
): { text: string; className: string; isBusy?: boolean } | null {
  switch (phoneCall?.status) {
    case "calling":
      return { text: "Ringing", className: "text-ink", isBusy: true };
    case "talking":
      return { text: "Talking to Asha", className: "text-ink", isBusy: true };
    case "no_answer":
      return { text: "No answer", className: "text-warm-text" };
    case "finished":
      if (isScoring) {
        return { text: "Scoring the answers", className: "text-ink", isBusy: true };
      }
      if (!scorecard) {
        return { text: "Answers saved, not scored yet", className: "text-warm-text" };
      }
      return phoneCall.cutOff
        ? { text: "Call was cut off", className: "text-warm-text" }
        : { text: "Scorecard ready", className: "text-success-text" };
    default:
      return null;
  }
}

function CallRow({
  row: { candidate, blocked, leftOut, note },
  checked,
  disabled,
  state,
  isLive,
  isScoring,
  onOpenScorecard,
  onToggle,
}: {
  row: CallListRow;
  checked: boolean;
  disabled: boolean;
  state: CallRowState | undefined;
  isLive: boolean;
  isScoring: boolean;
  onOpenScorecard?: () => void;
  onToggle: (checked: boolean) => void;
}) {
  const reason = blocked ?? leftOut ?? note ?? describeOpenQuestions(candidate);
  // The dialling result, until the phone call itself has something newer to say
  const isDialled = isLive && (state?.status === "done" || state?.status === "unsure");
  const phone = !state || isDialled ? describePhoneCall(candidate, isScoring) : null;
  const isUnsure = state?.status === "unsure" && candidate.phoneCall?.status === "calling";
  const result =
    phone && !isUnsure ? phone : state ? describeState(state, isLive) : null;
  const isBusy = phone && !isUnsure ? phone.isBusy : state?.status === "calling";

  return (
    <li className="flex items-center">
      <label
        className={`flex min-h-16 min-w-0 flex-1 items-center gap-4 px-6 py-3.5 sm:px-8 ${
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
        <RowText
          candidate={candidate}
          isBlocked={Boolean(blocked)}
          reason={reason}
          result={result}
          isBusy={isBusy}
        />
      </label>
      {candidate.scorecard && onOpenScorecard && (
        <OpenScorecardButton name={candidate.name} onClick={onOpenScorecard} />
      )}
    </li>
  );
}

function describeOpenQuestions({ flags }: CandidateRecord): string {
  const count = flags.filter((flag) => flag.status !== "true").length;
  if (count === 0) return "Ready to call";
  return `${count} open ${count === 1 ? "question" : "questions"}`;
}

/** Name and number on the left, how it is going on the right. */
function RowText({
  candidate,
  isBlocked,
  reason,
  result,
  isBusy,
}: {
  candidate: CandidateRecord;
  isBlocked: boolean;
  reason: string;
  result: { text: string; className: string } | null;
  isBusy?: boolean;
}) {
  return (
    <span className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 sm:grid-cols-[1fr_1.1fr] sm:items-center">
      <span className="min-w-0">
        <span
          className={`block break-words text-base font-semibold leading-snug ${
            isBlocked ? "text-ink-secondary" : "text-ink"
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
        {isBusy && (
          <Loader2
            className="mt-px h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        )}
        {!isBusy && result?.className === "text-success-text" && (
          <Check className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        {!result && isBlocked && (
          <Minus className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="min-w-0 break-words">{result?.text ?? reason}</span>
      </span>
    </span>
  );
}

const ROW_BUTTON =
  "mr-6 min-h-10 shrink-0 text-sm font-semibold text-ink underline underline-offset-4 cursor-pointer sm:mr-8";

function OpenScorecardButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open the scorecard of ${name}`}
      className={ROW_BUTTON}
    >
      Open
    </button>
  );
}

const isWaiting = (row: CallListRow) => !row.blocked && !row.leftOut;
const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || "them";

/** Takes the place of the phone controls while phones cannot be rung. */
function BrowserCalls({
  phoneOff,
  rows,
  onCallCount,
  browserCallWith,
  onStart,
  onReturn,
  onFix,
  onRetryPhone,
  onAddResumes,
}: {
  phoneOff: PhoneOff;
  rows: CallListRow[];
  onCallCount: number;
  browserCallWith: CandidateRecord | null;
  onStart: (candidateId: string) => void;
  onReturn: () => void;
  onFix: () => void;
  onRetryPhone: () => void;
  onAddResumes: () => void;
}) {
  const waiting = rows.filter(isWaiting);
  const next = waiting[0]?.candidate;
  const title = browserCallWith
    ? `Asha is talking to ${firstNameOf(browserCallWith.name)}`
    : next
      ? `Call ${people(waiting.length)} in the browser`
      : onCallCount > 0
        ? `${onCallCount} ${onCallCount === 1 ? "call" : "calls"} in progress`
        : rows.length > 0
          ? "Everyone here has had a call"
          : "Add resumes first";
  const FixIcon = phoneOff.fix.opens === "phone line" ? Phone : KeyRound;

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border border-warm-border bg-warm-soft px-4 py-3.5 text-base leading-relaxed text-warm-text"
      >
        <AlertTriangle className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold">{phoneOff.title}. Switched to browser calls.</p>
          <p className="break-words">{phoneOff.detail}</p>
        </div>
      </div>

      <div className="space-y-2">
        <h1
          id="call-everyone-heading"
          className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[32px]"
        >
          {title}
        </h1>
        <p className="max-w-prose text-base leading-relaxed text-ink-secondary">
          Same interview, same scorecard, one person at a time. You answer as the
          applicant, through this device’s microphone.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {browserCallWith ? (
          <button type="button" onClick={onReturn} className={PRIMARY}>
            <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
            Return to the call
          </button>
        ) : next ? (
          <button type="button" onClick={() => onStart(next.id)} className={PRIMARY}>
            <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
            Start with {firstNameOf(next.name)}
          </button>
        ) : (
          <button type="button" onClick={onAddResumes} className={PRIMARY}>
            <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
            Add resumes
          </button>
        )}
        <button type="button" onClick={onFix} className={SECONDARY}>
          <FixIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {phoneOff.fix.label}
        </button>
        {phoneOff.canRetry && (
          <button type="button" onClick={onRetryPhone} className={SECONDARY}>
            Try the phone again
          </button>
        )}
      </div>
    </div>
  );
}

function BrowserCallRow({
  row,
  isScoring,
  browserCallWith,
  onStart,
  onOpenScorecard,
}: {
  row: CallListRow;
  isScoring: boolean;
  /** Set during a browser call. Opening someone else would end it. */
  browserCallWith: CandidateRecord | null;
  onStart: () => void;
  onOpenScorecard: () => void;
}) {
  const { candidate, blocked, leftOut, note } = row;
  const busyWith =
    browserCallWith?.id === candidate.id
      ? "On the call now"
      : isScoring
        ? "Scoring the answers"
        : null;
  const result = busyWith
    ? { text: busyWith, className: "text-ink", isBusy: true }
    : describePhoneCall(candidate, isScoring);

  return (
    <li className="flex items-center">
      <div className="flex min-h-16 min-w-0 flex-1 items-center px-6 py-3.5 sm:px-8">
        <RowText
          candidate={candidate}
          isBlocked={Boolean(blocked)}
          reason={blocked ?? leftOut ?? note ?? describeOpenQuestions(candidate)}
          result={result}
          isBusy={result?.isBusy}
        />
      </div>
      {browserCallWith || isScoring ? null : isWaiting(row) ? (
        <button
          type="button"
          onClick={onStart}
          aria-label={`Start a browser call with ${candidate.name}`}
          className={ROW_BUTTON}
        >
          Start call
        </button>
      ) : (
        candidate.scorecard && (
          <OpenScorecardButton name={candidate.name} onClick={onOpenScorecard} />
        )
      )}
    </li>
  );
}
