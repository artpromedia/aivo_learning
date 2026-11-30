import { confirmAffiliation, getAffiliation, type AffiliationCandidate } from "@/lib/api";

/**
 * FX10: persist the parent's district pick from the onboarding ZIP step.
 *
 * The onboarding sequence never asks the schooling mode (the Parent
 * Assessment's education-context section owns that capture), so this helper
 * carries the learner's CURRENT mode forward unchanged — the pick confirms
 * the district, nothing else.
 */
export async function confirmDistrictChoice(
  learnerId: string,
  chosen: AffiliationCandidate,
  opts: { gradeLevel?: string; postalCode: string; candidateCount: number },
): Promise<boolean> {
  const current = await getAffiliation(learnerId);
  if (current.status !== "success" || !current.data) return false;
  const res = await confirmAffiliation(learnerId, {
    schoolingMode: current.data.affiliation.schoolingMode ?? "unknown",
    districtId: chosen.districtId,
    districtName: chosen.districtName,
    postalCode: opts.postalCode,
    ...(opts.gradeLevel ? { gradeLevel: opts.gradeLevel } : {}),
    confirmed: true,
    evidence: {
      source: "onboarding_zip",
      postalCode: opts.postalCode,
      candidates: opts.candidateCount,
    },
  });
  return res.status === "success" && Boolean(res.data);
}
