/**
 * Roster-apply core (Sprint B5).
 *
 * ONE module owns user-provisioning semantics so every roster producer —
 * SCIM (/scim/v2/*), the SIS pipeline's writer (/internal/roster/*), and
 * any future importer — converges on identical behavior:
 *
 *   - upsert by (tenantId, externalId) first, then (tenantId, email);
 *   - PLATFORM_ADMIN can never be created, assigned, or modified;
 *   - deactivation is a soft-delete (deactivatedAt) — never a hard delete;
 *   - role values are restricted to the provisionable set.
 *
 * Class-group mapping (IdP push groups → classrooms) lives here too, with
 * the explicit rule that a group which doesn't match the documented
 * convention is RECORDED for review (scim_unmapped_groups) — skipped,
 * never silently dropped.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  users,
  learners,
  schools,
  classrooms,
  staffAssignments,
  scimUnmappedGroups,
  tenantStudentDataConsent,
} from "@aivo/db";
import { isTenantVerified } from "@aivo/db";
import {
  alignmentAfterGradeChange,
  alignmentWithEnrolledGrade,
} from "./enrollment-alignment.js";
import { enqueueEnrolledGradeCommand } from "../lib/brain-grade-command.js";
import { notifyWebSessionsIfAccessChanged, notifyWebSessionsRevoked } from "../lib/web-session-revocation.js";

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

/** Create-or-update a tenant user. The single write path for all producers. */
export async function applyUserUpsert(db: any, input: RosterUserInput): Promise<RosterUserResult> {
  const email = input.email?.toLowerCase().trim();
  if (!email) return refuse(400, "invalidValue", "email is required");
  const role = input.role;
  if (role === "PLATFORM_ADMIN") {
    return refuse(403, "noTarget", "PLATFORM_ADMIN cannot be provisioned via rostering");
  }
  if (!PROVISIONABLE_ROLES.has(role)) {
    return refuse(400, "invalidValue", `Role ${role} is not provisionable via rostering`);
  }

  // externalId is the IdP/SIS-stable key; email is the fallback so a
  // re-keyed connection adopts existing accounts instead of duplicating.
  let existing: any | undefined;
  if (input.externalId) {
    [existing] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), eq(users.externalId, input.externalId)))
      .limit(1);
  }
  if (!existing) {
    [existing] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), eq(users.email, email)))
      .limit(1);
  }

  if (existing) {
    if (existing.role === "PLATFORM_ADMIN") {
      return refuse(403, "noTarget", "PLATFORM_ADMIN cannot be modified via rostering");
    }
    // Never turn a child's (or a family's) account into staff.
    if (CHILD_ACCOUNT_ROLES.has(existing.role)) return roleConflict();
    const [updated] = await db
      .update(users)
      .set({
        email,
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
    await notifyWebSessionsIfAccessChanged(existing.id, existing, updated);
    return { ok: true, user: updated, created: false };
  }

  const [created] = await db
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
}

/** Soft-deactivate (never delete). Idempotent. */
export async function applyUserDeactivate(
  db: any,
  input: RosterDeactivateInput,
): Promise<RosterUserResult> {
  let row: any | undefined;
  if (input.userId) {
    [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, input.userId), eq(users.tenantId, input.tenantId)))
      .limit(1);
  } else if (input.externalId) {
    [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), eq(users.externalId, input.externalId)))
      .limit(1);
  } else if (input.email) {
    [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), eq(users.email, input.email.toLowerCase())))
      .limit(1);
  }
  if (!row) return refuse(404, "noTarget", "User not found");
  if (row.role === "PLATFORM_ADMIN") {
    return refuse(403, "noTarget", "PLATFORM_ADMIN cannot be deactivated via rostering");
  }
  if (input.refuseRoles?.has(row.role)) return roleConflict();
  if (row.deactivatedAt) return { ok: true, user: row, created: false };
  const [updated] = await db
    .update(users)
    .set({ deactivatedAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, row.id))
    .returning();
  await notifyWebSessionsRevoked(row.id, "deactivated");
  return { ok: true, user: updated, created: false };
}

// ── Learners (IX04) ──────────────────────────────────────────────────────
// Students ARE provisioned now — but only under the district's recorded
// basis for processing student data (tenant_student_data_consent, live =
// row present and not revoked). A learner needs THREE rows (learners.user_id
// and learners.parent_id are both NOT NULL FKs to users): the precedent is
// the school-admin path (/api/school/learners), which creates a placeholder
// "<name> Family" PARENT user the district can later hand to a real guardian.

/** Thrown by createRosterLearner for a tenant that is not verified (SEC-4). */
export class TenantVerificationPendingError extends Error {
  readonly code = "tenant_verification_pending";
  constructor() {
    super("tenant_verification_pending");
  }
}

/**
 * IX04 §A6 — the shared live-basis predicate every reader uses.
 * SEC-4: a tenant that is not verified (a self-registered district or
 * school awaiting AIVO's review) cannot act as the school consent
 * authority, so its recorded basis does not count.
 */
export async function hasLiveStudentDataConsent(db: any, tenantId: string): Promise<boolean> {
  if (!(await isTenantVerified(db, tenantId))) return false;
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
): Promise<{ user: any; learner: any }> {
  // SEC-4: never roster a learner into an unverified tenant (the learners
  // trigger refuses it too; this fails before any placeholder row is written).
  if (!(await isTenantVerified(tx, input.tenantId))) {
    throw new TenantVerificationPendingError();
  }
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
      // Enrolled-grade keys so lesson generation has a real grade target
      // from day one (the baseline later refines delivery_level).
      curriculumAlignment: alignmentWithEnrolledGrade(null, input.gradeLevel ?? null),
    } as any)
    .returning();
  return { user, learner };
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
  provisionedBy: string;
}

export type RosterLearnerResult =
  | { ok: true; user: any; learner: any; created: boolean }
  | { ok: false; error: RosterApplyError };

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
      return { ok: true as const, user, learner, created: false };
    });
  }

  return await db.transaction(async (tx: any) => {
    const { user, learner } = await createRosterLearner(tx, {
      tenantId: input.tenantId,
      name: input.name,
      email,
      externalId: input.externalId,
      schoolId: input.schoolId ?? null,
      gradeLevel: input.gradeLevel ?? null,
      provisionedBy: input.provisionedBy,
    });
    return { ok: true as const, user, learner, created: true };
  });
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
 * Sync a class group's TEACHER membership: the first member becomes the
 * classroom's teacher of record; every member gets a staff assignment at
 * the school. Members must be existing, active tenant users — unknown
 * ids are returned (the SCIM layer reports them) rather than guessed at.
 */
export async function applyClassGroupMembers(
  db: any,
  tenantId: string,
  classroom: any,
  schoolId: string,
  memberUserIds: string[],
): Promise<{ applied: string[]; unknown: string[] }> {
  const applied: string[] = [];
  const unknown: string[] = [];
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
  return { applied, unknown };
}

/** Remove a member: clear teacher-of-record if it was them; end the staff assignment. */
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
  if (classroom.teacherId === userId) {
    await db.update(classrooms).set({ teacherId: null }).where(eq(classrooms.id, classroom.id));
  }
  await db
    .update(staffAssignments)
    .set({ removedAt: new Date() })
    .where(and(eq(staffAssignments.userId, userId), eq(staffAssignments.schoolId, schoolId)));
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
