import type { Draft, Enrichment, IntentLevel, Lead, Score } from "./types";

/**
 * Deterministic mock pipeline for demo mode (no ANTHROPIC_API_KEY).
 * Heuristics stand in for the LLM so the deployed demo behaves sensibly on
 * the seed leads AND on anything pasted in via CSV. Same input, same output,
 * every time — that is the point of a demo you can click through in an
 * interview.
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const INDUSTRY_HINTS: [RegExp, string][] = [
  [/bank|banque|fintech|insur|capital|pay/i, "Financial services"],
  [/health|medical|md|care|clinic|patient|telehealth/i, "Healthcare"],
  [/game|studio|entertainment/i, "Gaming"],
  [/freight|logisti|delivery|shipping|supply/i, "Logistics"],
  [/energy|solar|wind|grid/i, "Energy"],
  [/travel|hotel|booking/i, "Travel"],
  [/shop|cart|commerce|retail|craft/i, "E-commerce"],
  [/edu|university|school|\.edu/i, "Education"],
  [/analytics|data|software|tech|dev|app|saas|cloud|pilot|stack/i, "Software"],
  [/media|agency|marketing/i, "Media & agencies"],
];

function inferIndustry(lead: Lead): string {
  const haystack = `${lead.company} ${lead.email} ${lead.message}`;
  for (const [pattern, industry] of INDUSTRY_HINTS) {
    if (pattern.test(haystack)) return industry;
  }
  return "Unknown";
}

function inferSeniority(title: string): Enrichment["seniority"] {
  const t = title.toLowerCase();
  if (/student|phd|candidate|intern/.test(t)) return "student";
  if (/ceo|cto|cpo|cmo|chief|founder|owner|president|directrice g/.test(t)) return "c-level";
  if (/\bvp\b|vice president|head of/.test(t)) return "vp";
  if (/director|diretora|directrice|lead\b/.test(t)) return "director";
  if (/manager|ops\b/.test(t)) return "manager";
  if (/analyst|engineer|designer|consultant|pm\b|product manager/.test(t)) return "ic";
  return "unknown";
}

function inferUseCase(lead: Lead): string {
  const m = lead.message.toLowerCase();
  if (/hiring|resume|job|work for you/.test(m)) return "Not a product use case: job inquiry.";
  if (/student|class project|dissertation|interview/.test(m))
    return "Academic interest, not a commercial evaluation.";
  if (/competitive|landscape|position|research for a client/.test(m))
    return "Likely competitive research rather than a purchase evaluation.";
  if (/websites?\b.*business|landscaping/.test(m))
    return "Mismatched request; not related to product analytics.";
  if (/retention|cohort/.test(m)) return "Retention and cohort analysis for a growing product.";
  if (/funnel|activation|onboarding/.test(m))
    return "Funnel and activation reporting for product teams.";
  if (/replace|consolidat|migrat|off spreadsheets|current tool|in-house/.test(m))
    return "Replacing or consolidating an existing analytics setup.";
  if (/pricing|cost|quote|events\/mo|events monthly/.test(m))
    return "Actively comparing pricing for a defined event volume.";
  if (/self-host|residency|hipaa|soc 2|gdpr|security|compliance|baa/.test(m))
    return "Compliance-constrained analytics deployment.";
  if (/sdk|api|instrument/.test(m)) return "Technical evaluation of SDKs and instrumentation.";
  return "General interest in product analytics; needs discovery.";
}

export function mockEnrich(lead: Lead): Enrichment {
  return {
    industry: inferIndustry(lead),
    seniority: inferSeniority(lead.title),
    useCase: inferUseCase(lead),
  };
}

export function mockScore(lead: Lead, enrichment: Enrichment): Score {
  const m = lead.message.toLowerCase();
  let score = 42;
  const reasons: string[] = [];

  // Disqualifiers first
  if (/hiring|resume|job/.test(m)) {
    return { score: 4, intent: "low", rationale: "Job inquiry, not a lead." };
  }
  if (/do you guys do websites|landscaping/.test(m)) {
    return { score: 6, intent: "low", rationale: "Wrong product entirely; not an analytics buyer." };
  }
  if (enrichment.seniority === "student") {
    return {
      score: 12,
      intent: "low",
      rationale: "Academic interest without commercial buying intent.",
    };
  }
  if (/competitive|landscape research|client deck|can't say who/.test(m)) {
    return {
      score: 13,
      intent: "low",
      rationale: "Reads as competitor or anonymous third-party recon, not a buyer.",
    };
  }

  // Intent signals
  if (/budget (approved|set aside)|decision by|contract up|procurement|this quarter|this week|by end of/.test(m)) {
    score += 30;
    reasons.push("explicit timeline or budget");
  }
  if (/demo|walkthrough|call|talk to|scope a pilot/.test(m)) {
    score += 12;
    reasons.push("asked for a conversation");
  }
  if (/pricing|cost|discount|quote/.test(m)) {
    score += 8;
    reasons.push("pricing-stage question");
  }
  if (/amplitude|mixpanel|heap|posthog|homegrown|unmaintainable|consolidat/.test(m)) {
    score += 10;
    reasons.push("displacing an existing tool");
  }
  if (/next year|not ready|nothing urgent|newsletter|keep me/.test(m)) {
    score -= 18;
    reasons.push("self-declared low urgency");
  }
  if (/lost|confusing|not sure|don't fully know|honestly im lost/.test(m)) {
    score -= 6;
    reasons.push("needs education");
  }

  // Fit signals
  if (lead.companySize >= 200) {
    score += 10;
    reasons.push("mid-market+ size");
  } else if (lead.companySize >= 20) {
    score += 5;
  } else {
    score -= 8;
    reasons.push("very small team");
  }
  if (enrichment.seniority === "c-level" || enrichment.seniority === "vp") {
    score += 8;
    reasons.push("senior buyer");
  }
  if (lead.source === "demo request") score += 8;
  if (lead.source === "pricing page") score += 5;
  if (lead.source === "ebook download") score -= 4;

  // Deterministic jitter so scores don't look suspiciously round
  score += (hash(lead.id + lead.email) % 7) - 3;
  score = Math.max(2, Math.min(97, Math.round(score)));

  const intent: IntentLevel = score >= 70 ? "high" : score >= 40 ? "medium" : "low";
  const rationale =
    reasons.length > 0
      ? `${reasons.slice(0, 3).join(", ")}.`.replace(/^./, (c) => c.toUpperCase())
      : "Thin signal either way; defaulting to mid-band.";

  return { score, intent, rationale };
}

export function mockDraft(lead: Lead, enrichment: Enrichment): Draft {
  const first = lead.name.trim().split(/\s+/)[0].replace(/^\w/, (c) => c.toUpperCase());
  const m = lead.message.toLowerCase();

  let opener: string;
  let next: string;

  if (/pricing|cost|quote|discount/.test(m)) {
    opener = `Thanks for digging into pricing for ${lead.company}.`;
    next = "If you can share rough event volume, I'll send exact numbers ahead of a 20-minute call.";
  } else if (/hipaa|soc 2|residency|self-host|gdpr|security|baa/.test(m)) {
    opener = `Appreciate you flagging your compliance requirements up front.`;
    next = "I'll bring our security docs and deployment options to a short call this week.";
  } else if (/demo|walkthrough/.test(m)) {
    opener = `Thanks for the demo request; noted what you want covered.`;
    next = "Does Tuesday or Wednesday work for 30 minutes with your team?";
  } else if (/retention|funnel|activation|cohort/.test(m)) {
    opener = `Sounds like ${enrichment.useCase.toLowerCase().replace(/\.$/, "")}.`;
    next = "Happy to show how similar teams set that up; 20 minutes this week?";
  } else {
    opener = `Thanks for reaching out about ${lead.company === "n/a" || lead.company === "?" ? "your project" : lead.company}.`;
    next = "If useful, I can share a quick walkthrough tailored to what you described.";
  }

  const email = `Hi ${first},\n\n${opener} ${next}\n\nAlex\nTraceview`;
  return { email };
}

/** Simulated model latency so demo mode feels like a real pipeline run. */
export function mockLatency(stage: string): number {
  return stage === "draft" ? 700 : stage === "score" ? 500 : 420;
}
