-- =============================================================================
-- Durable, multi-replica-safe token bucket for invitation endpoints.
--
-- `invite_rate_limits` backs the invite rate limiters in family-svc
-- (collaboration invites: per-user 10/hr + 50/day, per-tenant 30/hr + 200/day)
-- and identity-svc (district invitations: per-admin 20/hr + 100/day,
-- per-tenant 100/hr + 500/day). It replaces family-svc's process-local `Map`
-- buckets, which gave no protection across replicas, and adds the previously
-- missing per-inviter throttle on identity-svc's district-invitation create /
-- resend paths.
--
-- Same shape as `billing_rate_limits` (0090): one row per (scope, subject)
-- window, mutated by a single atomic INSERT … ON CONFLICT DO UPDATE …
-- RETURNING so concurrent requests cannot race past the limit. Hourly and
-- daily windows are separate rows (scope suffix ':h' / ':d'). `window_start`
-- is informational; `reset_at` is authoritative, and its index keeps the
-- opportunistic expiry sweep (reset_at older than 7 days) cheap.
--
-- Idempotent (CREATE TABLE / INDEX IF NOT EXISTS) so dev DBs converge in
-- place and re-runs are safe.
-- =============================================================================
CREATE TABLE IF NOT EXISTS "invite_rate_limits" (
	"scope" varchar(64) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"window_start" timestamp with time zone,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "invite_rate_limits_pk" ON "invite_rate_limits" USING btree ("scope","subject");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invite_rate_limits_reset_idx" ON "invite_rate_limits" USING btree ("reset_at");
