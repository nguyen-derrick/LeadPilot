import type { Lead, RouteDecision, RoutingRules, Score } from "./types";

/**
 * Who follows up is decided by rules, never by the model. The same score and
 * company size always give the same answer, and a sales team can read or change
 * the cutoffs without touching a prompt.
 */
export function routeLead(
  lead: Lead,
  score: Score,
  rules: RoutingRules
): RouteDecision {
  const size = rules.enterpriseSize.toLocaleString("en-US");
  // An unknown size never counts as a large account.
  const known = !lead.sizeUnknown;
  const company = known ? `A company of ${lead.companySize.toLocaleString("en-US")}` : "";
  if (score.score >= rules.qualifiedScore) {
    if (known && lead.companySize >= rules.enterpriseSize) {
      return {
        target: "AE",
        owner: rules.aeOwner,
        slaHours: 1,
        reason: `Score ${score.score} meets the ${rules.qualifiedScore} cutoff. ${company} meets the ${size} cutoff for large accounts.`,
      };
    }
    return {
      target: "SMB",
      owner: rules.smbOwner,
      slaHours: 4,
      reason: `Score ${score.score} meets the ${rules.qualifiedScore} cutoff. ${known ? `${company} is under the ${size} cutoff for large accounts.` : "Company size is not known, so this is not treated as a large account."}`,
    };
  }
  if (score.score >= rules.nurtureScore) {
    return {
      target: "Nurture",
      owner: rules.nurtureOwner,
      slaHours: 48,
      reason: `Score ${score.score} is between the ${rules.nurtureScore} and ${rules.qualifiedScore} cutoffs.`,
    };
  }
  return {
    target: "No action",
    owner: "—",
    slaHours: null,
    reason: `Score ${score.score} is under the ${rules.nurtureScore} cutoff for a follow-up.`,
  };
}
