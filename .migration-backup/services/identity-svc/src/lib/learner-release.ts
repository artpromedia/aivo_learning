/**
 * Round 2 / workstream R — releasing a learner from the district.
 *
 * Product decision 2 (2026-11-02): a school admin (and a district admin) can
 * release a learner who LEFT THE DISTRICT or GRADUATED. The school's and the
 * district's access to the learner ends; the parent keeps access to the
 * learner and the learner's history; the parent is offered a subscription.
 *
 * What one release does, in ONE platform-DB transaction (runAdminOperation:
 * mutation + hash-chained audit + operation receipt + Idempotency-Key):
 *
 *   - learners: `district_released_at` set, `school_id` cleared (every
 *     school-scoped read in every service filters on it), the learner's own
 *     LEARNER user loses its campus too; an affiliation-history row records
 *     the change. tenant_id is NOT rewritten (see the design doc: 265
 *     learner-keyed tables carry it, and the audit chains are per tenant).
 *   - school/district-derived relationships end (status changes, never
 *     deletes): classroom enrolments, the learner's place in admin classroom
 *     rosters, district/SSO-rostered access grants (+ status history and
 *     revocation rows), district/school teacher, therapist and caregiver
 *     links, therapist caseloads, pending district access invitations and
 *     school IEP team memberships.
 *   - family relationships are untouched: learners.parent_id, co-parent
 *     seats (learner_parents) and parent-issued grants (caregivers,
 *     parent-invited teachers/therapists).
 *   - a ledger row (learner_district_releases) records reason, campus,
 *     actor, operation id and whether a reachable guardian kept access.
 *
 * Through the transactional outbox (same commit, delivered by the
 * identity-svc drain worker):
 *
 *   - billing-svc ends the district's coverage of the learner — the
 *     enterprise seat, the enterprise plan assignment and any sponsored
 *     household row — so the household price preview offers a plan. No
 *     charge is created.
 *   - comms-svc writes an in-app (+ push) notice to every reachable
 *     guardian: the learner was released and can be subscribed.
 *
 * A learner with no reachable guardian (an SIS-rostered or school-created
 * learner whose parent is a placeholder) is still released — the school's and
 * district's operational access ends — but nobody is notified or offered a
 * plan: the response says `guardianRetained: false` and the record stays
 * under the district's retention policy (`retentionPolicy:
 * "district_retention_policy"`), erasable through the district's existing
 * data-governance deletion workflow.
 */
import crypto from "node:crypto";
import { and, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import {
  accessInvitations,
  accessRevocations,
  adminClassrooms,
  caseloadAssignments,
  classroomEnrollments,
  idempotencyKeys,
  learnerAccessGrants,
  learnerAffiliationHistory,
  learnerCaregivers,
  learnerDistrictReleases,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  OperationConflictError,
  relationshipStatusHistory,
  resolvePrincipalDisplayNames,
  runAdminOperation,
  spedTeamMemberships,
  toOperationReceiptWire,
  users,
  type AdminOperationDelivery,
} from "@aivo/db";
import type { AdminOperationActor } from "@aivo/admin-contracts";
import { IDENTITY_SOURCE } from "./staff-invite-operations.js";

export const LEARNER_RELEASE_REASONS = ["left_district", "graduated"] as const;
export type LearnerReleaseReason = (typeof LEARNER_RELEASE_REASONS)[number];

/** Outbox event: billing-svc ends the district's coverage of the learner. */
export const LEARNER_RELEASED_BILLING_EVENT = "identity.learner.released.billing";
/** Outbox event: comms-svc tells a guardian the learner was released. */
export const LEARNER_RELEASED_GUARDIAN_EVENT = "identity.learner.released.guardian_notice";

const NOTE_MAX = 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Grant/link statuses that still carry (or can still carry) access. */
const LIVE_GRANT_STATUSES = ["DRAFT", "PENDING", "ACCEPTED", "SUSPENDED"];
const ENDED_LINK_STATUSES = ["REVOKED", "DECLINED", "EXPIRED", "CANCELLED", "REMOVED"];
/** learner_parents statuses that make the seat holder a guardian. */
const GUARDIAN_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];
/** IEP team roles that belong to the family, not the school. */
const FAMILY_TEAM_ROLES = ["parent_guardian", "eligible_student"];

export interface LearnerReleaseInput {
  reason: LearnerReleaseReason;
  /** YYYY-MM-DD; the day the learner left or graduated (UTC today by default). */
  effectiveDate: string;
  note: string | null;
}

export type ParsedRelease =
  | { ok: true; value: LearnerReleaseInput }
  | { ok: false; body: { error: "validation"; code: string; field: string; allowed?: readonly string[] } };

function utcToday(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Validate the request body. Unknown keys are ignored. */
export function parseReleaseBody(raw: unknown, now: Date = new Date()): ParsedRelease {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const reason = body.reason;
  if (typeof reason !== "string" || !(LEARNER_RELEASE_REASONS as readonly string[]).includes(reason)) {
    return {
      ok: false,
      body: { error: "validation", code: "invalid_reason", field: "reason", allowed: LEARNER_RELEASE_REASONS },
    };
  }
  let effectiveDate = utcToday(now);
  if (body.effectiveDate !== undefined && body.effectiveDate !== null) {
    const d = body.effectiveDate;
    if (typeof d !== "string" || !DATE_RE.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) {
      return { ok: false, body: { error: "validation", code: "invalid_effective_date", field: "effectiveDate" } };
    }
    // Round-trip guard: 2026-02-31 parses but is not a real day.
    if (new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) {
      return { ok: false, body: { error: "validation", code: "invalid_effective_date", field: "effectiveDate" } };
    }
    // Access ends when the release commits; a scheduled future release is
    // not modelled (same rule as other effective dates on this platform).
    if (d > utcToday(now)) {
      return { ok: false, body: { error: "validation", code: "effective_date_in_future", field: "effectiveDate" } };
    }
    effectiveDate = d;
  }
  let note: string | null = null;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== "string" || body.note.length > NOTE_MAX) {
      return { ok: false, body: { error: "validation", code: "invalid_note", field: "note" } };
    }
    note = body.note.trim() || null;
  }
  return { ok: true, value: { reason: reason as LearnerReleaseReason, effectiveDate, note } };
}

export interface ReleaseTarget {
  id: string;
  name: string;
  tenantId: string;
  userId: string;
  parentId: string;
  schoolId: string | null;
  affiliationStatus: string | null;
  districtReleasedAt: Date | null;
  /** Campus the learner was released from, when already released. */
  releasedFromSchoolId: string | null;
}

/**
 * Load the learner a caller may release. District scope: any learner of the
 * tenant. School scope: a learner whose campus is the caller's campus — or
 * who was released FROM that campus (so an idempotent replay or a repeated
 * release answers truthfully instead of "not found"). Anything else is null
 * (the route answers 404 learner_not_found: not visible, never "forbidden").
 */
export async function loadReleaseTarget(
  db: any,
  scope: { tenantId: string; schoolId?: string | null },
  learnerId: string,
): Promise<ReleaseTarget | null> {
  if (!UUID_RE.test(learnerId)) return null;
  const [row] = await db
    .select({
      id: learners.id,
      name: learners.name,
      tenantId: learners.tenantId,
      userId: learners.userId,
      parentId: learners.parentId,
      schoolId: learners.schoolId,
      affiliationStatus: learners.affiliationStatus,
      districtReleasedAt: learners.districtReleasedAt,
      releasedFromSchoolId: learnerDistrictReleases.releasedFromSchoolId,
    })
    .from(learners)
    .leftJoin(learnerDistrictReleases, eq(learnerDistrictReleases.learnerId, learners.id))
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, scope.tenantId)))
    .limit(1);
  if (!row) return null;
  if (scope.schoolId) {
    const atCampus = row.schoolId === scope.schoolId;
    const releasedFromCampus = row.districtReleasedAt && row.releasedFromSchoolId === scope.schoolId;
    if (!atCampus && !releasedFromCampus) return null;
  }
  return row as ReleaseTarget;
}

/**
 * Typed denial for a school/district read of a released learner (the
 * school's and district's access has ended). Null when not released.
 */
export function releasedLearnerDenial(row: { districtReleasedAt?: Date | string | null } | null | undefined) {
  if (!row?.districtReleasedAt) return null;
  return {
    error: "This learner was released from the district; school and district access has ended",
    code: "learner_released" as const,
    releasedAt: new Date(row.districtReleasedAt).toISOString(),
  };
}

export interface ReleaseEffects {
  classroomEnrollments: number;
  adminClassroomRosters: number;
  districtGrants: number;
  teacherLinks: number;
  therapistLinks: number;
  caregiverLinks: number;
  caseloads: number;
  accessInvitations: number;
  iepTeamMemberships: number;
}

export interface ReleaseResult {
  releasedAt: Date;
  releasedFromSchoolId: string | null;
  guardianUserIds: string[];
  guardianRetained: boolean;
  retentionPolicy: "guardian_account" | "district_retention_policy";
  effects: ReleaseEffects;
}

/** Reachable guardians: the primary parent and every ACCEPTED/ACTIVE
 *  co-parent seat whose user is active and has an email to reach. A
 *  placeholder parent (no email: school-created or SIS-rostered) is not one. */
async function reachableGuardians(tx: any, learner: { id: string; parentId: string }): Promise<string[]> {
  const seats: Array<{ userId: string | null }> = await tx
    .select({ userId: learnerParents.userId })
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, learner.id), inArray(learnerParents.status, GUARDIAN_SEAT_STATUSES)));
  const ids = [...new Set([learner.parentId, ...seats.map((s) => s.userId).filter((v): v is string => !!v)])];
  if (ids.length === 0) return [];
  const rows: Array<{ id: string; email: string | null; deactivatedAt: Date | null }> = await tx
    .select({ id: users.id, email: users.email, deactivatedAt: users.deactivatedAt })
    .from(users)
    .where(inArray(users.id, ids));
  return rows
    .filter((u) => !u.deactivatedAt && typeof u.email === "string" && u.email.includes("@"))
    .map((u) => u.id)
    .sort();
}

/** The state change. Throws OperationConflictError("already_released"). */
async function applyRelease(
  tx: any,
  args: {
    target: ReleaseTarget;
    input: LearnerReleaseInput;
    actor: AdminOperationActor;
    operationId: string;
    now: Date;
  },
): Promise<ReleaseResult> {
  const { target, input, actor, operationId, now } = args;
  // Row lock + state guard: two concurrent releases serialise here and the
  // loser sees the committed release.
  const locked = await tx.execute(
    sql`SELECT id, school_id, affiliation_status FROM learners
         WHERE id = ${target.id} AND tenant_id = ${target.tenantId} AND district_released_at IS NULL
         FOR UPDATE`,
  );
  const lockedRows = (Array.isArray(locked) ? locked : (locked as any).rows) as Array<{
    school_id: string | null;
    affiliation_status: string | null;
  }>;
  if (lockedRows.length === 0) {
    throw new OperationConflictError("This learner has already been released", { code: "already_released" });
  }
  const schoolId = lockedRows[0].school_id ?? null;
  const previousAffiliation = lockedRows[0].affiliation_status ?? null;

  const guardianUserIds = await reachableGuardians(tx, target);
  const guardianRetained = guardianUserIds.length > 0;
  const statusReason = `learner_released:${input.reason}`;

  // 1 — the learner leaves the campus and the district's roster.
  const nextAffiliation = schoolId ? "none" : previousAffiliation;
  await tx
    .update(learners)
    .set({ schoolId: null, districtReleasedAt: now, affiliationStatus: nextAffiliation, updatedAt: now } as any)
    .where(eq(learners.id, target.id));
  await tx.update(users).set({ schoolId: null, updatedAt: now } as any).where(eq(users.id, target.userId));
  await tx.insert(learnerAffiliationHistory).values({
    learnerId: target.id,
    changedBy: actor.id,
    changeType: "removed",
    previous: { schoolId, affiliationStatus: previousAffiliation },
    next: { schoolId: null, affiliationStatus: nextAffiliation },
    evidence: { source: "district_release", reason: input.reason, effectiveDate: input.effectiveDate, operationId },
  });

  // 2 — classroom enrolments and the admin classroom rosters.
  const enrol = await tx
    .update(classroomEnrollments)
    .set({ removedAt: now })
    .where(and(eq(classroomEnrollments.learnerId, target.id), isNull(classroomEnrollments.removedAt)))
    .returning({ id: classroomEnrollments.id });
  const rosters = await tx
    .update(adminClassrooms)
    .set({ learnerIds: sql`${adminClassrooms.learnerIds} - ${target.id}::text`, updatedAt: now } as any)
    .where(sql`${adminClassrooms.learnerIds} ? ${target.id}::text`)
    .returning({ id: adminClassrooms.id });

  // 3 — district-issued access grants (never parent-issued ones).
  const districtGrantWhere = and(
    eq(learnerAccessGrants.learnerId, target.id),
    inArray(learnerAccessGrants.status, LIVE_GRANT_STATUSES),
    or(
      inArray(learnerAccessGrants.invitationSource, ["district", "sso_rostered"]),
      inArray(learnerAccessGrants.relationship, ["district_teacher", "district_therapist"]),
    ),
  );
  const grants: Array<{ id: string; tenantId: string; status: string }> = await tx
    .select({ id: learnerAccessGrants.id, tenantId: learnerAccessGrants.tenantId, status: learnerAccessGrants.status })
    .from(learnerAccessGrants)
    .where(districtGrantWhere)
    .for("update");
  if (grants.length > 0) {
    await tx
      .update(learnerAccessGrants)
      .set({ status: "REVOKED", revokedAt: now, revokedBy: actor.id, statusReason, updatedAt: now })
      .where(inArray(learnerAccessGrants.id, grants.map((g) => g.id)));
    await tx.insert(relationshipStatusHistory).values(
      grants.map((g) => ({
        tenantId: g.tenantId,
        grantId: g.id,
        fromStatus: g.status,
        toStatus: "REVOKED",
        actorUserId: actor.id,
        reason: statusReason,
        occurredAt: now,
      })),
    );
    await tx.insert(accessRevocations).values(
      grants.map((g) => ({ tenantId: g.tenantId, grantId: g.id, kind: "revoke", actorUserId: actor.id, reason: statusReason, occurredAt: now })),
    );
  }

  // 4 — school/district collaboration links (parent-invited ones stay).
  const teacherLinks = await tx
    .update(learnerTeachers)
    .set({ status: "REVOKED", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(learnerTeachers.learnerId, target.id),
        sql`${learnerTeachers.source} <> 'parent_invited'`,
        notInArray(learnerTeachers.status, ENDED_LINK_STATUSES),
      ),
    )
    .returning({ id: learnerTeachers.id });
  const therapistLinks = await tx
    .update(learnerTherapists)
    .set({ status: "REVOKED", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(learnerTherapists.learnerId, target.id),
        inArray(learnerTherapists.source, ["district", "school"]),
        notInArray(learnerTherapists.status, ENDED_LINK_STATUSES),
      ),
    )
    .returning({ id: learnerTherapists.id });
  const caregiverLinks = await tx
    .update(learnerCaregivers)
    .set({ status: "REVOKED", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(learnerCaregivers.learnerId, target.id),
        inArray(learnerCaregivers.source, ["district", "school"]),
        notInArray(learnerCaregivers.status, ENDED_LINK_STATUSES),
      ),
    )
    .returning({ id: learnerCaregivers.id });
  const caseloads = await tx
    .update(caseloadAssignments)
    .set({ status: "ended", endedAt: now, updatedAt: now })
    .where(and(eq(caseloadAssignments.learnerId, target.id), inArray(caseloadAssignments.status, ["active", "paused"])))
    .returning({ id: caseloadAssignments.id });
  const invitations = await tx
    .update(accessInvitations)
    .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
    .where(
      and(
        eq(accessInvitations.learnerId, target.id),
        inArray(accessInvitations.status, ["DRAFT", "PENDING"]),
        inArray(accessInvitations.invitationSource, ["district", "sso_rostered"]),
      ),
    )
    .returning({ id: accessInvitations.id });
  // School IEP team memberships (case manager, team members). The IEP itself
  // is a legal record and is kept; the family's own team seats stay.
  const iepTeam = await tx
    .update(spedTeamMemberships)
    .set({ state: "revoked", updatedBy: actor.id, updatedAt: now } as any)
    .where(
      and(
        eq(spedTeamMemberships.learnerId, target.id),
        eq(spedTeamMemberships.state, "active"),
        notInArray(spedTeamMemberships.role, FAMILY_TEAM_ROLES),
      ),
    )
    .returning({ id: spedTeamMemberships.id });

  const effects: ReleaseEffects = {
    classroomEnrollments: enrol.length,
    adminClassroomRosters: rosters.length,
    districtGrants: grants.length,
    teacherLinks: teacherLinks.length,
    therapistLinks: therapistLinks.length,
    caregiverLinks: caregiverLinks.length,
    caseloads: caseloads.length,
    accessInvitations: invitations.length,
    iepTeamMemberships: iepTeam.length,
  };
  const retentionPolicy = guardianRetained ? "guardian_account" : "district_retention_policy";

  // 5 — the ledger row (unique per learner: a racing twin fails here).
  await tx.insert(learnerDistrictReleases).values({
    tenantId: target.tenantId,
    learnerId: target.id,
    releasedFromSchoolId: schoolId,
    reason: input.reason,
    effectiveDate: input.effectiveDate,
    note: input.note,
    releasedBy: actor.id,
    releasedByRole: actor.role,
    operationId,
    guardianRetained,
    guardianUserIds,
    retentionPolicy,
    effects: effects as unknown as Record<string, number>,
    releasedAt: now,
  });

  return {
    releasedAt: now,
    releasedFromSchoolId: schoolId,
    guardianUserIds,
    guardianRetained,
    retentionPolicy,
    effects,
  };
}

function webBase(): string {
  return (process.env.WEB_BASE_URL || process.env.APP_BASE_URL || "https://app.aivolearning.com").replace(/\/$/, "");
}

function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first && first.length <= 60 ? first : "Your learner";
}

/** The outbox deliveries one release enqueues (same commit as the release). */
export function releaseDeliveries(args: {
  target: ReleaseTarget;
  input: LearnerReleaseInput;
  operationId: string;
  result: ReleaseResult;
}): AdminOperationDelivery[] {
  const { target, input, operationId, result } = args;
  const out: AdminOperationDelivery[] = [
    {
      eventType: LEARNER_RELEASED_BILLING_EVENT,
      audience: "billing-svc",
      targetPath: `/api/billing/internal/learners/${target.id}/district-release`,
      learnerId: target.id,
      idempotencySuffix: "billing",
      payload: {
        learnerId: target.id,
        tenantId: target.tenantId,
        operationId,
        reason: input.reason,
        effectiveDate: input.effectiveDate,
        releasedAt: result.releasedAt.toISOString(),
        guardianRetained: result.guardianRetained,
      },
    },
  ];
  const learnerFirst = firstName(target.name);
  const reasonText = input.reason === "graduated" ? "graduated" : "left the school district";
  for (const parentId of result.guardianUserIds) {
    out.push({
      eventType: LEARNER_RELEASED_GUARDIAN_EVENT,
      audience: "comms-svc",
      targetPath: "/api/comms/internal/in-app-notify",
      learnerId: target.id,
      idempotencySuffix: `guardian:${parentId}`,
      payload: {
        parentId,
        learnerId: target.id,
        category: "account",
        template: "learner_released",
        title: `${learnerFirst}'s school access has ended`,
        body:
          `${learnerFirst} has ${reasonText}, so the school's access has ended. ` +
          `You keep ${learnerFirst}'s account and full learning history. ` +
          `To keep learning with AIVO, you can choose a plan for ${learnerFirst}.`,
        link: `${webBase()}/parent/billing/upgrade?learnerId=${target.id}`,
        eventKey: `learner_released:${operationId}:${parentId}`,
      },
    });
  }
  return out;
}

export interface ReleaseRouteContext {
  db: any;
  tenantId: string;
  /** The campus the caller is scoped to (school route); null for district. */
  schoolId: string | null;
  user: { sub: string; role: string; email?: string; name?: string; impersonatedBy?: string };
  actors: { actor: AdminOperationActor; impersonator: AdminOperationActor | null };
  idempotencyKey: string | null;
  capability: "school.learner.release" | "district.learner.release";
  route: "identity.school.learner.release" | "identity.district.learner.release";
  ipAddress: string | null;
  userAgent: string | null;
}

export type ReleaseRouteOutcome = { status: number; body: unknown };

function releaseEcho(learnerId: string, input: LearnerReleaseInput) {
  return { learnerId, reason: input.reason, effectiveDate: input.effectiveDate, note: input.note };
}

/**
 * Same Idempotency-Key + same body ⇒ the exact original response (replayed).
 * Same key + a different body ⇒ 409 IDEMPOTENCY_KEY_REUSED.
 */
async function idempotentReplay(
  ctx: ReleaseRouteContext,
  learnerId: string,
  input: LearnerReleaseInput,
): Promise<ReleaseRouteOutcome | null> {
  if (!ctx.idempotencyKey) return null;
  const [row] = await ctx.db
    .select({
      body: idempotencyKeys.responseBody,
      status: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, ctx.tenantId),
        eq(idempotencyKeys.route, ctx.route),
        eq(idempotencyKeys.idempotencyKey, ctx.idempotencyKey),
      ),
    )
    .limit(1);
  if (!row || new Date(row.expiresAt) <= new Date()) return null;
  const stored = row.body as { request?: Record<string, unknown>; operation?: Record<string, unknown> } | null;
  const want = releaseEcho(learnerId, input);
  const same =
    stored?.request &&
    stored.request.learnerId === want.learnerId &&
    stored.request.reason === want.reason &&
    stored.request.effectiveDate === want.effectiveDate &&
    (stored.request.note ?? null) === want.note;
  if (!same) {
    return {
      status: 409,
      body: {
        error: "This Idempotency-Key was already used for a different release request",
        code: "IDEMPOTENCY_KEY_REUSED",
      },
    };
  }
  return {
    status: row.status,
    body: { ...(stored as object), operation: { ...(stored?.operation ?? {}), replayed: true } },
  };
}

/** Run one release for a route that has already authorized the caller and
 *  loaded the target. Returns the HTTP outcome. */
export async function runLearnerRelease(
  ctx: ReleaseRouteContext,
  target: ReleaseTarget,
  input: LearnerReleaseInput,
): Promise<ReleaseRouteOutcome> {
  const replay = await idempotentReplay(ctx, target.id, input);
  if (replay) return replay;

  if (target.districtReleasedAt) {
    return {
      status: 409,
      body: {
        error: "This learner has already been released",
        code: "already_released",
        releasedAt: new Date(target.districtReleasedAt).toISOString(),
      },
    };
  }

  const names = await resolvePrincipalDisplayNames(ctx.db, [ctx.user.sub, ctx.user.impersonatedBy]);
  const operationId = crypto.randomUUID();
  const now = new Date();
  const build = (result: ReleaseResult, operation: unknown, receiptWire: unknown) => ({
    success: true,
    request: releaseEcho(target.id, input),
    learner: { id: target.id, status: "released", releasedAt: result.releasedAt.toISOString() },
    release: {
      reason: input.reason,
      effectiveDate: input.effectiveDate,
      note: input.note,
      releasedFromSchoolId: result.releasedFromSchoolId,
      guardianRetained: result.guardianRetained,
      retentionPolicy: result.retentionPolicy,
    },
    ended: result.effects,
    // Cross-service steps ride the outbox; the receipt's deliveryStatus
    // reports them truthfully (queued → delivered | failed).
    seat: { status: "release_queued" },
    coverage: {
      state: "release_queued",
      subscriptionOffer: result.guardianRetained ? "offered" : "no_guardian",
    },
    guardianNotice: {
      status: result.guardianRetained ? "queued" : "not_sent",
      recipients: result.guardianUserIds.length,
    },
    operation,
    receipt: receiptWire,
  });

  try {
    const out = await runAdminOperation<ReleaseResult>(ctx.db, {
      operationId,
      ...ctx.actors,
      tenantId: ctx.tenantId,
      schoolId: ctx.schoolId ?? target.schoolId ?? null,
      capability: ctx.capability,
      resourceType: "learner",
      resourceId: target.id,
      resourceNameOf: () => target.name,
      sourceService: IDENTITY_SOURCE,
      reason: input.reason,
      requestedAt: now,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      mutate: (tx) =>
        applyRelease(tx, { target, input, actor: ctx.actors.actor, operationId, now }),
      audit: (r) => ({
        action: "learner.released",
        details: {
          reason: input.reason,
          effectiveDate: input.effectiveDate,
          note: input.note,
          releasedFromSchoolId: r.releasedFromSchoolId,
          guardianRetained: r.guardianRetained,
          guardianCount: r.guardianUserIds.length,
          retentionPolicy: r.retentionPolicy,
          ended: r.effects,
        },
      }),
      deliveries: (r) => releaseDeliveries({ target, input, operationId, result: r }),
      receipt: (r) => ({
        actionLabel: "Release learner",
        warnings: r.guardianRetained
          ? []
          : ["No reachable guardian: the record stays under the district's retention policy."],
      }),
      idempotency: {
        route: ctx.route,
        key: ctx.idempotencyKey,
        response: (r, operation, receipt) => ({
          status: 200,
          body: build(r, operation, toOperationReceiptWire(receipt, names)),
        }),
      },
    });
    if (out.replayed) {
      // A concurrent twin with the same key committed first.
      const body = out.body as Record<string, unknown>;
      return {
        status: out.status,
        body: { ...body, operation: { ...((body?.operation as object) ?? {}), replayed: true } },
      };
    }
    return { status: 200, body: build(out.result, out.operation, toOperationReceiptWire(out.receipt, names)) };
  } catch (err) {
    if (err instanceof OperationConflictError) {
      return { status: 409, body: { error: err.message, code: "already_released" } };
    }
    // The ledger's unique index lost a race to a concurrent release.
    if ((err as any)?.code === "23505" || (err as any)?.cause?.code === "23505") {
      return { status: 409, body: { error: "This learner has already been released", code: "already_released" } };
    }
    throw err;
  }
}
