import type { Metadata } from "next";
import { PROMPT_NOTES } from "@/lib/prompts";

export const metadata: Metadata = {
  title: "Prompts · LeadPilot",
};

export default function PromptsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-lg font-medium tracking-tight text-ink">
          The prompts, verbatim
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-dim">
          These are the exact system prompts live mode sends to Claude, with a
          note on why each is written the way it is. Stage 3 (routing) has no
          prompt on purpose: threshold decisions belong in code the business
          can read and audit, not in a model.
        </p>
      </div>

      {PROMPT_NOTES.map((note) => (
        <section key={note.stage} className="rounded-lg border border-edge bg-panel/60">
          <div className="border-b border-edge px-5 py-3">
            <h2 className="text-sm font-medium text-ink">{note.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-dim">{note.intent}</p>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap px-5 py-4 font-mono text-xs leading-relaxed text-ink-dim">
            {note.system}
          </pre>
        </section>
      ))}

      <p className="rounded-lg border border-edge bg-panel/40 p-4 text-xs leading-relaxed text-ink-dim">
        All three stages force structured JSON with a schema
        (enrich/score/draft return typed objects, parsed and validated
        server-side, with one retry on malformed output). In demo mode these
        prompts are not sent anywhere; deterministic mocks stand in so the
        pipeline is clickable without a key.
      </p>
    </div>
  );
}
