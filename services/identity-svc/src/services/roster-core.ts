/**
 * Roster-apply core (Sprint B5).
 *
 * ONE module owns user-provisioning semantics so every roster producer —
 * SCIM (/scim/v2/*), the SIS pipeline's writer (/internal/roster/*), and
 * any future importer — converges on identical behavior:
 *
 *   - upsert by (tenantId, externalId) first, then (tenantId, email);
 *   - platform staff (every platform role, not only PLATFORM_ADMIN) can
 *     never be created, assigned, modified or deactivated;
 *   - a staff record never takes over an account whose role is outside the
 *     provisionable set (409 role_conflict, nothing changes);
 *   - deactivation is a soft-delete (deactivatedAt) — never a hard delete;
 *   - role values are restricted to the provisionable set;
 *   - upsert and deactivate are transactions over the locked user row, and
 *     an authority change (role, email, deactivation, reactivation) deletes
 *     the account's sessions in the same transaction.
 *
 * Class-group mapping (IdP push groups → classrooms) lives here too, with
 * the explicit rule that a group which doesn't match the documented
 * convention is RECORDED for review (scim_unmapped_groups) — skipped,
 * never silently dropped.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  users,
  learners,
  schools,
  classrooms,
  classroomEnrollments,
  staffAssignments,
  scimUnmappedGroups,
  tenantStudentDataConsent,
  sessions,
} from "@aivo/db";
import { isPlatformRole } from "@aivo/security";
import {
  alignmentAfterGradeChange,
  alignmentWithEnrolledGrade,
} from "./enrollment-alignment.js";
import { enqueueEnrolledGradeCommand } from "../lib/brain-grade-command.js";
import { createLogger } from "@aivo/observability";

const rosterLogger = createLogger("identity-svc.roster-core");

export const PROVISIONABLE_ROLES = new Set([
  "DISTRICT_ADMIN",
  "TEACHER",
  "CAREGIVER",
  "THERAPIST",
]);

/** OneRoster role → AIVO role. Students are NOT users (learners roster separately). */
export const ONEROSTER_ROLE_MAP: Record<string, string> = {
  administrator: "DISTRICT_ADMIN",
  teacher: "TEACHER",
  parent: "CAREGIVER",
  guardian: "CAREGIVER",
  relative: "CAREGIVER",
  aide: "THERAPIST",
};

/**
 * IX04 — roles that own (or are) a child's account. Since IX04 a LEARNER
 * user carries users.external_id (SIS sourcedId / LTI lis_person_sourcedid)
 * and an optional email in the SAME tenant namespace staff records match
 * on, and users.external_id is not provider-scoped. A staff producer (SIS
 * staff record, SCIM push) that collides with one of these accounts must
 * never re-role, re-email, rename, deactivate or reactivate it: the write is
 * refused 409 role_conflict and nothing changes.
 */
export const CHILD_ACCOUNT_ROLES = new Set(["LEARNER", "PARENT"]);

function roleConflict(): RosterUserResult {
  return refuse(409, "role_conflict", "role_conflict");
}

export interface RosterUserInput {
  tenantId: string;
  email: string;
  name: string;
  role: string;
  externalId?: string | null;
  /** Which producer applied this ("scim" | "sis" | "csv"). */
  provisionedBy: string;
}

export interface RosterApplyError {
  status: number;
  code: string;
  message: string;
}

export type RosterUserResult =
  | { ok: true; user: any; created: boolean }
  | { ok: false; error: RosterApplyError };

function refuse(status: number, code: string, message: string): RosterUserResult {
  return { ok: false, error: { status, code, message } };
}

/**
 * Serialize user provisioning for one tenant until the surrounding
 * transaction ends. `users` has no unique index on (tenant, email) or
 * (tenant, external_id), and a row lock cannot protect a row that does not
 * exist yet: without this, two producers creating the same person at the
 * same moment both pass the "is there an account?" read and both insert.
 * An advisory lock (not `tenants ... FOR UPDATE`) so tenant updates and the
 * foreign-key checks of unrelated inserts are never blocked. Re-entrant
 * within one transaction.
 */
export async function lockTenantRoster(tx: any, tenantId: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('identity.roster_users'), hashtext(${tenantId}))`,
  );
}

/** Create-or-update a tenant user. The single write path for all producers. */
export async function applyUserUpsert(db: any, input: RosterUserInput): Promise<RosterUserResult> {
  const email = input.email?.toLowerCase().trim();
  if (!email) return refuse(400, "invalidValue", "email is required");
  const role = input.role;
  if (isPlatformRole(role)) {
    return refuse(403, "noTarget", "Platform staff cannot be provisioned via rostering");
  }
  if (!PROVISIONABLE_ROLES.has(role)) {
    return refuse(400, "invalidValue", `Role ${role} is not provisionable via rostering`);
  }

  // One transaction (a savepoint when the caller already owns one): the
  // match, the refusals, the write and the session revocation are decided
  // against locked rows and commit together.
  return db.transaction(async (tx: any): Promise<RosterUserResult> => {
    await lockTenantRoster(tx, input.tenantId);

    // externalId is the IdP/SIS-stable key; email is the fallback so a
    // re-keyed connection adopts existing accounts instead of duplicating.
    let existing: any | undefined;
    if (input.externalId) {
      [existing] = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, input.tenantId), eq(users.externalId, input.externalId)))
        .limit(1)
        .for("update");
    }
    if (!existing) {
      [existing] = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, input.tenantId), eq(users.email, email)))
        .limit(1)
        .for("update");
    }

    if (existing) {
      if (isPlatformRole(existing.role)) {
        return refuse(403, "noTarget", "Platform staff cannot be modified via rostering");
      }
      // Never turn a child's (or a family's) account into staff.
      if (CHILD_ACCOUNT_ROLES.has(existing.role)) return roleConflict();
      // Nor take over an account whose role was assigned in-app (school
      // admin, SPED lead, sponsor-org admin): a staff record matching it by
      // externalId / email would silently re-role it — a OneRoster
      // "administrator" record would promote a SCHOOL_ADMIN to
      // DISTRICT_ADMIN.
      if (!PROVISIONABLE_ROLES.has(existing.role)) return roleConflict();

      // Case-insensitive: `email` is already lowercased, and normalizing an
      // address stored in mixed case is not a new sign-in address.
      const emailChanged = email !== (existing.email ?? "").toLowerCase();
      const [updated] = await tx
        .update(users)
        .set({
          email,
          // The new address has not been proven to AIVO.
          ...(emailChanged ? { emailVerified: false } : {}),
          name: input.name || existing.name,
          role,
          externalId: input.externalId ?? existing.externalId,
          // A re-provisioned (previously deactivated) user reactivates —
          // the IdP asserting the user exists is the source of truth.
          deactivatedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      // Authority changed (role, sign-in address, or a reactivation):
      // nothing minted under the previous authority keeps a session.
      if (role !== existing.role || emailChanged || existing.deactivatedAt) {
        await tx.delete(sessions).where(eq(sessions.userId, existing.id));
      }
      return { ok: true, user: updated, created: false };
    }

    const [created] = await tx
      .insert(users)
      .values({
        tenantId: input.tenantId,
        email,
        name: input.name || email.split("@")[0],
        role,
        emailVerified: true,
        provisionedBy: input.provisionedBy,
        externalId: input.externalId ?? null,
      } as any)
      .returning();
    return { ok: true, user: created, created: true };
  });
}

export interface RosterDeactivateInput {
  tenantId: string;
  /** Any one of these identifies the user. */
  userId?: string;
  externalId?: string;
  email?: string;
  /**
   * Roles the matched account must NOT have (409 role_conflict, nothing
   * changed). A staff record's deactivate passes CHILD_ACCOUNT_ROLES so a
   * collision on externalId/email can never switch off a child's account.
   */
  refuseRoles?: Set<string>;
  /**
   * Set by a caller applying a STAFF record that found the account by key
   * (externalId / email): the match must hold a provisionable role, or the
   * write is refused 409 role_conflict and nothing changes — the same rule
   * applyUserUpsert applies to a staff record. NOT set by the student
   * deactivation path (it targets a LEARNER by design) or by callers that
   * address an account by its AIVO id.
   */
  staffRecord?: boolean;
}

/** Soft-deactivate (never delete). Idempotent. Revokes the account's sessions. */
export async function applyUserDeactivate(
  db: any,
  input: RosterDeactivateInput,
): Promise<RosterUserResult> {
  return db.transaction(async (tx: any): Promise<RosterUserResult> => {
    let row: any | undefined;
    if (input.userId) {
      [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, input.userId), eq(users.tenantId, input.tenantId)))
        .limit(1)
        .for("update");
    } else if (input.externalId) {
      [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, input.tenantId), eq(users.externalId, input.externalId)))
        .limit(1)
        .for("update");
    } else if (input.email) {
      [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, input.tenantId), eq(users.email, input.email.toLowerCase())))
        .limit(1)
        .for("update");
    }
    if (!row) return refuse(404, "noTarget", "User not found");
    if (isPlatformRole(row.role)) {
      return refuse(403, "noTarget", "Platform staff cannot be deactivated via rostering");
    }
    if (input.refuseRoles?.has(row.role)) return roleConflict();
    if (input.staffRecord && !PROVISIONABLE_ROLES.has(row.role)) return roleConflict();

    // Always, including the idempotent repeat: an account deactivated before
    // sessions were revoked here may still hold some.
    await tx.delete(sessions).where(eq(sessions.userId, row.id));
    if (row.deactivatedAt) return { ok: true, user: row, created: false };
    const [updated] = await tx
      .update(users)
      .set({ deactivatedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, row.id))
      .returning();
    return { ok: true, user: updated, created: false };
  });
}

// ── Learners (IX04) ──────────────────────────────────────────────────────
// Students ARE provisioned now — but only under the district's recorded
// basis for processing student data (tenant_student_data_consent, live =
// row present and not revoked). A learner needs THREE rows (learners.user_id
// and learners.parent_id are both NOT NULL FKs to users): the precedent is
// the school-admin path (/api/school/learners), which creates a placeholder
// "<name> Family" PARENT user the district can later hand to a real guardian.

/** IX04 §A6 — the shared live-basis predicate every reader uses. */
export async function hasLiveStudentDataConsent(db: any, tenantId: string): Promise<boolean> {
  const [c] = await db
    .select({ basis: tenantStudentDataConsent.basis })
    .from(tenantStudentDataConsent)
    .where(
      and(eq(tenantStudentDataConsent.tenantId, tenantId), isNull(tenantStudentDataConsent.revokedAt)),
    )
    .limit(1);
  return !!c;
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

export interface RosterLearnerCreateInput {
  tenantId: string;
  name: string;
  email?: string | null;
  externalId?: string | null;
  schoolId?: string | null;
  gradeLevel?: string | null;
  zipCode?: string | null;
  country?: string | null;
  region?: string | null;
  /** "lms" | "sis" | "csv". */
  provisionedBy: string;
}

/**
 * Create placeholder parent + LEARNER user + learners row. `tx` MUST be a
 * transaction handle owned by the caller (the three rows — plus whatever the
 * caller links them to — commit together or not at all). No accommodations,
 * functioning level, diagnoses or other profile data is ever set here: an
 * LMS / SIS supplies a name, an optional email and an enrolled grade only.
 */
export async function createRosterLearner(
  tx: any,
  input: RosterLearnerCreateInput,
): Promise<{ user: any; learner: any; seat: RosterLearnerSeat }> {
  const displayName = clip(input.name.trim() || "Student", 255);
  const [placeholderParent] = await tx
    .insert(users)
    .values({
      tenantId: input.tenantId,
      name: clip(input.name.trim() ? `${input.name.trim()} Family` : "Student Family", 255),
      role: "PARENT",
      schoolId: input.schoolId ?? null,
      provisionedBy: input.provisionedBy,
    } as any)
    .returning();
  const [user] = await tx
    .insert(users)
    .values({
      tenantId: input.tenantId,
      name: displayName,
      role: "LEARNER",
      email: input.email ?? null,
      externalId: input.externalId ?? null,
      schoolId: input.schoolId ?? null,
      provisionedBy: input.provisionedBy,
    } as any)
    .returning();
  const [learner] = await tx
    .insert(learners)
    .values({
      tenantId: input.tenantId,
      userId: user.id,
      parentId: placeholderParent.id,
      name: displayName,
      schoolId: input.schoolId ?? null,
      gradeLevel: input.gradeLevel ?? null,
      zipCode: input.zipCode ?? null,
      country: input.country ?? null,
      region: input.region ?? null,
      // Enrolled-grade keys so lesson generation has a real grade target
      // from day one (the baseline later refines delivery_level).
      curriculumAlignment: alignmentWithEnrolledGrade(null, input.gradeLevel ?? null),
    } as any)
    .returning();
  // J1.2: Rostered B2B learners automatically claim a seat from the tenant's
  // locked seat pool and receive their per-learner contract plan assignment.
  const { claimEnterpriseSeatForLearner } = await import("../lib/enterprise-seat-claim.js");
  const seatClaim = await claimEnterpriseSeatForLearner(tx, {
    tenantId: input.tenantId,
    learnerId: learner.id,
    accountOwnerId: placeholderParent.id,
    schoolId: input.schoolId ?? null,
  });
  if (!seatClaim.ok) {
    const err = new Error(seatClaim.error) as Error & { code?: string; status?: number };
    err.code = seatClaim.code;
    err.status = 409;
    throw err;
  }
  const seat: RosterLearnerSeat = seatClaim.skipped
    ? { assigned: false, reason: "tenant_not_seat_licensed_or_no_pool" }
    : { assigned: true, contractId: seatClaim.contractId, planId: seatClaim.planId };
  return { user, learner, seat };
}

/** The learners row belonging to a LEARNER user, same tenant. */
export async function findLearnerRowForUser(db: any, tenantId: string, userId: string): Promise<any | undefined> {
  const [row] = await db
    .select()
    .from(learners)
    .where(and(eq(learners.userId, userId), eq(learners.tenantId, tenantId)))
    .limit(1);
  return row;
}

export interface RosterLearnerUpsertInput {
  tenantId: string;
  externalId: string;
  name: string;
  email?: string | null;
  gradeLevel?: string | null;
  schoolId?: string | null;
  zipCode?: string | null;
  country?: string | null;
  region?: string | null;
  provisionedBy: string;
}

/** The learner's contract seat after a roster upsert (D-11 / D-13). */
export type RosterLearnerSeat =
  | { assigned: true; contractId?: string; planId?: string }
  | { assigned: false; reason: string };

export type RosterLearnerResult =
  | { ok: true; user: any; learner: any; created: boolean; seat?: RosterLearnerSeat }
  | { ok: false; error: RosterApplyError };

/** A seat-pool refusal thrown by createRosterLearner (status 409 + code). */
function isSeatRefusal(err: unknown): err is Error & { status: number; code: string } {
  const e = err as { status?: unknown; code?: unknown };
  return e?.status === 409 && (e.code === "seat_pool_exhausted" || e.code === "contract_inactive");
}

/**
 * SIS student upsert (IX04 §B2). Matching: (tenant, externalId) then
 * (tenant, email). The CALLER enforces the consent gate. An existing
 * non-LEARNER account is never re-roled (409 role_conflict); a re-asserted
 * learner reactivates (same rule as staff).
 */
export async function applyLearnerUpsert(
  db: any,
  input: RosterLearnerUpsertInput,
): Promise<RosterLearnerResult> {
  const email = input.email?.toLowerCase().trim() || null;
  let existing: any | undefined;
  [existing] = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, input.tenantId), eq(users.externalId, input.externalId)))
    .limit(1);
  if (!existing && email) {
    [existing] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), sql`lower(${users.email}) = ${email}`))
      .limit(1);
  }

  if (existing) {
    if (existing.role !== "LEARNER") {
      return { ok: false, error: { status: 409, code: "role_conflict", message: "role_conflict" } };
    }
    const learnerRow = await findLearnerRowForUser(db, input.tenantId, existing.id);
    if (!learnerRow) {
      return {
        ok: false,
        error: { status: 409, code: "learner_row_missing", message: "learner_row_missing" },
      };
    }
    // Round 2 / R: a learner the district RELEASED (left / graduated) is no
    // longer the district's. A later SIS/SCIM sync of the same record must
    // not silently re-attach a campus or reactivate the account — the
    // release is undone only by an explicit, modelled action (none exists).
    if (learnerRow.districtReleasedAt) {
      return { ok: true as const, user: existing, learner: learnerRow, created: false };
    }
    const name = clip(input.name.trim() || existing.name, 255);
    return await db.transaction(async (tx: any) => {
      const [user] = await tx
        .update(users)
        .set({
          name,
          email: email ?? existing.email,
          externalId: input.externalId,
          schoolId: input.schoolId ?? existing.schoolId,
          deactivatedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      const learnerPatch: Record<string, unknown> = { name, updatedAt: new Date() };
      if (input.schoolId) learnerPatch.schoolId = input.schoolId;
      if (input.zipCode !== undefined) learnerPatch.zipCode = input.zipCode;
      if (input.country !== undefined) learnerPatch.country = input.country;
      if (input.region !== undefined) learnerPatch.region = input.region;
      if (input.gradeLevel && input.gradeLevel !== learnerRow.gradeLevel) {
        // SIS is authoritative for the ENROLLED grade; re-derive the grade
        // keys exactly as a parent/admin grade change does (an unparseable
        // grade leaves the learner untouched rather than half-updated).
        const alignment = alignmentAfterGradeChange(learnerRow.curriculumAlignment, input.gradeLevel);
        if (alignment) {
          learnerPatch.gradeLevel = input.gradeLevel;
          learnerPatch.curriculumAlignment = alignment;
        }
      }
      const [learner] = await tx
        .update(learners)
        .set(learnerPatch as any)
        .where(eq(learners.id, learnerRow.id))
        .returning();
      if (learnerPatch.gradeLevel) {
        // Lessons read the brain's grade_band (brain-svc owned): hand the
        // SIS grade change to brain-svc in this same transaction.
        await enqueueEnrolledGradeCommand(tx, {
          tenantId: learnerRow.tenantId,
          learnerId: learnerRow.id,
          gradeLevel: learnerPatch.gradeLevel as string,
          previousGradeLevel: learnerRow.gradeLevel ?? null,
        });
      }
      // D-11 / D-13: a learner rostered before the tenant had a seat pool (or
      // whose seat was never claimed) gets one now. The claim is idempotent.
      // A refused claim does not undo the roster update; it is returned so
      // the caller can report it instead of the learner silently staying Free.
      const { claimEnterpriseSeatForLearner } = await import("../lib/enterprise-seat-claim.js");
      const claim = await claimEnterpriseSeatForLearner(tx, {
        tenantId: input.tenantId,
        learnerId: learnerRow.id,
        accountOwnerId: learnerRow.parentId ?? null,
        schoolId: (learnerPatch.schoolId as string | undefined) ?? learnerRow.schoolId ?? null,
      });
      const seat: RosterLearnerSeat = !claim.ok
        ? { assigned: false, reason: claim.code }
        : claim.skipped
          ? { assigned: false, reason: "tenant_not_seat_licensed_or_no_pool" }
          : { assigned: true, contractId: claim.contractId, planId: claim.planId };
      return { ok: true as const, user, learner, created: false, seat };
    });
  }

  try {
    return await db.transaction(async (tx: any) => {
      const { user, learner, seat } = await createRosterLearner(tx, {
        tenantId: input.tenantId,
        name: input.name,
        email,
        externalId: input.externalId,
        schoolId: input.schoolId ?? null,
        gradeLevel: input.gradeLevel ?? null,
        zipCode: input.zipCode ?? null,
        country: input.country ?? null,
        region: input.region ?? null,
        provisionedBy: input.provisionedBy,
      });
      return { ok: true as const, user, learner, created: true, seat };
    });
  } catch (err) {
    // The learner, its user and its placeholder family were rolled back with
    // the refused seat claim; report the refusal as a typed 409 instead of a
    // generic write failure.
    if (isSeatRefusal(err)) {
      return { ok: false, error: { status: 409, code: err.code, message: err.message } };
    }
    throw err;
  }
}

// ── Class-group mapping ──────────────────────────────────────────────────
// Convention (documented in docs/integrations/scim-runbook.md): a pushed
// group maps to a classroom when its displayName is
//
//   Class: <School Name> / <Class Name>
//
// e.g. "Class: Lincoln Elementary / Grade 3 – Room B". The school name
// must match an existing school in the tenant exactly (case-insensitive).
// Anything else is recorded as unmapped and skipped.

export interface ParsedClassGroup {
  schoolName: string;
  className: string;
}

export function parseClassGroupName(displayName: string): ParsedClassGroup | null {
  const m = /^class:\s*(.+?)\s*\/\s*(.+)$/i.exec(displayName?.trim() ?? "");
  if (!m) return null;
  const schoolName = m[1].trim();
  const className = m[2].trim();
  if (!schoolName || !className) return null;
  return { schoolName, className };
}

export type ClassGroupResult =
  | { ok: true; classroom: any; school: any; created: boolean }
  | { ok: false; reason: "not_class_convention" | "unknown_school" };

/** Create-or-match the classroom a conventional class group names. */
export async function applyClassGroupMapping(
  db: any,
  tenantId: string,
  displayName: string,
): Promise<ClassGroupResult> {
  const parsed = parseClassGroupName(displayName);
  if (!parsed) return { ok: false, reason: "not_class_convention" };

  const [school] = await db
    .select()
    .from(schools)
    .where(
      and(eq(schools.tenantId, tenantId), sql`LOWER(${schools.name}) = ${parsed.schoolName.toLowerCase()}`),
    )
    .limit(1);
  if (!school) return { ok: false, reason: "unknown_school" };

  const [existing] = await db
    .select()
    .from(classrooms)
    .where(
      and(
        eq(classrooms.schoolId, school.id),
        sql`LOWER(${classrooms.name}) = ${parsed.className.toLowerCase()}`,
      ),
    )
    .limit(1);
  if (existing) return { ok: true, classroom: existing, school, created: false };

  const [created] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: parsed.className })
    .returning();
  return { ok: true, classroom: created, school, created: true };
}

/**
 * Sync a class group's membership. A LEARNER member is enrolled in the
 * classroom (`classroom_enrollments`); any other member is staff: the first
 * becomes the classroom's teacher of record and every one gets a staff
 * assignment at the school. Members must be existing, active tenant users —
 * unknown ids are returned (the SCIM layer reports them) rather than guessed at.
 *
 * D-12: teacher access follows the CLASS, never the school. After the
 * membership write, `learner_teachers` links are synced between this
 * classroom's teachers and the learners actively enrolled in THIS classroom,
 * in the caller's transaction. Ids the link sync cannot use are returned in
 * `rejected` and logged, never dropped silently.
 */
export async function applyClassGroupMembers(
  db: any,
  tenantId: string,
  classroom: any,
  schoolId: string,
  memberUserIds: string[],
): Promise<{
  applied: string[];
  unknown: string[];
  enrolledLearnerIds: string[];
  rejected: Array<{ kind: "teacher" | "learner"; id: string; reason: string }>;
}> {
  const applied: string[] = [];
  const unknown: string[] = [];
  const enrolledLearnerIds: string[] = [];
  const ineligible: Array<{ kind: "teacher" | "learner"; id: string; reason: string }> = [];
  let teacherSet = false;

  for (const userId of memberUserIds) {
    const [u] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId), isNull(users.deactivatedAt)))
      .limit(1);
    if (!u) {
      unknown.push(userId);
      continue;
    }
    if (String(u.role).toUpperCase() === "LEARNER") {
      const learnerRow = await findLearnerRowForUser(db, tenantId, u.id);
      if (!learnerRow) {
        unknown.push(userId);
        continue;
      }
      const [enrollment] = await db
        .select()
        .from(classroomEnrollments)
        .where(and(eq(classroomEnrollments.classroomId, classroom.id), eq(classroomEnrollments.learnerId, learnerRow.id)))
        .limit(1);
      if (!enrollment) {
        await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learnerRow.id });
      } else if (enrollment.removedAt) {
        await db
          .update(classroomEnrollments)
          .set({ removedAt: null, enrolledAt: new Date() })
          .where(eq(classroomEnrollments.id, enrollment.id));
      }
      enrolledLearnerIds.push(learnerRow.id);
      continue;
    }
    // Only a teaching or school-support role may staff a class (D-25): any
    // other member (a parent, say) is reported, never made teacher of record.
    const { validateClassroomTeacher } = await import("@aivo/db");
    const eligible = await validateClassroomTeacher(db, tenantId, u.id);
    if (!eligible.ok) {
      ineligible.push({ kind: "teacher", id: u.id, reason: eligible.reason });
      continue;
    }
    if (!teacherSet) {
      await db
        .update(classrooms)
        .set({ teacherId: u.id })
        .where(eq(classrooms.id, classroom.id));
      teacherSet = true;
    }
    const [assignment] = await db
      .select()
      .from(staffAssignments)
      .where(and(eq(staffAssignments.userId, u.id), eq(staffAssignments.schoolId, schoolId)))
      .limit(1);
    if (assignment) {
      if (assignment.removedAt) {
        await db
          .update(staffAssignments)
          .set({ removedAt: null, assignedAt: new Date() })
          .where(eq(staffAssignments.id, assignment.id));
      }
    } else {
      await db.insert(staffAssignments).values({
        userId: u.id,
        schoolId,
        roleAtSchool: u.role,
      });
    }
    applied.push(u.id);
  }

  // J2.1 / D-12: link this classroom's teachers to this classroom's learners only.
  const rejected: Array<{ kind: "teacher" | "learner"; id: string; reason: string }> = [...ineligible];
  const teacherIds = [...new Set([...applied, ...(classroom.teacherId && !teacherSet ? [classroom.teacherId] : [])])];
  if (teacherIds.length > 0) {
    const classLearnerIds = await activeClassroomLearnerIds(db, classroom.id);
    if (classLearnerIds.length > 0) {
      const { syncClassroomTeacherLinks } = await import("@aivo/db");
      const result = await syncClassroomTeacherLinks(db, {
        tenantId,
        actorUserId: teacherIds[0]!,
        currentTeacherIds: teacherIds,
        currentLearnerIds: classLearnerIds,
        source: "sis",
      });
      rejected.push(...result.rejected);
    }
  }
  if (rejected.length > 0) {
    rosterLogger.warn("class group sync could not link some members", {
      tenantId,
      classroomId: classroom.id,
      rejected,
    });
  }
  return { applied, unknown, enrolledLearnerIds, rejected };
}

/** Learner ids actively enrolled in one classroom. */
async function activeClassroomLearnerIds(db: any, classroomId: string): Promise<string[]> {
  const rows = (await db
    .select({ learnerId: classroomEnrollments.learnerId })
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.classroomId, classroomId), isNull(classroomEnrollments.removedAt)))) as Array<{
    learnerId: string;
  }>;
  return rows.map((r) => r.learnerId);
}

/**
 * `"${teacherId}:${learnerId}"` pairs that stay linked through ANOTHER active
 * classroom in the tenant (teacher of record there, learner enrolled there),
 * so a removal from this classroom does not revoke them.
 */
async function pairsRetainedElsewhere(
  db: any,
  tenantId: string,
  classroomId: string,
  teacherIds: string[],
): Promise<Set<string>> {
  const out = new Set<string>();
  if (teacherIds.length === 0) return out;
  const rows = (await db
    .select({ teacherId: classrooms.teacherId, learnerId: classroomEnrollments.learnerId })
    .from(classrooms)
    .innerJoin(classroomEnrollments, eq(classroomEnrollments.classroomId, classrooms.id))
    .where(
      and(
        eq(classrooms.tenantId, tenantId),
        sql`${classrooms.id} <> ${classroomId}`,
        inArray(classrooms.teacherId, teacherIds),
        isNull(classroomEnrollments.removedAt),
      ),
    )) as Array<{ teacherId: string | null; learnerId: string }>;
  for (const r of rows) if (r.teacherId) out.add(`${r.teacherId}:${r.learnerId}`);
  return out;
}

/**
 * Remove a member from a class group.
 *   - A LEARNER member leaves the classroom (enrollment ended) and loses only
 *     the roster links to THIS classroom's teachers.
 *   - A staff member stops being teacher of record if they were, their staff
 *     assignment ends, and they lose only the roster links to THIS
 *     classroom's learners.
 * Pairs still taught together in another active classroom keep their link (D-12).
 */
export async function removeClassGroupMember(
  db: any,
  tenantId: string,
  classroom: any,
  schoolId: string,
  userId: string,
): Promise<void> {
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
    .limit(1);
  if (!u) return;
  const { syncClassroomTeacherLinks } = await import("@aivo/db");

  if (String(u.role).toUpperCase() === "LEARNER") {
    const learnerRow = await findLearnerRowForUser(db, tenantId, u.id);
    if (!learnerRow) return;
    await db
      .update(classroomEnrollments)
      .set({ removedAt: new Date() })
      .where(
        and(
          eq(classroomEnrollments.classroomId, classroom.id),
          eq(classroomEnrollments.learnerId, learnerRow.id),
          isNull(classroomEnrollments.removedAt),
        ),
      );
    const teacherIds = classroom.teacherId ? [classroom.teacherId as string] : [];
    if (teacherIds.length > 0) {
      await syncClassroomTeacherLinks(db, {
        tenantId,
        actorUserId: teacherIds[0]!,
        currentTeacherIds: teacherIds,
        currentLearnerIds: [],
        removedLearnerIds: [learnerRow.id],
        retainedPairs: await pairsRetainedElsewhere(db, tenantId, classroom.id, teacherIds),
        source: "sis",
      });
    }
    return;
  }

  if (classroom.teacherId === userId) {
    await db.update(classrooms).set({ teacherId: null }).where(eq(classrooms.id, classroom.id));
  }
  await db
    .update(staffAssignments)
    .set({ removedAt: new Date() })
    .where(and(eq(staffAssignments.userId, userId), eq(staffAssignments.schoolId, schoolId)));
  const classLearnerIds = await activeClassroomLearnerIds(db, classroom.id);
  if (classLearnerIds.length > 0) {
    await syncClassroomTeacherLinks(db, {
      tenantId,
      actorUserId: userId,
      currentTeacherIds: [],
      currentLearnerIds: classLearnerIds,
      removedTeacherIds: [userId],
      retainedPairs: await pairsRetainedElsewhere(db, tenantId, classroom.id, [userId]),
      source: "sis",
    });
  }
}

/** Record an unmapped group push (upsert on tenant+displayName, bump seen). */
export async function recordUnmappedGroup(
  db: any,
  tenantId: string,
  displayName: string,
  reason: string,
  opts: { externalId?: string | null; memberCount?: number } = {},
): Promise<void> {
  await db
    .insert(scimUnmappedGroups)
    .values({
      tenantId,
      displayName: displayName.slice(0, 512),
      externalId: opts.externalId ?? null,
      reason,
      memberCount: opts.memberCount ?? 0,
    })
    .onConflictDoUpdate({
      target: [scimUnmappedGroups.tenantId, scimUnmappedGroups.displayName],
      set: {
        lastSeenAt: new Date(),
        seenCount: sql`${scimUnmappedGroups.seenCount} + 1`,
        reason,
        memberCount: opts.memberCount ?? 0,
        externalId: opts.externalId ?? null,
        resolvedAt: null,
      },
    });
}
