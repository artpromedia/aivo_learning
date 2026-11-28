import { CaseManagerCenter } from "@/components/iep-canonical/CaseManagerCenter";
import { getCurrentUser } from "@/lib/auth/session";
import { CASELOAD_BRAIN_REVIEW_ROLES } from "./review-access";

/**
 * Case-manager command center — design_handoff_iep_agent
 * `01-information-architecture.md` `/staff/me/caseload`.
 *
 * The staff layout supplies the signed-in user's shell and gates caseload
 * access. Case managers and counselors can also open Virtual Brain review
 * from the rows returned for their caseload.
 *
 * `CaseManagerCenter` is entirely client-fetched against the canonical IEP
 * plane and renders the honest "canonical plane not enabled" state itself
 * when `iep_canonical_cutover` is off for the tenant.
 */
export default async function StaffCaseloadPage() {
  const user = await getCurrentUser();
  return <CaseManagerCenter showBrainReviewLink={Boolean(user && CASELOAD_BRAIN_REVIEW_ROLES.includes(user.role))} />;
}
