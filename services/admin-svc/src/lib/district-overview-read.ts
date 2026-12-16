/**
 * District overview read model — SQL aggregation at ministry scale (WS-A).
 *
 * The previous implementation SELECTed complete school and learner row
 * sets into Node (500 schools / 260k+ learners per large tenant) across
 * ~18 statements per request. This module replaces it with EIGHT bounded
 * aggregate statements — counting, grouping, ranking, and previews all
 * happen in PostgreSQL; no statement can return an unbounded row set:
 *
 *   R1 org+schools   — tenant row + school total/delta          (1 row)
 *   R2 learners      — totals/delta + top-5-by-school + "other" (1 row)
 *   R3 pilots        — active counts + bounded, ordered list    (1 row)
 *   R4 trend         — mastery snapshots inside the window      (≤366 rows)
 *   R5 setup/sis     — SIS health + invites + branding          (1 row)
 *   R6 activity      — 6 newest allowlisted customer rows       (≤6 rows)
 *   R7 sped          — roll-up totals + deterministic preview   (1 row)
 *   R8 compliance    — tenant controls + evidence aggregate     (≤16 rows)
 *
 * Every statement carries `tenant_id = $tenant` in its own WHERE — tenant
 * pinning is a DATABASE predicate, never an application filter. Statement
 * groups keep their own read-state envelope: one failed statement degrades
 * exactly the sources it backs (WS-B bounded execution), and last-known-
 * good snapshots may re-serve a failed section as state="stale" with its
 * real age (WS-D). Requests for the same (tenant, period, contract) within
 * the fresh window COALESCE onto one in-flight read.
 *
 * Reconciliation invariants (asserted by tests):
 *   - learners.total = assigned + unassigned; top-5 + other = assigned;
 *   - SPED totals come from GROUPING() total rows, never from summing the
 *     bounded preview;
 *   - pilots list is a bounded, deterministically ordered preview with
 *     `programsTotal` carrying the true count.
 */
import { sql } from "drizzle-orm";
import { aggregateRow, previewRows, requiredBoolean, requiredCount } from "./overview-read-guards.js";
import { createCounter, type Logger } from "@aivo/observability";
import {
  SPED_ACTIVE_CASELOAD_STATUS,
  SPED_ACTIVE_GOAL_STATUS,
  SPED_ACTIVE_INTERVENTION_STATUS,
  SPED_BY_SCHOOL_PREVIEW_LIMIT,
  SPED_COUNTABLE_IEP_LIFECYCLE,
  SPED_REVIEW_LOOKBACK_DAYS,
  SPED_REVIEW_WINDOW_DAYS,
  customerVisibleActionCodes,
  presentDistrictActivity,
  type SafeActivityRow,
} from "@aivo/admin-contracts";
import {
  boundedAttempt,
  createCircuitBreaker,
  createSemaphore,
  type BoundedResult,
  type CircuitBreaker,
  type Semaphore,
} from "./bounded-read.js";
import type { SourceEnvelope } from "./source-read.js";
import {
  createDistrictOverviewSnapshotStore,
  snapshotConfigFromEnv,
  type DistrictOverviewSnapshotStore,
} from "./district-overview-snapshots.js";
import { readDistrictCompliance, type DistrictComplianceRead } from "./district-compliance.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Shared failure domain: one upstream incident, one parent banner. */
export const OVERVIEW_FAILURE_DOMAIN = "district-overview";
/** Per-statement budget; the dedicated pool's statement_timeout matches. */
const STATEMENT_TIMEOUT_MS = Number(process.env.DISTRICT_OVERVIEW_STATEMENT_TIMEOUT_MS || 4000);
/** How many of the eight statements may run concurrently per process. */
const READ_CONCURRENCY = Number(process.env.DISTRICT_OVERVIEW_READ_CONCURRENCY || 4);

const coalesceEvents = createCounter("district_overview_coalesce_total", ["event"]);

// ---------------------------------------------------------------------------
// Result shapes (bounded by construction)
// ---------------------------------------------------------------------------

export interface OrgSchoolsSection {
  name: string | null;
  type: string | null;
  seatLimit: number | null;
  tenantExists: boolean;
  schoolsTotal: number;
  schoolsDelta30: number;
}

export interface LearnersSection {
  total: number;
  delta30: number;
  newInPeriod: number;
  previousNewInPeriod: number;
  previousWindow: { windowStart: string; windowEnd: string };
  assignedTotal: number;
  topSlices: Array<{ schoolId: string; name: string | null; learners: number }>;
  otherSchools: number;
  otherLearners: number;
}

export interface LearnerActivityRead {
  state: "ok" | "unavailable";
  activeInPeriod: number | null;
  previousActiveInPeriod: number | null;
  previousWindow: { windowStart: string; windowEnd: string };
}

export interface PilotsSection {
  activeTotal: number;
  delta30: number;
  programsTotal: number;
  list: Array<{
    id: string;
    name: string;
    status: string;
    learners: number;
    leadSchool: string | null;
    extraSchools: number;
  }>;
}

export interface TrendRow {
  day: string;
  mastery: number;
  onTrack: number;
  atRisk: number;
  needsSupport: number;
}

export interface SetupSection {
  sisConnections: number;
  rosteredSchools: number;
  activeInvites: number;
  settingsPresent: boolean;
  brandingDone: boolean;
}

export interface SpedSchoolPreviewRow {
  schoolId: string;
  schoolName: string | null;
  activeIepGoals: number;
  activeCaseloadAssignments: number;
  upcomingIepReviews: number;
  activeInterventions: number;
}

export interface SpedSection {
  activeIepGoals: number;
  activeCaseloadAssignments: number;
  upcomingIepReviews: number;
  activeInterventions: number;
  reviewWindowDays: number;
  bySchool: SpedSchoolPreviewRow[];
  /** Schools with ANY sped activity — the preview's honest denominator. */
  bySchoolTotal: number;
  bySchoolPreviewLimit: number;
}

export interface DistrictOverviewSections {
  orgSchools: BoundedResult<OrgSchoolsSection>;
  learners: BoundedResult<LearnersSection>;
  pilots: BoundedResult<PilotsSection>;
  trend: BoundedResult<TrendRow[]>;
  setup: BoundedResult<SetupSection>;
  activity: BoundedResult<SafeActivityRow[]>;
  sped: BoundedResult<SpedSection>;
  compliance: BoundedResult<DistrictComplianceRead>;
  readAt: string;
  statements: number;
}

export interface OverviewReadRequest {
  tenantId: string;
  /** Coalescing/snapshot key half: the REQUESTED period string (or ""). */
  requestedPeriod: string;
  /** The resolved window in days (period resolution stays in the route). */
  trendWindowDays: number;
  trendSinceKey: string;
  contractVersion: number;
  now: Date;
  signal?: AbortSignal;
  requestId?: string;
}

export interface DistrictOverviewReader {
  read(req: OverviewReadRequest): Promise<DistrictOverviewSections>;
  /**
   * Opt-in isolated active-learner read (Finding 11): runs ONLY when the
   * caller asks (`?includeActivity=1`), never holds any of the 4 shared
   * semaphore permits, never trips the shared circuit breaker, and never
   * drops the 8-statement reuse cache. Bounds cast to ::timestamp to match
   * lesson_sessions.started_at.
   */
  readLearnerActivity(params: {
    tenantId: string;
    trendWindowDays: number;
    now: Date;
  }): Promise<LearnerActivityRead>;
  snapshots: DistrictOverviewSnapshotStore;
  breaker: CircuitBreaker;
  /** In-flight + fresh-window coalescing map size (tests/metrics). */
  coalesceSize(): number;
  close(): Promise<void>;
}

export interface CreateReaderOptions {
  /** Bounded pool (dedicated, statement_timeout set) or injected test db. */
  db: { execute: (q: any) => Promise<any> };
  /**
   * Dedicated 1-connection pool for the opt-in ?includeActivity=1 read
   * (Finding 11 / E3). Falls back to `db` in unit tests that inject a stub.
   */
  activityDb?: { execute: (q: any) => Promise<any> };
  /** Own timeout budget (ms) for the opt-in activity read (default 1500ms). */
  activityTimeoutMs?: number;
  log: Logger;
  semaphore?: Semaphore;
  breaker?: CircuitBreaker;
  snapshots?: DistrictOverviewSnapshotStore;
  freshWindowMs?: number;
  statementTimeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

export function createDistrictOverviewReader(options: CreateReaderOptions): DistrictOverviewReader {
  const { db, log } = options;
  const semaphore = options.semaphore ?? createSemaphore(READ_CONCURRENCY);
  const breaker = options.breaker ?? createCircuitBreaker();
  const snapshots =
    options.snapshots ?? createDistrictOverviewSnapshotStore({ db, log });
  const freshWindowMs = options.freshWindowMs ?? snapshotConfigFromEnv().freshWindowMs;
  const timeoutMs = options.statementTimeoutMs ?? STATEMENT_TIMEOUT_MS;

  interface CoalesceEntry {
    promise: Promise<DistrictOverviewSections>;
    settledAt: number | null;
  }
  const inflight = new Map<string, CoalesceEntry>();

  async function executeRead(req: OverviewReadRequest): Promise<DistrictOverviewSections> {
    const readAt = req.now.toISOString();
    const thirtyDaysAgo = new Date(req.now.getTime() - 30 * DAY_MS);
    const reviewWindowEnd = new Date(req.now.getTime() + SPED_REVIEW_WINDOW_DAYS * DAY_MS);
    const lookbackStart = new Date(req.now.getTime() - SPED_REVIEW_LOOKBACK_DAYS * DAY_MS);
    const currentActivityStart = new Date(req.now.getTime() - req.trendWindowDays * DAY_MS);
    const previousActivityStart = new Date(req.now.getTime() - 2 * req.trendWindowDays * DAY_MS);
    const previousTrendStart = new Date(
      Date.parse(`${req.trendSinceKey}T00:00:00.000Z`) - req.trendWindowDays * DAY_MS,
    );
    const ctx = (source: string) => ({
      source,
      requestId: req.requestId,
      timeoutMs,
      signal: req.signal,
      semaphore,
      breaker,
      log,
    });
    const tid = req.tenantId;
    let statements = 0;
    const run = async <T>(source: string, fn: () => Promise<T>): Promise<BoundedResult<T>> => {
      const result = await boundedAttempt(ctx(source), () => {
        statements += 1;
        return fn();
      });
      return result;
    };

    // The eight statements, dispatched together and bounded by the
    // semaphore (per-request) and the dedicated pool (per-process).
    const [orgSchools, learners, pilots, trend, setup, activity, sped, compliance] =
      await Promise.all([
        // R1 — organization + schools (two tiny aggregates, one row).
        run("orgSchools", async (): Promise<OrgSchoolsSection> => {
          const res: any = await db.execute(sql`
            WITH org AS (
              SELECT name, type, seat_limit
              FROM tenants
              WHERE id = ${tid}
            ),
            sch AS (
              SELECT count(*)::int AS total,
                     count(*) FILTER (WHERE created_at >= ${thirtyDaysAgo.toISOString()}::timestamp)::int AS delta30
              FROM schools
              WHERE tenant_id = ${tid}
            )
            SELECT org.name, org.type, org.seat_limit,
                   sch.total AS schools_total, sch.delta30 AS schools_delta30,
                   (org.name IS NOT NULL OR org.type IS NOT NULL) AS tenant_exists
            FROM sch LEFT JOIN org ON true
          `);
          const row = aggregateRow(res);
          return {
            name: typeof row.name === "string" ? row.name : null,
            type: typeof row.type === "string" ? row.type : null,
            seatLimit:
              typeof row.seat_limit === "number" && row.seat_limit > 0
                ? row.seat_limit
                : row.seat_limit != null && Number(row.seat_limit) > 0
                  ? Number(row.seat_limit)
                  : null,
            tenantExists: requiredBoolean(row.tenant_exists),
            schoolsTotal: requiredCount(row.schools_total),
            schoolsDelta30: requiredCount(row.schools_delta30),
          };
        }),

        // R2 — learners: ONE index scan builds per-school groups; totals,
        // 30-day delta, current/previous period new learners (0 extra statements),
        // deterministic top-5, and the collapsed "other" row all derive from that CTE.
        run("learners", async (): Promise<LearnersSection> => {
          const res: any = await db.execute(sql`
            WITH per_school AS (
              SELECT school_id,
                     count(*)::int AS learners,
                     count(*) FILTER (WHERE created_at >= ${thirtyDaysAgo.toISOString()}::timestamp)::int AS delta30,
                     count(*) FILTER (
                       WHERE created_at >= ${currentActivityStart.toISOString()}::timestamp
                         AND created_at < ${req.now.toISOString()}::timestamp
                     )::int AS new_in_period,
                     count(*) FILTER (
                       WHERE created_at >= ${previousActivityStart.toISOString()}::timestamp
                         AND created_at < ${currentActivityStart.toISOString()}::timestamp
                     )::int AS previous_new_in_period
              FROM learners
              WHERE tenant_id = ${tid} AND district_released_at IS NULL
              GROUP BY school_id
            ),
            ranked AS (
              SELECT school_id, learners,
                     row_number() OVER (ORDER BY learners DESC, school_id ASC) AS rn
              FROM per_school
              WHERE school_id IS NOT NULL
            )
            SELECT
              (SELECT coalesce(sum(learners), 0)::int FROM per_school)                    AS total,
              (SELECT coalesce(sum(delta30), 0)::int FROM per_school)                     AS delta30,
              (SELECT coalesce(sum(new_in_period), 0)::int FROM per_school)               AS new_in_period,
              (SELECT coalesce(sum(previous_new_in_period), 0)::int FROM per_school)      AS previous_new_in_period,
              (SELECT coalesce(sum(learners), 0)::int FROM ranked)                        AS assigned_total,
              (SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'schoolId', r.school_id,
                        'name', s.name,
                        'learners', r.learners) ORDER BY r.rn), '[]'::jsonb)
                 FROM ranked r
                 LEFT JOIN schools s ON s.id = r.school_id AND s.tenant_id = ${tid}
                 WHERE r.rn <= 5)                                                          AS top_slices,
              (SELECT count(*)::int FROM ranked WHERE rn > 5)                              AS other_schools,
              (SELECT coalesce(sum(learners), 0)::int FROM ranked WHERE rn > 5)            AS other_learners
          `);
          const row = aggregateRow(res);
          const topSlices = previewRows(row.top_slices) as LearnersSection["topSlices"];
          for (const slice of topSlices) requiredCount(slice.learners);
          return {
            total: requiredCount(row.total),
            delta30: requiredCount(row.delta30),
            newInPeriod: requiredCount(row.new_in_period ?? 0),
            previousNewInPeriod: requiredCount(row.previous_new_in_period ?? 0),
            previousWindow: {
              windowStart: previousActivityStart.toISOString(),
              windowEnd: currentActivityStart.toISOString(),
            },
            assignedTotal: requiredCount(row.assigned_total),
            topSlices,
            otherSchools: requiredCount(row.other_schools),
            otherLearners: requiredCount(row.other_learners),
          };
        }),

        // R3 — pilots: counts + a bounded (≤50), deterministically ordered
        // preview list with lead-school labels and extra-school counts.
        run("pilots", async (): Promise<PilotsSection> => {
          const res: any = await db.execute(sql`
            WITH progs AS (
              SELECT id, name, status, lead_school_id,
                     coalesce(enrolled_learners, 0)::int AS learners, created_at,
                     CASE status
                       WHEN 'active' THEN 0 WHEN 'starting_soon' THEN 1
                       WHEN 'paused' THEN 2 WHEN 'completed' THEN 3 ELSE 9
                     END AS status_rank
              FROM pilot_programs
              WHERE tenant_id = ${tid}
            ),
            school_counts AS (
              SELECT ps.program_id, count(*)::int AS schools
              FROM pilot_program_schools ps
              JOIN progs p ON p.id = ps.program_id
              GROUP BY ps.program_id
            ),
            preview AS (
              SELECT p.*, coalesce(sc.schools, 0) AS school_count, ls.name AS lead_school
              FROM progs p
              LEFT JOIN school_counts sc ON sc.program_id = p.id
              LEFT JOIN schools ls ON ls.id = p.lead_school_id AND ls.tenant_id = ${tid}
              ORDER BY p.status_rank ASC, p.learners DESC, p.id ASC
              LIMIT 50
            )
            SELECT
              (SELECT count(*)::int FROM progs WHERE status <> 'completed')        AS active_total,
              (SELECT count(*)::int FROM progs WHERE created_at >= ${thirtyDaysAgo.toISOString()}::timestamp) AS delta30,
              (SELECT count(*)::int FROM progs)                                     AS programs_total,
              (SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'id', id, 'name', name, 'status', status,
                        'learners', learners, 'leadSchool', lead_school,
                        'extraSchools', greatest(school_count - 1, 0))
                        ORDER BY status_rank ASC, learners DESC, id ASC), '[]'::jsonb)
                 FROM preview)                                                      AS list
          `);
          const row = aggregateRow(res);
          const list = previewRows(row.list) as PilotsSection["list"];
          for (const pilot of list) {
            requiredCount(pilot.learners);
            requiredCount(pilot.extraSchools);
          }
          return {
            activeTotal: requiredCount(row.active_total),
            delta30: requiredCount(row.delta30),
            programsTotal: requiredCount(row.programs_total),
            list,
          };
        }),

        // R4 — participation/mastery trend: bounded by current + previous
        // resolved windows (≤732 rows), ordered by day (0 extra statements).
        run("trend", async (): Promise<TrendRow[]> => {
          const res: any = await db.execute(sql`
            SELECT day, mastery, on_track, at_risk, needs_support
            FROM district_mastery_daily
            WHERE tenant_id = ${tid} AND day >= ${previousTrendStart.toISOString().slice(0, 10)}
            ORDER BY day ASC
            LIMIT ${req.trendWindowDays * 2}
          `);
          return ((res.rows ?? res) as any[]).map((r) => ({
            day: String(r.day).slice(0, 10),
            mastery: requiredCount(r.mastery),
            onTrack: requiredCount(r.on_track),
            atRisk: requiredCount(r.at_risk),
            needsSupport: requiredCount(r.needs_support),
          }));
        }),

        // R5 — roster/SIS health + invites + branding (one row). The
        // rostered-school count joins connections to the tenant's OWN
        // schools in SQL — no id sets travel to Node.
        run("setup", async (): Promise<SetupSection> => {
          const res: any = await db.execute(sql`
            WITH sis AS (
              SELECT count(*)::int AS connections,
                     count(DISTINCT s.id)::int AS rostered_schools
              FROM integration_connections ic
              LEFT JOIN schools s
                ON s.tenant_id = ${tid} AND s.id::text = ic.external_org_id
                AND ic.status IN ('authorized', 'active', 'syncing')
              WHERE ic.tenant_id = ${tid} AND ic.connector_type = 'sis'
            ),
            invites AS (
              SELECT count(*)::int AS active
              FROM district_admin_invites
              WHERE tenant_id = ${tid} AND revoked_at IS NULL
            ),
            branding AS (
              SELECT true AS present,
                     EXISTS (
                       SELECT 1 FROM jsonb_each(coalesce(ds.branding, '{}'::jsonb)) kv
                       WHERE kv.value IS NOT NULL
                         AND kv.value <> 'null'::jsonb
                         AND kv.value <> '""'::jsonb
                     ) AS done
              FROM district_settings ds
              WHERE ds.tenant_id = ${tid}
              LIMIT 1
            )
            SELECT sis.connections, sis.rostered_schools,
                   invites.active AS active_invites,
                   coalesce(branding.present, false) AS settings_present,
                   coalesce(branding.done, false) AS branding_done
            FROM sis CROSS JOIN invites
            LEFT JOIN branding ON true
          `);
          const row = aggregateRow(res);
          return {
            sisConnections: requiredCount(row.connections),
            rosteredSchools: requiredCount(row.rostered_schools),
            activeInvites: requiredCount(row.active_invites),
            settingsPresent: requiredBoolean(row.settings_present),
            brandingDone: requiredBoolean(row.branding_done),
          };
        }),

        // R6 — recent activity: allowlist enforced IN the predicate (only
        // customer-visible action codes are even read), newest six, with
        // an id tiebreak for deterministic order; presentation projects
        // through the shared allowlist (WS-H) — no arbitrary detail leaks.
        run("activity", async (): Promise<SafeActivityRow[]> => {
          const visible = customerVisibleActionCodes();
          const visibleList = sql.join(
            visible.map((code) => sql`${code}`),
            sql`, `,
          );
          const res: any = await db.execute(sql`
            SELECT id, action, actor_name, details, created_at
            FROM district_activity_log
            WHERE tenant_id = ${tid}
              AND action IN (${visibleList})
            ORDER BY created_at DESC, id DESC
            LIMIT 6
          `);
          const rows: SafeActivityRow[] = [];
          for (const r of (res.rows ?? res) as any[]) {
            const safe = presentDistrictActivity({
              id: String(r.id),
              action: String(r.action),
              actorName: r.actor_name ?? null,
              details: r.details,
              createdAt:
                r.created_at instanceof Date
                  ? r.created_at.toISOString()
                  : new Date(r.created_at).toISOString(),
            });
            if (safe) rows.push(safe);
          }
          return rows;
        }),

        // R7 — SPED roll-up: each clinical table aggregated ONCE with
        // GROUPING SETS ((school_id), ()) so totals and per-school rows
        // come from the same scan; FULL JOINs merge the ≤school-count
        // grouped rows; the preview is bounded + deterministically ordered
        // and NEVER the source of the totals.
        run("sped", async (): Promise<SpedSection> => {
          const res: any = await db.execute(sql`
            WITH tl AS (
              SELECT id, school_id FROM learners WHERE tenant_id = ${tid} AND district_released_at IS NULL
            ),
            goals AS (
              SELECT tl.school_id, grouping(tl.school_id) AS is_total, count(*)::int AS c
              FROM iep_goals g JOIN tl ON tl.id = g.learner_id
              WHERE g.status = ${SPED_ACTIVE_GOAL_STATUS}
              GROUP BY GROUPING SETS ((tl.school_id), ())
            ),
            caseload AS (
              SELECT school_id, grouping(school_id) AS is_total, count(*)::int AS c
              FROM caseload_assignments
              WHERE tenant_id = ${tid} AND status = ${SPED_ACTIVE_CASELOAD_STATUS}
              GROUP BY GROUPING SETS ((school_id), ())
            ),
            reviews AS (
              SELECT tl.school_id, grouping(tl.school_id) AS is_total, count(*)::int AS c
              FROM iep_profiles ip JOIN tl ON tl.id = ip.learner_id
              WHERE ip.review_date IS NOT NULL
                AND ip.lifecycle_state = ${SPED_COUNTABLE_IEP_LIFECYCLE}
                AND ip.review_date >= ${lookbackStart.toISOString()}::timestamp
                AND ip.review_date < ${reviewWindowEnd.toISOString()}::timestamp
              GROUP BY GROUPING SETS ((tl.school_id), ())
            ),
            ivs AS (
              SELECT tl.school_id, grouping(tl.school_id) AS is_total, count(*)::int AS c
              FROM interventions iv JOIN tl ON tl.id = iv.learner_id
              WHERE iv.status = ${SPED_ACTIVE_INTERVENTION_STATUS}
              GROUP BY GROUPING SETS ((tl.school_id), ())
            ),
            per_school AS (
              SELECT school_id,
                     coalesce(g.goals_c, 0) AS goals,
                     coalesce(cl.caseload_c, 0) AS caseload,
                     coalesce(rv.reviews_c, 0) AS reviews,
                     coalesce(iv.interventions_c, 0) AS interventions
              FROM (SELECT school_id, c AS goals_c FROM goals
                     WHERE is_total = 0 AND school_id IS NOT NULL) g
              FULL JOIN (SELECT school_id, c AS caseload_c FROM caseload
                     WHERE is_total = 0 AND school_id IS NOT NULL) cl USING (school_id)
              FULL JOIN (SELECT school_id, c AS reviews_c FROM reviews
                     WHERE is_total = 0 AND school_id IS NOT NULL) rv USING (school_id)
              FULL JOIN (SELECT school_id, c AS interventions_c FROM ivs
                     WHERE is_total = 0 AND school_id IS NOT NULL) iv USING (school_id)
            )
            SELECT
              coalesce((SELECT c FROM goals WHERE is_total = 1), 0)      AS total_goals,
              coalesce((SELECT c FROM caseload WHERE is_total = 1), 0)   AS total_caseload,
              coalesce((SELECT c FROM reviews WHERE is_total = 1), 0)    AS total_reviews,
              coalesce((SELECT c FROM ivs WHERE is_total = 1), 0)        AS total_interventions,
              (SELECT count(*)::int FROM per_school)                      AS by_school_total,
              (SELECT coalesce(jsonb_agg(row_data), '[]'::jsonb) FROM (
                 SELECT jsonb_build_object(
                          'schoolId', ps.school_id,
                          'schoolName', s.name,
                          'activeIepGoals', ps.goals,
                          'activeCaseloadAssignments', ps.caseload,
                          'upcomingIepReviews', ps.reviews,
                          'activeInterventions', ps.interventions) AS row_data
                 FROM per_school ps
                 LEFT JOIN schools s ON s.id = ps.school_id AND s.tenant_id = ${tid}
                 ORDER BY ps.goals DESC, ps.caseload DESC, ps.school_id ASC
                 LIMIT ${SPED_BY_SCHOOL_PREVIEW_LIMIT}
               ) preview)                                                 AS by_school_preview
          `);
          const row = (res.rows ?? res)[0] ?? {};
          const bySchool = (
            (typeof row.by_school_preview === "string"
              ? JSON.parse(row.by_school_preview)
              : row.by_school_preview) ?? []
          ) as SpedSchoolPreviewRow[];
          return {
            activeIepGoals: Number(row.total_goals ?? 0),
            activeCaseloadAssignments: Number(row.total_caseload ?? 0),
            upcomingIepReviews: Number(row.total_reviews ?? 0),
            activeInterventions: Number(row.total_interventions ?? 0),
            reviewWindowDays: SPED_REVIEW_WINDOW_DAYS,
            bySchool,
            bySchoolTotal: Number(row.by_school_total ?? 0),
            bySchoolPreviewLimit: SPED_BY_SCHOOL_PREVIEW_LIMIT,
          };
        }),

        // R8 — district compliance (WS-F): tenant controls + evidence
        // aggregate; ≤16 rows by construction.
        run("compliance", () => readDistrictCompliance(db, tid, req.now)),
      ]);

    return {
      orgSchools,
      learners,
      pilots,
      trend,
      setup,
      activity,
      sped,
      compliance,
      readAt,
      statements,
    };
  }

  const activityDb = options.activityDb ?? db;
  const activityTimeoutMs = options.activityTimeoutMs ?? 1_500;
  let activityInFlight = false;

  return {
    snapshots,
    breaker,
    coalesceSize: () => inflight.size,
    async readLearnerActivity({ tenantId, trendWindowDays, now }) {
      const currentStart = new Date(now.getTime() - trendWindowDays * DAY_MS);
      const previousStart = new Date(now.getTime() - 2 * trendWindowDays * DAY_MS);
      const previousWindow = {
        windowStart: previousStart.toISOString(),
        windowEnd: currentStart.toISOString(),
      };
      // E3 / Finding 11: 1-permit non-blocking gate. If an opt-in activity read
      // is already in flight, fail fast rather than queuing behind or ahead of
      // the 8 core overview reads.
      if (activityInFlight) {
        return {
          state: "unavailable",
          activeInPeriod: null,
          previousActiveInPeriod: null,
          previousWindow,
        };
      }
      activityInFlight = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // Isolated from the 8 core reads' semaphore, breaker, pool, and reuse cache.
        // Bounds cast to ::timestamp matching lesson_sessions.started_at.
        const queryPromise = activityDb.execute(sql`
          SELECT
            count(DISTINCT ls.learner_id) FILTER (
              WHERE ls.started_at >= ${currentStart.toISOString()}::timestamp
                AND ls.started_at < ${now.toISOString()}::timestamp
            )::int AS active_in_period,
            count(DISTINCT ls.learner_id) FILTER (
              WHERE ls.started_at >= ${previousStart.toISOString()}::timestamp
                AND ls.started_at < ${currentStart.toISOString()}::timestamp
            )::int AS previous_active_in_period
          FROM lesson_sessions ls
          JOIN learners l
            ON l.id = ls.learner_id
           AND l.tenant_id = ${tenantId}
           AND l.district_released_at IS NULL
          WHERE ls.tenant_id = ${tenantId}
            AND ls.started_at >= ${previousStart.toISOString()}::timestamp
            AND ls.started_at < ${now.toISOString()}::timestamp
        `);
        queryPromise.catch(() => {});
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("activity_read_timeout")),
            activityTimeoutMs,
          );
        });
        const res: any = await Promise.race([queryPromise, timeoutPromise]);
        const row = aggregateRow(res);
        return {
          state: "ok",
          activeInPeriod: requiredCount(row.active_in_period),
          previousActiveInPeriod: requiredCount(row.previous_active_in_period),
          previousWindow,
        };
      } catch (error) {
        log.warn("district_overview_learner_activity_unavailable", {
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorCode: (error as any)?.code ?? (error as any)?.cause?.code ?? null,
        });
        return {
          state: "unavailable",
          activeInPeriod: null,
          previousActiveInPeriod: null,
          previousWindow,
        };
      } finally {
        if (timer) clearTimeout(timer);
        activityInFlight = false;
      }
    },
    async read(req) {
      // Coalesce identical (tenant, period, contract) reads: concurrent
      // callers share ONE in-flight execution, and callers inside the
      // fresh window reuse the last settled result (thundering-herd
      // protection under incident retries). Auth happened in the route
      // BEFORE this point, and the key pins the tenant, so a coalesced
      // result can only ever be shared between callers authorized for the
      // same tenant's same read.
      const key = `${req.tenantId}|${req.requestedPeriod}|${req.trendWindowDays}|${req.contractVersion}`;
      const existing = inflight.get(key);
      if (existing) {
        const fresh =
          existing.settledAt === null || Date.now() - existing.settledAt <= freshWindowMs;
        if (fresh) {
          coalesceEvents.increment(1, {
            event: existing.settledAt === null ? "joined_inflight" : "served_fresh",
          });
          return existing.promise;
        }
        inflight.delete(key);
      }
      coalesceEvents.increment(1, { event: "miss" });
      const entry: CoalesceEntry = { promise: undefined as never, settledAt: null };
      entry.promise = executeRead(req)
        .then((result) => {
          entry.settledAt = Date.now();
          // Only fully-successful reads are worth reusing inside the
          // fresh window; failures must re-attempt for the next caller.
          const allOk = [
            result.orgSchools,
            result.learners,
            result.pilots,
            result.trend,
            result.setup,
            result.activity,
            result.sped,
            result.compliance,
          ].every((r) => r.ok);
          if (!allOk) inflight.delete(key);
          return result;
        })
        .catch((err) => {
          inflight.delete(key);
          throw err;
        });
      inflight.set(key, entry);
      return entry.promise;
    },
    async close() {
      inflight.clear();
    },
  };
}
