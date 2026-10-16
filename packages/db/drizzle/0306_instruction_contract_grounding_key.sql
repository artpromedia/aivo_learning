-- Devin mission WS1/WS3 (red-team review Oct 2026, R02–R04): the ONE
-- instruction contract every serve proves conformity to, and the cache
-- identity that binds the curriculum/objective/source bundle.
--
-- Additive and nullable: every existing row keeps NULL, which means
-- "unrecorded (legacy)". Nothing is backfilled — a contract or a grounding
-- key inferred after the fact would be fabricated; readers treat NULL as
-- "no contract" / "legacy cell that never matches a keyed lookup".
--
--   generated_lesson_scripts.grounding_key
--       sha256 over the immutable curriculum/objective/source bundle, the
--       content-relevant access fingerprint, the language pair, the
--       authorization scope and every version that changes the words
--       (learning-svc scriptGroundingKey). The cross-learner lookup binds
--       to it, so a changed curriculum version, teacher objective, source
--       digest, access need or language pair is a different cell.
--   generated_lesson_scripts.generation_inputs
--       the ORIGINAL inputs the cached words were generated from, so a
--       cache hit is verified against the current contract instead of
--       minting a fresh receipt.
--   adaptive_lesson_plans.instruction_contract / contract_digest
--       the LessonInstructionContract the plan was bound to, and its digest.
--   adaptive_lesson_plans.contract_conformance
--       the per-check verdicts of the SERVED content against that contract.

ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "grounding_key" varchar(80);
--> statement-breakpoint
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "generation_inputs" jsonb;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generated_lesson_scripts_grounding_key_idx" ON "generated_lesson_scripts" ("grounding_key", "status");
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "instruction_contract" jsonb;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "contract_digest" varchar(80);
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "contract_conformance" jsonb;
