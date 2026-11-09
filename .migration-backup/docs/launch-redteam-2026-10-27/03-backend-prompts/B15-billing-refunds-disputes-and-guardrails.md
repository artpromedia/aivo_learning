# [B15] billing-svc: plan refunds and disputes revoke access; admin revoke route; entitlement guardrails

## Gaps closed
- G-033 (backend half) Plan refunds and chargebacks never revoke; no admin revoke route (P1)
- G-047 BFF self-contained topology grants with no revocation (P2, guard only)
- G-048 Legacy `/api/billing/checkout` with flat $19 and fake rails (P2)
- G-049 Tutor add-on grace never expires (P2)
- G-050 Unmapped Stripe price becomes premium (P2)
- G-051 Billing env preflight stale (P2)
- G-055 Google RTDN unauthenticated when token unset (P2)

## Prerequisites
None.

## Context
billing-svc is solid on signature verification and idempotency (durable provider inbox, per-row staleness guards, immutable ledgers). The gaps are in lifecycle coverage. `services/billing-svc/src/routes/webhooks.ts:358-362,1422-1485`: `charge.refunded` revokes only Focus add-ons; a plan refund leaves the subscription active. No `charge.dispute.*` handler exists. The comment points to "an operator workflow via admin-subscriptions" but `src/routes/admin-subscriptions.ts` has only `POST /api/billing/admin/subscriptions/create`. Add-on grace is written +7 d (`webhooks.ts:1050-1055,1165-1176`) but no job expires it and readers (`packages/billing-entitlements/src/legacy.ts:119,147,180,187`) grant on status alone. Unknown price ids fall back to `"family"` (`webhooks.ts:597,673`) which normalizes to premium. `scripts/check-billing-env.mjs:37-44,265-279` still models a removed `STRIPE_PRICE_FAMILY` fallback and omits annual prices, household coupons and `RTDN_PUSH_TOKEN`. Google RTDN (`src/routes/google-play.ts:508-517`) accepts any push when `RTDN_PUSH_TOKEN` is unset, and `src/boot-env.ts` does not require it.
apps/web has a parallel Stripe path used only when `BILLING_SVC_URL` is unset (`apps/web/src/app/api/billing/checkout/session/route.ts:5-16`); it never revokes (`apps/web/src/server/services/billing/gateways.ts:160-183`). Production sets `BILLING_SVC_URL` (`infra/k8s/web/base/svc-urls-configmap.yaml:28`). The legacy `apps/web/src/app/api/billing/checkout/route.ts` charges a flat $19/₹999/KSh1500 (`checkout.ts:184-233`) and Razorpay/M-Pesa adapters fabricate refs (`gateways.ts:278-306`).

## Files to read first
1. `services/billing-svc/src/routes/webhooks.ts`
2. `services/billing-svc/src/routes/admin-subscriptions.ts`, `src/routes/plans.ts` (RBAC patterns)
3. `services/billing-svc/src/lib/stripe.ts`, `src/lib/provider-inbox.ts`
4. `services/billing-svc/src/index.ts:180-260` (job registration)
5. `packages/billing-entitlements/src/legacy.ts`, `src/plans.ts` (`normalizeStoredPlan`)
6. `services/billing-svc/src/routes/google-play.ts`, `src/boot-env.ts`
7. `scripts/check-billing-env.mjs`
8. `apps/web/src/app/api/billing/checkout/route.ts`, `checkout/session/route.ts`, `apps/web/src/server/services/billing/checkout.ts`, `gateways.ts`
9. `grep -rn "/api/billing/checkout\"" apps` to find callers of the legacy route

## Required changes
1. `charge.refunded` for plan invoices: full refund → cancel the Stripe subscription immediately (`prorate: false`), set local status `canceled` with `canceled_reason: "refunded"`, reconcile learner plan assignments to Free floor, audit `billing.plan.refund_revoked`, enqueue a `subscription_ended` email. Partial refund → audit and alert only.
2. Disputes: handle `charge.dispute.created` (audit, ops alert, mark subscription `dispute_open`, no access change), `charge.dispute.closed` with status `lost` (revoke as in 1), `won` (clear flag).
3. Admin revoke route: `POST /api/billing/admin/subscriptions/:id/revoke` body `{ reason: "refund" | "fraud" | "support", refund: "none" | "full" | "prorated", note: string }`. RBAC: platform billing operator roles via existing `requirePermission("billing:subscriptions:write")` (confirm the permission name in billing-svc RBAC); requires step-up scope used for other billing writes. Calls Stripe refund when requested, cancels, revokes entitlements, audits with actor and note. Also `GET /api/billing/admin/subscriptions?email=&tenantId=` to find a subscription (bounded, paginated).
4. Grace expiry: add a daily job `billing.addon-grace-expiry` that flips `grace_period` rows with `grace_ends_at < now()` to `expired`; make readers in `legacy.ts` honor `grace_ends_at`.
5. Unknown price: when neither price id nor metadata resolves, store plan `unmapped`, grant Free floor, raise ops alert `billing.price_unmapped`, and audit. Never default to premium.
6. RTDN: require `RTDN_PUSH_TOKEN` in production via `boot-env.ts`.
7. `check-billing-env.mjs`: remove the FAMILY fallback; require per-plan monthly and annual prices, household coupon ids, `RTDN_PUSH_TOKEN`; add a self-test.
8. apps/web legacy route: make `POST /api/billing/checkout` return `410 { code: "billing.checkout_moved", use: "/api/billing/checkout/session" }` unless a caller exists (if one does, report it and change the caller). In production, make the BFF self-contained Stripe path refuse to run (`503 SERVICE_UNCONFIGURED`) when `BILLING_SVC_URL` is unset instead of silently granting.

API contract changes (paste into F07):
```
POST /api/billing/admin/subscriptions/:id/revoke
  body { reason: "refund"|"fraud"|"support", refund: "none"|"full"|"prorated", note: string(1..500) }
  200 { subscriptionId, status: "canceled", refundId: string|null, entitlementsRevoked: number }
  403 not permitted | 409 already canceled | 428 step-up required
GET /api/billing/admin/subscriptions?email=&tenantId=&cursor=
  200 { items: [{ id, tenantId, ownerEmailMasked, plan, status, currentPeriodEnd, provider, lastInvoiceAmountCents }], nextCursor }
POST /api/billing/checkout (apps/web legacy) → 410
```

## Constraints
- Do not change existing webhook signature handling or the provider inbox.
- Migrations additive and reversible (new status values, `canceled_reason`, `dispute_open` flag).
- No new dependencies.
- Tests: `node --test --import tsx tests/*.test.ts` after `@aivo/db` migrate.

## Tests to write
In `services/billing-svc/tests/`:
- `plan-refund-revocation.test.ts`: full refund webhook → subscription canceled, learner assignments at Free, email enqueued; replayed webhook → no double effect; partial → no revoke.
- `dispute-lifecycle.test.ts`: created → flag only; closed lost → revoked; won → flag cleared.
- `admin-revoke.test.ts`: operator with step-up → 200; without step-up → 428; parent → 403; already canceled → 409.
- `addon-grace-expiry.test.ts`, `unmapped-price.test.ts`, `rtdn-boot-env.test.ts`.
- `scripts/__tests__/check-billing-env.test.mjs`.
- apps/web: `src/server/__tests__/legacy-checkout-gone.test.ts`.

## Verification commands
```
pnpm --filter @aivo/billing-svc test
pnpm --filter @aivo/billing-svc exec tsc --noEmit
pnpm --filter @aivo/billing-entitlements test
node scripts/check-billing-env.mjs --selftest
node scripts/check-billing-audit.mjs
pnpm --filter @aivo/web test
pnpm db:check:down
```

## Definition of done
- All verification commands pass.
- A refunded or lost-dispute plan loses paid access within one webhook delivery; support can find and revoke a subscription without DB access.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B15`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
