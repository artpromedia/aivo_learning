import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import {
  identityLinks,
  learners,
  legalHolds,
  tenantRosterEnrollments,
  tenantRosterStudents,
  tenantRosterTeachers,
  tenantServiceClasses,
  tenantServiceDistricts,
  tenantServiceSchools,
  users,
} from "@aivo/db";
import type { ImportPayload, ImportResult } from "./services/roster-importer.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AmbiguousRosterScopeError extends Error {
  constructor(
    public readonly code:
      | "tenant_scope_required"
      | "subject_id_required"
      | "district_not_owned_by_tenant"
      | "ambiguous_multi_district_external_id",
    message: string,
  ) {
    super(message);
    this.name = "AmbiguousRosterScopeError";
  }
}

export class LegalHoldActiveError extends Error {
  constructor(
    public readonly tenantId: string,
    public readonly subjectId: string,
    public readonly retainedCounts: {
      roster_students: number;
      roster_enrollments: number;
    },
  ) {
    super(
      `Active legal hold prevents erasing roster records for subject ${subjectId} in tenant ${tenantId}.`,
    );
    this.name = "LegalHoldActiveError";
  }
}

export interface RosterPrivacyScopeOptions {
  /** Optional explicit district ID to disambiguate multi-district tenants. */
  districtId?: string | null;
  /** Clock override for legal-hold expiry checks in tests. */
  now?: Date;
}

export interface VerifiedRosterTarget {
  tenantId: string;
  districtId: string;
  districtExternalId: string | null;
  studentId: string;
  externalId: string;
  learnerId: string | null;
  userId: string | null;
}

export interface ResolvedRosterScope {
  targets: VerifiedRosterTarget[];
  matchedStudents: Array<typeof tenantRosterStudents.$inferSelect>;
  matchedEnrollments: Array<typeof tenantRosterEnrollments.$inferSelect>;
  learnerId: string | null;
  userId: string | null;
}

async function resolveVerifiedRosterScope(
  tx: any,
  subjectId: string,
  tenantId: string | null,
  options: RosterPrivacyScopeOptions = {},
): Promise<ResolvedRosterScope> {
  if (!tenantId || !tenantId.trim() || !UUID_RE.test(tenantId.trim())) {
    throw new AmbiguousRosterScopeError(
      "tenant_scope_required",
      "Roster privacy export/erasure requires a verified tenantId UUID; unscoped external IDs are refused.",
    );
  }
  const cleanSubject = (subjectId ?? "").trim();
  if (!cleanSubject) {
    throw new AmbiguousRosterScopeError("subject_id_required", "subjectId is required.");
  }
  const cleanTenantId = tenantId.trim();

  // 1. Resolve districts owned by this tenant (never trusting tenantId === districtId blindly).
  const ownedDistricts: Array<{ id: string; tenantId: string; externalId: string | null }> = await tx
    .select({
      id: tenantServiceDistricts.id,
      tenantId: tenantServiceDistricts.tenantId,
      externalId: tenantServiceDistricts.externalId,
    })
    .from(tenantServiceDistricts)
    .where(eq(tenantServiceDistricts.tenantId, cleanTenantId));

  let candidateDistrictIds = ownedDistricts.map((d) => d.id);
  if (options.districtId) {
    const requestedDistrict = options.districtId.trim();
    if (!candidateDistrictIds.includes(requestedDistrict)) {
      throw new AmbiguousRosterScopeError(
        "district_not_owned_by_tenant",
        `District ${requestedDistrict} is not owned by tenant ${cleanTenantId}.`,
      );
    }
    candidateDistrictIds = [requestedDistrict];
  }

  if (candidateDistrictIds.length === 0) {
    return { targets: [], matchedStudents: [], matchedEnrollments: [], learnerId: null, userId: null };
  }

  // 2. Resolve canonical learner / user identity within this tenant to verified SIS external IDs and district.
  const externalIds = new Set<string>();
  let resolvedLearnerId: string | null = null;
  let resolvedUserId: string | null = null;
  let directRosterRowId: string | null = null;

  if (UUID_RE.test(cleanSubject)) {
    const learnerRows: Array<{ id: string; userId: string; districtId: string | null }> = await tx
      .select({
        id: learners.id,
        userId: learners.userId,
        districtId: learners.districtId,
      })
      .from(learners)
      .where(
        and(
          eq(learners.tenantId, cleanTenantId),
          or(eq(learners.id, cleanSubject), eq(learners.userId, cleanSubject)),
        ),
      )
      .limit(2);

    if (learnerRows.length === 1) {
      const learner = learnerRows[0]!;
      resolvedLearnerId = learner.id;
      resolvedUserId = learner.userId;

      if (learner.districtId) {
        const matchedDistrict = ownedDistricts.find(
          (d) =>
            (d.id === learner.districtId || d.externalId === learner.districtId) &&
            candidateDistrictIds.includes(d.id),
        );
        if (!matchedDistrict) {
          throw new AmbiguousRosterScopeError(
            "district_not_owned_by_tenant",
            `Learner ${learner.id} references district ${learner.districtId} which is not owned by tenant ${cleanTenantId}.`,
          );
        }
        candidateDistrictIds = [matchedDistrict.id];
      }

      const [userRow] = await tx
        .select({ id: users.id, externalId: users.externalId })
        .from(users)
        .where(and(eq(users.id, learner.userId), eq(users.tenantId, cleanTenantId)))
        .limit(1);
      if (userRow?.externalId) externalIds.add(userRow.externalId);

      const linkRows: Array<{ externalId: string }> = await tx
        .select({ externalId: identityLinks.externalId })
        .from(identityLinks)
        .where(eq(identityLinks.userId, learner.userId));
      for (const link of linkRows) {
        if (link.externalId) externalIds.add(link.externalId);
      }
    } else if (learnerRows.length === 0) {
      const [userRow] = await tx
        .select({ id: users.id, externalId: users.externalId })
        .from(users)
        .where(and(eq(users.id, cleanSubject), eq(users.tenantId, cleanTenantId)))
        .limit(1);
      if (userRow) {
        resolvedUserId = userRow.id;
        if (userRow.externalId) externalIds.add(userRow.externalId);
      }
      directRosterRowId = cleanSubject;
    }
  }

  // Direct SIS externalId lookup is still permitted when scoped to verified tenant districts.
  externalIds.add(cleanSubject);

  const studentPredicates = [];
  if (externalIds.size > 0) {
    studentPredicates.push(inArray(tenantRosterStudents.externalId, [...externalIds]));
  }
  if (directRosterRowId) {
    studentPredicates.push(eq(tenantRosterStudents.id, directRosterRowId));
  }

  const matchedStudents: Array<typeof tenantRosterStudents.$inferSelect> =
    studentPredicates.length > 0
      ? await tx
          .select()
          .from(tenantRosterStudents)
          .where(
            and(
              inArray(tenantRosterStudents.districtId, candidateDistrictIds),
              studentPredicates.length === 1 ? studentPredicates[0]! : or(...studentPredicates),
            ),
          )
      : [];

  // 3. Reject ambiguous multi-district matches when caller did not disambiguate.
  const distinctDistricts = new Set(matchedStudents.map((s) => s.districtId));
  if (distinctDistricts.size > 1) {
    throw new AmbiguousRosterScopeError(
      "ambiguous_multi_district_external_id",
      `Subject ${cleanSubject} matched roster students in ${distinctDistricts.size} districts within tenant ${cleanTenantId}; specify districtId or canonical learner identity.`,
    );
  }

  if (matchedStudents.length === 0) {
    return {
      targets: [],
      matchedStudents: [],
      matchedEnrollments: [],
      learnerId: resolvedLearnerId,
      userId: resolvedUserId,
    };
  }

  const targetDistrictId = matchedStudents[0]!.districtId;
  const targetExternalIds = [...new Set(matchedStudents.map((s) => s.externalId))];
  const matchedEnrollments: Array<typeof tenantRosterEnrollments.$inferSelect> = await tx
    .select()
    .from(tenantRosterEnrollments)
    .where(
      and(
        eq(tenantRosterEnrollments.districtId, targetDistrictId),
        inArray(tenantRosterEnrollments.studentExternalId, targetExternalIds),
      ),
    );

  const districtExternalById = new Map(ownedDistricts.map((d) => [d.id, d.externalId]));
  const targets: VerifiedRosterTarget[] = matchedStudents.map((s) => ({
    tenantId: cleanTenantId,
    districtId: s.districtId,
    districtExternalId: districtExternalById.get(s.districtId) ?? null,
    studentId: s.id,
    externalId: s.externalId,
    learnerId: resolvedLearnerId,
    userId: resolvedUserId,
  }));

  return {
    targets,
    matchedStudents,
    matchedEnrollments,
    learnerId: resolvedLearnerId,
    userId: resolvedUserId,
  };
}

async function hasActiveLegalHold(
  tx: any,
  tenantId: string,
  districtIds: readonly string[],
  learnerScopeIds: readonly string[],
  now: Date,
): Promise<boolean> {
  const scopeChecks = [and(eq(legalHolds.scopeType, "tenant"), eq(legalHolds.scopeId, tenantId))];
  if (districtIds.length > 0) {
    scopeChecks.push(and(eq(legalHolds.scopeType, "district"), inArray(legalHolds.scopeId, [...districtIds])));
  }
  const cleanLearnerIds = [...new Set(learnerScopeIds.filter(Boolean))];
  if (cleanLearnerIds.length > 0) {
    scopeChecks.push(and(eq(legalHolds.scopeType, "learner"), inArray(legalHolds.scopeId, cleanLearnerIds)));
  }

  const active = await tx
    .select({ id: legalHolds.id })
    .from(legalHolds)
    .where(
      and(
        eq(legalHolds.tenantId, tenantId),
        isNull(legalHolds.releasedAt),
        or(isNull(legalHolds.expiresAt), gt(legalHolds.expiresAt, now)),
        or(...scopeChecks),
      ),
    )
    .limit(1);
  return active.length > 0;
}

export async function importRosterPersistent(db: any, payload: ImportPayload): Promise<ImportResult> {
  return db.transaction(async (tx: any) => {
    const knownSchools = new Set(payload.schools.map((school) => school.externalId));
    const warnings: string[] = [];
    for (const teacher of payload.teachers) {
      for (const schoolId of teacher.schoolExternalIds) {
        if (!knownSchools.has(schoolId)) {
          warnings.push(`teacher_${teacher.externalId}_references_unknown_school_${schoolId}`);
        }
      }
    }

    for (const school of payload.schools) {
      await tx
        .insert(tenantServiceSchools)
        .values({ districtId: payload.districtId, externalId: school.externalId, name: school.name })
        .onConflictDoUpdate({
          target: [tenantServiceSchools.districtId, tenantServiceSchools.externalId],
          set: { name: school.name, updatedAt: new Date() },
        });
    }

    for (const teacher of payload.teachers) {
      await tx
        .insert(tenantRosterTeachers)
        .values({
          districtId: payload.districtId,
          externalId: teacher.externalId,
          givenName: teacher.givenName,
          familyName: teacher.familyName,
          email: teacher.email ?? null,
          schoolExternalIds: teacher.schoolExternalIds,
        })
        .onConflictDoUpdate({
          target: [tenantRosterTeachers.districtId, tenantRosterTeachers.externalId],
          set: {
            givenName: teacher.givenName,
            familyName: teacher.familyName,
            email: teacher.email ?? null,
            schoolExternalIds: teacher.schoolExternalIds,
            updatedAt: new Date(),
          },
        });
    }

    let studentsAdded = 0;
    for (const student of payload.students) {
      const existing = await tx
        .select({ id: tenantRosterStudents.id })
        .from(tenantRosterStudents)
        .where(
          and(
            eq(tenantRosterStudents.districtId, payload.districtId),
            eq(tenantRosterStudents.externalId, student.externalId),
          ),
        )
        .limit(1);
      if (existing.length === 0) studentsAdded += 1;
      await tx
        .insert(tenantRosterStudents)
        .values({
          districtId: payload.districtId,
          externalId: student.externalId,
          givenName: student.givenName,
          familyName: student.familyName,
          schoolExternalId: student.schoolExternalId,
          grade: student.grade ?? null,
        })
        .onConflictDoUpdate({
          target: [tenantRosterStudents.districtId, tenantRosterStudents.externalId],
          set: {
            givenName: student.givenName,
            familyName: student.familyName,
            schoolExternalId: student.schoolExternalId,
            grade: student.grade ?? null,
            updatedAt: new Date(),
          },
        });
    }

    for (const klass of payload.classes) {
      const [school] = await tx
        .select({ id: tenantServiceSchools.id })
        .from(tenantServiceSchools)
        .where(
          and(
            eq(tenantServiceSchools.districtId, payload.districtId),
            eq(tenantServiceSchools.externalId, klass.schoolExternalId),
          ),
        )
        .limit(1);
      if (!school) {
        warnings.push(`class_${klass.externalId}_references_unknown_school_${klass.schoolExternalId}`);
        continue;
      }
      await tx
        .insert(tenantServiceClasses)
        .values({
          districtId: payload.districtId,
          schoolId: school.id,
          externalId: klass.externalId,
          name: klass.name,
        })
        .onConflictDoUpdate({
          target: [tenantServiceClasses.districtId, tenantServiceClasses.externalId],
          set: { schoolId: school.id, name: klass.name, updatedAt: new Date() },
        });
    }

    let enrollmentsUpserted = 0;
    for (const enrollment of payload.enrollments) {
      const inserted = await tx
        .insert(tenantRosterEnrollments)
        .values({
          districtId: payload.districtId,
          classExternalId: enrollment.classExternalId,
          studentExternalId: enrollment.studentExternalId,
        })
        .onConflictDoNothing()
        .returning({ id: tenantRosterEnrollments.id });
      enrollmentsUpserted += inserted.length;
    }

    return {
      jobId: randomUUID(),
      schoolsCreated: payload.schools.length,
      classesUpserted: payload.classes.length,
      enrollmentsUpserted,
      teachersAssigned: payload.teachers.length,
      studentsAdded,
      warnings,
      preservedParentOwnedFields: true,
    };
  });
}

export async function eraseRosterSubject(
  db: any,
  subjectId: string,
  tenantId: string | null,
  options: RosterPrivacyScopeOptions = {},
): Promise<Record<string, number>> {
  const run = async (tx: any): Promise<Record<string, number>> => {
    const scope = await resolveVerifiedRosterScope(tx, subjectId, tenantId, options);
    if (scope.targets.length === 0) return {};

    const now = options.now ?? new Date();
    const districtIds = [...new Set(scope.targets.map((t) => t.districtId))];
    const districtScopeIds = [
      ...new Set(
        scope.targets.flatMap((t) =>
          t.districtExternalId ? [t.districtId, t.districtExternalId] : [t.districtId],
        ),
      ),
    ];
    const learnerScopeIds = [
      subjectId.trim(),
      ...(scope.learnerId ? [scope.learnerId] : []),
      ...(scope.userId ? [scope.userId] : []),
      ...scope.targets.flatMap((t) => [t.studentId, t.externalId]),
    ];

    const held = await hasActiveLegalHold(tx, tenantId!.trim(), districtScopeIds, learnerScopeIds, now);
    if (held) {
      throw new LegalHoldActiveError(tenantId!.trim(), subjectId.trim(), {
        roster_students: scope.matchedStudents.length,
        roster_enrollments: scope.matchedEnrollments.length,
      });
    }

    const districtId = districtIds[0]!;
    const externalIds = [...new Set(scope.targets.map((t) => t.externalId))];
    const studentIds = scope.targets.map((t) => t.studentId);

    const enrollments = await tx
      .delete(tenantRosterEnrollments)
      .where(
        and(
          eq(tenantRosterEnrollments.districtId, districtId),
          inArray(tenantRosterEnrollments.studentExternalId, externalIds),
        ),
      )
      .returning({ id: tenantRosterEnrollments.id });

    const students = await tx
      .delete(tenantRosterStudents)
      .where(
        and(
          eq(tenantRosterStudents.districtId, districtId),
          inArray(tenantRosterStudents.id, studentIds),
        ),
      )
      .returning({ id: tenantRosterStudents.id });

    return {
      ...(students.length ? { roster_students: students.length } : {}),
      ...(enrollments.length ? { roster_enrollments: enrollments.length } : {}),
    };
  };

  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

export async function exportRosterSubject(
  db: any,
  subjectId: string,
  tenantId: string | null,
  options: RosterPrivacyScopeOptions = {},
) {
  const scope = await resolveVerifiedRosterScope(db, subjectId, tenantId, options);
  return {
    counts: {
      ...(scope.matchedStudents.length ? { roster_students: scope.matchedStudents.length } : {}),
      ...(scope.matchedEnrollments.length ? { roster_enrollments: scope.matchedEnrollments.length } : {}),
    },
    bundle: {
      roster_students: scope.matchedStudents,
      roster_enrollments: scope.matchedEnrollments,
    },
  };
}

export { tenantServiceClasses, tenantServiceDistricts, tenantServiceSchools };
