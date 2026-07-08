"use client";

import Link from "next/link";
import { useState } from "react";
import { RouteChip, ScoreBadge, StageChip } from "@/components/chips";
import { ImportLeadsDialog } from "@/components/import-leads";
import { usePilot } from "@/lib/store";
import { STAGES } from "@/lib/types";

export default function InboxPage() {
  const { leads, results, runAll, runLead, running, resetDemo } = usePilot();
  const [importOpen, setImportOpen] = useState(false);

  const processed = leads.filter(
    (l) => results[l.id]?.statuses.draft === "done"
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium tracking-tight text-ink">Inbound queue</h1>
          <p className="mt-1 text-sm text-ink-dim">
            {leads.length} leads · {processed} fully processed. Each lead runs
            enrich → score → route → draft.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setImportOpen(true)}
            className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-[0.98]"
          >
            Paste CSV
          </button>
          <button
            onClick={resetDemo}
            className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-[0.98]"
          >
            Reset
          </button>
          <button
            onClick={runAll}
            disabled={running}
            className="rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-surface transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {running ? "Running pipeline…" : "Run all"}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-edge">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-edge bg-panel/60 text-left text-xs text-ink-faint">
              <th className="px-4 py-2.5 font-normal">Lead</th>
              <th className="hidden px-3 py-2.5 font-normal md:table-cell">Source</th>
              <th className="px-3 py-2.5 font-normal">Pipeline</th>
              <th className="px-3 py-2.5 text-right font-normal">Score</th>
              <th className="hidden px-3 py-2.5 font-normal sm:table-cell">Route</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => {
              const r = results[lead.id];
              return (
                <tr
                  key={lead.id}
                  className="border-b border-edge/60 transition-colors last:border-0 hover:bg-panel/40"
                >
                  <td className="px-4 py-3">
                    <Link href={`/lead/${lead.id}`} className="group block">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium text-ink group-hover:text-accent">
                          {lead.name}
                        </span>
                        <span className="hidden text-xs text-ink-faint lg:inline">
                          {lead.title}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-ink-dim">
                        {lead.company} · {lead.companySize.toLocaleString("en-US")} people
                      </div>
                    </Link>
                  </td>
                  <td className="hidden px-3 py-3 text-xs text-ink-dim md:table-cell">
                    {lead.source}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1">
                      {STAGES.map((s) => (
                        <StageChip
                          key={s.id}
                          label={s.label}
                          status={r?.statuses[s.id] ?? "queued"}
                        />
                      ))}
                    </div>
                    {r?.error && (
                      <div className="mt-1 text-[11px] text-bad">{r.error}</div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {r?.score ? <ScoreBadge score={r.score.score} /> : <span className="text-ink-faint">—</span>}
                  </td>
                  <td className="hidden px-3 py-3 sm:table-cell">
                    {r?.route ? <RouteChip target={r.route.target} /> : <span className="text-xs text-ink-faint">—</span>}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      onClick={() => runLead(lead.id)}
                      className="rounded-md border border-edge px-2.5 py-1 text-xs text-ink-dim transition-colors hover:border-accent/50 hover:text-accent active:scale-[0.98]"
                    >
                      Run
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ImportLeadsDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
