"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowCounterClockwise, ArrowRight, CaretLeft, CaretRight, CircleNotch } from "@phosphor-icons/react";
import { Sparkle } from "./icons";
import { Change, describe, FactorList, RoutePill, ScoreRing, within } from "./lead-parts";
import { StepPanel } from "./step-panel";
import { WorkflowStrip } from "./workflow-strip";
import { newReasons, type RankedLead } from "@/lib/pipeline";
import { routeLead } from "@/lib/rules";
import { usePilot } from "@/lib/store";
import { emptyResult } from "@/lib/types";
import type { StepId } from "@/lib/workflow";

/**
 * One lead, the button that enriches it, and the workflow it goes through. The
 * home page passes the ranked list so a visitor can switch leads right here.
 */
export function Workbench({ row, ranked, onImport }: { row: RankedLead; ranked?: RankedLead[]; onImport?: () => void }) {
  const { leads, rules, running, progress, enrichLead, undoLead, select } = usePilot();
  const [step, setStep] = useState<StepId>("enrich");
  const { lead, rank } = row;
  const result = row.result ?? emptyResult();
  const { score, before, route, statuses, error } = result;

  const busy = Object.values(statuses).includes("running");
  const enriched = !busy && !!result.enrichment?.details;
  const finished = statuses.route === "done";
  const added = before && score ? newReasons(before, score) : [];
  const wasRoute = before && routeLead(lead, before, rules).target;

  const at = ranked?.findIndex((r) => r.lead.id === lead.id) ?? -1;
  const next = ranked && [...ranked.slice(at + 1), ...ranked.slice(0, at)].find((r) => !r.result?.enrichment?.details);
  const top = useRef<HTMLDivElement>(null);
  const enrich = (id: string) => {
    setStep("enrich");
    // On a phone, bring the score and the details filling in onto one screen.
    if (innerWidth < 1024) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      top.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    }
    void enrichLead(id);
  };
  const Title = ranked ? "h2" : "h1";

  return (
    <section className="s-card" aria-labelledby="lead-name" style={{ padding: 0 }}>
      <div className="lp-top">
        <div ref={top} className="flex min-w-0 scroll-mt-[122px] items-center gap-4 md:scroll-mt-20">
          <ScoreRing key={lead.id} score={score?.score} size={88} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-semibold text-brand">
              {rank === 1 ? `Best of ${leads.length} Leads` : rank ? `Number ${rank} of ${leads.length} Leads` : "New Lead"}
              {!busy && <Change before={before} after={score} words />}
            </p>
            <Title id="lead-name" className="text-[23px] font-bold leading-tight tracking-tight">
              {ranked ? <Link href={`/lead/${lead.id}`} className="hover:underline">{lead.name}</Link> : lead.name}
            </Title>
            <p className="mt-0.5 text-ink-dim">{describe(lead)}</p>
          </div>
        </div>

        <div className="min-w-0">
          <h3 className="lp-label mb-1">{enriched && before?.score !== score?.score ? "Why the Score Moved" : enriched ? "Why It Stayed the Same" : "First Look, From the Message Alone"}</h3>
          <FactorList factors={(added.length ? added : (score?.factors ?? [])).slice(0, 4)} layout="flow" />
          {route && (
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-ink-dim">
              {finished && wasRoute && wasRoute !== route.target && <><RoutePill target={wasRoute} /><ArrowRight size={14} aria-label="moved to" /></>}
              <RoutePill target={route.target} />
              {route.slaHours !== null && <span>{route.owner}, {within(route.slaHours).toLowerCase()}</span>}
            </p>
          )}
        </div>

        {ranked && (
          <div className="lp-switch">
            <button type="button" className="s-btn lp-step-btn" aria-label="Previous Lead" disabled={at <= 0} onClick={() => select(ranked[at - 1].lead.id)}><CaretLeft size={16} weight="bold" /></button>
            <select aria-label="Pick a Lead" className="lp-input lp-select" value={lead.id} onChange={(e) => select(e.target.value)}>
              {ranked.map((r) => <option key={r.lead.id} value={r.lead.id}>{r.rank ? `${r.rank}. ` : ""}{r.lead.name}{r.result?.score ? `, ${r.result.score.score}` : ""}</option>)}
            </select>
            <button type="button" className="s-btn lp-step-btn" aria-label="Next Lead" disabled={at >= ranked.length - 1} onClick={() => select(ranked[at + 1].lead.id)}><CaretRight size={16} weight="bold" /></button>
          </div>
        )}
        <div className="lp-act">
          {busy ? (
            <button type="button" className="s-btn s-btn-main" disabled><CircleNotch size={18} weight="bold" className="lp-turn" aria-hidden="true" /> Working…</button>
          ) : enriched && next ? (
            <button type="button" className="s-btn s-btn-main" disabled={running} onClick={() => enrich(next.lead.id)}><Sparkle size={18} /> Enrich Next Lead</button>
          ) : (
            <button type="button" className="s-btn s-btn-main" disabled={running} onClick={() => enrich(lead.id)}><Sparkle size={18} /> {enriched ? "Enrich It Again" : "Enrich This Lead"}</button>
          )}
          {enriched && !progress && (
            <button type="button" className="s-btn lp-small" disabled={running} onClick={() => undoLead(lead.id)}><ArrowCounterClockwise size={16} aria-hidden="true" /> Start Over</button>
          )}
        </div>
      </div>
      {error && <p className="border-t border-edge px-4 py-3 text-bad md:px-6" role="alert">{error}</p>}
      <p className="sr-only" aria-live="polite">{enriched && before && score ? `Enriched. Score ${before.score} is now ${score.score}.` : ""}</p>

      <WorkflowStrip result={result} open={step} onOpen={setStep} />
      <StepPanel step={step} lead={lead} result={result} onImport={onImport} />
    </section>
  );
}
