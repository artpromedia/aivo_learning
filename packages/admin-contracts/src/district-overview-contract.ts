/**
 * DistrictOverview response contract (2026-08 /admin outage repair, P0-E).
 *
 * ONE runtime schema, shared by provider and consumer:
 *   - admin-svc's provider contract test validates the route's REAL
 *     serialized output against it (and the route declares a matching
 *     Fastify response schema);
 *   - apps/web validates the admin-svc response against it BEFORE
 *     projection, so a shape break classifies as `contract_mismatch`
 *     (not retryable, its own telemetry class) instead of masquerading
 *     as a generic network outage.
 *
 * VERSIONING — additive compatibility is explicit:
 *   - Every object here is `.passthrough()`: fields ADDED by a newer
 *     admin-svc pass an older web validator untouched. Adding fields does
 *     NOT bump the version.
 *   - Removing or retyping any field described here is a BREAKING change:
 *     bump DISTRICT_OVERVIEW_CONTRACT.version, ship the web tolerant of
 *     both versions first, then the backend. The version travels on every
 *     response in the DISTRICT_OVERVIEW_CONTRACT.header response header.
 */
import { z } from "zod";

export const DISTRICT_OVERVIEW_CONTRACT = {
  name: "district-overview",
  version: 1,
  /** Response header carrying `${name}.v${version}` on every 200. */
  header: "x-aivo-contract",
  headerValue: "district-overview.v1",
} as const;

/** Per-source read-state envelope (backend subset of AdminReadState). */
export const overviewSourceEnvelopeSchema = z
  .object({
    state: z.enum([
      "ok",
      "empty",
      "partial",
      "stale",
      "not_configured",
      "permission_limited",
      "unavailable",
    ]),
    readAt: z.string(),
    sourceAsOf: z.string().optional(),
    missingSources: z.array(z.string()).optional(),
    reasonCode: z.string().optional(),
    retryable: z.boolean().optional(),
    /** For state=stale: when the served last-known-good was verified. */
    snapshotAt: z.string().optional(),
    /** Shared-incident grouping key (one incident, one banner). */
    failureDomain: z.string().optional(),
  })
  .passthrough();

const periodResolutionSchema = z
  .object({
    requested: z.string(),
    resolved: z.boolean(),
    windowDays: z.number(),
    source: z.enum(["fixed", "school_calendar_terms"]),
    termStart: z.string().optional(),
    termEnd: z.string().optional(),
    academicYear: z.string().nullable().optional(),
    reasonCode: z.string().optional(),
  })
  .passthrough();

const countsSectionSchema = z
  .object({ total: z.number(), delta30d: z.number() })
  .passthrough();

const learnersSectionSchema = z
  .object({
    total: z.number(),
    delta30d: z.number(),
    activeInPeriod: z.number().nullable().optional(),
    previousActiveInPeriod: z.number().nullable().optional(),
    newInPeriod: z.number().nullable().optional(),
    previousNewInPeriod: z.number().nullable().optional(),
    previousWindow: z
      .object({ windowStart: z.string(), windowEnd: z.string() })
      .passthrough()
      .optional(),
    activityState: z.enum(["ok", "stale", "unavailable"]).optional(),
  })
  .passthrough();

const participationTrendSchema = z
  .object({
    previousWindow: z
      .object({
        windowStart: z.string(),
        windowEnd: z.string(),
        daysObserved: z.number(),
        avgMastery: z.number().nullable(),
        avgOnTrack: z.number().nullable(),
      })
      .passthrough()
      .nullable()
      .optional(),
    previousWindowState: z.enum(["ok", "stale", "unavailable"]).optional(),
  })
  .passthrough();

const pilotsSectionSchema = z
  .object({
    activeTotal: z.number(),
    delta30d: z.number(),
    list: z.array(
      z
        .object({
          id: z.string(),
          name: z.string(),
          status: z.string(),
          learners: z.number(),
          leadSchool: z.string().nullable(),
          extraSchools: z.number(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const complianceSectionSchema = z
  .object({
    state: z.string(),
    score: z.number().nullable(),
    calculationVersion: z.string(),
    controlModel: z.array(z.string()),
    missingEvidence: z.array(z.string()),
    reasonCode: z.string(),
    remediationPath: z.string(),
  })
  .passthrough();

const setupSignalsSchema = z
  .object({
    schoolsCount: z.number(),
    adminsCount: z.number(),
    rosteringCount: z.number(),
    brandingDone: z.boolean(),
  })
  .passthrough();

const trendPointSchema = z
  .object({
    day: z.string(),
    mastery: z.number(),
    onTrack: z.number(),
    atRisk: z.number(),
    needsSupport: z.number(),
  })
  .passthrough();

const trendDaySchema = z
  .object({
    day: z.string(),
    observed: z.boolean(),
    mastery: z.number().nullable(),
    onTrack: z.number().nullable(),
    atRisk: z.number().nullable(),
    needsSupport: z.number().nullable(),
  })
  .passthrough();

const learnersBySchoolSchema = z
  .object({
    total: z.number(),
    slices: z.array(
      z
        .object({
          schoolId: z.string(),
          name: z.string().nullable(),
          kind: z.enum(["school", "other"]),
          schoolsInGroup: z.number().optional(),
          learners: z.number(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const spedSummarySchema = z
  .object({
    activeIepGoals: z.number(),
    activeCaseloadAssignments: z.number(),
    upcomingIepReviews: z.number(),
    activeInterventions: z.number(),
    reviewWindowDays: z.number(),
    bySchool: z.array(
      z
        .object({
          schoolId: z.string(),
          schoolName: z.string().nullable(),
          activeIepGoals: z.number(),
          activeCaseloadAssignments: z.number(),
          upcomingIepReviews: z.number(),
          activeInterventions: z.number(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const recentActivityRowSchema = z
  .object({
    id: z.string(),
    action: z.string(),
    title: z.string(),
    icon: z.string(),
    subtitle: z.string().nullable(),
    actorName: z.string().nullable(),
    createdAt: z.string(),
  })
  .passthrough();

/**
 * The v1 DistrictOverview payload. Sections are nullable exactly where the
 * route's per-source honesty rules null them (a failed read is null + a
 * degraded envelope, never a fabricated zero).
 */
export const districtOverviewSchema = z
  .object({
    districtId: z.string(),
    districtName: z.string().nullable(),
    orgKind: z.enum(["district", "nonprofit", "foundation"]).nullable(),
    seatLimit: z.number().nullable(),
    generatedAt: z.string(),
    windowDays: z.number(),
    periodResolution: periodResolutionSchema.optional(),
    sources: z.record(overviewSourceEnvelopeSchema),
    schools: countsSectionSchema.nullable(),
    learners: learnersSectionSchema.nullable(),
    participationTrend: participationTrendSchema.optional(),
    pilots: pilotsSectionSchema.nullable(),
    compliance: complianceSectionSchema,
    setupSignals: setupSignalsSchema.nullable(),
    trend: z.array(trendPointSchema),
    trendDays: z.array(trendDaySchema).nullable(),
    hasTrend: z.boolean(),
    observedTrendDays: z.number(),
    learnersBySchool: learnersBySchoolSchema.nullable(),
    spedSummary: spedSummarySchema.nullable(),
    recentActivity: z.array(recentActivityRowSchema).nullable(),
    schoolsNotRostered: z.number().nullable(),
  })
  .passthrough();

export type DistrictOverviewContractV1 = z.infer<typeof districtOverviewSchema>;

/**
 * Validate an admin-svc district-overview response body. Returns the parsed
 * payload or a compact, PII-free description of the first few mismatches
 * (dot-paths + zod codes only — never values).
 */
export function validateDistrictOverview(
  body: unknown,
):
  | { ok: true; overview: DistrictOverviewContractV1 }
  | { ok: false; mismatches: string[] } {
  const parsed = districtOverviewSchema.safeParse(body);
  if (parsed.success) return { ok: true, overview: parsed.data };
  const mismatches = parsed.error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.code}`);
  return { ok: false, mismatches };
}
