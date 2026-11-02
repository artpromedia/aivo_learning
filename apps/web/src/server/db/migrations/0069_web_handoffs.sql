CREATE TABLE IF NOT EXISTS "web_handoffs" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "actor_user_id" text NOT NULL,
  "destination" text NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_handoffs_actor_issued_idx" ON "web_handoffs" USING btree ("tenant_id","actor_user_id","issued_at");
