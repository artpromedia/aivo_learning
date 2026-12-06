/**
 * Agent review batches (DB-19 part 1 and DB-22, migration 0494; decision D5
 * as amended 2026-12-06).
 *
 * Accommodation mapping rules and discipline data templates can be released
 * on a separate agent run's review instead of a person's sign-off. Each such
 * row names its batch here. A specialist audits a random sample of each
 * batch after release (at least min(50, batch size); more than 2 unfit
 * fails it) and a failed batch is withdrawn. The migration holds, in CHECK
 * constraints and triggers not declared here:
 *   - `scope` is the table the batch's rows live in, and a row joins only a
 *     batch of its own table;
 *   - the audit (sample size, unfit count, date, auditor role) is recorded
 *     once, with a sample of the right size; a failed audit withdraws the
 *     batch in the same statement;
 *   - withdrawal is recorded once with a reason, deactivates the batch's
 *     rules and retires its published templates, and none of them can be
 *     released again.
 * Never present an agent-checked row as reviewed by a person or specialist.
 */
import { date, integer, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const agentReviewBatches = pgTable("agent_review_batches", {
  batch: varchar("batch", { length: 120 }).primaryKey(),
  /** accommodation_token_mappings | discipline_data_templates. */
  scope: varchar("scope", { length: 60 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  auditSampleSize: integer("audit_sample_size"),
  auditUnfit: integer("audit_unfit"),
  auditedOn: date("audited_on"),
  /** The auditor's role, e.g. "speech-language pathologist". No name. */
  auditorRole: varchar("auditor_role", { length: 80 }),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  withdrawnReason: text("withdrawn_reason"),
});

/** The tables a batch can hold rows of (`scope`). */
export const AGENT_REVIEW_SCOPES = ["accommodation_token_mappings", "discipline_data_templates"] as const;

export type AgentReviewBatch = typeof agentReviewBatches.$inferSelect;
