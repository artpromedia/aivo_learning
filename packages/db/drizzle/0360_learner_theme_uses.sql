-- B10/B01.6 (BR10/BR03): persisted theme DELIVERIES for repetition fatigue.
--
-- The interest engine's fatigue window (recentlyUsed) had no storage — the
-- audited picker never saw prior uses, so a learner could get the same theme
-- every session until they stopped it. One row per theme actually DELIVERED
-- on a served plan/surface (never mere selection); the planner reads the
-- recent window back into PickThemeOptions.recentlyUsed.
CREATE TABLE "learner_theme_uses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "tutor_key" varchar(32),
  "slug" varchar(64) NOT NULL,
  "used_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "learner_theme_uses_learner_idx"
  ON "learner_theme_uses" ("learner_id", "used_at");
--> statement-breakpoint
ALTER TABLE "learner_theme_uses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "learner_theme_uses_tenant" ON "learner_theme_uses"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
