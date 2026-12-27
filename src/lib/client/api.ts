import {
  BYOK_HEADER,
  MAX_UPLOAD_BYTES,
  type ApiErrorCode,
  type ApiErrorResponse,
  type CompileJdResponse,
  type CompiledJD,
  type LanguageMode,
  type ParseResumeResponse,
  type ScorecardRequest,
  type ScorecardResponse,
  type TranslateRequest,
  type TranslateResponse,
  type VoiceTurnResponse,
  type VoiceTurnSessionState,
  type VoiceTurnStartRequest,
  type VoiceTurnTextRequest,
} from "@/lib/types";

export class ParakhApiError extends Error {
  status: number;
  code: ApiErrorCode;
  retryAfterSec?: number;
  canUseByok?: boolean;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    retryAfterSec?: number;
    canUseByok?: boolean;
  }) {
    super(params.message);
    this.name = "ParakhApiError";
    this.status = params.status;
    this.code = params.code;
    this.retryAfterSec = params.retryAfterSec;
    this.canUseByok = params.canUseByok;
  }
}

export function buildAuthHeaders(byokKey: string): Record<string, string> {
  const trimmed = byokKey.trim();
  if (!trimmed) return {};
  return { [BYOK_HEADER]: trimmed };
}

export async function parseApiError(response: Response): Promise<ParakhApiError> {
  try {
    const json = (await response.json()) as Partial<ApiErrorResponse>;
    if (json?.error?.code && json?.error?.message) {
      return new ParakhApiError({
        status: response.status,
        code: json.error.code,
        message: json.error.message,
        retryAfterSec: json.error.retryAfterSec,
        canUseByok: json.error.canUseByok,
      });
    }
  } catch {
    // Non-JSON upstream error
  }

  return new ParakhApiError({
    status: response.status,
    code: response.status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR",
    message: `Request failed with status ${response.status}. Please retry.`,
    canUseByok: response.status === 429 || response.status === 401,
  });
}

export async function compileJdApi(
  jdText: string,
  byokKey: string,
): Promise<CompileJdResponse> {
  const res = await fetch("/api/compile-jd", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(byokKey),
    },
    body: JSON.stringify({ jdText }),
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as CompileJdResponse;
}

export async function parseResumeApi(params: {
  file: File;
  compiledJd: CompiledJD;
  language: LanguageMode;
  byokKey: string;
}): Promise<ParseResumeResponse> {
  if (params.file.size === 0) {
    throw new ParakhApiError({
      status: 400,
      code: "BAD_REQUEST",
      message: `"${params.file.name}" is empty.`,
    });
  }
  if (params.file.size > MAX_UPLOAD_BYTES) {
    const mb = (params.file.size / (1024 * 1024)).toFixed(1);
    throw new ParakhApiError({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: `"${params.file.name}" is ${mb} MB — maximum allowed size is 4 MB.`,
    });
  }

  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("compiledJd", JSON.stringify(params.compiledJd));
  formData.append("language", params.language);

  const res = await fetch("/api/parse-resume", {
    method: "POST",
    headers: buildAuthHeaders(params.byokKey),
    body: formData,
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as ParseResumeResponse;
}

export async function voiceTurnStartApi(
  state: VoiceTurnSessionState,
  byokKey: string,
): Promise<VoiceTurnResponse> {
  const payload: VoiceTurnStartRequest = {
    mode: "start",
    state,
  };

  const res = await fetch("/api/voice-turn", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(byokKey),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as VoiceTurnResponse;
}

export async function voiceTurnAudioApi(params: {
  audioBlob: Blob;
  fileName: string;
  state: VoiceTurnSessionState;
  byokKey: string;
}): Promise<VoiceTurnResponse> {
  if (params.audioBlob.size > MAX_UPLOAD_BYTES) {
    const mb = (params.audioBlob.size / (1024 * 1024)).toFixed(1);
    throw new ParakhApiError({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: `Audio clip is ${mb} MB — maximum allowed size is 4 MB. Keep turns under 25 seconds.`,
    });
  }

  const formData = new FormData();
  formData.append("mode", "turn");
  formData.append("state", JSON.stringify(params.state));
  formData.append("audio", params.audioBlob, params.fileName);

  const res = await fetch("/api/voice-turn", {
    method: "POST",
    headers: buildAuthHeaders(params.byokKey),
    body: formData,
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as VoiceTurnResponse;
}

export async function voiceTurnTextApi(params: {
  candidateText: string;
  state: VoiceTurnSessionState;
  byokKey: string;
}): Promise<VoiceTurnResponse> {
  const payload: VoiceTurnTextRequest = {
    mode: "turn",
    state: params.state,
    candidateText: params.candidateText,
  };

  const res = await fetch("/api/voice-turn", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(params.byokKey),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as VoiceTurnResponse;
}

export async function scorecardApi(
  payload: ScorecardRequest,
  byokKey: string,
): Promise<ScorecardResponse> {
  const res = await fetch("/api/scorecard", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(byokKey),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  return (await res.json()) as ScorecardResponse;
}

const CLIENT_TRANSLATE_CACHE_LIMIT = 64;
const clientTranslateCache = new Map<string, TranslateResponse>();

export async function translateTextApi(
  payload: TranslateRequest,
  byokKey: string,
): Promise<TranslateResponse> {
  const trimmedKey = byokKey.trim();
  const cacheKey = `${trimmedKey ? "byok" : "server"}|${payload.model ?? "mayura:v1"}|${payload.sourceLanguage ?? "auto"}|${payload.targetLanguage}|${payload.mode ?? "modern-colloquial"}|${payload.text}`;

  if (!trimmedKey) {
    const cached = clientTranslateCache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  const res = await fetch("/api/translate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(byokKey),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }
  const data = (await res.json()) as TranslateResponse;

  if (!trimmedKey) {
    if (clientTranslateCache.size >= CLIENT_TRANSLATE_CACHE_LIMIT) {
      const oldestKey = clientTranslateCache.keys().next().value;
      if (oldestKey !== undefined) clientTranslateCache.delete(oldestKey);
    }
    clientTranslateCache.set(cacheKey, data);
  }

  return data;
}
