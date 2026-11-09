/**
 * Web-owned standards / skill-graph persistence tables (Sprint 8 remainder).
 *
 * Platform-global curriculum-standards reference + skill-graph metadata:
 * standards frameworks + documents + standards + domains, skill prerequisites
 * + versions, curriculum maps, lesson-objective templates, assessment
 * blueprints, and the curriculum-import job log.
 *
 * Boundary (ADR 0015): per-learner curriculum uploads + term syllabi are owned
 * by tutor-svc (the `curriculum_uploads` table; live path gated by
 * isLiveCurriculum()/INTERNAL_SERVICE_TOKEN) and read/written over REST — they
 * are NOT web_* migration targets and keep their in-memory dev mock.
 *
 * RLS: NOT applied — platform-global reference data, like web_policy_versions /
 * web_subprocessors.
 *
 * Conventions match web-domain.ts: TEXT ids, full object in `data` JSONB.
 * (Tables are spelled out explicitly — not via a helper — so the schema-drift
 * scanner can see each `pgTable("web_…")` string literal.)
 */
import { pgTable, text, jsonb } from "drizzle-orm/pg-core";

export const webStandardsFrameworks = pgTable("web_standards_frameworks", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webStandardDocuments = pgTable("web_standard_documents", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webStandards = pgTable("web_standards", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webDomains = pgTable("web_domains", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webSkillPrerequisites = pgTable("web_skill_prerequisites", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webSkillVersions = pgTable("web_skill_versions", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webCurriculumMaps = pgTable("web_curriculum_maps", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webLessonObjectiveTemplates = pgTable("web_lesson_objective_templates", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webAssessmentBlueprints = pgTable("web_assessment_blueprints", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

export const webCurriculumImportJobs = pgTable("web_curriculum_import_jobs", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});

/**
 * RETIRED (production-readiness sweep, 2026-07). Do not add readers.
 *
 * This was a second, competing baseline-item source: grown daily by a
 * `baseline-bank-generator` CronJob that called ai-svc `/api/ai/generate-baseline`
 * and UPSERTed the raw LLM output straight into this table. It was retired for
 * three independent reasons:
 *
 *   1. It never worked. The CronJob (infra/k8s/baseline-bank-cron.yaml, now
 *      deleted) mounted its script from a ConfigMap built out of
 *      `scripts/generate-baseline-bank-db.mjs` — a file that has never existed
 *      on main. It also pinned the mutable tag `assessment-svc:latest`.
 *   2. Nothing read it. The described web-v2 `createBaseline` consumer does not
 *      exist; a repo-wide search finds no read of this table.
 *   3. It was unsafe by design. Serving these rows would have put unreviewed,
 *      uncalibrated, LLM-generated questions in front of children with no
 *      human content review, answer-key validation, safety/accessibility check
 *      or version freeze.
 *
 * The canonical, reviewed bank is packages/item-bank (imported by
 * packages/db/scripts/import-assessment-bank.ts, served by assessment-svc's
 * baseline-bank-provider). AI-generated items may only enter an authoring/review
 * queue — never a serving table. See
 * docs/adr/0012-brain-clone-canonical-ownership.md §"Retired duplicate paths".
 *
 * The table itself is kept (empty, unread) rather than dropped so the migration
 * journal stays linear; a later migration may drop it once confirmed empty in
 * every environment.
 */
export const webBaselineBank = pgTable("web_baseline_bank", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
});
