import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

/**
 * Self-serve account deletion REQUESTS (drizzle/0192_account_deletion_requests.sql).
 *
 * Store compliance (Apple App Review 5.1.1(v) + Google Play account-deletion
 * policy): every account OWNER must be able to INITIATE deletion of their own
 * account from inside the product. This table is the durable queue those
 * requests land in — one row per request, written by the web BFF
 * (`apps/web/src/app/api/account/deletion-request`) and mirrored here for the
 * platform services that process it.
 *
 * NOTHING is deleted when a row is inserted. Execution stays with the existing
 * admin-gated erasure workflow (data-governance-svc deletion requests +
 * per-learner FERPA erasure): school-linked learner records have their own
 * governance (FERPA / district DPAs) and must never be hard-deleted by an
 * end-user write. The published SLA is completion within 30 days of a verified
 * request (`apps/web/src/content/legal/delete-account.md` §4).
 *
 * Lifecycle: pending → processing → completed, or pending → cancelled (the
 * requester may cancel while still pending). The partial unique index
 * guarantees at most ONE open (pending|processing) request per user, which is
 * what makes the create call idempotent.
 */
export const accountDeletionRequests = pgTable(
  "account_deletion_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Account owner (users row) whose account the request covers. */
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    /** pending | processing | completed | cancelled */
    status: varchar("status", { length: 16 }).default("pending").notNull(),
    /** Request coverage. "account" = whole account + owned learner profiles. */
    scope: varchar("scope", { length: 16 }).default("account").notNull(),
    /** Optional free-text reason supplied by the requester. */
    reason: text("reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    /** Operator (users row) who processed the request — null until processed. */
    processedBy: uuid("processed_by"),
    /**
     * Operator-facing context captured at request time — includes the
     * requester's learner enumeration so the erasure workflow covers the
     * full account, plus processing notes appended by operators.
     */
    notes: text("notes"),
  },
  (table) => [
    index("account_deletion_tenant_idx").on(table.tenantId),
    index("account_deletion_status_idx").on(table.status),
    // At most ONE open request per user — the idempotency anchor.
    uniqueIndex("account_deletion_open_per_user_unique")
      .on(table.userId)
      .where(sql`${table.status} in ('pending', 'processing')`),
  ],
);
