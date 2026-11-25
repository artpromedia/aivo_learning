-- Reviewed Finance mappings only. Migration deliberately infers no book from a tenant,
-- no beneficiary from a student, and no FX rate from locale. See the operator handoff.
CREATE TABLE billing_refund_books (
  book_id uuid PRIMARY KEY,
  active boolean NOT NULL DEFAULT false,
  attestation_ref text NOT NULL CHECK (length(trim(attestation_ref)) BETWEEN 1 AND 200)
);
--> statement-breakpoint
-- The canonical payer/contract exposure group joins all related provider customers
-- in this issuing book. No automatic mapping of a customer to an unverified book.
CREATE TABLE billing_refund_payers (
  customer_ref text PRIMARY KEY CHECK (length(trim(customer_ref)) BETWEEN 1 AND 255),
  book_id uuid NOT NULL REFERENCES billing_refund_books,
  exposure_group uuid NOT NULL,
  attestation_ref text NOT NULL CHECK (length(trim(attestation_ref)) BETWEEN 1 AND 200),
  UNIQUE (customer_ref,book_id,exposure_group)
);
--> statement-breakpoint
CREATE INDEX billing_refund_related_idx ON billing_refund_payers(book_id,exposure_group);
--> statement-breakpoint
-- Rate units are USD cents per provider minor unit. Copy the rational and source
-- into every intent, including currencies with zero or three minor decimal places.
CREATE TABLE billing_refund_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES billing_refund_books,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$' AND currency <> 'USD'),
  usd_cents_numerator bigint NOT NULL CHECK(usd_cents_numerator > 0),
  minor_denominator bigint NOT NULL CHECK(minor_denominator > 0),
  valid_from timestamptz NOT NULL,
  valid_until timestamptz NOT NULL CHECK(valid_until > valid_from),
  source_ref text NOT NULL CHECK(length(trim(source_ref)) BETWEEN 1 AND 200),
  UNIQUE(book_id,currency,valid_from)
);
--> statement-breakpoint
CREATE TABLE billing_staff_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id),
  maker_id uuid NOT NULL,
  operation_key uuid NOT NULL,
  body_hash text NOT NULL CHECK (body_hash ~ '^[0-9a-f]{64}$'),
  action_hash text NOT NULL CHECK (action_hash ~ '^[0-9a-f]{64}$'),
  charge_ref text NOT NULL,
  customer_ref text NOT NULL,
  book_id uuid NOT NULL,
  exposure_group uuid NOT NULL,
  amount_minor bigint NOT NULL CHECK(amount_minor > 0 AND amount_minor <= 9007199254740991),
  currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
  quote_ref text NOT NULL,
  quote_numerator bigint NOT NULL CHECK(quote_numerator > 0),
  quote_denominator bigint NOT NULL CHECK(quote_denominator > 0),
  usd_cents bigint NOT NULL CHECK(usd_cents > 0),
  reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  policy_version text NOT NULL,
  approval_id uuid,
  state text NOT NULL CHECK(state IN ('pendingApproval','queued','sending','providerPending','settled','failed','expired')),
  provider_ref text UNIQUE,
  provider_state text,
  provider_at timestamptz,
  receipt_id uuid,
  rev integer NOT NULL DEFAULT 1 CHECK(rev > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  first_submit_at timestamptz,
  submit_revision integer CHECK(submit_revision > 0),
  CHECK ((first_submit_at IS NULL) = (submit_revision IS NULL)),
  FOREIGN KEY(customer_ref,book_id,exposure_group)
    REFERENCES billing_refund_payers(customer_ref,book_id,exposure_group),
  UNIQUE(maker_id,operation_key)
);
--> statement-breakpoint
CREATE INDEX billing_staff_refunds_exposure_idx ON billing_staff_refunds(book_id,exposure_group,state,created_at);
--> statement-breakpoint
-- Webhooks may arrive before the request returns. A durable event receipt names the
-- provider's refund and its status after re-fetch. Never marks accounting revenue.
CREATE TABLE billing_staff_refund_events (
  event_ref text PRIMARY KEY,
  refund_id uuid NOT NULL REFERENCES billing_staff_refunds,
  provider_ref text NOT NULL,
  provider_state text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now()
);
