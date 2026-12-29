import { useCallback, useEffect, useRef, useState } from "react";
import { startPhoneInterviewApi, type TelephonyByokConfig } from "@/lib/client/api";
import {
  MAX_CALLS_AT_ONCE,
  isPhoneLineReady,
  mayHaveRung,
  runCallBatch,
  toCallablePhone,
  type CallBatchMode,
  type CallBatchStop,
  type CallRowState,
} from "@/lib/client/call-batch";
import { getClientCampaignSnapshot } from "@/lib/client/campaigns";
import { listRunningCalls, setPhoneCall } from "@/lib/client/phone-results";
import type { CandidateRecord, CompiledJD, LanguageMode } from "@/lib/types";

export interface CallBatchRun {
  campaignId: string;
  mode: CallBatchMode;
  running: boolean;
  /** One entry per person in this run. */
  rows: Record<string, CallRowState>;
  /** Why the run gave up before the end of the list. */
  stop: CallBatchStop | null;
  phoneLine: TelephonyByokConfig;
}

export interface CallBatchStart {
  campaignId: string;
  mode: CallBatchMode;
  candidates: CandidateRecord[];
  compiledJd: CompiledJD;
  language: LanguageMode;
  phoneLine: TelephonyByokConfig;
  sarvamKey: string;
}

export function countHandled(run: CallBatchRun): number {
  return Object.values(run.rows).filter(
    ({ status }) => status !== "waiting" && status !== "calling",
  ).length;
}

function isStillInJob(campaignId: string, candidateId: string): boolean {
  return getClientCampaignSnapshot().campaigns.some(
    (camp) =>
      camp.id === campaignId && camp.candidates.some((c) => c.id === candidateId),
  );
}

/** Runs one list of calls at a time. It keeps going while other pages are open. */
export function useCallBatch() {
  const [run, setRun] = useState<CallBatchRun | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // The list lives in this tab, so closing it would silently skip people.
  const isRinging = run?.running === true && run.mode === "live";
  useEffect(() => {
    if (!isRinging) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isRinging]);

  const start = useCallback(
    async ({
      campaignId,
      mode,
      candidates,
      compiledJd,
      language,
      phoneLine,
      sarvamKey,
    }: CallBatchStart) => {
      if (abortRef.current || candidates.length === 0) return;
      const isLive = mode === "live";
      if (!isPhoneLineReady(phoneLine) || !sarvamKey) return;

      const callOne = async (candidate: CandidateRecord) => {
        const callId = crypto.randomUUID();
        // Noted before dialling, so a refresh can't lose the call or ring them twice
        if (isLive) {
          setPhoneCall(campaignId, candidate.id, {
            id: callId,
            at: new Date().toISOString(),
            status: "calling",
          });
        }
        try {
          await startPhoneInterviewApi({
            payload: {
              callId,
              provider: phoneLine.provider,
              toNumber: toCallablePhone(candidate.phone),
              fromNumber: phoneLine.fromNumber.trim(),
              compiledJd,
              candidate: {
                id: candidate.id,
                name: candidate.name,
                flags: candidate.flags,
                probeQuestions: candidate.probeQuestions,
                facts: candidate.facts,
              },
              language,
              dryRun: !isLive,
            },
            login: isLive ? { ...phoneLine, sarvamKey } : undefined,
          });
        } catch (err) {
          if (isLive && !mayHaveRung(err)) {
            setPhoneCall(campaignId, candidate.id, candidate.phoneCall, callId);
          }
          throw err;
        }
      };

      const controller = new AbortController();
      abortRef.current = controller;
      setRun({
        campaignId,
        mode,
        running: true,
        rows: Object.fromEntries(
          candidates.map((c) => [c.id, { status: "waiting" } as CallRowState]),
        ),
        stop: null,
        phoneLine,
      });

      const stopped = await runCallBatch({
        // Sample applicants have made-up numbers that could belong to a stranger.
        candidates: isLive ? candidates.filter((c) => !c.isSample) : candidates,
        signal: controller.signal,
        hasRoom: () => !isLive || listRunningCalls().length < MAX_CALLS_AT_ONCE,
        isStillListed: (candidateId) => isStillInJob(campaignId, candidateId),
        dial: callOne,
        onRow: (candidateId, state) => {
          setRun((prev) =>
            prev ? { ...prev, rows: { ...prev.rows, [candidateId]: state } } : prev,
          );
        },
      });

      abortRef.current = null;
      setRun((prev) =>
        prev
          ? {
              ...prev,
              running: false,
              stop: stopped,
              rows: Object.fromEntries(
                Object.entries(prev.rows).map(([id, state]) => [
                  id,
                  state.status === "waiting" || state.status === "calling"
                    ? { status: "not_called" }
                    : state,
                ]),
              ),
            }
          : prev,
      );
    },
    [],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Forgets the last result, so its problem no longer counts. */
  const clear = useCallback(() => {
    if (!abortRef.current) setRun(null);
  }, []);

  return { run, start, stop, clear };
}
