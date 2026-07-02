/**
 * Learner access check shared by the learner-profile and baseline-run routes.
 *
 * Replaces the permissive per-route `checkAccess`, which returned true for ANY
 * authenticated role other than LEARNER/PARENT with no tenant comparison —
 * any teacher/therapist/admin token from any tenant could read learner
 * profiles and drive baseline runs. This helper is fail-closed:
 *
 *   • PLATFORM_ADMIN            → allowed (platform support surface)
 *   • LEARNER                   → self only
 *   • PARENT                    → own child only (learners.parentId)
 *   • any other role            → must share the learner's tenant, AND
 *     TEACHER / THERAPIST / CAREGIVER additionally need an ACCEPTED
 *     relationship row for that learner (mirrors iep-authoring.ts).
 *     DISTRICT_ADMIN / SCHOOL_ADMIN / SPED_LEAD are bounded by tenant.
 */
import { and, eq } from "drizzle-orm";
import { learnerTeachers, learnerTherapists, learnerCaregivers } from "@aivo/db";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

async function hasAcceptedLink(
  db: any,
  table: any,
  userCol: any,
  learnerCol: any,
  statusCol: any,
  userSub: string,
  learnerId: string,
): Promise<boolean> {
  if (!isUuid(userSub) || !isUuid(learnerId)) return false;
  const rows = await db
    .select()
    .from(table)
    .where(and(eq(learnerCol, learnerId), eq(userCol, userSub), eq(statusCol, "ACCEPTED")))
    .limit(1);
  return rows.length > 0;
}

export async function canAccessLearner(db: any, user: any, learner: any): Promise<boolean> {
  if (!user || !learner) return false;
  const role = String(user.role ?? "").toUpperCase();
  if (role === "PLATFORM_ADMIN") return true;
  if (role === "LEARNER") return user.sub === learner.userId || user.sub === learner.id;
  if (role === "PARENT") return Boolean(learner.parentId) && learner.parentId === user.sub;

  // Staff roles never cross tenants.
  if (!learner.tenantId || !user.tenantId || String(user.tenantId) !== String(learner.tenantId)) {
    return false;
  }
  if (role === "TEACHER") {
    return hasAcceptedLink(
      db, learnerTeachers, learnerTeachers.teacherUserId, learnerTeachers.learnerId,
      learnerTeachers.status, user.sub, learner.id,
    );
  }
  if (role === "THERAPIST") {
    return hasAcceptedLink(
      db, learnerTherapists, learnerTherapists.therapistUserId, learnerTherapists.learnerId,
      learnerTherapists.status, user.sub, learner.id,
    );
  }
  if (role === "CAREGIVER") {
    return hasAcceptedLink(
      db, learnerCaregivers, learnerCaregivers.caregiverUserId, learnerCaregivers.learnerId,
      learnerCaregivers.status, user.sub, learner.id,
    );
  }
  // Tenant-scoped administrative roles.
  return role === "DISTRICT_ADMIN" || role === "SCHOOL_ADMIN" || role === "SPED_LEAD";
}
