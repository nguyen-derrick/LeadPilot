import { describe, expect, it } from "vitest";
import { SEED_LEADS } from "@/lib/leads";
import { countRoutes, isFinished, markPhrases, mergeSaved, processLead, processSamples, rankLeads } from "@/lib/pipeline";
import { checkEmail } from "@/lib/quality";
import { DEFAULT_RULES, emptyResult, type LeadResult } from "@/lib/types";

const samples = processSamples(DEFAULT_RULES, "direct");

describe("the first screen", () => {
  it("has a finished result for every sample lead", () => {
    for (const lead of SEED_LEADS) expect(isFinished(samples[lead.id])).toBe(true);
  });

  it("leads with one clear best lead", () => {
    const [first, second] = rankLeads(SEED_LEADS, samples);
    expect(first.rank).toBe(1);
    expect(first.lead.name).toBe("Priya Raghavan");
    expect(first.result!.score!.score).toBeGreaterThan(second.result!.score!.score);
    expect(first.result!.draft!.body).toContain("Does Tuesday or Thursday afternoon work for 30 minutes?");
  });

  it("writes no email for a lead nobody will follow up with", () => {
    for (const lead of SEED_LEADS) {
      const { route, draft } = samples[lead.id];
      expect(draft === undefined).toBe(route!.target === "No action");
    }
  });

  it("counts every lead once", () => {
    const total = Object.values(countRoutes(SEED_LEADS, samples)).reduce((a, b) => a + b, 0);
    expect(total).toBe(SEED_LEADS.length);
  });

  it("writes follow-ups that pass their own checks", () => {
    for (const lead of SEED_LEADS) {
      for (const f of samples[lead.id].draft?.followUps ?? []) {
        const report = checkEmail(f, lead, true);
        expect(report.total).toBe(4);
        expect(report.score, `${lead.name} day ${f.day}`).toBe(100);
      }
    }
  });
});

describe("rankLeads", () => {
  it("puts leads waiting for a score first, without a rank", () => {
    const extra = { ...SEED_LEADS[0], id: "NEW" };
    const ranked = rankLeads([...SEED_LEADS, extra], samples);
    expect(ranked[0]).toMatchObject({ lead: { id: "NEW" }, rank: null });
    expect(ranked[1].rank).toBe(1);
  });
});

describe("mergeSaved", () => {
  const id = SEED_LEADS[0].id;

  it("fills in every sample lead when nothing was saved", () => {
    expect(mergeSaved({}, DEFAULT_RULES, "direct")).toEqual(samples);
  });

  it("keeps a finished result, including hand edits", () => {
    const edited: LeadResult = { ...samples[id], edited: true, draft: { ...samples[id].draft!, subject: "Mine" } };
    expect(mergeSaved({ [id]: edited }, DEFAULT_RULES, "direct")[id]).toBe(edited);
  });

  it("processes a sample lead again when a refresh cut it off", () => {
    const cut: LeadResult = { ...emptyResult(), statuses: { enrich: "done", score: "running", route: "queued", draft: "queued" } };
    expect(isFinished(mergeSaved({ [id]: cut }, DEFAULT_RULES, "direct")[id])).toBe(true);
  });

  it("puts an imported lead back to waiting when a refresh cut it off", () => {
    const cut: LeadResult = { ...emptyResult(), statuses: { enrich: "running", score: "queued", route: "queued", draft: "queued" } };
    expect(mergeSaved({ X: cut }, DEFAULT_RULES, "direct").X.statuses.enrich).toBe("queued");
  });

  it("uses the visitor's own rules", () => {
    const strict = { ...DEFAULT_RULES, qualifiedScore: 100, nurtureScore: 100 };
    const merged = mergeSaved({}, strict, "direct");
    expect(countRoutes(SEED_LEADS, merged)["No action"]).toBe(SEED_LEADS.length);
  });
});

describe("markPhrases", () => {
  it("splits a message without losing a character", () => {
    for (const lead of SEED_LEADS) {
      const { enrichment } = processLead(lead, DEFAULT_RULES, "direct");
      const parts = markPhrases(lead.message, enrichment!.signals);
      expect(parts.map((p) => p.text).join("")).toBe(lead.message);
      // Signals are copied word for word, so each message with one gets a highlight.
      if (enrichment!.signals.length) expect(parts.some((p) => p.hit)).toBe(true);
    }
  });

  it("ignores phrases that are missing or overlap", () => {
    expect(markPhrases("budget approved", ["budget approved", "approved", "nope"])).toEqual([
      { text: "budget approved", hit: true },
    ]);
  });
});
