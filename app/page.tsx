"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { RouteChip, ScoreBadge, SourceChip, StageChip } from "@/components/chips";
import { ImportLeadsDialog } from "@/components/import-leads";
import { StatTiles } from "@/components/stat-tiles";
import { ToneSelect } from "@/components/tone-select";
import { downloadCsv, resultsToCsv } from "@/lib/export";
import { usePilot } from "@/lib/store";
import { LEAD_SOURCES, STAGES, type RouteTarget } from "@/lib/types";

type SortKey = "queue" | "score" | "company" | "size";

export default function InboxPage() {
  const {
    leads,
    results,
    runAll,
    runMany,
    runLead,
    cancelRun,
    running,
    runningCount,
    resetDemo,
  } = usePilot();

  const [importOpen, setImportOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState<RouteTarget | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("queue");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = leads.filter((lead) => {
      const r = results[lead.id];
      if (routeFilter !== "all" && r?.route?.target !== routeFilter) return false;
      if (sourceFilter !== "all" && lead.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.company.toLowerCase().includes(q) ||
        lead.title.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.message.toLowerCase().includes(q)
      );
    });

    const score = (id: string) => results[id]?.score?.score ?? -1;
    switch (sort) {
      case "score":
        return [...rows].sort((a, b) => score(b.id) - score(a.id));
      case "company":
        return [...rows].sort((a, b) => a.company.localeCompare(b.company));
      case "size":
        return [...rows].sort((a, b) => b.companySize - a.companySize);
      default:
        return rows;
    }
  }, [leads, results, query, routeFilter, sourceFilter, sort]);

  const allVisibleSelected =
    visible.length > 0 && visible.every((l) => selected.has(l.id));

  const toggleAll = () => {
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        for (const l of visible) next.delete(l.id);
        return next;
      }
      return new Set([...prev, ...visible.map((l) => l.id)]);
    });
  };

  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const exportCsv = () => {
    const rows = selected.size
      ? leads.filter((l) => selected.has(l.id))
      : visible;
    downloadCsv("leadpilot-results.csv", resultsToCsv(rows, results));
  };

  const filtersOn =
    query !== "" || routeFilter !== "all" || sourceFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Inbound queue
          </h1>
          <p className="mt-1 text-[13px] text-ink-dim">
            Every lead runs enrich → score → route → draft. Routing is rules,
            not the model.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToneSelect />
          <button onClick={() => setImportOpen(true)} className="btn btn-ghost">
            Paste CSV
          </button>
          <button onClick={exportCsv} className="btn btn-ghost">
            Export
          </button>
          <button onClick={resetDemo} className="btn btn-ghost">
            Reset
          </button>
          {running ? (
            <button onClick={cancelRun} className="btn btn-ghost">
              Stop ({runningCount} running)
            </button>
          ) : (
            <button onClick={runAll} className="btn btn-primary">
              Run all {leads.length}
            </button>
          )}
        </div>
      </div>

      <StatTiles
        leads={leads}
        results={results}
        activeRoute={routeFilter}
        onPick={setRouteFilter}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <MagnifyingGlass
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, company, or what they wrote…"
            className="input pl-8"
            aria-label="Search leads"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="input w-auto"
          aria-label="Filter by source"
        >
          <option value="all">All sources</option>
          {LEAD_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="input w-auto"
          aria-label="Sort leads"
        >
          <option value="queue">Queue order</option>
          <option value="score">Highest score</option>
          <option value="size">Largest company</option>
          <option value="company">Company A–Z</option>
        </select>

        {filtersOn && (
          <button
            onClick={() => {
              setQuery("");
              setRouteFilter("all");
              setSourceFilter("all");
            }}
            className="btn btn-quiet"
          >
            Clear
          </button>
        )}
      </div>

      {/* Bulk action bar, only when it has something to say */}
      {selected.size > 0 && (
        <div className="animate-rise flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2">
          <span className="text-[13px] font-medium text-accent-ink">
            {selected.size} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => runMany([...selected])}
              disabled={running}
              className="btn btn-primary"
            >
              Run selected
            </button>
            <button onClick={exportCsv} className="btn btn-ghost">
              Export selected
            </button>
            <button onClick={() => setSelected(new Set())} className="btn btn-quiet">
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-soft">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-edge bg-panel-2 text-left text-[11px] uppercase tracking-wide text-ink-faint">
                <th className="w-9 py-2.5 pl-4 pr-1 font-medium">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                    aria-label="Select all visible leads"
                    className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Lead</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Source</th>
                <th className="px-3 py-2.5 font-medium">Pipeline</th>
                <th className="hidden px-3 py-2.5 font-medium xl:table-cell">
                  Read on the lead
                </th>
                <th className="px-3 py-2.5 text-right font-medium">Score</th>
                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Route</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {visible.map((lead) => {
                const r = results[lead.id];
                const isSelected = selected.has(lead.id);
                return (
                  <tr
                    key={lead.id}
                    className={`group border-b border-edge/70 transition-colors last:border-0 ${
                      isSelected ? "bg-accent-soft/50" : "hover:bg-canvas-2/70"
                    }`}
                  >
                    <td className="py-3 pl-4 pr-1 align-top">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleOne(lead.id)}
                        aria-label={`Select ${lead.name}`}
                        className="mt-0.5 h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                      />
                    </td>

                    <td className="px-3 py-3 align-top">
                      <Link href={`/lead/${lead.id}`} className="block">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-ink group-hover:text-accent">
                            {lead.name}
                          </span>
                          <span className="hidden truncate text-[11px] text-ink-faint xl:inline">
                            {lead.title}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-dim">
                          {lead.company} ·{" "}
                          {lead.companySize.toLocaleString("en-US")} people
                        </div>
                      </Link>
                    </td>

                    <td className="hidden px-3 py-3 align-top lg:table-cell">
                      <SourceChip source={lead.source} />
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-wrap gap-1">
                        {STAGES.map((s) => (
                          <StageChip
                            key={s.id}
                            label={s.label}
                            status={r?.statuses[s.id] ?? "queued"}
                            ms={r?.timings?.[s.id]}
                          />
                        ))}
                      </div>
                      {r?.error && (
                        <div className="mt-1 text-[11px] text-bad">{r.error}</div>
                      )}
                    </td>

                    {/* The rationale is the product. Showing it in the queue is
                        the difference between a score and a decision. */}
                    <td className="hidden max-w-[260px] px-3 py-3 align-top xl:table-cell">
                      {r?.score ? (
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-ink-dim">
                          {r.score.rationale}
                        </p>
                      ) : r?.statuses.score === "running" ? (
                        <div className="space-y-1.5">
                          <div className="skeleton h-2.5 w-full rounded" />
                          <div className="skeleton h-2.5 w-2/3 rounded" />
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right align-top">
                      {r?.score ? (
                        <span className="animate-pop inline-block">
                          <ScoreBadge score={r.score.score} />
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="hidden px-3 py-3 align-top sm:table-cell">
                      {r?.route ? (
                        <div className="animate-pop">
                          <RouteChip target={r.route.target} />
                          <div className="mt-1 text-[10px] text-ink-faint">
                            {r.route.owner}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right align-top">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => runLead(lead.id)}
                          className="btn btn-ghost px-2 py-1 text-[11px]"
                        >
                          Run
                        </button>
                        <Link
                          href={`/lead/${lead.id}`}
                          aria-label={`Open ${lead.name}`}
                          className="btn btn-quiet px-1.5 py-1"
                        >
                          <ArrowRight size={13} weight="bold" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visible.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <p className="text-sm text-ink-dim">No leads match this view.</p>
                    <button
                      onClick={() => {
                        setQuery("");
                        setRouteFilter("all");
                        setSourceFilter("all");
                      }}
                      className="btn btn-ghost mt-3"
                    >
                      Clear filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ImportLeadsDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
