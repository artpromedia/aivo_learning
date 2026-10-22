-- Profile Visibility & Recap pack (Oct 2026, Prompt 1 §5–§6).
-- Owner: learning-svc. Additive.
--
-- lesson_support_decisions — the durable decision record of every
-- required-support readiness evaluation at a safe boundary (prepare, resume,
-- reconcile). It exists because a `support_unavailable` refusal at prepare
-- creates NO lesson session: without this row an adult could never see that
-- the learner was turned away for an access reason rather than having done
-- nothing. Rows are access/system facts — never learning evidence, never a
-- conceptual error, never an ability feature. Learner-scoped (learner_id)
-- → learner lifecycle (export + erase).
CREATE TABLE IF NOT EXISTS "lesson_support_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid,
  "tutor_slug" varchar(40) NOT NULL,
  "subject_key" varchar(60),
  "boundary" text NOT NULL CHECK ("boundary" IN ('prepare','resume','reconcile')),
  "status" text NOT NULL CHECK ("status" IN ('ready','ready_with_equivalent','ready_unverified','blocked_recoverable')),
  "required_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "unavailable_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reason_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "recovery_actions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "profile_status" varchar(40) NOT NULL,
  "profile_revision_id" uuid,
  "supports_revision" integer,
  "readiness_version" varchar(40) NOT NULL,
  "policy_version" varchar(60) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_support_decisions_learner_idx" ON "lesson_support_decisions" ("learner_id","tenant_id","tutor_slug","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_support_decisions_session_idx" ON "lesson_support_decisions" ("lesson_session_id");
