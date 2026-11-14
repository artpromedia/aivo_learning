-- B12 — math surface task / attempt / artifact API (audit item B12, surface part).
-- Owner: learning-svc (write), apps/web + apps/mobile learner surfaces (read).
--
-- The canonical math surface used to serve ONE fixed fraction task for every
-- grade and score it with one key; the web fallback resolved different grade
-- tasks with its own key. The task catalogue now lives server-side in
-- learning-svc keyed by (task_id, task_version); these tables record which
-- version a learner was shown, their response, the server verdict and the
-- scoring evidence — never the key — plus the durable ink/drawing artifact
-- with an optimistic-concurrency version.
--
-- No backfill: both tables are new. Reversible (see down/0392_*.down.sql).

CREATE TABLE IF NOT EXISTS "math_surface_attempts" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "task_id" text NOT NULL,
  "task_version" integer NOT NULL,
  "catalogue_version" text NOT NULL,
  "launch_source" text NOT NULL DEFAULT 'resolved',
  "instructional_band" text NOT NULL,
  "instructional_source" text NOT NULL,
  "presentation_grade" text,
  "assignment_id" text,
  "assignment_version" integer,
  "status" text NOT NULL DEFAULT 'open',
  "response" jsonb,
  "verdict" text,
  "evidence" jsonb,
  "scorer_version" text,
  "answer_idempotency_key" text,
  "answer_body_hash" text,
  "answered_at" timestamp with time zone,
  "created_by_user_id" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "ck_math_surface_attempts_status" CHECK ("status" IN ('open', 'answered')),
  CONSTRAINT "ck_math_surface_attempts_verdict" CHECK ("verdict" IS NULL OR "verdict" IN ('correct', 'incorrect')),
  CONSTRAINT "ck_math_surface_attempts_launch_source" CHECK ("launch_source" IN ('resolved', 'assignment'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "math_surface_attempts_learner_idx" ON "math_surface_attempts" ("tenant_id", "learner_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "math_surface_artifacts" (
  "attempt_id" text PRIMARY KEY NOT NULL REFERENCES "math_surface_attempts"("id") ON DELETE CASCADE,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "schema_version" text NOT NULL,
  "completion" text NOT NULL DEFAULT 'incomplete',
  "payload" jsonb NOT NULL,
  "byte_size" integer NOT NULL,
  "saved_by_user_id" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "ck_math_surface_artifacts_completion" CHECK ("completion" IN ('complete', 'incomplete')),
  CONSTRAINT "ck_math_surface_artifacts_byte_size" CHECK ("byte_size" >= 0 AND "byte_size" <= 1048576)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "math_surface_artifacts_learner_idx" ON "math_surface_artifacts" ("tenant_id", "learner_id");
