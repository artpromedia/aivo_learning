/**
 * Provider contributions to an IEP (migration 0391, client contract C1).
 *
 * A contribution is a provider's own input record — never plan content. It
 * moves draft → submitted → incorporated | declined; only a person on the
 * team decides the last step, and nothing is copied into a goal for them.
 * iep-svc is the sole writer.
 */
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const SPED_PROVIDER_CONTRIBUTION_KINDS = ["present_levels", "goal_input", "service_recommendation", "progress_note"] as const;
export const SPED_PROVIDER_CONTRIBUTION_STATES = ["draft", "submitted", "incorporated", "declined"] as const;

export const spedProviderContributions = pgTable(
  "sped_provider_contributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id").notNull(),
    schoolId: uuid("school_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    planId: uuid("plan_id"),
    versionId: uuid("version_id"),
    /** The `role_task_requests` row this answers, when it answers one. */
    taskRequestId: uuid("task_request_id"),
    contributorPersonId: uuid("contributor_person_id").notNull(),
    /** The IEP relationship the contributor held when they wrote it. */
    contributorRelationship: varchar("contributor_relationship", { length: 30 }).notNull(),
    kind: varchar("kind", { length: 30 }).notNull(),
    body: text("body").notNull(),
    /** Ids of evidence the provider cites — never the evidence itself. */
    evidenceRefs: jsonb("evidence_refs").notNull().default([]),
    state: varchar("state", { length: 20 }).notNull().default("draft"),
    version: integer("version").notNull().default(1),
    clientRequestId: varchar("client_request_id", { length: 100 }).notNull(),
    submitClientRequestId: varchar("submit_client_request_id", { length: 100 }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sped_provider_contributions_client_uq").on(t.tenantId, t.contributorPersonId, t.clientRequestId),
    index("sped_provider_contributions_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
    index("sped_provider_contributions_task_idx").on(t.tenantId, t.taskRequestId),
  ],
);

export type SpedProviderContributionRow = typeof spedProviderContributions.$inferSelect;
