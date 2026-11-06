import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol } from "./_shared";

/**
 * Idempotency records for the LOCAL learner create (0072), the web's mirror
 * of identity-svc `learner_provision_operations` for the
 * identity-unconfigured topology (dev and e2e;
 * docs/onboarding/part-b-frontend-requests.md item 4). One row per
 * (tenant, guardian, Idempotency-Key): a same-key, same-body replay returns
 * the learner the first call created; a same-key, different-body request is
 * the 409 IDEMPOTENCY_CONFLICT the identity path already answers. Only the
 * body hash is stored, never the body — the date of birth stays out of this
 * table.
 */
export const learnerCreateOperations = pgTable(
  "learner_create_operations",
  {
    id: pk(),
    tenantId: tenantCol(),
    guardianId: text("guardian_id").notNull(),
    operationKey: text("operation_key").notNull(),
    bodyHash: text("body_hash").notNull(),
    learnerId: text("learner_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("learner_create_operations_guardian_key_uq").on(t.tenantId, t.guardianId, t.operationKey)],
);
