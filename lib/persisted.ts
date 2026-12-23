import { DEFAULT_RULES, TONES, type Lead, type LeadResult, type RoutingRules, type StageId, type Tone } from "./types";

/**
 * Storage is an untrusted boundary, exactly like a model response.
 *
 * It outlives deploys: a browser can hold state written by a build whose data
 * model no longer exists. An earlier version of this app stored a draft as
 * `{ email: string }` under these very keys; this one renders
 * `draft.followUps` and `enrichment.signals`, so restoring that old object
 * white-screened the lead page with "a client-side exception has occurred".
 *
 * Two defences, because either alone is thin:
 *   1. Versioned keys, so a shape change cannot collide with what is already
 *      in the browser.
 *   2. Shape checks on the way in, so a partial write, a hand-edited value or
 *      a version we failed to bump is dropped rather than rendered.
 */
const VERSION = "v3";

export const KEYS = {
  rules: `leadpilot.${VERSION}.rules`,
  tone: `leadpilot.${VERSION}.tone`,
  leads: `leadpilot.${VERSION}.leads`,
  results: `leadpilot.${VERSION}.results`,
} as const;

/** Keys written by builds before the shape checks existed. */
const LEGACY_KEYS = [
  "leadpilot.rules",
  "leadpilot.tone",
  "leadpilot.leads",
  "leadpilot.results",
  // Scores from before leads could be enriched. They count things a first look does not.
  "leadpilot.v2.rules",
  "leadpilot.v2.tone",
  "leadpilot.v2.leads",
  "leadpilot.v2.results",
];

const STAGE_IDS: StageId[] = ["enrich", "score", "route", "draft"];
const STATUSES = ["queued", "running", "done", "failed"];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const strArray = (v: unknown) => Array.isArray(v) && v.every(isStr);

export function isLead(value: unknown): value is Lead {
  if (!isObject(value)) return false;
  return (
    isStr(value.id) &&
    isStr(value.name) &&
    isStr(value.email) &&
    isStr(value.company) &&
    isStr(value.title) &&
    isNum(value.companySize) &&
    isStr(value.source) &&
    isStr(value.message) &&
    // Added later, so older leads are valid without them.
    (value.extra === undefined || (isObject(value.extra) && Object.values(value.extra).every(isStr)))
  );
}

function isEmail(v: unknown): boolean {
  return isObject(v) && isStr(v.subject) && isStr(v.body);
}

function isScore(score: unknown): boolean {
  if (!isObject(score)) return false;
  if (!isNum(score.score) || !isStr(score.intent)) return false;
  if (!isStr(score.rationale) || !isStr(score.missing)) return false;
  // Added later than the rest, so older results are valid without it.
  if (score.factors === undefined) return true;
  return Array.isArray(score.factors) && score.factors.every((f) => isObject(f) && isStr(f.label) && isStr(f.effect));
}

const isStrOrNull = (v: unknown) => v === null || isStr(v);

function isDetail(v: unknown): boolean {
  return isObject(v) && isStr(v.field) && isStrOrNull(v.value) && isStrOrNull(v.source) && strArray(v.tried) && isStr(v.by);
}

/**
 * True only for a result this build can render end to end. Stages are
 * optional -- a half-run lead is legitimate -- but anything present must
 * carry the fields the UI reads without guarding.
 */
export function isResult(value: unknown): value is LeadResult {
  if (!isObject(value)) return false;

  if (!isObject(value.statuses)) return false;
  for (const stage of STAGE_IDS) {
    if (!STATUSES.includes(value.statuses[stage] as string)) return false;
  }

  const { enrichment, score, before, route, draft } = value;

  if (enrichment !== undefined) {
    if (!isObject(enrichment)) return false;
    if (!isStr(enrichment.industry) || !isStr(enrichment.seniority)) return false;
    if (!isStr(enrichment.useCase) || !strArray(enrichment.signals)) return false;
    const { details } = enrichment;
    if (details !== undefined && !(Array.isArray(details) && details.every(isDetail))) return false;
  }

  if (score !== undefined && !isScore(score)) return false;
  if (before !== undefined && !isScore(before)) return false;

  if (route !== undefined) {
    if (!isObject(route)) return false;
    if (!isStr(route.target) || !isStr(route.owner) || !isStr(route.reason)) return false;
    if (route.slaHours !== null && !isNum(route.slaHours)) return false;
  }

  if (draft !== undefined) {
    if (!isEmail(draft)) return false;
    if (!isStr((draft as Record<string, unknown>).tone)) return false;
    const { followUps } = draft as Record<string, unknown>;
    if (!Array.isArray(followUps) || followUps.length !== 2) return false;
    for (const f of followUps) {
      if (!isEmail(f)) return false;
      if (!isNum((f as Record<string, unknown>).day)) return false;
      if (!isStr((f as Record<string, unknown>).angle)) return false;
    }
  }

  return true;
}

/** Saved rules, keeping only values of the right type. The rest use defaults. */
export function readRules(value: unknown): RoutingRules {
  const rules: RoutingRules = { ...DEFAULT_RULES };
  if (!isObject(value)) return rules;
  for (const key of Object.keys(rules) as (keyof RoutingRules)[]) {
    const saved = value[key];
    if (typeof saved === typeof rules[key] && (isStr(saved) || isNum(saved))) {
      Object.assign(rules, { [key]: saved });
    }
  }
  return rules;
}

/** A saved tone, or null when it is not one this build knows. */
export function readTone(value: unknown): Tone | null {
  return TONES.find((t) => t.id === value)?.id ?? null;
}

/** Clear this build's saved state, and anything an older build left behind. */
export function clearPersisted() {
  for (const key of [...Object.values(KEYS), ...LEGACY_KEYS]) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      /* private mode */
    }
  }
}
