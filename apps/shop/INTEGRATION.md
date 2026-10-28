# Integrating shop.aivolearning.com

Confirmed platform repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Requirements and source evidence are in `docs/platform-requirements.md`. The shop retains an independent visual theme.

## Deployment target

Deploy the **production build** of this repository on the Node-compatible hosting environment used by the Aivo team, such as its Vercel organisation. The private ChatGPT Site is for visual and interaction review and serves a static export; it is not the production payment backend.

For a Vercel project in this monorepo, use the repository root, select pnpm, set the install command to `pnpm install --frozen-lockfile`, and set the build command to `pnpm --filter @aivo/shop build`. Leave Output Directory at the framework default. Use Node 22.18+ or 24. Configure the server environment variables through the hosting dashboard.

Add `shop.aivolearning.com` to that project and set the exact DNS record returned by the hosting provider in the domain’s DNS account. Do not guess a CNAME target or replace the existing root, www, mail, API, or app records. Confirm HTTPS and direct navigation to product and cart routes before adding links publicly.

## Main website navigation

Add a normal server-rendered link labelled “Shop” or “Aivo Shop” to the existing header, footer, and relevant product pages:

```tsx
<a href="https://shop.aivolearning.com/">Shop</a>
```

Link directly to a product from a lesson or product section:

```tsx
<a href="https://shop.aivolearning.com/products/create-starter-kit/">
  Explore Aivo Create
</a>
```

The storefront already includes return links to `https://aivolearning.com`. Confirm that this is the correct canonical main-site origin before launch.

## Mobile app: simplest first integration

Open the HTTPS storefront in the device’s system browser. No duplicated mobile catalogue, app account token, or payment form is required. For an Expo/React Native app:

```tsx
import * as WebBrowser from 'expo-web-browser';

async function openShop() {
  await WebBrowser.openBrowserAsync('https://shop.aivolearning.com/');
}
```

If the existing app does not use Expo:

```tsx
import { Linking } from 'react-native';
await Linking.openURL('https://shop.aivolearning.com/');
```

Product links use the same `/products/<slug>/` paths. The cart lives in the browser on that device; it is not currently shared with app storage or an Aivo account. Payment returns to the shop’s status page. Test checkout return handling on both iOS and Android.

Do not append child names, diagnoses, learner IDs, emails, login JWTs, or payment tokens to shop URLs. Public campaign tags can be added when a consent-aware analytics implementation is in place. No cross-app tracking has been added.

## Accounts and orders

Guest checkout is the implemented first release. If the current platform requires shared sign-in and order history, use its existing identity provider and a server-side OAuth/OIDC code flow after the correct repository/auth configuration is confirmed. Do not make app-wide auth cookies readable to every subdomain as a shortcut.

After shared identity is implemented, associate orders with the adult buyer’s subject ID server-side. Keep child learning records and health-related data out of commerce records. The shop does not currently grant software subscription access after a Pad purchase; add a verified entitlement consumer only after confirming the exact Pad bundle offer and subscription SKU.

## Catalogue API

The production app has `GET /api/catalog/` for public catalogue data. The checkout service remains authoritative for price and availability. If the mobile app later needs a native shopping UI, add a versioned authenticated/guest cart API and deliberate cross-origin/session design rather than exposing the current same-origin checkout endpoint to arbitrary origins.

## Files to move into a monorepo

Copy the shop source into `apps/shop/`, excluding `.git`, `.openai`, `.sites-runtime`, `node_modules`, `.next`, `.next-dev`, `out`, `.preview-source`, and `package-lock.json`. Preserve the relative `src/`, `public/`, `db/`, and `scripts/` structure. The repository uses an explicit `pnpm-workspace.yaml` list: add `"apps/shop"` after `"apps/platform-admin"`; it is not an `apps/*` glob. Set the copied package’s `build` script to `next build` and retain the static review script as `build:preview`. Refresh the monorepo lock with pnpm 10.26.1; do not copy the standalone npm lock over the root pnpm lock. Reuse the current monorepo’s Node/package-manager version and shared TS conventions. Do not replace the monorepo root package file. Keep checkout/database secrets scoped to the shop service.
