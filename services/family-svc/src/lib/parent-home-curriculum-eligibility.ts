import { and, eq, isNull } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  learnerAccessGrants,
  learnerTeachers,
  learners,
  runPrincipalScoped,
} from "@aivo/db";
import { isUuid, verifyLearnerAccess } from "../auth.js";
import { CURRICULUM_HUB_READ } from "./learner-read-access.js";
import { resolveTeacherLink } from "./policy.js";
import { isParentHomeschoolCurriculumEnabled } from "./tenant-flags.js";

export type ParentHomeCurriculumReason = "flag_off" | "not_owner" | "school_enrolled" | null;

export type ParentHomeCurriculumLearner = {
  id: string;
  tenantId: string;
  schoolingMode: string | null;
  schoolId: string | null;
};

export type ParentHomeCurriculumVerdict = {
  enabled: boolean;
  eligible: boolean;
  reason: ParentHomeCurriculumReason;
  learner: ParentHomeCurriculumLearner | null;
  failure: "not_parent" | "invalid_learner_id" | "access_denied" | "learner_not_found" | null;
};

export class ParentHomeCurriculumLookupError extends Error {
  constructor(cause: unknown) {
    super("Parent homeschool curriculum eligibility could not be verified", { cause });
    this.name = "ParentHomeCurriculumLookupError";
  }
}

export async function hasParentHomeCurriculumSchoolEnrollment(
  db: any,
  learner: ParentHomeCurriculumLearner,
  tenantId: string,
  claims?: { sub: string; tenantId: string; role: string; learnerId?: string },
): Promise<boolean> {
  const runScoped = <T>(query: (tx: any) => Promise<T>) =>
    claims ? runPrincipalScoped(db, claims, query) : query(db);
  const [enrollment] = (await runScoped((tx) =>
    tx
      .select({ id: classroomEnrollments.id })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
      .where(
        and(
          eq(classroomEnrollments.learnerId, learner.id),
          isNull(classroomEnrollments.removedAt),
          eq(classrooms.tenantId, tenantId),
        ),
      )
      .limit(1),
  )) as any[];
  if (
    learner.schoolId ||
    learner.schoolingMode === "in_school" ||
    learner.schoolingMode === "hybrid" ||
    enrollment
  ) {
    return true;
  }

  const teacherIds = await runScoped(async (tx) => {
    const legacy = await tx
      .select({ userId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(eq(learnerTeachers.learnerId, learner.id));
    const grants = await tx
      .select({ userId: learnerAccessGrants.userId })
      .from(learnerAccessGrants)
      .where(eq(learnerAccessGrants.learnerId, learner.id));
    return [...new Set([...legacy, ...grants].map((row: any) => String(row.userId)).filter(Boolean))];
  });
  for (const teacherId of teacherIds) {
    const teacher = await resolveTeacherLink(
      db,
      { sub: teacherId, tenantId: String(learner.tenantId) },
      learner.id,
    );
    if (teacher.allow) return true;
  }
  return false;
}

export async function resolveParentHomeCurriculumVerdict(
  db: any,
  claims: { sub: string; tenantId: string; role: string; learnerId?: string },
  learnerId: string,
  tenantId: string,
): Promise<ParentHomeCurriculumVerdict> {
  if (!(await isParentHomeschoolCurriculumEnabled(db, tenantId))) {
    return { enabled: false, eligible: false, reason: "flag_off", learner: null, failure: null };
  }
  if (claims.role !== "PARENT") {
    return { enabled: true, eligible: false, reason: "not_owner", learner: null, failure: "not_parent" };
  }
  if (!isUuid(learnerId)) {
    return { enabled: true, eligible: false, reason: "not_owner", learner: null, failure: "invalid_learner_id" };
  }

  const access = await verifyLearnerAccess(db, claims, learnerId, CURRICULUM_HUB_READ);
  if (!access.allow || access.via !== "owner") {
    return { enabled: true, eligible: false, reason: "not_owner", learner: null, failure: "access_denied" };
  }

  const [learner] = (await runPrincipalScoped(db, claims, (tx: any) =>
    tx
      .select({
        id: learners.id,
        tenantId: learners.tenantId,
        schoolingMode: learners.schoolingMode,
        schoolId: learners.schoolId,
      })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
      .limit(1),
  )) as any[];
  if (!learner) {
    return { enabled: true, eligible: false, reason: "not_owner", learner: null, failure: "learner_not_found" };
  }

  try {
    if (await hasParentHomeCurriculumSchoolEnrollment(db, learner, tenantId, claims)) {
      return {
        enabled: true,
        eligible: false,
        reason: "school_enrolled",
        learner: {
          id: String(learner.id),
          tenantId: String(learner.tenantId),
          schoolingMode: learner.schoolingMode ?? null,
          schoolId: learner.schoolId ?? null,
        },
        failure: null,
      };
    }
  } catch (error) {
    throw new ParentHomeCurriculumLookupError(error);
  }

  return {
    enabled: true,
    eligible: true,
    reason: null,
    learner: {
      id: String(learner.id),
      tenantId: String(learner.tenantId),
      schoolingMode: learner.schoolingMode ?? null,
      schoolId: learner.schoolId ?? null,
    },
    failure: null,
  };
}
