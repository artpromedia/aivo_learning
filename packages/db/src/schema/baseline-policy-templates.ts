/**
 * District/school baseline requirement policy templates (ADR 0014).
 *
 * Organizations author VERSIONED templates of baseline requirements
 * ("every learner in this programme needs a speech-therapist assessment
 * before baseline"). Activating a template stamps district-sourced rows
 * into in-scope learners' requirement sets (new set version per learner —
 * learner sets stay the single enforcement surface; templates are the
 * authoring surface). Parents can never waive or remove district-sourced
 * rows; exception paths go through the org owner recorded in `escalation`.
 *
 * Same lifecycle rules as learner requirement sets: ACTIVE templates are
 * immutable — edits create version+1 with `supersedes_id` lineage; applied
 * learner sets keep pointing at the template version that stamped them
 * (`source_scope_id` = template id), so history stays replayable.
 *
 * Mirrors migration 0189_baseline_policy_templates.sql.
 */
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const BASELINE_TEMPLATE_SCOPES = ["district", "school", "programme"] as const;

export const baselinePolicyTemplates = pgTable(
  "baseline_policy_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** BASELINE_TEMPLATE_SCOPES member. */
    scope: varchar("scope", { length: 16 }).notNull().default("district"),
    /** School / programme identifier the template targets (null = whole tenant). */
    scopeRef: varchar("scope_ref", { length: 120 }),
    name: varchar("name", { length: 160 }).notNull(),
    version: integer("version").notNull().default(1),
    /** draft | active | superseded | archived — ACTIVE is immutable. */
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    /**
     * Requirement specs stamped into learner sets:
     * [{ evidenceType, relationshipRole, requirementScope, discipline?,
     *    subject?, required, dueDays?, waiverAllowed }]
     */
    rules: jsonb("rules").notNull().default([]),
    /** Who may waive template rows (org roles), if anyone. */
    waiverRules: jsonb("waiver_rules").notNull().default({}),
    dueDefaults: jsonb("due_defaults").notNull().default({}),
    /** Escalation owner shown to parents ("Blocked by {org} policy — contact {owner}"). */
    escalation: jsonb("escalation").notNull().default({}),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id),
    activatedBy: uuid("activated_by").references(() => users.id),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    supersedesId: uuid("supersedes_id"),
    /** sha256:<hex> over the canonical serialization of scope + rules. */
    policyHash: varchar("policy_hash", { length: 80 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("baseline_policy_templates_name_version_uq").on(
      t.tenantId,
      t.scope,
      t.name,
      t.version,
    ),
    // One ACTIVE version per (tenant, scope, name).
    uniqueIndex("baseline_policy_templates_active_uq")
      .on(t.tenantId, t.scope, t.name)
      .where(sql`status = 'active'`),
    index("baseline_policy_templates_tenant_idx").on(t.tenantId, t.status),
  ],
);

export type BaselinePolicyTemplateRow = typeof baselinePolicyTemplates.$inferSelect;
