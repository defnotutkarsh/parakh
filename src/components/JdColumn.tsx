"use client";

export interface JdColumnProps {
  jdText: string;
  onJdTextChange: (value: string) => void;
  onLoadSample: () => void;
  criteria: string[];
  stage2Enabled: boolean;
  onToggleStage2: (enabled: boolean) => void;
}

export function JdColumn({
  jdText,
  onJdTextChange,
  onLoadSample,
  criteria,
  stage2Enabled,
  onToggleStage2,
}: JdColumnProps) {
  return (
    <section className="px-5 py-5 sm:px-6 border-b border-[#E6E1D8] flex flex-col gap-4">
      {/* Eyebrow Row */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[#5C5954]">
          01 / ROLE BRIEF
        </h2>
        <button
          type="button"
          onClick={onLoadSample}
          className="text-xs font-medium text-[#B84700] hover:underline transition-colors duration-150 shrink-0 cursor-pointer"
        >
          Load sample
        </button>
      </div>

      {/* Role Description Input */}
      <textarea
        rows={4}
        value={jdText}
        onChange={(e) => onJdTextChange(e.target.value)}
        aria-label="Role brief and job description"
        placeholder="Paste a role description to compile must-have criteria and a Stage 2 applied round..."
        className="w-full rounded-[5px] border border-[#E6E1D8] bg-[#FFFFFF] px-3 py-2.5 text-[13px] leading-relaxed text-[#141413] placeholder:text-[#5C5954]/70 focus:outline-none focus:border-[#141413] transition-colors duration-150 resize-y"
      />

      {/* Hairline-Divided Criteria Ledger */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between pb-2 border-b border-[#E6E1D8]">
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#5C5954]">
            COMPILED CRITERIA
          </span>
          <span className="font-mono text-[10px] tabular-nums text-[#5C5954]">
            {String(criteria.length).padStart(2, "0")}
          </span>
        </div>

        <ol className="divide-y divide-[#E6E1D8] border-b border-[#E6E1D8]">
          {criteria.map((item, idx) => (
            <li
              key={`${idx}-${item}`}
              className="py-2.5 flex items-baseline gap-3 text-[13px] leading-snug text-[#141413]"
            >
              <span className="font-mono text-[11px] tabular-nums text-[#5C5954] shrink-0">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Stage 2 Hardware Switch Row */}
      <div className="flex items-center justify-between gap-3 pt-0.5">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#141413]">
            Applied Round · Stage 2
          </div>
          <p className="text-[11px] text-[#5C5954] mt-0.5 leading-snug">
            Live role-play or job scenario after Stage 1 probe
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={stage2Enabled}
          aria-label="Toggle Applied Round Stage 2"
          onClick={() => onToggleStage2(!stage2Enabled)}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-[4px] border transition-colors duration-150 cursor-pointer ${
            stage2Enabled
              ? "bg-[#141413] border-[#141413]"
              : "bg-[#D6CFC2] border-[#CFC9BE]"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-[2px] bg-[#FAF8F5] transition-transform duration-150 ${
              stage2Enabled ? "translate-x-[18px]" : "translate-x-[2px]"
            }`}
          />
        </button>
      </div>
    </section>
  );
}
