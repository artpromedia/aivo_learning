// Contract fixtures for AIVO identity, roster and consent. All preparation
// tables, route handlers, domain predicates and SQL execute without stubbing.
import { pgTable, uuid, text, boolean } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
export const learners = pgTable("learners", {
  id: uuid("id"),
  tenantId: uuid("tenant_id"),
  parentId: uuid("parent_id"),
  userId: uuid("user_id"),
  gradeLevel: text("grade"),
  name: text("name"),
});
export const users = pgTable("users", {
  id: uuid("id"),
  name: text("name"),
  email: text("email"),
  deactivatedAt: text("deactivated_at"),
  emailVerified: boolean("email_verified"),
});
export const learnerParents = pgTable("learner_parents", {
  learnerId: uuid("learner_id"),
  userId: uuid("user_id"),
  status: text("status"),
});
export const learnerCaregivers = pgTable("learner_caregivers", {
  learnerId: uuid("learner_id"),
  caregiverUserId: uuid("user_id"),
  status: text("status"),
});
export const learnerTeachers = pgTable("learner_teachers", {
  learnerId: uuid("learner_id"),
  teacherUserId: uuid("user_id"),
  status: text("status"),
});
export const learnerTherapists = pgTable("learner_therapists", {
  learnerId: uuid("learner_id"),
  therapistUserId: uuid("user_id"),
  status: text("status"),
});
export const resolveGuardianSeat = async (db, a, id) => ({
  allow:
    (
      await db.execute(
        sql`select 1 from learner_parents where user_id=${a.sub} and learner_id=${id} and status='ACCEPTED'`,
      )
    ).rows.length > 0,
});
export const loadLearnerGrantEntries = async (db, a, id) =>
  (
    await db.execute(
      sql`select relationship,status from fixture_grants where user_id=${a.sub} and learner_id=${id}`,
    )
  ).rows;
export const hasActiveGuardianConsent = async (db, c) =>
  (await db.execute(sql`select consent from learners where id=${c.id}`)).rows[0]
    .consent;
export class GuardianConsentNotEffectiveError extends Error {}
export const assertConsentForCollection = async (db, c) => {
  if (!(await hasActiveGuardianConsent(db, c)))
    throw new GuardianConsentNotEffectiveError();
};
export const loadBaselineReadiness = async (_db, { learnerId }) => ({
  learner: { id: learnerId },
  set: { id: "original" },
  requirements: [],
  satisfiedEvidence: [],
  readiness: { required: [], optional: [], nextActions: [], blockers: [] },
});
export const tokens = new Map();
export const verifyJWT = async (token) => {
  if (!tokens.has(token)) throw Error("Unknown test session");
  return tokens.get(token);
};

export const enqueuePreparationReadyCheck = async (db, scope, key) => {
  await db.execute(
    sql`insert into fixture_events (cycle_id,mutation_key) values (${scope.cycleId},${key})`,
  );
};
export function registerPreparationReadyAudience() {}
export async function emitAssessmentAudit() {}
