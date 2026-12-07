/**
 * Whole-learner (health & SEL) district policy — migration 0384.
 *
 * Three tables behind `docs/redesign/whole-learner-district-policy.md`:
 *
 *   whole_learner_policy_packs       PLATFORM-scoped reviewed legal packs (no
 *                                    tenant): one row per (jurisdiction, layer,
 *                                    version) with the §3 topic rules as data.
 *                                    draft → legal_review → approved →
 *                                    scheduled → active, or rolled_back /
 *                                    retired. The platform never ships a pack
 *                                    active: a named reviewer approves it.
 *   district_whole_learner_policies  one immutable row per district policy
 *                                    VERSION: proposed → active → superseded |
 *                                    revoked, or proposed → rejected. A
 *                                    different user approves than proposed
 *                                    (two-person rule); one person may revoke.
 *   learner_whole_learner_exclusions IEP/504-team decisions that exclude a
 *                                    topic for one learner. Read by the
 *                                    resolver; no writer in this wave.
 *
 * The district's jurisdiction lives on `district_settings` (./district.ts).
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF.
 */
import { pgTable, uuid, varchar, timestamp, jsonb, text, integer, boolean, date, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import type {
  WholeLearnerCrisisProtocol,
  WholeLearnerPackLegalReview,
  WholeLearnerTopicChoice,
  WholeLearnerTopicFloor,
  WholeLearnerTopicRule,
} from "../whole-learner-policy/vocab.js";

/** The approver's attestation as stored on a version. */
export interface WholeLearnerPolicyAttestation {
  text: string;
  version: string;
  acceptedAt: string;
}

export const WHOLE_LEARNER_EXCLUSION_SOURCES = ["iep_team", "504_team"] as const;
export type WholeLearnerExclusionSource = (typeof WHOLE_LEARNER_EXCLUSION_SOURCES)[number];

export const wholeLearnerPolicyPacks = pgTable(
  "whole_learner_policy_packs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: varchar("domain", { length: 32 }).notNull().default("whole_learner"),
    /** "US" (national layer) or "US-CA" (ISO 3166-2 subdivision layer). */
    jurisdiction: varchar("jurisdiction", { length: 16 }).notNull(),
    /** federal_baseline | state_required */
    layer: varchar("layer", { length: 30 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    /** draft | legal_review | approved | scheduled | active | rolled_back | retired */
    state: varchar("state", { length: 20 }).notNull().default("draft"),
    /** The statutes the pack encodes, e.g. "U.S. federal statutes (counsel to verify)". */
    sourceAuthority: text("source_authority").notNull(),
    /** WholeLearnerTopicRule[] — design §3 verbatim. */
    rules: jsonb("rules").$type<WholeLearnerTopicRule[]>().notNull().default([]),
    legalReview: jsonb("legal_review").$type<WholeLearnerPackLegalReview>(),
    effectiveStart: date("effective_start"),
    effectiveEnd: date("effective_end"),
    importedBy: uuid("imported_by"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    activatedBy: uuid("activated_by"),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    rollbackReason: text("rollback_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_whole_learner_policy_packs_version").on(t.domain, t.jurisdiction, t.layer, t.version),
    uniqueIndex("uniq_whole_learner_policy_packs_active").on(t.domain, t.jurisdiction, t.layer).where(sql`"state" = 'active'`),
    index("idx_whole_learner_policy_packs_jurisdiction").on(t.jurisdiction, t.state),
  ],
);

export type WholeLearnerPolicyPackRow = typeof wholeLearnerPolicyPacks.$inferSelect;

export const districtWholeLearnerPolicies = pgTable(
  "district_whole_learner_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** 1, 2, 3 … per tenant; never reused. */
    version: integer("version").notNull(),
    /** proposed | active | superseded | revoked | rejected */
    state: varchar("state", { length: 16 }).notNull(),
    jurisdictionCountry: varchar("jurisdiction_country", { length: 2 }).notNull(),
    jurisdictionSubdivision: varchar("jurisdiction_subdivision", { length: 8 }),
    /** Ids of the active pack rows the floor was computed from. */
    packIds: jsonb("pack_ids").$type<string[]>().notNull().default([]),
    /** The resolved floors (with citations) at proposal time — the audit export's citations. */
    floorSnapshot: jsonb("floor_snapshot").$type<WholeLearnerTopicFloor[]>().notNull().default([]),
    /** WholeLearnerTopicChoice[] — one per sensitive topic. */
    topics: jsonb("topics").$type<WholeLearnerTopicChoice[]>().notNull().default([]),
    crisisProtocol: jsonb("crisis_protocol").$type<WholeLearnerCrisisProtocol>(),
    boardPolicyRef: text("board_policy_ref").notNull(),
    titleIvFunded: boolean("title_iv_funded").notNull().default(false),
    dpiaOnFile: boolean("dpia_on_file").notNull().default(false),
    attestation: jsonb("attestation").$type<WholeLearnerPolicyAttestation>().notNull(),
    proposedBy: uuid("proposed_by").notNull(),
    proposedByName: varchar("proposed_by_name", { length: 255 }),
    proposedAt: timestamp("proposed_at", { withTimezone: true }).defaultNow().notNull(),
    decidedBy: uuid("decided_by"),
    /** The approver's typed name (their attestation). */
    decidedByName: varchar("decided_by_name", { length: 255 }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** approve | reject */
    decision: varchar("decision", { length: 8 }),
    rejectionReason: text("rejection_reason"),
    /** Activation is immediate at approval. */
    effectiveFrom: timestamp("effective_from", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by"),
    /** Null until the parent-notice pipeline ships; opt-out topics stay withheld until set. */
    noticeDispatchedAt: timestamp("notice_dispatched_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_district_whole_learner_policies_version").on(t.tenantId, t.version),
    uniqueIndex("uniq_district_whole_learner_policies_proposed").on(t.tenantId).where(sql`"state" = 'proposed'`),
    uniqueIndex("uniq_district_whole_learner_policies_active").on(t.tenantId).where(sql`"state" = 'active'`),
    index("idx_district_whole_learner_policies_tenant_state").on(t.tenantId, t.state),
  ],
);

export type DistrictWholeLearnerPolicyRow = typeof districtWholeLearnerPolicies.$inferSelect;

export const learnerWholeLearnerExclusions = pgTable(
  "learner_whole_learner_exclusions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /**
     * A whole-learner topic (WHOLE_LEARNER_TOPICS) or a D16 content topic
     * (CONTENT_TOPICS in @aivo/aivo-intelligence-contracts); the database
     * refuses anything else (DB-14, 0485).
     */
    topic: varchar("topic", { length: 48 }).notNull(),
    /** parent | iep_team | 504_team (CONTENT_EXCLUSION_SOURCES; parent added by DB-14, 0485) */
    source: varchar("source", { length: 16 }).notNull(),
    /** The plan / meeting the decision came from (a reference, never the plan's content). */
    planRef: text("plan_ref"),
    setBy: uuid("set_by"),
    setAt: timestamp("set_at", { withTimezone: true }).defaultNow().notNull(),
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
    clearedBy: uuid("cleared_by"),
  },
  (t) => [
    uniqueIndex("uniq_learner_whole_learner_exclusions_open").on(t.learnerId, t.topic).where(sql`"cleared_at" IS NULL`),
    index("idx_learner_whole_learner_exclusions_learner").on(t.tenantId, t.learnerId),
  ],
);

export type LearnerWholeLearnerExclusionRow = typeof learnerWholeLearnerExclusions.$inferSelect;
