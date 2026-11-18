/**
 * Accessibility preferences: the web-local (in-process PGlite) mirror of
 * assessment-svc's `learner_accessibility_prefs` store (design handoff D4).
 *
 * My Learning Setup is the canonical place a learner changes how lessons look,
 * sound and pace. The canonical store lives in assessment-svc; on the
 * self-contained PGlite topology (local dev, this container, hermetic e2e)
 * that service is unconfigured, and without a local twin the setup surface
 * could render nothing but its retry card. This table is the twin, exactly
 * like the mission / response-method / quiz-session mirrors: one row per
 * (tenant, learner) holding the COMPLETE stored AccessibilityProfile.
 *
 * Deliberately narrow, following the webQuizSessions pattern:
 *  - `prefs` is the full merged profile as `@aivo/accessibility-contract`
 *    defines it (defaults <- stored <- patch on every write), so a partial
 *    patch never truncates the stored row.
 *  - A missing row IS "nothing stored yet" (the client applies
 *    ACCESSIBILITY_DEFAULTS) and is never materialized on read.
 *  - Nothing numeric or clinical lives here: the profile is booleans plus the
 *    AAC input method and scan timing, and the route validates against the
 *    contract's strict schema.
 */
import { integer, pgTable, jsonb, text, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const webLearnerAccessibilityPrefs = pgTable(
  "web_learner_accessibility_prefs",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** The COMPLETE AccessibilityProfile as the server now holds it. */
    prefs: jsonb("prefs").notNull().default({}),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The logical key: one profile row per learner (upsert target).
    uniqueIndex("web_learner_accessibility_prefs_key_idx").on(t.tenantId, t.learnerId),
  ],
);

export type WebLearnerAccessibilityPrefs = typeof webLearnerAccessibilityPrefs.$inferSelect;

