import type { RouteTarget, StageStatus } from "@/lib/types";

export function StageChip({
  label,
  status,
}: {
  label: string;
  status: StageStatus;
}) {
  const styles: Record<StageStatus, string> = {
    queued: "border-edge text-ink-faint",
    running: "border-accent/50 bg-accent/10 text-accent animate-pulse-soft",
    done: "border-ok/40 bg-ok/10 text-ok",
    failed: "border-bad/40 bg-bad/10 text-bad",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] ${styles[status]}`}
    >
      {label}
    </span>
  );
}

export function RouteChip({ target }: { target: RouteTarget }) {
  const styles: Record<RouteTarget, string> = {
    AE: "border-ok/40 bg-ok/10 text-ok",
    SMB: "border-accent/50 bg-accent/10 text-accent",
    Nurture: "border-warn/40 bg-warn/10 text-warn",
    "No action": "border-edge text-ink-faint",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] ${styles[target]}`}
    >
      {target}
    </span>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  const tone = score >= 70 ? "text-ok" : score >= 40 ? "text-warn" : "text-ink-faint";
  return <span className={`font-mono text-sm ${tone}`}>{score}</span>;
}
