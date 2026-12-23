"use client";

import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Fork, Sparkle } from "@/components/icons";
import { PROMPT_NOTES } from "@/lib/prompts";

export default function PromptsPage() {
  const [active, setActive] = useState(PROMPT_NOTES[0].stage);
  const note = PROMPT_NOTES.find((n) => n.stage === active) ?? PROMPT_NOTES[0];
  const ai = note.kind === "llm";

  return (
    <div className="pb-8 pt-7">
      <h1 className="lp-h1">What the AI Is Told to Do</h1>
      <p className="mt-2 max-w-[62ch] text-[16px] text-ink-dim">
        The exact instructions Claude gets at each step, and the thinking behind them. Choosing who follows up is a rule,
        so it has no prompt.
      </p>

      <div className="lp-tabs mt-5" role="group" aria-label="Pipeline Step">
        {PROMPT_NOTES.map((n) => (
          <button key={n.stage} type="button" onClick={() => setActive(n.stage)} aria-pressed={active === n.stage}>
            {n.title}
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section className="s-card">
          <h2 className="flex items-center gap-2">
            <span className={ai ? "text-brand" : ""}>{ai ? <Sparkle size={20} /> : <Fork size={20} />}</span>
            {note.title}
          </h2>
          <p className="mt-2">{note.summary}</p>
          <h3 className="lp-label mt-4">Why It Works This Way</h3>
          <ul className="mt-2 grid gap-2.5 pl-4 marker:text-brand" style={{ listStyle: "disc" }}>
            {note.decisions.map((d) => <li key={d} className="text-ink-dim">{d}</li>)}
          </ul>
        </section>

        <section className="s-card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="s-h2">{ai ? "The Prompt" : "The Default Rules"}</h2>
            <CopyButton key={note.stage} label="Copy" text={note.system} />
          </div>
          <pre tabIndex={0} className="mt-3 max-h-[560px] overflow-auto whitespace-pre-wrap rounded-xl bg-well p-4 font-mono text-[14px] leading-relaxed">
            {note.system}
          </pre>
          {note.schema != null && (
            <details className="mt-3">
              <summary className="lp-link min-h-10 py-2">Show the Answer Format</summary>
              <p className="s-sub">Claude has to reply in this shape. Anything else is rejected before it reaches the page.</p>
              <pre tabIndex={0} className="mt-2 max-h-[420px] overflow-auto rounded-xl bg-well p-4 font-mono text-[13px] leading-relaxed">
                {JSON.stringify(note.schema, null, 2)}
              </pre>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}
