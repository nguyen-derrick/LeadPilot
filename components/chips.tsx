import type { CheckLevel } from "@/lib/quality";
import type { IntentLevel, RouteTarget, StageStatus } from "@/lib/types";

const STAGE_STYLES: Record<StageStatus, string> = {
  queued: "border-edge bg-canvas-2 text-ink-faint",
  running: "border-accent/40 bg-accent-soft text-accent-ink animate-breathe",
  done: "border-ok/30 bg-ok-soft text-ok",
  failed: "border-bad/40 bg-bad-soft text-bad",
};

export function StageChip({
  label,
  status,
  ms,
}: {
  label: string;
  status: StageStatus;
  ms?: number;
}) {
  return (
    <span
      title={ms ? `${label}: ${ms} ms` : `${label}: ${status}`}
      className={`chip font-mono text-[10px] uppercase tracking-wide ${STAGE_STYLES[status]}`}
    >
      {status === "done" && (
        <svg viewBox="0 0 10 10" className="h-2 w-2" aria-hidden>
          <path
            d="M1 5.2 3.6 8 9 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {label}
    </span>
  );
}

const ROUTE_STYLES: Record<RouteTarget, string> = {
  AE: "border-ok/30 bg-ok-soft text-ok",
  SMB: "border-accent/30 bg-accent-soft text-accent-ink",
  Nurture: "border-warn/30 bg-warn-soft text-warn",
  "No action": "border-edge bg-canvas-2 text-ink-faint",
};

export function RouteChip({ target }: { target: RouteTarget }) {
  return <span className={`chip ${ROUTE_STYLES[target]}`}>{target}</span>;
}

export function IntentChip({ intent }: { intent: IntentLevel }) {
  const styles: Record<IntentLevel, string> = {
    high: "border-ok/30 bg-ok-soft text-ok",
    medium: "border-warn/30 bg-warn-soft text-warn",
    low: "border-edge bg-canvas-2 text-ink-faint",
  };
  return <span className={`chip ${styles[intent]}`}>{intent} intent</span>;
}

function toneFor(score: number) {
  if (score >= 70) return { text: "text-ok", bar: "bg-ok" };
  if (score >= 40) return { text: "text-warn", bar: "bg-warn" };
  return { text: "text-ink-faint", bar: "bg-edge-strong" };
}

/** Number plus a short bar: the bar makes the queue scannable at a glance. */
export function ScoreBadge({ score }: { score: number }) {
  const tone = toneFor(score);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1 w-8 overflow-hidden rounded-full bg-canvas-2">
        <span
          className={`block h-full rounded-full ${tone.bar}`}
          style={{ width: `${Math.max(3, score)}%` }}
        />
      </span>
      <span className={`font-mono text-sm tabular-nums ${tone.text}`}>{score}</span>
    </span>
  );
}

export function ScoreRing({ score, intent }: { score: number; intent: IntentLevel }) {
  const tone = toneFor(score);
  const r = 30;
  const circumference = 2 * Math.PI * r;
  const stroke = tone.text.replace("text-", "");
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 72 72" className="h-20 w-20 -rotate-90">
        <circle cx="36" cy="36" r={r} className="stroke-canvas-2" strokeWidth="7" fill="none" />
        <circle
          cx="36"
          cy="36"
          r={r}
          className={`stroke-current ${tone.text}`}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
          style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)" }}
          data-stroke={stroke}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-mono text-xl leading-none tabular-nums ${tone.text}`}>
          {score}
        </span>
        <span className="mt-0.5 text-[9px] uppercase tracking-wider text-ink-faint">
          {intent}
        </span>
      </div>
    </div>
  );
}

const CHECK_STYLES: Record<CheckLevel, string> = {
  pass: "border-ok/30 bg-ok-soft text-ok",
  warn: "border-warn/30 bg-warn-soft text-warn",
  fail: "border-bad/30 bg-bad-soft text-bad",
};

const CHECK_GLYPH: Record<CheckLevel, string> = {
  pass: "M1 5.2 3.6 8 9 2",
  warn: "M5 1.5v4.2M5 8.2v.3",
  fail: "M2 2l6 6M8 2l-6 6",
};

export function CheckGlyph({ level }: { level: CheckLevel }) {
  return (
    <span
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${CHECK_STYLES[level]}`}
    >
      <svg viewBox="0 0 10 10" className="h-2 w-2" aria-hidden>
        <path
          d={CHECK_GLYPH[level]}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function SourceChip({ source }: { source: string }) {
  return (
    <span className="chip border-edge bg-canvas-2 text-ink-dim">{source}</span>
  );
}
