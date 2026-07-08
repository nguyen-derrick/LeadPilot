import type { Lead, RouteDecision, RoutingRules, Score } from "./types";

/**
 * Routing is deliberately a rules layer in TypeScript, not an LLM call.
 * Routing decisions need to be deterministic, auditable, and editable by
 * revenue ops without a prompt change. The LLM informs the inputs (score,
 * intent); the business owns the thresholds.
 */
export function routeLead(
  lead: Lead,
  score: Score,
  rules: RoutingRules
): RouteDecision {
  if (score.score >= rules.qualifiedScore) {
    if (lead.companySize >= rules.enterpriseSize) {
      return {
        target: "AE",
        owner: rules.aeOwner,
        reason: `Score ${score.score} ≥ ${rules.qualifiedScore} and company size ${lead.companySize} ≥ ${rules.enterpriseSize}`,
      };
    }
    return {
      target: "SMB",
      owner: rules.smbOwner,
      reason: `Score ${score.score} ≥ ${rules.qualifiedScore} and company size ${lead.companySize} < ${rules.enterpriseSize}`,
    };
  }
  if (score.score >= rules.nurtureScore) {
    return {
      target: "Nurture",
      owner: rules.nurtureOwner,
      reason: `Score ${score.score} in nurture band [${rules.nurtureScore}, ${rules.qualifiedScore})`,
    };
  }
  return {
    target: "No action",
    owner: "—",
    reason: `Score ${score.score} < ${rules.nurtureScore}`,
  };
}
