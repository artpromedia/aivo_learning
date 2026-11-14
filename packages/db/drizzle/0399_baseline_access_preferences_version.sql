-- Baseline access preferences with optimistic concurrency (audit B14).
-- Owner: assessment-svc (routes/baseline-access-modes.ts writes;
-- routes/accessibility-preferences.ts bumps the same version on its own
-- writes); apps/web + apps/mobile baseline access check (read).
--
-- learner_accessibility_prefs is the learner's one accessibility row. It
-- gains:
--
-- 1. version — a monotonically increasing integer every writer bumps. The
--    baseline access-preferences PUT requires the caller to echo the version
--    it read (If-Match / expectedVersion); a mismatch is 409 stale_version
--    with the current version, never a silent overwrite of a choice another
--    device or an adult made meanwhile.
--
-- 2. baseline_response_mode / baseline_read_aloud — the learner's pre-run
--    access check (how they answer: touch | keyboard | speech | partner | aac;
--    read-aloud: always | onRequest | off). PRESENTATION ONLY (ADR 0009
--    Rule A): these steer how an item is offered and are recorded as run
--    provenance; they never move theta or scores.
--
-- 3. baseline_access_updated_by / baseline_access_updated_at — who last
--    changed the baseline access choice and when (every write is also an
--    audit_events row).
--
-- Existing rows start at version 1 with no baseline choice recorded, which
-- the access-modes route reports as `preferences: null` (not a default
-- pretending to be a choice).
ALTER TABLE "learner_accessibility_prefs"
  ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "baseline_response_mode" varchar(20),
  ADD COLUMN IF NOT EXISTS "baseline_read_aloud" varchar(20),
  ADD COLUMN IF NOT EXISTS "baseline_access_updated_by" uuid,
  ADD COLUMN IF NOT EXISTS "baseline_access_updated_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_baseline_response_mode";
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  ADD CONSTRAINT "ck_learner_accessibility_prefs_baseline_response_mode"
  CHECK ("baseline_response_mode" IS NULL OR "baseline_response_mode" IN ('touch', 'keyboard', 'speech', 'partner', 'aac'));
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_baseline_read_aloud";
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  ADD CONSTRAINT "ck_learner_accessibility_prefs_baseline_read_aloud"
  CHECK ("baseline_read_aloud" IS NULL OR "baseline_read_aloud" IN ('always', 'onRequest', 'off'));
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_version_positive";
--> statement-breakpoint
ALTER TABLE "learner_accessibility_prefs"
  ADD CONSTRAINT "ck_learner_accessibility_prefs_version_positive" CHECK ("version" >= 1);
