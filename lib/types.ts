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
}

export type StageId = "enrich" | "score" | "route" | "draft";

export type StageStatus = "queued" | "running" | "done" | "failed";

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
}

export type IntentLevel = "high" | "medium" | "low";

/** One reason behind a score, and which way it moved it. */
export interface ScoreFactor {
  label: string;
  effect: "up" | "down";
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
  { id: "route", label: "Route", kind: "code" },
  { id: "draft", label: "Draft", kind: "llm" },
];

export function emptyResult(): LeadResult {
  return {
    statuses: { enrich: "queued", score: "queued", route: "queued", draft: "queued" },
  };
}
