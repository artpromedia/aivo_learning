-- BX04 adversarial-review fixes: DB-level idempotency for engagement awards.
-- Owner: engagement-svc. Additive, plus a one-off duplicate cleanup so the
-- new unique indexes can build on databases that already raced.
--
-- 1. badges — one badge per (learner, badge_type). The badge row doubles as
--    the idempotency key for the internal level events
--    (`level_up:<subject>:<to>` / `caught_up:<subject>`) and for the
--    deterministic BADGE_RULES, but the writers were select-then-insert with
--    no constraint, so concurrent deliveries could land duplicate badges and
--    double milestone XP. Pre-existing duplicates collapse onto the
--    earliest-earned row (ties broken by id) before the index builds.
-- 2. leaderboard_entries — uq_leaderboard_learner_scope is a plain UNIQUE
--    (NULLs distinct), so the global rows (scope_id IS NULL) never conflicted:
--    every award's onConflictDoNothing insert added a fresh row and weekly_xp
--    froze at each row's insert-time value. The partial unique index over the
--    NULL-scope rows is the conflict target that makes the global upsert a
--    real upsert. Duplicates collapse onto the most recently updated row.
DELETE FROM "badges" dup
  USING "badges" keep
  WHERE dup."learner_id" = keep."learner_id"
    AND dup."badge_type" = keep."badge_type"
    AND dup."id" <> keep."id"
    AND (dup."earned_at" > keep."earned_at"
         OR (dup."earned_at" = keep."earned_at" AND dup."id" > keep."id"));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "badges_learner_badge_type_uidx"
  ON "badges" USING btree ("learner_id","badge_type");
--> statement-breakpoint
DELETE FROM "leaderboard_entries" dup
  USING "leaderboard_entries" keep
  WHERE dup."learner_id" = keep."learner_id"
    AND dup."scope" = keep."scope"
    AND dup."scope_id" IS NULL
    AND keep."scope_id" IS NULL
    AND dup."id" <> keep."id"
    AND (dup."updated_at" < keep."updated_at"
         OR (dup."updated_at" = keep."updated_at" AND dup."id" > keep."id"));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "leaderboard_learner_scope_null_uidx"
  ON "leaderboard_entries" USING btree ("learner_id","scope")
  WHERE "scope_id" IS NULL;
