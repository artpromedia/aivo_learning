-- DOWN migration for journaled migration 0358_speech_eval_attempts
-- Reverses: drizzle/0358_speech_eval_attempts.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops every recorded speech attempt (evidence + transcripts; raw
-- audio was never stored). Restore path: rows are exported by migrate-down
-- (destructive-exports.json) before the drop.

DROP TABLE IF EXISTS "speech_eval_attempts";
