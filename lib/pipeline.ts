import { SEED_LEADS } from "./leads";
import { mockDraft, mockEnrich, mockScore } from "./mock";
import { routeLead } from "./rules";
import type { Lead, LeadResult, RouteTarget, RoutingRules, StageId, Tone } from "./types";

const ALL_DONE: LeadResult["statuses"] = { enrich: "done", score: "done", route: "done", draft: "done" };

/** Every step for one lead with the fixed stand-in logic. No network, no wait. */
export function processLead(lead: Lead, rules: RoutingRules, tone: Tone): LeadResult {
  const enrichment = mockEnrich(lead);
  const score = mockScore(lead, enrichment);
  const route = routeLead(lead, score, rules);
  return {
    statuses: { ...ALL_DONE },
    enrichment,
    score,
    route,
    draft: route.target === "No action" ? undefined : mockDraft(lead, enrichment, score, route, tone),
  };
}

/** The sample leads, already processed, so the first screen is never empty. */
export function processSamples(rules: RoutingRules, tone: Tone): Record<string, LeadResult> {
  return Object.fromEntries(SEED_LEADS.map((lead) => [lead.id, processLead(lead, rules, tone)]));
}

export function isFinished(result: LeadResult | undefined): boolean {
  return !!result?.score && !!result.route && Object.values(result.statuses).every((s) => s === "done");
}

/**
 * What to show after a refresh. Finished results are kept as they were. A
 * sample lead that was never run, or was cut off halfway, is filled in again;
 * an imported one goes back to waiting, because only a run can process it.
 */
export function mergeSaved(
  saved: Record<string, LeadResult>,
  rules: RoutingRules,
  tone: Tone
): Record<string, LeadResult> {
  const merged = processSamples(rules, tone);
  for (const [id, result] of Object.entries(saved)) {
    if (isFinished(result)) merged[id] = result;
    else if (!(id in merged)) {
      const statuses = { ...result.statuses };
      for (const key of Object.keys(statuses) as StageId[]) {
        if (statuses[key] === "running") statuses[key] = "queued";
      }
      merged[id] = { ...result, statuses };
    }
  }
  return merged;
}

export interface RankedLead {
  lead: Lead;
  result?: LeadResult;
  /** 1 is the best lead. Null until the lead has a score. */
  rank: number | null;
}

/** Best score first. Leads still waiting for a score come before everything. */
export function rankLeads(leads: Lead[], results: Record<string, LeadResult>): RankedLead[] {
  const waiting = leads.filter((l) => !results[l.id]?.score);
  const scored = leads
    .filter((l) => results[l.id]?.score)
    .sort((a, b) => results[b.id].score!.score - results[a.id].score!.score);
  return [
    ...waiting.map((lead) => ({ lead, result: results[lead.id], rank: null })),
    ...scored.map((lead, i) => ({ lead, result: results[lead.id], rank: i + 1 })),
  ];
}

export function countRoutes(leads: Lead[], results: Record<string, LeadResult>): Record<RouteTarget, number> {
  const counts: Record<RouteTarget, number> = { AE: 0, SMB: 0, Nurture: 0, "No action": 0 };
  for (const lead of leads) {
    const target = results[lead.id]?.route?.target;
    if (target) counts[target] += 1;
  }
  return counts;
}

/** Splits a message around the phrases that shaped its score, for highlighting. */
export function markPhrases(message: string, phrases: string[]): { text: string; hit: boolean }[] {
  const lower = message.toLowerCase();
  const spans = phrases
    .map((p) => ({ start: lower.indexOf(p.toLowerCase()), length: p.length }))
    .filter((s) => s.start >= 0 && s.length > 0)
    .sort((a, b) => a.start - b.start);
  const parts: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const { start, length } of spans) {
    if (start < at) continue;
    if (start > at) parts.push({ text: message.slice(at, start), hit: false });
    parts.push({ text: message.slice(start, start + length), hit: true });
    at = start + length;
  }
  if (at < message.length) parts.push({ text: message.slice(at), hit: false });
  return parts;
}
