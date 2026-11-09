-- Round 2 / D2 — web hand-off completion contract (family-svc).
--
-- The mobile app hands a task to the web app (WebHandoff screen) and needs a
-- completion receipt. One row per hand-off:
--   - minted by the authenticated principal (principal_user_id + tenant_id),
--     with a purpose, the exact web target path and an optional learner scope;
--   - short-lived (expires_at) and single-use: it leaves `pending` exactly
--     once, to `completed` (the web app's completion call, same principal) or
--     `cancelled` (the mobile app). `expired` is derived (pending and
--     expires_at has passed), never stored, so no sweeper is needed;
--   - the completion outcome and the operation ids of the receipted writes
--     (operation_receipts) that minted, completed or cancelled it.
-- learner_id carries the privacy erasure fence like every subject-keyed table.
CREATE TABLE IF NOT EXISTS "web_handoffs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "principal_user_id" uuid NOT NULL,
  "principal_role" varchar(32) NOT NULL,
  "purpose" varchar(40) NOT NULL,
  "target_path" text NOT NULL,
  "learner_id" uuid,
  "state" varchar(16) DEFAULT 'pending' NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "create_operation_id" uuid,
  "completed_at" timestamp with time zone,
  "outcome" varchar(16),
  "result_ref_type" varchar(64),
  "result_ref_id" varchar(128),
  "completion_digest" varchar(64),
  "completion_operation_id" uuid,
  "cancelled_at" timestamp with time zone,
  "cancel_operation_id" uuid,
  CONSTRAINT "web_handoffs_state_check" CHECK ("state" IN ('pending', 'completed', 'cancelled')),
  CONSTRAINT "web_handoffs_outcome_check" CHECK ("outcome" IS NULL OR "outcome" IN ('succeeded', 'failed', 'abandoned')),
  CONSTRAINT "web_handoffs_completion_shape" CHECK (("state" = 'completed') = ("completed_at" IS NOT NULL AND "outcome" IS NOT NULL)),
  CONSTRAINT "web_handoffs_cancel_shape" CHECK (("state" = 'cancelled') = ("cancelled_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_web_handoffs_principal_created"
  ON "web_handoffs" ("tenant_id", "principal_user_id", "created_at");
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
    WHERE n.nspname = 'public' AND r.relname = 'web_handoffs' AND g.tgname = 'aivo_privacy_erasure_fence')
 THEN
   CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.web_handoffs
     FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
 END IF;
END $$;
