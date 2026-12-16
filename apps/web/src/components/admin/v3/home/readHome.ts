import "server-only";

import type { AcademicPeriod, DashboardValue } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { resolveCustomerAdmin } from "@/lib/admin-dashboard/scope";
import { sourcesForRoleAndScope, buildViewModel } from "@/lib/admin-dashboard/registry";
import { readVerifiedTenantIdentity } from "@/lib/admin-dashboard/tenant-identity";
import { readDistrictSources, type DistrictSourceKey } from "@/lib/admin-dashboard/sources/district";
import { readSchoolSources, type SchoolSourceKey } from "@/lib/admin-dashboard/sources/school";
import { readSpedSources, type SpedSourceKey } from "@/lib/admin-dashboard/sources/sped";
import {
  buildRebuiltDistrictHomeViewModel,
  buildRebuiltSchoolHomeViewModel,
  buildRebuiltSpedHomeViewModel,
  type SchoolOverviewPreviousFields,
} from "@/lib/admin-dashboard/rebuilt-homes";

// Keep the existing scope intersection and reporting status. The source bags and
// the old model (which includes named rows) never cross the client boundary.
export async function readHome(session: SessionData, period: AcademicPeriod, requestedSchoolId: string | null) {
  const resolved = resolveCustomerAdmin(session, { requestedSchoolId });
  if (!resolved || resolved.campusDenial) return null;
  const { scope, role } = resolved;
  const keys = sourcesForRoleAndScope(role, scope);
  if (!keys.length) return null;
  const readAt = new Date().toISOString();
  const identity = readVerifiedTenantIdentity(session, scope.tenantId);

  if (role === "district_admin") {
    const [bag, org] = await Promise.all([
      readDistrictSources(session, scope.tenantId, keys as readonly DistrictSourceKey[], period),
      identity,
    ]);
    const summary = org ?? bag.organizationSummary?.data;
    const input = {
      role,
      period,
      readAt,
      bag,
      scope: summary ? { ...scope, orgKind: summary.orgKind, displayName: summary.name } : scope,
    };
    return {
      status: buildViewModel(input),
      model: buildRebuiltDistrictHomeViewModel(input),
      trendState: bag.participationTrend?.state,
      rowsState: bag.learnersBySchool?.state,
    };
  }

  const campus = scope.schoolId;
  if (!campus) return null;
  if (role === "school_admin") {
    const [bag, org] = await Promise.all([
      readSchoolSources(session, campus, keys as readonly SchoolSourceKey[], "school", period),
      identity,
    ]);
    const input = {
      role,
      period,
      readAt,
      bag,
      scope: { ...scope, displayName: bag.schoolSummary?.data?.name ?? org?.name ?? null },
    };
    const model = buildRebuiltSchoolHomeViewModel(input);
    // This version of the reader returns sessions when distinct active learners
    // are absent. A session count must never be labelled a learner count.
    const activity = bag.lessonActivity?.data as SchoolOverviewPreviousFields | undefined;
    const sessions = typeof activity?.activeLearnersInPeriod !== "number";
    return {
      status: buildViewModel(input),
      model,
      sessions,
      trendState: bag.lessonActivity?.state,
      rowsState: bag.classHealth?.state,
      windows: !!bag.schoolIep?.data?.windows,
      reviewDays: bag.schoolIep?.data?.upcomingReviews
        ?.slice(0, model.planReviewsQueue.rows.length)
        .map((row) => row.daysUntilReview),
    };
  }
  const [bag, org] = await Promise.all([
    readSpedSources(session, campus, keys as readonly SpedSourceKey[], period),
    identity,
  ]);
  const input = {
    role,
    period,
    readAt,
    bag,
    scope: { ...scope, displayName: bag.schoolSummary?.data?.name ?? org?.name ?? null },
  };
  const model = buildRebuiltSpedHomeViewModel(input);
  const windows = bag.reviewDeadlines?.data?.windows;
  // The inclusive 30-day count overlaps the 7-day count. Do not draw the
  // distribution unless the builder supplies an exhaustive, disjoint mix.
  const { total, segments } = model.reviewDeadlineMix;
  const verified = (v: DashboardValue) => (v.state === "ok" ? v.value : NaN);
  const completeMix = !!windows && verified(total) === segments.reduce((n, s) => n + verified(s.value), 0);
  return {
    status: buildViewModel(input),
    model,
    windows: !!windows,
    completeMix,
    reviewDays: bag.reviewDeadlines?.data?.upcomingReviews
      ?.slice(0, model.planReviewsQueue.rows.length)
      .map((row) => row.daysUntilReview),
  };
}
