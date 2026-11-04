/**
 * SEC-4 — district policy for sensitive whole-learner (P8 health & SEL)
 * content (migration 0382).
 *
 *   whole_learner_policy_packs        platform-reviewed legal floors per
 *                                     jurisdiction (country + optional
 *                                     ISO 3166-2 subdivision). A district
 *                                     policy can only tighten an ACTIVE pack.
 *   district_whole_learner_policies   one immutable row per district policy
 *                                     version: proposed → active →
 *                                     superseded | revoked, or rejected.
 *                                     A proposal is the pending change
 *                                     request (proposer, value, reason); a
 *                                     DIFFERENT district admin approves it
 *                                     with their own step-up before anything
 *                                     is written to district settings.
 *
 * The tenant's jurisdiction lives on `tenants.jurisdiction_country` /
 * `tenants.jurisdiction_subdivision` (platform-set, never by the district).
 */
import { pgTable, uuid, varchar, timestamp, jsonb, text, integer, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const WHOLE_LEARNER_PACK_STATES = [
  "draft",
  "legal_review",
  "approved",
  "scheduled",
  "active",
  "rolled_back",
  "retired",
] as const;
export type WholeLearnerPackState = (typeof WHOLE_LEARNER_PACK_STATES)[number];

export const DISTRICT_WHOLE_LEARNER_POLICY_STATES = ["proposed", "active", "superseded", "revoked", "rejected"] as const;
export type DistrictWholeLearnerPolicyState = (typeof DISTRICT_WHOLE_LEARNER_POLICY_STATES)[number];

export const wholeLearnerPolicyPacks = pgTable(
  "whole_learner_policy_packs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** ISO 3166-1 alpha-2, upper case. */
    country: varchar("country", { length: 2 }).notNull(),
    /** ISO 3166-2 subdivision code (e.g. "US-CA"), or null for a national pack. */
    subdivision: varchar("subdivision", { length: 6 }),
    label: varchar("label", { length: 120 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    state: varchar("state", { length: 20 }).default("draft").notNull(),
    /** Per-topic legal floor with citations (WholeLearnerTopicFloorWire[] plus `dpiaRequired`). */
    floors: jsonb("floors").default([]).notNull(),
    reviewedBy: varchar("reviewed_by", { length: 255 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_whole_learner_policy_packs_version").on(t.country, t.subdivision, t.version),
    index("idx_whole_learner_policy_packs_jurisdiction").on(t.country, t.subdivision, t.state),
  ],
);

export const districtWholeLearnerPolicies = pgTable(
  "district_whole_learner_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Monotonic per tenant, starting at 1. */
    version: integer("version").notNull(),
    state: varchar("state", { length: 16 }).default("proposed").notNull(),
    packId: uuid("pack_id").references(() => wholeLearnerPolicyPacks.id),
    /** WholeLearnerTopicChoiceWire[] — the proposed value. */
    topics: jsonb("topics").default([]).notNull(),
    crisisProtocol: jsonb("crisis_protocol"),
    boardPolicyRef: text("board_policy_ref"),
    titleIvFunded: boolean("title_iv_funded").default(false).notNull(),
    dpiaOnFile: boolean("dpia_on_file").default(false).notNull(),
    attested: boolean("attested").default(false).notNull(),
    /** Proposer's free-text reason for the change (optional). */
    reason: text("reason"),
    /**
     * Set on activation: topic → id of the policy version whose terms the
     * topic's parent consent binds to. A topic whose terms did not change
     * keeps the previous binding (older consents stay valid); a changed or
     * newly enabled topic binds to this version (older consents lapse).
     */
    topicBindings: jsonb("topic_bindings").default({}).notNull(),
    proposedBy: uuid("proposed_by")
      .references(() => users.id)
      .notNull(),
    proposedByName: varchar("proposed_by_name", { length: 255 }),
    proposedAt: timestamp("proposed_at", { withTimezone: true }).defaultNow().notNull(),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedByName: varchar("decided_by_name", { length: 255 }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionReason: text("decision_reason"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }),
    /** When the version stopped being active (superseded / revoked). */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedBy: uuid("ended_by").references(() => users.id),
  },
  (t) => [
    uniqueIndex("uniq_district_whole_learner_policies_version").on(t.tenantId, t.version),
    // At most one pending proposal and one active version per district.
    uniqueIndex("uniq_district_whole_learner_policies_proposed")
      .on(t.tenantId)
      .where(sql`${t.state} = 'proposed'`),
    uniqueIndex("uniq_district_whole_learner_policies_active")
      .on(t.tenantId)
      .where(sql`${t.state} = 'active'`),
    index("idx_district_whole_learner_policies_tenant").on(t.tenantId, t.version),
  ],
);
