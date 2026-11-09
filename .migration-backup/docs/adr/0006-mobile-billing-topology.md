# ADR 0006 — Mobile billing topology: server-confirmed Stripe checkout, store-policy gated

**Status:** Accepted — implemented on `claude/prompt-implementation-kw09an`; iOS external-purchase entitlement is an explicit release blocker tracked in the readiness report
**Context tags:** billing, mobile, Stripe, app-store policy, entitlements
**Relates to:** `docs/mobile-web-super-app-parity-audit.md` (BIL-02/03/04/07),
`docs/billing/` (server-side billing architecture).

## Question

Mobile had no Free→paid path: the Billing screen's only write was
`changePlan`, which billing-svc rejects (404) for tenants without a
subscription, surfacing a misleading generic error. What is the compliant
mobile purchase topology — IAP, external checkout, or web-only — and what may
grant access?

## Answer

1. **Server-confirmed entitlements are the only source of truth.** The client
   never grants access from checkout initiation or local state; the plan shown
   is always the webhook-confirmed subscription read back from billing-svc
   (`GET /api/billing/subscription/:tenantId`).
2. **Checkout reuses the existing consent-gated Stripe Checkout session**
   (`POST /api/billing/checkout/session` via the shared
   `api.startLearnerCheckout`), opened in the device browser
   (`Linking.openURL`). Returning to the app triggers an AppState-driven
   re-read with an explicit "waiting for payment confirmation" state — the UI
   claims paid only when the server does.
3. **Store policy is handled honestly, not silently.**
   `EXTERNAL_CHECKOUT_ENABLED = Platform.OS !== "ios"`: Android builds (and
   web preview) get the external checkout flow; iOS builds hide it and show
   "Start your plan from aivo on the web — your access appears here as soon as
   it's active." Shipping external purchase links on iOS requires Apple's
   StoreKit External Purchase Link entitlement (guideline 3.1.1); flipping the
   constant without that entitlement is a store-review violation, and building
   a StoreKit IAP rail is deliberately out of scope until product chooses to
   fund server-side receipt validation and price-parity plumbing.
4. Consent (`termsAccepted`) is a real checkbox affordance whose state is
   passed through to the server-side consent gate; the learner attached to a
   subscription comes from the parent's real roster, never a hardcoded id.
   Paid tenants additionally get the real Stripe Billing Portal
   ("Manage billing") under the same platform gate.

## Consequences

- Free→paid, payment-failure recovery (Stripe-hosted), plan switch, portal
  management and webhook-confirmed activation all work on Android today; iOS
  users get an honest hand-off instead of a dead-end or a policy violation.
- Release acceptance requires a product/legal decision on the iOS rail
  (entitlement application or IAP build-out) — recorded as an external
  blocker, not silently deferred.
- Contract tests pin the checkout branch ordering (no unconditional
  `changePlan` for free tenants), the consent checkbox, the AppState re-read,
  and the iOS gate.
