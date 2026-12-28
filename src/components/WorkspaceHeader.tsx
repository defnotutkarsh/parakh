"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  FileText,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  isRetryCandidate,
  type CampaignRecord,
} from "@/lib/client/campaigns";
import {
  buildResultsCsv,
  buildRetryCampaignCsv,
  slugifyFileName,
  triggerCsvDownload,
} from "@/lib/client/csv";
import type { LanguageMode } from "@/lib/types";
import { LanguagePicker } from "@/components/LanguagePicker";

export interface WorkspaceHeaderProps {
  campaigns: CampaignRecord[];
  activeCampaign: CampaignRecord;
  byokActive: boolean;
  isCallActive?: boolean;
  inspectorOpen?: boolean;
  onReturnHome: () => void;
  onSelectCampaign: (campaignId: string) => void;
  onCreateCampaign: () => void;
  onRestoreSampleCampaign: () => void;
  onDeleteCampaign: (campaignId: string) => void;
  onOpenRoleBrief: () => void;
  onLanguageChange: (language: LanguageMode) => void;
  onOpenInspector: () => void;
}

export function WorkspaceHeader({
  campaigns,
  activeCampaign,
  byokActive,
  isCallActive = false,
  inspectorOpen = false,
  onReturnHome,
  onSelectCampaign,
  onCreateCampaign,
  onRestoreSampleCampaign,
  onDeleteCampaign,
  onOpenRoleBrief,
  onLanguageChange,
  onOpenInspector,
}: WorkspaceHeaderProps) {
  const [openMenu, setOpenMenu] = useState<
    "campaign" | "export" | "homeConfirm" | null
  >(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);

  const hasSampleCampaign = campaigns.some((c) => c.isSample);
  const criteriaCount = activeCampaign.compiledJd?.criteria.length ?? 0;
  const totalCandidates = activeCampaign.candidates.length;
  const followUpCount = activeCampaign.candidates.filter(isRetryCandidate).length;
  const roleTitle = activeCampaign.compiledJd?.roleTitle || activeCampaign.name;

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && headerRef.current?.contains(target)) {
        return;
      }
      setOpenMenu(null);
      setConfirmingDelete(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setConfirmingDelete(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const handleLogoClick = () => {
    if (isCallActive) {
      setConfirmingDelete(false);
      setOpenMenu((prev) => (prev === "homeConfirm" ? null : "homeConfirm"));
      return;
    }
    setOpenMenu(null);
    onReturnHome();
  };

  const handleExportHiringReport = () => {
    if (totalCandidates === 0) return;
    const csv = buildResultsCsv(
      activeCampaign.name,
      roleTitle,
      activeCampaign.candidates,
    );
    triggerCsvDownload(
      `${slugifyFileName(activeCampaign.name)}-hiring-report.csv`,
      csv,
    );
    setOpenMenu(null);
  };

  const handleExportFollowUpList = () => {
    if (followUpCount === 0) return;
    const csv = buildRetryCampaignCsv(
      activeCampaign.name,
      roleTitle,
      activeCampaign.candidates,
    );
    triggerCsvDownload(
      `${slugifyFileName(activeCampaign.name)}-follow-up-list.csv`,
      csv,
    );
    setOpenMenu(null);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 shrink-0 bg-white border-b border-line"
    >
      <div className="h-14 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Brand Mark + Campaign Switcher + Role Brief */}
        <div className="flex flex-1 items-center gap-1.5 sm:gap-2.5 min-w-0">
          {/* Brand Logo */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={handleLogoClick}
              aria-label="Parakh home"
              className="inline-flex items-center gap-2 rounded-lg p-1 sm:py-1 sm:pl-0 sm:pr-1.5 text-left hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 transition-opacity cursor-pointer"
            >
              <svg
                viewBox="0 0 32 32"
                width="24"
                height="24"
                aria-hidden="true"
                className="w-6 h-6 shrink-0"
              >
                <rect width="32" height="32" rx="8" fill="#C25934" />
                <path
                  d="M8.5 16v0M12.25 11.5v9M16 8.5v15M19.75 11.5v9M23.5 14v4"
                  stroke="#FAF6F0"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
              </svg>
              <span className="hidden sm:inline-flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="font-display text-[17px] sm:text-[18px] font-bold tracking-[-0.02em] text-ink">
                  Parakh
                </span>
                <span className="text-xs font-medium text-brand-text tracking-normal leading-relaxed">
                  परख
                </span>
              </span>
            </button>

            {openMenu === "homeConfirm" && (
              <div
                role="dialog"
                aria-label="Leave active voice call?"
                className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-line bg-white p-3.5 shadow-[var(--shadow-popover)] z-50 space-y-3"
              >
                <p className="text-xs text-ink leading-relaxed">
                  A voice screen is currently in progress. Stop the call and
                  return to the home screen?
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle transition-colors cursor-pointer"
                  >
                    Stay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onReturnHome();
                    }}
                    className="rounded-lg bg-danger px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-danger-hover transition-colors cursor-pointer"
                  >
                    Leave Call
                  </button>
                </div>
              </div>
            )}
          </div>

          <span
            aria-hidden="true"
            className="hidden sm:inline-block h-4 w-px bg-line shrink-0"
          />

          {/* Campaign Switcher Dropdown */}
          <div className="relative min-w-0 flex-1 max-w-[128px] sm:flex-initial sm:max-w-[260px] lg:max-w-[300px] xl:max-w-[360px]">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === "campaign"}
              onClick={() => {
                setConfirmingDelete(false);
                setOpenMenu((prev) => (prev === "campaign" ? null : "campaign"));
              }}
              className="w-full min-w-0 inline-flex items-center justify-between gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs sm:text-sm font-medium text-ink hover:bg-canvas hover:border-line-strong transition-colors cursor-pointer"
            >
              <span className="truncate">{activeCampaign.name}</span>
              <ChevronDown
                className="w-3.5 h-3.5 text-ink-muted shrink-0"
                aria-hidden="true"
              />
            </button>

            {openMenu === "campaign" && (
              <div
                role="menu"
                aria-label="Hiring roles"
                className="absolute left-0 top-full mt-2 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-popover)] z-50"
              >
                <div className="px-2.5 py-1.5 text-xs font-medium text-ink-muted">
                  Saved Roles
                </div>

                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {campaigns.map((camp) => {
                    const isActive = camp.id === activeCampaign.id;
                    return (
                      <button
                        key={camp.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onSelectCampaign(camp.id);
                          setOpenMenu(null);
                          setConfirmingDelete(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                          isActive
                            ? "bg-brand-soft text-brand-text font-semibold"
                            : "text-ink hover:bg-canvas"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {camp.name}
                        </span>
                        <span className="inline-flex items-center gap-1.5 shrink-0">
                          <span className="text-xs text-ink-muted tabular-nums">
                            {camp.candidates.length}
                          </span>
                          {isActive && (
                            <Check
                              className="w-3.5 h-3.5 text-brand"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="my-1.5 border-t border-line" />

                <div className="space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      setConfirmingDelete(false);
                      onCreateCampaign();
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <Plus
                      className="w-4 h-4 text-brand shrink-0"
                      aria-hidden="true"
                    />
                    <span>New Role</span>
                  </button>

                  {!hasSampleCampaign && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setConfirmingDelete(false);
                        onRestoreSampleCampaign();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-brand-text hover:bg-brand-soft transition-colors cursor-pointer"
                    >
                      <RotateCcw
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Restore Sample Role</span>
                    </button>
                  )}

                  {campaigns.length > 1 &&
                    (confirmingDelete ? (
                      <div className="rounded-lg border border-danger-border bg-danger-soft p-2.5 mt-1 space-y-2">
                        <p className="text-xs text-danger-text leading-snug">
                          Delete &ldquo;{activeCampaign.name}&rdquo;?
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmingDelete(false)}
                            className="rounded-md border border-line-strong bg-white px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteCampaign(activeCampaign.id);
                              setConfirmingDelete(false);
                              setOpenMenu(null);
                            }}
                            className="rounded-md bg-danger px-2.5 py-1 text-xs font-semibold text-white hover:bg-danger-hover transition-colors cursor-pointer"
                          >
                            Yes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setConfirmingDelete(true)}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-danger-text hover:bg-danger-soft transition-colors cursor-pointer"
                      >
                        <Trash2
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Delete Role</span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Role Brief Pill */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenRoleBrief();
            }}
            aria-label={
              activeCampaign.compiledJd
                ? `Role Brief, ${criteriaCount} criteria`
                : "Set Up Role"
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeCampaign.compiledJd
                ? "border-line bg-canvas text-ink hover:bg-subtle hover:border-line-strong"
                : "border-brand-border bg-brand-soft text-brand-text hover:bg-brand-tint"
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {activeCampaign.compiledJd ? (
              <>
                <span className="hidden md:inline tabular-nums">
                  Role Brief · {criteriaCount}{" "}
                  {criteriaCount === 1 ? "criterion" : "criteria"}
                </span>
                <span className="hidden sm:inline md:hidden">Role Brief</span>
              </>
            ) : (
              <>
                <span className="hidden sm:inline font-semibold">
                  Set Up Role
                </span>
                <span className="sm:hidden font-semibold">Setup</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Language Picker + Export Dropdown + AI Inspector */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguagePicker
            language={activeCampaign.language}
            onChange={onLanguageChange}
            variant="header"
            disabled={isCallActive}
          />

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === "export"}
              aria-label="Export CSV reports"
              onClick={() =>
                setOpenMenu((prev) => (prev === "export" ? null : "export"))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2 sm:px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-canvas hover:border-line-strong transition-colors cursor-pointer"
            >
              <Download
                className="w-3.5 h-3.5 text-ink-secondary shrink-0"
                aria-hidden="true"
              />
              <span className="hidden md:inline">Export</span>
              <ChevronDown
                className="hidden sm:block w-3 h-3 text-ink-muted shrink-0"
                aria-hidden="true"
              />
            </button>

            {openMenu === "export" && (
              <div
                role="menu"
                aria-label="Export options"
                className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-popover)] z-50 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={totalCandidates === 0}
                  onClick={handleExportHiringReport}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-canvas disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">
                      Hiring Report (.csv)
                    </div>
                    <div className="text-xs text-ink-muted">
                      All applicants, scores &amp; quotes
                    </div>
                  </div>
                  <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary tabular-nums shrink-0">
                    {totalCandidates}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={followUpCount === 0}
                  onClick={handleExportFollowUpList}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-canvas disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">
                      Follow-up List (.csv)
                    </div>
                    <div className="text-xs text-ink-muted">
                      Unscreened, holds &amp; short calls
                    </div>
                  </div>
                  <span className="rounded-full bg-warm-soft border border-warm-border px-2 py-0.5 text-xs font-medium text-warm-text tabular-nums shrink-0">
                    {followUpCount}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* AI Inspector Icon Button */}
          <button
            type="button"
            aria-label="AI Inspector & API Key"
            title="AI Inspector & API Key"
            aria-expanded={inspectorOpen}
            onClick={() => {
              setOpenMenu(null);
              onOpenInspector();
            }}
            className={`relative inline-flex items-center justify-center rounded-lg border p-2 transition-colors cursor-pointer ${
              inspectorOpen
                ? "border-brand bg-brand-soft text-brand-text"
                : "border-line bg-white text-ink-secondary hover:text-ink hover:bg-canvas hover:border-line-strong"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span className="hidden xl:inline ml-1.5 text-xs font-medium">
              Inspector
            </span>
            {byokActive && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-success ring-2 ring-white"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
