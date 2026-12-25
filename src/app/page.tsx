"use client";

import { useState } from "react";
import type { LanguageMode } from "@/lib/types";
import { StudioHeader } from "@/components/StudioHeader";
import { ByokDrawer } from "@/components/ByokDrawer";
import { JdColumn } from "@/components/JdColumn";
import {
  CandidateRoster,
  type RosterPreviewItem,
} from "@/components/CandidateRoster";
import { VoiceScreenColumn } from "@/components/VoiceScreenColumn";
import { ScorecardColumn } from "@/components/ScorecardColumn";

const SAMPLE_ROSTER: RosterPreviewItem[] = [
  {
    id: "sample-1",
    name: "Aarav Sharma",
    role: "Inside Sales Associate",
    status: "Needs Probe",
  },
  {
    id: "sample-2",
    name: "Neha Patel",
    role: "Inside Sales Associate",
    status: "Shortlisted",
  },
  {
    id: "sample-3",
    name: "Vikram Singh",
    role: "Inside Sales Associate",
    status: "Pending",
  },
];

const SAMPLE_CRITERIA = [
  "1+ year outbound calling or customer support",
  "Comfortable switching between Hindi & English",
  "Experience handling escalations or objections",
];

const SAMPLE_JD_TEXT =
  "Inside Sales Associate (Bengaluru): 1+ yr outbound SaaS or telecom calling, fluent Hinglish & English, strong objection & escalation handling. Shifts: Mon-Sat.";

export default function ParakhStudioPage() {
  const [language, setLanguage] = useState<LanguageMode>("hinglish");
  const [jdText, setJdText] = useState("");
  const [stage2Enabled, setStage2Enabled] = useState(true);
  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    SAMPLE_ROSTER[0].id,
  );

  const selectedCandidate =
    SAMPLE_ROSTER.find((c) => c.id === selectedCandidateId) ?? SAMPLE_ROSTER[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#141413]">
      <StudioHeader
        language={language}
        onLanguageChange={setLanguage}
        byokOpen={byokOpen}
        byokActive={byokKey.trim().length > 0}
        onToggleByok={() => setByokOpen((v) => !v)}
      >
        <ByokDrawer
          open={byokOpen}
          byokKey={byokKey}
          onChange={setByokKey}
          onClear={() => setByokKey("")}
          onClose={() => setByokOpen(false)}
        />
      </StudioHeader>

      <main className="max-w-[1440px] w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1D8] lg:border-x lg:border-[#E6E1D8]">
        <aside className="lg:col-span-4 flex flex-col bg-[#FAF8F5]">
          <JdColumn
            jdText={jdText}
            onJdTextChange={setJdText}
            onLoadSample={() => setJdText(SAMPLE_JD_TEXT)}
            criteria={SAMPLE_CRITERIA}
            stage2Enabled={stage2Enabled}
            onToggleStage2={setStage2Enabled}
          />
          <CandidateRoster
            candidates={SAMPLE_ROSTER}
            selectedId={selectedCandidate.id}
            onSelect={setSelectedCandidateId}
          />
        </aside>

        <VoiceScreenColumn
          language={language}
          selectedCandidateName={selectedCandidate.name}
          selectedCandidateRole={selectedCandidate.role}
          stage2Enabled={stage2Enabled}
        />

        <ScorecardColumn
          candidateName={selectedCandidate.name}
          candidateRole={selectedCandidate.role}
        />
      </main>
    </div>
  );
}
