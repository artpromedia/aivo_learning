# Lead: public prompt 9, the guards

The lead builds this (the owner's rule: CI lists and e2e lanes are the lead's). Background:
`../public-site-brand.md`, "Prompt 9".

Branch: `claude/611-switch-on`.

## 1. Static route test (vitest)
`apps/web/src/app/__tests__/public-route-design.test.ts`:
- Glob `app/(marketing)/**/page.tsx`, `app/(campaign)/**/page.tsx`,
  `app/(approved-marketing)/**/page.tsx` and `app/case-study/page.tsx`.
- Leave out a route that `next.config.mjs` redirects (read the rules from the config the way
  `apps/web/src/lib/i18n/__tests__/locale-legacy-redirects.test.ts` does; do not copy the list).
- Every other route must import from `@/components/public-site/` and call
  `oneProductPublicSiteEnabled()`. A route that does not is on an allowlist inside the test. The
  allowlist may only shrink: the test fails if a listed route now passes, so it gets removed.
  Seed it with whatever still fails on today's base. The round-1 public prompts should have left it
  empty or close to it; list every entry in your report, with its file.
- No file under `components/public-site/**` imports `@/components/gate3/*`, except the data
  modules `familyMessages.json`, `pilotMessages.json` and `institutionsContent.ts`, and
  `ParentAccounts` in localized mode. None imports `MarketingSurface` or an `approved-family` module.
- No CSS under `components/public-site/**` contains `#fffaf1`, `#143f35`, `#e0eddb`, `#6836aa`,
  `#425c52`, `#cad9ca`, `#ced6c9`, `#e9dcfa`, `Manrope`, `"DM Sans"` or `Georgia` (case-insensitive).
Prove each assertion catches what it should: break one route or file on purpose, see the test fail,
undo it. Say in the report which you tried.

## 2. Browser brand check (Playwright, no screenshots, so no baselines)
`e2e/tests/ui/public-brand.ui.spec.ts`. For every path in `apps/web/src/app/sitemap.ts` `ROUTES`, in
`en`, `es` and `ar`, with the switches in `e2e/switches-on.env` (or whatever env file the existing
switch-on specs load; use the same):
- exactly one `header[data-aivo-masthead]` inside `[data-public-site]`;
- no element whose computed `background-color` is `rgb(255, 250, 241)` or `rgb(224, 237, 219)`;
- no `h1`, `h2`, `h3` or `em` whose computed `font-family` includes `Manrope` or `Georgia`;
- focus the first link in `main`: its outline colour is `rgb(22, 73, 173)`;
- each `/es/<legacy redirect source>` answers 308 to `/es/<destination>`.
Run it locally against `pnpm --filter web dev` or the e2e web server the other UI specs use. If you
cannot start one, say so; do not mark it passing.

## Also
- `apps/web/src/components/public-site` into the strict lists of `scripts/ci/design-ratchets.json`.
- Register the spec in its e2e lane.
- A route that fails goes back to the agent who rebuilt it, with the assertion.

## Checks before you push
From `apps/web`: `pnpm exec tsc --noEmit -p .`, the new vitest file, `src/components/public-site`
and `src/app/__tests__`. From the repo root: `node scripts/ci/check-design-ratchets.mjs`.

## Record
In `lead-status.md`: commits, runs with counts, the allowlist, routes that fail.
