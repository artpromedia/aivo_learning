-- Support view session: pre-session consent requests (owner request,
-- 2026-11-25). Owner: identity-svc.
--
-- Before a support view session starts, the assigned support agent of an
-- open workforce support case may ask the person the case is about for
-- consent: the subject themselves, or the current guardian when the subject
-- is a minor learner (the rule identity-svc's support consent grant and
-- durable support session already apply). One row per request. The request
-- itself grants nothing: a GRANTED decision is the subject-side caller
-- writing an ordinary SUPPORT_IMPERSONATION consent_records row (consent_id),
-- which the existing view-session start then requires and re-checks.
--
-- Status is derived on every read and never stored as a flag:
--   pending   no decision and expires_at is still ahead;
--   expired   no decision by expires_at, or the granted consent ran out;
--   declined  the consenter declined;
--   granted   the consenter granted and the consent is still live;
--   revoked   the granted consent was revoked (DELETE /api/impersonation/consents/:id).
-- Not a learner key: the subject is a user id (subject_user_id), and the
-- consenter is the subject or the guardian named at request time; a decision
-- re-checks that relationship. No narrative, case title or staff note is
-- stored here. Reversible: down/0452_support_view_consent_requests.down.sql.
CREATE TABLE IF NOT EXISTS "support_view_consent_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "case_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "subject_user_id" uuid NOT NULL,
  "consenter_user_id" uuid NOT NULL,
  "consenter_relationship" text NOT NULL CHECK ("consenter_relationship" IN ('subject','guardian')),
  "requested_by_staff_id" uuid NOT NULL,
  "requested_assignment_id" uuid NOT NULL,
  "reason_code" varchar(120) NOT NULL,
  "duration_seconds" integer NOT NULL CHECK ("duration_seconds" BETWEEN 60 AND 86400),
  "expires_at" timestamptz NOT NULL,
  "decision" text CHECK ("decision" IN ('granted','declined')),
  "decided_at" timestamptz,
  "decided_by_user_id" uuid,
  "consent_id" uuid,
  "idempotency_digest" varchar(64) NOT NULL,
  "request_digest" varchar(64) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "support_view_consent_requests_decided_ck" CHECK (("decision" IS NULL) = ("decided_at" IS NULL) AND ("decision" IS NULL) = ("decided_by_user_id" IS NULL)),
  CONSTRAINT "support_view_consent_requests_consent_ck" CHECK ((coalesce("decision", '') = 'granted') = ("consent_id" IS NOT NULL)),
  CONSTRAINT "support_view_consent_requests_expiry_ck" CHECK ("expires_at" > "created_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_support_view_consent_requests_idempotency" ON "support_view_consent_requests" ("requested_by_staff_id","idempotency_digest");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_support_view_consent_requests_consent" ON "support_view_consent_requests" ("consent_id") WHERE "consent_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_view_consent_requests_case" ON "support_view_consent_requests" ("case_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_view_consent_requests_consenter" ON "support_view_consent_requests" ("consenter_user_id","created_at");
