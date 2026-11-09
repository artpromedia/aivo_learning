-- Speech / SEL producer (four-area Discovery, implementation contract §8 row
-- 0300, §2.3, §6, §9 Q5/Q6/P03-F5) — the governed MEASURED Speech and SEL
-- sections a revision carries, kept apart from the 1.0 adult-reported synthesis
-- (which stays on `synthesis_profile` and is never relabelled as a Speech/SEL
-- result — contract §9 Q16).
--
-- Additive and nullable: every existing row keeps NULL, which means "no
-- governed section produced" (no speech assessment / no SEL evidence). Nothing
-- is backfilled — a strength, skill, level, score, grade or diagnosis inferred
-- from absent evidence would be fabricated (contract §1.6, §2.2); a reader
-- shows the typed pending/unsupported state and the profile column stays NULL.
-- These columns land ONLY with their producer (services/assessment-svc
-- speech-sel-producer.ts), which is why they were held back from migration 0296.
--
--   speech_profile   the governed MEASURED Speech section — the contracts
--                    `CommunicationProfile` (measure kind external_assessment,
--                    descriptive dimension levels, NO academic key: enforced by
--                    the contracts compile guard + the .strict() zod schema).
--                    Built from the learner's latest governed speech
--                    therapist_assessment (therapy_discipline='speech'); NULL
--                    when none is completed.
--   sel_profile      the governed SEL section — the contracts `SelProfile`.
--                    Strengths / skills from STRUCTURED adult observations
--                    (therapist behavioral), supports from regulation
--                    strategies / recommended accommodations, and the UNSCORED
--                    per-skill learner task counts (never a score). NULL when
--                    neither adult evidence nor task evidence exists.
--
-- Both are server-composed and validated against the contracts zod schemas
-- before they are written; the family / care-team projectors re-validate on
-- read (an invalid section is reported and withheld, never shown).
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "speech_profile" jsonb;--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "sel_profile" jsonb;--> statement-breakpoint
-- Shape guards (the rest of the section content — dimensions, skills, evidence,
-- the no-academic-key rule — is validated by the writer against the contracts
-- zod schema): each section, when present, is a jsonb object; NULL is the
-- "no governed section" value. Written as a DO block so re-running the
-- migration on a database that already carries the constraint is a no-op.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learner_adaptive_profiles_speech_profile_ck'
  ) THEN
    ALTER TABLE "learner_adaptive_profiles" ADD CONSTRAINT "learner_adaptive_profiles_speech_profile_ck"
      CHECK ("speech_profile" IS NULL OR jsonb_typeof("speech_profile") = 'object');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learner_adaptive_profiles_sel_profile_ck'
  ) THEN
    ALTER TABLE "learner_adaptive_profiles" ADD CONSTRAINT "learner_adaptive_profiles_sel_profile_ck"
      CHECK ("sel_profile" IS NULL OR jsonb_typeof("sel_profile") = 'object');
  END IF;
END $$;
