// Relative imports and no alias, so this file runs under the vitest setup on
// the tests-and-ci branch without needing any config of its own.
import { describe, expect, it } from "vitest";
import { isLead, isResult, KEYS, readRules, readTone } from "../persisted";
import { DEFAULT_RULES } from "../types";

const statuses = { enrich: "done", score: "done", route: "done", draft: "done" };

/** Exactly what the pre-redesign build left in sessionStorage. */
const LEGACY_RESULT = {
  statuses,
  enrichment: { industry: "Fintech", seniority: "vp", useCase: "Funnels" },
  score: { score: 88, intent: "high", rationale: "Explicit timeline." },
  route: { target: "AE", owner: "Marisol Vega", reason: "Score 88 >= 70" },
  draft: { email: "Hi Priya,\n\nSaw your note.\n\nAlex" },
};

const email = (subject: string) => ({ subject, body: "body" });

const CURRENT_RESULT = {
  statuses,
  enrichment: { industry: "Fintech", seniority: "vp", useCase: "Funnels", signals: ["a"] },
  score: { score: 88, intent: "high", rationale: "r", missing: "m" },
  route: { target: "AE", owner: "Marisol Vega", reason: "r", slaHours: 1 },
  draft: {
    ...email("s"),
    tone: "direct",
    followUps: [
      { ...email("f1"), day: 3, angle: "a" },
      { ...email("f2"), day: 8, angle: "a" },
    ],
  },
};

/** A deep clone typed loosely, so a test can delete one nested field. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clone = (): any => structuredClone(CURRENT_RESULT);

describe("storage keys", () => {
  it("are versioned, so a shape change cannot collide with what a browser already holds", () => {
    for (const key of Object.values(KEYS)) expect(key).toMatch(/^leadpilot\.v\d+\./);
  });
});

describe("isResult", () => {
  it("accepts a result this build wrote", () => {
    expect(isResult(CURRENT_RESULT)).toBe(true);
  });

  it("rejects the pre-redesign result that white-screened the lead page", () => {
    // Its draft was { email }, and its enrichment had no signals. The lead
    // page reads enrichment.signals.length and draft.followUps unguarded, so
    // restoring this threw "Cannot read properties of undefined".
    expect(isResult(LEGACY_RESULT)).toBe(false);
  });

  it("accepts a half-run lead, because queued stages are legitimate", () => {
    expect(isResult({ statuses: { ...statuses, draft: "queued" } })).toBe(true);
  });

  it("rejects an unknown stage status", () => {
    expect(isResult({ statuses: { ...statuses, draft: "finished" } })).toBe(false);
  });

  describe("rejects a result missing a field the UI reads unguarded", () => {
    it("enrichment.signals", () => {
      const r = clone();
      delete r.enrichment.signals;
      expect(isResult(r)).toBe(false);
    });
    it("score.missing", () => {
      const r = clone();
      delete r.score.missing;
      expect(isResult(r)).toBe(false);
    });
    it("draft.followUps", () => {
      const r = clone();
      delete r.draft.followUps;
      expect(isResult(r)).toBe(false);
    });
    it("draft.body", () => {
      const r = clone();
      delete r.draft.body;
      expect(isResult(r)).toBe(false);
    });
    it("a follow-up's day", () => {
      const r = clone();
      delete r.draft.followUps[0].day;
      expect(isResult(r)).toBe(false);
    });
    it("statuses", () => {
      const r = clone();
      delete r.statuses;
      expect(isResult(r)).toBe(false);
    });
  });

  it("accepts results with or without score factors, but not malformed ones", () => {
    const r = clone();
    r.score.factors = [{ label: "Has a deadline", effect: "up" }];
    expect(isResult(r)).toBe(true);
    r.score.factors = ["Has a deadline"];
    expect(isResult(r)).toBe(false);
    r.score.factors = "Has a deadline";
    expect(isResult(r)).toBe(false);
  });

  it("rejects a draft with the wrong number of follow-ups, which the tabs index into", () => {
    const r = clone();
    r.draft.followUps = [r.draft.followUps[0]];
    expect(isResult(r)).toBe(false);
  });

  it("allows a null SLA, which is how 'No action' is stored", () => {
    const r = clone();
    r.route.slaHours = null;
    expect(isResult(r)).toBe(true);
  });

  it.each([null, undefined, 0, "", "{}", [], { statuses: "done" }])("rejects %o", (value) => {
    expect(isResult(value)).toBe(false);
  });
});

describe("isLead", () => {
  const lead = {
    id: "L-1",
    name: "N",
    email: "e@x.io",
    company: "C",
    title: "T",
    companySize: 10,
    source: "demo request",
    message: "m",
  };

  it("accepts a lead", () => {
    expect(isLead(lead)).toBe(true);
  });

  it("rejects a headcount that arrived as a string", () => {
    expect(isLead({ ...lead, companySize: "10" })).toBe(false);
  });

  it("rejects a lead with no id, which would break every lookup", () => {
    const { id: _id, ...rest } = lead;
    expect(isLead(rest)).toBe(false);
  });
});

describe("saved settings", () => {
  it("keeps valid rules and replaces the rest with defaults", () => {
    expect(readRules({ qualifiedScore: 80, enterpriseSize: "200", aeOwner: 5, extra: true })).toEqual({
      ...DEFAULT_RULES,
      qualifiedScore: 80,
    });
  });

  it.each([null, undefined, "x", 4, []])("uses the defaults for %o", (value) => {
    expect(readRules(value)).toEqual(DEFAULT_RULES);
  });

  it("only accepts a tone this build knows", () => {
    expect(readTone("warm")).toBe("warm");
    expect(readTone("pirate")).toBeNull();
    expect(readTone(null)).toBeNull();
  });
});
