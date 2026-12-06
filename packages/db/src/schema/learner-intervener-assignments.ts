/**
 * Intervener assignments (DB-24, migration 0499; roles from 0497).
 *
 * Which learners an intervener (`Role.INTERVENER`, a deafblind learner's
 * one-to-one intervener) works with. The role carries no permission: a
 * service shows an intervener a learner only while a current assignment
 * exists for the pair. Test "current" with
 *
 *   SELECT public.aivo_intervener_assignment_current(intervenerUserId, learnerId)
 *
 * inside `withTenantContext` for the learner's tenant. It is true only when
 * the assignment is not revoked, the learner still attends the assigning
 * school (`learners.school_id`), and the account is still an active
 * INTERVENER. Outside the tenant's context it answers false.
 *
 * The migration holds these rules (trigger, not declared here):
 *   - the intervener is an active INTERVENER account in the tenant;
 *   - the learner is in the tenant and attends `schoolId`;
 *   - a SCHOOL_ADMIN, SPED_LEAD or DISTRICT_ADMIN of the tenant assigns
 *     (`assignedBy`) and revokes (`revokedBy`, `revokedAt`);
 *   - an assignment is only revoked, once, and never deleted by the runtime
 *     roles: the rows are the record of who had access and when.
 *
 * FORCE ROW LEVEL SECURITY on `app.tenant_id` and the privacy-erasure fence.
 */
import { foreignKey, index, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { schools } from "./schools.js";

export const learnerIntervenerAssignments = pgTable(
  "learner_intervener_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    schoolId: uuid("school_id").notNull(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    intervenerUserId: uuid("intervener_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The admin who assigned. No foreign key: the record outlives the account. */
    assignedBy: uuid("assigned_by").notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    revokedBy: uuid("revoked_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "learner_intervener_assignments_school_fk",
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }).onDelete("cascade"),
    uniqueIndex("learner_intervener_assignments_active_uidx")
      .on(t.tenantId, t.learnerId, t.intervenerUserId)
      .where(sql`${t.revokedAt} IS NULL`),
    index("learner_intervener_assignments_intervener_idx")
      .on(t.tenantId, t.intervenerUserId)
      .where(sql`${t.revokedAt} IS NULL`),
    index("learner_intervener_assignments_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type LearnerIntervenerAssignmentRow = typeof learnerIntervenerAssignments.$inferSelect;
