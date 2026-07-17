-- Normalized, distributed rate-limit token bucket shared by every service
-- via @aivo/rate-limit. Replaces the per-process JS `Map` limiters (tutor-svc
-- ef.ts, family-svc whats-working.ts) that could not hold across replicas and
-- leaked memory. One row per (scope, subject) window; check-and-increment is a
-- single atomic INSERT ... ON CONFLICT DO UPDATE ... RETURNING.
CREATE TABLE IF NOT EXISTS "rate_limits" (
	"scope" varchar(64) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "rate_limits_pk" ON "rate_limits" USING btree ("scope","subject");
--> statement-breakpoint
-- Sweep index: cleanupExpired() deletes rows whose window closed over an hour
-- ago, so the table cannot grow without bound.
CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx" ON "rate_limits" USING btree ("reset_at");
