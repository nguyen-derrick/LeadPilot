import { BANNED_PHRASES, WORD_LIMIT } from "./quality";
import type { Enrichment, Lead, RouteDecision, Score, Tone } from "./types";

/**
 * The prompts used in live mode, exported so the Prompts page can render them
 * verbatim. Every stage forces structured JSON against a schema.
 */

export const VENDOR_CONTEXT = `You work inbound for Traceview, a product analytics platform: funnels, retention cohorts, session replay, mobile SDKs, and warehouse export. Customers are product, growth, and data teams at software companies, typically 20+ employees. Not a fit: agencies reselling analytics, students, job seekers, and anything unrelated to product analytics.`;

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

You enrich raw inbound leads. Work only from what is in the fields: the email domain, the company name, the title, and the message. Infer; do not invent. If the signal is thin, return "unknown" and say so in the use case rather than producing a confident guess.

Return:
- industry: a short noun phrase ("Logistics software", "Mobile gaming"), or "Unknown".
- seniority: exactly one of c-level, vp, director, manager, ic, student, unknown. Map unusual titles onto this set; a cofounder of a six-person company is c-level.
- useCase: one sentence on what they would actually use the product for. If they would not use it at all (job seeker, student, competitor), say that plainly instead.
- signals: 2-4 short fragments quoted or closely paraphrased from their own message that a rep would want to see at a glance ("contract up in March", "~40M events/mo"). Never fabricate a signal; return fewer rather than inventing one.`;

export function enrichUserPrompt(lead: Lead): string {
  return `Enrich this inbound lead.\n\n${leadBlock(lead)}`;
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
    signals: { type: "array", items: { type: "string" }, maxItems: 4 },
  },
  required: ["industry", "seniority", "useCase", "signals"],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Stage 2: Score
// ---------------------------------------------------------------------------

export const SCORE_SYSTEM = `${VENDOR_CONTEXT}

You score inbound leads 0-100 for sales-readiness. The score drives automated routing, so calibration matters more than charity.

Bands:
- 85-100: explicit buying intent. A timeline, a budget, a contract end date, or a named incumbent they are replacing.
- 70-84: strong ICP fit and real interest, but no date attached.
- 40-69: plausible some day. Research mode, "next year", exploring the category.
- 15-39: poor fit or unclear intent. Tiny teams with no budget, vague curiosity, wrong department.
- 0-14: not a lead. Job seekers, spam, students, competitors doing recon, wrong product entirely.

Rules that override the bands:
- Competitor employees researching the space score under 15 no matter how fluent the question. Recon is usually the most technically impressive message in the queue; that is the tell, not a qualification.
- A student or academic request scores under 15 even when the use case is real.
- Company size is a fit input, not an intent input. A 12-person team with budget approved outranks a 5,000-person team browsing an ebook.
- Do not reward politeness, length, or correct spelling. A typo-ridden message with a contract end date is a better lead than a polished one without.

The rationale is read by the rep who has to act on it, so be concrete and honest: name the signal that drove the score. "missing" names the single piece of information that would most move this score, in a few words.`;

export function scoreUserPrompt(lead: Lead, enrichment: Enrichment): string {
  return `Score this lead.\n\n${leadBlock(lead)}\n\nEnrichment: industry=${enrichment.industry}; seniority=${enrichment.seniority}; use case=${enrichment.useCase}; signals=${enrichment.signals.join(" | ") || "none"}`;
}

export const SCORE_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 0, maximum: 100 },
    intent: { type: "string", enum: ["high", "medium", "low"] },
    rationale: { type: "string" },
    missing: { type: "string" },
  },
  required: ["score", "intent", "rationale", "missing"],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Stage 4: Draft (stage 3, routing, is rules-based TypeScript, not a prompt)
// ---------------------------------------------------------------------------

const TONE_GUIDE: Record<Tone, string> = {
  direct:
    "Direct: plain sentences, no warm-up, no adjectives you would not use out loud. Three or four sentences.",
  warm:
    "Warm: one human beat acknowledging their situation before the substance. Still no filler, still under the word cap.",
  technical:
    "Technical: speak to someone who will read the docs. Name the specific mechanism (SDK, event volume, schema, export) rather than the benefit.",
  executive:
    "Executive: lead with the outcome and the cost of the status quo. Three sentences maximum. No feature names.",
};

/**
 * The CTA ladder. The ask has to match how hot the lead is: pushing a
 * 45-scoring researcher toward a sales call is how inbound gets burned, and
 * sending a lead with budget approved a link to a blog post is worse.
 */
const CTA_LADDER = `Match the ask to the routing band:
- AE (sales-ready, larger team): propose a specific 30-minute call and name two concrete windows.
- SMB (sales-ready, smaller team): offer a 20-minute walkthrough, or answer their question outright if it is answerable in one line.
- Nurture (not ready): do not ask for a meeting. Send the one resource that answers what they asked, and leave the door open.`;

const BANNED_LIST = BANNED_PHRASES.map((p) => p.label).join(", ");

export const DRAFT_SYSTEM = `${VENDOR_CONTEXT}

You write the first-touch reply to an inbound lead, plus two follow-ups. You are writing as Alex, an account executive at Traceview. You are replying to someone who contacted us, so you have permission to be useful and no licence to be generic.

Hard rules for the first email:
- ${WORD_LIMIT} words maximum for the body, greeting and sign-off included.
- The first sentence must refer to something specific they wrote. Not their company name alone -- the actual thing they said. If their message gave you nothing specific, say honestly that you want to understand their setup, and ask one question.
- Exactly one ask. One question mark, or none plus a clear next step.
- If they asked a direct factual question, answer it or commit to a specific answer. Never ignore a question to pitch a meeting.
- No exclamation marks. No em-dashes. Never use any of these phrases: ${BANNED_LIST}.
- Sign off as "Alex" on its own line, then "Traceview".

Subject lines: ${7} words maximum, lowercase except proper nouns, no promotional words. It should read like a reply from a person, not a campaign. Good: "your 40M events question". Bad: "Unlock Deeper Insights With Traceview!".

${CTA_LADDER}

Follow-ups: write two, each with its own subject and angle.
- Follow-up 1 lands 3 days later. It must add something the first email did not say -- a relevant number, a comparable team, a specific answer. Never "just bumping this".
- Follow-up 2 lands 8 days later. It is a close-the-loop note: short, no pressure, easy to say no to, and it makes clear you will stop.
- Each follow-up body is 60 words maximum.

Write for someone who gets thirty of these a week and deletes twenty-eight.`;

export function draftUserPrompt(
  lead: Lead,
  enrichment: Enrichment,
  score: Score,
  route: RouteDecision,
  tone: Tone
): string {
  return [
    `Draft the first-touch email and two follow-ups.`,
    ``,
    leadBlock(lead),
    ``,
    `Enrichment: ${enrichment.useCase}`,
    `Signals they gave us: ${enrichment.signals.join(" | ") || "none"}`,
    `Score: ${score.score}/100 (${score.intent} intent). ${score.rationale}`,
    `Routing band: ${route.target} — use the matching ask.`,
    ``,
    `Tone: ${TONE_GUIDE[tone]}`,
  ].join("\n");
}

export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    subject: { type: "string" },
    body: { type: "string" },
    followUps: {
      type: "array",
      minItems: 2,
      maxItems: 2,
      items: {
        type: "object",
        properties: {
          day: { type: "integer" },
          angle: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
        },
        required: ["day", "angle", "subject", "body"],
        additionalProperties: false,
      },
    },
  },
  required: ["subject", "body", "followUps"],
  additionalProperties: false,
} as const;

// ---------------------------------------------------------------------------
// Prompts page content
// ---------------------------------------------------------------------------

export interface PromptNote {
  stage: string;
  title: string;
  kind: "llm" | "code";
  summary: string;
  decisions: string[];
  system: string;
  schema: unknown;
}

export const PROMPT_NOTES: PromptNote[] = [
  {
    stage: "enrich",
    title: "Enrich",
    kind: "llm",
    summary:
      "Turns seven raw fields into firmographics the next two stages can rely on.",
    decisions: [
      "A closed seniority enum, so routing code can branch on it without string matching.",
      "An explicit anti-invention rule. Thin leads are where enrichment hallucinates, and a fabricated industry silently corrupts the score downstream.",
      "Signals are quoted fragments, not summaries, so the rep can see the evidence rather than trusting the label.",
    ],
    system: ENRICH_SYSTEM,
    schema: ENRICH_SCHEMA,
  },
  {
    stage: "score",
    title: "Score",
    kind: "llm",
    summary: "Produces the 0-100 number that the routing rules consume.",
    decisions: [
      "Explicit bands with named evidence. Without them models cluster almost everything at 60-80 and the routing thresholds stop meaning anything.",
      "Override rules beat the bands. Competitor recon reads as the most qualified message in the queue, so it needs a rule rather than a judgement call.",
      "A clause that forbids rewarding politeness and spelling. The best lead in the seed set is a typo-ridden message with a contract end date.",
      "'missing' names the one fact that would move the score, which turns the number into something a rep can act on.",
    ],
    system: SCORE_SYSTEM,
    schema: SCORE_SCHEMA,
  },
  {
    stage: "route",
    title: "Route",
    kind: "code",
    summary:
      "Deterministic TypeScript. No prompt, by design — see lib/rules.ts.",
    decisions: [
      "Threshold decisions belong in code the business can read, diff, and audit, not in a model.",
      "Revenue ops can change who gets what without touching a prompt or redeploying a model.",
      "The same lead and the same score always produce the same owner, which is what makes the queue trustworthy.",
    ],
    system:
      "// Stage 3 has no system prompt.\n//\n// score >= qualifiedScore && size >= enterpriseSize -> AE      (1h SLA)\n// score >= qualifiedScore && size <  enterpriseSize -> SMB     (4h SLA)\n// nurtureScore <= score < qualifiedScore            -> Nurture (48h SLA)\n// score < nurtureScore                              -> No action, no draft written",
    schema: null,
  },
  {
    stage: "draft",
    title: "Draft",
    kind: "llm",
    summary:
      "Writes the first touch plus two follow-ups, shaped by the routing band and the selected tone.",
    decisions: [
      "The ask is tied to the routing band. Pushing a researcher to a sales call is how inbound gets burned; linking a blog post to someone with budget approved is worse.",
      "A hard word cap and a 'first sentence must reference their message' rule. Those two do most of the work; the rest is banning the reflexes that make sales email sound like sales email.",
      "An explicit banned-phrase list shared with the linter, so the prompt and the automated check cannot drift apart.",
      "Follow-ups must add new information. 'Just bumping this' is the default failure mode and has to be named to be avoided.",
    ],
    system: DRAFT_SYSTEM,
    schema: DRAFT_SCHEMA,
  },
];
