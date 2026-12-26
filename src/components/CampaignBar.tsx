"use client";

import { Plus, RotateCcw, Trash2 } from "lucide-react";
import type { CampaignKpis, CampaignRecord } from "@/lib/client/campaigns";

export type StudioViewMode = "recruiter" | "candidate";

export interface CampaignBarProps {
  campaigns: CampaignRecord[];
  activeCampaignId: string;
  kpis: CampaignKpis;
  viewMode: StudioViewMode;
  onSelectCampaign: (campaignId: string) => void;
  onCreateCampaign: () => void;
  onRestoreSampleCampaign: () => void;
  onDeleteCampaign: (campaignId: string) => void;
  onViewModeChange: (mode: StudioViewMode) => void;
}

export function CampaignBar({
  campaigns,
  activeCampaignId,
  kpis,
  viewMode,
  onSelectCampaign,
  onCreateCampaign,
  onRestoreSampleCampaign,
  onDeleteCampaign,
  onViewModeChange,
}: CampaignBarProps) {
  const hasSampleCampaign = campaigns.some((c) => c.isSample);

  return (
    <div className="shrink-0 border-b border-[#E6E1D8] bg-[#FAF8F5]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-1.5">
        {/* Left: Multi-Role Campaign Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 w-full sm:w-auto">
          <label
            htmlFor="parakh-campaign-select"
            className="hidden sm:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954] shrink-0"
          >
            CAMPAIGN
          </label>

          <select
            id="parakh-campaign-select"
            aria-label="Active campaign"
            value={activeCampaignId}
            onChange={(e) => onSelectCampaign(e.target.value)}
            className="flex-1 min-w-0 sm:flex-none sm:max-w-[220px] xl:max-w-[260px] truncate rounded-[4px] border border-[#E6E1D8] bg-[#FFFFFF] px-2 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413] transition-colors duration-150 cursor-pointer"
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
              title="Restore 0-credit CloudBreeze sample campaign"
              aria-label="Restore 0-credit sample campaign"
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#E6E1D8] bg-transparent px-2 py-1 text-[11px] font-medium text-[#B84700] hover:border-[#141413] transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Sample (0 cr)</span>
            </button>
          )}

          {campaigns.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteCampaign(activeCampaignId)}
              aria-label="Delete active campaign"
              title="Delete active campaign"
              className="p-1 text-[#5C5954] hover:text-[#A61B1B] transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Center (Desktop lg+): Compact 5-Metric Editorial KPI Strip */}
        <dl
          aria-label="Campaign queue metrics"
          className="hidden lg:flex items-center gap-x-3 font-mono tabular-nums text-[10px] tracking-[0.06em] shrink-0"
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
          <div className="inline-flex items-baseline gap-1">
            <dt className="text-[#5C5954]">RETRY</dt>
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
            <span>
              <strong
                className={`font-medium ${
                  kpis.retry > 0 ? "text-[#B84700]" : "text-[#141413]"
                }`}
              >
                {String(kpis.retry).padStart(2, "0")}
              </strong>{" "}
              RTY
            </span>
          </div>

          <div
            role="group"
            aria-label="Workspace view mode"
            className="inline-flex items-center border border-[#E6E1D8] rounded-[4px] bg-[#FFFFFF] overflow-hidden divide-x divide-[#E6E1D8] shrink-0"
          >
            <button
              type="button"
              aria-pressed={viewMode === "recruiter"}
              onClick={() => onViewModeChange("recruiter")}
              className={`px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors duration-150 cursor-pointer ${
                viewMode === "recruiter"
                  ? "bg-[#141413] text-[#FAF8F5] font-medium"
                  : "text-[#5C5954] hover:text-[#141413]"
              }`}
            >
              Recruiter
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "candidate"}
              onClick={() => onViewModeChange("candidate")}
              className={`px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors duration-150 cursor-pointer ${
                viewMode === "candidate"
                  ? "bg-[#141413] text-[#FAF8F5] font-medium"
                  : "text-[#5C5954] hover:text-[#141413]"
              }`}
            >
              Candidate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
