import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isCustomerAdminRole } from "@aivo/admin-contracts";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import { getSession } from "@/lib/auth/session";
import { ConsolePilotMonitorClient } from "./ConsolePilotMonitorClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pilot Monitor & Calibration Sandbox (Internal)",
  robots: { index: false, follow: false },
};

const INTERNAL_ROLES = new Set(["platform_admin", "super_admin", "ops_admin", "support_admin"]);

/**
 * Internal operator/educator pilot monitor — gated behind an authenticated
 * admin/operator session so individual modeled learner cards are never exposed
 * on an unauthenticated public URL.
 */
export default async function ConsolePilotMonitorPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  if (!isCustomerAdminRole(session.role) && !INTERNAL_ROLES.has(session.role)) {
    redirect("/signin");
  }

  const payload = getValidatedCaseStudyPayload();
  return <ConsolePilotMonitorClient payload={payload} />;
}
