import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  boolean,
  numeric,
  text,
  unique,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const xpEvents = pgTable("xp_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  eventType: varchar("event_type", { length: 100 }).notNull(),
  xpAmount: integer("xp_amount").notNull(),
  /** BX04: the lesson session this award came from — the idempotency anchor
   * (partial unique index per learner/event/session, migration 0342). */
  sourceSessionId: uuid("source_session_id"),
  metadata: jsonb("metadata").default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * BX04: server-side XP policy — what an event is WORTH is a policy row
 * (platform default: tenant_id NULL; tenant rows override), never a number
 * the learner's client chose. Multipliers shape the lesson-completion award:
 * independent steps earn, supported steps participate.
 */
export const xpPolicies = pgTable(
  "xp_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    eventType: varchar("event_type", { length: 100 }).notNull(),
    baseXp: integer("base_xp").notNull(),
    independentMultiplier: numeric("independent_multiplier", { precision: 4, scale: 2 })
      .default("1")
      .notNull(),
    supportedMultiplier: numeric("supported_multiplier", { precision: 4, scale: 2 })
      .default("0")
      .notNull(),
    firstSkillBonus: integer("first_skill_bonus").default(0).notNull(),
    onGradeBonus: integer("on_grade_bonus").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("uq_xp_policies_tenant_event").on(t.tenantId, t.eventType)],
);

export const badges = pgTable(
  "badges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    badgeType: varchar("badge_type", { length: 100 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    rarity: varchar("rarity", { length: 20 }).default("common"),
    iconUrl: varchar("icon_url", { length: 500 }),
    earnedAt: timestamp("earned_at").defaultNow().notNull(),
  },
  // One badge per type per learner (migration 0344): the badge row doubles
  // as the idempotency key for the internal level events and the
  // deterministic badge rules, so writers insert with onConflictDoNothing
  // and treat the conflict as the already-awarded path.
  (t) => [uniqueIndex("badges_learner_badge_type_uidx").on(t.learnerId, t.badgeType)],
);

export const streaks = pgTable(
  "streaks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    currentStreak: integer("current_streak").default(0),
    longestStreak: integer("longest_streak").default(0),
    lastActivityDate: timestamp("last_activity_date"),
    freezesUsed: integer("freezes_used").default(0),
    streakTier: varchar("streak_tier", { length: 20 }).default("grey"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("uq_streaks_learner").on(t.learnerId)],
);

export const virtualCurrency = pgTable(
  "virtual_currency",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    coins: integer("coins").default(0).notNull(),
    gems: integer("gems").default(0).notNull(),
    totalCoinsEarned: integer("total_coins_earned").default(0).notNull(),
    totalGemsEarned: integer("total_gems_earned").default(0).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("uq_virtual_currency_learner").on(t.learnerId)],
);

export const currencyTransactions = pgTable("currency_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  currencyType: varchar("currency_type", { length: 10 }).notNull(),
  amount: integer("amount").notNull(),
  reason: varchar("reason", { length: 100 }).notNull(),
  referenceId: uuid("reference_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const avatarItems = pgTable("avatar_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  category: varchar("category", { length: 50 }).notNull(),
  rarity: varchar("rarity", { length: 20 }).default("common"),
  coinPrice: integer("coin_price").default(0),
  gemPrice: integer("gem_price").default(0),
  levelRequired: integer("level_required").default(1),
  gradeBandMin: varchar("grade_band_min", { length: 20 }),
  gradeBandMax: varchar("grade_band_max", { length: 20 }),
  imageUrl: varchar("image_url", { length: 500 }).notNull(),
  isFree: boolean("is_free").default(false),
  isDefault: boolean("is_default").default(false),
  metadata: jsonb("metadata").default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const avatarInventory = pgTable(
  "avatar_inventory",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    itemId: uuid("item_id")
      .references(() => avatarItems.id)
      .notNull(),
    equipped: boolean("equipped").default(false),
    acquisitionSource: text("acquisition_source"),
    acquisitionCompletionId: uuid("acquisition_completion_id"),
    purchasedAt: timestamp("purchased_at").defaultNow().notNull(),
  },
  (t) => [unique("uq_avatar_inventory_learner_item").on(t.learnerId, t.itemId)],
);

export const learnerRecognitionGrants = pgTable("learner_recognition_grants", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  learnerId: uuid("learner_id").references(() => learners.id).notNull(),
  completionId: uuid("completion_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  catalogVersion: text("catalog_version").notNull(),
  effortStars: integer("effort_stars").notNull(),
  xpEventId: uuid("xp_event_id").references(() => xpEvents.id),
  earnedCardIds: text("earned_card_ids").array().default(sql`'{}'::text[]`).notNull(),
  avatarUnlockIds: text("avatar_unlock_ids").array().default(sql`'{}'::text[]`).notNull(),
  evidenceOutcome: text("evidence_outcome"),
  objectiveId: text("objective_id"),
  policyVersion: text("policy_version"),
  retractedAt: timestamp("retracted_at", { withTimezone: true }),
  retractionReason: text("retraction_reason"),
  grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique("uq_recognition_grants_completion").on(t.tenantId, t.learnerId, t.completionId),
  check("recognition_effort_stars_range", sql`${t.effortStars} BETWEEN 0 AND 3`),
]);

export const learnerKnowledgeCards = pgTable("learner_knowledge_cards", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  learnerId: uuid("learner_id").references(() => learners.id).notNull(),
  cardId: text("card_id").notNull(),
  catalogVersion: text("catalog_version").notNull(),
  completionId: uuid("completion_id").notNull(),
  skillId: text("skill_id").notNull(),
  earnedAt: timestamp("earned_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [unique("uq_knowledge_cards_learner_card").on(t.learnerId, t.cardId)]);

export const learnerRecognitionStamps = pgTable("learner_recognition_stamps", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  learnerId: uuid("learner_id").references(() => learners.id).notNull(),
  completionId: uuid("completion_id").notNull(),
  senderUserId: uuid("sender_user_id").references(() => users.id).notNull(),
  senderRole: text("sender_role").notNull(),
  preset: text("preset").notNull(),
  commandId: uuid("command_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique("uq_recognition_stamps_sender_completion").on(t.completionId, t.senderUserId),
  unique("uq_recognition_stamps_sender_command").on(t.senderUserId, t.commandId),
  check("recognition_stamp_sender_role", sql`${t.senderRole} IN ('family', 'teacher')`),
  check("recognition_stamp_preset", sql`${t.preset} IN ('kept-going', 'used-a-strategy', 'great-effort', 'finished-practice')`),
]);

export const quests = pgTable(
  "quests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    worldKey: varchar("world_key", { length: 50 }).notNull(),
    chapterNumber: integer("chapter_number").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    narrativeIntro: text("narrative_intro"),
    narrativeOutro: text("narrative_outro"),
    subject: varchar("subject", { length: 100 }).notNull(),
    /** BX04: the tutor whose lessons advance this chapter (null = unbound). */
    tutorSlug: varchar("tutor_slug", { length: 50 }),
    /** BX04: skill-graph ids whose lesson.completed evidence advances this
     * chapter. Non-empty = the chapter completes ONLY from lesson evidence,
     * never from the client's quest-complete POST. */
    graphSkillIds: jsonb("graph_skill_ids").$type<string[]>().default([]).notNull(),
    xpReward: integer("xp_reward").default(50),
    coinReward: integer("coin_reward").default(10),
    bossAssessment: jsonb("boss_assessment").default({}),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("uq_quests_world_chapter").on(t.worldKey, t.chapterNumber)],
);

export const questProgress = pgTable("quest_progress", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  questId: uuid("quest_id")
    .references(() => quests.id)
    .notNull(),
  status: varchar("status", { length: 20 }).default("LOCKED").notNull(),
  score: integer("score").default(0),
  completedAt: timestamp("completed_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const challenges = pgTable("challenges", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id),
  challengeType: varchar("challenge_type", { length: 30 }).notNull(),
  subject: varchar("subject", { length: 100 }),
  title: varchar("title", { length: 255 }).notNull(),
  inviteCode: varchar("invite_code", { length: 8 }),
  status: varchar("status", { length: 20 }).default("WAITING").notNull(),
  maxParticipants: integer("max_participants").default(2),
  questionBank: jsonb("question_bank").default([]),
  settings: jsonb("settings").default({}),
  createdBy: uuid("created_by").references(() => learners.id),
  startsAt: timestamp("starts_at"),
  endsAt: timestamp("ends_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const challengeParticipants = pgTable("challenge_participants", {
  id: uuid("id").defaultRandom().primaryKey(),
  challengeId: uuid("challenge_id")
    .references(() => challenges.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  score: integer("score").default(0),
  answersCorrect: integer("answers_correct").default(0),
  answersTotal: integer("answers_total").default(0),
  completedAt: timestamp("completed_at"),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
});

export const leaderboardEntries = pgTable(
  "leaderboard_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    scope: varchar("scope", { length: 20 }).notNull(),
    scopeId: varchar("scope_id", { length: 100 }),
    totalXp: integer("total_xp").default(0).notNull(),
    level: integer("level").default(1).notNull(),
    rank: integer("rank"),
    weeklyXp: integer("weekly_xp").default(0),
    monthlyXp: integer("monthly_xp").default(0),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("uq_leaderboard_learner_scope").on(t.learnerId, t.scope, t.scopeId),
    // The plain unique above keeps NULLs distinct, so the global rows
    // (scope_id IS NULL) never conflicted and every award inserted a fresh
    // row. This partial index (migration 0344) is the conflict target the
    // global upsert names so one row per (learner, scope) accumulates.
    uniqueIndex("leaderboard_learner_scope_null_uidx")
      .on(t.learnerId, t.scope)
      .where(sql`${t.scopeId} IS NULL`),
  ],
);

export const siblingLinks = pgTable("sibling_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerAId: uuid("learner_a_id")
    .references(() => learners.id)
    .notNull(),
  learnerBId: uuid("learner_b_id")
    .references(() => learners.id)
    .notNull(),
  familyLeaderboard: boolean("family_leaderboard").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const selCheckins = pgTable("sel_checkins", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  emotion: varchar("emotion", { length: 50 }).notNull(),
  intensity: integer("intensity").default(3),
  notes: text("notes"),
  xpAwarded: integer("xp_awarded").default(5),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const breakActivities = pgTable("break_activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  activityType: varchar("activity_type", { length: 50 }).notNull(),
  durationSeconds: integer("duration_seconds").default(0),
  trigger: varchar("trigger", { length: 50 }),
  xpAwarded: integer("xp_awarded").default(5),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const lessonPlans = pgTable("lesson_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id),
  teacherUserId: uuid("teacher_user_id")
    .references(() => users.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  gradeLevel: varchar("grade_level", { length: 20 }),
  content: jsonb("content").default({}),
  accommodations: jsonb("accommodations").default([]),
  activities: jsonb("activities").default([]),
  formativeAssessments: jsonb("formative_assessments").default([]),
  status: varchar("status", { length: 20 }).default("DRAFT"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
