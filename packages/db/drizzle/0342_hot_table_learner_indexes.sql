-- B14 (G-031): learner/tenant indexes on the hottest session tables, plus the
-- actor indexes the audit governance reads filter on.
--
-- Query audit (what each index serves — no application query changes):
--   tutor_sessions   — services/tutor-svc/src/routes/chat.ts
--                      GET /api/tutor/sessions/:learnerId filters learner_id
--                      ONLY, ORDER BY started_at DESC LIMIT 20; the only
--                      existing index is tutor_sessions_curriculum_version_idx
--                      (0182), so every read is a seq scan over the fastest-
--                      growing table. learner_id LEADS the composite: the hot
--                      query carries no tenant_id, and Postgres 16 has no
--                      skip scan, so a tenant-leading index could never serve
--                      it. A learner belongs to exactly one tenant, so the
--                      tenant-scoped variants (learning-svc filters learner_id
--                      AND tenant_id together) are equally served — the tenant
--                      predicate filters rows that already share one tenant.
--   lesson_sessions  — same shape (learner history reads in learning-svc);
--                      existing indexes cover delivery_mode / pacing_plan_id /
--                      curriculum_version_id only, never learner_id.
--   audit_events     — v1 chain table has only idx_audit_events_seq (0005).
--                      services/audit-svc/src/routes/governance.ts filters
--                      user_id OR on_behalf_of_id (DSAR erase/export), and
--                      tenant-scoped review reads scan by tenant + time.
--                      Postgres answers the OR with a BitmapOr only when BOTH
--                      columns are indexed, so on_behalf_of_id gets its own
--                      index alongside the user_id one the gap names.
--
-- Safe on populated tables: additive CREATE INDEX IF NOT EXISTS only — no
-- rewrites, no backfills. This runs inside the drizzle migrator's transaction,
-- so CONCURRENTLY is not available here (repo convention, see 0231). A plain
-- CREATE INDEX takes SHARE lock: reads continue, writes block for the build.
-- tutor_sessions / lesson_sessions / audit_events are the large ones — for
-- production, pre-create the SAME indexes CONCURRENTLY out of band first
-- (docs/devops/runbook-hot-indexes-2026-10.md); IF NOT EXISTS then makes each
-- statement below a no-op.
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
