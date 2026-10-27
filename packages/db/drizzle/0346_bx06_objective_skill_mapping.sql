-- BX06 — the teacher's syllabus chooses the lesson. Owner: family-svc
-- (writes), brain-svc / learning-svc (reads). Additive only.
--
-- 1. curriculum_unit_objectives — how each objective's `skill_refs`
--    ([{graph, skillId}]) was decided, so the resolver can tell a confirmed
--    mapping (always steers) from a proposal (steers only under the tenant
--    policy key settings.teacherObjectiveProposedMappingsSteer) from no
--    mapping at all (never steers; the objective sits on the teacher's
--    review list):
--      mapping_source      'standard' (deterministic standard-code match)
--                          | 'model'   (aivo-educore proposal, self-hosted)
--                          | 'teacher' (the teacher's own pick / no-match)
--      mapping_status      'proposed' | 'confirmed' | 'unmapped'
--      mapping_confidence  0..1 (model proposals; NULL otherwise)
--      mapped_at / mapped_by  when / which human decided (NULL = system)
--    Backfill: a row that already carries skill refs was hand-authored
--    (the only writer before BX06 was a person), so it becomes
--    confirmed / teacher.
-- 2. curriculum_versions.parse_mode — which term parser produced the draft
--    ('model' = self-hosted aivo model, 'heuristic' = deterministic
--    fallback). NULL for versions authored before BX06 or by hand.
-- 3. learner_settings.alignment_preferences — the parent-owned per-learner
--    alignment switches ({ teacherAlignment?: 'on' | 'off' }; BX08 adds
--    holidayLearning to the same object). '{}' = tenant default.
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "mapping_source" varchar(16);
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "mapping_status" varchar(16) DEFAULT 'unmapped' NOT NULL;
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "mapping_confidence" real;
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "mapped_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD COLUMN IF NOT EXISTS "mapped_by" uuid;
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD CONSTRAINT "curriculum_unit_objectives_mapped_by_users_id_fk" FOREIGN KEY ("mapped_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
UPDATE "curriculum_unit_objectives"
   SET "mapping_status" = 'confirmed',
       "mapping_source" = 'teacher'
 WHERE jsonb_typeof("skill_refs") = 'array'
   AND jsonb_array_length("skill_refs") > 0;
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD CONSTRAINT "curriculum_unit_objectives_mapping_status_ck" CHECK ("mapping_status" IN ('proposed', 'confirmed', 'unmapped'));
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD CONSTRAINT "curriculum_unit_objectives_mapping_source_ck" CHECK ("mapping_source" IS NULL OR "mapping_source" IN ('standard', 'model', 'teacher'));
--> statement-breakpoint
ALTER TABLE "curriculum_unit_objectives" ADD CONSTRAINT "curriculum_unit_objectives_mapping_confidence_ck" CHECK ("mapping_confidence" IS NULL OR ("mapping_confidence" >= 0 AND "mapping_confidence" <= 1));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_unit_objectives_mapping_status_idx" ON "curriculum_unit_objectives" USING btree ("mapping_status");
--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD COLUMN IF NOT EXISTS "parse_mode" varchar(16);
--> statement-breakpoint
ALTER TABLE "curriculum_versions" ADD CONSTRAINT "curriculum_versions_parse_mode_ck" CHECK ("parse_mode" IS NULL OR "parse_mode" IN ('model', 'heuristic'));
--> statement-breakpoint
ALTER TABLE "learner_settings" ADD COLUMN IF NOT EXISTS "alignment_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL;
