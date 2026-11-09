-- task-support@v1 — per-dimension evidence receipts for banked domain
-- responses (word problems, sentence construction, tense/time).
-- Owner: learning-svc (export + erase through learning-data-lifecycle).
--
-- `evidence` is the server-derived receipt for ONE attempt: which
-- dimensions were demonstrated / not demonstrated / uncertain / not
-- assessed, the demand actually evidenced (recognition, reconstruction,
-- cued formulation, independent generation, transfer), independence per
-- dimension after the server's assistance ledger, scorer version and
-- qualification. It is written in the same transaction as the attempt and
-- never by a client. `plan_version` binds the attempt to the adaptive plan
-- revision it was composed against. Both NULL on rows written before this
-- migration and on non-task-support schemas.
ALTER TABLE "domain_item_responses" ADD COLUMN IF NOT EXISTS "evidence" jsonb;
--> statement-breakpoint
ALTER TABLE "domain_item_responses" ADD COLUMN IF NOT EXISTS "plan_version" integer;
--> statement-breakpoint
-- Entry-stage resolution reads a learner's latest receipts per item.
CREATE INDEX IF NOT EXISTS "idx_domain_item_responses_learner_item" ON "domain_item_responses" ("tenant_id", "learner_id", "item_id", "created_at");
