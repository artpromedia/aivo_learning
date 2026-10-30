# Requirements pulled from the confirmed Aivo repository

Source: https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY

Reviewed main commit: `a17070402633018534a4acea911f44d56e09e22f`, 27 October 2026. This records source-code behaviour, not a claim that the production accounts or services were accessed.

| Concern | Repository evidence | Shop implementation / boundary |
| --- | --- | --- |
| Runtime | `package.json`, `apps/web/package.json`: Node >=22, Next.js ^15.5.28, React 19, PostgreSQL | Next.js 15.5.28; Node 22.18+/24; PostgreSQL inventory and order tables. |
| Stripe account configuration | `apps/web/src/app/api/billing/checkout/session/route.ts`, `services/billing-svc/src/lib/stripe.ts` | Uses the existing `STRIPE_SECRET_KEY` convention. Secret values remain deployment configuration; none were copied from source. |
| Purchase semantics | Web checkout accepts learner-scoped `plan` or `addon`; service checkout is also subscription-oriented | Physical orders use a dedicated `mode: payment` handler, one-time Stripe Prices, inventory reservations, and fulfilment outbox. No subscription, trial, Pro/Premium price, learner entitlement, or deposit is charged implicitly. |
| Attribution | Existing canonical keys include `aivo_purchase_kind` and `aivo_catalog_version`; service treats `client_reference_id` as tenant | Shop stamps `aivo_purchase_kind=merchandise`, `aivo_catalog_version`, and `aivo_order_id`. It intentionally omits `client_reference_id`, tenant, learner, and plan metadata, preventing accidental subscription attribution. |
| Webhook ownership | Existing web path is singular `/api/billing/webhook/stripe`; billing-svc uses plural `/api/billing/webhooks/stripe` | Shop uses `/api/webhooks/stripe/` with its own `SHOP_STRIPE_WEBHOOK_SECRET`. Same Stripe account may be used, but an endpoint's signing secret is not interchangeable with another endpoint's secret. Unrelated subscription events are ignored. |
| Production configuration | `docs/deploy/stripe-live-mode.md`: no silent live-mode fallback | Missing configuration fails closed; production rejects Stripe test keys. `scripts/check-platform-env.mjs` reports presence only, not credential values. |
| API responses | `apps/web/src/server/core/http.ts`: `{status:'success',data}` and structured error `{code,message,ref}` | Shop checkout now follows that envelope and returns `data.checkoutUrl`. Cart consumes it. |
| Distributed abuse limits | `apps/web/src/server/core/ratelimit.ts`: Redis required in production; Redis outage denies requests; 429 carries Retry-After | Shop uses the existing `REDIS_URL` convention, an atomic Redis fixed window, salted IP hashes, failure-closed handling, and Retry-After. No in-process production fallback. |
| Trusted IP | `apps/web/src/app/api/waitlist/deposit/route.ts`: rightmost trusted forwarded address | Shop follows the rightmost-address rule; the deployment must overwrite the configured trusted header. |
| Database | `apps/web/package.json`, database packages: PostgreSQL infrastructure | `SHOP_DATABASE_URL` can isolate commerce while sharing the current PostgreSQL infrastructure; intentional `DATABASE_URL` fallback is supported. Tables remain prefixed `shop_`. |
| Identity | `apps/web/src/server/core/http.ts`: signed `aivo_session`, verified Bearer tokens, resolved tenant | Storefront remains guest shopping. It never decodes or trusts the learning cookie itself or accepts a claimed learner/tenant from the browser. Shared account checkout/order history would need the platform's verified adult identity adapter; it is not silently implemented by copying cookies. |
| Mobile linking | `packages/mobile-store-contract/src/index.ts`, `apps/mobile/app.json`: iOS `com.aivolearning.aivo`, Android `com.aivo.mobile`, app-links host `app.aivolearning.com` | Merchandise opens the HTTPS shop in the system browser. Existing subscription store rails and app identities remain unchanged. Adding app-link routing for the shop is a separate app release, not claimed as complete. |
| Alternative gateways | `apps/web/src/server/services/billing/gateways.ts`: Razorpay and M-Pesa return constructed references/deferred pending paths | They are not enabled as real merchandise checkout methods. Real provider order creation/callback integration and currency-specific catalogue/tax/shipping data are required before advertising them. |
| Theme | The existing web app uses shared learning brand/design packages | Shop deliberately retains its own sage/cream editorial storefront and Aivo icon + wordmark, per user instruction. No LMS CSS or dashboard shell is imported. |

## Product data discrepancy to resolve before sales

The user confirms the products have been produced. The repository's `apps/web/src/lib/aivo-pad.ts` still declares the Pad as `orderChannel: 'waitlist'`, `pricingStatus: 'unannounced'`, `basePrice: null`, and five waitlist colour variants. Those flags describe that repository's current selling flow; they are not proof about warehouse production status.

The shop retains the earlier $299 planning value and the requested three merchandise colourways **in review mode only**. Neither that value nor the new renders are represented as a factory/stock export from the repository. Confirm final sellable SKU mapping, prices, colour availability, and the Pad order-channel update together before opening live checkout. Do not turn a refundable Pad deposit into a full-device order automatically.

## Deployment and integration status

The shop is saved as its own source project and private review Site. No existing learning repository main branch, DNS record, Stripe dashboard setting, secret store, subscription, or app release was changed. Use `INTEGRATION.md` for the exact monorepo addition and link snippets. The Node production build contains the payment handlers; the private static review does not run them.
