import "server-only";
import type { PlatformSessionView } from "@/lib/auth/console";
import {
  readAiCostsSource, readAuditSource, readBillingSource, readContentSource,
  readCouponAnalyticsSource, readCurriculumSource, readEmailsSource, readHealthSource,
  readImpersonationSource, readJobsSource, readLearnersSource, readMetricsSource,
  readPadWaitlistSource, readPilotsSource, readSeatsSource, readSecuritySource,
  readSupportSource, readTenantsSource, readTrendsSource,
} from "@/lib/platform-api/server";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { buildViewModel, sourcesForRole } from "./registry";
import { PERIOD_DAYS, type DashboardViewModel, type Period, type SourceBag, type SourceKey } from "./types";

/**
 * Server-side dashboard orchestration (command-center spec, Phase 3).
 *
 * Fetches EXACTLY the sources the role's registry entry allows — a source
 * whose owning console the role cannot see is never requested, so forbidden
 * data is neither fetched nor serialized. Reads run in parallel and degrade
 * independently; the registry then assembles the typed view model.
 */
const READERS: Record<SourceKey, (period: Period) => Promise<OverviewSourceResult<unknown>>> = {
  metrics: () => readMetricsSource(),
  trends: (period) => readTrendsSource(PERIOD_DAYS[period]),
  health: () => readHealthSource(),
  tenants: () => readTenantsSource(),
  seats: () => readSeatsSource(),
  emails: () => readEmailsSource(),
  billing: () => readBillingSource(),
  jobs: () => readJobsSource(),
  security: () => readSecuritySource(),
  learners: () => readLearnersSource(),
  pilots: () => readPilotsSource(),
  audit: () => readAuditSource(),
  support: () => readSupportSource(),
  content: () => readContentSource(),
  aiCosts: () => readAiCostsSource(),
  couponAnalytics: () => readCouponAnalyticsSource(),
  padWaitlist: () => readPadWaitlistSource(),
  curriculum: () => readCurriculumSource(),
  impersonations: () => readImpersonationSource(),
};

export async function readDashboardSources(
  session: PlatformSessionView,
  period: Period,
  overrides: Partial<typeof READERS> = {},
): Promise<SourceBag> {
  const keys = sourcesForRole(session.role, session.permissions);
  const results = await Promise.all(keys.map((key) => (overrides[key] ?? READERS[key])(period)));
  const bag: SourceBag = {};
  keys.forEach((key, i) => {
    (bag as Record<SourceKey, OverviewSourceResult<unknown>>)[key] = results[i];
  });
  return bag;
}

export async function buildDashboard(
  session: PlatformSessionView,
  period: Period,
): Promise<DashboardViewModel> {
  const bag = await readDashboardSources(session, period);
  return buildViewModel({
    role: session.role,
    permissions: session.permissions,
    operator: { email: session.email, operatorId: session.operatorId },
    period,
    bag,
    readAt: new Date().toISOString(),
  });
}
