import { cn } from "@/lib/utils/cn";
import { icpFitRankLabel } from "@/lib/utils/icp-fit";

type IcpFitScoreSummary = {
  score: number;
  rank: string;
};

const rankStyles: Record<string, string> = {
  EXCELLENT: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  STRONG: "bg-sky-100 text-sky-800 ring-sky-200",
  MODERATE: "bg-amber-100 text-amber-800 ring-amber-200",
  WEAK: "bg-orange-100 text-orange-800 ring-orange-200",
  POOR: "bg-rose-100 text-rose-800 ring-rose-200"
};

const barStyles: Record<string, string> = {
  EXCELLENT: "bg-emerald-600",
  STRONG: "bg-sky-600",
  MODERATE: "bg-amber-500",
  WEAK: "bg-orange-500",
  POOR: "bg-rose-600"
};

export function IcpFitBadge({ score }: { score?: IcpFitScoreSummary | null }) {
  if (!score) {
    return <span className="inline-flex rounded-full bg-ink/8 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-ink/60">Not scored</span>;
  }

  return (
    <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] ring-1", rankStyles[score.rank] ?? rankStyles.MODERATE)}>
      {score.score} · {icpFitRankLabel(score.rank)}
    </span>
  );
}

export function IcpFitScoreBar({ score }: { score?: IcpFitScoreSummary | null }) {
  const value = score?.score ?? 0;
  const rank = score?.rank ?? "MODERATE";

  return (
    <div className="space-y-2">
      <div className="h-2 overflow-hidden rounded-full bg-ink/10">
        <div className={cn("h-full rounded-full", score ? barStyles[rank] ?? barStyles.MODERATE : "bg-ink/25")} style={{ width: `${value}%` }} />
      </div>
      <div className="flex justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/45">
        <span>Poor</span>
        <span>Moderate</span>
        <span>Excellent</span>
      </div>
    </div>
  );
}
