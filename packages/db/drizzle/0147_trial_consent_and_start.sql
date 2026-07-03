-- =============================================================================
-- Parent trial subscriptions: durable trial-conversion consent + trial start.
--
--  `subscriptions` gains three nullable columns (no backfill required —
--  rows without them predate the feature):
--    trial_started_at                 — Stripe subscription.trial_start,
--                                       persisted so the 30-day window is
--                                       provable and dashboards can show
--                                       elapsed trial time
--    trial_consented_at               — when the parent accepted the trial
--                                       auto-conversion terms ("charge my
--                                       card when the trial ends unless I
--                                       cancel"), stamped from the Stripe
--                                       subscription metadata written at
--                                       Checkout creation
--    trial_consent_terms_version      — the plan-catalog version those terms
--                                       described (PLAN_CATALOG_VERSION at
--                                       acceptance)
-- =============================================================================

ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "trial_started_at" timestamp;
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "trial_consented_at" timestamp;
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "trial_consent_terms_version" varchar(40);
