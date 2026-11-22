import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isCustomerAdminRole } from "@aivo/admin-contracts";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import { getSession } from "@/lib/auth/session";
import { InvestorTeaserClient } from "./InvestorTeaserClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Executive 1-Page Outcome Summary (Internal)",
  robots: { index: false, follow: false },
};

const INTERNAL_ROLES = new Set(["platform_admin", "super_admin", "ops_admin", "support_admin"]);

/**
 * Internal investor/operator 1-page summary — strictly gated behind an
 * authenticated admin/operator session and stripped of raw per-learner rows.
 */
export default async function InvestorTeaserPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  if (!isCustomerAdminRole(session.role) && !INTERNAL_ROLES.has(session.role)) {
    redirect("/signin");
  }

  const payload = getValidatedCaseStudyPayload();
  // Strip individual learner summary rows before crossing into the client bundle.
  const sanitizedPayload = {
    ...payload,
    blended_learner_summaries: [],
    monitoring_checkins_feed: [],
  };
  return <InvestorTeaserClient payload={sanitizedPayload} />;
}
