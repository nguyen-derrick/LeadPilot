import { countWords, distinctiveTokens, evidenceOverlap, WORD_LIMIT } from "./quality";
import type {
  Draft,
  Enrichment,
  FollowUp,
  IntentLevel,
  Lead,
  RouteDecision,
  Score,
  Tone,
} from "./types";

/**
 * Deterministic mock pipeline for demo mode (no ANTHROPIC_API_KEY).
 *
 * Heuristics stand in for the model so the deployed demo behaves sensibly on
 * the seed leads AND on anything pasted in as CSV. Same input, same output,
 * every time. The drafting half is written to clear the same quality bar the
 * linter in lib/quality.ts enforces -- a demo whose sample output fails its
 * own checks is worse than no demo.
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Enrich
// ---------------------------------------------------------------------------

const INDUSTRY_HINTS: [RegExp, string][] = [
  [/bank|banque|fintech|insur|capital|\bpay\b|lending/i, "Financial services"],
  [/health|medical|\bmd\b|clinic|patient|telehealth|care\b/i, "Healthcare"],
  [/game|studio|entertainment|arcade/i, "Gaming"],
  [/freight|logisti|delivery|shipping|supply|fleet/i, "Logistics"],
  [/energy|solar|wind|grid|nordvind/i, "Energy"],
  [/travel|hotel|booking|fernwood/i, "Travel"],
  [/shop|cart|commerce|retail|craft|thimble/i, "E-commerce"],
  [/\.edu|university|school|college|dissertation/i, "Education"],
  [/analytics|data|software|tech|dev|app\b|saas|cloud|pilot|stack|perch/i, "Software"],
  [/media|agency|marketing/i, "Media & agencies"],
];

function inferIndustry(lead: Lead): string {
  const haystack = `${lead.company} ${lead.email} ${lead.title} ${lead.message}`;
  for (const [pattern, industry] of INDUSTRY_HINTS) {
    if (pattern.test(haystack)) return industry;
  }
  return "Unknown";
}

function inferSeniority(title: string): Enrichment["seniority"] {
  const t = title.toLowerCase();
  if (/student|phd|candidate|intern|coursework/.test(t)) return "student";
  if (/ceo|cto|cpo|cmo|chief|founder|owner|president|directrice g/.test(t)) return "c-level";
  if (/\bvp\b|vice president|head of/.test(t)) return "vp";
  if (/director|diretora|directrice|\blead\b/.test(t)) return "director";
  if (/manager|\bops\b|administrator/.test(t)) return "manager";
  if (/analyst|engineer|designer|consultant|\bpm\b|product manager|solutions/.test(t)) return "ic";
  return "unknown";
}

function inferUseCase(lead: Lead): string {
  const m = lead.message.toLowerCase();
  if (/hiring|resume|\bjob\b|work for you|looking for work/.test(m))
    return "Not a product use case: this is a job inquiry.";
  if (/student|class project|dissertation|coursework|for an interview/.test(m))
    return "Academic interest rather than a commercial evaluation.";
  if (/competitive|landscape|positioning|research for a client|can't say who|cannot say who/.test(m))
    return "Reads as competitive research rather than a purchase evaluation.";
  if (/websites?\b.*business|landscaping|build me a site/.test(m))
    return "Mismatched request; nothing to do with product analytics.";
  if (/self-host|residency|hipaa|soc ?2|gdpr|security review|compliance|\bbaa\b/.test(m))
    return "Compliance-constrained analytics deployment with a security review in the path.";
  if (/replace|consolidat|migrat|off spreadsheets|current tool|in-house|homegrown|unmaintainable/.test(m))
    return "Replacing or consolidating an analytics stack they already outgrew.";
  if (/pricing|cost|quote|events\/mo|events per|how much/.test(m))
    return "Actively costing out a switch against a known event volume.";
  if (/retention|cohort|churn/.test(m))
    return "Retention and cohort analysis for a product that is growing fast enough to care.";
  if (/funnel|activation|onboarding|drop ?off/.test(m))
    return "Funnel and activation reporting for a product team.";
  if (/sdk|api|instrument|event schema|tracking plan/.test(m))
    return "Technical evaluation of SDKs and instrumentation before any commercial conversation.";
  return "General interest in product analytics; needs discovery before it can be qualified.";
}

/** Short fragments lifted from the lead's own words. Never invented. */
function extractSignals(lead: Lead): string[] {
  const out: string[] = [];
  const msg = lead.message;
  const push = (s?: string | null) => {
    if (!s) return;
    const v = s.trim();
    if (v && !out.includes(v) && out.length < 4) out.push(v);
  };

  push(msg.match(/~?\s?\d[\d.,]*\s?[mkb]?\s*(?:events|mau|users|sessions)[^,.!?]*/i)?.[0]);
  push(msg.match(/\b(?:amplitude|mixpanel|heap|posthog|ga4|google analytics|looker|tableau|segment|snowflake|bigquery)\b/i)?.[0]);
  push(
    msg.match(
      /\b(?:budget (?:approved|set aside|signed off)|contract up in \w+|decision by [^,.!?]+|this quarter|by (?:end of )?(?:q[1-4]|march|april|may|june)|procurement)\b/i
    )?.[0]
  );
  push(msg.match(/\b(?:soc ?2(?: type ii)?|hipaa|gdpr|data residency|self-host(?:ed|ing)?|\bbaa\b)\b/i)?.[0]);
  push(msg.match(/\b(?:retention|cohort|funnel|session replay|activation|onboarding|churn)\b[^,.!?]{0,24}/i)?.[0]);
  return out;
}

export function mockEnrich(lead: Lead): Enrichment {
  return {
    industry: inferIndustry(lead),
    seniority: inferSeniority(lead.title),
    useCase: inferUseCase(lead),
    signals: extractSignals(lead),
  };
}

// ---------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------

export function mockScore(lead: Lead, enrichment: Enrichment): Score {
  const m = lead.message.toLowerCase();
  let score = 42;
  const reasons: string[] = [];

  // Disqualifiers first; these override the bands entirely.
  if (/hiring|resume|\bjob\b|looking for work/.test(m)) {
    return {
      score: 4,
      intent: "low",
      rationale: "Job inquiry, not a lead. Nothing for sales to do here.",
      missing: "Nothing would qualify this; it belongs in the careers inbox.",
    };
  }
  if (/do you guys do websites|landscaping|build me a site/.test(m)) {
    return {
      score: 6,
      intent: "low",
      rationale: "Wrong product entirely; this is not an analytics buyer.",
      missing: "A product-analytics need of any kind.",
    };
  }
  if (enrichment.seniority === "student") {
    return {
      score: 12,
      intent: "low",
      rationale: "Academic interest with no commercial buying intent behind it.",
      missing: "A company, a budget, and a production app to instrument.",
    };
  }
  if (/competitive|landscape research|client deck|can't say who|cannot say who|positioning/.test(m)) {
    return {
      score: 13,
      intent: "low",
      rationale:
        "Reads as competitor or anonymous third-party recon. The fluency of the question is the tell, not a qualification.",
      missing: "A named company and a product of their own to measure.",
    };
  }

  // Intent signals
  if (/budget (approved|set aside|signed off)|decision by|contract up|procurement|this quarter|this week|by end of/.test(m)) {
    score += 30;
    reasons.push("an explicit timeline or budget");
  }
  if (/demo|walkthrough|call|talk to|scope a pilot|meet/.test(m)) {
    score += 12;
    reasons.push("a request for a conversation");
  }
  if (/pricing|cost|discount|quote|how much/.test(m)) {
    score += 8;
    reasons.push("a pricing-stage question");
  }
  if (/amplitude|mixpanel|heap|posthog|homegrown|unmaintainable|consolidat|migrat/.test(m)) {
    score += 10;
    reasons.push("a named incumbent to displace");
  }
  if (/next year|not ready|nothing urgent|newsletter|keep me|someday/.test(m)) {
    score -= 18;
    reasons.push("self-declared low urgency");
  }
  if (/lost|confusing|not sure|don'?t fully know|flying blind/.test(m)) {
    score -= 5;
    reasons.push("a need for education first");
  }

  // Fit signals
  if (lead.companySize >= 200) {
    score += 10;
    reasons.push("mid-market or larger headcount");
  } else if (lead.companySize >= 20) {
    score += 5;
  } else {
    score -= 8;
    reasons.push("a very small team");
  }
  if (enrichment.seniority === "c-level" || enrichment.seniority === "vp") {
    score += 8;
    reasons.push("a senior buyer in the thread");
  }
  if (lead.source === "demo request") score += 8;
  if (lead.source === "pricing page") score += 5;
  if (lead.source === "ebook download") score -= 4;

  // Deterministic jitter so scores do not look suspiciously round.
  score += (hash(lead.id + lead.email) % 7) - 3;
  score = Math.max(2, Math.min(97, Math.round(score)));

  const intent: IntentLevel = score >= 70 ? "high" : score >= 40 ? "medium" : "low";
  const rationale = reasons.length
    ? `Driven by ${reasons.slice(0, 3).join(", ")}.`
    : "Thin signal in both directions; defaulting to the middle of the band.";

  let missing = "A timeline or a named budget owner.";
  if (/budget|contract up|decision by|quarter/.test(m)) missing = "Confirmation of who signs and current event volume.";
  else if (lead.companySize < 20) missing = "Evidence the team is large enough to need this.";
  else if (!/demo|call|walkthrough|pricing/.test(m)) missing = "Any sign they want to talk to a human.";

  return { score, intent, rationale, missing };
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

function firstName(lead: Lead): string {
  const raw = lead.name.trim().split(/\s+/)[0] ?? "there";
  const cleaned = raw.replace(/[^A-Za-zÀ-ÿ'-]/g, "");
  if (!cleaned) return "there";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function companyLabel(lead: Lead): string {
  const c = lead.company.trim();
  if (!c || /^(n\/a|none|\?|unknown|self)$/i.test(c)) return "your team";
  return c;
}

/**
 * The most information-dense clause in their message, trimmed to something
 * quotable. Used when the archetype templates alone do not echo enough of
 * their own words to satisfy the linter.
 */
function salientClause(lead: Lead): string | null {
  const theirs = distinctiveTokens(lead.message);
  if (theirs.size === 0) return null;

  // Quote whole clauses only. Truncating mid-clause produces "...by end",
  // which reads worse than not quoting them at all.
  const MAX_WORDS = 16;
  const clauses = lead.message
    .split(/[.!?;\n]+|,\s+(?=(?:and|but|so|we|i|they|our)\b)/i)
    .map((c) => c.trim().replace(/^(?:and|but|so|hey|hi|hello)[,\s]+/i, ""))
    .filter((c) => {
      const n = c.split(/\s+/).length;
      return n >= 3 && n <= MAX_WORDS;
    });

  let best: string | null = null;
  let bestScore = 1; // require at least 2 distinctive tokens
  for (const clause of clauses) {
    const score = evidenceOverlap(clause, lead.message).length;
    if (score > bestScore) {
      bestScore = score;
      best = clause;
    }
  }
  if (!best) return null;

  const trimmed = best.replace(/[,;:]+$/, "");
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

/** The concrete thing they said, reused verbatim so the draft proves it read them. */
interface Hooks {
  volume?: string;
  incumbent?: string;
  deadline?: string;
  compliance?: string;
  feature?: string;
}

function extractHooks(lead: Lead): Hooks {
  const m = lead.message;
  return {
    volume: m.match(/~?\s?\d[\d.,]*\s?[mkb]?\s*(?:events|mau|users|sessions)/i)?.[0]?.trim(),
    incumbent: m.match(
      /\b(?:Amplitude|Mixpanel|Heap|PostHog|GA4|Google Analytics|Looker|Tableau|Segment|Snowflake|BigQuery)\b/i
    )?.[0],
    deadline: m.match(
      /\b(?:contract up in \w+|budget approved|decision by [^,.!?]{0,20}|this quarter|by end of \w+|in March|in April)\b/i
    )?.[0],
    compliance: m.match(/\b(?:SOC ?2(?: Type II)?|HIPAA|GDPR|data residency|self-host(?:ed|ing)?|BAA)\b/i)?.[0],
    feature: m.match(/\b(?:retention|cohort|funnel|session replay|activation|onboarding|churn)\b/i)?.[0],
  };
}

type Archetype =
  | "pricing"
  | "compliance"
  | "migration"
  | "demo"
  | "product"
  | "smallteam"
  | "vague";

function archetypeOf(lead: Lead, hooks: Hooks): Archetype {
  const m = lead.message.toLowerCase();
  if (hooks.compliance) return "compliance";
  if (/pricing|cost|quote|how much|tiers?/.test(m)) return "pricing";
  if (hooks.incumbent || /replace|consolidat|migrat|homegrown|in-house/.test(m)) return "migration";
  if (/demo|walkthrough|see it|show us/.test(m)) return "demo";
  if (hooks.feature) return "product";
  if (lead.companySize <= 10) return "smallteam";
  return "vague";
}

/** Openers quote the lead back to themselves; that is the whole personalization budget. */
function buildOpener(lead: Lead, hooks: Hooks, archetype: Archetype): string {
  const co = companyLabel(lead);
  switch (archetype) {
    case "pricing":
      return hooks.volume
        ? `You asked what ${hooks.volume} would actually cost, so here is the straight answer: at that volume you are in our growth tier, and I can put an exact number on it once I know how many of those are mobile.`
        : `You asked what this would cost ${co}, and our pricing page buries the answer, so let me give it to you directly.`;
    case "compliance":
      return `Starting with ${hooks.compliance}: we can meet that, and I would rather send you the documentation now than make you sit through a call to find out.`;
    case "migration":
      return hooks.incumbent
        ? `Moving off ${hooks.incumbent} is the part worth getting right, and most of the risk is in the event schema rather than the tool.`
        : `Consolidating what ${co} has now is the part worth getting right, and most of the risk sits in the event schema rather than the tool.`;
    case "demo":
      return `Happy to walk ${co} through it, and I read what you want covered so we can skip the generic tour.`;
    case "product":
      return `On ${hooks.feature}: that is the thing we are actually built around, so you would not be bending the product to do it.`;
    case "smallteam":
      return `A ${lead.companySize}-person team is exactly where this either pays for itself or gets in the way, so it is worth being honest about which.`;
    default:
      return `Thanks for writing in about ${co}. I want to make sure I point you at the right thing rather than the standard overview.`;
  }
}

function buildSubstance(lead: Lead, hooks: Hooks, archetype: Archetype): string {
  const co = companyLabel(lead);
  switch (archetype) {
    case "pricing":
      return hooks.deadline
        ? `Given ${hooks.deadline}, I can also price the overlap so you are not paying twice during the switch.`
        : `No seat fees, so the number only moves with volume.`;
    case "compliance":
      return `Teams in your position usually want the security review running in parallel with the technical evaluation rather than after it.`;
    case "migration":
      return hooks.volume
        ? `At ${hooks.volume} we would map your existing events first so the historical comparisons survive the move.`
        : `We map your existing events first, so the historical comparisons survive the move.`;
    case "demo":
      return `I will build the session around ${co}'s setup rather than a sample dataset.`;
    case "product":
      return `Teams your size usually have it running against real data inside a week.`;
    case "smallteam":
      return `At your stage the honest answer is that one well-instrumented funnel beats a full analytics rollout.`;
    default:
      return `A short conversation will tell us both whether this is worth your time.`;
  }
}

/** The ask is set by the routing band, not by how enthusiastic the draft feels. */
function buildAsk(route: RouteDecision, archetype: Archetype, hooks: Hooks): string {
  switch (route.target) {
    case "AE":
      return `Does Tuesday or Thursday afternoon work for 30 minutes?`;
    case "SMB":
      if (archetype === "pricing") {
        // Never ask for a number they already gave us; it signals nobody read it.
        return hooks.volume
          ? `Want me to send the exact figure for that volume, or talk it through for 20 minutes?`
          : `Can you tell me your rough monthly volume and I will send exact numbers?`;
      }
      return `Would 20 minutes this week be useful?`;
    case "Nurture":
      return `I am sending the setup guide that covers this, and you can come back to me whenever the timing is right.`;
    default:
      return `Let me know if anything here would help.`;
  }
}

const TONE_OPENERS: Record<Tone, (name: string) => string> = {
  direct: (n) => `Hi ${n},`,
  warm: (n) => `Hi ${n}, thanks for the detail in your note.`,
  technical: (n) => `Hi ${n},`,
  executive: (n) => `${n},`,
};

/**
 * Appended in the technical tone so an engineer can evaluate without a call.
 * Kept as a constant because mockDraft has to be able to take it back out:
 * on the longest messages it is what pushes a draft past the word limit.
 */
const TECHNICAL_ADDENDUM =
  "The SDKs and the event schema are documented, so your engineers can judge it without us in the room.";

function applyTone(tone: Tone, parts: { opener: string; substance: string; ask: string }) {
  if (tone === "executive") {
    // Outcome first, no mechanism, three sentences total.
    return { opener: parts.opener, substance: "", ask: parts.ask };
  }
  if (tone === "technical") {
    return {
      opener: parts.opener,
      substance: `${parts.substance} ${TECHNICAL_ADDENDUM}`,
      ask: parts.ask,
    };
  }
  return parts;
}

function buildSubject(lead: Lead, hooks: Hooks, archetype: Archetype): string {
  if (archetype === "pricing" && hooks.volume) return `your ${hooks.volume} question`;
  if (archetype === "pricing") return `pricing for ${companyLabel(lead)}`;
  if (archetype === "compliance" && hooks.compliance) return `${hooks.compliance} and next steps`;
  if (archetype === "migration" && hooks.incumbent) return `moving off ${hooks.incumbent}`;
  if (archetype === "migration") return `consolidating your analytics`;
  if (archetype === "demo") return `your demo request`;
  if (archetype === "product" && hooks.feature) return `your ${hooks.feature} question`;
  if (archetype === "smallteam") return `a straight answer for ${companyLabel(lead)}`;
  return `re: your note to Traceview`;
}

function buildFollowUps(lead: Lead, hooks: Hooks, archetype: Archetype, route: RouteDecision): FollowUp[] {
  const co = companyLabel(lead);
  const nudge: FollowUp = {
    day: 3,
    angle: "Adds a concrete data point the first email did not contain.",
    subject:
      archetype === "pricing"
        ? `the overlap cost, specifically`
        : archetype === "compliance"
          ? `our ${hooks.compliance ?? "security"} documentation`
          : `one number on ${co}`,
    body:
      archetype === "pricing"
        ? `Hi ${firstName(lead)},\n\nOne number I should have included: most teams switching mid-contract run both tools for about three weeks, and we do not bill for that overlap.\n\nStill happy to price your exact volume.\n\nAlex\nTraceview`
        : archetype === "compliance"
          ? `Hi ${firstName(lead)},\n\nSending the ${hooks.compliance ?? "security"} package directly so your review can start without waiting on me. Data residency options are in section four.\n\nTell me if your team needs anything that is not in there.\n\nAlex\nTraceview`
          : `Hi ${firstName(lead)},\n\nOne thing worth knowing: teams around ${co}'s size usually have their first ${hooks.feature ?? "funnel"} report running within a week of instrumenting.\n\nIf that timeline matters, the next step is short.\n\nAlex\nTraceview`,
  };

  const close: FollowUp = {
    day: 8,
    angle: "Closes the loop and makes it easy to say no. No third chase.",
    subject: `closing the loop`,
    body: `Hi ${firstName(lead)},\n\nI have not heard back, which usually means the timing is wrong rather than the fit. I will stop here.\n\nIf ${co} picks this up later, reply to this thread and I will have the context.\n\nAlex\nTraceview`,
  };

  if (route.target === "Nurture") {
    nudge.angle = "Useful without asking for anything; nurture leads are not chased.";
    nudge.subject = `the guide I mentioned`;
    nudge.body = `Hi ${firstName(lead)},\n\nHere is the setup guide I mentioned. It covers ${hooks.feature ?? "funnel and retention"} reporting end to end, with no account needed.\n\nNothing needed from you.\n\nAlex\nTraceview`;
  }

  return [nudge, close];
}

function assemble(
  name: string,
  tone: Tone,
  parts: { opener: string; substance: string; ask: string }
): string {
  return [
    TONE_OPENERS[tone](name),
    "",
    [parts.opener, parts.substance].filter(Boolean).join(" "),
    "",
    parts.ask,
    "",
    "Alex",
    "Traceview",
  ].join("\n");
}

export function mockDraft(
  lead: Lead,
  enrichment: Enrichment,
  score: Score,
  route: RouteDecision,
  tone: Tone
): Draft {
  const hooks = extractHooks(lead);
  const archetype = archetypeOf(lead, hooks);
  const name = firstName(lead);

  let parts = applyTone(tone, {
    opener: buildOpener(lead, hooks, archetype),
    substance: buildSubstance(lead, hooks, archetype),
    ask: buildAsk(route, archetype, hooks),
  });

  // Self-correction: if the template did not echo enough of their own words,
  // quote the most specific clause they wrote and lead with that instead.
  // This is the same bar the linter applies, checked against the same helper.
  if (evidenceOverlap(assemble(name, tone, parts), lead.message).length < 2) {
    const clause = salientClause(lead);
    if (clause) parts = { ...parts, opener: `You said ${clause}, so I will start there.` };
  }

  // Self-correction: a long message plus the technical addendum can run past
  // the word limit the linter enforces. Cut the addendum rather than ship a
  // draft that fails the app's own published bar.
  if (countWords(assemble(name, tone, parts)) > WORD_LIMIT) {
    parts = { ...parts, substance: parts.substance.replace(` ${TECHNICAL_ADDENDUM}`, "") };
  }

  const body = assemble(name, tone, parts);

  return {
    subject: buildSubject(lead, hooks, archetype),
    body,
    tone,
    followUps: buildFollowUps(lead, hooks, archetype, route),
  };
}

/** Simulated model latency so demo mode feels like a real pipeline run. */
export function mockLatency(stage: string): number {
  const base = stage === "draft" ? 900 : stage === "score" ? 560 : 460;
  return base + Math.round(Math.random() * 240);
}
