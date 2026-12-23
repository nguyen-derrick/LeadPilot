import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseLeadsCsv } from "@/lib/csv";
import { FIELDS, SAMPLE_FACTS } from "@/lib/details";
import { SEED_LEADS } from "@/lib/leads";
import { mockEnrich, mockScore } from "@/lib/mock";
import { firstLook, messageOnly, newReasons, processLead } from "@/lib/pipeline";
import { buildPrompt, PROMPT_NOTES } from "@/lib/prompts";
import { routeLead } from "@/lib/rules";
import { DEFAULT_RULES, type DetailField, type Lead } from "@/lib/types";
import { markDecisions, markFilled, stepStatus, WORKFLOW } from "@/lib/workflow";

const sample = (name: string) => SEED_LEADS.find((l) => l.name === name)!;
const detail = (lead: Lead, field: DetailField) => mockEnrich(lead).details!.find((d) => d.field === field)!;
const imported = (header: string, row: string) => parseLeadsCsv(`${header}\n${row}`).leads[0];

describe("added details on sample leads", () => {
  it("covers every field once, in order", () => {
    for (const lead of SEED_LEADS) {
      expect(mockEnrich(lead).details!.map((d) => d.field)).toEqual(FIELDS.map((f) => f.id));
    }
  });

  it("has sample facts for sample leads only", () => {
    expect(Object.keys(SAMPLE_FACTS).sort()).toEqual(SEED_LEADS.map((l) => l.id).sort());
  });

  it("moves on to the next source when one is empty", () => {
    expect(detail(sample("Priya Raghavan"), "funding")).toMatchObject({
      value: "Series C, $60M", source: "News", tried: ["Message", "Company Website"],
    });
  });

  it("stops at their own message when it has the answer", () => {
    expect(detail(sample("Fatima Al-Rashid"), "funding")).toMatchObject({ value: "Series A", source: "Message", tried: [] });
    expect(detail(sample("Sofia Lindqvist"), "tools")).toMatchObject({ value: "Amplitude", source: "Message" });
  });

  it("does not mistake someone else's news or a comparison for a fact about the lead", () => {
    // "i saw you raised a series B" and "comparing you against Heap and PostHog"
    expect(detail(sample("Tom Skerritt"), "funding").value).toBeNull();
    expect(detail(sample("Ines Ferrer"), "tools").value).not.toMatch(/heap|posthog/i);
  });

  it("names sources by kind", () => {
    const names = SEED_LEADS.flatMap((l) => mockEnrich(l).details!).flatMap((d) => [d.source, ...d.tried]).filter(Boolean);
    expect([...new Set(names)].sort()).toEqual(
      ["CRM", "Company Name", "Company Website", "Email Domain", "Job Posts", "Job Title", "Lead Form", "Message", "News"].sort()
    );
  });
});

describe("added details on imported leads", () => {
  const bare = imported("Name,Email,Company,Message", "Ana Silva,ana@gmail.com,Wind River Partners,Please send info");

  it("invents nothing when the row says nothing", () => {
    const found = mockEnrich(bare).details!.filter((d) => d.value !== null);
    expect(found.map((d) => d.field)).toEqual(["email"]);
    expect(found[0].value).toBe("Personal, gmail.com");
    expect(mockEnrich(bare).industry).toBe("Unknown");
  });

  it("only lists places inside the row as checked", () => {
    const places = mockEnrich(bare).details!.flatMap((d) => [...d.tried, d.source]).filter(Boolean);
    for (const place of places) expect(["Imported Row", "Message", "Company Name", "Email Domain", "Job Title"]).toContain(place);
  });

  it("does not turn a missing company size into a team of one", () => {
    const score = mockScore(bare, mockEnrich(bare));
    expect(score.factors!.map((f) => f.label)).not.toContain("Very small team");
    const hot = { ...bare, message: "Budget approved, can we get a demo this week?" };
    const route = routeLead(hot, mockScore(hot, mockEnrich(hot)), DEFAULT_RULES);
    expect(route.target).toBe("SMB");
    expect(route.reason).toContain("Company size is not known");
    expect(buildPrompt("enrich", { lead: bare, tone: "direct" }).user).toContain("Company size: unknown");
  });

  it("reads work and personal emails, role level and signals from the row", () => {
    const lead = imported("Name,Email,Company,Title,Notes", 'Bo Lee,bo@lumen.co,Lumen,VP Sales,"Budget approved, replacing Mixpanel"');
    expect(detail(lead, "email").value).toBe("Work, lumen.co");
    expect(detail(lead, "seniority").value).toBe("Vice president level");
    expect(detail(lead, "tools")).toMatchObject({ value: "Mixpanel", source: "Message" });
    expect(detail(lead, "signal").value).toBe("“Budget approved”");
  });

  it("uses details a Clay table already added", () => {
    const lead = imported(
      "Full Name,Work Email,Company Name,Employee Count,Industry,Latest Funding,Technologies",
      'Bo Lee,bo@lumen.co,Lumen,300,Robotics,Series B,"Heap, Slack"'
    );
    expect(detail(lead, "industry")).toMatchObject({ value: "Robotics", source: "Imported Row" });
    expect(detail(lead, "funding")).toMatchObject({ value: "Series B", source: "Imported Row" });
    expect(detail(lead, "tools")).toMatchObject({ value: "Heap, Slack", source: "Imported Row" });
    const labels = processLead(lead, DEFAULT_RULES, "direct").score!.factors!.map((f) => f.label);
    expect(labels).toEqual(expect.arrayContaining(["Larger company", "Has raised funding", "Uses a similar tool today"]));
  });
});

describe("before and after", () => {
  it("works both scores out from the same rules", () => {
    for (const lead of SEED_LEADS) {
      const full = processLead(lead, DEFAULT_RULES, "direct");
      const { enrichment } = full;
      expect(full.before).toEqual(firstLook(lead, DEFAULT_RULES, "direct").score);
      expect(full.before).toEqual(mockScore(lead, messageOnly(enrichment!)));
      expect(full.score).toEqual(mockScore(lead, enrichment!));
      // A change always comes with a reason for it.
      if (full.score!.score !== full.before!.score) expect(newReasons(full.before!, full.score!).length).toBeGreaterThan(0);
    }
  });

  it("raises some leads, lowers others, and changes who follows up", () => {
    const run = (name: string) => processLead(sample(name), DEFAULT_RULES, "direct");
    const up = run("Marcus Deleon");
    expect(up.score!.score).toBeGreaterThan(up.before!.score);
    expect(firstLook(sample("Marcus Deleon"), DEFAULT_RULES, "direct").route!.target).toBe("Nurture");
    expect(up.route!.target).toBe("AE");
    const down = run("April Chen-Dubois");
    expect(down.score!.score).toBeLessThan(down.before!.score);
  });

  it("never rescues a lead that is not a buyer", () => {
    const { before, score } = processLead(sample("Greg Halvorsen"), DEFAULT_RULES, "direct");
    expect(score).toEqual(before);
  });

  it("treats a missing detail as unknown, not as a negative", () => {
    const lead = sample("Priya Raghavan");
    const read = mockEnrich(lead);
    const empty = { ...read, seniority: "unknown" as const, details: read.details!.map((d) => ({ ...d, value: null, source: null })) };
    const nothing = { ...lead, sizeUnknown: true };
    expect(mockScore(nothing, empty).score).toBe(mockScore(nothing, messageOnly(read)).score);
  });
});

describe("the prompt on show", () => {
  it("points only at words that are really in the prompt", () => {
    for (const note of PROMPT_NOTES.filter((n) => n.kind === "llm")) {
      expect(note.decisions.length).toBeGreaterThanOrEqual(3);
      for (const d of note.decisions) expect(note.system, d.title).toContain(d.quote);
      const parts = markDecisions(note.system, note.decisions);
      expect(parts.map((p) => p.text).join("")).toBe(note.system);
      expect(parts.filter((p) => p.mark).length).toBe(note.decisions.length);
    }
  });

  it("highlights the lead's details without changing a character", () => {
    for (const lead of SEED_LEADS) {
      const { user } = buildPrompt("enrich", { lead, tone: "direct" });
      const parts = markFilled(user);
      expect(parts.map((p) => p.text).join("")).toBe(user);
      expect(parts.filter((p) => p.filled).map((p) => p.text)).toEqual(expect.arrayContaining([lead.name, lead.company]));
    }
  });

  it("gives the score prompt the added details", () => {
    const lead = sample("Priya Raghavan");
    const enrichment = mockEnrich(lead);
    expect(buildPrompt("score", { lead, enrichment, tone: "direct" }).user).toContain("funding=Series C, $60M");
    expect(buildPrompt("score", { lead, enrichment: messageOnly(enrichment), tone: "direct" }).user).not.toContain("Added details");
  });
});

/** Records what the server sends to Claude, without sending anything. */
const sent = vi.hoisted(() => [] as { system: string; messages: { content: string }[] }[]);
vi.mock("@anthropic-ai/sdk", () => {
  class Fake {
    messages = {
      parse: async (body: (typeof sent)[number]) => {
        sent.push(body);
        return { stop_reason: "end_turn", parsed_output: { industry: "Logistics", seniority: "vp", useCase: "u", signals: [] } };
      },
    };
  }
  return { default: Fake };
});

describe("the prompt shown is the prompt sent", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    sent.length = 0;
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each(["enrich", "score", "draft"] as const)("%s", async (stage) => {
    const { POST } = await import("@/app/api/pipeline/route");
    const lead = sample("Priya Raghavan");
    const { enrichment, score, route } = processLead(lead, DEFAULT_RULES, "warm");
    const res = await POST(
      new Request("http://test/api/pipeline", {
        method: "POST",
        body: JSON.stringify({ stage, lead, enrichment, score, tone: "warm", rules: DEFAULT_RULES }),
      })
    );
    expect(res.status).toBe(200);
    const shown = buildPrompt(stage, { lead, enrichment, score, route, tone: "warm" });
    expect(sent).toHaveLength(1);
    expect(sent[0].system).toBe(shown.system);
    expect(sent[0].messages).toEqual([{ role: "user", content: shown.user }]);
    if (stage === "enrich") expect((await res.json()).result.details).toHaveLength(FIELDS.length);
  });
});

describe("the workflow strip", () => {
  const [, enrich, , , write, check] = WORKFLOW;

  it("leaves Enrich open to do after a first look, and done after a full run", () => {
    const lead = SEED_LEADS[0];
    expect(stepStatus(enrich, firstLook(lead, DEFAULT_RULES, "direct"))).toBe("queued");
    for (const step of WORKFLOW) expect(stepStatus(step, processLead(lead, DEFAULT_RULES, "direct"))).toBe("done");
  });

  it("skips the email steps when nobody follows up", () => {
    const result = processLead(sample("tyler b"), DEFAULT_RULES, "direct");
    expect(stepStatus(write, result)).toBe("queued");
    expect(stepStatus(check, result)).toBe("queued");
  });
});
