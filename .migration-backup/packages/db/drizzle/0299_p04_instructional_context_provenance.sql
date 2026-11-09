-- P04 (four-area Discovery, implementation contract §2.5) — the instructional
-- context provenance the tutor-chat, homework and lesson paths consume, so a
-- turn or a cached lesson can prove which per-subject context it used.
--
-- Additive and nullable: every existing row keeps NULL, which means
-- "unrecorded (legacy)". Nothing is backfilled — a fingerprint or a context
-- inferred after the fact would be fabricated (contract §1.6); readers treat a
-- NULL as "no instructional context".
--
--   generated_lesson_scripts.reading_demand
--       the reading-demand band the cached cell was written for. The lesson
--       cache is CROSS-LEARNER by design, so a cell generated at reading demand
--       7 must not be re-served to a learner whose reading access is 3 at the
--       same delivery band. Adding it to the cache key makes a differing
--       reading demand MISS the cache and regenerate honestly; legacy rows
--       (NULL) never match a cell that carries a demand.
--
--   homework_assignments.profile_revision_id
--       the governing revision the adaptation was produced under.
--   homework_assignments.instructional_context
--       the resolved SubjectInstructionalContext (closed-key jsonb, 0264 style
--       — no arbitrary keys) the adaptation was produced under, so a later
--       homework session can tell whether it is still current.
--   homework_assignments.instructional_context_fingerprint
--       that context's fingerprint (sha256:<hex>), the cheap staleness check.
--   tutor_sessions.instructional_context_fingerprint
--   homework_sessions.instructional_context_fingerprint
--       the context fingerprint stamped at session start; a later turn
--       re-resolves and compares to detect a mid-session profile change.
--
-- No ai_routing_receipts migration: the P04 provenance merges into the existing
-- unconstrained `gates` jsonb (attach_instructional_context), like grounding.

ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "reading_demand" text;
--> statement-breakpoint
DROP INDEX IF EXISTS "generated_lesson_scripts_cache_key_idx";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generated_lesson_scripts_cache_key_idx" ON "generated_lesson_scripts" (
  "tutor_slug",
  "skill_code",
  "grade_target",
  "delivery_level",
  "reading_demand",
  "access_plan_class",
  "locale",
  "prompt_version",
  "model_policy_version",
  "status"
);
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "instructional_context" jsonb;
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "instructional_context_fingerprint" varchar(80);
--> statement-breakpoint
-- Closed-key CHECK (0264 style): the stored context is exactly the contract's
-- top-level shape — every required key present, no arbitrary key. The nested
-- shape is validated by the contract at write time.
ALTER TABLE "homework_assignments" DROP CONSTRAINT IF EXISTS "homework_assignments_instructional_context_keys_ck";
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD CONSTRAINT "homework_assignments_instructional_context_keys_ck" CHECK (
  "instructional_context" IS NULL OR (
    jsonb_typeof("instructional_context") = 'object'
    AND "instructional_context" ?& ARRAY['contractVersion', 'fingerprint', 'governedProfileRevisionId',
                                          'profileVersion', 'subjectRequested', 'subjectCanonical', 'area',
                                          'subdomain', 'classObjective', 'academic', 'operational', 'access',
                                          'communication', 'sel', 'missingEvidence']
    AND ("instructional_context" - ARRAY['contractVersion', 'fingerprint', 'governedProfileRevisionId',
                                         'profileVersion', 'subjectRequested', 'subjectCanonical', 'area',
                                         'subdomain', 'classObjective', 'academic', 'operational', 'access',
                                         'communication', 'sel', 'missingEvidence']) = '{}'::jsonb
  )
);
--> statement-breakpoint
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "instructional_context_fingerprint" varchar(80);
--> statement-breakpoint
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "instructional_context_fingerprint" varchar(80);
