import { useCallback, useEffect, useRef, useState } from "react";
import { telephonyDialApi, type TelephonyByokConfig } from "@/lib/client/api";
import {
  LIVE_CALL_GAP_MS,
  isPhoneLineReady,
  runCallBatch,
  toCallablePhone,
  type CallBatchMode,
  type CallRowState,
} from "@/lib/client/call-batch";
import {
  getClientCampaignSnapshot,
  updateCampaignStore,
} from "@/lib/client/campaigns";
import type { CandidateRecord } from "@/lib/types";

export interface CallBatchRun {
  campaignId: string;
  mode: CallBatchMode;
  running: boolean;
  /** One entry per person in this run. */
  rows: Record<string, CallRowState>;
  /** Why the run gave up before the end of the list. */
  stopReason: string | null;
}

export interface CallBatchStart {
  campaignId: string;
  mode: CallBatchMode;
  candidates: CandidateRecord[];
  roleTitle: string;
  phoneLine: TelephonyByokConfig;
}

/** Lets a test run work before a phone line is connected. Never used to dial. */
const TEST_LINE: TelephonyByokConfig = {
  provider: "plivo",
  accountId: "",
  authToken: "",
  fromNumber: "+918045678900",
  streamWssUrl: "wss://bridge.example.com/parakh-stream",
};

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

/** Saved with the applicant, so a refresh can't ring the same people twice. */
function rememberPhoneCall(campaignId: string, candidateId: string): void {
  const phoneCallAt = new Date().toISOString();
  updateCampaignStore((prev) => ({
    ...prev,
    campaigns: prev.campaigns.map((camp) =>
      camp.id === campaignId
        ? {
            ...camp,
            candidates: camp.candidates.map((c) =>
              c.id === candidateId ? { ...c, phoneCallAt } : c,
            ),
          }
        : camp,
    ),
  }));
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
    async ({ campaignId, mode, candidates, roleTitle, phoneLine }: CallBatchStart) => {
      if (abortRef.current || candidates.length === 0) return;
      const isLive = mode === "live";
      const lineReady = isPhoneLineReady(phoneLine);
      if (isLive && !lineReady) return;

      const line = lineReady ? phoneLine : TEST_LINE;
      const controller = new AbortController();
      abortRef.current = controller;
      setRun({
        campaignId,
        mode,
        running: true,
        rows: Object.fromEntries(
          candidates.map((c) => [c.id, { status: "waiting" } as CallRowState]),
        ),
        stopReason: null,
      });

      const stopReason = await runCallBatch({
        // Sample applicants have made-up numbers that could belong to a stranger.
        candidates: isLive ? candidates.filter((c) => !c.isSample) : candidates,
        signal: controller.signal,
        gapMs: isLive ? LIVE_CALL_GAP_MS : 0,
        isStillListed: (candidateId) => isStillInJob(campaignId, candidateId),
        dial: (candidate) =>
          telephonyDialApi({
            payload: {
              provider: line.provider,
              toNumber: toCallablePhone(candidate.phone),
              fromNumber: line.fromNumber,
              candidateName: candidate.name,
              roleTitle,
              streamWssUrl: line.streamWssUrl,
              dryRun: !isLive,
            },
            accountId: isLive ? line.accountId : undefined,
            authToken: isLive ? line.authToken : undefined,
          }),
        onRow: (candidateId, state) => {
          if (isLive && (state.status === "done" || state.status === "unsure")) {
            rememberPhoneCall(campaignId, candidateId);
          }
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
              stopReason,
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

  return { run, start, stop };
}
