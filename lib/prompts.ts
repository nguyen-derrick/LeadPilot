import type { Enrichment, Lead } from "./types";

/**
 * The actual prompts used in live mode, exported so the Prompts page can
 * render them verbatim. Each stage forces structured JSON via a schema.
 */

export const VENDOR_CONTEXT = `You work for Traceview, a product analytics platform (funnels, retention cohorts, session replay, mobile SDKs, warehouse export). Ideal customers are product and growth teams at software companies with 20+ employees. Not a fit: agencies reselling, students, job seekers, or requests unrelated to product analytics.`;

function leadBlock(lead: Lead): string {
  return [
    `Name: ${lead.name}`,
    `Email: ${lead.email}`,
    `Company: ${lead.company}`,
    `Title: ${lead.title}`,
    `Company size: ${lead.companySize}`,
    `Source: ${lead.source}`,
    `Message: """${lead.message}"""`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Stage 1: Enrich
// ---------------------------------------------------------------------------

export const ENRICH_SYSTEM = `${VENDOR_CONTEXT}

You enrich raw inbound leads. Infer the missing firmographic context from what is actually present in the fields: the email domain, the company name, the title, and the message. Do not invent specifics the text cannot support; when the signal is thin, say "unknown" or describe the uncertainty in the use case.`;

export function enrichUserPrompt(lead: Lead): string {
  return `Enrich this inbound lead.\n\n${leadBlock(lead)}\n\nReturn industry (short phrase), seniority (one of: c-level, vp, director, manager, ic, student, unknown), and the likely use case in one sentence.`;
}

export const ENRICH_SCHEMA = {
  type: "object",
  properties: {
    industry: { type: "string" },
    seniority: {
      type: "string",
      enum: ["c-level", "vp", "director", "manager", "ic", "student", "unknown"],
    },
    useCase: { type: "string" },
  },
  required: ["industry", "seniority", "useCase"],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Stage 2: Score
// ---------------------------------------------------------------------------

export const SCORE_SYSTEM = `${VENDOR_CONTEXT}

You score inbound leads 0-100 for sales-readiness. Calibration guide:
- 85-100: clear buying intent, timeline or budget mentioned, ICP fit
- 70-84: strong fit and interest, some urgency signals
- 40-69: plausible future fit, weak urgency (research mode, "next year")
- 15-39: poor fit or unclear intent (students, vague curiosity)
- 0-14: not a lead (job seekers, spam, competitors doing recon, wrong product)

Competitor employees researching the space score under 15 regardless of how technical their questions are. Be honest in the rationale; it is shown to the sales rep.`;

export function scoreUserPrompt(lead: Lead, enrichment: Enrichment): string {
  return `Score this lead.\n\n${leadBlock(lead)}\n\nEnrichment: industry=${enrichment.industry}; seniority=${enrichment.seniority}; use case=${enrichment.useCase}\n\nReturn score (0-100 integer), intent (high/medium/low), and a one-sentence rationale.`;
}

export const SCORE_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer" },
    intent: { type: "string", enum: ["high", "medium", "low"] },
    rationale: { type: "string" },
  },
  required: ["score", "intent", "rationale"],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Stage 4: Draft (stage 3, routing, is rules-based TypeScript, not a prompt)
// ---------------------------------------------------------------------------

export const DRAFT_SYSTEM = `${VENDOR_CONTEXT}

You draft the first-touch reply to an inbound lead. Hard rules:
- 80 words maximum, greeting and sign-off included
- Reference something specific from THEIR message in the first sentence
- One clear next step, matched to their ask (call, docs, pricing answer)
- No hype words, no "I hope this finds you well", no exclamation marks
- If they asked a direct factual question, acknowledge it and promise the answer on the call or link the resource
- Sign as Alex from Traceview`;

export function draftUserPrompt(lead: Lead, enrichment: Enrichment): string {
  return `Draft the first-touch email.\n\n${leadBlock(lead)}\n\nEnrichment: ${enrichment.useCase}\n\nReturn the email body only.`;
}

export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    email: { type: "string" },
  },
  required: ["email"],
  additionalProperties: false,
} as const;

export const PROMPT_NOTES: {
  stage: string;
  title: string;
  intent: string;
  system: string;
  example: string;
}[] = [
  {
    stage: "enrich",
    title: "Stage 1 · Enrich",
    intent:
      "Grounding rule ('do not invent specifics the text cannot support') keeps the model from hallucinating firmographics on thin leads; the seniority enum makes downstream logic reliable.",
    system: ENRICH_SYSTEM,
    example: enrichUserPrompt({
      id: "example",
      name: "Sofia Lindqvist",
      email: "sofia@arclightgames.io",
      company: "Arclight Games",
      title: "Head of Growth",
      companySize: 45,
      source: "pricing page",
      message: "We do ~40M events/mo across two mobile titles...",
    }),
  },
  {
    stage: "score",
    title: "Stage 2 · Score",
    intent:
      "An explicit calibration rubric beats 'score this lead' by a mile: without the bands, models cluster everything 60-80. The competitor clause exists because recon messages are often the most technically fluent ones in the queue.",
    system: SCORE_SYSTEM,
    example: "Score this lead. [lead fields] + [enrichment] → {score, intent, rationale}",
  },
  {
    stage: "draft",
    title: "Stage 4 · Draft",
    intent:
      "The 80-word cap and 'reference their message in sentence one' rule are the whole game; everything else is banning the reflexes that make sales email sound like sales email.",
    system: DRAFT_SYSTEM,
    example: "Draft the first-touch email. [lead fields] + [use case] → {email}",
  },
];
