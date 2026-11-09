# Parent signup plan selection

How a parent chooses a subscription package during signup, from the marketing page through onboarding into either Free activation or a Stripe Checkout trial. Every plan card renders **backend catalog data** (`@aivo/billing-entitlements` `PLAN_CATALOG` / `GET /api/billing/plans`); there are no frontend-defined plans.

## Flow

1. **Pricing page** (`apps/web/src/app/(marketing)/pricing`) — the canonical 4-plan lineup (Free $0, Pro $39.99, Premium $59.99 per learner/month, Enterprise contact-sales) with per-plan trial terms, card policy, learner limits, included tutors (Free shows "2 tutors: Sage and Nova" + "60 minutes/week"), in all 10 locales, drift-tested against the catalog. CTAs: paid plans → `/signup?plan=pro|premium` ("Start 30-day trial" framing), Free → `/signup?plan=free` ("Start Free"), Enterprise → contact.
2. **Signup** (`/signup?plan=…`) — the validated plan renders a summary card above the form ("Starting: AIVO Pro — 30-day free trial, card required, then $39.99/learner/month") and is carried through registration (sessionStorage + the post-verify returnTo chain). No plan param → normal signup; the choice happens in onboarding.
3. **Onboarding** — stepper is *About you → Add learner → **Choose plan** → Assessment → Ready*. The plan step comes after Add-learner because paid checkout is per-learner (`learnerId` in Checkout metadata). Components: `src/app/onboarding/plan/page.tsx` + `src/components/onboarding/PlanStep.tsx`/`PlanCard.tsx`.
   - Plans load from `GET /api/billing/plans`; if unreachable, the step renders from the imported `PLAN_CATALOG` with an honest "built-in catalog" notice (same data — the package is the source the API serves).
   - The signup-carried plan is preselected but an **explicit click is required** — no parent is silently defaulted onto any plan.
4. **Free path** — `POST /api/billing/free/activate {tenantId}` (billing-svc records the auditable `billing.free.activated` event and sends the `parent.free_activated` welcome email), then a confirmation of exactly what Free includes (Sage + Nova, 60 min/week, 1 learner), then on to assessment. No card is ever requested.
5. **Paid path** — the trial-terms block states: 30-day trial, the selected plan name and inclusions, **card required now / not charged today**, "Billing starts {today+30d} unless you cancel", and how to cancel (Settings → Billing). A consent checkbox ("I agree the card I provide will be charged $X/learner/month starting {date} unless I cancel") gates the CTA; only then does `POST /api/billing/checkout/session` run with `termsAccepted: true`, `learnerId`, `successUrl` back into the assessment step and `cancelUrl` back to the plan step. Stripe hosts card entry; nothing is charged at checkout (see `docs/payment-provider-trial-integration.md`).
   - Checkout unavailable (no provider configured) → an honest error with **"Continue on Free for now"** — never a fake success.
6. **After signup** — the parent dashboard shows the selected plan, trial state and end date, card on file, and cancellation/plan-change controls (see `docs/parent-30-day-trial-flow.md`), and learner creation enforces the plan's `learnerLimit` (free 1 / pro 3 / premium 5) with the localized limit-reached upsell.

## Guarantees

- The **selected plan is stored and used**: Free selection is audited + acknowledged; paid selection becomes the Stripe subscription (plan resolved from the billed price, `aivo_plan_id` metadata as fallback).
- Consent is captured in the UI, enforced by the BFF **and** billing-svc (`400 TERMS_NOT_ACCEPTED` without it), and persisted durably (`subscriptions.trial_consented_at` + terms version).
- RBAC: only the parent (billing owner) can run checkout/activation — learner and care-team sessions are denied at the BFF (`billing:manage`) and at billing-svc (`ensureBillingAccess`).

## Tests

`apps/web/src/i18n/__tests__/pricing-catalog-drift.test.ts` (locale prices pinned to the catalog), `apps/web/src/server/__tests__/checkout-session-route.test.ts` (consent, no legacy-price fallback), `e2e/tests/billing-trial-free-plan.spec.ts` (consent enforcement, honest provider states, role gating), `services/billing-svc/tests/plans-rbac.test.ts` (Free activation, RBAC).
