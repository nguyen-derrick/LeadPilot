"use client";

import { Briefcase, Buildings, Check, CircleNotch, CurrencyDollar, EnvelopeSimple, Lightning, Minus, Users, Wrench } from "@phosphor-icons/react";
import { Arrow, Sparkle } from "./icons";
import { FIELDS } from "@/lib/details";
import { usePilot } from "@/lib/store";
import type { Detail, DetailField, Lead, LeadResult } from "@/lib/types";

const ICONS: Record<DetailField, typeof Users> = {
  size: Users, industry: Buildings, seniority: Briefcase, email: EnvelopeSimple,
  funding: CurrencyDollar, tools: Wrench, signal: Lightning,
};

/** Added details, one row per field: what was found, where, and what came up empty on the way. */
export function EnrichTable({ lead, result }: { lead: Lead; result?: LeadResult }) {
  const { probe } = usePilot();
  const details = result?.enrichment?.details;
  const now = probe?.id === lead.id ? probe : null;
  const effects = new Map(result?.before && result.score?.factors?.map((f) => [f.field, f.effect]));
  const found = details?.filter((d) => d.value !== null).length ?? 0;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="lp-label">Added Details</h4>
        <span className="text-[14px] text-ink-dim">{details ? `${found} of ${FIELDS.length} found` : `${FIELDS.length} to find`}</span>
      </div>
      <dl className="lp-table mt-1.5">
        {FIELDS.map(({ id, label }, i) => {
          const detail = details?.find((d) => d.field === id);
          const checking = now?.field === id ? now.source : null;
          const Icon = ICONS[id];
          const state = checking ? "checking" : !detail ? "waiting" : detail.value === null ? "empty" : "found";
          const effect = effects.get(id);
          return (
            <div key={id} data-state={state}>
              <dt><Icon size={17} aria-hidden="true" /> {label}</dt>
              <dd>
                {checking ? <span className="font-medium text-brand">Checking {checking}…</span>
                  : detail ? <Found detail={detail} />
                  : <span className="lp-blank" style={{ width: `${[38, 52, 60, 46, 56, 64, 50][i]}%` }}><span className="sr-only">Not added yet</span></span>}
              </dd>
              <span className="flex items-center justify-end gap-2.5">
                {effect && <span className={effect === "up" ? "text-good" : "text-bad"}><Arrow up={effect === "up"} /></span>}
                {state === "checking" ? <CircleNotch size={18} weight="bold" className="lp-turn text-brand" aria-hidden="true" />
                  : state === "found" ? <span className="lp-tick"><Check size={13} weight="bold" aria-hidden="true" /></span>
                  : <Minus size={16} className="mx-px text-ink-faint" aria-hidden="true" />}
              </span>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function Found({ detail: { value, source, tried, by } }: { detail: Detail }) {
  if (value === null) {
    return (
      <>
        <span className="block text-ink-dim">Not Found</span>
        <span className="lp-source">Checked {tried.join(", ")}</span>
      </>
    );
  }
  return (
    <>
      <span className="block break-words font-semibold">{value}</span>
      <span className="lp-source">
        {by === "ai" && <span className="text-brand"><Sparkle size={12} /><span className="sr-only">Read by AI from </span></span>}
        {tried.map((t) => <s key={t}><span className="sr-only">Not in </span>{t}</s>)}
        <span>{source}</span>
      </span>
    </>
  );
}
