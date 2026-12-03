"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { PROMPT_NOTES } from "@/lib/prompts";

export default function PromptsPage() {
  const [active, setActive] = useState(PROMPT_NOTES[0].stage);
  const [copied, setCopied] = useState(false);
  const note = PROMPT_NOTES.find((n) => n.stage === active) ?? PROMPT_NOTES[0];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(note.system);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked; the text is selectable */
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          The prompts, verbatim
        </h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-dim">
          Exactly what live mode sends to Claude, with the reasoning behind each
          choice. Stage 3 has no prompt on purpose: threshold decisions belong in
          code the business can read and audit.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border border-edge bg-panel p-1">
        {PROMPT_NOTES.map((n, i) => (
          <button
            key={n.stage}
            onClick={() => setActive(n.stage)}
            aria-pressed={active === n.stage}
            className={`flex-1 rounded-[6px] px-3 py-2 text-[13px] font-medium transition-colors ${
              active === n.stage
                ? "bg-canvas-2 text-ink"
                : "text-ink-dim hover:text-ink"
            }`}
          >
            <span className="font-mono text-[10px] text-ink-faint">{i + 1}</span>{" "}
            {n.title}
          </button>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-edge bg-panel-2 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink">{note.title}</h2>
            <span
              className={`chip ${
                note.kind === "llm"
                  ? "border-violet/25 bg-violet-soft text-violet"
                  : "border-edge bg-canvas-2 text-ink-dim"
              }`}
            >
              {note.kind === "llm" ? "model call" : "TypeScript"}
            </span>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-dim">
            {note.summary}
          </p>
        </div>

        <div className="border-b border-edge px-5 py-4">
          <h3 className="text-[10px] font-medium uppercase tracking-wide text-ink-faint">
            Why it is written this way
          </h3>
          <ul className="mt-2 space-y-2">
            {note.decisions.map((d) => (
              <li key={d} className="flex gap-2.5 text-[12px] leading-relaxed text-ink-dim">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative">
          <div className="flex items-center justify-between border-b border-edge bg-canvas-2/50 px-5 py-2">
            <span className="font-mono text-[10px] uppercase tracking-wide text-ink-faint">
              {note.kind === "llm" ? "system prompt" : "lib/rules.ts"}
            </span>
            <button onClick={copy} className="btn btn-quiet px-2 py-1 text-[11px]">
              {copied ? <Check size={12} weight="bold" /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap px-5 py-4 font-mono text-[11.5px] leading-relaxed text-ink-dim">
            {note.system}
          </pre>
        </div>

        {note.schema != null && (
          <div className="border-t border-edge">
            <div className="border-b border-edge bg-canvas-2/50 px-5 py-2">
              <span className="font-mono text-[10px] uppercase tracking-wide text-ink-faint">
                output schema — constrains generation and validates the reply
              </span>
            </div>
            <pre className="overflow-x-auto px-5 py-4 font-mono text-[11px] leading-relaxed text-ink-dim">
              {JSON.stringify(note.schema, null, 2)}
            </pre>
          </div>
        )}
      </section>

      <p className="card p-4 text-[12px] leading-relaxed text-ink-dim">
        Each model stage is called with structured outputs: the Zod schema in{" "}
        <code className="font-mono text-ink">lib/schemas.ts</code> both
        constrains generation and validates the reply, so a stage either returns
        well-formed data or fails at the boundary. Draft output is then run
        through the same deterministic linter the composer shows, which shares
        its banned-phrase list with the drafting prompt so the two cannot drift
        apart. In demo mode nothing is sent anywhere — heuristic mocks stand in
        so the pipeline is clickable without a key.
      </p>
    </div>
  );
}
