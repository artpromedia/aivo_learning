# Red-team audit 2026-10-23 — backend remediation & frontend handoff

Scope: the P1 findings of the 2026-10-23 sales/promotions/deployment/
invitations red-team audit (RT-01 … RT-07), fixed on this branch with
regression tests. The P2 product builds (RT-08 sales-to-order workflow,
RT-09 district deployment delegation surface, RT-10 existing-account
invitation completion) are **not** implemented here; the "Remaining work"
section scopes them. This document is the checked-in contract for the
frontend (Devin) and integration prompts.

Audit reference: pinned revision `643a6f8f093d47dc1113ad47e65733f1463fa6a7`
(this branch's base).

---

## RT-01 — DISCOUNT coupons now change the charged price

**Was:** redeeming a DISCOUNT code consumed a redemption slot, wrote a
"succeeded" ledger row and answered **"Discount applied"** while the Stripe
price never changed; abandoned checkouts burned campaign budget.

**Now:** an explicit server-owned lifecycle
(`services/billing-svc/src/lib/discount-reservations.ts`, table
`billing_discount_reservations`, migration `0337`):
`reserved → checkout_created → consumed | released/expired`.
Details and state table: `docs/coupon-payment-provider-integration.md`.

### API contract changes

- `POST /api/billing/coupons/redeem` (DISCOUNT type) now returns
  `{ ok, couponType: "DISCOUNT", discountPct, status: "reserved",
  reservationId, reservationExpiresAt, alreadyReserved?, message }`.
  **It no longer claims the discount was applied.** UI copy must present
  "reserved — applied at checkout", and only the provider-confirmed order
  status may show "payment confirmed". Known frontend touch-point:
  `apps/web/src/components/parent/CouponRedemptionCard.tsx` still renders
  "Discount applied" for DISCOUNT redemptions — update it to the reserved
  state (frontend scope).
- `POST /api/billing/checkout/session` accepts `couponCode`. Eligible
  DISCOUNT codes come back on the 200 as
  `discount: { code, reservationId, status: "checkout_created" }` and the
  Stripe session total carries the percentage. Ineligible codes → **422**
  with `code: "campaign.<reason>"`, reason ∈ `inactive | not_active_yet |
  expired | exhausted | per_user_limit_reached | customer_restricted`.
  Non-DISCOUNT (grant) coupons keep the existing metadata-only attribution.
- Non-stacking: a session carrying a campaign discount has Stripe-native
  promotion-code entry disabled.
- Webhooks: `checkout.session.completed` consumes the reservation (writes
  the ledger "succeeded" row with the provider's `amount_discount`);
  `checkout.session.expired` (plus an hourly sweep job
  `billing.discount-reservation-sweep`) releases it and returns the slot.
- New audit events: `billing.coupon.reserved | consumed | released`.
- Campaign *outcome* reporting must come from consumed reservations /
  ledger "succeeded" rows (which now imply confirmed provider payment),
  never from redeem-call counts.

## RT-02 — household checkout shares the campaign path (non-stacking)

- `POST /api/billing/learners/:learnerId/price-preview` accepts
  `campaignCode` and returns `campaignEvaluation`:
  `{ code, eligible, reason, selectedOffer: "household"|"campaign"|"none",
  discountPercent, firstChargeDiscountCents, firstChargeNetAmountCents,
  renewalNetAmountCents, explanation }`.
- Policy (explicit, explained to the buyer): the recurring positional
  household discount wins whenever it exists
  (`household_discount_selected`); verification-held households apply
  neither (`household_pending_verification`); otherwise the campaign is
  selected as a **first-charge** offer. The selected campaign is stored on
  the signed snapshot (`campaign_code`, `campaign_discount_pct`, migration
  `0338`) and covered by the HMAC — checkout can neither add nor drop it.
- `POST /api/billing/learners/:learnerId/checkout` is unchanged on the wire;
  if the quoted campaign sold out in between it fails closed with **409**
  `campaign.exhausted` (fresh quote required). The client never supplies
  amounts, percentages, or eligibility.

## RT-03 — seat allocations validate the full future timeline

- `POST /api/billing/:tenantId/allocate` now validates the candidate against
  the WHOLE committed schedule (pending future rows reserve capacity) under
  the pool lock. A 100-seat pool refuses a second future 80-seat grant:
  **409** `{ reason: "exceeds_pool_total", code: "seats.capacity_conflict" }`.
  Same-instant movements order deterministically by allocation version.
- **422** `scope.school_not_in_district` when `to_tenant_id`/`from_tenant_id`
  does not resolve (via canonical `schools` / `school_tenant_aliases`) to a
  school of the pool's district (RT-06). Arbitrary tenant ids, families and
  other districts fail closed; legacy school-tenants must be linked to a
  district-owned canonical school record to be allocation targets.
- `GET /api/billing/:tenantId/pool` now returns distinct quantities:
  `pool.allocated` (effective now), `pool.future_committed`,
  `pool.available` (total − full committed horizon), `pending[]`, and
  `exceptions[]` — committed rows the timeline replay can no longer apply
  (surfaced for reconciliation, never silently dropped).
- The nightly utilization job promotes ONLY movements that actually applied;
  a matured pending row the replay rejects is marked `failed` and raises
  `billing.seats.allocation_inconsistent` (visible exception, D02).

## RT-04 — tokenless invitation acceptance proves current inbox control

`POST /api/access/invitations/:id/accept` without a token now requires, for
EVERY caller (pre-bound by user id or not): the caller's **current,
server-verified** email equals the invited address. New stable codes:
`policy.denied_email_unverified`, `policy.denied_recipient_mismatch`
(both 403). The emailed single-use token remains sufficient proof of inbox
control. Frontend: surface the verification-required state with a
verification flow; never attempt tokenless acceptance client-side for
unverified users (audit I04/I05, Devin prompt E7).

## RT-05 — one admission policy across every team write path

- `/api/access/learner/:learnerId/invite/{caregiver,therapist}` now run
  through the same `withSeatReservation` advisory-lock + per-learner
  entitlement as the collaboration/learner-team routes. Denials: **409**
  with the canonical entitlement envelope (`code:
  LEARNER_RELATIONSHIP_LIMIT_REACHED | …ROLE_NOT_INCLUDED |
  …SUBSCRIPTION_INACTIVE | …CONTRACT_LIMIT_REACHED |
  …ORG_ASSIGNMENT_REQUIRED`, plus limit/active/pending/suspended counts,
  `recommendedPlanId`, `availableActions`, and the full `entitlement`).
- Seat counting now spans BOTH representations: pending
  `access_invitations` reserve capacity; `learner_access_grants` occupy it;
  active/suspended occupancy de-duplicates by user across the legacy role
  tables and the canonical grants — team counts agree everywhere.
- Acceptance re-validates the entitlement under the same lock (action
  `accept`, excluding its own pending reservation): a plan downgrade
  between issue and accept denies with **409** `policy.denied_seat_limit`
  (+ envelope) and leaves the invitation PENDING.

## RT-06 — organizational scope is validated server-side

- District-sourced therapist invitations: the target learner must belong to
  the admin's tenant (cross-tenant → 404), and a `school_admin` must hold an
  ACTIVE assignment to the learner's school (**403**
  `scope.school_not_assigned`).
- Accepted district invitations now record `organizationId` (issuing
  tenant) and `schoolId` (learner's school) on the grant instead of null.
- `/api/access/caseload`: learner must be in the admin's tenant;
  `organizationId` must BE that tenant (**403**
  `scope.organization_mismatch`); school admins need the school assignment.
- Seat allocation destination membership: see RT-03 above.

## RT-07 — one effective-plan answer across billing and collaboration

- `resolveLearnerPlanContext` honors enterprise contract **validity**
  (status active/pilot/grace + start/end/grace dates,
  `enterpriseContractCurrentlyValid`); limits read through a suspended,
  expired, not-yet-started or past-grace contract fail closed exactly like
  unprovisioned ones.
- The collaboration invite gate (`b2cTenantEntitledToInvite`) checks the
  canonical per-learner plan assignment FIRST: a household-billed paid
  learner with no tenant-level subscription row is entitled. The narrow
  tenant-subscription fallback is preserved, not broadened — one tenant
  subscription still never makes every child paid (the per-learner seat
  resolver enforces limits after this gate).

---

## Migrations

| id | change | down |
| --- | --- | --- |
| `0337_discount_redemption_lifecycle` | new `billing_discount_reservations` | drop (lossy for in-flight holds) |
| `0338_household_snapshot_campaign` | `billing_price_snapshots.campaign_code/_discount_pct` | drop columns (issued campaign snapshots then fail verification — fail closed, re-quote) |

Both are additive; no backfill required. Rollback notes are in the down
files.

## Validation run (this branch, local Postgres 16 + migrations)

- `services/billing-svc`: full suite `node --test tests/*.test.ts` with
  `DATABASE_URL` — includes new `tests/discount-lifecycle.test.ts` (5),
  `tests/household-campaign.test.ts` (3), RT-03 domain regressions in
  `tests/seats.test.ts` (Probe A reproduced then fixed), updated
  `tests/coupon-hardening.test.ts`.
- `services/family-svc`: `tsx --test` with `DATABASE_URL` — new
  `test/access-invitation-verification-and-seats.test.ts` (10: Probe B
  reproduced then fixed, seat unification, scope checks),
  `test/enterprise-contract-validity.test.ts` (6), plus the pre-existing
  acceptance-atomicity (14), invite-hygiene, full-chain, IDOR and
  collaboration suites.
- `tsc --noEmit` clean for both services and `@aivo/db`.

Not exercised here (matches the audit's limits): deployed configuration,
live Stripe account objects (sandbox assertion of `amount_discount` is an
integration-prompt deliverable), production RLS contexts, app-store billing,
email delivery, browser journeys.

## Remaining work (P2 — not in this change)

- **RT-08** sales lead → versioned quote/order → commercial authorization →
  idempotent fulfillment (contract, collaboration limits, seat pool,
  deployment) with scoped sales/marketing capabilities. Today "won" is still
  only a lead status; no capacity is minted from it, which keeps the
  fail-closed posture but leaves the workflow manual.
- **RT-09** customer-facing district→school deployment delegation (the
  platform deployment console stays internal). The seat APIs above now
  expose the capacity truth a district UI needs.
- **RT-10** existing-account mixed-license invitation completion in
  identity-svc (`/api/auth/accept-invite` still answers sign-in conflict
  without attaching the new membership).
- Stripe-sandbox end-to-end evidence for C01/C02 (quote → session →
  `amount_discount` → invoice/receipt) and DB-backed route tests for the
  seats allocate endpoint (domain + job layers are covered; route is
  source-traced).
- Reconciliation dashboards/queries for stuck reservations and invalid
  future allocations (the data is now queryable:
  `billing_discount_reservations.status`, `seat_allocations.status =
  'failed'`, `billing.seats.allocation_inconsistent` audit events).
