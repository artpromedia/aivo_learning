-- Workstream A8 (adaptive intelligence engine) — the model-plane registry.
--
-- model_deployment_bindings: one row per ModelDeploymentBinding (contracts
-- package): exact artifact digest, promotion stage, the scorecard that
-- justifies the stage (with its evaluation data origin — invariant 19's
-- runtime carrier), the authenticated gateway route, and the rollback
-- target. model-serving-svc enforces the contract rules at registration:
-- canary/production require a real-data scorecard AND a rollback target;
-- the scorecard must describe the bound model. Application code never calls
-- raw runtimes — it calls the gateway, which serves ONLY from active rows.
CREATE TABLE IF NOT EXISTS "model_deployment_bindings" (
  "deployment_id" text PRIMARY KEY NOT NULL,
  "model_id" text NOT NULL,
  "model_version" text NOT NULL,
  "artifact_digest" text NOT NULL,
  "stage" text NOT NULL,
  "scorecard" jsonb NOT NULL,
  "gateway_route" text NOT NULL,
  "activated_at" timestamp DEFAULT now() NOT NULL,
  "rollback_deployment_id" text,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_deployment_bindings_model_idx" ON "model_deployment_bindings" ("model_id","stage","active");
