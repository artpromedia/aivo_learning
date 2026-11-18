/**
 * IX04 — LMS assignments from LTI (contract §G4 / §G5) and the tenant
 * consent gate (§A6).
 *
 *   - A deep-link selection creates `lms_assignments` rows in `pending_link`
 *     (the platform has not created its line item yet).
 *   - A later launch of that link carries custom `aivo_assignment_id` plus
 *     the AGS endpoint claim: the row is bound to the persisted resource link
 *     and its line item, and becomes `active`.
 *   - A launch of a link configured by hand in the LMS (custom
 *     `aivo_activity_type` / `aivo_activity_id`, AGS line item) upserts the
 *     row for (tenant, 'lti', resource link).
 *   - A launch without AIVO custom params creates nothing: work done outside
 *     an assignment posts nothing.
 *
 * Every write is scoped by the tenant + platform resolved from the VERIFIED
 * registration; ids from claims are only looked up inside that scope.
 */
import { and, eq, isNull, isNotNull, sql } from "drizzle-orm";
import {
  classrooms,
  idempotencyKeys,
  lmsAssignments,
  ltiAgsLineitems,
  tenantStudentDataConsent,
  type LmsActivityType,
  type LmsAssignmentStatus,
  type LmsGradingMode,
} from "@aivo/db";
import { resolveCatalogActivity, DEFAULT_SCORE_MAXIMUM } from "./activity-catalog.js";
import { AGS_SCORE_SCOPE } from "./ags-token.js";
import { isUuid } from "./jit.js";
import type { LtiDb } from "./persistence.js";

export const AGS_ENDPOINT_CLAIM = "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint";
export const CUSTOM_CLAIM = "https://purl.imsglobal.org/spec/lti/claim/custom";
export const LIS_CLAIM = "https://purl.imsglobal.org/spec/lti/claim/lis";

/** Upper bound on a teacher-chosen score maximum (numeric(10,2) holds far more). */
export const MAX_SCORE_MAXIMUM = 10_000;
const MAX_TITLE = 500;

export function parseGradingMode(value: unknown): LmsGradingMode | null {
  return value === "graded" || value === "completion" ? value : null;
}

/** A finite score maximum in (0, MAX_SCORE_MAXIMUM], rounded to cents; null otherwise. */
export function parseScoreMaximum(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > MAX_SCORE_MAXIMUM) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Homework help posts completion only (never a correctness score), so a
 * homework assignment is always completion-mode whatever was asked.
 */
export function effectiveGradingMode(
  activityType: LmsActivityType,
  requested: LmsGradingMode,
): LmsGradingMode {
  return activityType === "homework" ? "completion" : requested;
}

export function boundedTitle(value: unknown, fallback: string): string {
  const t = typeof value === "string" ? value.trim().slice(0, MAX_TITLE) : "";
  return t || fallback.slice(0, MAX_TITLE) || "AIVO activity";
}

export interface LaunchAssignmentClaims {
  /** AGS endpoint claim `lineitem` (unvalidated; null when AGS score scope was withheld). */
  lineitem: string | null;
  /** True when the AGS endpoint claim permits posting scores (`.../scope/score`). */
  hasScoreScope: boolean;
  /** custom aivo_assignment_id when it is a uuid. */
  assignmentId: string | null;
  /** custom aivo_activity_type + aivo_activity_id when they name a catalogue activity. */
  activity: { activityType: LmsActivityType; activityId: string; title: string } | null;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
}

function claimGrantsAgsScoreScope(scopeClaim: unknown, hasLineitem: boolean): boolean {
  if (scopeClaim === undefined) return hasLineitem;
  if (Array.isArray(scopeClaim)) {
    return scopeClaim.some((s) => typeof s === "string" && s.trim() === AGS_SCORE_SCOPE);
  }
  if (typeof scopeClaim === "string") {
    return scopeClaim.split(/[\s,]+/).includes(AGS_SCORE_SCOPE);
  }
  return false;
}

/** Read the AGS endpoint + AIVO custom params off a verified launch's claims. */
export function parseLaunchAssignmentClaims(claims: Record<string, unknown>): LaunchAssignmentClaims {
  const ags = claims[AGS_ENDPOINT_CLAIM] as { lineitem?: unknown; scope?: unknown } | undefined;
  const custom = (claims[CUSTOM_CLAIM] ?? {}) as Record<string, unknown>;
  const rawLineitem = typeof ags?.lineitem === "string" && ags.lineitem ? ags.lineitem : null;
  const hasScoreScope = claimGrantsAgsScoreScope(ags?.scope, rawLineitem !== null);
  const lineitem = hasScoreScope ? rawLineitem : null;
  const assignmentId = isUuid(custom.aivo_assignment_id) ? custom.aivo_assignment_id : null;
  let activity: LaunchAssignmentClaims["activity"] = null;
  if (typeof custom.aivo_activity_type === "string" && typeof custom.aivo_activity_id === "string") {
    const found = resolveCatalogActivity(custom.aivo_activity_type, custom.aivo_activity_id);
    if (found) activity = { activityType: found.activityType, activityId: found.activityId, title: found.title };
  }
  const requested = parseGradingMode(custom.aivo_grading_mode) ?? "graded";
  return {
    lineitem,
    hasScoreScope,
    assignmentId,
    activity,
    gradingMode: activity ? effectiveGradingMode(activity.activityType, requested) : requested,
    scoreMaximum: parseScoreMaximum(custom.aivo_score_maximum) ?? DEFAULT_SCORE_MAXIMUM,
  };
}

export interface LaunchUpsertPlan {
  kind: "upsert";
  activityType: LmsActivityType;
  activityId: string;
  title: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
  lineitemUrl: string;
}

export type LaunchAssignmentPlan =
  | { kind: "none" }
  | {
      kind: "bind";
      assignmentId: string;
      lineitemUrl: string | null;
      /**
       * When the launch ALSO carries catalogue custom params + an allowed
       * line item: the upsert for THIS resource link that runs if binding is
       * refused (course copy at term rollover, a duplicated link — the id
       * names an assignment of another course or another link). The original
       * row is never re-targeted (§G4 "else ignore the id").
       */
      fallback?: LaunchUpsertPlan;
    }
  | LaunchUpsertPlan;

/**
 * Decide what a launch does to lms_assignments. `lineitemAllowed` is the
 * caller's isAllowedAgsLineitemUrl verdict for `parsed.lineitem` against the
 * verified registration — a disallowed line item is never stored.
 */
export function planLaunchAssignment(
  parsed: LaunchAssignmentClaims,
  opts: { lineitemAllowed: boolean; resourceLinkTitle?: string | null },
): LaunchAssignmentPlan {
  const lineitemUrl = parsed.lineitem && opts.lineitemAllowed ? parsed.lineitem : null;
  const upsert: LaunchUpsertPlan | null =
    lineitemUrl && parsed.activity
      ? {
          kind: "upsert",
          activityType: parsed.activity.activityType,
          activityId: parsed.activity.activityId,
          title: boundedTitle(opts.resourceLinkTitle, parsed.activity.activityId),
          gradingMode: parsed.gradingMode,
          scoreMaximum: parsed.scoreMaximum,
          lineitemUrl,
        }
      : null;
  if (parsed.assignmentId) {
    return {
      kind: "bind",
      assignmentId: parsed.assignmentId,
      lineitemUrl,
      ...(upsert ? { fallback: upsert } : {}),
    };
  }
  return upsert ?? { kind: "none" };
}

/** The verified launch scope a plan executes in. */
export interface LaunchAssignmentScope {
  tenantId: string;
  platformId: string;
  issuer: string;
  /** LTI context.id of the launch (lms_assignments.external_course_id). */
  contextId: string;
  resourceLinkRowId: string;
  classroomId: string | null;
}

export interface AppliedAssignment {
  assignmentId: string;
  status: LmsAssignmentStatus;
}

export interface DeepLinkAssignmentInput {
  activityType: LmsActivityType;
  activityId: string;
  title: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
}

export interface DeepLinkAssignmentScope {
  tenantId: string;
  platformId: string;
  issuer: string;
  contextId: string;
  classroomId: string | null;
  createdByUserId: string;
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/**
 * Execute a launch plan against Postgres. Returns the bound/upserted row, or
 * null. A refused bind runs the plan's fallback upsert for this resource link
 * (when the launch carried one); the named row is left untouched.
 */
export async function applyLaunchAssignment(
  db: LtiDb,
  scope: LaunchAssignmentScope,
  plan: LaunchAssignmentPlan,
): Promise<AppliedAssignment | null> {
  if (plan.kind === "none") return null;
  if (plan.kind === "bind") {
    const bound = await bindLaunchAssignment(db, scope, plan);
    if (bound || !plan.fallback) return bound;
    return upsertLaunchAssignment(db, scope, plan.fallback);
  }
  return upsertLaunchAssignment(db, scope, plan);
}

async function bindLaunchAssignment(
  db: LtiDb,
  scope: LaunchAssignmentScope,
  plan: { assignmentId: string; lineitemUrl: string | null },
): Promise<AppliedAssignment | null> {
  const [row] = await db
    .select({
      id: lmsAssignments.id,
      status: lmsAssignments.status,
      resourceLinkId: lmsAssignments.resourceLinkId,
      lineitemUrl: lmsAssignments.lineitemUrl,
      classroomId: lmsAssignments.classroomId,
      externalCourseId: lmsAssignments.externalCourseId,
    })
    .from(lmsAssignments)
    .where(
      and(
        eq(lmsAssignments.id, plan.assignmentId),
        eq(lmsAssignments.tenantId, scope.tenantId),
        eq(lmsAssignments.provider, "lti"),
        eq(lmsAssignments.platformId, scope.platformId),
      ),
    )
    .limit(1);
  if (!row) return null;
  // A copied link (another course, or already bound to a different link)
  // never re-targets an assignment.
  if (row.externalCourseId !== scope.contextId) return null;
  if (row.resourceLinkId && row.resourceLinkId !== scope.resourceLinkRowId) return null;
  const lineitemUrl = plan.lineitemUrl ?? row.lineitemUrl;
  const status: LmsAssignmentStatus =
    row.status === "archived" ? "archived" : lineitemUrl ? "active" : row.status;
  try {
    const [updated] = await db
      .update(lmsAssignments)
      .set({
        resourceLinkId: row.resourceLinkId ?? scope.resourceLinkRowId,
        lineitemUrl,
        classroomId: row.classroomId ?? scope.classroomId,
        status,
        updatedAt: new Date(),
      })
      .where(and(eq(lmsAssignments.id, row.id), eq(lmsAssignments.tenantId, scope.tenantId)))
      .returning({ id: lmsAssignments.id, status: lmsAssignments.status });
    return updated ? { assignmentId: updated.id, status: updated.status } : null;
  } catch (err) {
    // Another assignment already owns this resource link.
    if (isUniqueViolation(err)) return null;
    throw err;
  }
}

async function upsertLaunchAssignment(
  db: LtiDb,
  scope: LaunchAssignmentScope,
  plan: LaunchUpsertPlan,
): Promise<AppliedAssignment | null> {
  const [row] = await db
    .insert(lmsAssignments)
    .values({
      tenantId: scope.tenantId,
      provider: "lti",
      platformId: scope.platformId,
      issuer: scope.issuer,
      resourceLinkId: scope.resourceLinkRowId,
      lineitemUrl: plan.lineitemUrl,
      externalCourseId: scope.contextId,
      classroomId: scope.classroomId,
      activityType: plan.activityType,
      activityId: plan.activityId,
      title: plan.title,
      gradingMode: plan.gradingMode,
      scoreMaximum: plan.scoreMaximum,
      status: "active",
    })
    .onConflictDoUpdate({
      target: [lmsAssignments.tenantId, lmsAssignments.provider, lmsAssignments.resourceLinkId],
      targetWhere: sql`${lmsAssignments.resourceLinkId} IS NOT NULL`,
      // The activity + grading choice are fixed when the row is created (a
      // later AIVO-side edit is never overwritten by a launch); the line item
      // and classroom track the platform, archived stays archived.
      set: {
        lineitemUrl: sql`excluded.lineitem_url`,
        classroomId: sql`coalesce(${lmsAssignments.classroomId}, excluded.classroom_id)`,
        status: sql`case when ${lmsAssignments.status} = 'archived' then 'archived' else 'active' end`,
        updatedAt: new Date(),
      },
    })
    .returning({ id: lmsAssignments.id, status: lmsAssignments.status });
  return row ? { assignmentId: row.id, status: row.status } : null;
}

/** Insert the pending assignments a deep-link selection creates (one statement). */
export async function createDeepLinkAssignments(
  db: LtiDb,
  scope: DeepLinkAssignmentScope,
  selections: DeepLinkAssignmentInput[],
): Promise<string[]> {
  if (selections.length === 0) return [];
  const rows = await db
    .insert(lmsAssignments)
    .values(
      selections.map((s) => ({
        tenantId: scope.tenantId,
        provider: "lti" as const,
        platformId: scope.platformId,
        issuer: scope.issuer,
        externalCourseId: scope.contextId,
        classroomId: scope.classroomId,
        activityType: s.activityType,
        activityId: s.activityId,
        title: s.title,
        gradingMode: s.gradingMode,
        scoreMaximum: s.scoreMaximum,
        createdByUserId: scope.createdByUserId,
        status: "pending_link" as const,
      })),
    )
    .returning({ id: lmsAssignments.id });
  return rows.map((r: { id: string }) => r.id);
}

/** §A6 shared predicate: a live basis is a row with revoked_at IS NULL. */
export async function hasLiveStudentDataConsent(db: LtiDb, tenantId: string): Promise<boolean> {
  const [c] = await db
    .select({ basis: tenantStudentDataConsent.basis })
    .from(tenantStudentDataConsent)
    .where(and(eq(tenantStudentDataConsent.tenantId, tenantId), isNull(tenantStudentDataConsent.revokedAt)))
    .limit(1);
  return !!c;
}

/** The school of a same-tenant classroom (null when unknown). */
export async function classroomSchoolId(
  db: LtiDb,
  tenantId: string,
  classroomId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ schoolId: classrooms.schoolId })
    .from(classrooms)
    .where(and(eq(classrooms.id, classroomId), eq(classrooms.tenantId, tenantId)))
    .limit(1);
  return row?.schoolId ?? null;
}

/**
 * The stored AGS line item for a resource link, when exactly one is known:
 * the active assignment's lineitem_url first, else a lone tracked
 * lti_ags_lineitems row. Ambiguity resolves to null (the caller must name it).
 */
export async function resolveStoredLineitemUrl(
  db: LtiDb,
  input: { tenantId: string; resourceLinkDbId: string },
): Promise<string | null> {
  const assigned = await db
    .select({ lineitemUrl: lmsAssignments.lineitemUrl })
    .from(lmsAssignments)
    .where(
      and(
        eq(lmsAssignments.tenantId, input.tenantId),
        eq(lmsAssignments.provider, "lti"),
        eq(lmsAssignments.resourceLinkId, input.resourceLinkDbId),
        eq(lmsAssignments.status, "active"),
        isNotNull(lmsAssignments.lineitemUrl),
      ),
    )
    .limit(2);
  if (assigned.length === 1 && assigned[0].lineitemUrl) return assigned[0].lineitemUrl;
  if (assigned.length > 1) return null;
  const tracked = await db
    .select({ lineitemUrl: ltiAgsLineitems.lineitemUrl })
    .from(ltiAgsLineitems)
    .where(eq(ltiAgsLineitems.resourceLinkId, input.resourceLinkDbId))
    .limit(2);
  return tracked.length === 1 ? tracked[0].lineitemUrl : null;
}

/**
 * Consume a single-use key (idempotency_keys, unique on tenant+route+key).
 * True exactly once per key; a replay answers false.
 */
export async function consumeSingleUseKey(
  db: LtiDb,
  input: { tenantId: string; route: string; key: string; expiresAt: Date },
): Promise<boolean> {
  const rows = await db
    .insert(idempotencyKeys)
    .values({
      tenantId: input.tenantId,
      route: input.route,
      idempotencyKey: input.key,
      responseBody: { consumed: true },
      responseStatus: 200,
      expiresAt: input.expiresAt,
    })
    .onConflictDoNothing()
    .returning({ key: idempotencyKeys.idempotencyKey });
  return rows.length === 1;
}
