-- CC-05 — state shared by every model-serving gateway replica (3..20 behind
-- one Service in production). Owner: model-serving-svc (shared_state.py).
--
-- model_serving_consumed_jti: one row per SINGLE-USE workload assertion the
-- gateway accepted (binding.register / promote / rollback / kill-switch).
-- The primary key makes a second INSERT of the same (issuer, jti) a no-op,
-- and that no-op is the replay signal — on every replica. expires_at is the
-- token's exp PLUS the configured clock skew (the last instant the token
-- could still be accepted); the gateway prunes rows past it.
CREATE TABLE IF NOT EXISTS "model_serving_consumed_jti" (
  "issuer" text NOT NULL,
  "jti" text NOT NULL,
  "scope" text NOT NULL,
  "subject" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "consumed_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "model_serving_consumed_jti_pk" PRIMARY KEY ("issuer", "jti")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_serving_consumed_jti_expires_idx" ON "model_serving_consumed_jti" ("expires_at");
--> statement-breakpoint
-- model_serving_kill_switch: the RUNTIME kill-switch lever, one row per
-- model, read by every replica through a bounded cache so an operator's
-- POST /internal/kill-switch stops learner traffic cluster-wide. The env
-- lever (AIVO_MODEL_KILL_SWITCH) remains the durable override and is not
-- represented here. A released model keeps its row (engaged = false) so the
-- last actor/reason stay auditable.
CREATE TABLE IF NOT EXISTS "model_serving_kill_switch" (
  "model_id" text PRIMARY KEY NOT NULL,
  "engaged" boolean NOT NULL,
  "actor" text NOT NULL,
  "reason" text NOT NULL,
  "engaged_at" timestamptz,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
