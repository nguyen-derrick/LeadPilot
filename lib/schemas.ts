import * as z from "zod/v4";

/**
 * Zod schemas are the single source of truth for every stage's output:
 * the SDK turns them into the JSON schema it constrains the model with, and
 * validates the reply against them before the route returns. A malformed or
 * drifted response therefore fails at the boundary instead of halfway down
 * the UI.
 */

export const EnrichmentSchema = z.object({
  industry: z.string(),
  seniority: z.enum([
    "c-level",
    "vp",
    "director",
    "manager",
    "ic",
    "student",
    "unknown",
  ]),
  useCase: z.string(),
  signals: z.array(z.string()).max(4),
});

export const ScoreSchema = z.object({
  score: z.number().int().min(0).max(100),
  intent: z.enum(["high", "medium", "low"]),
  rationale: z.string(),
  missing: z.string(),
  factors: z
    .array(z.object({ label: z.string(), effect: z.enum(["up", "down"]) }))
    .max(8),
});

export const DraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
  followUps: z
    .array(
      z.object({
        day: z.number().int(),
        angle: z.string(),
        subject: z.string(),
        body: z.string(),
      })
    )
    .length(2),
});

export const STAGE_SCHEMAS = {
  enrich: EnrichmentSchema,
  score: ScoreSchema,
  draft: DraftSchema,
} as const;
