-- Complete Learning Experience E2 — project workspace and learner portfolio.
-- Owner: learning-svc. Contracts: learner-project/v1, learner-portfolio/v1.
--
-- Durable multi-session projects with milestones, artifacts with explicit
-- revision identity (base revision on every write; a stale base preserves
-- BOTH versions as conflicted until the learner reconciles), private media
-- with opaque storage keys committed before any I/O, feedback pinned to the
-- revision it evaluated, learner-decided tutor/adult suggestions, rubric
-- reviews that QUALIFY evidence (never write mastery), and a portfolio whose
-- shares pin the shared revision. Additive; no backfill (no historical
-- authorship, consent or assistance is invented). The physical-object
-- deletion queue carries opaque keys only, so it survives learner erasure
-- without holding personal data.

CREATE TABLE IF NOT EXISTS "learner_projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "driving_question" varchar(280) NOT NULL,
  "subject_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "objective_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "template_key" text,
  "template_version" integer,
  "status" text NOT NULL CHECK ("status" IN ('draft','active','paused','completed','archived')),
  "created_by_user_id" uuid NOT NULL,
  "created_by_kind" text NOT NULL CHECK ("created_by_kind" IN ('learner','adult')),
  "client_request_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_projects_client_uq" ON "learner_projects" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_projects_learner_idx" ON "learner_projects" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_milestones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "learner_projects"("id"),
  "position" integer NOT NULL,
  "title" varchar(120) NOT NULL,
  "objective_ref" text,
  "estimated_minutes" integer CHECK ("estimated_minutes" IS NULL OR ("estimated_minutes" > 0 AND "estimated_minutes" <= 240)),
  "due_at" timestamp with time zone,
  "status" text NOT NULL CHECK ("status" IN ('planned','in_progress','done','skipped')),
  "version" integer DEFAULT 1 NOT NULL,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_milestones_position_uq" ON "learner_project_milestones" ("project_id","position");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_milestones_learner_idx" ON "learner_project_milestones" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "learner_projects"("id"),
  "kind" text NOT NULL CHECK ("kind" IN ('writing','drawing','diagram','audio','photo','mixed')),
  "title" varchar(120) NOT NULL,
  "head_revision_id" uuid,
  "status" text NOT NULL CHECK ("status" IN ('active','conflicted','archived')),
  "version" integer DEFAULT 1 NOT NULL,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_artifacts_client_uq" ON "learner_project_artifacts" ("project_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_artifacts_project_idx" ON "learner_project_artifacts" ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_artifact_revisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "artifact_id" uuid NOT NULL REFERENCES "learner_project_artifacts"("id"),
  "revision_number" integer NOT NULL,
  "base_revision_id" uuid,
  "parent_revision_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('saved','conflicted','superseded','merged')),
  "author_kind" text NOT NULL CHECK ("author_kind" IN ('learner','adult')),
  "author_user_id" uuid NOT NULL,
  "device_id" varchar(80),
  "client_revision_id" text NOT NULL,
  "content" jsonb NOT NULL,
  "media_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "content_digest" text NOT NULL,
  "provenance" jsonb NOT NULL,
  "change_note" varchar(280),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_revisions_client_uq" ON "learner_project_artifact_revisions" ("artifact_id","client_revision_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_revisions_number_uq" ON "learner_project_artifact_revisions" ("artifact_id","revision_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_revisions_artifact_idx" ON "learner_project_artifact_revisions" ("artifact_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_media" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "learner_projects"("id"),
  "kind" text NOT NULL CHECK ("kind" IN ('photo','audio','drawing','file')),
  "declared_mime" text NOT NULL,
  "detected_mime" text,
  "declared_bytes" integer NOT NULL CHECK ("declared_bytes" > 0),
  "byte_size" integer,
  "sha256" text NOT NULL CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  "storage_key" text NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('pending_upload','pending_validation','ready','rejected','deleted')),
  "rejection_reason" text,
  "upload_key" text NOT NULL,
  "uploaded_by_user_id" uuid NOT NULL,
  "alt_text" varchar(280),
  "transcript" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "validated_at" timestamp with time zone,
  "deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_media_upload_uq" ON "learner_project_media" ("tenant_id","learner_id","upload_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_media_storage_uq" ON "learner_project_media" ("storage_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_media_project_idx" ON "learner_project_media" ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_feedback" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "artifact_id" uuid NOT NULL REFERENCES "learner_project_artifacts"("id"),
  "revision_id" uuid NOT NULL REFERENCES "learner_project_artifact_revisions"("id"),
  "author_kind" text NOT NULL CHECK ("author_kind" IN ('adult','tutor_ai')),
  "author_user_id" uuid,
  "tutor_slug" text,
  "body" varchar(2000) NOT NULL,
  "criterion_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text DEFAULT 'active' NOT NULL CHECK ("status" IN ('active','withdrawn')),
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_feedback_client_uq" ON "learner_project_feedback" ("artifact_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_feedback_revision_idx" ON "learner_project_feedback" ("revision_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_suggestions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "artifact_id" uuid NOT NULL REFERENCES "learner_project_artifacts"("id"),
  "base_revision_id" uuid NOT NULL REFERENCES "learner_project_artifact_revisions"("id"),
  "source" text NOT NULL CHECK ("source" IN ('tutor_ai','adult')),
  "tutor_slug" text,
  "proposed_by_user_id" uuid,
  "kind" text NOT NULL CHECK ("kind" IN ('replace','insert','remove','comment')),
  "block_id" text,
  "proposed_text" varchar(2000),
  "rationale" varchar(500),
  "status" text NOT NULL CHECK ("status" IN ('proposed','accepted','rejected','stale','withdrawn')),
  "decided_at" timestamp with time zone,
  "decided_by_user_id" uuid,
  "resulting_revision_id" uuid,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_suggestions_client_uq" ON "learner_project_suggestions" ("artifact_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_project_suggestions_open_idx" ON "learner_project_suggestions" ("artifact_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_project_rubric_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "learner_projects"("id"),
  "revision_id" uuid NOT NULL REFERENCES "learner_project_artifact_revisions"("id"),
  "rubric_key" text NOT NULL,
  "rubric_version" integer NOT NULL,
  "rubric_review_status" text NOT NULL CHECK ("rubric_review_status" IN ('reviewed','draft_pending_review')),
  "criterion_key" text NOT NULL,
  "subject_key" text,
  "objective_ref" text,
  "level" text NOT NULL CHECK ("level" IN ('not_yet','developing','secure','extending')),
  "reviewer_user_id" uuid NOT NULL,
  "reviewer_relationship" text NOT NULL,
  "evidence_class" text NOT NULL CHECK ("evidence_class" IN ('independent','supported','not_eligible')),
  "qualification_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence_status" text NOT NULL CHECK ("evidence_status" IN ('pending_canonical_intake','not_eligible')),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_project_rubric_reviews_uq" ON "learner_project_rubric_reviews" ("revision_id","rubric_key","criterion_key","reviewer_user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_portfolio_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "project_id" uuid REFERENCES "learner_projects"("id"),
  "artifact_id" uuid NOT NULL REFERENCES "learner_project_artifacts"("id"),
  "revision_id" uuid NOT NULL REFERENCES "learner_project_artifact_revisions"("id"),
  "title" varchar(120) NOT NULL,
  "status" text DEFAULT 'private' NOT NULL CHECK ("status" IN ('private','shared','removed')),
  "position" integer DEFAULT 0 NOT NULL,
  "client_request_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "removed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_portfolio_entries_client_uq" ON "learner_portfolio_entries" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_portfolio_entries_learner_idx" ON "learner_portfolio_entries" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_portfolio_shares" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "entry_id" uuid NOT NULL REFERENCES "learner_portfolio_entries"("id"),
  "revision_id" uuid NOT NULL REFERENCES "learner_project_artifact_revisions"("id"),
  "audience" text NOT NULL CHECK ("audience" IN ('guardians','teachers','care_team','specific_adult')),
  "audience_user_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by_user_id" uuid NOT NULL,
  "created_by_kind" text NOT NULL CHECK ("created_by_kind" IN ('learner','adult')),
  "status" text NOT NULL CHECK ("status" IN ('active','revoked','expired')),
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by_user_id" uuid,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_portfolio_shares_client_uq" ON "learner_portfolio_shares" ("entry_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_portfolio_shares_entry_idx" ON "learner_portfolio_shares" ("entry_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_media_deletion_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "storage_key" text NOT NULL,
  "reason" text NOT NULL CHECK ("reason" IN ('erasure','media_deleted','upload_after_erasure','upload_rejected')),
  "status" text DEFAULT 'pending' NOT NULL CHECK ("status" IN ('pending','deleted','review')),
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_retry_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_media_deletion_tasks_key_uq" ON "learner_media_deletion_tasks" ("storage_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_media_deletion_tasks_due_idx" ON "learner_media_deletion_tasks" ("status","next_retry_at");
