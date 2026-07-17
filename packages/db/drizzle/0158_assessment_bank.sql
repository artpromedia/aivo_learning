-- Versioned, curriculum-reviewed assessment bank (Adaptive Baseline V2).
-- Immutable bank versions + authored items with real distractors and
-- CALIBRATED IRT a/b/c parameters with calibration provenance.
CREATE TABLE IF NOT EXISTS "assessment_bank_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_id" varchar(64) NOT NULL,
	"version" varchar(32) NOT NULL,
	"content_hash" varchar(71) NOT NULL,
	"reviewed_by" text NOT NULL,
	"reviewed_at" timestamp with time zone NOT NULL,
	"frozen" boolean DEFAULT false NOT NULL,
	"frozen_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_assessment_bank_version" ON "assessment_bank_versions" USING btree ("bank_id","version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assessment_bank_versions_bank" ON "assessment_bank_versions" USING btree ("bank_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "assessment_bank_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_version_id" uuid NOT NULL,
	"item_key" varchar(96) NOT NULL,
	"subject" varchar(48) NOT NULL,
	"skill_id" varchar(128) NOT NULL,
	"grade_band" varchar(16),
	"standard_code" varchar(64),
	"surface" varchar(32) DEFAULT 'multiple_choice' NOT NULL,
	"prompt" text NOT NULL,
	"choices" jsonb NOT NULL,
	"answer_key" varchar(32) NOT NULL,
	"hints" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"modalities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"light_reading" boolean DEFAULT false NOT NULL,
	"irt_a" double precision NOT NULL,
	"irt_b" double precision NOT NULL,
	"irt_c" double precision DEFAULT 0 NOT NULL,
	"calibration_method" varchar(48) NOT NULL,
	"calibration_sample_size" integer DEFAULT 0 NOT NULL,
	"calibration_run_id" varchar(96),
	"calibrated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_assessment_bank_item" ON "assessment_bank_items" USING btree ("bank_version_id","item_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assessment_bank_items_version" ON "assessment_bank_items" USING btree ("bank_version_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assessment_bank_items_subject" ON "assessment_bank_items" USING btree ("bank_version_id","subject");
--> statement-breakpoint
ALTER TABLE "assessment_bank_items" ADD CONSTRAINT "assessment_bank_items_version_fk" FOREIGN KEY ("bank_version_id") REFERENCES "assessment_bank_versions"("id") ON DELETE CASCADE;
