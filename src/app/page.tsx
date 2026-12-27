"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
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
  ParakhApiError,
  compileJdApi,
  parseResumeApi,
  scorecardApi,
} from "@/lib/client/api";
import { useVoiceSession } from "@/hooks/useVoiceSession";
import {
  computeCampaignKpis,
  createEmptyCampaign,
  createSampleCampaign,
  dedupeCampaignCandidates,
  getCachedResumeParse,
  getClientCampaignSnapshot,
  getServerCampaignSnapshot,
  saveCachedResumeParse,
  subscribeCampaignStore,
  updateCampaignStore,
  validateCampaignRoster,
  type CampaignRecord,
} from "@/lib/client/campaigns";
import {
  deleteCandidateTranscript,
  getClientTranscriptCacheSnapshot,
  getServerTranscriptCacheSnapshot,
  saveCandidateTranscript,
  subscribeTranscriptCache,
} from "@/lib/client/transcript-cache";
import {
  buildResultsCsv,
  buildRetryCampaignCsv,
  slugifyFileName,
  triggerCsvDownload,
} from "@/lib/client/csv";
import { computeResumeCacheKey } from "@/lib/client/hash";
import { StudioHeader } from "@/components/StudioHeader";
import { ByokDrawer } from "@/components/ByokDrawer";
import {
  FairChanceGuide,
  getClientGuideDismissedSnapshot,
  getServerGuideDismissedSnapshot,
  setGuideDismissed,
  subscribeGuideDismissed,
} from "@/components/FairChanceGuide";
import {
  CampaignBar,
  type StudioViewMode,
} from "@/components/CampaignBar";
import {
  JdColumn,
  type JdCompileError,
} from "@/components/JdColumn";
import {
  CandidateRoster,
  type RosterUploadError,
  type UploadProgressState,
} from "@/components/CandidateRoster";
import { VoiceScreenColumn } from "@/components/VoiceScreenColumn";
import { ScorecardColumn } from "@/components/ScorecardColumn";

type MobileStudioTab = "roster" | "voice" | "dossier";

export default function ParakhStudioPage() {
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
  const guideDismissed = useSyncExternalStore(
    subscribeGuideDismissed,
    getClientGuideDismissedSnapshot,
    getServerGuideDismissedSnapshot,
  );

  // BYOK key stays strictly in React memory (never persisted to localStorage)
  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");
  const [viewMode, setViewMode] = useState<StudioViewMode>("recruiter");
  const [mobileTab, setMobileTab] = useState<MobileStudioTab>("roster");

  const [isCompiling, setIsCompiling] = useState(false);
  const [compileError, setCompileError] = useState<JdCompileError | null>(null);
  const [lastCompileMeta, setLastCompileMeta] = useState<{
    cached: boolean;
    ms: number;
  } | null>(null);

  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressState | null>(null);
  const [uploadError, setUploadError] = useState<RosterUploadError | null>(null);
  const [lastUploadNotice, setLastUploadNotice] = useState<string | null>(null);
  const [liveLatency, setLiveLatency] = useState<LatencyBreakdown | undefined>(
    undefined,
  );
  const [isScoring, setIsScoring] = useState(false);
  const [scorecardError, setScorecardError] = useState<{
    message: string;
    canUseByok?: boolean;
  } | null>(null);
  const [scorecardJustLanded, setScorecardJustLanded] = useState(false);

  const activeCampaign: CampaignRecord =
    store.campaigns.find((c) => c.id === store.activeCampaignId) ??
    store.campaigns[0];

  const selectedCandidate: CandidateRecord | null =
    activeCampaign.candidates.find(
      (c) => c.id === activeCampaign.selectedCandidateId,
    ) ??
    activeCampaign.candidates[0] ??
    null;

  const kpis = useMemo(
    () => computeCampaignKpis(activeCampaign.candidates),
    [activeCampaign.candidates],
  );

  const validation = useMemo(
    () => validateCampaignRoster(activeCampaign.candidates),
    [activeCampaign.candidates],
  );

  const handleVoiceLatencyUpdate = useCallback((latency: LatencyBreakdown) => {
    setLiveLatency((prev) => ({
      ...prev,
      ...(latency.docAiMs && latency.docAiMs > 0
        ? { docAiMs: latency.docAiMs }
        : {}),
      ...(latency.saarasMs && latency.saarasMs > 0
        ? { saarasMs: latency.saarasMs }
        : {}),
      ...(latency.prismMs && latency.prismMs > 0
        ? { prismMs: latency.prismMs }
        : {}),
      ...(latency.llmMs && latency.llmMs > 0 ? { llmMs: latency.llmMs } : {}),
      ...(latency.bulbulMs && latency.bulbulMs > 0
        ? { bulbulMs: latency.bulbulMs }
        : {}),
      ...(latency.translateMs && latency.translateMs > 0
        ? { translateMs: latency.translateMs }
        : {}),
      ...(latency.cachedTokens !== undefined && latency.cachedTokens > 0
        ? { cachedTokens: latency.cachedTokens }
        : {}),
      ...(latency.promptTokens !== undefined && latency.promptTokens > 0
        ? { promptTokens: latency.promptTokens }
        : {}),
    }));
  }, []);

  const handleRequestScorecard = useCallback(
    async ({
      candidateId,
      transcript,
      stageReached,
    }: {
      candidateId: string;
      transcript: TranscriptTurn[];
      stageReached: InterviewStage;
    }) => {
      const compiledJd = activeCampaign.compiledJd;
      const targetCandidate =
        activeCampaign.candidates.find((c) => c.id === candidateId) ??
        selectedCandidate;
      if (!compiledJd || !targetCandidate) return;

      const campaignId = activeCampaign.id;
      const language = activeCampaign.language;

      setIsScoring(true);
      setScorecardError(null);
      setScorecardJustLanded(false);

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
                        }
                      : c,
                  ),
                }
              : camp,
          ),
        }));

        saveCandidateTranscript(candidateId, transcript, stageReached);

        handleVoiceLatencyUpdate({
          prismMs: res.latency.prismMs,
          llmMs: res.latency.llmMs,
          cachedTokens: res.latency.cachedTokens,
          promptTokens: res.latency.promptTokens,
        });

        setScorecardJustLanded(true);
        setMobileTab("dossier");
      } catch (err) {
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
      } finally {
        setIsScoring(false);
      }
    },
    [activeCampaign, byokKey, handleVoiceLatencyUpdate, selectedCandidate],
  );

  const voiceSession = useVoiceSession({
    compiledJd: activeCampaign.compiledJd,
    candidate: selectedCandidate,
    language: activeCampaign.language,
    byokKey,
    onLatencyUpdate: handleVoiceLatencyUpdate,
    onRequestScorecard: handleRequestScorecard,
  });

  const isCallLive =
    voiceSession.callStatus === "starting" ||
    voiceSession.callStatus === "speaking" ||
    voiceSession.callStatus === "listening" ||
    voiceSession.callStatus === "processing";
  const showScorecardHighlight =
    scorecardJustLanded && voiceSession.callStatus === "complete";
  const isVoiceFocusActive = isCallLive;
  const byokActive = byokKey.trim().length > 0;
  const showGuide = viewMode === "recruiter" && !isCallLive && !guideDismissed;

  const handleToggleGuide = () => {
    setGuideDismissed(!guideDismissed);
  };

  const handleDismissGuide = () => {
    setGuideDismissed(true);
  };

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

  const handleSelectCampaign = (campaignId: string) => {
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
    setLastCompileMeta(null);
    updateCampaignStore((prev) => ({
      ...prev,
      activeCampaignId: campaignId,
    }));
  };

  const handleCreateCampaign = () => {
    const nextIndex = store.campaigns.length + 1;
    const created = createEmptyCampaign(
      `Custom Role #${nextIndex}`,
      activeCampaign.language,
    );
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
    setLastCompileMeta(null);
    updateCampaignStore((prev) => ({
      activeCampaignId: created.id,
      campaigns: [created, ...prev.campaigns],
    }));
  };

  const handleViewModeChange = (mode: StudioViewMode) => {
    if (mode === "candidate") {
      setByokOpen(false);
    }
    setViewMode(mode);
  };

  const handleRestoreSampleCampaign = () => {
    const sample = createSampleCampaign();
    const existingSample = store.campaigns.find((c) => c.id === sample.id);
    existingSample?.candidates.forEach((c) => deleteCandidateTranscript(c.id));
    sample.candidates.forEach((c) => deleteCandidateTranscript(c.id));
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice("Loaded CloudBreeze sample (3 candidates)");
    setLastCompileMeta({ cached: true, ms: 0 });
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
    const deletedCamp = store.campaigns.find((c) => c.id === campaignId);
    deletedCamp?.candidates.forEach((c) => deleteCandidateTranscript(c.id));
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastUploadNotice(null);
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
    activeCampaign.candidates.forEach((c) => deleteCandidateTranscript(c.id));
    sampleCandidates.forEach((c) => deleteCandidateTranscript(c.id));
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastCompileMeta({ cached: true, ms: 0 });
    setLastUploadNotice("Loaded CloudBreeze sample JD & 3 candidates");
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

  const handleTryDemoCall = () => {
    setMobileTab("voice");
    if (!selectedCandidate || !activeCampaign.compiledJd) {
      handleLoadSampleIntoActive();
      return;
    }
    void voiceSession.startCall();
  };

  const handleClearToCustom = () => {
    const custom = createEmptyCampaign("Custom Role Campaign", activeCampaign.language);
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    setCompileError(null);
    setUploadError(null);
    setLastCompileMeta(null);
    setLastUploadNotice(null);
    updateCampaignStore((prev) => ({
      activeCampaignId: custom.id,
      campaigns: [custom, ...prev.campaigns],
    }));
  };

  const handleCompileJd = async () => {
    const trimmed = activeCampaign.jdText.trim();
    if (trimmed.length < 20 || isCompiling) return;

    setIsCompiling(true);
    setCompileError(null);
    try {
      const res = await compileJdApi(trimmed, byokKey);
      setLastCompileMeta({
        cached: res.cached,
        ms: res.latency.llmMs ?? res.latency.totalMs ?? 0,
      });
      if (res.latency.llmMs && res.latency.llmMs > 0) {
        setLiveLatency((prev) => ({ ...prev, llmMs: res.latency.llmMs }));
      }
      mutateActiveCampaign((camp) => ({
        ...camp,
        name: res.compiledJd.roleTitle || camp.name,
        compiledJd: res.compiledJd,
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
          message: "Failed to compile JD. Check your connection and retry.",
        });
      }
    } finally {
      setIsCompiling(false);
    }
  };

  const handleUpdateCompiledJd = (updater: (prev: CompiledJD) => CompiledJD) => {
    mutateActiveCampaign((camp) => {
      if (!camp.compiledJd) return camp;
      return {
        ...camp,
        compiledJd: updater(camp.compiledJd),
      };
    });
  };

  const handleUploadFiles = async (files: File[]) => {
    if (!activeCampaign.compiledJd || files.length === 0) return;

    setUploadError(null);
    setLastUploadNotice(null);

    const compiledJd = activeCampaign.compiledJd;
    const language = activeCampaign.language;
    let parsedCount = 0;
    let cacheHits = 0;
    let firstAddedId: string | null = null;
    const errors: RosterUploadError[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadProgress({ current: i + 1, total: files.length, fileName: file.name });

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
            setLiveLatency((prev) => ({
              ...prev,
              docAiMs: res.latency.docAiMs ?? prev?.docAiMs,
              llmMs: res.latency.llmMs ?? prev?.llmMs,
            }));
          }
        }

        parsedCount += 1;
        if (!firstAddedId) firstAddedId = candidate.id;

        mutateActiveCampaign((camp) => {
          const existingIdx = camp.candidates.findIndex(
            (c) => c.id === candidate.id || (candidate.resumeHash && c.resumeHash === candidate.resumeHash),
          );
          const nextCandidates =
            existingIdx >= 0
              ? camp.candidates.map((c, idx) => (idx === existingIdx ? candidate : c))
              : [candidate, ...camp.candidates];

          return {
            ...camp,
            candidates: nextCandidates,
            selectedCandidateId: candidate.id,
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
      const cacheSuffix = cacheHits > 0 ? ` (${cacheHits} cached)` : "";
      setLastUploadNotice(
        `Parsed ${parsedCount}/${files.length} resume${files.length > 1 ? "s" : ""}${cacheSuffix}`,
      );
    }
  };

  const handleSelectCandidate = (candidateId: string) => {
    voiceSession.resetSession();
    setScorecardError(null);
    setScorecardJustLanded(false);
    mutateActiveCampaign((camp) => ({
      ...camp,
      selectedCandidateId: candidateId,
    }));
  };

  const handleRemoveCandidate = (candidateId: string) => {
    deleteCandidateTranscript(candidateId);
    if (selectedCandidate?.id === candidateId) {
      voiceSession.resetSession();
      setScorecardError(null);
      setScorecardJustLanded(false);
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
      dedupeCampaignCandidates(activeCampaign.candidates);
    if (removedCount === 0) return;

    removedIds.forEach((id) => deleteCandidateTranscript(id));

    const currentSelectedId = activeCampaign.selectedCandidateId;
    const remappedSelectedId =
      currentSelectedId && replacementMap[currentSelectedId]
        ? replacementMap[currentSelectedId]
        : currentSelectedId && candidates.some((c) => c.id === currentSelectedId)
          ? currentSelectedId
          : (candidates[0]?.id ?? null);

    if (remappedSelectedId !== currentSelectedId) {
      voiceSession.resetSession();
      setScorecardError(null);
      setScorecardJustLanded(false);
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

  const handleNextCandidate = () => {
    const list = activeCampaign.candidates;
    if (list.length <= 1 || !selectedCandidate) return;
    const idx = list.findIndex((c) => c.id === selectedCandidate.id);
    if (idx < 0) return;

    let target: CandidateRecord | undefined;
    for (let offset = 1; offset < list.length; offset += 1) {
      const candidate = list[(idx + offset) % list.length];
      if (!candidate.scorecard) {
        target = candidate;
        break;
      }
    }
    const next = target ?? list[(idx + 1) % list.length];
    if (next) {
      handleSelectCandidate(next.id);
    }
  };

  const handleExportResultsCsv = () => {
    if (activeCampaign.candidates.length === 0) return;
    const roleTitle = activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name;
    const csv = buildResultsCsv(
      activeCampaign.name,
      roleTitle,
      activeCampaign.candidates,
    );
    triggerCsvDownload(
      `${slugifyFileName(activeCampaign.name)}-results.csv`,
      csv,
    );
  };

  const handleExportRetryCsv = () => {
    if (kpis.retry === 0) return;
    const roleTitle = activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name;
    const csv = buildRetryCampaignCsv(
      activeCampaign.name,
      roleTitle,
      activeCampaign.candidates,
    );
    triggerCsvDownload(
      `${slugifyFileName(activeCampaign.name)}-retry-campaign.csv`,
      csv,
    );
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#FAF8F5] text-[#141413]">
      <StudioHeader
        language={activeCampaign.language}
        onLanguageChange={handleLanguageChange}
        byokOpen={byokOpen}
        byokActive={byokActive}
        onToggleByok={() => setByokOpen((v) => !v)}
        guideOpen={showGuide}
        onToggleGuide={isCallLive ? undefined : handleToggleGuide}
        candidateView={viewMode === "candidate"}
      >
        <ByokDrawer
          open={byokOpen}
          byokKey={byokKey}
          onChange={setByokKey}
          onClear={() => setByokKey("")}
          onClose={() => setByokOpen(false)}
        />
      </StudioHeader>

      <CampaignBar
        campaigns={store.campaigns}
        activeCampaignId={activeCampaign.id}
        kpis={kpis}
        viewMode={viewMode}
        activeRoleTitle={activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name}
        onSelectCampaign={handleSelectCampaign}
        onCreateCampaign={handleCreateCampaign}
        onRestoreSampleCampaign={handleRestoreSampleCampaign}
        onDeleteCampaign={handleDeleteCampaign}
        onViewModeChange={handleViewModeChange}
      />

      {showGuide && (
        <FairChanceGuide
          onTryDemoCall={handleTryDemoCall}
          onDismiss={handleDismissGuide}
        />
      )}

      {viewMode === "recruiter" && (
        <nav
          aria-label="Studio workspace sections"
          className="lg:hidden shrink-0 border-b border-[#E6E1D8] bg-[#FAF8F5] grid grid-cols-3 divide-x divide-[#E6E1D8]"
        >
          {(
            [
              {
                id: "roster" as const,
                label: `1. People (${activeCampaign.candidates.length})`,
              },
              { id: "voice" as const, label: "2. Call" },
              { id: "dossier" as const, label: "3. Summary" },
            ] as const
          ).map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMobileTab(tab.id)}
                className={`relative py-2 px-2 font-mono text-[10.5px] tracking-[0.04em] text-center truncate transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[#FFFFFF] text-[#141413] font-medium"
                    : "text-[#5C5954] hover:text-[#141413]"
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#141413]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      )}

      {viewMode === "candidate" ? (
        <main className="max-w-[1600px] w-full mx-auto flex-1 lg:min-h-0 lg:overflow-hidden flex justify-center">
          <VoiceScreenColumn
            language={activeCampaign.language}
            candidate={selectedCandidate}
            compiledJd={activeCampaign.compiledJd}
            session={voiceSession}
            savedTranscript={
              selectedCandidate
                ? (transcriptCache[selectedCandidate.id]?.transcript ?? null)
                : null
            }
            latency={liveLatency}
            byokActive={byokActive}
            candidateView
            onOpenByok={() => setByokOpen(true)}
          />
        </main>
      ) : (
        <main className="max-w-[1600px] w-full mx-auto flex-1 lg:min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)_336px] xl:grid-cols-[312px_minmax(0,1fr)_400px] 2xl:grid-cols-[340px_minmax(0,1fr)_440px] lg:divide-x divide-[#E6E1D8] lg:border-x lg:border-[#E6E1D8]">
          <aside
            className={`${
              mobileTab === "roster" ? "flex" : "hidden lg:flex"
            } relative min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden flex-col bg-[#FAF8F5] transition-opacity duration-200 ${
              isVoiceFocusActive ? "lg:opacity-65 hover:opacity-100" : ""
            }`}
          >
            <div className="flex-1 min-h-0 lg:overflow-y-auto overflow-x-hidden flex flex-col pb-5">
              <JdColumn
                jdText={activeCampaign.jdText}
                compiledJd={activeCampaign.compiledJd}
                language={activeCampaign.language}
                byokKey={byokKey}
                isSampleCampaign={Boolean(activeCampaign.isSample)}
                isCompiling={isCompiling}
                compileError={compileError}
                lastCompileMeta={lastCompileMeta}
                onJdTextChange={(jdText) =>
                  mutateActiveCampaign((camp) => ({ ...camp, jdText }))
                }
                onCompileJd={() => {
                  void handleCompileJd();
                }}
                onLoadSample={handleLoadSampleIntoActive}
                onClearToCustom={handleClearToCustom}
                onUpdateCompiledJd={handleUpdateCompiledJd}
                onTranslateLatency={(ms) =>
                  handleVoiceLatencyUpdate({ translateMs: ms })
                }
                onOpenByok={() => setByokOpen(true)}
              />
              <CandidateRoster
                candidates={activeCampaign.candidates}
                selectedId={selectedCandidate?.id ?? null}
                hasCompiledJd={Boolean(activeCampaign.compiledJd)}
                uploadProgress={uploadProgress}
                uploadError={uploadError}
                lastUploadNotice={lastUploadNotice}
                validation={validation}
                onSelect={handleSelectCandidate}
                onUploadFiles={(files) => {
                  void handleUploadFiles(files);
                }}
                onRemoveCandidate={handleRemoveCandidate}
                onOpenByok={() => setByokOpen(true)}
                onDedupe={handleDedupeCandidates}
              />
            </div>
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#FAF8F5] to-transparent"
            />
          </aside>

          <VoiceScreenColumn
            language={activeCampaign.language}
            candidate={selectedCandidate}
            compiledJd={activeCampaign.compiledJd}
            session={voiceSession}
            savedTranscript={
              selectedCandidate
                ? (transcriptCache[selectedCandidate.id]?.transcript ?? null)
                : null
            }
            latency={liveLatency}
            byokActive={byokActive}
            byokKey={byokKey}
            hasNextCandidate={activeCampaign.candidates.length > 1}
            onNextCandidate={handleNextCandidate}
            onTranslateLatency={(ms) =>
              handleVoiceLatencyUpdate({ translateMs: ms })
            }
            onOpenByok={() => setByokOpen(true)}
            hiddenOnMobile={mobileTab !== "voice"}
          />

          <div
            className={`${
              mobileTab === "dossier" ? "flex" : "hidden lg:flex"
            } min-w-0 lg:h-full lg:min-h-0 transition-opacity duration-200 ${
              isVoiceFocusActive ? "lg:opacity-65 hover:opacity-100" : ""
            }`}
          >
            <ScorecardColumn
              candidate={selectedCandidate}
              roleTitle={
                activeCampaign.compiledJd?.roleTitle ?? activeCampaign.name
              }
              language={activeCampaign.language}
              byokKey={byokKey}
              totalCandidates={activeCampaign.candidates.length}
              retryCount={kpis.retry}
              isScoring={isScoring && voiceSession.callStatus !== "speaking"}
              scorecardError={scorecardError}
              focusHighlight={showScorecardHighlight}
              hiddenOnMobile={mobileTab !== "dossier"}
              onExportResultsCsv={handleExportResultsCsv}
              onExportRetryCsv={handleExportRetryCsv}
              onTranslateLatency={(ms) =>
                handleVoiceLatencyUpdate({ translateMs: ms })
              }
              onOpenByok={() => setByokOpen(true)}
            />
          </div>
        </main>
      )}
    </div>
  );
}
