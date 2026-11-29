# Aivo Shop

A separate Next.js **15.5.28** App Router storefront intended for `shop.aivolearning.com`. React 19, TypeScript, plain CSS, PostgreSQL, Redis, and Stripe Checkout. A PostCSS 8.5.23+ override addresses the vulnerable transitive PostCSS version shipped by Next.js 15; the lockfile pins the verified installed version. Sharp is also overridden to the patched 0.35.5 release. This project does not change any existing Aivo application repository or DNS record.

## What is implemented

- Responsive homepage, four product categories, 15 product detail pages, search, category filters, price sorting, colour and size selections, quantity controls, related products, cart, and checkout review.
- Browser-local cart persistence, accessible controls and status announcements, keyboard focus states, reduced-motion support, and mobile layouts.
- Supplied Aivo icon and wordmark, with the Learning line hidden. Navy/sage, ocean/teal, and lilac/rose palettes.
- Production Node route handlers for Stripe Checkout, signed webhooks, and a read-only catalogue endpoint.
- PostgreSQL inventory reservations under row locks, server-side price mapping, duplicate webhook protection, expired-session stock restoration, and a transactional fulfilment outbox.
- Configurable shipping rate, countries, Stripe automatic tax, Redis checkout rate limits, and strict same-origin checkout requests.

The private hosted review is a static export. It does not run payment APIs, place orders, or connect to the current learning platform. The production source contains the server routes and builds separately for a Node deployment.

## Run locally

Use Node 22.18+ or Node 24 from the monorepo root.

```sh
pnpm install --frozen-lockfile
pnpm --filter @aivo/shop dev # http://localhost:3300
pnpm --filter @aivo/shop test
pnpm --filter @aivo/shop typecheck
```

`pnpm --filter @aivo/shop build:preview` creates the **static review** in `out/`. Its staging script copies frontend source into `.preview-source` and omits `src/app/api`. It does not delete or rewrite the production server routes. Development uses a separate `.next-dev` directory to avoid colliding with builds.

```sh
pnpm --filter @aivo/shop build:preview
pnpm --filter @aivo/shop build
pnpm --filter @aivo/shop start
```

The production build uses `output: 'standalone'` and includes the checkout and webhook routes. Vercel can run this Next.js application directly. For self-hosted standalone deployment, copy `public/` and `.next/static/` into the standalone deployment as required by Next.js, then run its `server.js`.

On the Node server, use `GET /health/` to check liveness and deployed build SHA. `GET /health` redirects to `/health/`, which serves the same response as `/api/health/`.

## Catalogue: review data requires replacement

The user confirms products have been produced. The available assets in this conversation are earlier product renders, rather than production photography or a verified SKU export. The catalogue intentionally identifies this as a review store.

- `src/lib/catalog.ts` is the editable frontend catalogue and variant ID source.
- Pad: $299. Wearable and backpack prices come from the earlier planning table.
- The $49 Create Starter Kit uses the upper end of the earlier test range. Other art/writing prices are new **provisional merchandising values**, not supplied retail prices.
- S/M/L are **sample sizes**. Replace them with the actual factory size runs and measurements.
- Review art/writing set contents, physical specifications, and Connect edition compatibility before publication. Collection images can show products that are not included in an individual SKU.
- Do not advertise unverified material, treatment, certification, stock, warranty, delivery, or outcome claims.
- Replace renders with production images and final SKU-level photography where available.

After catalogue approval, keep browser and database prices synchronized. Checkout uses enabled database variants and Stripe Price IDs, never a price supplied by the browser. It refuses a Stripe price whose active status, currency, type, amount, or billing scheme differs from the stored order data. Set Stripe prices with exclusive tax behaviour and correct tax codes.

## Payments and stock setup

1. Provision a dedicated PostgreSQL database, or use a dedicated commerce schema/database in your current infrastructure. Run `db/001_shop.sql` once.
2. Set the environment variables listed in `.env.example` through the deployment platform’s secret manager. Keep `AIVO_COMMERCE_LIVE=false` during setup. Never put Stripe secret keys or database credentials in `NEXT_PUBLIC_*` variables.
3. Run `node scripts/seed-catalog.mjs` with `SHOP_DATABASE_URL` or `DATABASE_URL` set. New variants start **disabled, zero stock, no Stripe Price ID**. Reruns preserve existing inventory, enablement, and prices.
4. Replace sample variants with actual SKUs; map the final Stripe Price IDs, verified prices, and sellable stock in `shop_variants`. Explicitly enable only approved variants.
5. Configure a shop-specific fixed Stripe Shipping Rate, Stripe Tax, the shared Redis URL, and the allowed destinations. Reuse `STRIPE_SECRET_KEY` from the current platform account/environment, but configure `SHOP_STRIPE_WEBHOOK_SECRET` for this endpoint specifically. The example defaults to US/USD only; it is not an assertion about Aivo’s shipping coverage or tax obligations.
6. Register `/api/webhooks/stripe/` in Stripe for `checkout.session.completed` and `checkout.session.expired`, with the endpoint’s signing secret. Only card payment methods are enabled. Enable Stripe receipts in the Stripe account.
7. Set `TRUSTED_CLIENT_IP_HEADER` to a client-IP header that **your host overwrites and validates**, never an arbitrary forwarded header accepted directly from the public internet. Set a long random `RATE_LIMIT_SALT`. Requests without the trusted header fail closed. Add edge rate limiting in the deployed infrastructure.
8. Connect your order/warehouse service to `shop_fulfillment_outbox`. The signed webhook records paid orders and queues fulfilment; it does **not** ship goods or send an Aivo confirmation email. Retrieve delivery details from the corresponding Stripe session server-side. Claim outbox rows transactionally, use `order_id` as the downstream idempotency key, and mark `processed_at` only after acknowledged fulfilment processing. Keep customer data out of logs.
9. Schedule order reconciliation with Stripe before launch. Alert on old pending reservations and `checkout_requires_reconciliation` logs. A network timeout can leave a created session even when the HTTP request fails. Such reservations intentionally remain held to prevent overselling. Use the `aivo-order-<order UUID>` Stripe idempotency key and order metadata to find the session; expire or reconcile it before restoring stock. Do not release stock on a timer alone.
10. Run the end-to-end test-mode scenarios in `LAUNCH.md`, publish final shipping/returns/privacy/terms and seller/contact details, remove review copy, and then enable `AIVO_COMMERCE_LIVE=true`.

Inventory is reserved when a checkout session is created. Completion marks the order paid without deducting it twice. An expiry webhook restores inventory exactly once. Duplicate event IDs are transactional and do not duplicate fulfilment jobs. A bad signature is rejected. Unexpected or mismatched payment states cause a retryable processing failure and need monitoring.

Refunds, exchanges, cancellation after payment, warehouse processing, a customer order portal, account SSO, an admin console, and replenishment tooling are not implemented. Manage these operationally in existing systems until integrated; refunding in Stripe alone does not automatically restock goods.

## Linking the current website and mobile app

The confirmed platform is `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Its payment, Redis, response, auth, mobile, and deployment conventions were reviewed and applied as documented in `docs/platform-requirements.md`. Use `INTEGRATION.md` for exact linking and monorepo instructions. The shop theme remains distinct. No existing main branch has been modified.

## Verification

- `pnpm --filter @aivo/shop test`: colour-image coverage, platform configuration, metadata isolation, API envelopes, cart recovery, integer-cent arithmetic, checkout validation, duplicate quantity limits, exact HTTPS origin checks, and paid-session integrity.
- `pnpm --filter @aivo/shop typecheck`: TypeScript including production API handlers.
- Both review and production builds were checked during development.
- Browser verification covers navigation, filtering, chosen options, add to bag, quantity/subtotal, cart persistence, and disabled checkout behaviour. See `VERIFICATION.md` for the actual completed checks and limitations.
- Stripe sandbox, PostgreSQL integration, concurrent stock races, tax/shipping configuration, warehouse integration, DNS, and production account handoff require the real deployment configuration and have not been claimed as verified.

## Brand assets

Images came from the earlier Aivo design files provided in this conversation. No outside product photography, fabricated reviews, testimonials, or sales counts are included. The wordmark uses the supplied image via a CSS viewport to exclude Learning while preserving the icon separately. Every listed product now has three separately exported colour-specific raster images in `public/images/variants/`; hybrid products also have colour-specific rear views. Seven stationery sheets and three individual Pad colour images were created using the built-in image-generation tool; prompts are in `docs/variant-image-prompts.json`. `pnpm --filter @aivo/shop assets:variants` exports the approved sheet views without recolouring them. The product-media manifest maps exact colour IDs to images. Card swatches, product galleries, URL colour parameters, and cart images use the same mapping.

## Prelaunch customer information

Complete draft delivery, returns/refunds, shop privacy, store terms, product guidance, school ordering, payment FAQs, and support copy now replace the earlier placeholders. The editable text is in `src/lib/shop-policies.ts`; the full Markdown export is `docs/AIVO_Shop_Prelaunch_Policies.md`. Commercial proposals and verified business sources are listed in `docs/Prelaunch_Policy_Review_Notes.md`. These are visible prelaunch drafts, not currently effective selling terms.
