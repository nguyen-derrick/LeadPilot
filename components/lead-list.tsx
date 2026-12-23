"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowCounterClockwise, CaretRight, CheckSquare, DownloadSimple, MagnifyingGlass, Play } from "@phosphor-icons/react";
import { Change, describe, RoutePill, ScoreRing } from "./lead-parts";
import { peopleCount } from "@/lib/details";
import { downloadCsv, resultsToCsv } from "@/lib/export";
import { SEED_LEADS } from "@/lib/leads";
import { countRoutes, type RankedLead } from "@/lib/pipeline";
import { usePilot } from "@/lib/store";
import { LEAD_SOURCES, ROUTE_LABELS, ROUTE_TARGETS, type RouteTarget } from "@/lib/types";

export type View = RouteTarget | "all" | "imported";
type Sort = "score" | "size" | "company" | "received";

const SAMPLE_IDS = new Set(SEED_LEADS.map((l) => l.id));
/** Enough to show there are more. The search and export tools open with the full list. */
const FIRST_ROWS = 3;

export function LeadList({ ranked, currentId, view, setView }: {
  ranked: RankedLead[];
  /** Shown above the list, so the plain view leaves it out. */
  currentId?: string;
  view: View;
  setView: (v: View) => void;
}) {
  const { leads, results, running, runMany, resetAll } = usePilot();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState<Sort>("score");
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const counts = useMemo(() => countRoutes(leads, results), [leads, results]);
  const imported = leads.filter((l) => !SAMPLE_IDS.has(l.id)).length;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = ranked.filter(({ lead, result }) => {
      if (view === "imported" ? SAMPLE_IDS.has(lead.id) : view !== "all" && result?.route?.target !== view) return false;
      if (source !== "all" && lead.source !== source) return false;
      return !q || [lead.name, lead.company, lead.title, lead.email, lead.message].some((t) => t.toLowerCase().includes(q));
    });
    if (sort === "size") return rows.sort((a, b) => b.lead.companySize - a.lead.companySize);
    if (sort === "company") return rows.sort((a, b) => a.lead.company.localeCompare(b.lead.company));
    if (sort === "received") return rows.sort((a, b) => leads.indexOf(a.lead) - leads.indexOf(b.lead));
    return rows;
  }, [ranked, leads, query, view, source, sort]);

  const plain = view === "all" && source === "all" && !query.trim();
  const rows = plain && sort === "score" && !picking ? matches.filter((m) => m.lead.id !== currentId) : matches;
  const visible = open ? rows : rows.slice(0, FIRST_ROWS);

  const tools = open || picking || !plain;

  const clear = () => {
    setQuery("");
    setSource("all");
    setView("all");
  };
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stopPicking = () => {
    setPicking(false);
    setPicked(new Set());
  };
  const exportCsv = () => {
    const chosen = picked.size ? leads.filter((l) => picked.has(l.id)) : matches.map((m) => m.lead);
    downloadCsv("leadpilot-leads.csv", resultsToCsv(chosen, results));
  };

  const tabs: { id: View; label: string; count: number }[] = [
    { id: "all", label: "All", count: leads.length },
    ...(imported ? [{ id: "imported" as const, label: "Imported", count: imported }] : []),
    ...ROUTE_TARGETS.map((t) => ({ id: t, label: ROUTE_LABELS[t], count: counts[t] })),
  ];

  return (
    <section className="mt-7" aria-labelledby="ranked">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <h2 id="ranked" className="s-h2">{plain ? "More Leads" : `${matches.length} Matching ${matches.length === 1 ? "Lead" : "Leads"}`}</h2>
        <div className={`flex-wrap gap-1.5 ${tools ? "flex" : "hidden md:flex"}`} role="group" aria-label="Filter by Who Follows Up">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={view === t.id}
              onClick={() => setView(t.id)}
              className={`flex min-h-10 items-center gap-1.5 rounded-[10px] border px-[9px] text-[14px] sm:px-[11px] font-medium ${
                view === t.id ? "border-brand bg-brand-soft text-brand" : "border-edge bg-panel text-ink-dim hover:text-ink"
              }`}
            >
              {t.label} <b className="font-semibold">{t.count}</b>
            </button>
          ))}
        </div>
      </div>

      {tools && <div className="mt-2.5 flex flex-wrap gap-2">
        <div className="relative w-full lg:w-auto lg:flex-1">
          <MagnifyingGlass size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search names, companies or messages" aria-label="Search Leads"
            className="lp-input" style={{ paddingLeft: 40 }}
          />
        </div>
        <select value={source} onChange={(e) => setSource(e.target.value)} className="lp-input lp-select" aria-label="Where the Lead Came From">
          <option value="all">All Sources</option>
          {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s.replace(/\b\w/g, (c) => c.toUpperCase())}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="lp-input lp-select" aria-label="Sort Leads">
          <option value="score">Highest Score</option>
          <option value="size">Largest Company</option>
          <option value="company">Company A to Z</option>
          <option value="received">Order Received</option>
        </select>
        <button type="button" className="s-btn lp-tool" onClick={exportCsv}>
          <DownloadSimple size={16} aria-hidden="true" /> Export CSV
        </button>
        <button type="button" className="s-btn lp-tool" aria-pressed={picking} onClick={() => (picking ? stopPicking() : setPicking(true))}>
          <CheckSquare size={16} aria-hidden="true" /> {picking ? "Done" : "Select"}
        </button>
        <button type="button" className="s-btn lp-tool" onClick={() => { resetAll(); stopPicking(); clear(); }}>
          <ArrowCounterClockwise size={16} aria-hidden="true" /> Reset
        </button>
      </div>}

      {picking && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-brand-soft px-3.5 py-2">
          <span className="mr-auto font-medium">{picked.size} selected</span>
          <button type="button" className="s-btn lp-small" onClick={() => setPicked(new Set(matches.map((m) => m.lead.id)))}>
            Select All {matches.length}
          </button>
          <button type="button" className="s-btn lp-small" disabled={!picked.size || running} onClick={() => runMany([...picked])}>
            <Play size={15} weight="fill" aria-hidden="true" /> Run Selected
          </button>
        </div>
      )}

      <div className="s-card mt-2.5 overflow-hidden" style={{ padding: 0 }}>
        {visible.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p>No leads match these filters.</p>
            <button type="button" className="s-btn lp-small mt-3" onClick={clear}>Clear Filters</button>
          </div>
        ) : (
          <ul className="lp-list">
            {visible.map((row) => (
              <Row key={row.lead.id} row={row} picking={picking} picked={picked.has(row.lead.id)} onPick={() => toggle(row.lead.id)} />
            ))}
          </ul>
        )}
        {rows.length > FIRST_ROWS && (
          <button
            type="button" onClick={() => setOpen(!open)} aria-expanded={open}
            className="min-h-12 w-full border-t border-edge font-semibold text-brand hover:bg-brand-soft"
          >
            {open ? "Show Fewer Leads" : `Search, Export and See All ${leads.length}`}
          </button>
        )}
      </div>
    </section>
  );
}

function Row({ row: { lead, result, rank }, picking, picked, onPick }: {
  row: RankedLead; picking: boolean; picked: boolean; onPick: () => void;
}) {
  const busy = result && Object.values(result.statuses).includes("running");
  const route = result?.route;
  const body = (
    <>
      <span data-area="rank" className="text-center text-[14px] text-ink-dim">
        {picking ? <input type="checkbox" checked={picked} onChange={onPick} aria-label={`Select ${lead.name}`} className="h-[18px] w-[18px] accent-[var(--brand)]" /> : rank}
      </span>
      <span data-area="ring"><ScoreRing score={result?.score?.score} /></span>
      <span data-area="who" className="min-w-0">
        <span className="flex items-center gap-2"><span className="truncate font-semibold">{lead.name}</span><Change before={result?.before} after={result?.score} /></span>
        <span className="block text-[14px] leading-snug text-ink-dim">{describe(lead)}</span>
      </span>
      <span data-area="why" className="text-[14px] leading-snug text-ink-dim">
        {busy ? <span className="font-medium text-brand">Working on it…</span>
          : result?.error ? <span className="text-bad">{result.error}</span>
          : result?.score ? result.score.rationale
          : `Waiting to be scored. ${peopleCount(lead)}.`}
      </span>
      <span data-area="owner" className="text-[14px]">
        {route && (
          <span className="flex flex-wrap items-center gap-x-2 md:block">
            <RoutePill target={route.target} />
            {route.slaHours !== null && <span className="text-ink-dim md:mt-0.5 md:block">{route.owner}</span>}
          </span>
        )}
      </span>
      <CaretRight data-area="go" size={16} weight="bold" className="text-ink-faint" aria-hidden="true" />
    </>
  );
  return (
    <li>
      {picking
        ? <label className="lp-row cursor-pointer" data-picking>{body}</label>
        : <Link href={`/lead/${lead.id}`} className="lp-row">{body}</Link>}
    </li>
  );
}
