# Devin Handoff Report — Design Sweep (`devin/611-sweep-public-company`)

- **Base branch:** `origin/claude/611-switch-on` (`7b4ba6043`)
- **Lane branch:** `devin/611-sweep-public-company`
- **PR / Actions / Staging:** None opened, none triggered, staging untouched.

---

## 1. Prompt 7 — Locale-Prefixed Legacy Redirects (Route Change)

> **Routing change notice:** This prompt modifies `apps/web/next.config.mjs` `redirects()` and therefore changes routing. Lead approval is required before integration (owner go-ahead recorded in `design-sweep/RULES.md`).

- Consolidated all 43 unprefixed permanent public marketing redirects in `apps/web/next.config.mjs` into a single `PUBLIC_MARKETING_REDIRECTS` array and generated matching `/:locale(es|fr|de|pt|ar|zh|ja|ko|hi)/<source>` -> `/:locale/<destination>` rules from `SUPPORTED_LOCALES` / `DEFAULT_LOCALE` (`@aivo/i18n-contract`).
- Kept the query-conditional `/pricing?for=schools` -> `/institutions/schools-districts#cost` rule strictly ahead of plain `/pricing` -> `/families/pricing` for both unprefixed and locale-prefixed paths.
- Did not delete any legacy page files (reserved for the lead's removal step).
- Added `apps/web/src/lib/i18n/__tests__/locale-legacy-redirects.test.ts` verifying every unprefixed permanent marketing redirect across all 9 non-default locales, the `/<locale>/pricing?for=schools` ordering, and `/es/careers` resolution before middleware (`next.config.mjs` `redirects()` run before `middleware.ts` on apex hosts; `www.aivolearning.com/es/careers` canonicalizes to apex 308 in middleware, which then hits the redirect).

---

## 2. Prompt 4 — Company, Blog, Contact, and Aivo Pad

All routes below are **built without an approved sample** (built strictly from `--access-*` tokens and `PublicSite.module.css` primitives for owner review):
- `/about` (`apps/web/src/components/public-site/CompanyAbout.tsx` + `.module.css`)
- `/contact` (`apps/web/src/components/public-site/ContactPage.tsx` + `.module.css`)
- `/blog` and `/blog/[slug]` (`apps/web/src/components/public-site/BlogPages.tsx` + `.module.css`)
- `/aivo-pad`, `/aivo-pad/reserve`, `/aivo-pad/thank-you` (`apps/web/src/components/public-site/PadPages.tsx`, `PadFinishChooser.tsx`, `PadPages.module.css`)

Key notes:
- Branched all 7 `page.tsx` files on `oneProductPublicSiteEnabled()`; flag-off paths and existing `gate3` / `marketing` files are untouched.
- English `/about` and `/aivo-pad` copy comes verbatim from `gate3/PublicPages.tsx` (`About()`) and `gate3/Platform.tsx` (`Pad()` / `PadChooser`), while non-English locales keep their existing `next-intl` keys (both sources preserved verbatim because English and non-English content differ today).
- `ContactForm`, `PadReserveFlow`, `PadThankYou`, pricing, reserve flow logic, Stripe calls, and blog JSON-LD are unchanged.
- **Aivo Pad device-finish swatch hex constants retained (open question Q3):** exported as `PAD_FINISH_SWATCHES` in `apps/web/src/components/public-site/PadFinishChooser.tsx` (derived from `AIVO_PAD_VARIANTS` in `apps/web/src/lib/aivo-pad.ts`):
  - Aivo Violet: `#8D74D1` / `#28B5BC`
  - Aivo Aqua: `#28B5BC`
  - Midnight Navy: `#313952` / `#28B5BC`
  - Lavender + Teal: `#886FC7` / `#1FB6AD`
  - Orchid Purple: `#8250B4` / `#C255AE`

---

## 3. Prompt 5 — Partners and Institutions Discovery

- Added `apps/web/src/components/public-site/Partners.tsx` (`PartnersHub`, `PartnersEnquiry`), `InstitutionsDiscovery.tsx`, and `Partners.module.css` using the `Schools.tsx` structure and `--access-*` tokens.
- Branched `/partners`, `/partners/enquiry`, and `/institutions/discovery` `page.tsx` files on `oneProductPublicSiteEnabled()`; flag-off paths are untouched.
- Preserved English copy verbatim from `gate3/Institutions.tsx` and `gate3/institutionsContent.ts`, and non-English copy verbatim from `marketing.gtm.{partners,enquiry,discovery}`.
- Preserved all 5 canonical partner anchors (`#providers`, `#foundations`, `#government`, `#referral`, `#research`) on `/partners` in every locale.
- Kept `IntakeForm` submit endpoint, fields, consent text, and analytics untouched (restyled only through `.intakeWrap`).

---

## Verification Run

| Command | Result |
| --- | --- |
| `pnpm --filter web exec vitest run src/components/public-site src/lib/i18n/__tests__/locale-legacy-redirects.test.ts src/lib/i18n/__tests__/marketing-middleware.test.ts` | **11 files, 152 / 152 passed** |
| `pnpm --filter web exec vitest run src/lib/auth/__tests__/canonical-host.test.ts` | **1 file, 34 / 34 passed** |
| `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter web exec tsc --noEmit -p .` | **PASS** (0 errors) |
| `node scripts/ci/check-design-ratchets.mjs` | **PASS** (`focus utilities 1045 in 57 folders, raw colours 4421 in 70 folders; none above its record`) |
| `node scripts/check-language-surface-copy.mjs` | **PASS** (`0 finding(s), 0 blocking, 0 baselined`) |
| `node scripts/i18n-audit.mjs` | **PASS** (`0 findings`) |
| `node scripts/ci/check-official-logo.mjs` | **PASS** |

## What Was Not Run

- These pages were not opened in a live browser; verification was performed via Vitest (`jsdom`), TypeScript typecheck, and the repo's static ratchet/copy/i18n/logo scripts.
- GitHub Actions workflows — intentionally not triggered per handoff rules.
