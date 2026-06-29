-- Canonical learner work-surface submissions (S5). Additive only.
-- Port of aivo_web.surface_submissions so learning-svc owns the shared store.
CREATE TABLE IF NOT EXISTS "surface_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"surface" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"correct" integer DEFAULT -1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "surface_submission_idx" ON "surface_submissions" ("tenant_id","learner_id");

-- Canonical CBM progress monitoring (port of aivo_web cbm_series/probes + standards + traces).
CREATE TABLE IF NOT EXISTS "cbm_series" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"goal_id" text DEFAULT '' NOT NULL,
	"subject" text NOT NULL,
	"instrument" text DEFAULT '' NOT NULL,
	"cadence" text DEFAULT 'Weekly' NOT NULL,
	"decision_rule" text DEFAULT '4-point' NOT NULL,
	"reliability" text DEFAULT '' NOT NULL,
	"norm_source" text DEFAULT '' NOT NULL,
	"baseline" real DEFAULT 0 NOT NULL,
	"goal" real DEFAULT 0 NOT NULL,
	"chart_title" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "cbm_series_learner_idx" ON "cbm_series" ("tenant_id","learner_id");
CREATE TABLE IF NOT EXISTS "cbm_probes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"series_id" text NOT NULL,
	"week" integer NOT NULL,
	"date" timestamp with time zone DEFAULT now() NOT NULL,
	"task" text DEFAULT '' NOT NULL,
	"score" real NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "cbm_probe_series_idx" ON "cbm_probes" ("series_id");
CREATE TABLE IF NOT EXISTS "learner_standards" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"framework" text NOT NULL,
	"code" text NOT NULL,
	"description" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"grade" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "learner_standards_code_idx" ON "learner_standards" ("tenant_id","framework","code");
CREATE TABLE IF NOT EXISTS "standard_alignments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"standard_id" text NOT NULL,
	"lessons" integer DEFAULT 0 NOT NULL,
	"mastery_pct" integer DEFAULT 0 NOT NULL,
	"iep_linked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "alignment_learner_idx" ON "standard_alignments" ("tenant_id","learner_id");
CREATE TABLE IF NOT EXISTS "decision_traces" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"decision" text NOT NULL,
	"signal" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rule" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"action" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "trace_learner_idx" ON "decision_traces" ("tenant_id","learner_id");
