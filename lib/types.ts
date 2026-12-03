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

export interface Score {
  score: number; // 0-100
  intent: IntentLevel;
  rationale: string;
  /** What would most move this score, in a few words. Shown to the rep. */
  missing: string;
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

/**
 * Tone is a first-class control rather than a prompt the user retypes.
 * It changes the system prompt in live mode and the template family in demo
 * mode, so the same lead can be re-drafted without editing anything.
 */
export type Tone = "direct" | "warm" | "technical" | "executive";

export const TONES: { id: Tone; label: string; hint: string }[] = [
  { id: "direct", label: "Direct", hint: "Short, plain, one ask. The default." },
  { id: "warm", label: "Warm", hint: "A touch more human; still no filler." },
  { id: "technical", label: "Technical", hint: "Speaks to builders: SDKs, schemas, volume." },
  { id: "executive", label: "Executive", hint: "Outcome-first, three lines, no detail." },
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
  nurtureOwner: "Lifecycle (automated)",
};

/** Wall-clock milliseconds per stage, so the run is measurable, not vibes. */
export type StageTimings = Partial<Record<StageId, number>>;

export interface LeadResult {
  statuses: Record<StageId, StageStatus>;
  timings: StageTimings;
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
    timings: {},
  };
}
