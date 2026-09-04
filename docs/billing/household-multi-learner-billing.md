# Household multi-learner billing

Authoritative model for consumer households with more than one learner.
**Aivo does not sell a flat Family plan.** Every paid learner has an
individually attributable subscription (own plan, own provider
subscription/item, own invoice economics); one billing record never grants
access to more than one learner. Households earn an automatic graduated
**additional-learner discount** by paid-learner position.

## Discount policy (versioned configuration)

Policy `household-graduated.v3` lives in
`packages/billing-entitlements/src/household-discount.ts` — the ONLY place
the ladder is defined. Frontend components, checkout handlers, email
templates, and mobile apps must never embed these values; they render
server-computed amounts that carry the policy version used.

| Paid learner position | Discount |
| --------------------- | -------- |
| 1 (primary)           | 0%       |
| 2                     | 15%      |
| 3                     | 25%      |
| 4                     | 35%      |
| 5 and above           | 40%      |

- `discount = round_half_up(list_cents × pct / 100)`; `net = list − discount`.
- Each learner's discount applies to **their own plan's list price**
  (mixed Pro/Premium households discount each list separately).
- Annual list = monthly list × 10 (two months free), same percentages.
- The discount changes **price only** — never tutors, subjects, allowances,
  entitlements, or care-team capabilities. The entitlement resolver
  (`lib/learner-access.ts` / `lib/learner-assignments.ts`) never reads
  household discount state (enforced by a source-scan test).

## Positions and eligibility

Positions rank by **original paid activation time** (`paid_activated_at`,
stamped once at first activation, never moved). The oldest active paid
learner is the primary full-price learner. Customers cannot reorder
positions.

Counted toward positions: `active` or `trialing` **consumer-funded** Pro or
Premium learner subscriptions. Never counted: free learners;
enterprise-, district- or school-funded learners; pilot grants;
scholarships; NGO-sponsored learners; revoked, expired, refunded,
charged-back, or canceled subscriptions.

All discounted subscriptions must belong to one verified
`household_billing_accounts` row owned by the authorized billing parent.

## Data model (`packages/db/src/schema/household-billing.ts`, migration 0247)

- `household_billing_accounts` — one live account per owner.
- `learner_subscriptions` — one row per learner subscription. Partial-unique
  indexes enforce at most one live subscription per learner and one live
  provider item across learners.
- `household_discount_policies` / `household_discount_tiers` — persisted
  policy versions (append-only, joinable from historic ledger rows).
- `household_discount_allocations` — the append-only discount ledger. The
  current allocation has `expires_at IS NULL`; rebalances expire superseded
  rows and insert replacements. **Historic invoice economics (amounts and
  the policy version used at purchase) are never overwritten.**
- `billing_price_snapshots` — signed, expiring, single-use price previews.

## Rebalancing

`rebalanceHousehold` (`services/billing-svc/src/lib/household-billing.ts`)
is transactional (household row locked `FOR UPDATE`) and idempotent (diffed
against the current ledger; identical recalcs write nothing). Triggered on:
activation, cancel/expiry, plan change, interval change, sponsorship start
and end, refund/chargeback, household merge/split — via the Stripe webhook
(`reconcileHouseholdSubscriptionFromProvider`) and
`applyLearnerSubscriptionTransition`. Duplicate and out-of-order provider
events converge without duplicating subscriptions or regressing state.

## Checkout flow

1. `POST /api/billing/learners/:learnerId/price-preview`
   `{ planId, billingInterval }` → authorizes the parent against the learner
   and household, locks the catalog+policy, computes position and discount,
   returns a **signed previewId** pinned for 24 h with list/discount/net and
   both household totals.
2. `POST /api/billing/learners/:learnerId/checkout`
   `{ previewId, termsAccepted: true }` → verifies the signature, expiry,
   learner/household binding and single-use status, creates exactly one
   provider-attributable learner subscription (Stripe quantity is the
   literal 1), and consumes the preview.
3. The **verified webhook** (never the redirect) activates the subscription,
   stamps `paid_activated_at` once, and rebalances the household.

Rejected outright: unknown learner (404), learner outside the household
(403), duplicate live subscription (409), stale/consumed/tampered preview
(409/400), any client-priced field — `amount`, `price`, `discount`,
`learnerCount`, `quantity`, `position`, `householdTotal`, … — with
`400 CLIENT_PRICED_FIELD_REJECTED`.

Other endpoints:

- `GET /api/billing/households/:householdId/summary` — the one canonical
  household state (per-learner rows with list/position/percent/net, status,
  renewal, provider; household total = Σ learner nets; policy version).
  Web and mobile render exactly this — no client recomputes positions.
  `:householdId` accepts the literal `mine` to resolve (and lazily create)
  the authenticated parent's own household.
- `POST /api/billing/learners/:learnerId/cancellation-preview` — projected
  remaining positions/prices and both totals before any cancel confirm.
- `POST /api/billing/learners/:learnerId/cancel` — schedules the end at the
  provider first (fail closed if the rail is unreachable), then mirrors
  `cancelAtPeriodEnd` locally; the position releases when the provider
  confirms the actual end. Rows that never reached a provider end
  immediately and rebalance. Apple/Google-owned rows answer
  `409 PROVIDER_MANAGED` (cancel in the owning store).
- `POST /api/billing/learners/:learnerId/restore` — undoes a scheduled
  cancel while the period is live.
- `GET /api/billing/plans` additionally serves `householdDiscountPolicy`
  `{ version, tiers }` and per-plan `annualAmountCents` so no frontend,
  email, or mobile client embeds the percentages or the annual pricing rule
  (clients use them for PREVIEW rendering only).
- `POST /api/billing/learners/:learnerId/provider-transition` (ADMIN) —
  screen 07: move a learner between `aivo:household` and `sponsor:<source>`
  ownership. Sponsorship starting removes the learner from the paid ladder
  ($0 to the household; tutors/Brain Clone/progress untouched); sponsorship
  ending re-enters them ranked by ORIGINAL paid activation. The response
  carries the before/after positions, per-learner deltas, and both totals.
- `POST /api/billing/households/:householdId/verify` (ADMIN) — E3: flips
  `pending_verification → active` and applies the ladder. While unverified,
  every recalculation and preview prices at LIST under the hold policy
  version (`household-verification-hold.v1`, kept in the ledger so the
  retroactive credit is auditable) and previews report the HELD ladder
  values (`discountState`, `heldDiscountPercent`, `heldDiscountAmountCents`).
- The household summary carries `priceState`
  (`fresh | provider_reconciling | held_pending_verification`),
  `heldMonthlySavingsCents`, and per-row `providerOwnership`
  (`aivo:household` / `apple` / `google` / `sponsor:<source>`).

## Web surfaces (design handoff, screens 01–05; landing pricing record)

- **One public view model** (`apps/web/src/lib/marketing/family-pricing.ts`):
  the homepage families column, `/families/pricing` and the family portion of
  `/pricing` all render from `getFamilyPricingViewModel()`, which combines the
  canonical `PLAN_CATALOG` with the SERVED catalog read server-side from
  billing-svc (`GET /api/billing/plans`, zod-validated in
  `src/server/services/billing/publicCatalog.ts`). The household policy is
  taken ONLY from that served response — never re-derived from the flag in the
  web app — so marketing can never advertise a ladder checkout will not grant.
  A served ladder with no discounted position (`household-flat-list.v1`)
  renders nothing numeric; an unreachable/malformed catalog renders nothing
  numeric; a served price or trial term that disagrees with `PLAN_CATALOG`
  degrades the whole surface to copy + safe CTAs.
- **Family pricing experience** (`components/marketing/pricing/FamilyPricingExperience.tsx`,
  shared by `/families/pricing` and `/pricing`): plan cards with plan-intent
  CTAs, the "Household savings" ladder explainer + interactive estimator
  (`HouseholdSavingsSection`, props-driven), mixed-plan sample households,
  and the AIVO Focus add-on card. Percentages, list prices, and the annual
  rule render from the served catalog/policy; estimator math
  (`src/lib/billing/householdEstimator.ts`) mirrors the server's half-up
  rounding and is preview-only. Totals announce via a polite live region.
  The annual control exists only when annual checkout is enabled AND served.
  No flat Family plan and no sibling-coupon card appear anywhere; the
  `pricing.sibling.state` marketing flag was retired for that reason.
- **Homepage families column** (`components/marketing/pricing/FamilyCommercialSummary.tsx`):
  "One plan per learner. More savings as your family grows." with list-price
  tags and a compact ladder (`HouseholdSavingsCompact`) derived from the served
  tiers — any tier count, one open-ended chip — plus "Start free" and
  "Compare family plans" CTAs. The full estimator never lives on the homepage.
- **First purchase** (`FirstPurchaseOrderSummary` in the onboarding
  `PlanStep`): the order summary always renders the "Additional learner
  discount" row — "— 1st paid learner" at position 1, the real server
  amounts at later positions — plus the served ladder chips. There is no
  learner-quantity stepper; checkout is for one named learner.
- **Add-another-learner journey** (`/parent/billing/add-learner`): pick the
  specific learner → pick their plan/interval (position-discounted preview)
  → review the signed server quote and give explicit price consent (the pay
  button stays disabled until the checkbox is checked; consent resets on any
  plan/interval/quote change). A stale quote at submit shows the E6
  re-quote notice (old vs new price, fresh consent) — never a silent
  re-price.
- **Parent billing center** (`/parent/billing`): one row per learner
  subscription (plan, interval, list, position pill, discount, net, renewal,
  status, actions) with the server household total, policy version and
  `calculated_at`; linked from Settings → Billing.
- **Cancellation impact preview** (modal in the billing center): the server
  preview before any confirm — remaining learners' position shifts and
  price deltas, both totals, equal-weight actions, restore window stated,
  no dark patterns.
- **Edge states** (design screen 08, rendered from server state): E2
  sponsored learners are disabled in the add-learner picker ("their sponsor
  covers full access") and `LEARNER_SPONSORED` is handled at checkout; E3
  shows the verify banner with the real held monthly savings, and quotes
  carry the held ladder note; E4 recalculations keep the LAST server table
  on screen dimmed with a spinner and `aria-busy` (a stale number is never
  shown unflagged); E5 provider-reconciling shows the banner plus per-row
  "waiting for confirmation" with the row excluded from totals; E11
  Apple/Google rows deep-link to the owning store ("Manage in App Store /
  Google Play"), mark the price store-set, and expose no local
  cancel/change. Sponsored rows (screen 07) render the indigo "Sponsored"
  chip, $0.00 to the household, "not a paid position", sponsor-managed.

## Provider integration

Canonical economics live in our tables, independent of provider product
ids. Stripe represents the positional discount as a server-resolved Coupon
(`STRIPE_COUPON_HOUSEHOLD_<pct>` env per percentage; annual prices via
`STRIPE_PRICE_{PRO,PREMIUM}_ANNUAL`). If a provider cannot represent the
approved discount safely (missing coupon, or a mobile-store rail), checkout
**fails closed** with `409 PROVIDER_CANNOT_REPRESENT_DISCOUNT` and routes
the account to the managed path — an incorrect amount is never charged.
Mobile clients never calculate or grant discounts.

## P0 correction (learner quantity)

`POST /api/billing/checkout/session` no longer forwards `learnerCount` as a
Stripe quantity. The field is deprecated: only the literal `1` is accepted
(legacy clients), any other value is a 400, and the session line item is
always quantity 1. Several learners = several subscriptions, each earning
its own position discount.

## Rollout & migration

- Feature flag `AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY` (default: on outside
  production, off in production until rollout). Flag off = per-learner model
  stays fully in force, every position prices at list.
- Dry-run report:
  `GET /api/internal/reports/household-migration-dry-run` (service token;
  optional `grandfatherOwnerIds`) — maps each live paid assignment to one
  prospective `LearnerSubscription` with old amount, new amount, position,
  discount, and household totals, and lists exceptions (missing ownership —
  never inferred; provider quantity > 1; shared provider subscriptions).
  Read-only; nothing migrates automatically.

## Redteam hardenings (pre-merge review round)

An adversarial review (security + correctness) of this branch produced the
following fixes, each with a regression test:

- **Tenant scoping for admins**: `DISTRICT_ADMIN` acts only on learners/
  households in their own tenant on every household endpoint (summary by
  id, previews/checkout/cancel/restore via learner scope,
  provider-transition, verify) — `403 ADMIN_TENANT_MISMATCH` otherwise.
  `PLATFORM_ADMIN` remains global. `households/mine` is billing-manager
  only (a learner/care-team token can neither read nor lazily mint one).
- **Sponsorship transitions touch the provider**: starting a sponsorship
  ends the Stripe subscription NOW (unused time credited); an unreachable
  rail fails closed (`503 PROVIDER_UNCONFIGURED`), store-owned rows answer
  `409 PROVIDER_MANAGED`. The provider's own cancellation event never ends
  sponsored access. Ending a sponsorship NEVER silently reactivates
  billing: with no live provider subscription the row closes and
  `resumeRequiresCheckout: true` routes the household through a fresh
  consented checkout — the learner's original paid activation carries
  forward, restoring their original position.
- **One trial per household**: any provider-attached subscription in the
  household's history (any status) or on the legacy tenant row disqualifies
  a new trial — cancel-then-re-add mints no fresh no-card trial (the same
  invariant the legacy checkout enforces per tenant).
- **Legacy-pipeline awareness**: previews and checkout also consult
  `learner_plan_assignments`, so a learner already paying through the
  onboarding rail cannot be double-purchased (`DUPLICATE_SUBSCRIPTION` /
  `LEARNER_SPONSORED`).
- **Provider event ordering**: household reconciliation runs at webhook
  DISPATCH (before any legacy-pipeline early return can starve it) and
  orders on a dedicated `last_provider_event_at` clock that only provider
  events write — local flag writes can never mask newer provider state.
- **Price-change sync**: the billed Stripe Price on each event syncs
  plan/interval/list onto the canonical row, so portal plan changes never
  leave discounts compounding a stale list.
- **Orphan-charge recovery**: a checkout canceled locally but completed at
  Stripe afterwards attaches to (resurrects) the abandoned row — a
  verified charge is never dropped without a household record.
- **Interval-bucketed totals**: household totals are reported per billing
  interval (`…/mo` and `…/yr` buckets) in the summary, previews, and
  cancellation previews — monthly and annual recurring charges are never
  summed into one mislabeled number. The billing center's renewal header no
  longer client-sums rows.
- **Estimate-only previews**: order-summary displays request
  `estimateOnly: true` — same server numbers, nothing persisted or signed.
- **Flag-consistent catalog**: `GET /api/billing/plans` resolves the ladder
  through the same rollout flag pricing honors, so no surface advertises a
  discount checkout won't grant; while a household is unverified the
  cancellation preview also prices at list.

## Tests

- `packages/billing-entitlements/tests/household-discount.test.ts` — ladder,
  round-half-up fixtures (design handoff parity), eligibility, ranking,
  mixed plans, invoice-total invariant.
- `services/billing-svc/tests/household-billing.test.ts` — rebalance
  triggers, append-only history and policy-version retention, signed/stale/
  tampered previews, forged-field rejection, quantity rejection, one item ↔
  one learner, duplicate/out-of-order webhooks, refund/chargeback,
  entitlement isolation, canonical summary, migration dry-run.
