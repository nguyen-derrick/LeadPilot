export type LeadSource =
  | "demo request"
  | "ebook download"
  | "pricing page"
  | "contact form";

export const LEAD_SOURCES: LeadSource[] = [
  "demo request",
  "pricing page",
  "contact form",
  "ebook download",
];

export interface Lead {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
  companySize: number;
  source: LeadSource;
  message: string;
  receivedAt?: string;
  /** Set when an imported row had no company size. `companySize` is then 1. */
  sizeUnknown?: boolean;
  /** Details that came with an imported row, such as enriched Clay columns. */
  extra?: { funding?: string; industry?: string; tools?: string };
}

export type StageId = "enrich" | "score" | "route" | "draft";

export type StageStatus = "queued" | "running" | "done" | "failed";

export type DetailField = "size" | "industry" | "funding" | "tools" | "seniority" | "email" | "signal";

/** One added detail: what was found, where, and which places came up empty. */
export interface Detail {
  field: DetailField;
  /** Null when no source had it. Never filled with a guess. */
  value: string | null;
  source: string | null;
  /** Sources checked first that did not have it. */
  tried: string[];
  /** Who worked it out: the AI step, or a plain lookup. */
  by: "ai" | "lookup";
}

export interface Enrichment {
  industry: string;
  seniority:
    | "c-level"
    | "vp"
    | "director"
    | "manager"
    | "ic"
    | "student"
    | "unknown";
  useCase: string;
  /** Short, concrete signals pulled from the lead's own words. */
  signals: string[];
  /** Present once the lead has been enriched. Without it, only the message has been read. */
  details?: Detail[];
}

export type IntentLevel = "high" | "medium" | "low";

/** One reason behind a score, and which way it moved it. */
export interface ScoreFactor {
  label: string;
  effect: "up" | "down";
  /** The added detail behind it, when there is one. */
  field?: DetailField;
}

export interface Score {
  score: number; // 0-100
  intent: IntentLevel;
  rationale: string;
  /** What would most move this score, in a few words. Shown to the rep. */
  missing: string;
  /** Absent on results saved by older versions. */
  factors?: ScoreFactor[];
}

export type RouteTarget = "AE" | "SMB" | "Nurture" | "No action";

export const ROUTE_TARGETS: RouteTarget[] = ["AE", "SMB", "Nurture", "No action"];

export interface RouteDecision {
  target: RouteTarget;
  owner: string;
  reason: string;
  /** Hours the rep is expected to respond within, by band. */
  slaHours: number | null;
}

/** What each route is called on screen. The ids above are what is stored. */
export const ROUTE_LABELS: Record<RouteTarget, string> = {
  AE: "Large Accounts",
  SMB: "Small Accounts",
  Nurture: "Stay in Touch",
  "No action": "No Follow-Up",
};

/** Tone changes the prompt, or the template when no key is set. */
export type Tone = "direct" | "warm" | "technical" | "executive";

export const TONES: { id: Tone; label: string; hint: string }[] = [
  { id: "direct", label: "Direct", hint: "Short and plain, with one ask." },
  { id: "warm", label: "Warm", hint: "A little friendlier, still brief." },
  { id: "technical", label: "Technical", hint: "For engineers who read the docs." },
  { id: "executive", label: "Executive", hint: "Three lines, outcome first." },
];

export interface EmailMessage {
  subject: string;
  body: string;
}

export interface FollowUp extends EmailMessage {
  /** Days after the first touch. */
  day: number;
  /** Why this follow-up exists at all, shown above the draft. */
  angle: string;
}

export interface Draft extends EmailMessage {
  tone: Tone;
  followUps: FollowUp[];
}

export interface RoutingRules {
  qualifiedScore: number; // score >= this is sales-ready (default 70)
  enterpriseSize: number; // company size >= this goes to AE (default 200)
  nurtureScore: number; // score >= this (and < qualifiedScore) nurtures (default 40)
  aeOwner: string;
  smbOwner: string;
  nurtureOwner: string;
}

export const DEFAULT_RULES: RoutingRules = {
  qualifiedScore: 70,
  enterpriseSize: 200,
  nurtureScore: 40,
  aeOwner: "Marisol Vega",
  smbOwner: "Dan Okafor",
  nurtureOwner: "Automated emails",
};

export interface LeadResult {
  statuses: Record<StageId, StageStatus>;
  enrichment?: Enrichment;
  score?: Score;
  /** The score from the message alone, kept to compare with after enriching. */
  before?: Score;
  route?: RouteDecision;
  draft?: Draft;
  error?: string;
  /** Set when the rep has edited the draft by hand. */
  edited?: boolean;
  completedAt?: number;
}

export const STAGES: { id: StageId; label: string; kind: "llm" | "code" }[] = [
  { id: "enrich", label: "Enrich", kind: "llm" },
  { id: "score", label: "Score", kind: "llm" },
  { id: "route", label: "Assign", kind: "code" },
  { id: "draft", label: "Write", kind: "llm" },
];

export function emptyResult(): LeadResult {
  return {
    statuses: { enrich: "queued", score: "queued", route: "queued", draft: "queued" },
  };
}
