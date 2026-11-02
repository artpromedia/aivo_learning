-- RT-08 sales workflow, part 1: deals and versioned quotes (admin-svc).
--
-- A deal belongs to a lead (lead_submissions). Its `kind` is `new` (a first
-- contract), `expansion` (more seats on an existing contract) or `renewal`
-- (a new term); the latter two name the active order they build on
-- (`base_order_id`, FK added in 0378). One lead has at most one OPEN deal. The CRM lead status stays
-- where it is and is never written by this workflow: "won" on a lead is
-- not quote acceptance, not commercial authorization, not fulfillment and
-- not activation.
--
-- A quote revision is priced by the server from the plan catalog when it is
-- saved, and carries the per-learner collaboration limits the contract will
-- be provisioned with. Once it leaves `draft` its priced content is immutable; the
-- trigger below refuses any change to it and allows only the transitions
--   draft  → issued | superseded
--   issued → accepted | superseded | expired
-- and refuses deleting any quote that is not a draft.
CREATE TABLE IF NOT EXISTS "sales_deals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lead_id" uuid NOT NULL REFERENCES "lead_submissions"("id") ON DELETE RESTRICT,
  "version" integer DEFAULT 1 NOT NULL,
  "sales_owner_id" varchar(255),
  "contracting_organization" varchar(255) NOT NULL,
  "payer" varchar(255) NOT NULL,
  "recipients" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "pipeline" varchar(20) DEFAULT 'discovery' NOT NULL,
  "kind" varchar(16) DEFAULT 'new' NOT NULL,
  "base_order_id" uuid,
  "lost_reason" text,
  "closed_at" timestamp with time zone,
  "closed_by" varchar(128),
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sales_deals_pipeline_check"
    CHECK ("pipeline" IN ('discovery', 'quoting', 'negotiation', 'closed_won', 'closed_lost')),
  CONSTRAINT "sales_deals_version_check" CHECK ("version" >= 1),
  CONSTRAINT "sales_deals_kind_check" CHECK ("kind" IN ('new', 'expansion', 'renewal')),
  CONSTRAINT "sales_deals_base_order_check" CHECK (("kind" = 'new') = ("base_order_id" IS NULL)),
  CONSTRAINT "sales_deals_lost_reason_check" CHECK (("pipeline" = 'closed_lost') = ("lost_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_deals_one_open_per_lead_uq"
  ON "sales_deals" ("lead_id") WHERE "pipeline" NOT IN ('closed_won', 'closed_lost');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sales_deals_lead_created"
  ON "sales_deals" ("lead_id", "created_at", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_quotes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "deal_id" uuid NOT NULL REFERENCES "sales_deals"("id") ON DELETE RESTRICT,
  "revision" integer NOT NULL,
  "status" varchar(16) DEFAULT 'draft' NOT NULL,
  "lines" jsonb NOT NULL,
  "currency" varchar(3) NOT NULL,
  "total_minor" bigint NOT NULL,
  "term_start" date NOT NULL,
  "term_end" date NOT NULL,
  "billing" varchar(20) NOT NULL,
  "net_terms_days" integer,
  "po_reference" varchar(128),
  "collaboration_limits" jsonb NOT NULL,
  "validation" jsonb NOT NULL,
  "catalog_version" varchar(40) NOT NULL,
  "price_digest" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone,
  "issued_at" timestamp with time zone,
  "issued_by" varchar(128),
  "accepted_at" timestamp with time zone,
  "accepted_by" varchar(128),
  "customer_signatory" varchar(255),
  "acceptance_reference" varchar(128),
  "superseded_at" timestamp with time zone,
  "superseded_by_quote_id" uuid,
  "expired_at" timestamp with time zone,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sales_quotes_status_check"
    CHECK ("status" IN ('draft', 'issued', 'accepted', 'superseded', 'expired')),
  CONSTRAINT "sales_quotes_billing_check" CHECK ("billing" IN ('card', 'invoice_net_terms')),
  CONSTRAINT "sales_quotes_net_terms_check"
    CHECK (("billing" = 'invoice_net_terms') = ("net_terms_days" IS NOT NULL)),
  CONSTRAINT "sales_quotes_term_check" CHECK ("term_end" > "term_start"),
  CONSTRAINT "sales_quotes_revision_check" CHECK ("revision" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_quotes_deal_revision_uq"
  ON "sales_quotes" ("deal_id", "revision");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_quotes_one_accepted_per_deal_uq"
  ON "sales_quotes" ("deal_id") WHERE "status" = 'accepted';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "sales_quotes_guard"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'draft' THEN
      RAISE EXCEPTION 'sales_quotes: quote % is %, only drafts can be deleted', OLD."id", OLD."status"
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" <> 'draft' AND (
       NEW."deal_id" IS DISTINCT FROM OLD."deal_id"
    OR NEW."revision" IS DISTINCT FROM OLD."revision"
    OR NEW."lines" IS DISTINCT FROM OLD."lines"
    OR NEW."currency" IS DISTINCT FROM OLD."currency"
    OR NEW."total_minor" IS DISTINCT FROM OLD."total_minor"
    OR NEW."term_start" IS DISTINCT FROM OLD."term_start"
    OR NEW."term_end" IS DISTINCT FROM OLD."term_end"
    OR NEW."billing" IS DISTINCT FROM OLD."billing"
    OR NEW."net_terms_days" IS DISTINCT FROM OLD."net_terms_days"
    OR NEW."po_reference" IS DISTINCT FROM OLD."po_reference"
    OR NEW."collaboration_limits" IS DISTINCT FROM OLD."collaboration_limits"
    OR NEW."validation" IS DISTINCT FROM OLD."validation"
    OR NEW."catalog_version" IS DISTINCT FROM OLD."catalog_version"
    OR NEW."price_digest" IS DISTINCT FROM OLD."price_digest"
    OR NEW."expires_at" IS DISTINCT FROM OLD."expires_at"
    OR NEW."issued_at" IS DISTINCT FROM OLD."issued_at"
    OR NEW."issued_by" IS DISTINCT FROM OLD."issued_by"
  ) THEN
    RAISE EXCEPTION 'sales_quotes: quote % is %, its priced content is immutable', OLD."id", OLD."status"
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."status" IS DISTINCT FROM OLD."status" AND NOT (
       (OLD."status" = 'draft' AND NEW."status" IN ('issued', 'superseded'))
    OR (OLD."status" = 'issued' AND NEW."status" IN ('accepted', 'superseded', 'expired'))
  ) THEN
    RAISE EXCEPTION 'sales_quotes: transition % -> % is not allowed (quote %)', OLD."status", NEW."status", OLD."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sales_quotes_guard" ON "sales_quotes";
--> statement-breakpoint
CREATE TRIGGER "sales_quotes_guard" BEFORE UPDATE OR DELETE ON "sales_quotes"
  FOR EACH ROW EXECUTE FUNCTION "sales_quotes_guard"();
