import { BANNED_PHRASES, SUBJECT_WORD_LIMIT, WORD_LIMIT } from "./quality";
import { FIELDS } from "./details";
import type { Enrichment, Lead, RouteDecision, Score, StageId, Tone } from "./types";

/**
 * The prompts sent to Claude when a key is set. The server and the page both
 * get them from buildPrompt below, so what a visitor reads is what runs.
 */

export const VENDOR_CONTEXT = `You work inbound for Traceview, a product analytics platform: funnels, retention cohorts, session replay, mobile SDKs, and warehouse export. Customers are product, growth, and data teams at software companies, typically 20+ employees. Not a fit: agencies reselling analytics, students, job seekers, and anything unrelated to product analytics.`;

function leadBlock(lead: Lead): string {
  const imported = Object.entries(lead.extra ?? {}).map(([key, value]) => `${key}: ${value}`);
  return [
    `Name: ${lead.name}`,
    `Email: ${lead.email}`,
    `Company: ${lead.company}`,
    `Title: ${lead.title}`,
    `Company size: ${lead.sizeUnknown ? "unknown" : lead.companySize}`,
    `Source: ${lead.source}`,
    ...(imported.length ? [`Imported details: ${imported.join("; ")}`] : []),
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
- Added details, such as funding, tools and buying signals, count toward fit and timing. Treat a missing detail as unknown, never as a negative.
- Do not reward politeness, length, or correct spelling. A typo-ridden message with a contract end date is a better lead than a polished one without.

The rationale is read by the rep who has to act on it, so be concrete: name the signal that drove the score. "missing" names the single piece of information that would most move this score, in a few words. "factors" lists up to eight reasons, strongest first, each a label of two to six plain words with an effect of "up" or "down".`;

export function scoreUserPrompt(lead: Lead, enrichment: Enrichment): string {
  // What the AI step read is on the line above, so only the looked-up details are listed.
  const added = (enrichment.details ?? [])
    .filter((d) => d.by === "lookup" && d.field !== "size")
    .map((d) => `${FIELDS.find((f) => f.id === d.field)!.label.toLowerCase()}=${d.value ?? "not found"}`);
  return `Score this lead.\n\n${leadBlock(lead)}\n\nEnrichment: industry=${enrichment.industry}; seniority=${enrichment.seniority}; use case=${enrichment.useCase}; signals=${enrichment.signals.join(" | ") || "none"}${added.length ? `\nAdded details: ${added.join("; ")}` : ""}`;
}

export const SCORE_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 0, maximum: 100 },
    intent: { type: "string", enum: ["high", "medium", "low"] },
    rationale: { type: "string" },
    missing: { type: "string" },
    factors: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          effect: { type: "string", enum: ["up", "down"] },
        },
        required: ["label", "effect"],
        additionalProperties: false,
      },
    },
  },
  required: ["score", "intent", "rationale", "missing", "factors"],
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
- The first sentence must refer to something specific they wrote. Not their company name alone, but the actual thing they said. If their message gave you nothing specific, say that you want to understand their setup, and ask one question.
- Exactly one ask. One question mark, or none plus a clear next step.
- If they asked a direct factual question, answer it or commit to a specific answer. Never ignore a question to pitch a meeting.
- No exclamation marks. No em-dashes. Never use any of these phrases: ${BANNED_LIST}.
- Sign off as "Alex" on its own line, then "Traceview".

Subject lines: ${SUBJECT_WORD_LIMIT} words maximum, sentence case, no promotional words. It should read like a reply from a person, not a campaign. Good: "Your 40M events question". Bad: "Unlock Deeper Insights With Traceview!".

${CTA_LADDER}

Follow-ups: write two, each with its own subject and angle.
- Follow-up 1 lands 3 days later. It must add something the first email did not say: a relevant number, a comparable team, a specific answer. Never "just bumping this".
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
    `Routing band: ${route.target}. Use the matching ask.`,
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
// One prompt, ready to send
// ---------------------------------------------------------------------------

export interface PromptContext {
  lead: Lead;
  enrichment?: Enrichment;
  score?: Score;
  route?: RouteDecision;
  tone: Tone;
}

/** The two parts of one Claude call: the fixed instructions, and this lead. */
export function buildPrompt(stage: Exclude<StageId, "route">, ctx: PromptContext): { system: string; user: string } {
  switch (stage) {
    case "enrich":
      return { system: ENRICH_SYSTEM, user: enrichUserPrompt(ctx.lead) };
    case "score":
      return { system: SCORE_SYSTEM, user: scoreUserPrompt(ctx.lead, ctx.enrichment!) };
    case "draft":
      return { system: DRAFT_SYSTEM, user: draftUserPrompt(ctx.lead, ctx.enrichment!, ctx.score!, ctx.route!, ctx.tone) };
  }
}

// ---------------------------------------------------------------------------
// The thinking behind each prompt
// ---------------------------------------------------------------------------

export interface Decision {
  title: string;
  text: string;
  /** The exact words in the prompt it points at. A test checks they are there. */
  quote?: string;
}

export interface PromptNote {
  stage: StageId;
  title: string;
  kind: "llm" | "code";
  summary: string;
  decisions: Decision[];
  system: string;
  schema: unknown;
}

export const PROMPT_NOTES: PromptNote[] = [
  {
    stage: "enrich",
    title: "Enrich",
    kind: "llm",
    summary: "AI reads the message for the industry, role and need. Lookups add the rest.",
    decisions: [
      { title: "Told Not to Guess", text: "Guesses would skew the score.", quote: "Infer; do not invent." },
      { title: "Role Level From a Fixed List", text: "The next steps can rely on it.", quote: "exactly one of c-level, vp, director, manager, ic, student, unknown" },
      { title: "Evidence in Their Words", text: "Each phrase can be traced.", quote: "quoted or closely paraphrased from their own message" },
      { title: "Fewer Beats Made Up", text: "Two true signals beat four.", quote: "return fewer rather than inventing one" },
    ],
    system: ENRICH_SYSTEM,
    schema: ENRICH_SCHEMA,
  },
  {
    stage: "score",
    title: "Score",
    kind: "llm",
    summary: "AI gives each lead a number from 0 to 100, with the reasons behind it.",
    decisions: [
      { title: "High Scores Need Evidence", text: "A date or budget, not a hunch.", quote: "A timeline, a budget, a contract end date, or a named incumbent they are replacing." },
      { title: "Missing Is Not Negative", text: "Gaps never lower a score.", quote: "Treat a missing detail as unknown, never as a negative." },
      { title: "Good Spelling Earns Nothing", text: "A messy note can still win.", quote: "Do not reward politeness, length, or correct spelling." },
      { title: "Reasons, Not Just a Score", text: "Each one points up or down.", quote: "lists up to eight reasons, strongest first" },
    ],
    system: SCORE_SYSTEM,
    schema: SCORE_SCHEMA,
  },
  {
    stage: "route",
    title: "Assign",
    kind: "code",
    summary: "Rules pick who follows up and how soon, so there is no prompt.",
    decisions: [
      { title: "Same Lead, Same Answer", text: "The same score and company size always go to the same person." },
      { title: "Easy to Change", text: "A sales team can move the cutoffs without touching AI." },
      { title: "Easy to Explain", text: "Every handoff comes with the numbers that decided it." },
    ],
    system:
      "Score 70 or more, 200 people or more    Large Accounts, within 1 hour\nScore 70 or more, under 200 people       Small Accounts, within 4 hours\nScore 40 to 69                           Stay in Touch, within 48 hours\nScore under 40                           No Follow-Up, no email written",
    schema: null,
  },
  {
    stage: "draft",
    title: "Write",
    kind: "llm",
    summary: "AI writes the first email and two follow-ups, in the tone you pick.",
    decisions: [
      { title: "Opens With Their Words", text: "Proof that someone read it.", quote: "The first sentence must refer to something specific they wrote." },
      { title: "One Clear Ask", text: "One question is easy to answer.", quote: "Exactly one ask." },
      { title: "The Ask Fits the Score", text: "No meeting request too early.", quote: "do not ask for a meeting" },
      { title: "A List of Banned Phrases", text: "The email checks use it too.", quote: "Never use any of these phrases:" },
    ],
    system: DRAFT_SYSTEM,
    schema: DRAFT_SCHEMA,
  },
];
