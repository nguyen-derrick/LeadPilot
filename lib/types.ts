export type LeadSource =
  | "demo request"
  | "ebook download"
  | "pricing page"
  | "contact form";

export interface Lead {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
  companySize: number;
  source: LeadSource;
  message: string;
}

export type StageId = "enrich" | "score" | "route" | "draft";

export type StageStatus = "queued" | "running" | "done" | "failed";

export interface Enrichment {
  industry: string;
  seniority: "c-level" | "vp" | "director" | "manager" | "ic" | "student" | "unknown";
  useCase: string;
}

export type IntentLevel = "high" | "medium" | "low";

export interface Score {
  score: number; // 0-100
  intent: IntentLevel;
  rationale: string;
}

export type RouteTarget = "AE" | "SMB" | "Nurture" | "No action";

export interface RouteDecision {
  target: RouteTarget;
  owner: string;
  reason: string;
}

export interface Draft {
  email: string;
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

export interface LeadResult {
  statuses: Record<StageId, StageStatus>;
  enrichment?: Enrichment;
  score?: Score;
  route?: RouteDecision;
  draft?: Draft;
  error?: string;
}

export const STAGES: { id: StageId; label: string }[] = [
  { id: "enrich", label: "Enrich" },
  { id: "score", label: "Score" },
  { id: "route", label: "Route" },
  { id: "draft", label: "Draft" },
];
