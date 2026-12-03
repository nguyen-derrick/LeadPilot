import { describe, expect, it } from "vitest";
import { SEED_LEADS } from "@/lib/leads";
import { mockDraft, mockEnrich, mockScore } from "@/lib/mock";
import { DRAFT_SYSTEM, PROMPT_NOTES } from "@/lib/prompts";
import { BANNED_PHRASES, SUBJECT_WORD_LIMIT, WORD_LIMIT } from "@/lib/quality";
import { DraftSchema, EnrichmentSchema, ScoreSchema, STAGE_SCHEMAS } from "@/lib/schemas";
import { routeLead } from "@/lib/rules";
import { DEFAULT_RULES, STAGES } from "@/lib/types";

/**
 * Demo mode and live mode have to be interchangeable. These tests pin the
 * seams between them: the mock must satisfy the same schemas the model is
 * constrained to, and the prompt must state the same rules the linter checks.
 */
describe("demo mode satisfies the live-mode schemas", () => {
  it.each(SEED_LEADS.map((l) => [l.id, l] as const))("%s", (_id, lead) => {
    const enrichment = EnrichmentSchema.parse(mockEnrich(lead));
    const score = ScoreSchema.parse(mockScore(lead, enrichment));
    const route = routeLead(lead, score, DEFAULT_RULES);
    DraftSchema.parse(mockDraft(lead, enrichment, score, route, "direct"));
  });
});

describe("the draft prompt and the linter cannot drift", () => {
  it("names every banned phrase the linter rejects", () => {
    // If the prompt stopped listing one, the model would keep writing it and
    // the linter would keep failing it, with no way to tell which is wrong.
    for (const { label } of BANNED_PHRASES) {
      expect(DRAFT_SYSTEM).toContain(label);
    }
  });

  it("states the same limits the linter enforces", () => {
    expect(DRAFT_SYSTEM).toContain(String(WORD_LIMIT));
    expect(DRAFT_SYSTEM).toContain(String(SUBJECT_WORD_LIMIT));
  });
});

describe("the prompts page documents what actually runs", () => {
  it("covers every stage, and only real stages", () => {
    expect(PROMPT_NOTES.map((n) => n.stage).sort()).toEqual(
      STAGES.map((s) => s.id).sort()
    );
  });

  it("agrees with STAGES about which stages call the model", () => {
    for (const note of PROMPT_NOTES) {
      const stage = STAGES.find((s) => s.id === note.stage)!;
      expect(note.kind).toBe(stage.kind);
      // A code stage has no system prompt to show; an LLM stage must have one,
      // and it must be the string the API route actually sends.
      if (stage.kind === "llm") {
        expect(note.system.trim()).not.toBe("");
        expect(note.stage in STAGE_SCHEMAS).toBe(true);
      }
    }
  });

  it("explains each stage's decisions", () => {
    for (const note of PROMPT_NOTES) {
      expect(note.title.trim()).not.toBe("");
      expect(note.summary.trim()).not.toBe("");
      expect(note.decisions.length).toBeGreaterThan(0);
    }
  });
});
