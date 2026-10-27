/**
 * Immutable care-team support context. This domain never feeds profile,
 * mastery, clinical-note, IEP or measurement writers.
 */
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const careSupportEvidence = pgTable("care_support_evidence", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id),
  learnerId: uuid("learner_id").notNull().references(() => learners.id, { onDelete: "cascade" }),
  actorUserId: uuid("actor_user_id").notNull().references(() => users.id),
  actorRole: varchar("actor_role", { length: 16 }).notNull(),
  setting: varchar("setting", { length: 16 }).notNull(),
  observed: text("observed").notNull(),
  supportUsed: text("support_used").notNull(),
  outcome: varchar("outcome", { length: 20 }).notNull(),
  confidence: varchar("confidence", { length: 8 }).notNull(),
  clientRequestId: varchar("client_request_id", { length: 64 }).notNull(),
  requestDigest: varchar("request_digest", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex("care_support_evidence_idem_uq").on(t.tenantId, t.actorUserId, t.clientRequestId),
  index("care_support_evidence_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
  check("care_support_evidence_actor_check", sql.raw("actor_role IN ('CAREGIVER', 'THERAPIST')")),
  check("care_support_evidence_setting_check", sql.raw("setting IN ('home', 'school', 'clinic', 'community')")),
  check("care_support_evidence_outcome_check", sql.raw("outcome IN ('worked-well', 'mixed', 'did-not-help', 'not-sure')")),
  check("care_support_evidence_confidence_check", sql.raw("confidence IN ('high', 'medium', 'low')")),
  check("care_support_evidence_text_check", sql.raw("char_length(btrim(observed)) BETWEEN 1 AND 2000 AND char_length(support_used) <= 2000")),
]);

