-- D18 Gate B Proposal 3: human-readable case numbers (SUP-NNNNNN) + first_response_at SLA timestamp.
-- Additive migration; backfills existing support_tickets deterministically by (created_at, id).
-- S9 (2026-12-15, B6.1): Edited in place after staging applied 0513 (production is at 0511, so a
-- later migration cannot run before 0513 fails in the same transaction). The backfill skips rows
-- whose user_id is under a privacy_erasure_fences row (matching aivo_check_privacy_fence: same
-- tenant, or a ticket with no tenant_id) so UPDATE does not fail with SQLSTATE 23514
-- (subject_erasure_fenced). On staging, Drizzle skips already-applied 0513 and
-- backfill-drizzle-journal.mjs --expect-clean stays clean with one informational hash-differs note
-- for 0513_support_tickets_case_number_and_sla.

CREATE SEQUENCE IF NOT EXISTS "support_ticket_number_seq" START WITH 1 INCREMENT BY 1;

ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "case_number" text,
  ADD COLUMN IF NOT EXISTS "first_response_at" timestamptz;

WITH numbered AS (
  SELECT id, nextval('support_ticket_number_seq') AS seq_num
  FROM (
    SELECT t.id
    FROM "support_tickets" t
    WHERE t."case_number" IS NULL
      AND (
        t."user_id" IS NULL
        OR to_regclass('public.privacy_erasure_fences') IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM "public"."privacy_erasure_fences" f
          WHERE f."subject_id" = t."user_id"
            AND (t."tenant_id" IS NULL OR f."tenant_id" = t."tenant_id")
        )
      )
    ORDER BY t."created_at" ASC, t."id" ASC
  ) ordered
)
UPDATE "support_tickets" t
SET "case_number" = 'SUP-' || lpad(n.seq_num::text, 6, '0')
FROM numbered n
WHERE t.id = n.id;

ALTER TABLE "support_tickets"
  ALTER COLUMN "case_number" SET DEFAULT ('SUP-' || lpad(nextval('support_ticket_number_seq')::text, 6, '0'));

CREATE UNIQUE INDEX IF NOT EXISTS "idx_support_tickets_case_number"
  ON "support_tickets" ("case_number")
  WHERE "case_number" IS NOT NULL;
