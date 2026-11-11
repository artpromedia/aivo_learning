-- Consent decisions: who decided, under which policy, and ONE active decision
-- per authority (apps/web BFF consent ledger; server/services/compliance/consent.ts).
--
-- WHY. A grant always inserted a new active row, and a withdrawal closed only
-- the NEWEST active row — so a learner who had been granted twice (onboarding,
-- then the privacy page; or a retried request) stayed consented after the
-- guardian withdrew. Nothing recorded whether a row was a guardian's consent
-- or the district's permission, or which consent policy it was given under.
--
--   consents.decision_authority  'guardian' (a guardian of the learner decided)
--                                | 'district' (the organisation's permission,
--                                method district_authority). Two different
--                                facts, kept apart.
--   consents.policy_version      the consent policy the decision was recorded
--                                under. NULL = recorded before 0073 (not known,
--                                never guessed).
--   consents.superseded_by       the decision that replaced this one.
--   consents.status              gains 'superseded' (replaced by a newer
--                                decision of the same authority; not active).
--   consent_events.*             the ledger records the authority, the policy
--                                version and the consent row each event is about.
--
-- EXISTING ROWS (a data change, recorded in the append-only consent_events
-- ledger with actor 'migration:0073'):
--   1. method = 'district_authority' is the district's permission.
--   2. Duplicate ACTIVE decisions of one authority for one learner: the newest
--      stays; its scope becomes the UNION of the group's scopes (the effective
--      scope has always been the union across active rows, so no permission
--      is widened or narrowed); the others become 'superseded' and point at it.
--   3. The partial unique index then makes "one active decision per authority"
--      the database's rule.
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "decision_authority" text DEFAULT 'guardian' NOT NULL;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "policy_version" text;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "superseded_by" text;
--> statement-breakpoint
ALTER TABLE "consent_events" ADD COLUMN IF NOT EXISTS "decision_authority" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "consent_events" ADD COLUMN IF NOT EXISTS "policy_version" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "consent_events" ADD COLUMN IF NOT EXISTS "consent_id" text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE "consents" SET "decision_authority" = 'district' WHERE "method" = 'district_authority';
--> statement-breakpoint
WITH ranked AS (
  SELECT c."id",
         first_value(c."id") OVER w AS kept_id,
         count(*) OVER (PARTITION BY c."tenant_id", c."learner_id", c."decision_authority") AS n
    FROM "consents" c
   WHERE c."status" = 'active' AND c."revoked_at" IS NULL
  WINDOW w AS (PARTITION BY c."tenant_id", c."learner_id", c."decision_authority" ORDER BY c."granted_at" DESC, c."id" DESC)
), tokens AS (
  SELECT r.kept_id, btrim(t.token) AS token
    FROM ranked r
    JOIN "consents" c ON c."id" = r."id"
    CROSS JOIN LATERAL unnest(string_to_array(c."scope", ',')) AS t(token)
   WHERE r.n > 1 AND btrim(t.token) <> ''
), unioned AS (
  SELECT kept_id, string_agg(DISTINCT token, ',' ORDER BY token) AS scope FROM tokens GROUP BY kept_id
)
UPDATE "consents" c SET "scope" = u.scope FROM unioned u WHERE c."id" = u.kept_id;
--> statement-breakpoint
WITH ranked AS (
  SELECT c."id", c."tenant_id", c."learner_id", c."guardian_id", c."method", c."scope", c."decision_authority",
         first_value(c."id") OVER w AS kept_id,
         row_number() OVER w AS rn
    FROM "consents" c
   WHERE c."status" = 'active' AND c."revoked_at" IS NULL
  WINDOW w AS (PARTITION BY c."tenant_id", c."learner_id", c."decision_authority" ORDER BY c."granted_at" DESC, c."id" DESC)
)
INSERT INTO "consent_events"
  ("id", "tenant_id", "learner_id", "guardian_id", "event", "method", "scope", "actor_id", "decision_authority", "consent_id")
SELECT gen_random_uuid()::text, r."tenant_id", r."learner_id", r."guardian_id", 'superseded', r."method", r."scope",
       'migration:0073', r."decision_authority", r."id"
  FROM ranked r
 WHERE r.rn > 1;
--> statement-breakpoint
WITH ranked AS (
  SELECT c."id",
         first_value(c."id") OVER w AS kept_id,
         row_number() OVER w AS rn
    FROM "consents" c
   WHERE c."status" = 'active' AND c."revoked_at" IS NULL
  WINDOW w AS (PARTITION BY c."tenant_id", c."learner_id", c."decision_authority" ORDER BY c."granted_at" DESC, c."id" DESC)
)
UPDATE "consents" c
   SET "status" = 'superseded', "revoked_at" = now(), "superseded_by" = r.kept_id
  FROM ranked r
 WHERE c."id" = r."id" AND r.rn > 1;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "consent_one_active_per_authority_uq"
  ON "consents" USING btree ("tenant_id","learner_id","decision_authority")
  WHERE "status" = 'active';
