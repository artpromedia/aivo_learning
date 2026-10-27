# [F08] Translate the billing money path; locale-aware dates in admin and IEP views

## Gaps closed
- G-084 ~200 of 998 web components hardcode English, including billing (P2; this prompt covers the billing path and the five highest-traffic adult views)
- G-094 (dates part) 29 hardcoded `"en-US"` formats (P3)

## Prerequisites
None. No backend contract change.

## App and routes
`apps/web`: `/parent/billing` and its components under `apps/web/src/components/parent/billing/` (`HouseholdBillingCenter.tsx`, `AddLearnerJourney.tsx`, `CheckoutStatusPanel.tsx`, `CouponRedemptionCard.tsx`); `apps/web/src/app/parent/billing/page.tsx`; date helpers in `apps/web/src/lib/admin-dashboard/{school-builders,sped-builders,district-builders,view-helpers}.ts`, `apps/web/src/components/staff-iep/case/fmt.ts`, `apps/web/src/server/services/integrations/service.ts`; `apps/platform-admin/src/components/intel/execution/LiveStatePanel.tsx`.

## Context
The web app ships 10 locales (`apps/web/messages/{en,es,fr,de,pt,hi,ar,zh,ja,ko}.json`) including Arabic RTL. Billing components render raw English, for example `HouseholdBillingCenter.tsx:110` "Loading household billing…", `:113` "Try again"/"Get help", `:140` "Couldn't restore this subscription…", and `app/parent/billing/page.tsx:26` "Individual learner subscription". A Spanish-locale parent sees a mixed-language checkout. Dates in admin dashboards and staff IEP case views are formatted with a hardcoded `"en-US"`, so every locale gets US formats. Parents are mostly on phones.

## Files to read first
1. `apps/web/src/components/parent/billing/*`
2. `apps/web/src/app/parent/billing/page.tsx`
3. `apps/web/messages/en.json` and one non-English file (key structure)
4. `scripts/i18n-audit.mjs`, `scripts/i18n-audit-baseline.json`, `scripts/check-i18n-call-sites.mjs`
5. The date helper files listed above
6. Existing locale-aware formatter if one exists (grep `useFormatter|Intl.DateTimeFormat(locale`)

## Required changes
1. Move every user-visible string in the billing components and page to message keys under a `billing.*` namespace; use `useTranslations` / `getTranslations` per existing usage. Include loading, empty, error and success copy, button labels, aria-labels, and price-explanation text. Prices continue to come from `getDisplayPrice` (do not build price strings in the UI).
2. Add the keys to all 10 message files. Non-English values: if professional translations are not available by merge time, use English with the repo's translation-pending marker and list the keys in the PR so the Crowdin flow (`crowdin.yml`) picks them up.
3. Dates: replace hardcoded `"en-US"` in the listed helpers with the active locale (pass `locale` from the request/`useLocale()`), using `Intl.DateTimeFormat(locale, ...)` with the same options. Times shown with a date use the viewer's time zone (browser) on client components; server-rendered admin tables use the user's `timezone` field if present, else the tenant's, else UTC with a "UTC" suffix.
4. Update `scripts/i18n-audit-baseline.json` only by removing entries you fixed (never by adding).

## Design constraints
- Use existing design tokens and components; no layout change except where longer translated strings need wrapping (allow wrap, never truncate prices).
- Accessibility: `lang` and `dir` follow the locale (already handled by layout; verify RTL renders billing correctly in Arabic).
- Responsive: must work at 360px, 768px, and 1280px widths, including Arabic RTL at 360px.

## Do not
- Do not modify API clients or request shapes.
- Do not add dependencies.
- Do not change price computation or plan data.

## Tests to write
- Component tests rendering `HouseholdBillingCenter` in `es` and `ar`: no English literals from the old hardcoded set appear.
- Unit tests for each changed date helper with `de` and `ja` locales.
- Playwright `e2e/tests/ui/billing-locale.ui.spec.ts`: open `/es/parent/billing` and `/ar/parent/billing` as a seeded parent; assert translated headings and RTL direction.

## Verification
```
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web lint && pnpm --filter @aivo/web test
node scripts/i18n-audit.mjs
node scripts/check-i18n-call-sites.mjs
node scripts/check-locale-single-registry.mjs
cd e2e && npx playwright test tests/ui/billing-locale.ui.spec.ts --project=ui-chromium
```
Manual: switch locale with the language picker on `/parent/billing` at three widths, including Arabic.

## Definition of done
- Verification passes; i18n audit baseline shrinks.
- Screenshots of `/parent/billing` in en, es, ar at 360, 768, 1280 attached to the PR.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
