-- Workstream A3 (GL-A3-6) — the first-class legal-hold entity.
--
-- Legal hold was modeled twice, incompletely: a boolean on retention
-- policies and a caller-supplied {districtId, reason, expiresAt} blob in
-- the deletion-request BODY — i.e. the requester asserted whether a hold
-- existed, and nothing durable said otherwise. This table is the one
-- authoritative record: scoped (tenant / district / learner), with
-- custodian + matter provenance, an explicit release lifecycle (released,
-- by whom, why — a hold never just disappears), and optional expiry.
-- Active = not released AND not expired. Retention under an active hold is
-- authorized by the `legal-hold` purpose in the contracts DATA_PURPOSES
-- vocabulary; deletion workflows must consult this table server-side and
-- ignore caller-asserted holds.
CREATE TABLE IF NOT EXISTS "legal_holds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "scope_type" varchar(20) NOT NULL,
  "scope_id" varchar(128) NOT NULL,
  "reason" text NOT NULL,
  "matter_ref" varchar(255),
  "custodian" varchar(255) NOT NULL,
  "placed_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp,
  "released_at" timestamp,
  "released_by" varchar(255),
  "release_reason" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_holds_scope_idx"
  ON "legal_holds" ("tenant_id", "scope_type", "scope_id");
