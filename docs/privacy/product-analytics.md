# First-party product analytics — privacy pack

The activation/subscription funnel measurement for AIVO mobile. No third-party
analytics SDK exists on any client (verifiable: `apps/mobile/package.json`
carries no Firebase Analytics, Amplitude, Mixpanel, AppsFlyer, Adjust or
Segment dependency, and `check-mobile-audit` + the store review package
document the dependency list). This document is the retention/deletion
disclosure the store data-safety declarations reference.

## What is collected

Versioned, closed-vocabulary funnel events (`apps/web/src/lib/product-analytics.ts`
— the single shared contract): step/screen identifiers, auth-method CATEGORY,
duration BUCKETS (raw times never leave the device), error CATEGORIES, plan
identifier, purchase rail, resume count, experiment id/variant, plus platform,
app version, build number and locale. Every property is enum- or
pattern-checked; a batch carrying any unknown or prohibited key is rejected
WHOLE at the intake (`/api/product-analytics`) — nothing partial lands.

## What is structurally impossible

Child names, adult names/emails in payloads, dates of birth, precise ages,
diagnoses/disabilities, IEP data, assessment answers, learner-linked scores,
tutor conversations, homework content, audio/image/document content,
care-team names, free text, advertising identifiers, device fingerprints, and
model prompts/responses. These are not "not collected by policy" — the
payload vocabulary cannot represent them, and key names matching those
categories are rejected by name (`PROHIBITED_KEY_FRAGMENTS`), so a leaking
client build fails loudly in CI/staging.

## Identity model

- The analytics subject is a RANDOM activation-session identifier minted on
  the device (`aivo.analytics.session`). It is never a learner id and is not
  derivable from one.
- Learner ids are NEVER analytics subjects. Learner PIN sessions emit nothing,
  and the intake enforces it server-side: a batch sent under any resolved
  learner session is acknowledged and dropped before any write (BE-11).
- Adult linkage (`user_id`) is attached SERVER-side from the resolved session
  when one exists — the client never transmits identity in the payload — and
  exists only for lifecycle measurement (day-N returns, trial→paid). Access
  to rows is service-internal; the reporting route
  (`/api/product-analytics/funnel`, `audit:read`-gated) serves AGGREGATES
  ONLY.

## Retention and deletion

- Retention: `PRODUCT_ANALYTICS_RETENTION_DAYS` (400 days) — `sweepExpired`
  deletes rows whose SERVER intake time (`created_at`) is older. The
  client-supplied event time (`occurred_at`) is informational, clamped to
  intake, and never decides expiry (BE-11).
- Offline client queue: bounded (200 events, drop-oldest) and expires after
  72 h; a queue that cannot deliver drops data, never grows.
- Account deletion: creating an account-deletion request IMMEDIATELY and
  IRREVERSIBLY de-links every event tied to the account
  (`purgeUserLinkage` NULLs `user_id`; the session id was random, so nothing
  can re-associate the rows). The anonymous aggregate survives — this is the
  "removes or irreversibly aggregates" branch of the policy. Cancelling the
  deletion request does NOT restore linkage, by design.

## Separation from security/operational logs

Product analytics rows live in their own tables
(`product_analytics_events`, `analytics_experiment_*`) and never feed the
audit chain; the audit chain (governed evidence, different retention
obligations) never feeds analytics. The crash pipeline (`/api/client-errors`)
remains separate and identity-free.

## Experiments

Adults only; subject = the anonymous session. Assignment is SERVER-side
(`/api/product-analytics/experiment`), deterministic and stable per session.
Inactive/unknown experiments answer `control, active:false` — the kill switch
— and the client renders the default WITHOUT emitting an exposure event.
Exposure (`experimentId`/`variant` props) is emitted only after the variant
actually renders. Prohibited experiment classes (enforced by review — the
registry rows carry `metrics_doc` for exactly this): no child profiling, no
manipulative/deceptive variants, no hiding Free, no consent-wording tests.

## Delivery properties

Batched, HTTPS, bounded queue with drop-oldest backpressure, client + server
idempotency (unique key per event — retried batches are exactly-once), total
rejection of invalid batches, no URLs (token-bearing or otherwise) in any
property, and a hard rule enforced by construction: ANALYTICS FAILURES NEVER
BLOCK PRODUCT USE — every client entry point is fire-and-forget and
swallow-on-error (`apps/mobile/src/analytics/productAnalytics.ts`).
