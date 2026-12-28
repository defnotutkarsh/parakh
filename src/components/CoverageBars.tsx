import type { PolicyFlag } from "@/lib/types";

const BAR_STYLE: Record<
  "light" | "dark",
  Record<PolicyFlag["status"], string>
> = {
  light: {
    true: "h-full bg-success",
    unknown: "h-[52%] bg-warm",
    false: "h-[26%] bg-line-strong",
  },
  dark: {
    true: "h-full bg-side-good",
    unknown: "h-[52%] bg-side-warn",
    false: "h-[26%] bg-side-soft",
  },
};

/**
 * One bar per job requirement: tall green = covered, short amber = still to
 * ask, stub = not met on paper. Bars grow once a call fills the gaps.
 */
export function CoverageBars({
  flags,
  tone = "light",
  className = "",
}: {
  flags: PolicyFlag[];
  /** Which background the bars sit on. */
  tone?: "light" | "dark";
  className?: string;
}) {
  const met = flags.filter((flag) => flag.status === "true").length;

  return (
    <span
      role="img"
      aria-label={
        flags.length === 0
          ? "Requirements not checked yet"
          : `${met} of ${flags.length} requirements covered`
      }
      title={
        flags.length === 0
          ? undefined
          : `${met} of ${flags.length} requirements covered`
      }
      className={`inline-flex items-center justify-center gap-[3px] ${className}`}
    >
      {flags.map((flag) => (
        <span
          key={flag.criterionId}
          className={`max-w-1 flex-1 rounded-full transition-[height,background-color] duration-500 ${BAR_STYLE[tone][flag.status]}`}
        />
      ))}
    </span>
  );
}
