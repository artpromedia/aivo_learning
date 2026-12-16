import "server-only";
import type { AcademicPeriod, DashboardValue } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { resolveCustomerAdmin } from "@/lib/admin-dashboard/scope";
import { sourcesForRoleAndScope, buildViewModel } from "@/lib/admin-dashboard/registry";
import { readVerifiedTenantIdentity } from "@/lib/admin-dashboard/tenant-identity";
import { readSpedSources, type SpedSourceKey } from "@/lib/admin-dashboard/sources/sped";
import { buildRebuiltSpedHomeViewModel } from "@/lib/admin-dashboard/rebuilt-homes/sped-home";

// The legacy model carries learner names. Use it only for the existing server
// status summary, and pass only the rebuilt, anonymous projection to the client.
export async function readHome(session: SessionData, period: AcademicPeriod, requestedSchoolId: string | null) {
  const resolved = resolveCustomerAdmin(session, { requestedSchoolId });
  if (!resolved || resolved.role !== "sped_lead" || resolved.campusDenial) return null;
  const { scope, role } = resolved;
  const campus = scope.schoolId;
  const keys = sourcesForRoleAndScope(role, scope);
  if (!campus || !keys.length) return null;
  const readAt = new Date().toISOString();
  const [bag, org] = await Promise.all([
    readSpedSources(session, campus, keys as readonly SpedSourceKey[], period),
    readVerifiedTenantIdentity(session, scope.tenantId),
  ]);
  const input = {
    role,
    period,
    readAt,
    bag,
    scope: { ...scope, displayName: bag.schoolSummary?.data?.name ?? org?.name ?? null },
  };
  const model = buildRebuiltSpedHomeViewModel(input);
  const source = bag.reviewDeadlines;
  // An absent source has not been read. Preserve the state of an attempted read.
  const notRead: DashboardValue = { state: "not_configured" };
  const kpis = model.kpis.map((item) => {
    const read = item.id === "sped_active_interventions" ? bag.interventions
      : item.id === "sped_consent_active" ? bag.consent : source;
    // The intervention drill-down is absent from the canonical IEP workspace.
    const card = item.id === "sped_active_interventions" ? { ...item, href: undefined } : item;
    if (!read) return { ...card, figure: notRead };
    if (item.figure.state === "stale" && read.snapshotAt) {
      return { ...card, figure: { ...item.figure, snapshotAt: read.snapshotAt } };
    }
    return card;
  });
  const total = source ? model.reviewDeadlineMix.total : notRead;
  const verified = (v: DashboardValue) => (v.state === "ok" ? v.value : NaN);
  const completeMix = verified(total) === model.reviewDeadlineMix.segments.reduce(
    (sum, segment) => sum + verified(segment.value), 0,
  );
  // school-overview uses exact instants for counts, but rounds row days.
  // Project only the signed interval, never an identifier or a learner name.
  const asOf = source?.snapshotAt ?? source?.readAt ?? readAt;
  const reviews = source?.data?.upcomingReviews;
  const reviewDays = model.planReviewsQueue.rows.map((_, index) => {
    const date = reviews?.[index]?.reviewDate;
    return date ? (Date.parse(date) - Date.parse(asOf)) / 86_400_000 : NaN;
  });
  // Reason codes are service diagnostics. Do not serialize them into a client boundary.
  const { sourceReason: _mixReason, ...mix } = model.reviewDeadlineMix;
  const { sourceReason: _queueReason, ...queue } = model.planReviewsQueue;
  return {
    status: buildViewModel(input),
    model: {
      ...model,
      kpis,
      reviewDeadlineMix: { ...mix, total },
      planReviewsQueue: { ...queue, totalObligations: total },
    },
    completeMix,
    reviewDays,
    asOf,
  };
}
