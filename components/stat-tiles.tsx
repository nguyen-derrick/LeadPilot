"use client";

import type { Lead, LeadResult, RouteTarget } from "@/lib/types";

interface Props {
  leads: Lead[];
  results: Record<string, LeadResult>;
  activeRoute: RouteTarget | "all";
  onPick: (route: RouteTarget | "all") => void;
}

const ACCENTS: Record<RouteTarget, string> = {
  AE: "text-ok",
  SMB: "text-accent",
  Nurture: "text-warn",
  "No action": "text-ink-faint",
};

/**
 * The tiles double as filters. A number you cannot click is a number you have
 * to act on somewhere else, which is one step too many in a triage queue.
 */
export function StatTiles({ leads, results, activeRoute, onPick }: Props) {
  const processed = leads.filter((l) => results[l.id]?.route).length;
  const counts: Record<RouteTarget, number> = {
    AE: 0,
    SMB: 0,
    Nurture: 0,
    "No action": 0,
  };
  let scoreSum = 0;
  for (const lead of leads) {
    const r = results[lead.id];
    if (r?.route) counts[r.route.target] += 1;
    if (r?.score) scoreSum += r.score.score;
  }
  const avg = processed ? Math.round(scoreSum / processed) : 0;
  const sellable = counts.AE + counts.SMB;

  const tiles: {
    key: RouteTarget | "all";
    label: string;
    value: string;
    sub: string;
    accent?: string;
  }[] = [
    {
      key: "all",
      label: "In queue",
      value: String(leads.length),
      sub: processed ? `${processed} processed` : "none processed yet",
    },
    {
      key: "AE",
      label: "To an AE",
      value: String(counts.AE),
      sub: "1 hour SLA",
      accent: ACCENTS.AE,
    },
    {
      key: "SMB",
      label: "To SMB",
      value: String(counts.SMB),
      sub: "4 hour SLA",
      accent: ACCENTS.SMB,
    },
    {
      key: "Nurture",
      label: "Nurture",
      value: String(counts.Nurture),
      sub: "automated",
      accent: ACCENTS.Nurture,
    },
    {
      key: "No action",
      label: "Filtered out",
      value: String(counts["No action"]),
      sub: "no draft written",
      accent: ACCENTS["No action"],
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map((t) => {
        const active = activeRoute === t.key;
        return (
          <button
            key={t.key}
            onClick={() => onPick(active && t.key !== "all" ? "all" : t.key)}
            aria-pressed={active}
            className={`card px-3 py-2.5 text-left transition-all hover:shadow-card ${
              active ? "ring-2 ring-accent/40" : ""
            }`}
          >
            <div className="text-[11px] font-medium text-ink-dim">{t.label}</div>
            <div
              className={`mt-1 font-mono text-[22px] leading-none tabular-nums ${t.accent ?? "text-ink"}`}
            >
              {t.value}
            </div>
            <div className="mt-1 text-[10px] text-ink-faint">{t.sub}</div>
          </button>
        );
      })}

      <div className="card px-3 py-2.5">
        <div className="text-[11px] font-medium text-ink-dim">Sales-ready</div>
        <div className="mt-1 font-mono text-[22px] leading-none tabular-nums text-ink">
          {processed ? `${Math.round((sellable / processed) * 100)}%` : "—"}
        </div>
        <div className="mt-1 text-[10px] text-ink-faint">
          {processed ? `avg score ${avg}` : "run the pipeline"}
        </div>
      </div>
    </div>
  );
}
