"use client";

import { useState } from "react";
import { AiStep } from "@/components/ai-step";
import { rankLeads } from "@/lib/pipeline";
import { PROMPT_NOTES } from "@/lib/prompts";
import { usePilot } from "@/lib/store";
import { emptyResult, type StageId } from "@/lib/types";

const PROMPTS = PROMPT_NOTES.filter((n) => n.kind === "llm");

export default function PromptsPage() {
  const { leads, results, selectedId, select } = usePilot();
  const [stage, setStage] = useState<StageId>("enrich");
  const note = PROMPTS.find((n) => n.stage === stage)!;
  const ranked = rankLeads(leads, results);
  const { lead, result = emptyResult() } = ranked.find((r) => r.lead.id === selectedId) ?? ranked[0];

  return (
    <div className="pb-8 pt-7">
      <h1 className="lp-h1">What the AI Is Told to Do</h1>
      <p className="mt-2 text-[16px] text-ink-dim">
        The full prompt for each AI step, filled in for one lead. Pick a choice to see the words behind it.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <div className="lp-tabs w-full sm:w-auto" role="group" aria-label="AI Step">
          {PROMPTS.map((n) => (
            <button key={n.stage} type="button" onClick={() => setStage(n.stage)} aria-pressed={stage === n.stage} className="sm:!px-6">{n.title}</button>
          ))}
        </div>
        <select aria-label="Lead" className="lp-input lp-select" style={{ flex: "1 1 260px", maxWidth: 380 }} value={lead.id} onChange={(e) => select(e.target.value)}>
          {ranked.map((r) => <option key={r.lead.id} value={r.lead.id}>{r.lead.name}, {r.lead.title || r.lead.company}</option>)}
        </select>
      </div>

      <section className="s-card mt-4">
        <h2>{note.title}</h2>
        <p className="mb-4 mt-1 text-ink-dim">{note.summary}</p>
        <AiStep key={stage} stage={stage as Exclude<StageId, "route">} lead={lead} result={result} tall />
        <details className="mt-3">
          <summary className="lp-link min-h-10 py-2">Show the Answer Format</summary>
          <p className="s-sub">Claude has to reply in this shape. Anything else is rejected before it reaches the page.</p>
          <pre tabIndex={0} className="lp-json mt-2">{JSON.stringify(note.schema, null, 2)}</pre>
        </details>
      </section>
    </div>
  );
}
