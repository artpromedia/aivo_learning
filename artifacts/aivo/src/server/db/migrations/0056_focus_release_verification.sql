-- AIVO Focus release verification (P0 release-safety).
--
-- Before this migration a settled focus_sessions row carried no record of
-- whether the DEVICE had actually confirmed the platform protection was
-- released: the device sent releaseVerified on the wire and the server put it
-- in an audit detail and threw it away. A session released with unverified
-- native state was therefore indistinguishable from a verified one, and every
-- surface that read "settled" read it as success.
--
-- release_verified is nullable on purpose. NULL means no terminal has landed
-- yet, or the row predates this column: honestly unknown, never assumed true.
-- Existing rows are NOT back-filled, because there is no evidence to back-fill
-- them with and inventing one would be exactly the failure this closes.
--
-- The column is write-once-upward in the service layer: false may become true
-- when a LATER terminal for the same clientOperationId carries verified
-- evidence, and true is never rewritten to false.
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "release_verified" boolean;
--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "release_evidence" text;
--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "release_verified_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "release_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "quarantined" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_session_release_verified_idx" ON "focus_sessions" USING btree ("tenant_id","state","release_verified");
