import { describe, expect, it } from "vitest";
import { SEED_LEADS } from "@/lib/leads";
import { mockDraft, mockEnrich, mockScore } from "@/lib/mock";
import { checkEmail } from "@/lib/quality";
import { routeLead } from "@/lib/rules";
import { DEFAULT_RULES, TONES, type Lead, type Tone } from "@/lib/types";

const lead = (over: Partial<Lead> = {}): Lead => ({
  id: "M-1",
  name: "Dana Reyes",
  email: "dana@acme.io",
  company: "Acme",
  title: "VP Engineering",
  companySize: 400,
  source: "pricing page",
  message: "Our Amplitude contract is up in March and we need pricing by end of Q1.",
  ...over,
});

function run(l: Lead, tone: Tone = "direct") {
  const enrichment = mockEnrich(l);
  const score = mockScore(l, enrichment);
  const route = routeLead(l, score, DEFAULT_RULES);
  const draft = mockDraft(l, enrichment, score, route, tone);
  return { enrichment, score, route, draft };
}

describe("mockScore", () => {
  it("rewards an explicit timeline and a named incumbent", () => {
    expect(run(lead()).score.score).toBeGreaterThanOrEqual(DEFAULT_RULES.qualifiedScore);
  });

  it("penalises self-declared low urgency", () => {
    const warm = run(lead()).score.score;
    const cold = run(
      lead({ message: "Just keep me on the newsletter, nothing urgent, maybe next year." })
    ).score.score;
    expect(cold).toBeLessThan(warm);
  });

  describe("disqualifiers override the bands", () => {
    // These are the cases a naive keyword scorer gets wrong: fluent, well
    // written messages that are not leads at all. They must score low enough
    // to drop out of routing entirely, not merely "a bit lower".
    const cases: Array<[string, Partial<Lead>]> = [
      ["a job inquiry", { message: "Are you hiring? Attaching my resume." }],
      ["the wrong product", { message: "Do you guys do websites? Build me a site." }],
      [
        "a student",
        { title: "Student", companySize: 1, message: "Writing a paper on analytics tooling." },
      ],
      [
        "competitor recon",
        { message: "Doing landscape research for a client deck, can't say who." },
      ],
    ];

    for (const [label, over] of cases) {
      it(`drops ${label}`, () => {
        const { score, route } = run(lead(over));
        expect(score.score).toBeLessThan(DEFAULT_RULES.nurtureScore);
        expect(score.intent).toBe("low");
        expect(route.target).toBe("No action");
      });
    }
  });

  it("stays inside 0..100 at both extremes", () => {
    const everySignal = run(
      lead({
        companySize: 100000,
        message:
          "Budget approved, decision by Friday, contract up, procurement ready, want a demo, pricing, migrating off Amplitude this quarter.",
      })
    ).score.score;
    const noSignal = run(
      lead({
        companySize: 1,
        message: "Not ready, nothing urgent, next year maybe, feeling lost and not sure.",
      })
    ).score.score;
    expect(everySignal).toBeLessThanOrEqual(100);
    expect(noSignal).toBeGreaterThanOrEqual(0);
  });

  it("explains itself and says what is missing", () => {
    const { score } = run(lead());
    expect(score.rationale.length).toBeGreaterThan(10);
    expect(score.missing.length).toBeGreaterThan(5);
  });
});

describe("mockDraft", () => {
  it("is deterministic: the same lead and tone give byte-identical output", () => {
    // Demo mode is the only thing most visitors will ever see. If it wobbled
    // between runs, no screenshot or test of it would mean anything.
    const a = run(lead()).draft;
    const b = run(lead()).draft;
    expect(a).toEqual(b);
  });

  it("changes with tone", () => {
    const direct = run(lead(), "direct").draft.body;
    const exec = run(lead(), "executive").draft.body;
    expect(direct).not.toBe(exec);
  });

  it("writes two follow-ups on a schedule, each with its own angle", () => {
    const { followUps } = run(lead()).draft;
    expect(followUps).toHaveLength(2);
    expect(followUps[0].day).toBeLessThan(followUps[1].day);
    for (const f of followUps) {
      expect(f.subject.trim()).not.toBe("");
      expect(f.body.trim()).not.toBe("");
      expect(f.angle.trim()).not.toBe("");
    }
  });

  it("never asks for a meeting on a lead nobody should contact", () => {
    const { route, draft } = run(lead({ message: "Are you hiring? Here is my resume." }));
    expect(route.target).toBe("No action");
    expect(draft.body.toLowerCase()).not.toMatch(/book|calendar|30 minutes/);
  });
});

describe("the demo queue passes its own linter", () => {
  // The pipeline skips drafting for "No action", so those are not held to the
  // email bar -- a lead nobody should contact has no CTA by design.
  const contactable = SEED_LEADS.filter(
    (l) => run(l).route.target !== "No action"
  );

  it("leaves a meaningful number of leads to draft for", () => {
    expect(contactable.length).toBeGreaterThan(10);
  });

  // The app claims every draft clears a published bar. Demo mode is the proof
  // a visitor sees, so a regression in the templates has to break the build.
  it.each(TONES.map((t) => t.id))("every drafted lead scores 100 in %s tone", (tone) => {
    const failures: string[] = [];

    for (const l of contactable) {
      const { draft } = run(l, tone);
      const report = checkEmail({ subject: draft.subject, body: draft.body }, l);
      if (report.score !== 100) {
        const bad = report.checks
          .filter((c) => c.level !== "pass")
          .map((c) => `${c.id}: ${c.detail}`)
          .join("; ");
        failures.push(`${l.id} ${l.name} -> ${report.score}/100 (${bad})`);
      }
    }

    expect(failures).toEqual([]);
  });

  it("quotes whole clauses, never a sentence cut mid-phrase", () => {
    for (const l of SEED_LEADS) {
      const { draft } = run(l);
      for (const quoted of draft.body.match(/"([^"]+)"/g) ?? []) {
        const inner = quoted.slice(1, -1);
        expect(l.message.toLowerCase()).toContain(inner.toLowerCase());
      }
    }
  });

  it("asks for exactly one thing", () => {
    for (const l of contactable) {
      const { draft } = run(l);
      const report = checkEmail({ subject: draft.subject, body: draft.body }, l);
      expect(report.checks.find((c) => c.id === "one-ask")?.level).toBe("pass");
    }
  });
});
