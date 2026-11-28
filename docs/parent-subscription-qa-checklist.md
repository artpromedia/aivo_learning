---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Parent subscription QA checklist

Manual + automated QA for parent plan selection, the 30-day trial, and the Free package. Last full run: **2026-07-03**, on `claude/parent-trial-subscriptions-lymw8b`.

## How to test locally

1. Postgres: `createdb aivo_test`, then `DATABASE_URL=… pnpm --filter @aivo/db run db:migrate`.
2. Boot the services (shared `DATABASE_URL`, shared `JWT_KEY_DIR` so minted tokens verify):
   `BILLING_SVC_PORT=3104 pnpm --filter @aivo/billing-svc dev`, `LEARNING_PORT=3105 pnpm --filter @aivo/learning-svc dev`, `TUTOR_PORT=3106 pnpm --filter @aivo/tutor-svc dev`.
3. Stripe test mode (optional, needed only for real Checkout): set `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM`; point a `stripe listen --forward-to localhost:3104/api/billing/webhooks/stripe` at the webhook route. **Without keys every provider route answers an honest 503 — there are no fake success paths to mistake for passing QA.**
4. Web: `pnpm --filter @aivo/web dev` (self-contained PGlite topology works for signup/onboarding UI; set `BILLING_SVC_URL` to use the live services).
5. Automated equivalents: `DATABASE_URL=… pnpm --filter @aivo/billing-svc test` (and learning/tutor/comms), `pnpm --filter @aivo/web test`, `cd e2e && pnpm install --ignore-workspace && npx playwright test`.

## Live HTTP QA — 2026-07-03 run (16/16 PASS)

Three services + Postgres, real JWTs (parent + learner), driven over HTTP:

| # | Check | Result |
|---|---|---|
| 1 | Catalog: `trialDays=30`, card required on Pro/Premium; Free = `["sage","nova"]` + 60 min + 1 learner | PASS |
| 2 | `GET /subscription/:tenant` with no row → `plan=free, status=active` | PASS |
| 3 | RBAC: learner JWT denied billing read (403) | PASS |
| 4 | `POST /free/activate` → activated, includedTutors sage+nova, 60 min | PASS |
| 5 | Checkout with consent, Stripe unconfigured → honest 503 | PASS |
| 6 | Checkout without consent → 400 | PASS |
| 7 | Learner entitlements: exactly sage+nova allowed on Free | PASS |
| 8 | tutor-svc shelf payload: `plan=free`, effective `[nova,sage]` | PASS |
| 9 | Usage authorize: allowed, 900s reservation, 3600s limit | PASS |
| 10 | Heartbeat commits and returns remaining/warning | PASS |
| 11 | Complete reconciles (900s committed) | PASS |
| 12 | Parent usage read: used=900, remaining=2700, Monday reset | PASS |
| 13 | Spark (science) denied on Free with `recommend=pro` upsell | PASS |
| 14 | Nova denied after 60 min with `quota_exhausted` + reset date | PASS |
| 15 | New session authorize denied at cap | PASS |
| 16 | Quota-reached scan: exactly one parent notice per learner+week (idempotent) | PASS |

## Manual scenario checklist

**A — Paid-plan trial (Stripe test mode)**
- [x] Pricing page shows real plans/prices; paid CTA → signup with plan carried. *(drift-tested; UI verified)*
- [x] Onboarding plan step shows trial terms + card policy; consent checkbox gates checkout. *(component + route tests)*
- [x] Checkout session carries `trial_period_days=30`, `payment_method_collection=always`, consent metadata, per-learner idempotency. *(webhook/lifecycle suite + code assert)*
- [x] Trialing subscription persists trial window + consent; dashboard shows trial badge, first-charge date, card on file. *(trial-lifecycle.test.ts; billing-wire tests)*
- [x] No charge during trial (`payment_status` NULL while trialing). *(trial-lifecycle.test.ts)*

**B — Trial cancellation**
- [x] Cancel schedules `cancel_at_period_end`; confirmation email with effective date + "you will not be charged"; resumable. *(trial-lifecycle + comms tests)*
- [x] After end: subscription_ended notice; learner data preserved; access = Free floor (Sage+Nova, 60 min). *(entitlements + lifecycle tests)*

**C — Trial conversion**
- [x] `trialing→active` fires exactly one conversion email under webhook replay; `payment_status=paid`. *(trial-lifecycle.test.ts)*

**D — Free package promise**
- [x] Free activation, 2-tutor entitlement, third-tutor denial, 60-minute enforcement, weekly reset, exhaustion upsell. *(live QA rows 4–15; usage-ledger + free-plan-gate suites)*

**E — Payment failure**
- [x] `invoice.payment_failed` → failed state + one dunning email per invoice + update-card CTA; grace policy applies. *(trial-lifecycle.test.ts; comms tests)*

**F — Cross-cutting**
- [x] Plan change Pro⇄Premium preserves trial; consent required. *(plans-rbac + route tests)*
- [x] Repeat checkout after a prior subscription gets no second trial. *(code-asserted guard; stripe.ts)*
- [x] Learner/care-team roles denied all billing surfaces; cross-tenant denied. *(plans-rbac.test.ts; e2e spec)*
- [x] Coupon compatibility: `allow_promotion_codes` on Checkout; coupon-provisioned pilots don't consume the trial guard. *(coupons suite pre-existing)*

## Automated totals (2026-07-03)

billing-svc **109** (DB-backed, incl. 6 trial-lifecycle + 6 RBAC), learning-svc **85** (incl. 6 usage-ledger), tutor-svc **183** (incl. 2 free-plan-gate), comms-svc **104**, billing-entitlements **74**, admin-svc **123**, apps/web **961**, help-center **73**, e2e **42** (10 billing spec), release gates **23/23**, live HTTP QA **16/16**.
