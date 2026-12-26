"use client";

import { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import type { CampaignKpis, CampaignRecord } from "@/lib/client/campaigns";

export type StudioViewMode = "recruiter" | "candidate";

export interface CampaignBarProps {
  campaigns: CampaignRecord[];
  activeCampaignId: string;
  kpis: CampaignKpis;
  viewMode: StudioViewMode;
  activeRoleTitle?: string;
  onSelectCampaign: (campaignId: string) => void;
  onCreateCampaign: () => void;
  onRestoreSampleCampaign: () => void;
  onDeleteCampaign: (campaignId: string) => void;
  onViewModeChange: (mode: StudioViewMode) => void;
}

const FOLLOW_UP_TOOLTIP =
  "Unscreened candidates + Hold / short-call screens included in Retry CSV";

export function CampaignBar({
  campaigns,
  activeCampaignId,
  kpis,
  viewMode,
  activeRoleTitle,
  onSelectCampaign,
  onCreateCampaign,
  onRestoreSampleCampaign,
  onDeleteCampaign,
  onViewModeChange,
}: CampaignBarProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const isConfirmingDelete = confirmDeleteId === activeCampaignId;
  const hasSampleCampaign = campaigns.some((c) => c.isSample);

  if (viewMode === "candidate") {
    const activeCampaign = campaigns.find((c) => c.id === activeCampaignId);
    const roleLabel = activeRoleTitle || activeCampaign?.name || "Open Role";

    return (
      <div className="shrink-0 border-b border-[#E6E1D8] bg-[#FAF8F5]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="font-mono text-[9.5px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.14em] uppercase text-[#5C5954] shrink-0">
              CANDIDATE SELF-SCREEN
            </span>
            <span className="text-[#D6CFC2] shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-[#141413] truncate">
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onViewModeChange("recruiter")}
            className="rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] font-medium text-[#141413] hover:border-[#141413] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exit to Recruiter Studio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="shrink-0 border-b border-[#E6E1D8] bg-[#FAF8F5]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-2.5 xl:gap-x-4 gap-y-1.5">
        {/* Left: Multi-Role Campaign Switcher */}
        <div className="flex items-center gap-1.5 xl:gap-2 min-w-0 w-full sm:w-auto">
          <label
            htmlFor="parakh-campaign-select"
            className="hidden xl:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954] shrink-0"
          >
            CAMPAIGN
          </label>

          <select
            id="parakh-campaign-select"
            aria-label="Active campaign"
            value={activeCampaignId}
            onChange={(e) => onSelectCampaign(e.target.value)}
            className="flex-1 min-w-0 sm:flex-none sm:max-w-[220px] lg:max-w-[180px] xl:max-w-[260px] 2xl:max-w-[280px] truncate rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413] transition-colors duration-150 cursor-pointer"
          >
            {campaigns.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onCreateCampaign}
            title="Start a new custom role campaign"
            className="inline-flex items-center gap-1 rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#141413] hover:border-[#141413] transition-colors duration-150 shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3 stroke-[#E85D04]" aria-hidden="true" />
            <span>New</span>
          </button>

          {!hasSampleCampaign && (
            <button
              type="button"
              onClick={onRestoreSampleCampaign}
              title="Restore CloudBreeze sample campaign (0 API credits)"
              aria-label="Restore sample campaign"
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#E6E1D8] bg-transparent px-2 py-1 text-[11px] font-medium text-[#B84700] hover:border-[#141413] transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span className="hidden xl:inline">Sample</span>
            </button>
          )}

          {campaigns.length > 1 &&
            (isConfirmingDelete ? (
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="font-mono text-[10px] text-[#A61B1B]">
                  Delete?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCampaign(activeCampaignId);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-[3px] border border-[#F6C8C8] bg-[#FDECEC] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#A61B1B] hover:border-[#A61B1B] transition-colors duration-150 cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-[3px] border border-[#E6E1D8] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] text-[#5C5954] hover:border-[#141413] hover:text-[#141413] transition-colors duration-150 cursor-pointer"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeCampaignId)}
                aria-label="Delete active campaign"
                title="Delete active campaign"
                className="p-1 text-[#5C5954] hover:text-[#A61B1B] transition-colors duration-150 shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ))}
        </div>

        {/* Center (Desktop lg+): Compact 5-Metric Editorial KPI Strip */}
        <dl
          aria-label="Campaign queue metrics"
          className="hidden lg:flex items-center gap-x-2 xl:gap-x-3 font-mono tabular-nums text-[9.5px] xl:text-[10px] tracking-[0.04em] xl:tracking-[0.06em] shrink-0"
        >
          <div className="inline-flex items-baseline gap-1">
            <dt className="text-[#5C5954]">TOTAL</dt>
            <dd className="font-medium text-[#141413]">
              {String(kpis.total).padStart(2, "0")}
            </dd>
          </div>
          <span className="text-[#D6CFC2]" aria-hidden="true">
            ·
          </span>
          <div className="inline-flex items-baseline gap-1">
            <dt className="text-[#5C5954]">READY</dt>
            <dd className="font-medium text-[#141413]">
              {String(kpis.ready).padStart(2, "0")}
            </dd>
          </div>
          <span className="text-[#D6CFC2]" aria-hidden="true">
            ·
          </span>
          <div className="inline-flex items-baseline gap-1">
            <dt className="text-[#5C5954]">SCREENED</dt>
            <dd className="font-medium text-[#141413]">
              {String(kpis.screened).padStart(2, "0")}
            </dd>
          </div>
          <span className="text-[#D6CFC2]" aria-hidden="true">
            ·
          </span>
          <div className="inline-flex items-baseline gap-1">
            <dt className="text-[#5C5954]">SHORTLIST</dt>
            <dd
              className={`font-medium ${
                kpis.shortlisted > 0 ? "text-[#17663A]" : "text-[#141413]"
              }`}
            >
              {String(kpis.shortlisted).padStart(2, "0")}
            </dd>
          </div>
          <span className="text-[#D6CFC2]" aria-hidden="true">
            ·
          </span>
          <div
            title={FOLLOW_UP_TOOLTIP}
            className="inline-flex items-baseline gap-1"
          >
            <dt className="text-[#5C5954]">FOLLOW-UP</dt>
            <dd
              className={`font-medium ${
                kpis.retry > 0 ? "text-[#B84700]" : "text-[#141413]"
              }`}
            >
              {String(kpis.retry).padStart(2, "0")}
            </dd>
          </div>
        </dl>

        {/* Right (+ Mobile Compact Metrics): Recruiter vs Candidate View Toggle */}
        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          <div
            aria-label="Campaign queue summary"
            className="sm:hidden flex items-center gap-1.5 font-mono tabular-nums text-[10px] tracking-[0.04em] text-[#5C5954] min-w-0 truncate"
          >
            <span>
              <strong className="font-medium text-[#141413]">
                {String(kpis.total).padStart(2, "0")}
              </strong>{" "}
              TOT
            </span>
            <span className="text-[#D6CFC2]" aria-hidden="true">
              ·
            </span>
            <span>
              <strong
                className={`font-medium ${
                  kpis.shortlisted > 0 ? "text-[#17663A]" : "text-[#141413]"
                }`}
              >
                {String(kpis.shortlisted).padStart(2, "0")}
              </strong>{" "}
              SL
            </span>
            <span className="text-[#D6CFC2]" aria-hidden="true">
              ·
            </span>
            <span title={FOLLOW_UP_TOOLTIP}>
              <strong
                className={`font-medium ${
                  kpis.retry > 0 ? "text-[#B84700]" : "text-[#141413]"
                }`}
              >
                {String(kpis.retry).padStart(2, "0")}
              </strong>{" "}
              FUP
            </span>
          </div>

          <div
            role="group"
            aria-label="Workspace view mode"
            className="inline-flex items-center border border-[#E6E1D8] rounded-[4px] bg-[#FFFFFF] overflow-hidden divide-x divide-[#E6E1D8] shrink-0"
          >
            <button
              type="button"
              aria-pressed
              onClick={() => onViewModeChange("recruiter")}
              className="px-2 xl:px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors duration-150 cursor-pointer bg-[#141413] text-[#FAF8F5] font-medium"
            >
              Recruiter
            </button>
            <button
              type="button"
              aria-pressed={false}
              onClick={() => onViewModeChange("candidate")}
              className="px-2 xl:px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors duration-150 cursor-pointer text-[#5C5954] hover:text-[#141413]"
            >
              Candidate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
