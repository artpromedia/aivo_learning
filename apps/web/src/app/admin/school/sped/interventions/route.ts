import { NextResponse, type NextRequest } from "next/server";
import { legacySchoolSpedRedirect } from "@/lib/admin/sped-redirect";

/**
 * Retired legacy school SPED route (design handoff 2026-09, S15; red-team
 * P1-11): there is exactly ONE school SPED workspace —
 * `/admin/school/[schoolId]/sped` (SchoolSpedWorkspaceCanonical over the
 * canonical iep-svc reads). This handler 308-redirects there, resolving the
 * campus from the verified session claims (never the tenant id, never a
 * guess) and preserving every query parameter and hash as `?tab=interventions`
 * plus the original filters. No product data is fetched here.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  return legacySchoolSpedRedirect(req, "interventions");
}
