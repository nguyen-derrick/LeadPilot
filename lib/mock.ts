import { findDetails, isRivalTool, readIndustry } from "./details";
import { countWords, evidenceOverlap, WORD_LIMIT } from "./quality";
import type {
  DetailField,
  Draft,
  Enrichment,
  FollowUp,
  IntentLevel,
  Lead,
  RouteDecision,
  Score,
  ScoreFactor,
  Tone,
} from "./types";

/**
 * Fixed logic that stands in for the model when no ANTHROPIC_API_KEY is set.
 *
 * It works on the sample leads and on anything imported as CSV. The same input
 * always gives the same output, and every draft it writes has to clear the
 * checks in lib/quality.ts.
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

function inferSeniority(title: string): Enrichment["seniority"] {
  const t = title.toLowerCase();
  if (/student|phd|candidate|intern|coursework/.test(t)) return "student";
  if (/\bvp\b|vice president|head of/.test(t)) return "vp";
  // Whole words only: "director" contains "cto".
  if (/\b(?:ceo|cto|cpo|cmo|coo|cfo|chief|president|owner)\b|founder|directrice g/.test(t)) return "c-level";
  if (/director|diretora|directrice|\blead\b/.test(t)) return "director";
  if (/manager|\bops\b|administrator/.test(t)) return "manager";
  if (/analyst|engineer|designer|consultant|\bpm\b|product manager|solutions/.test(t)) return "ic";
  return "unknown";
}

function inferUseCase(lead: Lead): string {
  const m = lead.message.toLowerCase();
  if (/hiring|resume|\bjob\b|work for you|looking for work/.test(m))
    return "None. This person is looking for a job.";
  if (/student|class project|dissertation|coursework|for an interview/.test(m))
    return "A study or class project, not a purchase.";
  if (/competitive|landscape|positioning|research for a client|can't say who|cannot say who/.test(m))
    return "Market research on the product, not a purchase.";
  if (/websites?\b.*business|landscaping|build me a site/.test(m))
    return "None. The request is for a different kind of product.";
  if (/self-host|residency|hipaa|soc ?2|gdpr|security review|compliance|\bbaa\b/.test(m))
    return "Analytics that has to pass a security or privacy review first.";
  if (/replace|consolidat|migrat|off spreadsheets|current tool|in-house|homegrown|unmaintainable/.test(m))
    return "Replacing or combining the analytics tools they use today.";
  if (/pricing|cost|quote|events\/mo|events per|how much/.test(m))
    return "Working out what a switch would cost.";
  if (/funnel|activation|onboarding|drop ?off/.test(m))
    return "Seeing where people drop off before they become active users.";
  if (/retention|cohort|churn/.test(m))
    return "Seeing whether customers come back over time.";
  if (/sdk|api|instrument|event schema|tracking plan/.test(m))
    return "Checking the technical setup before talking to sales.";
  return "General interest in product analytics. Not clear yet what they need.";
}

/** Short phrases copied word for word from the lead's message, never invented. */
function extractSignals(lead: Lead): string[] {
  const patterns = [
    /\bbudget (?:approved|set aside|signed off)/i,
    /\b(?:contract up in \w+|decision by [^,.!?]+|this quarter|this week|by (?:the )?end of \w+|by q[1-4])\b/i,
    /\bprocurement window[^,.!?]+/i,
    /~?\d[\d.,]*\s?[mkb]?\s*(?:events|mau|users|sessions)\b(?:\s?\/\s?mo(?:nth)?\b| monthly\b)?/i,
    /\b(?:replacing|consolidating|migrating from)(?:\s+[\w-]+){1,3}/i,
    /\b(?:amplitude|mixpanel|heap|posthog|ga4|google analytics|looker|tableau|homegrown)\b/i,
    /\b(?:soc ?2(?: type ii)?|hipaa|gdpr|self-host(?:ed|ing)?|baa)\b/i,
    /\bdata residency\b/i,
    /\b(?:session replay|activation|onboarding|retention|cohort|funnel|churn)s?\b(?: (?:reporting|metrics|curves|analytics|analysis))?/i,
    /\b(?:not ready|nothing urgent|next year)\b/i,
  ];
  const found = patterns.flatMap((p) => lead.message.match(p)?.[0].trim() ?? []);
  return [...new Set(found)].slice(0, 4);
}

export function mockEnrich(lead: Lead): Enrichment {
  const read = {
    industry: readIndustry(lead).industry,
    seniority: inferSeniority(lead.title),
    useCase: inferUseCase(lead),
    signals: extractSignals(lead),
  };
  return { ...read, details: findDetails(lead, read) };
}

// ---------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------

/** Messages that are not from a buyer. Any of these overrides everything else. */
function disqualify(lead: Lead, enrichment: Enrichment): Score | null {
  const m = lead.message.toLowerCase();
  const no = (score: number, label: string, rationale: string, missing: string): Score => ({
    score,
    intent: "low",
    rationale,
    missing,
    factors: [{ label, effect: "down" }],
  });
  if (/hiring|resume|\bjob\b|looking for work/.test(m))
    return no(4, "Looking for a job", "Job seeker, not a buyer.", "Nothing. This belongs in the careers inbox.");
  if (/do you guys do websites|landscaping|build me a site/.test(m))
    return no(6, "Wants a different product", "Wants a website, not analytics.", "A need for product analytics.");
  if (enrichment.seniority === "student")
    return no(12, "Student project", "Student project, with no plan to buy.", "A company, a budget and a live product.");
  if (/competitive|landscape research|client deck|can't say who|cannot say who|positioning/.test(m))
    return no(
      13,
      "Reads like market research",
      "Reads like research for a competitor or an unnamed client.",
      "A named company with a product of its own."
    );
  return null;
}

/**
 * Without added details, the score comes from the message alone. Once the lead
 * is enriched, who they are counts too. A detail that was not found adds and
 * takes away nothing.
 */
export function mockScore(lead: Lead, enrichment: Enrichment): Score {
  const out = disqualify(lead, enrichment);
  if (out) return out;

  const m = lead.message.toLowerCase();
  const factors: ScoreFactor[] = [];
  let raw = 42;
  /** Adds points, and records the reason when it is worth showing. */
  const add = (points: number, label?: string, field?: DetailField) => {
    raw += points;
    if (label) factors.push({ label, effect: points > 0 ? "up" : "down", ...(field && { field }) });
  };

  // What they said
  if (/budget (?:approved|set aside|signed off)/.test(m)) add(30, "Budget is set");
  else if (/decision by|contract up|procurement|this quarter|this week|by (?:the )?end of/.test(m))
    add(30, "Has a deadline");
  if (/\b(?:demo|walkthrough|call|talk to|scope a pilot|meet)\b/.test(m)) add(12, "Asked for a call or demo");
  if (/\b(?:pricing|costs?|discounts?|quote|how much)\b/.test(m)) add(8, "Asked about price");
  if (/amplitude|mixpanel|heap|posthog|homegrown|unmaintainable|consolidat|migrat/.test(m))
    add(10, "Has a tool to replace");
  if (/\b(?:evaluating|comparing)\b/.test(m)) add(8, "Comparing options now");
  if (/next year|not ready|nothing urgent|newsletter|keep me|someday/.test(m)) add(-18, "Says there is no rush");
  if (/\blost\b|confusing|not sure|don'?t fully know|flying blind/.test(m)) add(-5, "Not sure what they need yet");

  if (lead.source === "demo request") add(8);
  if (lead.source === "pricing page") add(5);
  if (lead.source === "ebook download") add(-4);

  // Who they are, from the added details
  if (enrichment.details) {
    const found = (field: DetailField) => enrichment.details!.find((d) => d.field === field)?.value ?? "";
    if (enrichment.seniority === "c-level" || enrichment.seniority === "vp") add(8, "Senior decision maker", "seniority");
    if (!lead.sizeUnknown) {
      if (lead.companySize >= 200) add(10, "Larger company", "size");
      else if (lead.companySize >= 20) add(5);
      else add(-8, "Very small team", "size");
    }
    const funding = found("funding");
    if (/self-funded|bootstrapped/i.test(funding)) add(-3, "No outside funding", "funding");
    else if (/series|seed|raised|[$€£]/i.test(funding)) add(8, "Has raised funding", "funding");
    else if (/public|listed|\bipo\b/i.test(funding)) add(5, "Public company", "funding");
    if (isRivalTool(found("tools")) && !factors.some((f) => f.label === "Has a tool to replace"))
      add(8, "Uses a similar tool today", "tools");
    if (/^personal/i.test(found("email"))) add(-4, "Personal email address", "email");
    // Signals from the message are already counted above.
    const signal = enrichment.details.find((d) => d.field === "signal");
    if (signal?.value && signal.source !== "Message") {
      if (/on hold|cutting|layoff/i.test(signal.value)) add(-12, "Hiring is on hold", "signal");
      else if (/hiring/i.test(signal.value)) add(8, "Hiring for this team", "signal");
      else add(8, "New sign of interest", "signal");
    }
  }

  // A few points of fixed variation per lead, so ties are rare.
  raw += (hash(lead.id + lead.email) % 7) - 3;

  // Several strong leads pass 100 points. Easing the top end keeps them in
  // order instead of flattening them all to the same capped score.
  const eased = raw > 80 ? 80 + (raw - 80) * 0.3 : raw;
  const score = Math.max(2, Math.min(98, Math.round(eased)));
  const intent: IntentLevel = score >= 70 ? "high" : score >= 40 ? "medium" : "low";

  const said = (label: string) => factors.some((f) => f.label === label);
  let missing = "A deadline, or the name of who holds the budget.";
  if (said("Budget is set") || said("Has a deadline"))
    missing = "Who signs off, and how much data they track each month.";
  else if (!lead.sizeUnknown && lead.companySize < 20) missing = "A sign the team is large enough to need this.";
  else if (!said("Asked for a call or demo") && lead.source !== "demo request")
    missing = "Whether they want to talk to someone.";

  return { score, intent, rationale: explain(factors), missing, factors };
}

/** The first three reasons on one line. */
function explain(factors: ScoreFactor[]): string {
  if (factors.length === 0) return "Not much to go on yet, so this lead sits in the middle.";
  const text = factors
    .slice(0, 3)
    .map((f) => f.label.charAt(0).toLowerCase() + f.label.slice(1))
    .join(", ");
  return `${capitalize(text)}.`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

function firstName(lead: Lead): string {
  const words = lead.name.trim().split(/\s+/);
  const raw = words.find((w) => !/^(?:dr|mr|mrs|ms|mx|prof)\.?$/i.test(w)) ?? "there";
  const cleaned = raw.replace(/[^A-Za-zÀ-ÿ'-]/g, "");
  if (!cleaned) return "there";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function companyLabel(lead: Lead): string {
  const c = lead.company.trim();
  if (!c || /^(n\/a|none|\?|unknown|self)$/i.test(c)) return "your team";
  return c;
}

const QUESTION = /^(?:how|what|can|could|does|do|is|are|who|which|where|when)\b/i;

/**
 * The clause that says the most, whole, never cut mid-phrase. Used when the
 * templates alone do not reflect enough of what the lead wrote. A specific
 * question wins over a statement, because it is the thing to answer.
 */
function salientClause(lead: Lead): string | null {
  const MAX_WORDS = 16;
  const clauses = lead.message
    .split(/[.!?;\n]+|,\s+(?=(?:and|but|so|we|i|they|our)\b)/i)
    .map((c) =>
      c
        .trim()
        .replace(/^(?:and|but|so|hey|hi|hello)[,\s]+/i, "")
        .replace(/^[^:]{1,20}:\s*/, "")
        .replace(/[,;:]+$/, "")
    )
    .filter((c) => {
      const n = c.split(/\s+/).length;
      return n >= 3 && n <= MAX_WORDS;
    });

  let best: string | null = null;
  let bestScore = 1; // at least 2 distinctive words
  for (const clause of clauses) {
    const hits = evidenceOverlap(clause, lead.message).length;
    const score = QUESTION.test(clause) && hits >= 4 ? hits + 10 : hits;
    if (score > bestScore) {
      bestScore = score;
      best = clause;
    }
  }
  return best;
}

const SWAP: Record<string, string> = {
  "i am": "you are", "i was": "you were", "i'm": "you're", im: "you're",
  "i've": "you've", "i'll": "you'll", "i'd": "you'd",
  "we're": "you're", "we've": "you've", "we'll": "you'll", "we'd": "you'd",
  i: "you", we: "you", our: "your", my: "your", us: "you", me: "you", your: "our",
};

/** Restates a lead's own clause to them: "we're moving" becomes "you're moving". */
export function restate(clause: string): string {
  const lower = /^[A-Z][a-z'\s]/.test(clause) ? clause.charAt(0).toLowerCase() + clause.slice(1) : clause;
  if (QUESTION.test(clause)) return `You asked "${lower}", so I will start there.`;
  const swapped = lower.replace(
    /\b(?:i am|i was|i'm|im|i've|i'll|i'd|we're|we've|we'll|we'd|i|we|our|my|us|me|your)\b/gi,
    (word) => SWAP[word.toLowerCase()]
  );
  const start = /^\w+ing\b/.test(swapped)
    ? "you're "
    : /^(?:need|want|might|would|downloaded|grabbed|just)\b/.test(swapped)
      ? "you "
      : "";
  return `You said ${start}${swapped}, so I will start there.`;
}

/** The concrete things they said, reused so the draft reflects their message. */
interface Hooks {
  volume?: string;
  incumbent?: string;
  /** Where they want their data sent. Not a tool they are leaving. */
  warehouse?: string;
  deadline?: string;
  compliance?: string;
  feature?: string;
  /** What they asked to see in the demo. */
  demoTopic?: string;
}

function extractHooks(lead: Lead): Hooks {
  const m = lead.message;
  const compliance = [
    m.match(/\b(?:SOC ?2(?: Type II)?|HIPAA|GDPR|BAA)\b/i)?.[0],
    /\bself-host(?:ed|ing)?\b/i.test(m) ? "the self-host option" : undefined,
    m.match(/\bdata residency\b/i)?.[0],
  ].filter(Boolean);
  return {
    volume: m.match(/~?\s?\d[\d.,]*\s?[mkb]?\s*(?:events|mau|users|sessions)/i)?.[0]?.trim(),
    incumbent: m.match(/\b(?:Amplitude|Mixpanel|Heap|PostHog|GA4|Google Analytics|Looker|Tableau)\b/i)?.[0],
    warehouse: m.match(/\b(?:Snowflake|BigQuery|Segment)\b/i)?.[0],
    deadline: deadlinePhrase(m),
    compliance: compliance.length ? compliance.slice(0, 2).join(" and ") : undefined,
    feature: m.match(/\b(?:retention|cohort|funnel|session replay|activation|onboarding|churn)\b/i)?.[0]
      ?.toLowerCase()
      .replace(/^(funnel|cohort)$/, "$1s"),
    demoTopic:
      m.match(/\b(?:see|include|cover) ([^.?!,]{4,60}?) in the (?:demo|walkthrough)\b/i)?.[1] ??
      m.match(/\bdemo (?:focused on|of|covering) ([^.?!,]{4,60})/i)?.[1],
  };
}

/** Their deadline or budget as a phrase that can open a sentence. */
function deadlinePhrase(message: string): string | undefined {
  const contract = message.match(/\bcontract (?:is )?up in (\w+)/i);
  if (contract) return `With your contract up in ${contract[1]}`;
  if (/\bbudget (?:is )?(?:approved|set aside|signed off)/i.test(message)) return "With your budget already set";
  const decision = message.match(/\bdecision by ([^,.!?]{1,20})/i);
  if (decision) return `With a decision due by ${decision[1].trim()}`;
  const end = message.match(/\bby (?:the )?end of (\w+)/i);
  if (end) return `With the end of ${end[1]} in mind`;
  return undefined;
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
  if (!lead.sizeUnknown && lead.companySize <= 10) return "smallteam";
  return "vague";
}

/** The opener reflects what the lead wrote. */
function buildOpener(lead: Lead, hooks: Hooks, archetype: Archetype): string {
  const co = companyLabel(lead);
  switch (archetype) {
    case "pricing":
      return hooks.volume
        ? `You asked about the cost for ${hooks.volume}. That puts you in our growth tier, and I can give you the exact number once I know how much of it is mobile.`
        : `You asked what this would cost ${co}. We charge by event volume, so the exact number depends on yours.`;
    case "compliance":
      return `Starting with ${hooks.compliance}: we can meet that, and I will send you the documents now so you do not have to wait for a call.`;
    case "migration":
      if (hooks.incumbent)
        return `Moving off ${hooks.incumbent} is the part worth getting right, and most of the risk is in the event data rather than the tool.`;
      if (/homegrown|in-house/i.test(lead.message))
        return `Replacing a homegrown tool is the part worth getting right, and most of the risk is in the event data rather than the software.`;
      return restate(salientClause(lead) ?? `you want to replace what ${co} uses today`);
    case "demo":
      return `I am happy to walk ${co} through it, and we can skip the generic tour.`;
    case "product":
      return `On ${hooks.feature}: that is what our product is built around.`;
    case "smallteam":
      return `For a ${lead.companySize}-person team, this should pay for itself quickly or it is not worth doing.`;
    default:
      return `Thanks for writing in about ${co}. I want to point you at the right thing rather than the standard overview.`;
  }
}

function buildSubstance(hooks: Hooks, archetype: Archetype, route: RouteDecision): string {
  const demo = hooks.demoTopic ? ` The demo will cover ${hooks.demoTopic}, as you asked.` : "";
  switch (archetype) {
    case "pricing":
      if (hooks.warehouse) return `And yes, you can send your events to ${hooks.warehouse}.`;
      return hooks.deadline
        ? `${hooks.deadline}, I can also price the overlap so you are not paying twice during the switch.`
        : `There are no per-person fees, so the number only moves with volume.`;
    case "compliance":
      return `Teams like yours usually run the security review alongside the technical one, not after it.${demo}`;
    case "migration":
      return `${hooks.volume ? `At ${hooks.volume}, we` : "We"} map your existing events first, so your past numbers still line up after the move.${demo}`;
    case "demo":
      return demo ? demo.trim() : `I will build the session around your setup rather than sample data.`;
    case "product":
      return `Teams your size usually have it running on real data within a week.`;
    case "smallteam":
      return `At your stage, one well-tracked funnel is worth more than a full rollout.`;
    default:
      return route.target === "Nurture" ? "" : `A short conversation will tell us both whether this is worth your time.`;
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
          ? `Would a 20-minute call this week to go through the numbers be useful?`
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
  if (archetype === "compliance" && hooks.compliance) return `${hooks.compliance.split(" and ")[0]} and next steps`;
  if (archetype === "migration" && hooks.incumbent) return `moving off ${hooks.incumbent}`;
  if (archetype === "migration")
    return /homegrown|in-house/i.test(lead.message) ? `replacing your homegrown tool` : `combining your analytics tools`;
  if (archetype === "demo") return `your demo request`;
  if (archetype === "product" && hooks.feature) return `your ${hooks.feature.replace(/s$/, "")} question`;
  if (archetype === "smallteam") return `an answer for ${companyLabel(lead)}`;
  return `re: your note to Traceview`;
}

function buildFollowUps(lead: Lead, hooks: Hooks, archetype: Archetype, route: RouteDecision): FollowUp[] {
  const co = companyLabel(lead);
  const nudge: FollowUp = {
    day: 3,
    angle: "Adds one useful fact the first email did not have.",
    subject:
      archetype === "pricing"
        ? `the overlap cost, specifically`
        : archetype === "compliance"
          ? `our ${hooks.compliance?.split(" and ")[0] ?? "security"} documents`
          : `your first ${hooks.feature?.replace(/s$/, "") ?? "funnel"} report`,
    body:
      archetype === "pricing"
        ? `Hi ${firstName(lead)},\n\nOne thing I should have included: most teams switching mid-contract run both tools for about three weeks, and we do not bill for that overlap.\n\nStill happy to price your exact volume.\n\nAlex\nTraceview`
        : archetype === "compliance"
          ? `Hi ${firstName(lead)},\n\nSending the ${hooks.compliance ?? "security"} package directly so your review can start without waiting on me. Data residency options are in section four.\n\nTell me if your team needs anything that is not in there.\n\nAlex\nTraceview`
          : `Hi ${firstName(lead)},\n\nOne thing worth knowing: teams your size usually have their first ${hooks.feature?.replace(/s$/, "") ?? "funnel"} report running within a week of setup.\n\nWould a short call next week help?\n\nAlex\nTraceview`,
  };

  const close: FollowUp = {
    day: 8,
    angle: "Makes it easy to say no, then stops. There is no third chase.",
    subject: `closing the loop`,
    body: `Hi ${firstName(lead)},\n\nI have not heard back, which usually means the timing is wrong rather than the fit. I will stop here.\n\nIf ${co} picks this up later, reply to this thread and I will have the context.\n\nAlex\nTraceview`,
  };

  if (route.target === "Nurture") {
    nudge.angle = "Sends something useful and asks for nothing back.";
    nudge.subject = `the guide I mentioned`;
    nudge.body = `Hi ${firstName(lead)},\n\nHere is the setup guide I mentioned. It covers ${hooks.feature?.replace(/s$/, "") ?? "funnel and retention"} reporting end to end, with no account needed.\n\nNothing needed from you.\n\nAlex\nTraceview`;
  }

  return [nudge, close].map((f) => ({ ...f, subject: capitalize(f.subject) }));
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
    substance: buildSubstance(hooks, archetype, route),
    ask: buildAsk(route, archetype, hooks),
  });

  // Self-correction: if the template did not echo enough of their own words,
  // quote the most specific clause they wrote and lead with that instead.
  // This is the same bar the linter applies, checked against the same helper.
  if (evidenceOverlap(assemble(name, tone, parts), lead.message).length < 2) {
    const clause = salientClause(lead);
    if (clause) parts = { ...parts, opener: restate(clause) };
  }

  // Self-correction: a long message plus the technical addendum can run past
  // the word limit the linter enforces. Cut the addendum rather than ship a
  // draft that fails the app's own published bar.
  if (countWords(assemble(name, tone, parts)) > WORD_LIMIT) {
    parts = { ...parts, substance: parts.substance.replace(` ${TECHNICAL_ADDENDUM}`, "") };
  }

  const body = assemble(name, tone, parts);

  return {
    subject: capitalize(buildSubject(lead, hooks, archetype)),
    body,
    tone,
    followUps: buildFollowUps(lead, hooks, archetype, route),
  };
}

/** A short pause per step, so a run can be followed by eye. */
export function mockLatency(stage: string): number {
  return stage === "draft" ? 480 : stage === "score" ? 340 : 280;
}
