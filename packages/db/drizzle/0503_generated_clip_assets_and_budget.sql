-- CC3: shared, gated clip metadata and a fleet-wide daily budget ledger.
-- A tenant-private source keeps the same tenant scope as its explainer asset.
CREATE TABLE IF NOT EXISTS "generated_clip_assets" (
  "content_scope" varchar(160) NOT NULL,
  "objective_code" varchar(128) NOT NULL,
  "delivery_level" varchar(32) NOT NULL,
  "locale" varchar(35) NOT NULL,
  "script_hash" varchar(71) NOT NULL,
  "model_slug" varchar(100) NOT NULL,
  "storage_key" text NOT NULL,
  "checksum" varchar(71) NOT NULL,
  "duration_ms" integer NOT NULL,
  "gate_receipt" jsonb NOT NULL,
  "status" text DEFAULT 'approved' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "retired_at" timestamptz,
  "retirement_reason" text,
  CONSTRAINT "generated_clip_assets_pk" PRIMARY KEY (
    "content_scope", "objective_code", "delivery_level", "locale", "script_hash", "model_slug"
  ),
  CONSTRAINT "generated_clip_assets_scope_check" CHECK (
    "content_scope" = 'global' OR "content_scope" ~ '^tenant:[^[:space:]]+$'
  ),
  CONSTRAINT "generated_clip_assets_artifact_check" CHECK (
    "script_hash" ~ '^sha256:[0-9a-f]{64}$' AND "checksum" ~ '^sha256:[0-9a-f]{64}$'
    AND length(btrim("storage_key")) > 0 AND "duration_ms" > 0
  ),
  CONSTRAINT "generated_clip_assets_gate_check" CHECK (
    "gate_receipt" @> '{"passed":true,"frameSafety":{"passed":true},"depiction":{"passed":true},"onScreenText":{"passed":true},"photosensitivity":{"passed":true},"visionReview":{"passed":true}}'::jsonb
  ),
  CONSTRAINT "generated_clip_assets_retirement_check" CHECK (
    ("status" = 'approved' AND "retired_at" IS NULL AND "retirement_reason" IS NULL)
    OR ("status" = 'retired' AND "retired_at" IS NOT NULL AND "retirement_reason" IS NOT NULL AND length(btrim("retirement_reason")) > 0)
  )
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "video_generation_budget_ledger" (
  "tenant_id" varchar(128) NOT NULL,
  "day" date NOT NULL,
  "reserved_usd" numeric DEFAULT 0 NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "video_generation_budget_ledger_pk" PRIMARY KEY ("tenant_id", "day"),
  CONSTRAINT "video_generation_budget_ledger_spend_check" CHECK (
    "reserved_usd" >= 0 AND "reserved_usd" < 'Infinity'::numeric
  )
);
