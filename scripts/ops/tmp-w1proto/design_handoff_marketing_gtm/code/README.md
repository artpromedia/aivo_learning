# code/ — the implemented slice

Real `.tsx`/`.ts` written against this repo's actual conventions, mirroring `apps/web` paths so you can copy the tree straight over. This is **PR 2 + PR 3 foundations**: global chrome and the eight-section homepage, plus the flag, pricing and analytics layers every later PR depends on.

## Decisions taken (you asked me to decide)

Each one follows what `main` already does, not what I'd pick in a vacuum.

| Decision | Choice | Why |
|---|---|---|
| Styling | **Tailwind v4 with theme tokens** (`text-ink`, `shadow-purple`, `rounded-card`, `bg-gradient-primary-br`) | `apps/web/src/app/globals.css` states that `scripts/ci/check-design-system.mjs` fails the build on hex literals. New design values ship as a `tokens.json` patch, not inline hexes. |
| Component model | **Server components, three client islands** | The existing marketing components are `async` server components using `getTranslations` from `next-intl/server`. Only the mega menu, drawer, audience selection and final CTA need state. |
| Copy | **Extracted to `messages/en.marketing.json`** | Every marketing component in `main` reads `marketing.*` through `getTranslations`; inline English would be the only page not doing so. |
| Data | **Adapter over the catalog package, degrade on failure** | `apps/web` depends on `@aivo/billing-entitlements` directly, and `docs/subscription-package-catalog.md` forbids frontend plan cards. |
| Icons | **`lucide-react`** | Already the marketing icon source (`AudiencePage.tsx`, `TutorCard.tsx`). |
| Claims | **Flags gate surfaces; `GovernedClaim` gates text** | You already have `@aivo/public-claims-registry` with a release gate. My flags decide whether a surface renders; your registry decides what it may say. Both apply — I did not reinvent the second. |
| Tests | **Vitest flag contract + Playwright/axe guardrails** | Mirrors `e2e/tests/ui/a11y-marketing.ui.spec.ts` and the existing drift-test culture. |

## Palette conflict you should decide on

The designs use the **design-system slate scale** (`#0F172A` ink, `#64748B` muted, `#F1F5F9` borders). `apps/web` marketing uses a **purple-tinted neutral scale** (`#1C1733` ink, `#5B5470` muted, `#ECE7F6`/`#EFEAF8` borders) — visible in `PageHero.tsx` and the old `(marketing)/layout.tsx`.

I wired the code to the **semantic tokens** (`text-ink`, `text-muted`, `border-subtle`), so it renders with whatever those variables resolve to today — i.e. it inherits the repo's existing palette and stays consistent with the rest of the site. If you want the design's slate values instead, change the token values once in `packages/design-tokens/tokens.json`; no component changes. Pick one before PR 3 review, or the homepage will read slightly cooler than the pages around it.

## Files

```
packages/design-tokens/tokens.marketing.patch.json   merge → rebuild the package first
apps/web/tailwind.config.marketing.patch.ts          merge into theme.extend
apps/web/messages/en.marketing.json                  merge into messages/en.json under "marketing"

apps/web/src/lib/marketing/flags.ts                  13 flags, fail closed, owners, legal-signoff list
apps/web/src/lib/marketing/pricing.ts                catalog adapter + degraded state
apps/web/src/lib/marketing/analytics.ts              typed events, consent-gated, no PII by construction
apps/web/src/lib/marketing/__tests__/flags.test.ts   the flag contract, asserted

apps/web/src/components/marketing/nav/nav-model.ts   ONE IA model for header + drawer + footer, plus redirects
apps/web/src/components/marketing/nav/SiteHeader.tsx server shell
apps/web/src/components/marketing/nav/MegaMenu.tsx   client, Esc + focus restore + outside-click
apps/web/src/components/marketing/nav/MobileNavDrawer.tsx  client, focus trap, scroll lock, RTL
apps/web/src/components/marketing/nav/HeaderCtas.tsx client, audience-aware CTA state
apps/web/src/components/marketing/ConsentBanner.tsx  client, equal-weight choices, reopenable
apps/web/src/components/marketing/SiteFooter.tsx     server, built from nav-model
apps/web/src/components/marketing/primitives/Cta.tsx
apps/web/src/components/marketing/primitives/StatusChip.tsx   AssuranceChip · EvidenceChip · SyntheticBadge · NotYetMeasured
apps/web/src/components/marketing/home/*.tsx         8 sections
apps/web/src/app/(marketing)/layout.tsx              landmarks + chrome
apps/web/src/app/(marketing)/page.tsx                homepage + JSON-LD

e2e/tests/ui/marketing-home.ui.spec.ts               GTM guardrails + axe at 4 widths + RTL + 320px
```

## Install order

1. Merge the tokens patch into `packages/design-tokens/tokens.json`, rebuild the package (`--marketing-*`, `--glass-*`, `--hero-glow-*`, `--type-*`, `--space-*`, `--container-*`, `--size-*` and `--shadow-selected` must appear in the generated CSS).
2. Merge `tailwind.config.marketing.patch.ts` into `theme.extend`. Confirm container queries are available — the type scale is `cqw`-based and every section carries `@container`.
3. Merge `en.marketing.json` into `messages/en.json` under the existing `marketing` key, then run your i18n catalog script so the other locales get placeholders.
4. Copy the `src/` tree. Delete the old inline header/footer from `(marketing)/layout.tsx` — `SiteHeader`/`SiteFooter` replace them.
5. Add `LEGACY_REDIRECTS` from `nav-model.ts` to `next.config.mjs` as permanent redirects.
6. `pnpm test` (flag contract) and `pnpm e2e -- marketing-home` (guardrails + axe).

## Known gaps — deliberate, not forgotten

- **`SkipLink` import** assumes `@/components/shell/Topbar` still exports it, as it does on `main`.
- **`@aivo/billing-entitlements` named exports** (`PLAN_CATALOG`, `PLAN_CATALOG_VERSION`, `getDisplayPrice`) are used as documented in `docs/subscription-package-catalog.md`; if the package's public surface differs, `pricing.ts` is the only file to adjust.
- **`MARKETING_FLAGS` env var** is a placeholder transport. Swap for the platform config service, keeping the per-key validate-then-fallback contract.
- **Tutor and avatar assets** are referenced at `/assets/tutors/*.png` and `/assets/avatar-*.png`. Copy from `packages/brand/assets/tutors/` into `apps/web/public/assets/tutors/` (or repoint the paths).
- **Analytics transport** hooks `window.aivoAnalytics.track`. Point it at your real client inside `send()` — the consent and no-PII guarantees live at that one choke point.
- **Sections 3–5 previews are synthetic and badged.** Swap card-by-card for approved captures; keep the badge until the capture is real.
- **PRs 4–6 are not built.** The primitives, flags, analytics and nav model they need are all here.

## What I could not do from here

I can't run your build, install dependencies, hit your real API, or deploy. Type errors against your exact package versions, i18n catalog validation, and the axe run all need a real checkout. Treat this as review-ready code, not verified-green code.
