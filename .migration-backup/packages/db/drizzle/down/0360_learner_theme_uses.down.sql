-- DOWN migration for journaled migration 0360_learner_theme_uses
-- Reverses: drizzle/0360_learner_theme_uses.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Dropping the table loses the fatigue window: the next sessions may repeat
-- a recently used theme until new uses accumulate. No other consumer reads
-- these rows.
DROP TABLE IF EXISTS "learner_theme_uses";
