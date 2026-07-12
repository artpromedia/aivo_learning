/**
 * Deterministic seed dataset for the initial report set (Sprint 10).
 *
 * This fixture is served ONLY in non-production environments (or a deployed env
 * that explicitly opts in with REPORTS_ALLOW_SEED_DATA=1). In production the
 * resolvers go through ServiceDataSource, which fetches from the owning
 * services and fails closed until each query is wired — reports never serve
 * this fabricated data in production. The seam is registry/data-source.ts;
 * resolvers must not import this module directly. Keeping the fixture lets
 * reports stay reproducible and snapshot-testable, and keeps the "all reports
 * run < 30s on seeded data" DoD check meaningful without a live backend.
 */

export interface SeedTenant {
  tenantId: string;
  districtId: string;
  schoolId: string;
  name: string;
  /** Billing plan id (production values come from the billing plan catalog,
   *  e.g. "free" | "pro" | "premium" | "enterprise"; legacy ids may appear). */
  plan: string;
  createdAt: string;
  seatsLicensed: number;
  seatsActive: number;
  mrrUsd: number;
  dau: number;
  wau: number;
  mau: number;
  enrollment: number;
  /** ISO timestamp of the last completed SIS import; null = never synced.
   *  (null is real "no sync yet" data, distinct from source-unavailable,
   *  which fails the run.) */
  sisLastSyncAt: string | null;
  sisStatus: "healthy" | "degraded" | "failed" | "not_connected";
  dsarOpen: number;
  dsarClosed: number;
  learningMinutes: number;
  interventions: number;
  attendanceProxyPct: number;
}

function iso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString();
}

export const SEED_TENANTS: SeedTenant[] = [
  {
    tenantId: "tenant-springfield",
    districtId: "district-springfield",
    schoolId: "school-springfield-elem",
    name: "Springfield Elementary",
    plan: "growth",
    createdAt: iso(420),
    seatsLicensed: 500,
    seatsActive: 437,
    mrrUsd: 2495,
    dau: 180,
    wau: 320,
    mau: 437,
    enrollment: 437,
    sisLastSyncAt: iso(0),
    sisStatus: "healthy",
    dsarOpen: 1,
    dsarClosed: 12,
    learningMinutes: 58_200,
    interventions: 34,
    attendanceProxyPct: 0.94,
  },
  {
    tenantId: "tenant-shelbyville",
    districtId: "district-springfield",
    schoolId: "school-shelbyville-mid",
    name: "Shelbyville Middle",
    plan: "starter",
    createdAt: iso(300),
    seatsLicensed: 300,
    seatsActive: 210,
    mrrUsd: 990,
    dau: 95,
    wau: 165,
    mau: 210,
    enrollment: 210,
    sisLastSyncAt: iso(2),
    sisStatus: "degraded",
    dsarOpen: 0,
    dsarClosed: 5,
    learningMinutes: 24_900,
    interventions: 18,
    attendanceProxyPct: 0.89,
  },
  {
    tenantId: "tenant-riverdale",
    districtId: "district-riverdale",
    schoolId: "school-riverdale-high",
    name: "Riverdale High",
    plan: "enterprise",
    createdAt: iso(180),
    seatsLicensed: 1200,
    seatsActive: 1130,
    mrrUsd: 7980,
    dau: 540,
    wau: 880,
    mau: 1130,
    enrollment: 1130,
    sisLastSyncAt: iso(1),
    sisStatus: "healthy",
    dsarOpen: 3,
    dsarClosed: 20,
    learningMinutes: 142_700,
    interventions: 76,
    attendanceProxyPct: 0.91,
  },
];

/** Synthetic incident-frequency series for the platform incident report. */
export const SEED_INCIDENTS = [
  { month: "2026-01", count: 4, sev1: 0, sev2: 1 },
  { month: "2026-02", count: 2, sev1: 0, sev2: 0 },
  { month: "2026-03", count: 5, sev1: 1, sev2: 2 },
  { month: "2026-04", count: 3, sev1: 0, sev2: 1 },
  { month: "2026-05", count: 1, sev1: 0, sev2: 0 },
];
