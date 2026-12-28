import { getRetryReason, isRetryCandidate } from "@/lib/client/campaigns";
import { isCallScoreMissing } from "@/lib/policy";
import type { CallScoreKey, CandidateRecord } from "@/lib/types";

const E164_PHONE_RE = /^\+\d{8,15}$/;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * OWASP formula-safe CSV cell serializer.
 * Prevents spreadsheet formula injection (=, +, -, @, tab, CR) and quotes safely,
 * while exempting valid E.164 phone numbers (+ followed by 8-15 digits).
 */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const cleaned = str.replace(/\r?\n/g, " ").trim();
  const safe =
    !E164_PHONE_RE.test(cleaned) && FORMULA_PREFIX_RE.test(cleaned)
      ? `'${cleaned}`
      : cleaned;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Blank when there is no reading, so a spreadsheet never averages in a false 0. */
function callScoreCell(candidate: CandidateRecord, key: CallScoreKey): number | "" {
  const { scorecard } = candidate;
  if (!scorecard || isCallScoreMissing(scorecard, key)) return "";
  return Math.round(scorecard.scores[key]);
}

function toCsvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(escapeCsvCell).join(",");
}

export function buildResultsCsv(
  campaignName: string,
  roleTitle: string,
  candidates: CandidateRecord[],
): string {
  const header = [
    "campaign",
    "role",
    "candidate_name",
    "phone",
    "file_name",
    "status",
    "verdict",
    "role_fit_pct",
    "communication_pct",
    "applied_round_pct",
    "policy_match_pct",
    "verified_flags",
    "unknown_flags",
    "gap_flags",
    "probe_questions",
    "policy_reasons",
    "verbatim_quotes",
  ];

  const rows = candidates.map((c) => {
    const trueFlags = c.flags
      .filter((f) => f.status === "true")
      .map((f) => f.label)
      .join(" | ");
    const unknownFlags = c.flags
      .filter((f) => f.status === "unknown")
      .map((f) => f.label)
      .join(" | ");
    const falseFlags = c.flags
      .filter((f) => f.status === "false")
      .map((f) => f.label)
      .join(" | ");

    return toCsvRow([
      campaignName,
      roleTitle,
      c.name,
      c.phone,
      c.fileName,
      c.status,
      c.scorecard?.verdict ?? "UNSCREENED",
      callScoreCell(c, "roleFit"),
      callScoreCell(c, "communication"),
      callScoreCell(c, "appliedRound"),
      c.scorecard ? Math.round(c.scorecard.scores.policyMatch) : "",
      trueFlags,
      unknownFlags,
      falseFlags,
      c.probeQuestions.join(" | "),
      c.scorecard?.policyReasons?.join(" | ") ?? "",
      c.scorecard?.quotes?.join(" | ") ?? "",
    ]);
  });

  return [toCsvRow(header), ...rows].join("\r\n");
}

export function buildRetryCampaignCsv(
  campaignName: string,
  roleTitle: string,
  candidates: CandidateRecord[],
): string {
  const header = [
    "campaign",
    "role",
    "candidate_name",
    "phone",
    "file_name",
    "status",
    "retry_reason",
    "unknown_flags",
    "probe_questions",
  ];

  const retryRows = candidates.filter(isRetryCandidate).map((c) => {
    const unknownFlags = c.flags
      .filter((f) => f.status === "unknown")
      .map((f) => f.label)
      .join(" | ");

    return toCsvRow([
      campaignName,
      roleTitle,
      c.name,
      c.phone,
      c.fileName,
      c.status,
      getRetryReason(c),
      unknownFlags,
      c.probeQuestions.join(" | "),
    ]);
  });

  return [toCsvRow(header), ...retryRows].join("\r\n");
}

export function slugifyFileName(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "parakh"
  );
}

export function triggerCsvDownload(fileName: string, csvContent: string): void {
  if (typeof window === "undefined") return;
  // UTF-8 BOM ensures Indic scripts (Devanagari/Tamil/Kannada) render cleanly in Excel
  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
