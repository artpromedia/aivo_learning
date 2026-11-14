-- B14 (G-031): learner indexes on the hottest session tables, plus the actor
-- and tenant indexes the audit governance reads filter on. Ported from the
-- WIP snapshot origin/worktree-agent-ac964d1d83e4a4ceb (345704aa5,
-- 1f7f5d9f1; numbered 0342 there) -- only these indexes, nothing else from
-- that ref.
--
-- Query audit (what each index serves -- no application query changes):
--   tutor_sessions   services/tutor-svc/src/routes/chat.ts
--                    GET /api/tutor/sessions/:learnerId filters learner_id
--                    ONLY, ORDER BY started_at DESC LIMIT 20; the only
--                    existing index is tutor_sessions_curriculum_version_idx
--                    (0182), so every read is a seq scan. learner_id LEADS:
--                    the hot query carries no tenant_id and PostgreSQL 16
--                    has no skip scan. A learner belongs to one tenant, so
--                    reads filtering learner_id AND tenant_id are served
--                    equally.
--   lesson_sessions  same shape (learner history reads in
--                    services/learning-svc/src/routes/adaptive.ts); existing
--                    indexes cover delivery_mode, pacing_plan_id,
--                    curriculum_version_id and content_source, never
--                    learner_id.
--   audit_events     the v1 chain table has only idx_audit_events_seq (0005).
--                    services/audit-svc/src/routes/governance.ts filters
--                    user_id OR on_behalf_of_id (DSAR erase/export);
--                    PostgreSQL answers the OR with a BitmapOr only when both
--                    columns are indexed. Tenant-scoped review reads scan by
--                    tenant and time.
--
-- Locking (repo precedent, 0231 and 0371): additive CREATE INDEX IF NOT
-- EXISTS only -- no rewrite, no backfill. The drizzle migrator runs inside a
-- transaction, so CONCURRENTLY is not available here; each build takes a
-- SHARE lock on its table: reads continue, INSERT/UPDATE/DELETE wait for the
-- build (every audit append, every tutor/lesson session write). On large
-- tables pre-create the SAME indexes CONCURRENTLY out of band first, per
-- docs/devops/runbook-hot-indexes.md; IF NOT EXISTS then makes each
-- statement below a no-op. Schema: packages/db/src/schema/learning.ts
-- (lessonSessions, tutorSessions) and audit.ts (auditEvents).
CREATE INDEX IF NOT EXISTS "tutor_sessions_learner_started_idx"
  ON "tutor_sessions" ("learner_id", "started_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_sessions_learner_started_idx"
  ON "lesson_sessions" ("learner_id", "started_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_user_id_idx"
  ON "audit_events" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_on_behalf_of_id_idx"
  ON "audit_events" ("on_behalf_of_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_tenant_created_idx"
  ON "audit_events" ("tenant_id", "created_at");
