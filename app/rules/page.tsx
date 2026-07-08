"use client";

import { usePilot } from "@/lib/store";
import { DEFAULT_RULES, type RoutingRules } from "@/lib/types";

export default function RulesPage() {
  const { rules, setRules } = usePilot();

  const set = (patch: Partial<RoutingRules>) => setRules({ ...rules, ...patch });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-lg font-medium tracking-tight text-ink">Routing rules</h1>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-dim">
          Routing is plain TypeScript, not the LLM, so it is deterministic and
          auditable. Edits apply to the next pipeline run and persist in your
          browser.
        </p>
      </div>

      <section className="space-y-5 rounded-lg border border-edge bg-panel/60 p-5">
        <NumberRule
          label="Sales-ready score"
          hint="Leads scoring at or above this go to a human seller"
          value={rules.qualifiedScore}
          min={0}
          max={100}
          onChange={(v) => set({ qualifiedScore: v })}
        />
        <NumberRule
          label="Enterprise company size"
          hint="Sales-ready leads at or above this headcount go to the AE, below it to SMB"
          value={rules.enterpriseSize}
          min={1}
          max={100000}
          onChange={(v) => set({ enterpriseSize: v })}
        />
        <NumberRule
          label="Nurture floor"
          hint="Below sales-ready but at or above this enters the nurture sequence; under it, no action"
          value={rules.nurtureScore}
          min={0}
          max={100}
          onChange={(v) => set({ nurtureScore: v })}
        />
      </section>

      <section className="space-y-5 rounded-lg border border-edge bg-panel/60 p-5">
        <TextRule
          label="AE owner"
          value={rules.aeOwner}
          onChange={(v) => set({ aeOwner: v })}
        />
        <TextRule
          label="SMB owner"
          value={rules.smbOwner}
          onChange={(v) => set({ smbOwner: v })}
        />
        <TextRule
          label="Nurture owner"
          value={rules.nurtureOwner}
          onChange={(v) => set({ nurtureOwner: v })}
        />
      </section>

      <div className="flex items-center justify-between rounded-lg border border-edge bg-panel/40 p-4">
        <p className="text-xs leading-relaxed text-ink-dim">
          Current bands: <span className="font-mono text-ink">{rules.qualifiedScore}+</span> sales
          (AE at <span className="font-mono text-ink">{rules.enterpriseSize}+</span> headcount, else SMB) ·{" "}
          <span className="font-mono text-ink">{rules.nurtureScore}–{rules.qualifiedScore - 1}</span> nurture ·
          below <span className="font-mono text-ink">{rules.nurtureScore}</span> no action
        </p>
        <button
          onClick={() => setRules(DEFAULT_RULES)}
          className="shrink-0 rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:text-ink active:scale-[0.98]"
        >
          Reset defaults
        </button>
      </div>
    </div>
  );
}

function NumberRule({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-sm text-ink">{label}</span>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-28 rounded-md border border-edge bg-surface px-2.5 py-1.5 text-right font-mono text-sm text-ink focus-visible:border-accent focus-visible:outline-none"
        />
      </div>
      <p className="mt-1 text-xs text-ink-faint">{hint}</p>
    </label>
  );
}

function TextRule({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="text-sm text-ink">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-56 rounded-md border border-edge bg-surface px-2.5 py-1.5 text-sm text-ink focus-visible:border-accent focus-visible:outline-none"
      />
    </label>
  );
}
