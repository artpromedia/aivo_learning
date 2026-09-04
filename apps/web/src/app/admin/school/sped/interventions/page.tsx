import { legacySchoolSpedPageRedirect } from "@/lib/admin/sped-redirect";

/**
 * Retired legacy school SPED route (design handoff 2026-09, S15; red-team
 * P1-11): there is exactly ONE school SPED workspace —
 * `/admin/school/[schoolId]/sped` (SchoolSpedWorkspaceCanonical over the
 * canonical iep-svc reads). This page never renders product data: it
 * resolves the campus from the verified session (never the tenant id, never
 * a guess) and issues a permanent (308) redirect there as `?tab=` plus
 * every original filter. It stays a page file so the admin nav registry,
 * the phone tabs and the destination audits keep a real route behind the
 * href they still carry.
 */
export default async function LegacySchoolSpedInterventionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await legacySchoolSpedPageRedirect("interventions", await searchParams);
}
