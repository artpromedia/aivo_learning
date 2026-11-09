import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const curriculumUploads = pgTable(
  "curriculum_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    uploaderRole: varchar("uploader_role", { length: 32 }).notNull(),
    subject: varchar("subject", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }),
    sourceType: varchar("source_type", { length: 16 }).notNull(),
    fileName: varchar("file_name", { length: 255 }),
    mimeType: varchar("mime_type", { length: 100 }),
    rawText: text("raw_text"),
    parsedFocus: jsonb("parsed_focus").default({}),
    weekStart: timestamp("week_start", { withTimezone: true }),
    weekEnd: timestamp("week_end", { withTimezone: true }),
    status: varchar("status", { length: 24 }).notNull().default("PROCESSING"),
    notes: text("notes"),
    classGroupId: uuid("class_group_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_uploads_learner_id_idx").on(t.learnerId),
    index("curriculum_uploads_subject_idx").on(t.subject),
    index("curriculum_uploads_status_idx").on(t.status),
    index("curriculum_uploads_class_group_idx").on(t.classGroupId),
  ],
);

export const curriculumUploadsRelations = relations(curriculumUploads, ({ one }) => ({
  learner: one(learners, {
    fields: [curriculumUploads.learnerId],
    references: [learners.id],
  }),
  uploader: one(users, {
    fields: [curriculumUploads.uploadedBy],
    references: [users.id],
  }),
}));

// ── Curriculum catalogue (authoring/CMS write path, Sprint 4) ───────────
// Durable persistence for curriculum-svc when CURRICULUM_PERSISTENCE=postgres.
// Mirrors migration 0067_curriculum_catalogue.sql. See ADR 0040.

export const curriculumFrameworks = pgTable("curriculum_frameworks", {
  country: varchar("country", { length: 8 }).primaryKey(),
  framework: varchar("framework", { length: 256 }).notNull(),
  standardsCode: varchar("standards_code", { length: 64 }).notNull(),
  gradeBandScheme: varchar("grade_band_scheme", { length: 64 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const curriculumJurisdictions = pgTable(
  "curriculum_jurisdictions",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    name: varchar("name", { length: 256 }).notNull(),
    state: varchar("state", { length: 64 }).notNull().default(""),
    country: varchar("country", { length: 8 }).notNull().default("US"),
    region: varchar("region", { length: 128 }),
    zipCodes: jsonb("zip_codes").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_jurisdictions_country_region_idx").on(t.country, t.region)],
);

export const curriculumSkills = pgTable(
  "curriculum_skills",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    subject: varchar("subject", { length: 64 }).notNull(),
    gradeBand: varchar("grade_band", { length: 32 }).notNull(),
    label: text("label").notNull().default(""),
    summary: text("summary").notNull().default(""),
    source: text("source").notNull().default(""),
    // GL-A4-5: SPDX-style license id; NULL = unspecified.
    license: varchar("license", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_skills_subject_grade_idx").on(t.subject, t.gradeBand)],
);

export const curriculumSkillPrereqs = pgTable(
  "curriculum_skill_prereqs",
  {
    skillId: varchar("skill_id", { length: 128 })
      .notNull()
      .references(() => curriculumSkills.id, { onDelete: "cascade" }),
    prereqSkillId: varchar("prereq_skill_id", { length: 128 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.skillId, t.prereqSkillId] })],
);

export const curriculumContentPacks = pgTable(
  "curriculum_content_packs",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    title: varchar("title", { length: 256 }).notNull(),
    subject: varchar("subject", { length: 64 }).notNull(),
    gradeBand: varchar("grade_band", { length: 32 }).notNull(),
    frameworkCode: varchar("framework_code", { length: 64 }).notNull().default(""),
    districtIds: jsonb("district_ids").notNull().default([]),
    skillIds: jsonb("skill_ids").notNull().default([]),
    // GL-A4-5: authoring lifecycle (draft|in_review|approved|retired). Only
    // `approved` packs are served; legacy rows default to approved.
    lifecycleStatus: varchar("lifecycle_status", { length: 16 }).notNull().default("approved"),
    // SPDX-style license id; NULL = unspecified (never a fabricated license).
    license: varchar("license", { length: 64 }),
    // Tombstone — retire replaces hard delete: row preserved, not served.
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    retiredBy: varchar("retired_by", { length: 128 }),
    // CC-12 (migration 0251): the exact authority EDITION this pack's
    // standards were taken from (`curriculum_authority_versions.version_id`,
    // FK enforced in SQL). NULL = unattributed — coverage never guesses an
    // edition from the framework code.
    authorityVersionId: varchar("authority_version_id", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_content_packs_subject_grade_idx").on(t.subject, t.gradeBand)],
);

/**
 * School / class / learner curriculum overlays (GL-A4-6). One row per
 * (pack, scope) binding; resolution is narrowest-wins
 * (learner > class > school > district > aivo_global). An overlay never
 * mutates the pack — removing the binding restores the next-broadest scope.
 */
export const curriculumPackOverlays = pgTable(
  "curriculum_pack_overlays",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packId: varchar("pack_id", { length: 128 })
      .notNull()
      .references(() => curriculumContentPacks.id, { onDelete: "cascade" }),
    /** school | class | learner. */
    scopeType: varchar("scope_type", { length: 16 }).notNull(),
    scopeId: varchar("scope_id", { length: 128 }).notNull(),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("curriculum_pack_overlay_unique").on(t.packId, t.scopeType, t.scopeId),
    index("curriculum_pack_overlays_scope_idx").on(t.scopeType, t.scopeId),
  ],
);

/**
 * Misconception model (GL-A4-4). The specific WRONG understandings that
 * block a skill ("multiplying always makes bigger"), with observable
 * indicators so a scorer can RECOGNIZE one rather than guess. Nothing here
 * asserts a learner holds a misconception — only what one looks like.
 */
export const curriculumMisconceptions = pgTable(
  "curriculum_misconceptions",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    subject: varchar("subject", { length: 64 }).notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    /** Observable signals: typical incorrect answers / error patterns. */
    indicators: jsonb("indicators").notNull().default([]),
    source: text("source").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_misconceptions_subject_idx").on(t.subject)],
);

/** Which skills a misconception obstructs. */
export const curriculumSkillMisconceptions = pgTable(
  "curriculum_skill_misconceptions",
  {
    skillId: varchar("skill_id", { length: 128 })
      .notNull()
      .references(() => curriculumSkills.id, { onDelete: "cascade" }),
    misconceptionId: varchar("misconception_id", { length: 128 })
      .notNull()
      .references(() => curriculumMisconceptions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.skillId, t.misconceptionId] })],
);
