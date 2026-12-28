"use client";

import { useEffect, useId, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Volume2,
  X,
} from "lucide-react";
import {
  BYOK_MAX_TURNS,
  DEMO_MAX_TURNS,
  LANGUAGE_PRESETS,
  type HealthResponse,
  type LanguageMode,
  type LatencyBreakdown,
  type PrismGateSnapshot,
  type PrismScorecard,
  type TelephonyDialResponse,
  type TelephonyProvider,
} from "@/lib/types";
import {
  EMPTY_TELEPHONY_CONFIG,
  ParakhApiError,
  buildAuthHeaders,
  telephonyDialApi,
  type TelephonyByokConfig,
} from "@/lib/client/api";

export interface JudgeInspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  byokKey: string;
  onSaveByokKey: (key: string) => void;
  onClearByokKey: () => void;
  language: LanguageMode;
  activeSpeaker?: string;
  liveLatency?: LatencyBreakdown;
  prismGate?: PrismGateSnapshot | null;
  scorecard?: PrismScorecard | null;
  candidateName?: string | null;
  candidatePhone?: string | null;
  roleTitle?: string | null;
  telephonyConfig?: TelephonyByokConfig;
  onChangeTelephonyConfig?: (next: TelephonyByokConfig) => void;
  onClearTelephonyConfig?: () => void;
}

interface HealthFetchState {
  requestKey: string;
  data: HealthResponse | null;
  error: string | null;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function formatUploadLimitMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

function isValidE164(value: string): boolean {
  return E164_PATTERN.test(value.trim());
}

function isValidWssUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith("wss://")) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "wss:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function isDialableCandidatePhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (isValidE164(trimmed)) return true;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function ProbabilityHistogram({
  label,
  bins,
  scorePct,
  confidence,
  accentColor,
}: {
  label: string;
  bins: number[];
  scorePct: number;
  confidence?: number;
  accentColor: string;
}) {
  const safeBins = Array.from({ length: 5 }, (_, idx) => {
    const raw = bins[idx];
    return typeof raw === "number" ? clampUnit(raw) : 0;
  });
  const maxBin = Math.max(...safeBins, 0);
  const peakIndex = maxBin > 0 ? safeBins.indexOf(maxBin) : -1;
  const peakPct = Math.round(maxBin * 100);
  const confPct =
    typeof confidence === "number" && Number.isFinite(confidence)
      ? Math.round(clampUnit(confidence) * 100)
      : null;

  const ariaSummary = safeBins
    .map((prob, idx) => `bin ${idx + 1}: ${Math.round(prob * 100)}%`)
    .join(", ");

  return (
    <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#1C1917]">{label}</span>
          <span className="font-mono text-xs font-medium text-[#1C1917] tabular-nums">
            {clampPct(scorePct)}/100
          </span>
        </div>
        {confPct !== null && (
          <span
            className={`font-mono text-[11px] tabular-nums rounded-full px-2 py-0.5 border ${
              confPct < 65
                ? "bg-[#FEF7E7] border-[#F6DC9E] text-[#92400E]"
                : "bg-[#ECF6F0] border-[#B7DEC8] text-[#165237]"
            }`}
          >
            conf {confPct}%
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <svg
          width="136"
          height="36"
          viewBox="0 0 136 36"
          role="img"
          aria-label={`${label} 5-bin probability distribution (${ariaSummary})`}
          className="shrink-0"
        >
          <line
            x1="2"
            y1="34.5"
            x2="134"
            y2="34.5"
            stroke="#E7DDD1"
            strokeWidth="1"
          />
          {safeBins.map((prob, idx) => {
            const barHeight =
              maxBin > 0 ? Math.max(3, Math.round(prob * 30)) : 2;
            const y = 34 - barHeight;
            const isPeak = idx === peakIndex && maxBin > 0;
            return (
              <rect
                key={idx}
                x={4 + idx * 26}
                y={y}
                width="20"
                height={barHeight}
                rx="2.5"
                fill={isPeak ? accentColor : "#D4C5B3"}
              />
            );
          })}
        </svg>

        <div className="min-w-0 flex-1 text-right font-mono text-[11px] text-[#57534E] tabular-nums space-y-0.5">
          <div>
            {peakIndex >= 0
              ? `Peak bin ${peakIndex + 1}/5 · ${peakPct}%`
              : "No distribution"}
          </div>
          <div className="text-[10px] text-[#78716C] truncate">
            [{safeBins.map((p) => `${Math.round(p * 100)}%`).join(" · ")}]
          </div>
        </div>
      </div>
    </div>
  );
}

function JudgeInspectorDrawerPanel({
  onClose,
  byokKey,
  onSaveByokKey,
  onClearByokKey,
  language,
  activeSpeaker,
  liveLatency,
  prismGate = null,
  scorecard = null,
  candidateName = null,
  candidatePhone = null,
  roleTitle = null,
  telephonyConfig = EMPTY_TELEPHONY_CONFIG,
  onChangeTelephonyConfig,
  onClearTelephonyConfig,
}: Omit<JudgeInspectorDrawerProps, "open">) {
  const titleId = useId();
  const keyInputId = useId();
  const pstnIdInputId = useId();
  const pstnTokenInputId = useId();
  const pstnFromInputId = useId();
  const pstnWssInputId = useId();

  const [draftKey, setDraftKey] = useState(byokKey);
  const [revealed, setRevealed] = useState(false);
  const [keyStatusNote, setKeyStatusNote] = useState<string | null>(null);
  const [healthNonce, setHealthNonce] = useState(0);

  // Collapsible Section E — Outbound PSTN (BYOK · Preview), memory-only via parent state
  const [pstnExpanded, setPstnExpanded] = useState(false);
  const [pstnTokenRevealed, setPstnTokenRevealed] = useState(false);
  const [pstnBusyMode, setPstnBusyMode] = useState<"dry" | "live" | null>(null);
  const [pstnError, setPstnError] = useState<string | null>(null);
  const [pstnResult, setPstnResult] = useState<TelephonyDialResponse | null>(
    null,
  );
  const [xmlCopied, setXmlCopied] = useState(false);

  const trimmedActiveKey = byokKey.trim();
  const byokActive = trimmedActiveKey.length > 0;
  const healthRequestKey = `${trimmedActiveKey}::${healthNonce}`;

  const [healthState, setHealthState] = useState<HealthFetchState>({
    requestKey: "",
    data: null,
    error: null,
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    const currentKey = healthRequestKey;

    fetch("/api/health", {
      method: "GET",
      headers: buildAuthHeaders(byokKey),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Health check failed (HTTP ${res.status})`);
        }
        return (await res.json()) as HealthResponse;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setHealthState({ requestKey: currentKey, data, error: null });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setHealthState({
          requestKey: currentKey,
          data: null,
          error:
            err instanceof Error
              ? err.message
              : "Could not reach /api/health",
        });
      });

    return () => {
      controller.abort();
    };
  }, [byokKey, healthRequestKey]);

  const isLoadingHealth = healthState.requestKey !== healthRequestKey;
  const healthData = healthState.data;
  const healthError =
    healthState.requestKey === healthRequestKey ? healthState.error : null;

  const demoMaxTurns = healthData?.limits.demoMaxTurns ?? DEMO_MAX_TURNS;
  const byokMaxTurns = healthData?.limits.byokMaxTurns ?? BYOK_MAX_TURNS;

  const handleSaveKey = () => {
    const trimmed = draftKey.trim();
    if (!trimmed) return;
    onSaveByokKey(trimmed);
    setDraftKey(trimmed);
    setKeyStatusNote("Key active in tab memory.");
  };

  const handleClearKey = () => {
    setDraftKey("");
    setRevealed(false);
    onClearByokKey();
    setKeyStatusNote("Key cleared from tab memory.");
  };

  const normalizedCandidatePhone = (candidatePhone ?? "").trim();
  const hasValidCandidatePhone = isDialableCandidatePhone(
    normalizedCandidatePhone,
  );
  const hasValidFromNumber = isValidE164(telephonyConfig.fromNumber);
  const hasValidStreamUrl = isValidWssUrl(telephonyConfig.streamWssUrl);
  const hasPstnCredentials =
    telephonyConfig.accountId.trim().length > 0 &&
    telephonyConfig.authToken.trim().length > 0;
  const hasAnyPstnInput = Boolean(
    telephonyConfig.accountId.trim() ||
      telephonyConfig.authToken.trim() ||
      telephonyConfig.fromNumber.trim() ||
      telephonyConfig.streamWssUrl.trim(),
  );

  const canRunDryRun =
    pstnBusyMode === null &&
    hasValidCandidatePhone &&
    hasValidFromNumber &&
    hasValidStreamUrl;

  const canPlaceLiveCall =
    pstnBusyMode === null &&
    hasPstnCredentials &&
    hasValidCandidatePhone &&
    hasValidFromNumber &&
    hasValidStreamUrl;

  const updatePstnField = <K extends keyof TelephonyByokConfig>(
    key: K,
    value: TelephonyByokConfig[K],
  ) => {
    setPstnError(null);
    onChangeTelephonyConfig?.({
      ...telephonyConfig,
      [key]: value,
    });
  };

  const handleRunTelephonyDial = async (dryRun: boolean) => {
    if (pstnBusyMode !== null) return;
    setPstnBusyMode(dryRun ? "dry" : "live");
    setPstnError(null);
    setXmlCopied(false);

    try {
      const response = await telephonyDialApi({
        payload: {
          provider: telephonyConfig.provider,
          toNumber: normalizedCandidatePhone,
          fromNumber: telephonyConfig.fromNumber.trim(),
          candidateName: (candidateName ?? "").trim() || "Applicant",
          roleTitle: (roleTitle ?? "").trim() || "Open Role",
          streamWssUrl: telephonyConfig.streamWssUrl.trim(),
          dryRun,
        },
        accountId: telephonyConfig.accountId,
        authToken: telephonyConfig.authToken,
      });
      setPstnResult(response);
    } catch (err) {
      if (err instanceof ParakhApiError) {
        setPstnError(err.message);
      } else {
        setPstnError("Telephony request failed. Check parameters and retry.");
      }
    } finally {
      setPstnBusyMode(null);
    }
  };

  const handleClearPstn = () => {
    setPstnTokenRevealed(false);
    setPstnError(null);
    setPstnResult(null);
    setXmlCopied(false);
    onClearTelephonyConfig?.();
  };

  const handleCopyXml = async () => {
    if (!pstnResult?.answerXml) return;
    try {
      await navigator.clipboard.writeText(pstnResult.answerXml);
      setXmlCopied(true);
      window.setTimeout(() => setXmlCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  // Section B — Live 6-API Pipeline Latency Waterfall (strictly real measured ms only)
  const latencyStages = [
    {
      code: "DOC",
      service: "Sarvam Vision",
      ms: liveLatency?.docAiMs,
      color: "bg-[#8B5E3C]",
    },
    {
      code: "STT",
      service: "Saaras v4",
      ms: liveLatency?.saarasMs,
      color: "bg-[#B45309]",
    },
    {
      code: "PRISM",
      service: "Sarvam Prism",
      ms: liveLatency?.prismMs,
      color: "bg-[#C25934]",
    },
    {
      code: "105B",
      service: "Sarvam 105B",
      ms: liveLatency?.llmMs,
      color: "bg-[#1C1917]",
    },
    {
      code: "TTS",
      service: "Bulbul v4 Flash",
      ms: liveLatency?.bulbulMs,
      color: "bg-[#1F6E4A]",
    },
    {
      code: "TR",
      service: "Mayura v1",
      ms: liveLatency?.translateMs,
      color: "bg-[#57534E]",
    },
  ];

  const measuredStages = latencyStages.filter(
    (s): s is typeof s & { ms: number } =>
      typeof s.ms === "number" && Number.isFinite(s.ms) && s.ms > 0,
  );
  const totalMeasuredMs = measuredStages.reduce((sum, s) => sum + s.ms, 0);
  const maxMeasuredMs = measuredStages.reduce(
    (max, s) => (s.ms > max ? s.ms : max),
    0,
  );

  const promptTokens = liveLatency?.promptTokens;
  const cachedTokens = liveLatency?.cachedTokens ?? 0;
  const hasKvCacheStats =
    typeof promptTokens === "number" &&
    Number.isFinite(promptTokens) &&
    promptTokens > 0;
  const kvCachePct = hasKvCacheStats
    ? clampPct((cachedTokens / promptTokens) * 100)
    : null;

  const preset = LANGUAGE_PRESETS[language] ?? LANGUAGE_PRESETS.hinglish;
  const resolvedSpeakerId = activeSpeaker?.trim() || preset.speaker;
  const resolvedSpeakerLabel = preset.speakerLabel ?? preset.label;

  // Section D — Prism Calibrated Probability Distributions
  const probs = scorecard?.probabilities;
  const hasProbabilities = Boolean(
    probs &&
      (probs.roleFit?.length === 5 ||
        probs.communication?.length === 5 ||
        probs.appliedRound?.length === 5),
  );
  const allBinsZero =
    hasProbabilities &&
    probs !== undefined &&
    [...probs.roleFit, ...probs.communication, ...probs.appliedRound].every(
      (v) => !Number.isFinite(v) || v <= 0,
    );

  const modelRows = healthData
    ? [
        { key: "docAi", label: "DOC AI", value: healthData.models.docAi },
        { key: "stt", label: "STT", value: healthData.models.stt },
        { key: "decision", label: "DECISION", value: healthData.models.decision },
        { key: "llm", label: "LLM", value: healthData.models.llm },
        { key: "tts", label: "TTS", value: healthData.models.tts },
        ...(healthData.models.translate
          ? [
              {
                key: "translate",
                label: "TRANSLATE",
                value: healthData.models.translate,
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Accessible Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#1C1917]/30 backdrop-blur-[1px] transition-opacity duration-200 ease-out opacity-100 starting:opacity-0 motion-reduce:transition-none"
      />

      {/* Slide-Over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full max-w-md bg-white shadow-[var(--shadow-popover)] border-l border-[#E7DDD1] flex flex-col h-full overflow-x-hidden transition-all duration-200 ease-out translate-x-0 opacity-100 starting:translate-x-full starting:opacity-0 motion-reduce:transition-none"
      >
        {/* Drawer Header */}
        <header className="shrink-0 px-5 py-4 border-b border-[#E7DDD1] bg-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Activity
                className="w-4 h-4 text-[#C25934] shrink-0"
                aria-hidden="true"
              />
              <h2
                id={titleId}
                className="font-display text-lg font-bold tracking-[-0.02em] text-[#1C1917]"
              >
                AI Inspector & API Key
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
              Sarvam AI 6-API telemetry, Prism signals, and memory-only BYOK.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Inspector"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Telemetry Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5 bg-[#FAF6F0]/50">
          {/* SECTION A — Bring Your Own Sarvam API Key (Memory-Only) + Live /api/health */}
          <section
            aria-label="Sarvam API key and server health"
            className="rounded-xl bg-white border border-[#E7DDD1] p-4 shadow-[var(--shadow-card)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound
                  className="w-4 h-4 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Bring Your Own Sarvam API Key
                </h3>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums ${
                  byokActive
                    ? "bg-[#ECF6F0] border-[#B7DEC8] text-[#165237]"
                    : "bg-[#F3ECE3] border-[#E7DDD1] text-[#57534E]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    byokActive ? "bg-[#1F6E4A]" : "bg-[#78716C]"
                  }`}
                />
                <span>
                  {byokActive
                    ? `BYOK Active · ${byokMaxTurns} turns max`
                    : `Demo Server Key · ${demoMaxTurns} turns max`}
                </span>
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveKey();
              }}
              className="space-y-2.5"
            >
              <label htmlFor={keyInputId} className="sr-only">
                Sarvam API Key
              </label>
              <div className="relative flex items-center">
                <input
                  id={keyInputId}
                  type={revealed ? "text" : "password"}
                  value={draftKey}
                  onChange={(e) => {
                    setDraftKey(e.target.value);
                    setKeyStatusNote(null);
                  }}
                  placeholder="Paste your Sarvam API key (sk_...)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/50 focus:bg-white pl-3 pr-10 py-2.5 font-mono text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934] focus:ring-2 focus:ring-[#C25934]/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setRevealed((v) => !v)}
                  aria-label={revealed ? "Hide API key" : "Show API key"}
                  className="absolute right-2.5 p-1 rounded-md text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
                >
                  {revealed ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={!draftKey.trim()}
                  className="rounded-lg bg-[#C25934] hover:bg-[#A64726] disabled:bg-[#E7DDD1] disabled:text-[#78716C] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  Save Key
                </button>
                <button
                  type="button"
                  disabled={!byokActive && !draftKey}
                  onClick={handleClearKey}
                  className="rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  Clear Key
                </button>
                {keyStatusNote && (
                  <span className="text-xs font-medium text-[#165237]">
                    {keyStatusNote}
                  </span>
                )}
              </div>
            </form>

            <p className="text-xs text-[#57534E] leading-relaxed">
              Stored in browser tab memory only — never written to localStorage
              and cleared on refresh.
            </p>

            {/* Live GET /api/health & Model Inventory */}
            <div className="pt-3.5 border-t border-[#E7DDD1] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu
                    className="w-3.5 h-3.5 text-[#57534E] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#57534E]">
                    Server Health & Models
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isLoadingHealth ? (
                    <span className="font-mono text-[11px] text-[#78716C]">
                      Checking…
                    </span>
                  ) : healthData?.status === "ok" ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#165237]">
                      <CheckCircle2
                        className="w-3 h-3 text-[#1F6E4A]"
                        aria-hidden="true"
                      />
                      <span>/api/health ok</span>
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] text-[#9B2C2C]">
                      Unavailable
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setHealthNonce((n) => n + 1)}
                    aria-label="Refresh server health"
                    className="p-1 rounded-md text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingHealth ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {healthError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#F5C2C2] bg-[#FDF0F0] px-3 py-2 font-mono text-[11px] text-[#9B2C2C]"
                >
                  {healthError}
                </div>
              )}

              {healthData && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span
                      className={`rounded-md border px-2 py-0.5 ${
                        healthData.sarvamKeyConfigured
                          ? "bg-[#ECF6F0] border-[#B7DEC8] text-[#165237]"
                          : "bg-[#FEF7E7] border-[#F6DC9E] text-[#92400E]"
                      }`}
                    >
                      serverKey:{healthData.sarvamKeyConfigured ? "yes" : "no"}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 ${
                        healthData.byokProvided
                          ? "bg-[#FDF1EC] border-[#F2C7B6] text-[#9E4220]"
                          : "bg-[#F3ECE3] border-[#E7DDD1] text-[#57534E]"
                      }`}
                    >
                      byokHeader:{healthData.byokProvided ? "sent" : "none"}
                    </span>
                    <span className="rounded-md border border-[#E7DDD1] bg-[#FAF6F0] px-2 py-0.5 text-[#57534E] tabular-nums">
                      maxUpload:{formatUploadLimitMb(healthData.limits.maxUploadBytes)}
                    </span>
                  </div>

                  <dl className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 divide-y divide-[#E7DDD1] font-mono text-[11px]">
                    {modelRows.map((row) => {
                      const parenIdx = row.value.indexOf(" (");
                      const modelName =
                        parenIdx > 0 ? row.value.slice(0, parenIdx) : row.value;
                      const endpointNote =
                        parenIdx > 0 ? row.value.slice(parenIdx + 1) : null;
                      return (
                        <div
                          key={row.key}
                          className="px-3 py-2 flex items-start justify-between gap-3"
                        >
                          <dt className="text-[#78716C] shrink-0 pt-px">
                            {row.label}
                          </dt>
                          <dd className="text-right min-w-0 flex-1 flex flex-col items-end">
                            <span className="text-[#1C1917] break-words">
                              {modelName}
                            </span>
                            {endpointNote && (
                              <span className="text-[10px] text-[#78716C] break-words">
                                {endpointNote}
                              </span>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              )}
            </div>
          </section>

          {/* SECTION B — Live 6-API Pipeline Latency Waterfall */}
          <section
            aria-label="Live 6-API pipeline latency waterfall"
            className="rounded-xl bg-white border border-[#E7DDD1] p-4 shadow-[var(--shadow-card)] space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity
                  className="w-4 h-4 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  6-API Pipeline Latency
                </h3>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[#57534E]">
                {measuredStages.length}/6 measured
                {totalMeasuredMs > 0 ? ` · ${Math.round(totalMeasuredMs)} ms` : ""}
              </span>
            </div>

            {/* Proportional stacked bar (measured stages only) */}
            <div
              className="h-2 w-full rounded-full bg-[#F3ECE3] overflow-hidden flex gap-px"
              role="img"
              aria-label={
                totalMeasuredMs > 0
                  ? `Measured pipeline latency total ${Math.round(totalMeasuredMs)} milliseconds across ${measuredStages.length} stages`
                  : "No API pipeline stages measured yet"
              }
            >
              {totalMeasuredMs > 0 &&
                measuredStages.map((stage) => {
                  const pct = Math.max(
                    6,
                    Math.round((stage.ms / totalMeasuredMs) * 100),
                  );
                  return (
                    <span
                      key={stage.code}
                      title={`${stage.code} (${stage.service}): ${Math.round(stage.ms)} ms`}
                      className={`h-full ${stage.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
            </div>

            {/* 6 Real Stage Rows — Strictly "Not run yet" if unmeasured */}
            <dl className="space-y-2 font-mono">
              {latencyStages.map((stage) => {
                const isMeasured =
                  typeof stage.ms === "number" &&
                  Number.isFinite(stage.ms) &&
                  stage.ms > 0;
                const fillPct =
                  isMeasured && maxMeasuredMs > 0
                    ? Math.max(6, Math.round((stage.ms! / maxMeasuredMs) * 100))
                    : 0;

                return (
                  <div key={stage.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <dt className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-xs shrink-0 ${stage.color} ${
                            isMeasured ? "opacity-100" : "opacity-30"
                          }`}
                        />
                        <span className="font-medium text-[#1C1917]">
                          {stage.code}
                        </span>
                        <span className="text-[11px] text-[#78716C] truncate">
                          {stage.service}
                        </span>
                      </dt>
                      <dd
                        className={`tabular-nums shrink-0 text-[11px] ${
                          isMeasured
                            ? "font-medium text-[#1C1917]"
                            : "text-[#78716C]"
                        }`}
                      >
                        {isMeasured ? `${Math.round(stage.ms!)} ms` : "Not run yet"}
                      </dd>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[#F3ECE3] overflow-hidden">
                      {isMeasured && (
                        <div
                          className={`h-full rounded-full ${stage.color}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </dl>

            {/* 105B KV Cache % + Active Internal Bulbul Speaker */}
            <div className="pt-3 border-t border-[#E7DDD1] grid grid-cols-1 gap-2.5">
              <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 px-3 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#78716C]">
                    105B KV CACHE %
                  </div>
                  <div className="text-[11px] text-[#57534E] mt-0.5">
                    {hasKvCacheStats
                      ? `${cachedTokens.toLocaleString()} / ${promptTokens!.toLocaleString()} prompt tokens cached`
                      : "Prefix cache telemetry appears after 105B turn"}
                  </div>
                </div>
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 rounded-md border px-2 py-1 ${
                    kvCachePct !== null
                      ? "bg-[#ECF6F0] border-[#B7DEC8] text-[#165237] font-medium"
                      : "bg-white border-[#E7DDD1] text-[#78716C]"
                  }`}
                >
                  {kvCachePct !== null ? `${kvCachePct}%` : "Not run yet"}
                </span>
              </div>

              <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 px-3 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#78716C]">
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                    <span>Active Bulbul Speaker</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#57534E]">
                    {preset.ttsLanguageCode}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-[#1C1917]">
                    {resolvedSpeakerLabel}
                  </span>
                  <code className="font-mono text-[11px] rounded bg-white border border-[#E7DDD1] px-2 py-0.5 text-[#9E4220] break-all">
                    {resolvedSpeakerId}
                  </code>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION C — Live Sarvam Prism Gate Signals */}
          <section
            aria-label="Live Sarvam Prism gate signals"
            className="rounded-xl bg-white border border-[#E7DDD1] p-4 shadow-[var(--shadow-card)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="w-4 h-4 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Sarvam Prism Gate Signals
                </h3>
              </div>
              {prismGate && (
                <span
                  className={`font-mono text-[11px] rounded-full border px-2.5 py-0.5 ${
                    prismGate.stageRoute === "start_stage2"
                      ? "bg-[#FDF1EC] border-[#F2C7B6] text-[#9E4220]"
                      : prismGate.stageRoute === "wrap_up"
                        ? "bg-[#ECF6F0] border-[#B7DEC8] text-[#165237]"
                        : "bg-[#F3ECE3] border-[#E7DDD1] text-[#57534E]"
                  }`}
                >
                  {prismGate.stageRoute}
                </span>
              )}
            </div>

            {!prismGate ? (
              <div className="rounded-lg border border-dashed border-[#D4C5B3] bg-[#FAF6F0]/60 px-3.5 py-4 text-xs text-[#57534E] font-mono">
                Waiting for first call turn
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 p-2.5">
                    <div className="text-[10px] uppercase text-[#78716C]">
                      Ready
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#1C1917] tabular-nums">
                      {clampPct(prismGate.readyScore * 100)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 p-2.5">
                    <div className="text-[10px] uppercase text-[#78716C]">
                      Clarity
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#1C1917] tabular-nums">
                      {clampPct(prismGate.answerClarityPct)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 p-2.5">
                    <div className="text-[10px] uppercase text-[#78716C]">
                      Conf
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#1C1917] tabular-nums">
                      {clampPct(prismGate.confidence * 100)}%
                    </div>
                  </div>
                </div>

                {/* Guardrail Alert Chips */}
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  {prismGate.offTopic && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F6DC9E] bg-[#FEF7E7] px-2.5 py-0.5 text-[#92400E]">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>
                        offTopic ({clampPct(prismGate.offTopicScore * 100)}%)
                      </span>
                    </span>
                  )}

                  {prismGate.resumeContradiction && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F6DC9E] bg-[#FEF7E7] px-2.5 py-0.5 text-[#92400E]">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>
                        resumeContradiction
                        {typeof prismGate.resumeContradictionScore === "number"
                          ? ` (${clampPct(prismGate.resumeContradictionScore * 100)}%)`
                          : ""}
                      </span>
                    </span>
                  )}

                  {prismGate.promptInjection && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5C2C2] bg-[#FDF0F0] px-2.5 py-0.5 text-[#9B2C2C]">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>
                        promptInjection
                        {typeof prismGate.promptInjectionScore === "number"
                          ? ` (${clampPct(prismGate.promptInjectionScore * 100)}%)`
                          : ""}
                      </span>
                    </span>
                  )}

                  {!prismGate.offTopic &&
                    !prismGate.resumeContradiction &&
                    !prismGate.promptInjection && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#B7DEC8] bg-[#ECF6F0] px-2.5 py-0.5 text-[#165237]">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>Guardrails clear</span>
                      </span>
                    )}
                </div>

                {prismGate.routeProbabilities &&
                  Object.keys(prismGate.routeProbabilities).length > 0 && (
                    <div className="pt-2 border-t border-[#E7DDD1] flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-[#57534E] tabular-nums">
                      {Object.entries(prismGate.routeProbabilities).map(
                        ([route, prob]) => (
                          <span
                            key={route}
                            className="rounded bg-[#FAF6F0] border border-[#E7DDD1] px-2 py-0.5"
                          >
                            {route}: {clampPct(prob * 100)}%
                          </span>
                        ),
                      )}
                    </div>
                  )}
              </div>
            )}
          </section>

          {/* SECTION D — Prism Calibrated Confidence & 5-Bin Probability Histograms */}
          <section
            aria-label="Prism calibrated score distributions"
            className="rounded-xl bg-white border border-[#E7DDD1] p-4 shadow-[var(--shadow-card)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3
                  className="w-4 h-4 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Prism Calibrated Distributions
                </h3>
              </div>
              {scorecard && (
                <span className="font-mono text-[11px] text-[#57534E]">
                  {candidateName ? `${candidateName} · ` : ""}
                  {scorecard.verdict}
                </span>
              )}
            </div>

            {!scorecard || !hasProbabilities || !probs ? (
              <div className="rounded-lg border border-dashed border-[#D4C5B3] bg-[#FAF6F0]/60 px-3.5 py-4 text-xs text-[#57534E] font-mono">
                Complete a call to inspect calibrated score distributions
              </div>
            ) : allBinsZero && scorecard.shortCallGuardTriggered ? (
              <div className="rounded-lg border border-[#F6DC9E] bg-[#FEF7E7] px-3.5 py-3 text-xs text-[#92400E] leading-relaxed">
                Short-call guard triggered ({scorecard.candidateTurns ?? 0}/2
                answers) — complete a call to inspect calibrated score
                distributions.
              </div>
            ) : (
              <div className="space-y-2.5">
                <ProbabilityHistogram
                  label="Role Fit"
                  bins={probs.roleFit}
                  scorePct={scorecard.scores.roleFit}
                  confidence={scorecard.confidences?.roleFit}
                  accentColor="#C25934"
                />
                <ProbabilityHistogram
                  label="Communication"
                  bins={probs.communication}
                  scorePct={scorecard.scores.communication}
                  confidence={scorecard.confidences?.communication}
                  accentColor="#1F6E4A"
                />
                <ProbabilityHistogram
                  label="Applied Round"
                  bins={probs.appliedRound}
                  scorePct={scorecard.scores.appliedRound}
                  confidence={scorecard.confidences?.appliedRound}
                  accentColor="#1F6E4A"
                />
              </div>
            )}
          </section>

          {/* SECTION E — Outbound PSTN (BYOK · Preview, strictly memory-only) */}
          <section
            aria-label="Outbound PSTN BYOK Preview"
            className="rounded-xl bg-white border border-[#E7DDD1] shadow-[var(--shadow-card)] overflow-hidden"
          >
            <button
              type="button"
              aria-expanded={pstnExpanded}
              onClick={() => setPstnExpanded((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#FAF6F0]/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <PhoneCall
                  className="w-4 h-4 text-[#C25934] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#1C1917] truncate">
                  Outbound PSTN (BYOK · Preview)
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {hasPstnCredentials && (
                  <span className="inline-flex items-center rounded-full border border-[#B7DEC8] bg-[#ECF6F0] px-2 py-0.5 text-[10px] font-medium text-[#165237]">
                    In memory
                  </span>
                )}
                {pstnExpanded ? (
                  <ChevronDown
                    className="w-4 h-4 text-[#78716C]"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-4 h-4 text-[#78716C]"
                    aria-hidden="true"
                  />
                )}
              </div>
            </button>

            {pstnExpanded && (
              <div className="px-4 pb-4 pt-3 border-t border-[#E7DDD1] space-y-3.5">
                <p className="rounded-lg border border-[#F6DC9E] bg-[#FEF7E7] px-3 py-2 text-xs text-[#92400E] leading-relaxed">
                  BYOK preview — live PSTN audio requires an external WSS media
                  bridge; browser calls stay 100% serverless on Vercel.
                </p>

                {/* Target Candidate Summary */}
                <div className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0]/70 px-3 py-2 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#78716C]">Target applicant</span>
                    <span className="font-medium text-[#1C1917] truncate">
                      {candidateName || "None selected"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                    <span className="font-sans text-xs text-[#78716C]">
                      Phone
                    </span>
                    <span
                      className={
                        hasValidCandidatePhone
                          ? "text-[#1C1917]"
                          : "text-[#9B2C2C]"
                      }
                    >
                      {normalizedCandidatePhone || "Missing candidate phone"}
                    </span>
                  </div>
                </div>

                {/* Provider Toggle */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#57534E]">
                    Telephony Provider
                  </span>
                  <div
                    role="group"
                    aria-label="Telephony provider"
                    className="grid grid-cols-2 rounded-lg border border-[#D4C5B3] bg-[#FAF6F0] p-0.5"
                  >
                    {(["plivo", "twilio"] as readonly TelephonyProvider[]).map(
                      (prov) => {
                        const active = telephonyConfig.provider === prov;
                        return (
                          <button
                            key={prov}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updatePstnField("provider", prov)}
                            className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? "bg-white text-[#1C1917] shadow-xs"
                                : "text-[#57534E] hover:text-[#1C1917]"
                            }`}
                          >
                            {prov === "plivo" ? "Plivo" : "Twilio"}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* Credentials & Bridge Inputs (React state only) */}
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor={pstnIdInputId}
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      {telephonyConfig.provider === "plivo"
                        ? "Auth ID (Plivo)"
                        : "Account SID (Twilio)"}
                    </label>
                    <input
                      id={pstnIdInputId}
                      type="text"
                      value={telephonyConfig.accountId}
                      onChange={(e) =>
                        updatePstnField("accountId", e.target.value)
                      }
                      placeholder={
                        telephonyConfig.provider === "plivo"
                          ? "MAXXXXXXXXXXXXXXXXXX"
                          : "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                      }
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white px-3 py-2 font-mono text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={pstnTokenInputId}
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Auth Token
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id={pstnTokenInputId}
                        type={pstnTokenRevealed ? "text" : "password"}
                        value={telephonyConfig.authToken}
                        onChange={(e) =>
                          updatePstnField("authToken", e.target.value)
                        }
                        placeholder="Tab-memory only (not saved to storage)"
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white pl-3 pr-9 py-2 font-mono text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934]"
                      />
                      <button
                        type="button"
                        onClick={() => setPstnTokenRevealed((v) => !v)}
                        aria-label={
                          pstnTokenRevealed
                            ? "Hide Auth Token"
                            : "Show Auth Token"
                        }
                        className="absolute right-2 p-1 rounded-md text-[#78716C] hover:text-[#1C1917] transition-colors cursor-pointer"
                      >
                        {pstnTokenRevealed ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={pstnFromInputId}
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Caller ID (E.164)
                    </label>
                    <input
                      id={pstnFromInputId}
                      type="text"
                      value={telephonyConfig.fromNumber}
                      onChange={(e) =>
                        updatePstnField("fromNumber", e.target.value)
                      }
                      placeholder="+918045678900"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white px-3 py-2 font-mono text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={pstnWssInputId}
                      className="block text-xs font-medium text-[#57534E]"
                    >
                      Media Bridge WSS URL (wss://...)
                    </label>
                    <input
                      id={pstnWssInputId}
                      type="url"
                      value={telephonyConfig.streamWssUrl}
                      onChange={(e) =>
                        updatePstnField("streamWssUrl", e.target.value)
                      }
                      placeholder="wss://bridge.example.com/parakh-stream"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-lg border border-[#D4C5B3] bg-[#FAF6F0]/40 focus:bg-white px-3 py-2 font-mono text-xs text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#C25934]"
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={!canRunDryRun}
                    onClick={() => {
                      void handleRunTelephonyDial(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C25934] hover:bg-[#A64726] disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    {pstnBusyMode === "dry" && (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>Validate &amp; Preview XML (Dry Run)</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canPlaceLiveCall}
                      title={
                        !canPlaceLiveCall
                          ? "Enter Auth ID, Auth Token, E.164 Caller ID, wss:// Media Bridge URL, and select an applicant with a phone number"
                          : "Place live BYOK outbound call via your own telephony account"
                      }
                      onClick={() => {
                        void handleRunTelephonyDial(false);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4C5B3] bg-white hover:bg-[#F3ECE3] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-2 text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
                    >
                      {pstnBusyMode === "live" && (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>Place BYOK Call</span>
                    </button>

                    {hasAnyPstnInput && (
                      <button
                        type="button"
                        onClick={handleClearPstn}
                        className="rounded-lg border border-[#E7DDD1] bg-[#FAF6F0] hover:bg-[#F3ECE3] px-3 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {!hasValidFromNumber || !hasValidStreamUrl || !hasValidCandidatePhone ? (
                  <p className="text-[11px] text-[#78716C] leading-relaxed">
                    Dry run needs a valid E.164 Caller ID (
                    <span className="font-mono text-[#57534E]">+...</span>), a{" "}
                    <span className="font-mono text-[#57534E]">wss://</span>{" "}
                    bridge URL, and a candidate phone number (₹0 spend, no
                    credentials required). Live dialing also requires your Auth
                    ID and Auth Token.
                  </p>
                ) : null}

                {pstnError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#F5C2C2] bg-[#FDF0F0] px-3 py-2 text-xs text-[#9B2C2C] leading-relaxed break-words"
                  >
                    {pstnError}
                  </div>
                )}

                {pstnResult && (
                  <div className="rounded-lg border border-[#B7DEC8] bg-[#ECF6F0]/60 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#165237]">
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-[#1F6E4A] shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {pstnResult.dryRun
                            ? `Dry run valid (${pstnResult.provider}) · ₹0`
                            : `Call ${pstnResult.status}`}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyXml();
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#B7DEC8] bg-white px-2 py-1 text-[11px] font-medium text-[#165237] hover:bg-[#ECF6F0] transition-colors cursor-pointer"
                      >
                        {xmlCopied ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Copy XML</span>
                          </>
                        )}
                      </button>
                    </div>

                    {pstnResult.callId && (
                      <div className="font-mono text-[11px] text-[#165237] break-all">
                        callId: {pstnResult.callId}
                      </div>
                    )}

                    <div className="font-mono text-[10.5px] text-[#57534E] break-all">
                      stream: {pstnResult.streamUrlRedacted}
                    </div>

                    <pre className="max-h-48 overflow-auto rounded-md border border-[#E7DDD1] bg-white p-2.5 font-mono text-[10.5px] leading-relaxed text-[#1C1917] whitespace-pre">
                      {pstnResult.answerXml}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Drawer Footer */}
        <footer className="shrink-0 px-5 py-3.5 border-t border-[#E7DDD1] bg-white flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-[#78716C]">
            Recruiter / Judge only
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D4C5B3] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F3ECE3] transition-colors cursor-pointer"
          >
            Close
          </button>
        </footer>
      </aside>
    </div>
  );
}

export function JudgeInspectorDrawer({
  open,
  ...rest
}: JudgeInspectorDrawerProps) {
  if (!open) return null;
  return <JudgeInspectorDrawerPanel {...rest} />;
}
