/**
 * F7 — product-observed signals for a school deployment.
 *
 * `refreshSignals` reads telemetry COUNTS from the tables that already hold
 * the truth (roster rows, accepted invitations, the first
 * `teacher_lesson_assignments` row, the first COMPLETED `lesson_sessions`
 * row, open support cases by category) and:
 *
 *   * marks a milestone `observed` ONLY from telemetry (attestation and
 *     blocking are separate human paths and are never touched here);
 *   * stores `observedAt` + `observedSource: { table, count, asOf }` on
 *     every milestone — counts and table names, never a learner id;
 *   * opens deduplicated telemetry tasks for blockers and auto-closes a
 *     telemetry task when its condition clears (manual tasks are never
 *     auto-closed);
 *   * derives `renewal_pending` when the next review falls within 30 days
 *     of the entitlement period end.
 *
 * Truth rules: a SENT invitation is never participation (only
 * `accepted_at` counts); a provisioned seat is never a learner who learned
 * (only a COMPLETED session counts); device enrollments live in the web
 * app's own database, so `devices_ready` reads `unavailable` rather than
 * being guessed; `users.last_login_at` is NOT a first login and is not used.
 */
import { and, eq, inArray } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { SCHOOL_DEPLOYMENT_MILESTONE_KEYS, schoolDeploymentMilestones, schoolDeploymentTasks, type SchoolDeploymentMilestoneKey } from "@aivo/db";
import {
  isRenewalPending,
  loadMilestones,
  loadOpenTasks,
  nextReviewAt,
  updateDeployment,
  type DeploymentRow,
  type MilestoneRow,
  type ReviewScheduleEntry,
  type TaskRow,
} from "./store.js";

const DAY_MS = 86_400_000;
export const BLOCKER_GRACE_DAYS = 14;

type Rows = { rows?: Array<Record<string, any>> } | Array<Record<string, any>>;
const asRows = (r: Rows): Array<Record<string, any>> => (Array.isArray(r) ? r : (r.rows ?? []));
const n = (v: unknown) => Number(v ?? 0);
const at = (v: unknown): Date | null => {
  if (v == null) return null;
  const d = new Date(v as string);
  return Number.isFinite(d.getTime()) ? d : null;
};

export interface ObservedSource {
  table: string | null;
  count: number | null;
  asOf: string;
  status?: "unavailable";
  reason?: string;
  detail?: Record<string, number>;
}

export interface MilestoneObservation {
  key: SchoolDeploymentMilestoneKey;
  observed: boolean;
  /** The telemetry timestamp of the first qualifying row, when the table has one. */
  firstAt: Date | null;
  source: ObservedSource;
}

export interface TelemetryCounts {
  learnersProvisioned: number;
  learnersWithCompletedLearning: number;
  teachersActive: number;
  teachersPrepared: number;
  guardiansAccepted: number;
  guardianInvitesSent: number;
  rosterEnrollments: number;
  staffAssignments: number;
  sisRosteredSchools: number;
  assignments: number;
  firstAssignmentAt: Date | null;
  completedSessions: number;
  firstCompletedAt: Date | null;
  openCasesByCategory: Record<string, number> | null;
  periodEnd: Date | null;
  reviewsSinceNext: number;
}

/** Counts only, scoped to the tenant (and the school when the deployment names one). */
export async function readTelemetry(db: any, deployment: DeploymentRow): Promise<TelemetryCounts> {
  const t = deployment.tenantId;
  const s = deployment.schoolId;
  const schoolScope = sql`${s}::uuid`;

  const [learners] = asRows(
    await db.execute(sql`
      SELECT count(*)::int AS provisioned
      FROM learners l
      WHERE l.tenant_id = ${t} AND l.district_released_at IS NULL
        AND (${schoolScope} IS NULL OR l.school_id = ${schoolScope})
    `),
  );
  const [roster] = asRows(
    await db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM classroom_enrollments ce JOIN classrooms c ON c.id = ce.classroom_id
          WHERE c.tenant_id = ${t} AND ce.removed_at IS NULL AND (${schoolScope} IS NULL OR c.school_id = ${schoolScope})) AS enrollments,
        (SELECT count(*)::int FROM staff_assignments sa JOIN schools sc ON sc.id = sa.school_id
          WHERE sc.tenant_id = ${t} AND sa.removed_at IS NULL AND (${schoolScope} IS NULL OR sa.school_id = ${schoolScope})) AS staff,
        (SELECT count(DISTINCT sc.id)::int FROM integration_connections ic JOIN schools sc
          ON sc.tenant_id = ${t} AND sc.id::text = ic.external_org_id
          WHERE ic.tenant_id = ${t} AND ic.connector_type = 'sis' AND ic.status IN ('authorized', 'active', 'syncing')
            AND (${schoolScope} IS NULL OR sc.id = ${schoolScope})) AS sis_rostered
    `),
  );
  const [teachers] = asRows(
    await db.execute(sql`
      SELECT count(DISTINCT x.user_id)::int AS prepared FROM (
        SELECT dai.accepted_user_id AS user_id FROM district_admin_invites dai
          WHERE dai.tenant_id = ${t} AND dai.role = 'TEACHER' AND dai.accepted_at IS NOT NULL AND dai.accepted_user_id IS NOT NULL
            AND (${schoolScope} IS NULL OR dai.school_id IS NULL OR dai.school_id = ${schoolScope})
        UNION
        SELECT sa.user_id FROM staff_assignments sa JOIN schools sc ON sc.id = sa.school_id
          WHERE sc.tenant_id = ${t} AND sa.removed_at IS NULL AND (${schoolScope} IS NULL OR sa.school_id = ${schoolScope})
      ) x
    `),
  );
  const [assignments] = asRows(
    await db.execute(sql`
      SELECT count(*)::int AS c, min(tla.created_at) AS first_at, count(DISTINCT tla.teacher_id)::int AS teachers
      FROM teacher_lesson_assignments tla JOIN users u ON u.id = tla.teacher_id
      WHERE tla.tenant_id = ${t} AND (${schoolScope} IS NULL OR u.school_id IS NULL OR u.school_id = ${schoolScope})
    `),
  );
  const [guardians] = asRows(
    await db.execute(sql`
      SELECT
        ((SELECT count(*)::int FROM access_invitations ai JOIN learners l ON l.id = ai.learner_id
           WHERE ai.tenant_id = ${t} AND ai.accepted_at IS NOT NULL
             AND lower(ai.relationship) IN ('parent', 'guardian', 'co_parent', 'caregiver')
             AND l.district_released_at IS NULL
             AND (${schoolScope} IS NULL OR l.school_id = ${schoolScope}))
         + (SELECT count(*)::int FROM district_admin_invites dai
           WHERE dai.tenant_id = ${t} AND dai.role = 'PARENT' AND dai.accepted_at IS NOT NULL
             AND (${schoolScope} IS NULL OR dai.school_id IS NULL OR dai.school_id = ${schoolScope}))) AS accepted,
        ((SELECT count(*)::int FROM access_invitations ai JOIN learners l ON l.id = ai.learner_id
           WHERE ai.tenant_id = ${t} AND ai.accepted_at IS NULL AND ai.cancelled_at IS NULL AND ai.declined_at IS NULL
             AND lower(ai.relationship) IN ('parent', 'guardian', 'co_parent', 'caregiver')
             AND l.district_released_at IS NULL
             AND (${schoolScope} IS NULL OR l.school_id = ${schoolScope}))
         + (SELECT count(*)::int FROM district_admin_invites dai
           WHERE dai.tenant_id = ${t} AND dai.role = 'PARENT' AND dai.accepted_at IS NULL AND dai.revoked_at IS NULL
             AND (${schoolScope} IS NULL OR dai.school_id IS NULL OR dai.school_id = ${schoolScope}))) AS sent
    `),
  );
  const [completed] = asRows(
    await db.execute(sql`
      SELECT count(*)::int AS c, min(ls.completed_at) AS first_at, count(DISTINCT ls.learner_id)::int AS learners
      FROM lesson_sessions ls JOIN learners l ON l.id = ls.learner_id
      WHERE ls.tenant_id = ${t} AND ls.status = 'COMPLETED' AND ls.completed_at IS NOT NULL
        AND l.district_released_at IS NULL
        AND (${schoolScope} IS NULL OR l.school_id = ${schoolScope})
    `),
  );
  const [period] = asRows(
    await db.execute(sql`
      SELECT coalesce(
        (SELECT current_period_end FROM subscriptions WHERE tenant_id = ${t} AND status = 'ACTIVE' ORDER BY current_period_end DESC NULLS LAST LIMIT 1),
        (SELECT ends_at FROM enterprise_contracts WHERE tenant_id = ${t} AND status = 'active' ORDER BY ends_at DESC NULLS LAST LIMIT 1)
      ) AS period_end
    `),
  );
  // Date params go over the wire as ISO text (a bare Date would be stringified in the JS locale format).
  const nextIso = deployment.nextReviewAt ? new Date(deployment.nextReviewAt).toISOString() : null;
  const [reviews] = nextIso
    ? asRows(
        await db.execute(sql`
          SELECT count(*)::int AS c FROM school_deployment_reviews r
          WHERE r.deployment_id = ${deployment.id} AND r.decided_at >= ${nextIso}::timestamptz
        `),
      )
    : [{ c: 0 }];

  // F5 cases: counts by category only, and only when the table has rows for the scope.
  let openCasesByCategory: Record<string, number> | null = null;
  try {
    const cases = asRows(
      await db.execute(sql`
        SELECT category, count(*)::int AS c FROM learning_support_cases
        WHERE tenant_id = ${t} AND status <> 'closed' AND (${schoolScope} IS NULL OR school_id IS NULL OR school_id = ${schoolScope})
        GROUP BY category ORDER BY category
      `),
    );
    if (cases.length > 0) openCasesByCategory = Object.fromEntries(cases.map((r) => [String(r.category), n(r.c)]));
  } catch (err: any) {
    if (err?.code !== "42P01") throw err;
  }

  return {
    learnersProvisioned: n(learners?.provisioned),
    learnersWithCompletedLearning: n(completed?.learners),
    teachersActive: n(assignments?.teachers),
    teachersPrepared: n(teachers?.prepared),
    guardiansAccepted: n(guardians?.accepted),
    guardianInvitesSent: n(guardians?.sent),
    rosterEnrollments: n(roster?.enrollments),
    staffAssignments: n(roster?.staff),
    sisRosteredSchools: n(roster?.sis_rostered),
    assignments: n(assignments?.c),
    firstAssignmentAt: at(assignments?.first_at),
    completedSessions: n(completed?.c),
    firstCompletedAt: at(completed?.first_at),
    openCasesByCategory,
    periodEnd: at(period?.period_end),
    reviewsSinceNext: n(reviews?.c),
  };
}

/** Live count of provisioned learners in the deployment's scope (a seat-usage fallback when signals were never refreshed). */
export async function countProvisionedLearners(db: any, deployment: Pick<DeploymentRow, "tenantId" | "schoolId">): Promise<number> {
  const [row] = asRows(
    await db.execute(sql`
      SELECT count(*)::int AS c FROM learners l
      WHERE l.tenant_id = ${deployment.tenantId} AND l.district_released_at IS NULL
        AND (${deployment.schoolId}::uuid IS NULL OR l.school_id = ${deployment.schoolId}::uuid)
    `),
  );
  return n(row?.c);
}

/** Pure: milestone observations from the counts. */
export function observeMilestones(counts: TelemetryCounts, deployment: DeploymentRow, now: Date): MilestoneObservation[] {
  const asOf = now.toISOString();
  const schedule = Array.isArray(deployment.reviewSchedule) ? (deployment.reviewSchedule as ReviewScheduleEntry[]) : [];
  const scheduled = schedule.filter((e) => Number.isFinite(new Date(e?.at).getTime()));
  const rosterCount = counts.rosterEnrollments + counts.staffAssignments;
  return [
    {
      key: "roster_ready",
      observed: rosterCount > 0 || counts.sisRosteredSchools > 0,
      firstAt: null,
      source: {
        table: "classroom_enrollments+staff_assignments",
        count: rosterCount,
        asOf,
        detail: { enrollments: counts.rosterEnrollments, staffAssignments: counts.staffAssignments, sisRosteredSchools: counts.sisRosteredSchools },
      },
    },
    {
      key: "devices_ready",
      observed: false,
      firstAt: null,
      source: {
        table: null,
        count: null,
        asOf,
        status: "unavailable",
        reason: "device enrollments live in the web app's own database (apps/web), not in this Postgres; attest this milestone from the device report",
      },
    },
    {
      key: "teachers_prepared",
      observed: counts.teachersPrepared > 0 && counts.assignments > 0,
      firstAt: counts.teachersPrepared > 0 ? counts.firstAssignmentAt : null,
      source: {
        table: "district_admin_invites(accepted)+staff_assignments+teacher_lesson_assignments",
        count: counts.teachersPrepared,
        asOf,
        detail: { teachersWithAcceptedInviteOrAssignment: counts.teachersPrepared, lessonAssignments: counts.assignments },
      },
    },
    {
      key: "guardians_onboarded",
      observed: counts.guardiansAccepted > 0,
      firstAt: null,
      source: {
        table: "access_invitations(accepted)+district_admin_invites(accepted,PARENT)",
        count: counts.guardiansAccepted,
        asOf,
        detail: { accepted: counts.guardiansAccepted, sentNotAccepted: counts.guardianInvitesSent },
      },
    },
    {
      key: "first_assignment",
      observed: counts.assignments > 0,
      firstAt: counts.firstAssignmentAt,
      source: { table: "teacher_lesson_assignments", count: counts.assignments, asOf },
    },
    {
      key: "first_completed_learning",
      observed: counts.completedSessions > 0,
      firstAt: counts.firstCompletedAt,
      source: { table: "lesson_sessions(status=COMPLETED)", count: counts.completedSessions, asOf, detail: { learnersWithCompletedLearning: counts.learnersWithCompletedLearning } },
    },
    {
      key: "review_scheduled",
      observed: scheduled.length > 0,
      firstAt: scheduled.length > 0 ? new Date(deployment.createdAt) : null,
      source: { table: "school_deployments.review_schedule", count: scheduled.length, asOf },
    },
  ];
}

export interface TelemetryTaskSpec {
  kind: string;
  ref: string;
  title: string;
  evidence: Record<string, unknown>;
}

/** Pure: which telemetry tasks should be open right now. */
export function blockerTasks(counts: TelemetryCounts, deployment: DeploymentRow, milestones: MilestoneRow[], now: Date): TelemetryTaskSpec[] {
  const specs: TelemetryTaskSpec[] = [];
  const asOf = now.toISOString();
  const rosterCount = counts.rosterEnrollments + counts.staffAssignments + counts.sisRosteredSchools;
  if (rosterCount === 0) {
    specs.push({ kind: "roster_missing", ref: "roster", title: "No roster rows yet: no classroom enrollments, staff assignments or SIS-rostered school", evidence: { counts: { enrollments: 0, staffAssignments: 0, sisRosteredSchools: 0 }, asOf } });
  }
  const rosterMilestone = milestones.find((m) => m.milestoneKey === "roster_ready");
  const launchAnchor = rosterMilestone?.observedAt ? new Date(rosterMilestone.observedAt) : new Date(deployment.createdAt);
  const daysSinceLaunch = (now.getTime() - launchAnchor.getTime()) / DAY_MS;
  if (counts.assignments === 0 && daysSinceLaunch >= BLOCKER_GRACE_DAYS) {
    specs.push({
      kind: "no_teacher_assignment_after_14_days",
      ref: "teacher",
      title: `No teacher lesson assignment ${Math.floor(daysSinceLaunch)} days after launch`,
      evidence: { counts: { lessonAssignments: 0, teachersPrepared: counts.teachersPrepared }, since: launchAnchor.toISOString(), asOf },
    });
  }
  if (counts.firstAssignmentAt && counts.completedSessions === 0) {
    const days = (now.getTime() - counts.firstAssignmentAt.getTime()) / DAY_MS;
    if (days >= BLOCKER_GRACE_DAYS) {
      specs.push({
        kind: "no_completed_learning_after_14_days_of_first_assignment",
        ref: "learning",
        title: `No completed lesson session ${Math.floor(days)} days after the first assignment`,
        evidence: { counts: { completedSessions: 0, lessonAssignments: counts.assignments }, firstAssignmentAt: counts.firstAssignmentAt.toISOString(), asOf },
      });
    }
  }
  if (counts.guardiansAccepted === 0 && counts.learnersProvisioned > 0) {
    specs.push({
      kind: "guardians_not_onboarded",
      ref: "guardians",
      title: `No guardian has accepted an invitation (${counts.guardianInvitesSent} sent, ${counts.learnersProvisioned} learners provisioned)`,
      evidence: { counts: { accepted: 0, sentNotAccepted: counts.guardianInvitesSent, learnersProvisioned: counts.learnersProvisioned }, asOf },
    });
  }
  if (deployment.nextReviewAt && new Date(deployment.nextReviewAt).getTime() < now.getTime() && counts.reviewsSinceNext === 0 && deployment.status !== "ended") {
    specs.push({
      kind: "review_overdue",
      ref: "review",
      title: `Scheduled review ${new Date(deployment.nextReviewAt).toISOString().slice(0, 10)} has not been recorded`,
      evidence: { scheduledAt: new Date(deployment.nextReviewAt).toISOString(), asOf },
    });
  }
  return specs;
}

export interface RefreshResult {
  deployment: DeploymentRow;
  milestones: MilestoneRow[];
  tasks: { opened: number; closed: number };
  signals: Record<string, unknown>;
}

/**
 * Read telemetry, apply observations to the milestone rows, reconcile the
 * telemetry tasks and store the aggregated signals — inside the caller's
 * transaction. `expectedVersion` guards the deployment row.
 */
export async function refreshSignals(tx: any, deployment: DeploymentRow, expectedVersion: number, now: Date): Promise<RefreshResult> {
  const counts = await readTelemetry(tx, deployment);
  const current = await loadMilestones(tx, deployment.id);
  const observations = observeMilestones(counts, deployment, now);

  for (const obs of observations) {
    const row = current.find((m) => m.milestoneKey === obs.key);
    if (!row) continue;
    const patch: Partial<typeof schoolDeploymentMilestones.$inferInsert> = { observedSource: obs.source, updatedAt: now };
    if (obs.observed) {
      if (!row.observedAt) patch.observedAt = obs.firstAt ?? now;
      // Telemetry is the ONLY path into `observed`; attested / blocked rows keep their human status.
      if (row.status === "not_started") patch.status = "observed";
    }
    await tx.update(schoolDeploymentMilestones).set(patch).where(eq(schoolDeploymentMilestones.id, row.id));
  }
  const milestones = await loadMilestones(tx, deployment.id);

  // Telemetry tasks: open what is missing, close what cleared; manual tasks untouched.
  const specs = blockerTasks(counts, deployment, milestones, now);
  const open: TaskRow[] = await loadOpenTasks(tx, deployment.id);
  const wanted = new Map(specs.map((s) => [`${deployment.id}:${s.kind}:${s.ref}`, s]));
  let opened = 0;
  let closed = 0;
  for (const spec of specs) {
    const key = `${deployment.id}:${spec.kind}:${spec.ref}`;
    if (open.some((t) => t.dedupKey === key)) continue;
    await tx.insert(schoolDeploymentTasks).values({
      deploymentId: deployment.id,
      dedupKey: key,
      kind: spec.kind,
      title: spec.title,
      source: "telemetry",
      status: "open",
      evidence: { ...spec.evidence, openedBy: "telemetry" },
      updatedBy: "telemetry",
      createdAt: now,
      updatedAt: now,
    });
    opened += 1;
  }
  const stale = open.filter((t) => t.source === "telemetry" && !wanted.has(t.dedupKey));
  if (stale.length > 0) {
    await tx
      .update(schoolDeploymentTasks)
      .set({ status: "done", completedAt: now, updatedBy: "telemetry", updatedAt: now, evidence: sql`coalesce(${schoolDeploymentTasks.evidence}, '{}'::jsonb) || ${JSON.stringify({ autoClosedBy: "telemetry", autoClosedAt: now.toISOString() })}::jsonb` })
      .where(and(eq(schoolDeploymentTasks.deploymentId, deployment.id), inArray(schoolDeploymentTasks.id, stale.map((t) => t.id))));
    closed = stale.length;
  }

  const signals: Record<string, unknown> = {
    learnersProvisioned: counts.learnersProvisioned,
    learnersWithCompletedLearning: counts.learnersWithCompletedLearning,
    teachersActive: counts.teachersActive,
    guardiansAccepted: counts.guardiansAccepted,
    ...(counts.openCasesByCategory ? { openCasesByCategory: counts.openCasesByCategory } : {}),
    periodEnd: counts.periodEnd ? counts.periodEnd.toISOString() : null,
    asOf: now.toISOString(),
  };
  const previous = (deployment.signals ?? {}) as Record<string, unknown>;
  const merged = { ...previous, ...signals };

  // Derived status: renewal window.
  const schedule = Array.isArray(deployment.reviewSchedule) ? (deployment.reviewSchedule as ReviewScheduleEntry[]) : [];
  const next = nextReviewAt(schedule, now);
  let status = deployment.status;
  if (status === "active" && isRenewalPending(next, counts.periodEnd)) status = "renewal_pending";
  else if (status === "renewal_pending" && !isRenewalPending(next, counts.periodEnd)) status = "active";

  const updated = await updateDeployment(tx, deployment.id, expectedVersion, { signals: merged, signalsAsOf: now, nextReviewAt: next, status }, now);
  return { deployment: updated, milestones, tasks: { opened, closed }, signals };
}

export const MILESTONE_KEYS = SCHOOL_DEPLOYMENT_MILESTONE_KEYS;
