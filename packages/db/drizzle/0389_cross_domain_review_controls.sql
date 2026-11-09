-- ============================================================================
-- Cross-domain learning: qualified review capacity + learner/adult controls.
-- Owner: learning-svc (content review, cross-domain support).
-- ============================================================================
-- 1. learning_content_reviews (0330/0334) admits two more reviewable kinds:
--    'cross_domain_relation' (one typed relation between two subjects) and
--    'cross_domain_no_bridge' (a reviewer's explicit "no valid bridge" for one
--    catalogue skill). Same append-only, digest-bound human record.
--
-- 2. content_reviewers — the registry of HUMAN reviewers the platform can
--    route work to (discovery): qualifications, subjects, capacity. A row is
--    entered by an authenticated platform admin; it is not a review itself.
--
-- 3. content_review_assignments — the queue's work units: one LEASE per
--    (item, version, required reviewer group) held by one registered
--    reviewer. Leases expire; expiry returns the item to the queue and,
--    after repeated expiry, marks it escalated. Completing a lease links the
--    review that fulfilled it. History is kept (no deletes).
--
-- 4. cross_domain_support_controls — learner/adult decisions to decline
--    cross-domain support for ONE learner (all, one relation, or one
--    support). Revocable, never deleted; the planner reads active rows.
--    Learner data: covered by the lifecycle inventory (export+erase).
-- ============================================================================

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge'));

CREATE TABLE IF NOT EXISTS "content_reviewers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "reviewer_id" varchar(255) NOT NULL,
  "reviewer_name" varchar(200) NOT NULL,
  "qualifications" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "qualification_detail" varchar(300) NOT NULL,
  "subject_keys" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "max_open_assignments" integer NOT NULL DEFAULT 5 CHECK ("max_open_assignments" BETWEEN 1 AND 100),
  "active" boolean NOT NULL DEFAULT true,
  "registered_by_user_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "content_reviewers_reviewer_uq" ON "content_reviewers" ("reviewer_id");

CREATE TABLE IF NOT EXISTS "content_review_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "content_kind" text NOT NULL,
  "content_key" text NOT NULL,
  "content_version" integer NOT NULL CHECK ("content_version" > 0),
  "content_digest" text NOT NULL CHECK ("content_digest" ~ '^[0-9a-f]{64}$'),
  "group_id" text NOT NULL,
  "reviewer_id" varchar(255) NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('assigned','completed','released','expired','superseded')),
  "lease_expires_at" timestamptz NOT NULL,
  "assigned_by_user_id" uuid,
  "attempt" integer NOT NULL DEFAULT 1 CHECK ("attempt" >= 1),
  "escalated" boolean NOT NULL DEFAULT false,
  "completed_review_id" uuid,
  "status_reason" varchar(200),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "content_review_assignments_active_uq" ON "content_review_assignments" ("content_kind","content_key","content_version","group_id") WHERE "status" = 'assigned';
CREATE INDEX IF NOT EXISTS "content_review_assignments_reviewer_idx" ON "content_review_assignments" ("reviewer_id","status");
CREATE INDEX IF NOT EXISTS "content_review_assignments_item_idx" ON "content_review_assignments" ("content_kind","content_key","content_version");

CREATE TABLE IF NOT EXISTS "cross_domain_support_controls" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "scope" text NOT NULL CHECK ("scope" IN ('all','relation','support')),
  "target" varchar(128),
  "decision" text NOT NULL DEFAULT 'decline' CHECK ("decision" IN ('decline')),
  "reason" varchar(500),
  "actor_user_id" uuid NOT NULL,
  "actor_relationship" text NOT NULL,
  "client_request_id" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_at" timestamptz,
  "revoked_by_user_id" uuid,
  CONSTRAINT "cross_domain_support_controls_target_ck" CHECK (("scope" = 'all') = ("target" IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS "cross_domain_support_controls_client_uq" ON "cross_domain_support_controls" ("learner_id","client_request_id");
CREATE INDEX IF NOT EXISTS "cross_domain_support_controls_active_idx" ON "cross_domain_support_controls" ("tenant_id","learner_id") WHERE "revoked_at" IS NULL;

-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381/0384/0387).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'cross_domain_support_controls' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.cross_domain_support_controls
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
