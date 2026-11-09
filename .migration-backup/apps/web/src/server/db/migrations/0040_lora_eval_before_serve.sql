-- PR3-P1-05: LoRA eval-before-serve + verified erasure tombstones.
ALTER TABLE "learner_adapters" ADD COLUMN IF NOT EXISTS "eval_passed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "learner_adapters" ADD COLUMN IF NOT EXISTS "eval_detail" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adapters" ADD COLUMN IF NOT EXISTS "erasure_verified_at" timestamp with time zone;
