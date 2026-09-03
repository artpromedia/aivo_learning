# Landing pricing correction + app-download experience — design-engineering record

Status: implemented · Owner: growth engineering + billing integrity · Baseline audited: `main` @ `04bb77c91798abf79469127df9cd36f7f8d7fd37` (prior audit baseline `89b51747…` re-audited; no catalog change in between)

Related: `docs/billing/household-multi-learner-billing.md` (household discount contract), `packages/billing-entitlements` (PLAN_CATALOG `2026-08-15.1`, ADDON_CATALOG `2026-08-01.1`, `household-graduated.v3`), design handoff `Scope picks and surface design` (boards 1a–1f), `docs/mobile-app/19-app-links-and-aasa.md` (store URL provisioning).

## 1. Commercial contract this change enforces

| Invariant | Where it is enforced |
| --- | --- |
| Subscriptions are per learner; no flat Family plan, no sibling coupon | `pricing.sibling.state` flag retired; sibling card removed; drift test forbids "Family plan" / "sibling discount" on customer surfaces |
| Free / Pro / Premium prices, trial terms, inclusions, seats come only from `PLAN_CATALOG` | `lib/marketing/family-pricing.ts` (one adapter); message catalogs carry no figures (`pricing-catalog-drift.test.ts`) |
| Household discount percentages come only from the SERVED, versioned policy | `server/services/billing/publicCatalog.ts` reads `GET /api/billing/plans` from billing-svc (zod-validated, fail closed); a served ladder with no discount renders nothing numeric |
| Free/sponsored learners never occupy a paid position; discount changes price only | Copy (`priceOnlyNote`, `trustNote`) + estimator math mirrors `householdDiscountAmountCents` (preview only) |
| Annual renders only when operational | `pricing.annual.enabled` flag AND served canonical annual amounts for every paid plan |
| AIVO Focus is an add-on, never a fourth column | `FocusAddOnCard` below the plan grid; `focus.readiness` flag AND served at catalog price |
| Trial = catalog `trialDays` + `requiresPaymentMethodForTrial` everywhere | billing-svc `PLAN_FEATURES` trial line derived from the catalog; parent-app copy branches on the flag; served/local disagreement degrades the public surface |
| Store links only for verified live listings | `@aivo/mobile-store-contract` `validateStoreListingUrl` (shared by web resolver, deploy step, smoke) |

## 2. Root causes fixed

1. The homepage families card was a flat plan stack with a presumptive badge; the billing engine's per-learner + graduated-savings model was invisible.
2. `/pricing` and `/families/pricing` had different sources (message-catalog tiers vs `getMarketingPricing`), a legacy sibling-offer flag, and generic `/signup` links.
3. The app-download component (`AppStoreBadges`) was dead code, dark-only, read `NEXT_PUBLIC_*` at build time (always null in the once-built image), and was documented as tested when no test existed.
4. Auth pages exposed no app option; the auth layout cannot read the pathname server-side.
5. Trial prose drifted: billing-svc served "30-day, card required" feature strings against a 14-day no-card catalog; two parent-app surfaces hardcoded "card required".

## 3. Implementation map

### Workstream A — one public pricing view model
- `apps/web/src/server/services/billing/publicCatalog.ts` — server-only reader of the served catalog (`BILLING_SVC_URL` via the service registry), zod schema, contiguous-ladder check, bounded timeout, short memo.
- `apps/web/src/lib/marketing/family-pricing-types.ts` — `FamilyPricingViewModel` (pure types + `savingsRenderable`, `paidPlans`).
- `apps/web/src/lib/marketing/family-pricing.ts` — `getFamilyPricingViewModel()`: canonical plans + served policy (`active | flat | unavailable`) + annual gate + Focus gate; served/canonical disagreement ⇒ `degraded: catalog_mismatch`.

### Workstream B — shared family pricing
- `components/marketing/pricing/FamilyPricingExperience.tsx` (composition), `FamilyPlanCards.tsx` (client; plan-intent CTAs `/signup?plan=<id>` on the app host; interval selector only when annual is served), `HouseholdEstimator.tsx` (props-driven ladder + estimator; annual toggle only when available), `MixedPlanExamples.tsx`, `FocusAddOnCard.tsx`.
- `/families/pricing` renders the full experience inside `GtmSubPage`; `/pricing` composes it for the family portion, keeps Enterprise as a separate contract-priced card, binds every prose figure as an ICU parameter, and builds JSON-LD offers from the view model.
- Test `components/marketing/pricing/__tests__/shared-implementation.test.ts` asserts both routes + the homepage column import the shared component/adapter and embed no constants.

### Workstream C — homepage families column
- `FamilyCommercialSummary.tsx` + `HouseholdSavingsCompact.tsx` (chips derived from `policy.tiers`; any tier count; open-ended last tier; null when not live). CTAs: Start free → app-host `/signup`; Compare family plans → `/families/pricing`. No estimator in the three-column section.
- Copy is state-bound: the savings heading/support (`heading`, `support`) render only when a served discount policy is renderable; otherwise the column uses `headingNoDiscount` / `supportNoDiscount`, which promise nothing about savings.
- Contrast: secondary notes (list-price tag, annual-pending, trial, examples, estimator captions) use the muted token, not the faint one, so every pricing surface passes axe WCAG 2.x AA in LTR and RTL.

### Workstream D/E — app download system + mounts
- `packages/mobile-store-contract`: `APP_STORE_LISTING_HOST`, `PLAY_STORE_LISTING_HOST`, `PLAY_STORE_LISTING_PATH`, `validateStoreListingUrl`, `STORE_ENV_VARS.appStoreUrl/playStoreUrl`, override validation.
- `apps/web/src/lib/app-store-links.ts` (pure resolution over an env record) + `apps/web/src/lib/app-stores.ts` (server-only `resolveAppStoreLinks()`, per-request, warn-once on rejection).
- `components/marketing/app-download/`: `AppDownloadLink` (client anchor; `app_download_click {store, surface, locale}`), `AppDownloadButtons` (variants dark/light/compact/auth), `AppDownloadSection` (homepage band slot), `MarketingFooterAppLinks`, `MobileNavAppLink`, `AuthAppDownloadPrompt`, `HomepageAppDownload`, `labels.ts`, `StoreGlyphs.tsx`.
- Mounts: `FinalCtaSection` slot (server-resolved, passed from the homepage), `SiteFooter` column, `SiteHeader → MobileNavDrawer storeLinks`, `app/(auth)/layout.tsx → AuthAppPrompt` (server resolve + client `AuthAppPromptGate` suppresses `/signin/callback/*`, `/signout`, `/verify-email`, `/signin/review`), mirrored on `/invite/[token]`.

### Workstream F — configuration
- Runtime, public, server-read: `AIVO_APP_STORE_URL` / `AIVO_PLAY_STORE_URL` (legacy `NEXT_PUBLIC_*` read as fallback). GitHub Variables → `reusable-deploy.yml` "Ensure app-links identity ConfigMap" (shape-validated) → ConfigMap `aivo-app-links-env` → `web-learner` restart on change.
- Registered in: credential matrix row `CORE-007` (+ md §9), `environment-secret-matrix.md`, `github-secrets-provisioning.md`, `github-secrets-template.md`, `kubernetes-secrets-provisioning.md`, `kubernetes-secrets-template.yaml` (ConfigMap example), `docs/mobile-app/19-app-links-and-aasa.md`, `docs/release/store-submission-checklist.md`, all `.env` examples, public claim `app-availability` disclosure.
- Smoke: `scripts/smoke/smoke-store-listings.sh` (+ harness in `release:gate:meta`), wired into `reusable-smoke.yml` for both environments; staging spec `e2e/tests/staging/store-listings.spec.ts`.

### Workstream G — localization
- New keys in every published locale (en, es, fr, de, pt, zh, ja, ko, ar, hi): homepage families copy, `marketing.familyPricing.*`, household examples, `marketing.appDownload.*`, `auth.appPrompt.*`. Price-bearing tier/add-on cards and the sibling card were removed from every locale; `/pricing` prose was rebound to ICU parameters (`{proPrice}`, `{days}`, …). The learner "family plan" string and two Hindi "Family Plan" billing strings were reworded.

## 4. State matrix (as implemented)

| State | Homepage families column | Family pricing experience | Store surfaces |
| --- | --- | --- | --- |
| Catalog OK, policy active | plans + compact ladder + trial note | cards + ladder + estimator + examples | — |
| Policy flat (rollout off) / unavailable | plans, generic support line, no ladder | cards only; no ladder/estimator/examples | — |
| Served ≠ canonical (price or trial) | degraded copy + Compare CTA | degraded panel (Contact / Try again) | — |
| Annual flag off or not served | annual-pending note | no selector, pending note | — |
| Focus not approved/served | — | no add-on card | — |
| Both / one / no store URL | — | — | both / one / nothing (no wrapper) |
| Auth transient route | — | — | prompt suppressed |

## 5. Operator actions that remain

1. Create the App Store Connect record (numeric app id) and the Play listing; only then set `AIVO_APP_STORE_URL` / `AIVO_PLAY_STORE_URL` as GitHub Variables (staging only if product/legal permit the public claim).
2. Run `bash scripts/smoke/smoke-store-listings.sh --env production` after deploy; then record `evidenceRefs` + `verifiedAt` (+ approved `publicText`) on public claim `app-availability`. Code never flips this claim.
3. billing-svc production does not mount `aivo-enterprise-flags`, so `AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY` is absent there and the served policy is `household-flat-list.v1` (no discount). Until the rollout flag is provisioned to billing-svc, every public surface deliberately shows no ladder — exactly the fail-closed behavior the contract requires. Rolling the discount out is a billing-svc configuration change, not a web change.
