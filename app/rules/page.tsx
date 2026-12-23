"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { ArrowRight, Play } from "@phosphor-icons/react";
import { RoutePill, ScoreRing } from "@/components/lead-parts";
import { countRoutes } from "@/lib/pipeline";
import { routeLead } from "@/lib/rules";
import { usePilot } from "@/lib/store";
import { DEFAULT_RULES, ROUTE_TARGETS, type RouteTarget, type RoutingRules } from "@/lib/types";

export default function RulesPage() {
  const { rules, setRules, leads, results, running, runAll } = usePilot();
  const router = useRouter();

  /** Moving one cutoff past the other pushes it along, so they never cross. */
  const set = (change: Partial<RoutingRules>) => {
    const next = { ...rules, ...change };
    if (change.qualifiedScore !== undefined) next.nurtureScore = Math.min(next.nurtureScore, next.qualifiedScore);
    if (change.nurtureScore !== undefined) next.qualifiedScore = Math.max(next.qualifiedScore, next.nurtureScore);
    setRules(next);
  };

  // Every scored lead, sent through the new rules and compared with where it is now.
  const { before, after, moved } = useMemo(() => {
    const after: Record<RouteTarget, number> = { AE: 0, SMB: 0, Nurture: 0, "No action": 0 };
    const moved: { id: string; name: string; score: number; from: RouteTarget; to: RouteTarget }[] = [];
    for (const lead of leads) {
      const r = results[lead.id];
      if (!r?.score || !r.route) continue;
      const to = routeLead(lead, r.score, rules).target;
      after[to] += 1;
      if (to !== r.route.target) moved.push({ id: lead.id, name: lead.name, score: r.score.score, from: r.route.target, to });
    }
    return { before: countRoutes(leads, results), after, moved };
  }, [leads, results, rules]);

  const isDefault = JSON.stringify(rules) === JSON.stringify(DEFAULT_RULES);
  const { nurtureScore: low, qualifiedScore: high } = rules;

  return (
    <div className="pb-8 pt-7">
      <h1 className="lp-h1">Rules for Who Follows Up</h1>
      <p className="mt-2 max-w-[62ch] text-[16px] text-ink-dim">
        AI gives each lead a score. These rules decide the rest, so the same lead always goes to the same person. Move a
        cutoff to see which leads would change hands.
      </p>

      <section className="s-card mt-5" aria-labelledby="ranges">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ranges" className="s-h2">Score Ranges</h2>
          {moved.length > 0 && <span className="font-semibold text-brand">{moved.length} {moved.length === 1 ? "lead" : "leads"} would move</span>}
        </div>
        <div className="mt-3 flex h-12 gap-1 text-[14px] font-semibold">
          <Band width={low} className="bg-well text-ink-dim">No Follow-Up</Band>
          <Band width={high - low} className="bg-warn-soft text-warn">Stay in Touch</Band>
          <Band width={100 - high} className="bg-good-soft text-good">Sales Call</Band>
        </div>
        <div className="relative mt-1 h-5 text-[14px] text-ink-dim" aria-hidden="true">
          <span className="absolute left-0">0</span>
          {low > 4 && low < 95 && <span className="absolute -translate-x-1/2" style={{ left: `${low}%` }}>{low}</span>}
          {high > 4 && high < 95 && high - low > 4 && <span className="absolute -translate-x-1/2" style={{ left: `${high}%` }}>{high}</span>}
          <span className="absolute right-0">100</span>
        </div>
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <section className="s-card grid gap-5">
          <h2>Cutoffs</h2>
          <NumberRule label="Score for a Sales Call" hint="Leads at or above this go to a salesperson." value={high} min={1} max={100} onChange={(v) => set({ qualifiedScore: v })} />
          <NumberRule label="Score to Stay in Touch" hint="Leads below this get no email and no follow-up." value={low} min={0} max={100} onChange={(v) => set({ nurtureScore: v })} />
          <NumberRule label="Size of a Large Account" hint="Number of people at the company." value={rules.enterpriseSize} min={1} max={100000} sliderMax={2000} step={10} onChange={(v) => set({ enterpriseSize: v })} />
          <div className="grid gap-3 border-t border-edge pt-4 sm:grid-cols-2">
            <TextRule label="Large Accounts Go To" value={rules.aeOwner} onChange={(v) => set({ aeOwner: v })} />
            <TextRule label="Small Accounts Go To" value={rules.smbOwner} onChange={(v) => set({ smbOwner: v })} />
            <TextRule label="Stay in Touch Goes To" value={rules.nurtureOwner} onChange={(v) => set({ nurtureOwner: v })} />
            <button type="button" onClick={() => setRules(DEFAULT_RULES)} disabled={isDefault} className="s-btn self-end">Back to Defaults</button>
          </div>
        </section>

        <section className="s-card" aria-live="polite">
          <h2>{moved.length === 0 ? "No Leads Would Move" : `${moved.length} ${moved.length === 1 ? "Lead" : "Leads"} Would Move`}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-2.5">
            {ROUTE_TARGETS.map((t) => {
              const change = after[t] - before[t];
              return (
                <li key={t} className="rounded-xl border border-edge px-3.5 py-3">
                  <RoutePill target={t} />
                  <p className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-[24px] font-bold leading-none">{after[t]}</span>
                    {change !== 0 && <span className="text-[14px] font-semibold text-brand">{change > 0 ? `▲ ${change} more` : `▼ ${-change} fewer`}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          {moved.length === 0 ? (
            <p className="mt-4 text-ink-dim">Every lead is already where these rules put it.</p>
          ) : (
            <>
              <ul className="mt-4 divide-y divide-edge border-y border-edge">
                {moved.slice(0, 5).map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
                    <ScoreRing score={m.score} size={40} />
                    <Link href={`/lead/${m.id}`} className="mr-auto font-semibold hover:underline">{m.name}</Link>
                    <span className="flex items-center gap-1.5">
                      <RoutePill target={m.from} />
                      <ArrowRight size={14} aria-label="moves to" className="text-ink-dim" />
                      <RoutePill target={m.to} />
                    </span>
                  </li>
                ))}
              </ul>
              {moved.length > 5 && <p className="s-sub mt-2">And {moved.length - 5} more.</p>}
            </>
          )}
          <button
            type="button" disabled={running} className="s-btn s-btn-main mt-4 w-full"
            onClick={() => {
              void runAll();
              router.push("/");
            }}
          >
            <Play size={17} weight="fill" aria-hidden="true" /> Run All Leads With These Rules
          </button>
        </section>
      </div>
    </div>
  );
}

function Band({ width, className, children }: { width: number; className: string; children: string }) {
  if (width <= 0) return null;
  return (
    <div className={`grid min-w-0 place-items-center overflow-hidden rounded-lg px-1 text-center leading-tight ${className}`} style={{ width: `${width}%` }} title={children}>
      <span className={width >= 20 ? "" : width >= 9 ? "max-md:sr-only" : "sr-only"}>{children}</span>
    </div>
  );
}

function NumberRule({ label, hint, value, min, max, sliderMax = max, step = 1, onChange }: {
  label: string; hint: string; value: number; min: number; max: number;
  /** The slider stops here. Larger numbers can still be typed. */
  sliderMax?: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const change = (raw: string) => onChange(Math.max(min, Math.min(max, Math.round(Number(raw) || 0))));
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <span>
          <span className="font-semibold">{label}</span>
          <span className="s-sub block">{hint}</span>
        </span>
        <input type="number" inputMode="numeric" value={value} min={min} max={max} onChange={(e) => change(e.target.value)} aria-label={label} className="lp-input flex-none text-right" style={{ width: 96 }} />
      </div>
      <input
        type="range" value={Math.min(value, sliderMax)} min={sliderMax === max ? min : 0} max={sliderMax} step={step}
        onChange={(e) => change(e.target.value)} aria-label={`${label}, Slider`}
        className="mt-1 h-10 w-full cursor-pointer accent-[var(--brand)]"
      />
    </div>
  );
}

function TextRule({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="lp-label">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="lp-input mt-1" />
    </label>
  );
}
