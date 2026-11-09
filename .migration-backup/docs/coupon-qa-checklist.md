# Coupon QA Checklist

_Last updated: 2026-07-02_

Covers pilot access coupons AND promotional coupons. Automated coverage is
listed with its test file; manual steps are for staging/pre-release passes.

## Automated (run on every change)

```bash
# billing-svc — requires DATABASE_URL (real Postgres)
pnpm --filter @aivo/db run db:migrate
pnpm --filter @aivo/billing-svc test     # 88 tests
pnpm --filter @aivo/admin-svc test       # incl. coupon-proxy gating
pnpm --filter @aivo/web test             # incl. coupon path hygiene
pnpm --filter @aivo/platform-admin test
```

| # | Assertion | Test |
|---|---|---|
| 1 | Admin creates DISCOUNT / SUBSCRIPTION / PROVISIONING codes; invalid payloads rejected | `billing-svc/tests/coupons.test.ts` |
| 2 | Non-admin/anon rejected on every admin route (both hops) | `coupons.test.ts`, `admin-svc/tests/billing-coupons.test.ts` |
| 3 | Concurrent redemptions cannot exceed `max_redemptions` (8 racers, 3 slots → exactly 3 subscriptions, counter = 3) | `billing-svc/tests/coupon-hardening.test.ts` |
| 4 | Same user+tenant re-redeem is idempotent (`alreadyRedeemed`, single subscription, single claim) | `coupon-hardening.test.ts` |
| 5 | `max_redemptions_per_user` blocks repeats; other users unaffected | `coupon-hardening.test.ts` |
| 6 | Email-bound code rejects other accounts (403), matches case-insensitively, never leaks the assigned address via public validation | `coupon-hardening.test.ts` |
| 7 | Future `starts_at` → `not_active_yet` on validate AND redeem | `coupon-hardening.test.ts` |
| 8 | Public validate is per-IP rate-limited (31st call in a minute → 429; other IPs unaffected) | `coupon-hardening.test.ts` |
| 9 | Bulk generation: unique high-entropy codes, single-use default, really redeemable, CSV email binding 1:1, count-mismatch rejected | `coupon-hardening.test.ts` |
| 10 | Ledger records succeeded + failed attempts with reasons; admin-only; analytics aggregates totals/campaigns/failure reasons | `coupon-hardening.test.ts` |
| 11 | Expired grant (past `current_period_end`) resolves as `expired` → no tutor access; future period end → access | `billing-svc/tests/learner-assignments.test.ts` |
| 12 | Pilot provision mints + redeems exactly once, idempotent re-run, tenant rollback on billing failure | `pilot-provisioning.test.ts`, `identity-svc/tests/pilot-create.test.ts` |
| 13 | Pilot read model reports seats/learners/coupon/expiry | `pilot-status.test.ts` |
| 14 | Coupon codes travel in POST bodies only — never in URLs | `apps/web/src/lib/api/api-path-hygiene.test.ts` |
| 15 | Redeem rate limit: durable bucket allows 10, blocks 11th, isolates subjects | `redeem-rate-limit.test.ts` |
| 16 | Stripe webhooks are idempotent (`stripe_webhook_events` conflict) | `billing-svc/tests/webhooks.test.ts` |

## Manual — Scenario C: parent pilot coupon (staging)

1. Platform admin → `/platform/coupons` → **New coupon** → Pilot access,
   tier/plan `enterprise`, 5 seats, 90 days, max redemptions 1, campaign
   `qa-parent-pilot`. Expect: code appears in the table as `active`.
2. Sign up as a new parent → `/parent/billing/upgrade?learnerId=…` → enter
   the code → **Apply**. Expect: "Code accepted. Full platform pilot access —
   90 days, up to 5 learner seats".
3. **Redeem**. Expect: "Pilot access active … until [date]"; no payment step.
4. Create a learner (within 5 seats), complete parent onboarding assessment,
   learner baseline. Expect: learning brain created; tutor and homework tutor
   open; parent dashboard shows progress.
5. Try a 6th learner. Expect: seat-limit block (upgrade path, not an error card).
6. Re-enter the same code. Expect: "already redeemed … access unchanged".
7. Admin drawer for the code: 1 succeeded ledger row (your email); audit
   trail shows created/validated/redeemed events.

## Manual — Scenario D: district/program pilot

1. Platform admin → `/platform/pilots` → **New pilot** (district or
   nonprofit/foundation), 250 seats, 180 days. Expect: pilot row appears
   `active` with a `PILOT-…` coupon, 1 redemption, live zero counts.
2. First-admin invite email received; accept, sign in. Expect: district
   admin workspace; can add schools/staff/learners.
3. Provision a learner; sign in as that learner. Expect: full access
   (tutor/baseline) under the pilot entitlement.
4. Pilots console: seats used/learners created tick up; drawer shows coupon +
   expiry.
5. (Expiry rehearsal) In staging, set the pilot subscription's
   `current_period_end` into the past. Expect: pilot shows `expired` on the
   console; learner tutor access ends; parent plan page shows Free state
   with upgrade path; no data deleted.

## Manual — promotional codes

1. Create a DISCOUNT code (20%, max 100, per-user 1, campaign `qa-promo`).
2. Parent applies it. Expect: "Your 20% discount is confirmed…".
3. Second redemption by the same parent. Expect: per-user-limit message.
4. Stripe-native promo: create a promotion code in the staging Stripe
   dashboard; run a paid checkout; expect the discount before payment and on
   the invoice (see [coupon-payment-provider-integration.md](coupon-payment-provider-integration.md)).

## Manual — lifecycle & abuse

1. Disable a code from the drawer (two-step confirm). Expect: further
   validation says "deactivated"; prior grants unaffected.
2. Email-bound code redeemed by the wrong account. Expect: "reserved for a
   different account"; failed ledger row `email_mismatch`.
3. Hammer validate >30×/min from one machine. Expect: 429 "Too many
   attempts…"; audit rows carry the IP.
4. Scheduled code (future start). Expect: `scheduled` badge in admin;
   "isn't active yet" in the parent card.
5. Bulk-generate 50 email-bound codes from a pasted list. Expect: one-time
   code view with copy/CSV download; wrong-count paste rejected before
   creation.
