"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import {
  SAMPLE_CANDIDATES,
  SAMPLE_COMPILED_JD,
  SAMPLE_JD_TEXT,
} from "@/lib/sample-fixture";
import type {
  CandidateRecord,
  CompiledJD,
  InterviewStage,
  LanguageMode,
  LatencyBreakdown,
  TranscriptTurn,
} from "@/lib/types";
import {
  EMPTY_TELEPHONY_CONFIG,
  ParakhApiError,
  compileJdApi,
  deletePhoneCallApi,
  parseResumeApi,
  scorecardApi,
  type TelephonyByokConfig,
} from "@/lib/client/api";
import { countHandled, useCallBatch } from "@/hooks/useCallBatch";
import { usePhoneResults } from "@/hooks/usePhoneResults";
import { useVoiceSession } from "@/hooks/useVoiceSession";
import { buildCallList, whyPhoneIsOff } from "@/lib/client/call-batch";
import {
  computeCampaignKpis,
  createEmptyCampaign,
  createSampleCampaign,
  dedupeCampaignCandidates,
  getCachedResumeParse,
  getClientCampaignSnapshot,
  getServerCampaignSnapshot,
  mergeUploadedCandidate,
  saveCachedResumeParse,
  subscribeCampaignStore,
  syncCandidatesWithCompiledJd,
  updateCampaignStore,
  validateCampaignRoster,
  type CampaignRecord,
} from "@/lib/client/campaigns";
import {
  deleteCampaignTranscripts,
  deleteCandidateTranscript,
  forgetRecording,
  getClientTranscriptCacheSnapshot,
  getServerTranscriptCacheSnapshot,
  markTranscriptScored,
  saveCandidateTranscript,
  subscribeTranscriptCache,
  transcriptKey,
} from "@/lib/client/transcript-cache";
import { computeResumeCacheKey } from "@/lib/client/hash";
import { CallEveryoneStage } from "@/components/CallEveryoneStage";
import { FrontDoor } from "@/components/FrontDoor";
import { CandidateCallRoom } from "@/components/CandidateCallRoom";
import { JobBar } from "@/components/JobBar";
import {
  WorkspaceSidebar,
  type RosterUploadError,
  type UploadProgressState,
} from "@/components/WorkspaceSidebar";
import {
  CandidateDetailStage,
  type DetailStageTab,
  type ScorecardErrorState,
} from "@/components/CandidateDetailStage";
import {
  RoleBriefDrawer,
  type RoleBriefCompileError,
} from "@/components/RoleBriefDrawer";
import { JudgeInspectorDrawer } from "@/components/JudgeInspectorDrawer";
import { JobSetupStage } from "@/components/JobSetupStage";
import { JobSetupStage, JobStepBar } from "@/components/JobSetupStage";

type AppSurface = "home" | "recruiter" | "candidate";

interface ScopedLatencyState {
  scopeKey: string;
  latency: LatencyBreakdown;
}

const SAMPLE_CAMPAIGN_ID = "campaign-sample-cloudbreeze";
const VIKRAM_SAMPLE_ID = "sample-vikram-singh";
const ACCEPTED_UPLOAD_TYPES = ".pdf,.png,.jpg,.jpeg,.webp,.txt";

function getServerUrlView(): string | null {
  return null;
}

function getClientUrlView(): string | null {
  if (typeof window === "undefined") return null;
  const view = new URLSearchParams(window.location.search).get("view");
  return view === "candidate" || view === "recruiter" ? view : null;
}

function subscribeUrlView(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
}

function mergeLatency(
  prev: LatencyBreakdown | undefined,
  incoming: LatencyBreakdown,
): LatencyBreakdown {
  return {
    ...prev,
    ...(incoming.docAiMs && incoming.docAiMs > 0
      ? { docAiMs: incoming.docAiMs }
      : {}),
    ...(incoming.saarasMs && incoming.saarasMs > 0
      ? { saarasMs: incoming.saarasMs }
      : {}),
    ...(incoming.prismMs && incoming.prismMs > 0
      ? { prismMs: incoming.prismMs }
      : {}),
    ...(incoming.llmMs && incoming.llmMs > 0 ? { llmMs: incoming.llmMs } : {}),
    ...(incoming.bulbulMs && incoming.bulbulMs > 0
      ? { bulbulMs: incoming.bulbulMs }
      : {}),
    ...(incoming.translateMs && incoming.translateMs > 0
      ? { translateMs: incoming.translateMs }
      : {}),
    ...(incoming.cachedTokens !== undefined && incoming.cachedTokens > 0
      ? { cachedTokens: incoming.cachedTokens }
      : {}),
    ...(incoming.promptTokens !== undefined && incoming.promptTokens > 0
      ? { promptTokens: incoming.promptTokens }
      : {}),
  };
}

function activateCloudBreezeWithVikram(): void {
  updateCampaignStore((prev) => {
    const existingSample = prev.campaigns.find(
      (c) => c.id === SAMPLE_CAMPAIGN_ID,
    );

    if (!existingSample) {
      const fresh = createSampleCampaign();
      const vikramId =
        fresh.candidates.find((c) => c.id === VIKRAM_SAMPLE_ID)?.id ??
        fresh.candidates[0]?.id ??
        null;
      return {
        activeCampaignId: fresh.id,
        campaigns: [
          { ...fresh, selectedCandidateId: vikramId },
          ...prev.campaigns,
        ],
      };
    }

    const hasVikram = existingSample.candidates.some(
      (c) => c.id === VIKRAM_SAMPLE_ID,
    );
    const vikramTemplate = SAMPLE_CANDIDATES.find(
      (c) => c.id === VIKRAM_SAMPLE_ID,
    );
    const nextCandidates = hasVikram
      ? existingSample.candidates
      : vikramTemplate
        ? [structuredClone(vikramTemplate), ...existingSample.candidates]
        : existingSample.candidates;
    const nextCompiledJd =
      existingSample.compiledJd ?? structuredClone(SAMPLE_COMPILED_JD);
    const nextJdText = existingSample.jdText.trim()
      ? existingSample.jdText
      : SAMPLE_JD_TEXT;
    const targetCandidateId =
      nextCandidates.find((c) => c.id === VIKRAM_SAMPLE_ID)?.id ??
      nextCandidates[0]?.id ??
      null;

    return {
      activeCampaignId: existingSample.id,
      campaigns: prev.campaigns.map((camp) =>
        camp.id === existingSample.id
          ? {
              ...camp,
              jdText: nextJdText,
              compiledJd: nextCompiledJd,
              candidates: nextCandidates,
              selectedCandidateId: targetCandidateId,
              isSample: true,
            }
          : camp,
      ),
    };
  });
}

export default function ParakhAppPage() {
  const store = useSyncExternalStore(
    subscribeCampaignStore,
    getClientCampaignSnapshot,
    getServerCampaignSnapshot,
  );
  const transcriptCache = useSyncExternalStore(
    subscribeTranscriptCache,
    getClientTranscriptCacheSnapshot,
    getServerTranscriptCacheSnapshot,
  );
  const urlView = useSyncExternalStore(
    subscribeUrlView,
    getClientUrlView,
    getServerUrlView,
  );

  // Navigation surface state (URL query takes effect only on client hydration)
  const [surfaceOverride, setSurfaceOverride] = useState<AppSurface | null>(
    null,
  );
  const [directCandidateOverride, setDirectCandidateOverride] = useState<
    boolean | null
  >(null);

  const surface: AppSurface =
    surfaceOverride ??
    (urlView === "candidate"
      ? "candidate"
      : urlView === "recruiter"
        ? "recruiter"
        : "home");

  const isDirectCandidateLink =
    directCandidateOverride ??
    (surfaceOverride === null && urlView === "candidate");

  // BYOK key & optional PSTN credentials stay strictly in React memory (never persisted to storage)
  const [byokKey, setByokKey] = useState("");
  const [telephonyConfig, setTelephonyConfig] = useState<TelephonyByokConfig>(
    EMPTY_TELEPHONY_CONFIG,
  );
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorAtPhoneLine, setInspectorAtPhoneLine] = useState(false);
  // The job whose call list is open. Moving to another job closes it.
  const [callListJobId, setCallListJobId] = useState<string | null>(null);
  const callBatch = useCallBatch();
  const [roleBriefOpen, setRoleBriefOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailStageTab>("overview");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [isCompiling, setIsCompiling] = useState(false);
  const [compileError, setCompileError] =
    useState<RoleBriefCompileError | null>(null);

  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressState | null>(null);
  const [uploadError, setUploadError] = useState<RosterUploadError | null>(
    null,
  );
  const [lastUploadNotice, setLastUploadNotice] = useState<string | null>(null);

  const [scopedLatency, setScopedLatency] =
    useState<ScopedLatencyState | null>(null);
  // Scoring can outlive the screen it started on, so track who it is for
  const [scoringScopeKeys, setScoringScopeKeys] = useState<string[]>([]);
  const [scorecardError, setScorecardError] =
    useState<ScorecardErrorState | null>(null);

  const stageUploadInputRef = useRef<HTMLInputElement | null>(null);

  const activeCampaign: CampaignRecord =
    store.campaigns.find((c) => c.id === store.activeCampaignId) ??
    store.campaigns[0];

  const selectedCandidate: CandidateRecord | null =
    activeCampaign.candidates.find(
      (c) => c.id === activeCampaign.selectedCandidateId,
    ) ??
    activeCampaign.candidates[0] ??
    null;

  const candidateScopeKey = `${activeCampaign.id}::${selectedCandidate?.id ?? ""}`;
  const isScoring = scoringScopeKeys.includes(candidateScopeKey);
  const savedCall = selectedCandidate
    ? (transcriptCache[transcriptKey(activeCampaign.id, selectedCandidate.id)] ??
      null)
    : null;

  // Scoring finishes later, so it needs to know who is on screen at that moment.
  const candidateScopeKeyRef = useRef(candidateScopeKey);
  useEffect(() => {
    candidateScopeKeyRef.current = candidateScopeKey;
  }, [candidateScopeKey]);

  // Clear cross-candidate transient state whenever active campaign or candidate changes
  const [trackedScopeKey, setTrackedScopeKey] = useState(candidateScopeKey);
  if (trackedScopeKey !== candidateScopeKey) {
    setTrackedScopeKey(candidateScopeKey);
    setScorecardError(null);
    setDetailTab("overview");
  }

  // Empty-candidate guard when entering Candidate Room (e.g. direct ?view=candidate with empty localStorage)
  useEffect(() => {
    if (
      surface === "candidate" &&
      (!activeCampaign.compiledJd || !selectedCandidate)
    ) {
      activateCloudBreezeWithVikram();
    }
  }, [surface, activeCampaign.compiledJd, selectedCandidate]);

  const liveLatency: LatencyBreakdown | undefined =
    scopedLatency && scopedLatency.scopeKey === candidateScopeKey
      ? scopedLatency.latency
      : undefined;

  const validation = useMemo(
    () => validateCampaignRoster(activeCampaign.candidates),
    [activeCampaign.candidates],
  );

  const workspaceKpis = useMemo(
    () => computeCampaignKpis(activeCampaign.candidates),
    [activeCampaign.candidates],
  );

  // Without a working phone line, the call list switches to browser calls by itself
  const lastRun = callBatch.run;
  const phoneProblem =
    lastRun?.stop?.isPhoneProblem && lastRun.phoneLine === telephonyConfig
      ? lastRun.stop.reason
      : null;
  const phoneOff = useMemo(
    () =>
      lastRun?.running
        ? null
        : whyPhoneIsOff(telephonyConfig, byokKey.trim().length > 0, phoneProblem),
    [lastRun?.running, telephonyConfig, byokKey, phoneProblem],
  );

  const callList = useMemo(
    () =>
      buildCallList(activeCampaign.candidates, (candidateId) =>
        Boolean(
          transcriptCache[transcriptKey(activeCampaign.id, candidateId)]
            ?.awaitingScore,
        ),
        !phoneOff,
      ),
    [activeCampaign.candidates, activeCampaign.id, transcriptCache, phoneOff],
  );
  const toCallCount = callList.filter((row) => !row.blocked && !row.leftOut).length;
  const jobCallRun =
    callBatch.run?.campaignId === activeCampaign.id ? callBatch.run : null;
  const callProgress = jobCallRun?.running
    ? {
        handled: countHandled(jobCallRun),
        total: Object.keys(jobCallRun.rows).length,
      }
    : null;

  const workspaceKpis = useMemo(
    () => computeCampaignKpis(activeCampaign.candidates),
    [activeCampaign.candidates],
  );

  const nextUnscreenedCandidate = useMemo(() => {
    const list = activeCampaign.candidates;
    if (list.length <= 1 || !selectedCandidate) return null;
    const idx = list.findIndex((c) => c.id === selectedCandidate.id);
    if (idx < 0) return null;

    for (let offset = 1; offset < list.length; offset += 1) {
      const cand = list[(idx + offset) % list.length];
      if (!cand.scorecard) return cand;
    }
    return null;
  }, [activeCampaign.candidates, selectedCandidate]);

  const handleVoiceLatencyUpdate = useCallback(
    (latency: LatencyBreakdown) => {
      setScopedLatency((prev) => ({
        scopeKey: candidateScopeKey,
        latency: mergeLatency(
          prev && prev.scopeKey === candidateScopeKey
            ? prev.latency
            : undefined,
          latency,
        ),
      }));
    },
    [candidateScopeKey],
  );

  const handleTranslateLatency = useCallback(
    (translateMs: number) => {
      if (translateMs > 0) {
        handleVoiceLatencyUpdate({ translateMs });
      }
    },
    [handleVoiceLatencyUpdate],
  );

  /** Resolves to the error, or to null when the scorecard is there. */
  const handleRequestScorecard = useCallback(
    async ({
      campaignId = activeCampaign.id,
      candidateId,
      transcript,
      stageReached,
      recordingId,
    }: {
      /** Phone interviews can end while another job is open. */
      campaignId?: string;
      candidateId: string;
      transcript: TranscriptTurn[];
      stageReached: InterviewStage;
      recordingId?: string;
    }): Promise<unknown> => {
      const campaign = getClientCampaignSnapshot().campaigns.find(
        (camp) => camp.id === campaignId,
      );
      const compiledJd = campaign?.compiledJd;
      const targetCandidate = campaign?.candidates.find(
        (c) => c.id === candidateId,
      );
      if (!campaign || !compiledJd || !targetCandidate) return null;

      const { phoneCall } = targetCandidate;
      const isFromPhone = Boolean(phoneCall && recordingId?.endsWith(phoneCall.id));
      const language = campaign.language;
      const scopeKey = `${campaignId}::${candidateId}`;
      const isStillOnScreen = () => candidateScopeKeyRef.current === scopeKey;

      // Save the call before scoring it: if scoring fails, it can be scored later
      saveCandidateTranscript({
        campaignId,
        candidateId,
        transcript,
        stageReached,
        recordingId,
      });
      setScoringScopeKeys((prev) => [...prev, scopeKey]);
      if (isStillOnScreen()) setScorecardError(null);

      try {
        const res = await scorecardApi(
          {
            compiledJd,
            candidate: {
              id: targetCandidate.id,
              name: targetCandidate.name,
              phone: targetCandidate.phone,
              flags: targetCandidate.flags,
              probeQuestions: targetCandidate.probeQuestions,
              facts: targetCandidate.facts,
            },
            transcript,
            language,
            stageReached,
            callCutOff: isFromPhone && phoneCall?.cutOff,
          },
          byokKey,
        );

        updateCampaignStore((prev) => ({
          ...prev,
          campaigns: prev.campaigns.map((camp) =>
            camp.id === campaignId
              ? {
                  ...camp,
                  updatedAt: new Date().toISOString(),
                  candidates: camp.candidates.map((c) =>
                    c.id === candidateId
                      ? {
                          ...c,
                          scorecard: res.scorecard,
                          status: res.candidateStatus,
                          flags: res.scorecard.updatedFlags ?? c.flags,
                          // A later browser call replaces the phone call that dropped
                          ...(c.phoneCall?.cutOff && !isFromPhone
                            ? { phoneCall: { ...c.phoneCall, cutOff: undefined } }
                            : {}),
                        }
                      : c,
                  ),
                }
              : camp,
          ),
        }));

        markTranscriptScored(campaignId, candidateId);
        if (isFromPhone && phoneCall) {
          void deletePhoneCallApi(phoneCall.id).catch(() => undefined);
        }
        if (!isStillOnScreen()) return null;

        handleVoiceLatencyUpdate({
          prismMs: res.latency.prismMs,
          llmMs: res.latency.llmMs,
          cachedTokens: res.latency.cachedTokens,
          promptTokens: res.latency.promptTokens,
        });

        setDetailTab("scorecard");
        return null;
      } catch (err) {
        // Whoever is on screen now has nothing to do with this error
        if (!isStillOnScreen()) return err;
        setDetailTab("scorecard");
        if (err instanceof ParakhApiError) {
          setScorecardError({
            message: err.message,
            canUseByok: err.canUseByok,
          });
        } else {
          setScorecardError({
            message:
              "Failed to generate scorecard. Check your connection and retry.",
          });
        }
        return err;
      } finally {
        setScoringScopeKeys((prev) => prev.filter((key) => key !== scopeKey));
      }
    },
    [activeCampaign.id, byokKey, handleVoiceLatencyUpdate],
  );
  usePhoneResults(handleRequestScorecard);

  const voiceSession = useVoiceSession({
    compiledJd: activeCampaign.compiledJd,
    candidate: selectedCandidate,
    language: activeCampaign.language,
    byokKey,
    onLatencyUpdate: handleVoiceLatencyUpdate,
    onRequestScorecard: handleRequestScorecard,
  });

  const isCallActive =
    voiceSession.callStatus === "starting" ||
    voiceSession.callStatus === "speaking" ||
    voiceSession.callStatus === "listening" ||
    voiceSession.callStatus === "processing" ||
    voiceSession.callStatus === "scoring";

  // Uploads finish later, so they need the call state at that moment.
  const isCallActiveRef = useRef(false);
  useEffect(() => {
    isCallActiveRef.current = isCallActive;
  }, [isCallActive]);

  const byokActive = byokKey.trim().length > 0;
  const isSampleRole = Boolean(
    activeCampaign.isSample || activeCampaign.id === SAMPLE_CAMPAIGN_ID,
  );

  const mutateActiveCampaign = (
    updater: (camp: CampaignRecord) => CampaignRecord,
  ) => {
    const targetId = activeCampaign.id;
    updateCampaignStore((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((camp) =>
        camp.id === targetId
          ? { ...updater(camp), updatedAt: new Date().toISOString() }
          : camp,
      ),
    }));
  };

  const resetTransientCandidateState = () => {
    voiceSession.resetSession();
    setScopedLatency(null);
    setScorecardError(null);
  };

  // --- Surface Navigation Handlers ---

  const handleTryLiveCall = () => {
    activateCloudBreezeWithVikram();
    resetTransientCandidateState();
    setInspectorOpen(false);
    setRoleBriefOpen(false);
    setDirectCandidateOverride(false);
    setSurfaceOverride("candidate");
  };

  const handleOpenRecruiterFromHome = () => {
    if (!activeCampaign.compiledJd && activeCampaign.candidates.length === 0) {
      activateCloudBreezeWithVikram();
    }
    setDirectCandidateOverride(false);
    setMobileDetailOpen(false);
    setSurfaceOverride("recruiter");
  };

  const handleOpenCallList = () => {
    setCallListJobId(activeCampaign.id);
    setMobileDetailOpen(true);
    window.scrollTo(0, 0);
  };

  const handleCallEveryoneFromHome = () => {
    const hasList =
      activeCampaign.compiledJd && activeCampaign.candidates.length > 0;
    if (!hasList) activateCloudBreezeWithVikram();
    setCallListJobId(hasList ? activeCampaign.id : SAMPLE_CAMPAIGN_ID);
    setDirectCandidateOverride(false);
    setMobileDetailOpen(true);
    setSurfaceOverride("recruiter");
    window.scrollTo(0, 0);
  };

  const handleReturnHome = () => {
    if (isCallActive) {
      voiceSession.resetSession();
    }
    setRoleBriefOpen(false);
    setInspectorOpen(false);
    setDirectCandidateOverride(false);
    setSurfaceOverride("home");
  };

  const handleOpenCandidatePreview = () => {
    if (!activeCampaign.compiledJd || !selectedCandidate) {
      activateCloudBreezeWithVikram();
    }
    setInspectorOpen(false);
    setRoleBriefOpen(false);
    setDirectCandidateOverride(false);
    setSurfaceOverride("candidate");
  };

  const handleExitCandidateToRecruiter = () => {
    setDirectCandidateOverride(false);
    setSurfaceOverride("recruiter");
  };

  const handleViewRecruiterScorecard = () => {
    setDirectCandidateOverride(false);
    setDetailTab("scorecard");
    setMobileDetailOpen(true);
    setSurfaceOverride("recruiter");
  };

  // --- Campaign Handlers ---

  const handleSelectCampaign = (campaignId: string) => {
    resetTransientCandidateState();
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
    setDetailTab("overview");
    // Phones: a job with no description yet goes straight to its setup page
    setMobileDetailOpen(
      !store.campaigns.find((c) => c.id === campaignId)?.compiledJd,
    );
    updateCampaignStore((prev) => ({
      ...prev,
      activeCampaignId: campaignId,
    }));
  };

  const handleCreateCampaign = () => {
    const nextIndex = store.campaigns.length + 1;
    const created = createEmptyCampaign(
      `New job #${nextIndex}`,
      activeCampaign.language,
    );
    resetTransientCandidateState();
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
    setDetailTab("overview");
    setMobileDetailOpen(true);
    updateCampaignStore((prev) => ({
      activeCampaignId: created.id,
      campaigns: [created, ...prev.campaigns],
    }));
    // No drawer: a job without a description shows the full-page setup screen
    setRoleBriefOpen(false);
  };

  const handleRestoreSampleCampaign = () => {
    const sample = createSampleCampaign();
    deleteCampaignTranscripts(sample.id);
    resetTransientCandidateState();
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice("Loaded CloudBreeze sample (3 applicants)");
    setDetailTab("overview");
    setMobileDetailOpen(false);
    updateCampaignStore((prev) => {
      const exists = prev.campaigns.some((c) => c.id === sample.id);
      return {
        activeCampaignId: sample.id,
        campaigns: exists
          ? prev.campaigns.map((c) => (c.id === sample.id ? sample : c))
          : [sample, ...prev.campaigns],
      };
    });
  };

  const handleDeleteCampaign = (campaignId: string) => {
    if (store.campaigns.length <= 1) return;
    deleteCampaignTranscripts(campaignId);
    resetTransientCandidateState();
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
    setDetailTab("overview");
    setMobileDetailOpen(false);
    updateCampaignStore((prev) => {
      const remaining = prev.campaigns.filter((c) => c.id !== campaignId);
      if (remaining.length === 0) {
        const fallback = createSampleCampaign();
        return { activeCampaignId: fallback.id, campaigns: [fallback] };
      }
      return {
        activeCampaignId:
          prev.activeCampaignId === campaignId
            ? remaining[0].id
            : prev.activeCampaignId,
        campaigns: remaining,
      };
    });
  };

  const handleLanguageChange = (language: LanguageMode) => {
    mutateActiveCampaign((camp) => ({ ...camp, language }));
  };

  const handleLoadSampleIntoActive = () => {
    const sampleCandidates = structuredClone(SAMPLE_CANDIDATES);
    deleteCampaignTranscripts(activeCampaign.id);
    resetTransientCandidateState();
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice("Loaded CloudBreeze sample job & 3 applicants");
    setDetailTab("overview");
    mutateActiveCampaign((camp) => ({
      ...camp,
      name: "Inside Sales · CloudBreeze (Sample)",
      jdText: SAMPLE_JD_TEXT,
      compiledJd: structuredClone(SAMPLE_COMPILED_JD),
      candidates: sampleCandidates,
      selectedCandidateId: sampleCandidates[0]?.id ?? null,
      isSample: true,
    }));
  };

  // --- Job Description / Checklist Handlers ---

  const handleCompileJd = async () => {
    const trimmed = activeCampaign.jdText.trim();
    if (trimmed.length < 20 || isCompiling) return;

    setIsCompiling(true);
    setCompileError(null);
    try {
      const res = await compileJdApi(trimmed, byokKey);
      handleVoiceLatencyUpdate(res.latency);
      mutateActiveCampaign((camp) => ({
        ...camp,
        name: res.compiledJd.roleTitle || camp.name,
        compiledJd: res.compiledJd,
        candidates: syncCandidatesWithCompiledJd(
          camp.candidates,
          camp.compiledJd,
          res.compiledJd,
        ),
        isSample: res.cached && camp.isSample,
      }));
    } catch (err) {
      if (err instanceof ParakhApiError) {
        setCompileError({
          message: err.message,
          canUseByok: err.canUseByok,
        });
      } else {
        setCompileError({
          message: "Couldn't create the screening checklist. Check your connection and retry.",
        });
      }
    } finally {
      setIsCompiling(false);
    }
  };

  const handleUpdateCompiledJd = (updater: (prev: CompiledJD) => CompiledJD) => {
    mutateActiveCampaign((camp) => {
      if (!camp.compiledJd) return camp;
      const nextJd = updater(camp.compiledJd);
      return {
        ...camp,
        compiledJd: nextJd,
        candidates: syncCandidatesWithCompiledJd(
          camp.candidates,
          camp.compiledJd,
          nextJd,
        ),
      };
    });
  };

  // --- Applicant Roster & Resume Upload Handlers ---

  const handleUploadFiles = async (files: File[]) => {
    if (!activeCampaign.compiledJd || files.length === 0) return;

    setUploadError(null);
    setLastUploadNotice(null);

    const campaignId = activeCampaign.id;
    const compiledJd = activeCampaign.compiledJd;
    const language = activeCampaign.language;
    let parsedCount = 0;
    let cacheHits = 0;
    const keptNames: string[] = [];
    const errors: RosterUploadError[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadProgress({
        current: i + 1,
        total: files.length,
        fileName: file.name,
      });

      try {
        const buffer = await file.arrayBuffer();
        const { cacheKey } = await computeResumeCacheKey(
          buffer,
          compiledJd,
          language,
        );

        let candidate: CandidateRecord;
        const cachedHit = getCachedResumeParse(cacheKey);
        if (cachedHit) {
          candidate = cachedHit;
          cacheHits += 1;
        } else {
          const res = await parseResumeApi({
            file,
            compiledJd,
            language,
            byokKey,
          });
          candidate = res.candidate;
          saveCachedResumeParse(cacheKey, candidate);
          if (res.cached) {
            cacheHits += 1;
          } else {
            const newScopeKey = `${campaignId}::${candidate.id}`;
            setScopedLatency((prev) => ({
              scopeKey: newScopeKey,
              latency: mergeLatency(
                prev && prev.scopeKey === newScopeKey
                  ? prev.latency
                  : undefined,
                res.latency,
              ),
            }));
          }
        }

        parsedCount += 1;

        mutateActiveCampaign((camp) => {
          const merged = mergeUploadedCandidate(camp.candidates, candidate);
          if (merged.keptExisting) keptNames.push(candidate.name);

          return {
            ...camp,
            candidates: merged.candidates,
            // Never switch person mid-call: the score would go to the wrong one
            selectedCandidateId:
              isCallActiveRef.current && camp.selectedCandidateId
                ? camp.selectedCandidateId
                : merged.candidateId,
            isSample: false,
          };
        });
      } catch (err) {
        if (err instanceof ParakhApiError) {
          errors.push({ message: err.message, canUseByok: err.canUseByok });
        } else {
          errors.push({ message: `Failed to parse "${file.name}".` });
        }
      }
    }

    setUploadProgress(null);

    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
    if (parsedCount > 0) {
      const addedCount = parsedCount - keptNames.length;
      const cacheSuffix = cacheHits > 0 ? ` (${cacheHits} cached)` : "";
      const notices: string[] = [];
      if (addedCount > 0) {
        notices.push(
          `Added ${addedCount} of ${files.length} resume${files.length > 1 ? "s" : ""}${cacheSuffix}`,
        );
      }
      if (keptNames.length > 0) {
        notices.push(
          `Kept the scorecard for ${keptNames.join(", ")}. To start over, remove them first, then add the resume again.`,
        );
      }
      setLastUploadNotice(notices.join(". "));
      if (!isCallActiveRef.current) setDetailTab("overview");
    }
  };

  const handleTriggerUploadFromStage = () => {
    if (!activeCampaign.compiledJd) {
      setRoleBriefOpen(true);
      return;
    }
    stageUploadInputRef.current?.click();
  };

  const handleSelectCandidate = (candidateId: string) => {
    resetTransientCandidateState();
    setCallListJobId(null);
    setDetailTab("overview");
    setMobileDetailOpen(true);
    mutateActiveCampaign((camp) => ({
      ...camp,
      selectedCandidateId: candidateId,
    }));
  };

  const openCandidateAt = (candidateId: string, tab: DetailStageTab) => {
    handleSelectCandidate(candidateId);
    // Already reset above, so do not let the change of person go back to Overview
    setTrackedScopeKey(`${activeCampaign.id}::${candidateId}`);
    setDetailTab(tab);
  };

  const handleRemoveCandidate = (candidateId: string) => {
    deleteCandidateTranscript(activeCampaign.id, candidateId);
    if (selectedCandidate?.id === candidateId) {
      resetTransientCandidateState();
    }
    mutateActiveCampaign((camp) => {
      const remaining = camp.candidates.filter((c) => c.id !== candidateId);
      const nextSelected =
        camp.selectedCandidateId === candidateId
          ? (remaining[0]?.id ?? null)
          : camp.selectedCandidateId;
      return {
        ...camp,
        candidates: remaining,
        selectedCandidateId: nextSelected,
      };
    });
  };

  const handleDedupeCandidates = () => {
    const { candidates, removedCount, removedIds, replacementMap } =
      dedupeCampaignCandidates(
        activeCampaign.candidates,
        (id) =>
          Boolean(transcriptCache[transcriptKey(activeCampaign.id, id)]) ||
          activeCampaign.candidates.some((c) => c.id === id && c.phoneCall),
      );
    if (removedCount === 0) return;

    removedIds.forEach((id) => deleteCandidateTranscript(activeCampaign.id, id));

    const currentSelectedId = activeCampaign.selectedCandidateId;
    const remappedSelectedId =
      currentSelectedId && replacementMap[currentSelectedId]
        ? replacementMap[currentSelectedId]
        : currentSelectedId &&
            candidates.some((c) => c.id === currentSelectedId)
          ? currentSelectedId
          : (candidates[0]?.id ?? null);

    if (remappedSelectedId !== currentSelectedId) {
      resetTransientCandidateState();
    }

    setLastUploadNotice(
      `Removed ${removedCount} duplicate row${removedCount === 1 ? "" : "s"}`,
    );

    mutateActiveCampaign((camp) => ({
      ...camp,
      candidates,
      selectedCandidateId: remappedSelectedId,
    }));
  };

  const handleNextUnscreened = () => {
    if (nextUnscreenedCandidate) {
      handleSelectCandidate(nextUnscreenedCandidate.id);
    }
  };

  const handleScoreSavedCall = () => {
    if (isScoring || !savedCall) return;
    setDetailTab("scorecard");
    void handleRequestScorecard({
      candidateId: savedCall.candidateId,
      transcript: savedCall.transcript,
      stageReached: savedCall.stageReached,
      recordingId: savedCall.recordingId,
    });
  };

  // --- Surface 3: Standalone 0-Leak Candidate Call Room ---
  if (surface === "candidate") {
    return (
      <CandidateCallRoom
        candidate={selectedCandidate}
        compiledJd={activeCampaign.compiledJd}
        language={activeCampaign.language}
        onLanguageChange={handleLanguageChange}
        session={voiceSession}
        isDirectCandidateLink={isDirectCandidateLink}
        onExitToRecruiter={handleExitCandidateToRecruiter}
        onViewRecruiterScorecard={handleViewRecruiterScorecard}
        isSampleRole={isSampleRole}
      />
    );
  }

  // --- Surface 1: Front Door ---
  if (surface === "home") {
    return (
      <>
        <FrontDoor
          onTryLiveCall={handleTryLiveCall}
          onOpenRecruiter={handleOpenRecruiterFromHome}
          onCallEveryone={handleCallEveryoneFromHome}
          onOpenInspector={() => setInspectorOpen(true)}
          byokActive={byokActive}
        />

        <JudgeInspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          byokKey={byokKey}
          onSaveByokKey={(key) => setByokKey(key.trim())}
          onClearByokKey={() => setByokKey("")}
          language={activeCampaign.language}
          activeSpeaker={voiceSession.activeSpeaker}
          liveLatency={liveLatency}
          prismGate={voiceSession.lastPrismGate}
          scorecard={selectedCandidate?.scorecard ?? null}
          candidateName={selectedCandidate?.name ?? null}
          candidatePhone={selectedCandidate?.phone ?? null}
          candidateIsSample={selectedCandidate?.isSample}
          roleTitle={activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name}
          telephonyConfig={telephonyConfig}
          onChangeTelephonyConfig={setTelephonyConfig}
          onClearTelephonyConfig={() =>
            setTelephonyConfig(EMPTY_TELEPHONY_CONFIG)
          }
        />
      </>
    );
  }

  // --- Surface 2: Guided Recruiter Workspace ---
  const hasUnscoredCall = Boolean(
    savedCall &&
      (savedCall.awaitingScore || !selectedCandidate?.scorecard) &&
      !isScoring &&
      !isCallActive,
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[296px_minmax(0,1fr)]">
      <div className={mobileDetailOpen ? "hidden lg:block" : ""}>
        <WorkspaceSidebar
          campaigns={store.campaigns}
          activeCampaign={activeCampaign}
          selectedCandidateId={selectedCandidate?.id ?? null}
          uploadProgress={uploadProgress}
          uploadError={uploadError}
          lastUploadNotice={lastUploadNotice}
          validation={validation}
          byokActive={byokActive}
          isCallActive={isCallActive}
          onReturnHome={handleReturnHome}
          onCreateCampaign={handleCreateCampaign}
          onSelectCampaign={handleSelectCampaign}
          onDeleteCampaign={handleDeleteCampaign}
          onRestoreSampleCampaign={handleRestoreSampleCampaign}
          onSelectCandidate={handleSelectCandidate}
          onRemoveCandidate={handleRemoveCandidate}
          onUploadFiles={handleUploadFiles}
          onAddResumes={handleTriggerUploadFromStage}
          toCallCount={toCallCount}
          callProgress={callProgress}
          onCallEveryone={handleOpenCallList}
          onOpenJobDescription={() => setRoleBriefOpen(true)}
          onDedupe={handleDedupeCandidates}
          onLoadSampleApplicants={handleLoadSampleIntoActive}
          onLanguageChange={handleLanguageChange}
          onOpenInspector={() => setInspectorOpen(true)}
          onShowJob={() => {
            setCallListJobId(null);
            setMobileDetailOpen(true);
          }}
        />
      </div>

      <JobStepBar
        hasJd={Boolean(activeCampaign.compiledJd)}
        checkCount={activeCampaign.compiledJd?.criteria.length ?? 0}
        applicantCount={activeCampaign.candidates.length}
        screenedCount={workspaceKpis.screened}
        onEditJob={() => setRoleBriefOpen(true)}
        onAddApplicants={handleTriggerUploadFromStage}
      />

      {activeCampaign.compiledJd ? (
      <main
        className={`${
          mobileDetailOpen ? "flex" : "hidden lg:flex"
        } min-h-dvh min-w-0 flex-col`}
      >
        <JobBar
          jobName={activeCampaign.name}
          hasJobDescription={Boolean(activeCampaign.compiledJd)}
          applicantCount={activeCampaign.candidates.length}
          screenedCount={workspaceKpis.screened}
          shortlistedCount={workspaceKpis.shortlisted}
          uploadProgress={uploadProgress}
          onBackToMenu={() => setMobileDetailOpen(false)}
          onOpenJobDescription={() => setRoleBriefOpen(true)}
          onAddResumes={handleTriggerUploadFromStage}
          toCallCount={toCallCount}
          callProgress={callProgress}
          onCallEveryone={handleOpenCallList}
        />

        {activeCampaign.compiledJd && callListJobId === activeCampaign.id ? (
          <CallEveryoneStage
            key={activeCampaign.id}
            rows={callList}
            run={jobCallRun}
            isBusyElsewhere={Boolean(callBatch.run?.running) && !jobCallRun}
            phoneLine={telephonyConfig}
            phoneOff={phoneOff}
            onRetryPhone={callBatch.clear}
            browserCallWith={isCallActive ? selectedCandidate : null}
            onStartBrowserCall={(candidateId) => {
              // Put them on screen first: the call starts with whoever is selected
              flushSync(() => openCandidateAt(candidateId, "call"));
              void voiceSession.startCall();
            }}
            onReturnToBrowserCall={() => {
              setCallListJobId(null);
              setDetailTab("call");
            }}
            isScoring={(candidateId) =>
              scoringScopeKeys.includes(`${activeCampaign.id}::${candidateId}`)
            }
            onStart={(mode, candidates) => {
              if (!activeCampaign.compiledJd) return;
              void callBatch.start({
                campaignId: activeCampaign.id,
                mode,
                candidates,
                compiledJd: activeCampaign.compiledJd,
                language: activeCampaign.language,
                phoneLine: telephonyConfig,
                sarvamKey: byokKey.trim(),
              });
            }}
            onStop={callBatch.stop}
            onConnectPhoneLine={() => {
              setInspectorAtPhoneLine(true);
              setInspectorOpen(true);
            }}
            onAddSarvamKey={() => setInspectorOpen(true)}
            onOpenScorecard={(candidateId) => openCandidateAt(candidateId, "scorecard")}
            onAddResumes={handleTriggerUploadFromStage}
            onBack={() => setCallListJobId(null)}
          />
        ) : activeCampaign.compiledJd ? (
          <CandidateDetailStage
            candidate={selectedCandidate}
            compiledJd={activeCampaign.compiledJd}
            language={activeCampaign.language}
            byokKey={byokKey}
            session={voiceSession}
            savedTranscript={savedCall?.transcript ?? null}
            recordingId={savedCall?.recordingId ?? null}
            onRecordingDeleted={() => {
              if (savedCall && savedCall.campaignId) {
                forgetRecording(savedCall.campaignId, savedCall.candidateId);
              }
            }}
            hasUnscoredCall={hasUnscoredCall}
            activeTab={detailTab}
            onTabChange={setDetailTab}
            isScoring={isScoring}
            scorecardError={scorecardError}
            onScoreSavedCall={handleScoreSavedCall}
            onOpenCandidatePreview={handleOpenCandidatePreview}
            onOpenInspector={() => setInspectorOpen(true)}
            onTranslateLatency={handleTranslateLatency}
            onBeforeStartCall={() => {
              setScorecardError(null);
            }}
            hasNextUnscreened={Boolean(nextUnscreenedCandidate)}
            onNextUnscreened={handleNextUnscreened}
            totalCandidates={activeCampaign.candidates.length}
            onTriggerUpload={handleTriggerUploadFromStage}
            onLoadSampleApplicants={handleLoadSampleIntoActive}
            onOpenRoleBrief={() => setRoleBriefOpen(true)}
          />
        ) : (
          <JobSetupStage
            jobName={activeCampaign.name}
            jdText={activeCampaign.jdText}
            isCompiling={isCompiling}
            compileError={compileError}
            onJdTextChange={(jdText) =>
              mutateActiveCampaign((camp) => ({ ...camp, jdText }))
            }
            onCreateChecklist={() => {
              void handleCompileJd();
            }}
            onUseSample={handleLoadSampleIntoActive}
            onOpenInspector={() => setInspectorOpen(true)}
          />
        )}
      </main>
      ) : (
        <JobSetupStage
          jobName={activeCampaign.name}
          jdText={activeCampaign.jdText}
          isCompiling={isCompiling}
          compileError={compileError}
          onJdTextChange={(jdText) =>
            mutateActiveCampaign((camp) => ({ ...camp, jdText }))
          }
          onCreateChecklist={() => {
            void handleCompileJd();
          }}
          onUseSample={handleLoadSampleIntoActive}
          onOpenInspector={() => setInspectorOpen(true)}
        />
      )}

      <input
        ref={stageUploadInputRef}
        type="file"
        multiple
        accept={ACCEPTED_UPLOAD_TYPES}
        aria-hidden="true"
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (picked.length > 0) {
            void handleUploadFiles(picked);
          }
        }}
      />

      <RoleBriefDrawer
        open={roleBriefOpen}
        onClose={() => setRoleBriefOpen(false)}
        jdText={activeCampaign.jdText}
        compiledJd={activeCampaign.compiledJd}
        language={activeCampaign.language}
        byokKey={byokKey}
        isSampleCampaign={isSampleRole}
        isCompiling={isCompiling}
        compileError={compileError}
        onJdTextChange={(jdText) =>
          mutateActiveCampaign((camp) => ({ ...camp, jdText }))
        }
        onCompileJd={() => {
          void handleCompileJd();
        }}
        onLoadSample={handleLoadSampleIntoActive}
        onUpdateCompiledJd={handleUpdateCompiledJd}
        onTranslateLatency={handleTranslateLatency}
        onOpenInspector={() => {
          setRoleBriefOpen(false);
          setInspectorOpen(true);
        }}
      />

      <JudgeInspectorDrawer
        open={inspectorOpen}
        onClose={() => {
          setInspectorOpen(false);
          setInspectorAtPhoneLine(false);
        }}
        startAtPhoneLine={inspectorAtPhoneLine}
        byokKey={byokKey}
        onSaveByokKey={(key) => setByokKey(key.trim())}
        onClearByokKey={() => setByokKey("")}
        language={activeCampaign.language}
        activeSpeaker={voiceSession.activeSpeaker}
        liveLatency={liveLatency}
        prismGate={voiceSession.lastPrismGate}
        scorecard={selectedCandidate?.scorecard ?? null}
        candidateName={selectedCandidate?.name ?? null}
        candidatePhone={selectedCandidate?.phone ?? null}
        candidateIsSample={selectedCandidate?.isSample}
        roleTitle={activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name}
        telephonyConfig={telephonyConfig}
        onChangeTelephonyConfig={setTelephonyConfig}
        onClearTelephonyConfig={() =>
          setTelephonyConfig(EMPTY_TELEPHONY_CONFIG)
        }
      />
    </div>
  );
}
