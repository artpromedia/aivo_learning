# Coupon & Promotion System

_Last updated: 2026-07-02 (coupon-hardening pass)_

Aivo's coupon engine is a single canonical system in **billing-svc** that powers
both **pilot access codes** (full-platform access for districts, schools,
NGOs/nonprofits/foundations, sponsored programs, and families) and
**promotional codes** (checkout discounts and direct subscription grants).
Every redemption creates durable state — entitlements, subscriptions, seat
caps, ledger rows, and audit events. Nothing here is frontend-only.

Companion docs:

- [coupon-admin-guide.md](coupon-admin-guide.md) — operating the platform-admin console
- [coupon-redemption-flow.md](coupon-redemption-flow.md) — end-to-end redemption flows per persona
- [coupon-payment-provider-integration.md](coupon-payment-provider-integration.md) — Stripe interplay
- [coupon-security.md](coupon-security.md) — threat model + controls
- [coupon-analytics.md](coupon-analytics.md) — ledger-backed reporting
- [coupon-qa-checklist.md](coupon-qa-checklist.md) — manual + automated verification
- [pilot-coupon-system.md](pilot-coupon-system.md) — the pilot-access subset in depth

## Coupon types

One store (`billing_coupons`), three types (`coupon_type`):

| Type | What redemption creates | Typical use |
|---|---|---|
| `PROVISIONING` | Full tenant entitlement via the shared `provisionTenantEntitlement` write: `tenants.licensing_tier` + `tenants.seat_limit` set, ACTIVE `subscriptions` row inserted with the grant metadata | **Pilot access** — district/school/NGO/nonprofit/foundation/program pilots, enterprise contract onboarding, sponsored cohorts |
| `SUBSCRIPTION` | ACTIVE `subscriptions` row granting `grants_duration_days` of access (plan `subscription_duration`, resolved to premium all-access) | Free-access grants: scholarships, sponsored families, manual admin grants, trials-by-code |
| `DISCOUNT` | A confirmed percentage (`discount_pct`) recorded on the redemption ledger, applied at checkout | Promotions: seasonal/launch/partner/referral discounts |

The spec's richer campaign taxonomy (`pilot_access`, `promotional_discount`,
`free_trial`, `scholarship_access`, `sponsored_access`, `partner_access`,
`enterprise_contract_code`, `manual_admin_grant`) maps onto these three
mechanical types plus the `campaign` grouping column: the *mechanics* of a
scholarship, a sponsored cohort, and a manual grant are identical (a
SUBSCRIPTION or PROVISIONING grant), and the *reporting* distinction lives in
`campaign` (e.g. `scholarship-2026`, `partner-acme`, `district-pilots-2026`),
which drives the analytics roll-ups.

## Data model

`packages/db/src/schema/billing.ts`, migrations `0090_billing_coupons.sql` +
`0146_coupon_hardening.sql`.

### `billing_coupons` (source of truth, one row per code)

| Column | Purpose |
|---|---|
| `code` (PK) | The code itself (see [coupon-security.md](coupon-security.md) on plaintext storage) |
| `coupon_type` | `DISCOUNT` \| `SUBSCRIPTION` \| `PROVISIONING` |
| `discount_pct` | DISCOUNT percentage (1–100) |
| `grants_tier`, `grants_plan`, `grants_seat_limit`, `grants_duration_days` | The entitlement a PROVISIONING/SUBSCRIPTION code creates |
| `max_redemptions`, `redemptions` | Global cap + atomically-claimed counter |
| `max_redemptions_per_user` | Per-user cap, enforced against the ledger under the claim's row lock |
| `assigned_email` | Email-bound codes: only the matching account can redeem |
| `starts_at`, `expires_at` | Validity window (`not_active_yet` / `expired`) |
| `campaign` | Free-form grouping for bulk generation + analytics |
| `active` | Soft kill switch (`DELETE` = deactivate, never data deletion) |

### `billing_coupon_redemptions` (durable ledger, one row per ATTEMPT)

Succeeded **and** failed attempts land here with `status`, `failure_reason`
(`exhausted`, `expired`, `not_active_yet`, `inactive`, `email_mismatch`,
`per_user_limit_reached`), the redeemer's `user_id`/`email`/`tenant_id`,
`campaign`, and grant `details` (JSONB). The ledger powers per-user caps,
idempotent re-redeems, admin redemption history, abuse visibility, and
analytics.

### `billing_rate_limits`

Durable, multi-replica-safe token buckets (atomic
`INSERT … ON CONFLICT DO UPDATE … RETURNING`), shared by the redeem
(per-user, 10/min) and validate (per-IP, 30/min) limiters.

## Endpoints (billing-svc)

`services/billing-svc/src/routes/coupons.ts`

| Route | Auth | Purpose |
|---|---|---|
| `POST /api/billing/coupons/validate` | none (IP rate-limited) | Pre-redemption check; returns grant summary or a machine `reason` |
| `POST /api/billing/coupons/redeem` | Bearer JWT, PARENT+ (user rate-limited) | Tenant-scoped redemption; creates the entitlement |
| `GET /api/billing/admin/coupons` | PLATFORM_ADMIN | List codes |
| `POST /api/billing/admin/coupons` | PLATFORM_ADMIN | Create one named code |
| `POST /api/billing/admin/coupons/bulk` | PLATFORM_ADMIN | Mint 1–500 unique high-entropy codes (optional 1:1 email binding) |
| `GET /api/billing/admin/coupons/analytics` | PLATFORM_ADMIN | Ledger aggregates |
| `GET /api/billing/admin/coupons/:code` | PLATFORM_ADMIN | Code detail |
| `GET /api/billing/admin/coupons/:code/redemptions` | PLATFORM_ADMIN | The code's ledger |
| `DELETE /api/billing/admin/coupons/:code` | PLATFORM_ADMIN | Deactivate (soft) |

admin-svc proxies the admin routes 1:1 under `/api/admin-svc/billing/coupons*`
(`services/admin-svc/src/routes/billing-coupons.ts`) with its own
PLATFORM_ADMIN gate and a second audit trail on `admin_audit_log`.

The internal pilot-provisioning route
(`POST /api/billing/internal/pilots/provision`, service-token gated) mints and
redeems a single-use PROVISIONING coupon per pilot tenant atomically and
idempotently — see [pilot-coupon-system.md](pilot-coupon-system.md).

## Redemption semantics (the hard guarantees)

1. **Race-safe**: the redemption slot is claimed with
   `UPDATE billing_coupons SET redemptions = redemptions + 1 WHERE … AND
   redemptions < max_redemptions RETURNING` **inside** the provisioning
   transaction. The row lock serializes same-code redemptions; exactly
   `max_redemptions` claims can ever succeed. Losers get `422 exhausted`.
   Proven by a concurrent-redemption test (8 parents racing for 3 slots →
   exactly 3 subscriptions).
2. **Atomic**: the claim, the entitlement write, and the ledger row commit
   together — or all roll back (including the claimed slot).
3. **Idempotent**: a SUBSCRIPTION/PROVISIONING coupon the same user already
   redeemed for the same tenant returns the original grant with
   `alreadyRedeemed: true` instead of provisioning twice.
4. **Bound**: `assigned_email` (case-insensitive) and per-user caps are
   enforced server-side; the per-user count is re-read under the claim's row
   lock so it cannot race either.
5. **Windowed**: `starts_at`/`expires_at` are enforced in validation, in the
   atomic claim's WHERE clause, and — for already-granted access — at
   entitlement read time (below).

## Entitlement enforcement & expiry

Feature access derives from **real server-side entitlement resolution**, not
frontend checks:

- `loadLearnerEffectivePlan` (`services/billing-svc/src/lib/learner-assignments.ts`)
  resolves per-learner assignments first, then the tenant subscription
  (where coupon/pilot grants live), else Free.
- A tenant subscription **past its `current_period_end` resolves as
  `expired`** even though its stored status is still ACTIVE — pilot/coupon
  grants have no renewal webhook to flip them, so expiry is enforced at read
  time. `resolveAccess` derives the enterprise-contract state from it, so an
  expired pilot really loses tutor access (DB-backed tests prove both
  directions).
- Learner creation is capped by `tenants.seat_limit`, which the PROVISIONING
  write sets.
- `resolveLearnerTutorAccess` (`packages/billing-entitlements/src/access.ts`)
  is the single pure policy shared by web, mobile, tutor-svc, and
  learning-svc.

## Surfaces

- **Platform admin** — `/platform/coupons` (Coupons & promotions console):
  list/tabs/lifecycle badges, create, bulk generate (+ CSV email
  assignment, one-time code export), detail drawer with live redemption
  ledger, deactivate, analytics strip. See
  [coupon-admin-guide.md](coupon-admin-guide.md).
- **Parent app** — the manage-plan page (`/parent/billing/upgrade`) carries
  the "Have a pilot or promo code?" card (`CouponRedemptionCard`):
  validate → grant summary → redeem, with every server state mapped to a
  precise human message. See
  [coupon-redemption-flow.md](coupon-redemption-flow.md).
- **Pilot wizard** — `/platform/pilots` provisions org pilots; the coupon is
  minted/redeemed server-side in the same transaction.

## Audit & observability

- Audit events on billing-svc's stream: `billing.coupon.created`,
  `billing.coupon.validated` (with result + IP/UA), `billing.coupon.redeemed`,
  `billing.coupon.disabled`; bulk generation audits batch metadata only
  (count/prefix/campaign — never the plaintext codes).
- admin-svc BFF writes a paired `admin_audit_log` row for admin actions
  (`billing.coupon.created` / `.bulk_created` / `.disabled`) so the platform
  trail shows *which operator* acted.
- Prometheus counters: `couponsCreated`, `couponsRedeemed` (by type).
- The redemption ledger is the analytical source of truth (including
  failures) — see [coupon-analytics.md](coupon-analytics.md).

## Test coverage

- `services/billing-svc/tests/coupon-hardening.test.ts` — 9 DB-backed cases:
  concurrent-redemption race, idempotent re-redeem, per-user cap, email
  binding (incl. no-leak assertion), `starts_at`, validate rate limit +
  per-subject isolation, bulk generation + CSV email binding, admin gating,
  ledger + analytics.
- `services/billing-svc/tests/coupons.test.ts` — admin CRUD + auth gating.
- `services/billing-svc/tests/learner-assignments.test.ts` — expiry
  enforcement (expired grant → no tutor access; active grant → access).
- `services/billing-svc/tests/pilot-provisioning.test.ts` /
  `pilot-status.test.ts` — pilot mint+redeem atomicity, idempotency, read model.
- `services/admin-svc/tests/billing-coupons.test.ts` — proxy 401/403 gating
  on every route.
- `apps/web/src/lib/api/api-path-hygiene.test.ts` — codes never leak into
  URLs (POST bodies only).

## Known limitations (external constraints)

- **Stripe promotion-code sync**: checkout enables Stripe-native promo entry
  (`allow_promotion_codes: true`), but `billing_coupons` DISCOUNT codes are
  not auto-synced to Stripe coupon objects — see
  [coupon-payment-provider-integration.md](coupon-payment-provider-integration.md)
  for the current split and the staging verification steps.
- Coupon stacking is intentionally not supported: one code per redemption;
  internal grants and Stripe-side promotions do not combine.
