-- D18 Gate B Proposal 3: human-readable case numbers (SUP-NNNNNN) + first_response_at SLA timestamp.
-- Additive migration; backfills existing support_tickets deterministically by (created_at, id).

CREATE SEQUENCE IF NOT EXISTS "support_ticket_number_seq" START WITH 1 INCREMENT BY 1;

ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "case_number" text,
  ADD COLUMN IF NOT EXISTS "first_response_at" timestamptz;

WITH numbered AS (
  SELECT id, nextval('support_ticket_number_seq') AS seq_num
  FROM (
    SELECT id
    FROM "support_tickets"
    WHERE "case_number" IS NULL
    ORDER BY "created_at" ASC, "id" ASC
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
