---
status: current
owner: billing-team
last_verified: 2026-11-27
---

# Parent signup plan selection

How a parent chooses a subscription package during signup, from the marketing page through onboarding into Free activation, a 30-day no-card `FAMILY_TRIAL`, or a per-learner Stripe Checkout subscription. Every plan card renders **backend catalog data** ([`packages/billing-entitlements/src/plans.ts`](../packages/billing-entitlements/src/plans.ts) `PLAN_CATALOG` / `GET /api/billing/plans`, version `2026-11-22.1`); there are no frontend-defined plans.

## Flow

1. **Pricing page** (`apps/web/src/app/(marketing)/pricing`) — renders the canonical 4-plan lineup from `PLAN_CATALOG` (Free $0, Pro $119/learner/month, Premium $149.99/learner/month, Enterprise contact-sales) with per-learner pricing (`learnerLimit: null`), included tutors (Free shows Sage and Nova + 60 minutes/week), care-team seats (`2/0/0/0`, `2/1/0/0`, `2/3/1/1`), and trial policy across all 10 locales, drift-tested against the catalog.
2. **Signup** (`/signup?plan=…`) — carries the selected plan through registration into onboarding. No plan parameter proceeds through normal signup and chooses a plan in onboarding.
3. **Onboarding** — stepper is *About you → Add learner → **Choose plan** → Assessment → Ready*. The plan step comes after Add-learner because paid checkout and trials are per-learner (`learnerId` in Checkout metadata). Components: `apps/web/src/app/onboarding/plan/page.tsx` + `apps/web/src/components/onboarding/`.
   - Plans load from `GET /api/billing/plans`; if unreachable, the step renders from the imported `PLAN_CATALOG` (same package source).
   - The signup-carried plan is preselected, and an explicit click is required — no parent is silently enrolled onto a paid plan.
4. **Free path** — `POST /api/billing/free/activate` records the auditable activation event and grants the Free floor (Sage + Nova, 60 min/week, care-team seats `2/0/0/0`). No card is requested.
5. **Opt-in 30-day `FAMILY_TRIAL` path** — `POST /api/billing/learners/:learnerId/trial` grants a 30-day non-renewing trial with **no credit card required** (`requiresPaymentMethodForTrial: false`). It does not auto-charge; when the 30 days end without a paid subscription, access returns cleanly to the `free` plan while preserving all learner progress.
6. **Paid checkout path** — standard paid checkout has `trialDays: 0` on the provider side (unless an explicit `STRIPE_PRICE_{PRO,PREMIUM}{,_ANNUAL}_TRIAL30` promotional price is configured). The UI captures explicit terms consent (`termsAccepted: true`) before calling `POST /api/billing/checkout/session` or `POST /api/billing/learners/:learnerId/checkout`. Stripe hosts card entry. If Stripe is unconfigured, the route returns an honest 503 and offers **"Continue on Free for now"** — never a fake success.
7. **After signup** — the parent billing screen shows the learner's active plan, trial/subscription status, and upgrade/cancel controls. Households may add additional learners without an artificial household learner cap (`learnerLimit: null`); each learner has their own Free or paid entitlement.

## Guarantees

- **Backend-authoritative catalog**: Free activation, `FAMILY_TRIAL`, and paid subscriptions all resolve plan metadata and limits from `@aivo/billing-entitlements`.
- **Consent enforcement**: checkout rejects without `termsAccepted: true` at the BFF and `billing-svc` (`400 TERMS_NOT_ACCEPTED`) and persists terms acceptance metadata.
- **RBAC**: only the parent (billing owner) can run checkout or activation — learner and care-team sessions are denied at the BFF (`billing:manage`) and `billing-svc`.

## Tests

- [`apps/web/src/i18n/__tests__/pricing-catalog-drift.test.ts`](../apps/web/src/i18n/__tests__/pricing-catalog-drift.test.ts)
- [`apps/web/src/server/__tests__/checkout-session-route.test.ts`](../apps/web/src/server/__tests__/checkout-session-route.test.ts)
- [`services/billing-svc/tests/plans-rbac.test.ts`](../services/billing-svc/tests/plans-rbac.test.ts)
