"use client";

import { useMemo } from "react";
import Link from "next/link";
import { RouteChip } from "@/components/chips";
import { routeLead } from "@/lib/rules";
import { usePilot } from "@/lib/store";
import {
  DEFAULT_RULES,
  ROUTE_TARGETS,
  type RouteTarget,
  type RoutingRules,
} from "@/lib/types";

export default function RulesPage() {
  const { rules, setRules, leads, results } = usePilot();
  const set = (patch: Partial<RoutingRules>) => setRules({ ...rules, ...patch });

  /**
   * The point of editing thresholds is seeing who moves. Every lead that has
   * already been scored is re-routed under both the saved defaults and the
   * current edits, so the cost of a change is visible before it is applied to
   * a real queue.
   */
  const preview = useMemo(() => {
    const counts: Record<RouteTarget, number> = {
      AE: 0,
      SMB: 0,
      Nurture: 0,
      "No action": 0,
    };
    const moved: {
      id: string;
      name: string;
      company: string;
      score: number;
      from: RouteTarget;
      to: RouteTarget;
    }[] = [];

    for (const lead of leads) {
      const score = results[lead.id]?.score;
      if (!score) continue;
      const now = routeLead(lead, score, rules).target;
      const base = routeLead(lead, score, DEFAULT_RULES).target;
      counts[now] += 1;
      if (now !== base) {
        moved.push({
          id: lead.id,
          name: lead.name,
          company: lead.company,
          score: score.score,
          from: base,
          to: now,
        });
      }
    }

    const scored = Object.values(counts).reduce((a, b) => a + b, 0);
    return { counts, moved, scored };
  }, [leads, results, rules]);

  const isDefault =
    JSON.stringify(rules) === JSON.stringify(DEFAULT_RULES);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          Routing rules
        </h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-dim">
          Stage 3 is plain TypeScript, not the model, so it is deterministic and
          auditable. Edits apply to the next run and persist in your browser.
        </p>
      </div>

      {/* Band visualisation: the thresholds as the queue actually sees them */}
      <div className="card p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
            Score bands
          </h2>
          <span className="font-mono text-[10px] text-ink-faint">0 — 100</span>
        </div>
        <div className="mt-3 flex h-8 overflow-hidden rounded-lg border border-edge">
          <Band
            width={rules.nurtureScore}
            className="bg-canvas-2 text-ink-faint"
            label="No action"
          />
          <Band
            width={rules.qualifiedScore - rules.nurtureScore}
            className="bg-warn-soft text-warn"
            label="Nurture"
          />
          <Band
            width={100 - rules.qualifiedScore}
            className="bg-ok-soft text-ok"
            label="Sales-ready"
          />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-faint">
          <span>0</span>
          <span>{rules.nurtureScore}</span>
          <span>{rules.qualifiedScore}</span>
          <span>100</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-5 p-5">
          <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
            Thresholds
          </h2>
          <NumberRule
            label="Sales-ready score"
            hint="At or above this, a human seller gets the lead"
            value={rules.qualifiedScore}
            min={0}
            max={100}
            onChange={(v) => set({ qualifiedScore: v })}
          />
          <NumberRule
            label="Enterprise headcount"
            hint="Sales-ready leads at or above this go to the AE, below it to SMB"
            value={rules.enterpriseSize}
            min={1}
            max={100000}
            sliderMax={2000}
            step={10}
            onChange={(v) => set({ enterpriseSize: v })}
          />
          <NumberRule
            label="Nurture floor"
            hint="Below this, nothing is drafted and nobody is assigned"
            value={rules.nurtureScore}
            min={0}
            max={100}
            onChange={(v) => set({ nurtureScore: v })}
          />
        </section>

        <section className="card space-y-5 p-5">
          <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
            Owners
          </h2>
          <TextRule label="AE owner" value={rules.aeOwner} onChange={(v) => set({ aeOwner: v })} />
          <TextRule label="SMB owner" value={rules.smbOwner} onChange={(v) => set({ smbOwner: v })} />
          <TextRule
            label="Nurture owner"
            value={rules.nurtureOwner}
            onChange={(v) => set({ nurtureOwner: v })}
          />
          <button
            onClick={() => setRules(DEFAULT_RULES)}
            disabled={isDefault}
            className="btn btn-ghost w-full"
          >
            Reset to defaults
          </button>
        </section>
      </div>

      {/* Impact */}
      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
            Impact on the current queue
          </h2>
          <span className="text-[11px] text-ink-faint">
            {preview.scored} scored {preview.scored === 1 ? "lead" : "leads"}
          </span>
        </div>

        {preview.scored === 0 ? (
          <p className="mt-3 text-[12px] text-ink-dim">
            Nothing scored yet.{" "}
            <Link href="/" className="text-accent hover:underline">
              Run the pipeline
            </Link>{" "}
            and this will show exactly which leads your thresholds move.
          </p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ROUTE_TARGETS.map((t) => (
                <div key={t} className="rounded-lg border border-edge bg-canvas-2 px-3 py-2">
                  <RouteChip target={t} />
                  <div className="mt-1.5 font-mono text-lg leading-none tabular-nums text-ink">
                    {preview.counts[t]}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4">
              {preview.moved.length === 0 ? (
                <p className="text-[12px] text-ink-dim">
                  {isDefault
                    ? "These are the default thresholds."
                    : "Your edits do not move any lead in the current queue."}
                </p>
              ) : (
                <>
                  <p className="text-[12px] text-ink-dim">
                    <span className="font-medium text-ink">
                      {preview.moved.length}{" "}
                      {preview.moved.length === 1 ? "lead moves" : "leads move"}
                    </span>{" "}
                    compared with the defaults:
                  </p>
                  <ul className="mt-2 divide-y divide-edge/70 rounded-lg border border-edge">
                    {preview.moved.map((m) => (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
                      >
                        <Link
                          href={`/lead/${m.id}`}
                          className="min-w-0 flex-1 truncate text-[13px] text-ink hover:text-accent"
                        >
                          {m.name}
                          <span className="text-ink-faint"> · {m.company}</span>
                        </Link>
                        <span className="font-mono text-[11px] tabular-nums text-ink-dim">
                          {m.score}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <RouteChip target={m.from} />
                          <span className="text-ink-faint" aria-hidden>
                            →
                          </span>
                          <RouteChip target={m.to} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Band({
  width,
  className,
  label,
}: {
  width: number;
  className: string;
  label: string;
}) {
  if (width <= 0) return null;
  return (
    <div
      className={`flex items-center justify-center overflow-hidden whitespace-nowrap border-r border-edge px-2 text-[10px] font-medium last:border-r-0 ${className}`}
      style={{ width: `${width}%` }}
    >
      {width >= 14 ? label : ""}
    </div>
  );
}

function NumberRule({
  label,
  hint,
  value,
  min,
  max,
  sliderMax,
  step = 1,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  /** Headcount can be typed up to `max`, but a slider spanning 100k is
   *  unusable, so the track covers the range anyone actually drags. */
  sliderMax?: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const trackMax = sliderMax ?? max;
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[13px] font-medium text-ink">{label}</span>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="input w-24 text-right font-mono"
        />
      </div>
      <input
        type="range"
        value={Math.min(value, trackMax)}
        min={min}
        max={trackMax}
        step={step}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
        aria-label={label}
        className="mt-2 w-full accent-[var(--accent)]"
      />
      <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">{hint}</p>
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
    <label className="block">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input mt-1.5"
      />
    </label>
  );
}
