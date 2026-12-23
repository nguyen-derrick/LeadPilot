import type { Detail, DetailField, Enrichment, Lead } from "./types";

/**
 * The added details behind a score. Each field has a list of places to look,
 * and an empty one moves on to the next, the way a Clay table does.
 *
 * Sample leads look things up in the made-up facts below. Imported leads only
 * use what is in their own row, and anything else stays empty.
 */

export const FIELDS: { id: DetailField; label: string }[] = [
  { id: "size", label: "Company Size" },
  { id: "industry", label: "Industry" },
  { id: "seniority", label: "Role Level" },
  { id: "email", label: "Email Type" },
  { id: "funding", label: "Funding" },
  { id: "tools", label: "Tools Used" },
  { id: "signal", label: "Buying Signal" },
];

export const SENIORITY_LABELS: Record<Enrichment["seniority"], string> = {
  "c-level": "Company leader",
  vp: "Vice president level",
  director: "Director",
  manager: "Manager",
  ic: "Team member",
  student: "Student",
  unknown: "Not clear",
};

export function peopleCount(lead: Lead) {
  if (lead.sizeUnknown) return "company size not known";
  return `${lead.companySize.toLocaleString("en-US")} ${lead.companySize === 1 ? "person" : "people"}`;
}

// ---------------------------------------------------------------------------
// Sample facts
// ---------------------------------------------------------------------------

/** Where a sample lookup goes, in order. */
const PLACES = {
  funding: ["Company Website", "News", "CRM"],
  tools: ["Company Website", "Job Posts"],
  signal: ["CRM", "Job Posts", "News"],
} as const;

type Fact = [value: string, source: string];
type Facts = { funding?: Fact; tools?: Fact; signal?: Fact };

/** Made up, like the leads themselves. */
export const SAMPLE_FACTS: Record<string, Facts> = {
  "L-1001": { funding: ["Series C, $60M", "News"], tools: ["Google Analytics, Looker", "Job Posts"] },
  "L-1002": {},
  "L-1003": { funding: ["Series A, $12M", "Company Website"] },
  "L-1004": { funding: ["Public company", "Company Website"], tools: ["Google Analytics", "Job Posts"], signal: ["Hiring 2 product analysts", "Job Posts"] },
  "L-1005": { funding: ["Self-funded", "Company Website"], tools: ["Google Analytics", "Company Website"] },
  "L-1006": { funding: ["Seed, $4M", "News"], tools: ["Mixpanel", "Job Posts"] },
  "L-1007": { funding: ["Public company", "Company Website"], tools: ["Tableau", "Job Posts"] },
  "L-1008": { funding: ["Self-funded", "Company Website"] },
  "L-1009": { funding: ["Series B, $40M", "News"], tools: ["Google Analytics", "Company Website"], signal: ["Viewed pricing 3 times", "CRM"] },
  "L-1010": { funding: ["Self-funded", "Company Website"] },
  "L-1011": { funding: ["Nonprofit", "Company Website"], tools: ["Tableau", "Job Posts"], signal: ["New patient app announced", "News"] },
  "L-1012": { funding: ["Series B, $25M", "News"], tools: ["Google Analytics", "Company Website"], signal: ["Hiring is on hold", "News"] },
  "L-1013": { tools: ["Google Analytics", "Company Website"], signal: ["Hiring a data analyst", "Job Posts"] },
  "L-1014": { funding: ["Family owned", "Company Website"] },
  "L-1015": {},
  "L-1016": { funding: ["Series A, $15M", "News"], tools: ["Looker", "Job Posts"] },
  "L-1017": {},
  "L-1018": { funding: ["Public company", "Company Website"], tools: ["Google Analytics", "Company Website"] },
  "L-1019": { funding: ["Seed, $3M", "News"], tools: ["Mixpanel", "Job Posts"], signal: ["Hiring a product analyst", "Job Posts"] },
  "L-1020": { funding: ["Series B, $35M", "News"] },
  "L-1021": {},
  "L-1022": { funding: ["Series A, $10M", "News"] },
  "L-1023": { funding: ["Public company", "Company Website"], tools: ["Power BI", "Job Posts"], signal: ["New customer app announced", "News"] },
  "L-1024": { funding: ["Self-funded", "Company Website"] },
};

// ---------------------------------------------------------------------------
// Reading the lead's own words
// ---------------------------------------------------------------------------

/** Clues for the sample leads, in any of their fields. */
const LOOSE: [RegExp, string][] = [
  [/bank|banque|fintech|insur|capital|\bpay\b|lending/i, "Financial services"],
  [/health|medical|\bmd\b|clinic|patient|telehealth|care\b/i, "Healthcare"],
  [/game|studio|entertainment|arcade/i, "Gaming"],
  [/freight|logisti|delivery|shipping|supply|fleet/i, "Logistics"],
  [/energy|solar|wind|grid|nordvind/i, "Energy"],
  [/travel|hotel|booking|fernwood/i, "Travel"],
  [/shop|cart|commerce|retail|craft|thimble/i, "E-commerce"],
  [/\.edu|university|school|college|dissertation/i, "Education"],
  [/industries|manufactur/i, "Manufacturing"],
  [/analytics|data|software|tech|dev|app\b|saas|cloud|pilot|stack|perch/i, "Software"],
  [/media|agency|marketing/i, "Media & agencies"],
];

/** Whole words that say it outright. A real company is never guessed at. */
const STRICT: [RegExp, string][] = [
  [/\b(?:bank|insurance|credit union)\b/i, "Financial services"],
  [/\b(?:hospital|clinic|healthcare|medical)\b/i, "Healthcare"],
  [/\b(?:games|gaming)\b/i, "Gaming"],
  [/\b(?:freight|logistics)\b/i, "Logistics"],
  [/\b(?:travel|hotels?)\b/i, "Travel"],
  [/\b(?:university|college|school)\b|\.edu$/i, "Education"],
  [/\bsoftware\b/i, "Software"],
];

export function readIndustry(lead: Lead): { industry: string; source: string | null; tried: string[] } {
  if (lead.extra?.industry) return { industry: lead.extra.industry, source: "Imported Row", tried: [] };
  const sample = lead.id in SAMPLE_FACTS;
  const places: [string, string][] = [
    ["Company Name", lead.company],
    ["Email Domain", domainOf(lead) ?? ""],
    ...(sample ? ([["Message", `${lead.title} ${lead.message}`]] as [string, string][]) : []),
  ];
  // The first clue in the list wins, wherever it is, so "Bank" beats "app".
  for (const [pattern, industry] of sample ? LOOSE : STRICT) {
    // Everyone here writes about software, so that word in a message says nothing about them.
    const at = places.findIndex(([name, text]) => pattern.test(text) && !(industry === "Software" && name === "Message"));
    if (at >= 0) return { industry, source: places[at][0], tried: places.slice(0, at).map(([name]) => name) };
  }
  return { industry: "Unknown", source: null, tried: places.map(([name]) => name) };
}

const PERSONAL = /^(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton|protonmail|gmx|zoho)\./i;

function domainOf(lead: Lead): string | null {
  const domain = lead.email.split("@")[1]?.trim().toLowerCase();
  // The import writes this address when a row had none.
  return domain && lead.email !== "unknown@example.com" ? domain : null;
}

function emailType(lead: Lead): string | null {
  const domain = domainOf(lead);
  if (!domain) return null;
  return `${PERSONAL.test(domain) ? "Personal" : /\.edu$/.test(domain) ? "School" : "Work"}, ${domain}`;
}

const TOOL = "amplitude|mixpanel|heap|posthog|google analytics|ga4|looker|tableau|shopify|spreadsheets|excel";
/** Only wording that says they use it now, so a tool they are comparing does not count. */
const USES = [
  new RegExp(`\\b(?:currently (?:on|using)|we use|we're using|we're on|off|replacing|our) (${TOOL})\\b`, "i"),
  /\bonline, (shopify)\b/i,
];

function toolsInMessage(message: string): string | null {
  for (const pattern of USES) {
    const hit = message.match(pattern)?.[1];
    if (hit) return hit.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return /current tool \((?:homegrown|in-house)\)/i.test(message) ? "Tool built in-house" : null;
}

export function isRivalTool(tools: string) {
  return /amplitude|mixpanel|heap|posthog|google analytics|\bga4\b|in-house/i.test(tools);
}

/** Their own round, not one they mention about someone else. */
function fundingInMessage(message: string): string | null {
  return message.match(/\bwe(?:'re| are| raised| closed)\b[^.!?]*?\b(series [a-e]|seed)\b/i)?.[1] ?? null;
}

const BUYING = /budget|contract|decision|procurement|quarter|this week|end of|by q[1-4]|replacing|consolidating|migrating/i;

// ---------------------------------------------------------------------------
// The lookup
// ---------------------------------------------------------------------------

/** Everything that can be added to a lead, one entry per field, in FIELDS order. */
export function findDetails(lead: Lead, read: Omit<Enrichment, "details">): Detail[] {
  const facts = SAMPLE_FACTS[lead.id];
  const row = facts ? "Lead Form" : "Imported Row";

  /** Looks in each place in turn and stops at the first that has it. */
  const look = (field: DetailField, places: [string, string | null | undefined][], by: Detail["by"] = "lookup"): Detail => {
    const at = places.findIndex(([, value]) => value);
    const tried = (at < 0 ? places : places.slice(0, at)).map(([source]) => source);
    return { field, value: at < 0 ? null : places[at][1]!, source: at < 0 ? null : places[at][0], tried, by };
  };
  const lookups = (field: "funding" | "tools" | "signal"): [string, string | null][] =>
    facts ? PLACES[field].map((place) => [place, facts[field]?.[1] === place ? facts[field]![0] : null]) : [];
  /** An imported column. Sample leads have none, so it is not listed for them. */
  const column = (value?: string): [string, string | undefined][] => (facts ? [] : [["Imported Row", value]]);

  const industry = readIndustry(lead);
  const known = read.industry && !/^unknown$/i.test(read.industry);
  const signal = read.signals.find((s) => BUYING.test(s));

  return [
    look("size", [[row, lead.sizeUnknown ? null : peopleCount(lead)]]),
    {
      field: "industry",
      value: known ? read.industry : null,
      source: !known ? null : industry.industry === read.industry ? industry.source : "Lead Details",
      tried: industry.tried,
      by: lead.extra?.industry ? "lookup" : "ai",
    },
    look("seniority", [["Job Title", read.seniority === "unknown" ? null : SENIORITY_LABELS[read.seniority]]], "ai"),
    look("email", [["Email Domain", emailType(lead)]]),
    look("funding", [...column(lead.extra?.funding), ["Message", fundingInMessage(lead.message)], ...lookups("funding")]),
    look("tools", [...column(lead.extra?.tools), ["Message", toolsInMessage(lead.message)], ...lookups("tools")]),
    // The AI step picks the phrases, so a signal from the message is its work.
    look("signal", [["Message", signal && `“${signal}”`], ...lookups("signal")], signal ? "ai" : "lookup"),
  ];
}
