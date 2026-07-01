import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { DistrictOverview } from "@/components/admin/DistrictOverview";

/**
 * Canonical district overview route (DoD §4). The shared `/admin` index also
 * role-switches to this same console (DoD §3), but district admins get a stable,
 * bookmarkable URL here that the sidebar links to directly. The district-admin
 * layout gate (`/admin/district/layout.tsx`) already enforces the role; the
 * caller's real district id comes from their authenticated session (never demo
 * fallback) and drives the tenant-scoped overview endpoint.
 */
export default async function DistrictOverviewPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  return <DistrictOverview districtId={session.tenantId ?? null} />;
}
