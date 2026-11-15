-- P14 + O21: a seven-day grace for tutor add-ons whose grace had already
-- run out (or never had an end) when the grace-expiry release first reaches
-- a database. Owner decision 2026-11-15: "provision a 7day grace period".
--
-- Before this release nothing ended a tutor add-on's grace: a row in
-- `grace_period` granted its tutor whatever `grace_ends_at` said. The release
-- makes every reader decide through isTutorAddonGranting
-- (packages/billing-entitlements/src/status.ts), which stops granting at
-- `grace_ends_at`, and billing-svc's daily `billing.addon-grace-expiry` job
-- (src/jobs/addon-grace-expiry.ts) moves lapsed rows to `expired`. Deployed
-- alone, that would cut off at once every add-on whose grace ended while
-- nothing enforced it (P14), and keep granting for ever every legacy grace row
-- with a NULL end (O21). This migration gives exactly those rows seven days
-- counted from the moment it runs in that environment; after that the normal
-- rule and the job end them, with the job's one audit event per tenant.
--
-- Rows changed: `tutor_subscriptions` rows in grace whose `grace_ends_at` is
-- NULL or not after now (the job's own boundary: a row whose end has been
-- reached no longer grants). Only `grace_ends_at` changes; the table has no
-- updated_at, and `deactivated_at` keeps the time the grace began, as the
-- job expects. Untouched: a grace that still has time left (never shortened),
-- and every row not in grace (`active` is not touched; `expired`, `canceled`,
-- `inactive` are never revived).
--
-- Status spelling: every writer stores the literal `grace_period`
-- (webhooks.ts, reconciliationService.ts, tutor-svc routes/store.ts, 0030),
-- but every reader normalizes the stored value first
-- (normalizeTutorSubscriptionStatus: case- and whitespace-insensitive), so a
-- hand-edited ` Grace_Period ` row is read as in grace too and, with a NULL
-- end, would grant for ever. No writer is known to store another spelling,
-- but the match is the readers' reading so such a row cannot keep granting
-- for ever: lower case, trimmed of exactly the characters JavaScript's
-- String.prototype.trim() strips (ASCII TAB LF VT FF CR SPACE, and on a UTF8
-- database also U+00A0, U+1680, U+2000-U+200A, U+2028, U+2029, U+202F,
-- U+205F, U+3000, U+FEFF), spelled with chr() because E'\v' is a plain `v`
-- in PostgreSQL (a status `vgrace_periodv` reads `inactive` and must not
-- match). lower() has no non-ASCII character that folds into the letters of
-- `grace_period` (only U+212A KELVIN SIGN folds to ASCII, to `k`). It keeps its
-- spelling, so the job (exact match) does not expire it, but the readers stop
-- granting it at the new end. The NOTICE counts such rows separately so
-- support can correct their spelling.
--
-- Time: `grace_ends_at` is timestamp WITHOUT time zone holding UTC wall time
-- (drizzle writes Date.toISOString()); both sides are computed with
-- `now() AT TIME ZONE 'UTC'` (0284 precedent), never the session TimeZone.
--
-- Evidence: the counts are printed (RAISE NOTICE) into the migrate log. No
-- row is written to the hash-chained audit tables from SQL: the repository
-- has no convention for a migration recording a data backfill there (no
-- earlier migration does), and the expiry job audits each tenant when the
-- provisioned grace ends.
--
-- Re-run: a provisioned row ends after now, so a second run changes nothing
-- until a grace lapses again. Safe on an empty table (counts are 0).
DO $$
DECLARE
  provision_at timestamp := now() AT TIME ZONE 'UTC';
  provision_until timestamp := (now() AT TIME ZONE 'UTC') + interval '7 days';
  changed_rows bigint := 0;
  changed_tenants bigint := 0;
  noncanonical_rows bigint := 0;
  -- The readers' trim set (String.prototype.trim()); see "Status spelling".
  trim_set text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32);
BEGIN
  IF current_setting('server_encoding') = 'UTF8' THEN
    trim_set := trim_set || chr(160) || chr(5760)
      || chr(8192) || chr(8193) || chr(8194) || chr(8195) || chr(8196) || chr(8197)
      || chr(8198) || chr(8199) || chr(8200) || chr(8201) || chr(8202)
      || chr(8232) || chr(8233) || chr(8239) || chr(8287) || chr(12288) || chr(65279);
  END IF;
  WITH provisioned AS (
    UPDATE "tutor_subscriptions"
       SET "grace_ends_at" = provision_until
     WHERE lower(btrim("status", trim_set)) = 'grace_period'
       AND ("grace_ends_at" IS NULL OR "grace_ends_at" <= provision_at)
    RETURNING "tenant_id", "status"
  )
  SELECT count(*),
         count(DISTINCT "tenant_id"),
         count(*) FILTER (WHERE "status" <> 'grace_period')
    INTO changed_rows, changed_tenants, noncanonical_rows
    FROM provisioned;
  RAISE NOTICE '0412_tutor_addon_grace_provision: % tutor add-on row(s) across % tenant(s) given seven days of grace, until % UTC (% with a non-canonical status spelling)',
    changed_rows, changed_tenants, provision_until, noncanonical_rows;
END
$$;
