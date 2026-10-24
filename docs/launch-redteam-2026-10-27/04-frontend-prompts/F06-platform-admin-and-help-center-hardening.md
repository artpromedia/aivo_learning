# [F06] platform-admin fixture guard, skip links, help-center tokens, internal design-system page

## Gaps closed
- G-085 platform-admin browser fixture flag has no production guard (P2)
- G-094 Locale and chrome polish: SkipLink missing in platform-admin and help-center; help-center raw hex; public `/design-system` (P3)

## Prerequisites
None. No backend contract change.

## App and routes
- `apps/platform-admin/src/lib/platform-api/client.ts`, `src/app/api/platform/learners/[id]/profile/route.ts`, root layout.
- `apps/help-center/src/app/layout.tsx`, `src/app/admin/layout.tsx`.
- `apps/web/src/app/design-system/page.tsx`.

## Context
platform-admin's server loaders refuse fixtures in production (`src/lib/platform-api/server.ts:37`, `NODE_ENV !== "production"`), but the browser client enables fixtures whenever `NEXT_PUBLIC_PLATFORM_FIXTURES === "true"` (`client.ts:11`), and the learner profile route does the same (`route.ts:150`). A mis-set public env var in a production build would show fabricated control-plane data to support operators as if it were real. Neither platform-admin nor help-center has a skip link, which web has in `apps/web/src/components/shell/RoleAppShell.tsx:29`. help-center admin uses raw hex colors (`app/admin/layout.tsx:28-37`). `/design-system` on the customer app is public with no guard.

## Files to read first
1. `apps/platform-admin/src/lib/platform-api/client.ts`, `server.ts`
2. `apps/platform-admin/src/app/api/platform/learners/[id]/profile/route.ts`
3. `scripts/check-platform-admin-no-fixtures.mjs`
4. `apps/web/src/components/shell/Topbar.tsx` (`SkipLink`), `RoleAppShell.tsx`
5. `apps/help-center/src/app/admin/layout.tsx`, `packages/design-tokens/src/index.ts`
6. `apps/web/src/app/design-system/page.tsx`

## Required changes
1. Fixture guard: in both platform-admin files, enable fixtures only when `process.env.NODE_ENV !== "production"` AND the flag is `"true"`. Extend `scripts/check-platform-admin-no-fixtures.mjs` to fail if any file reads `NEXT_PUBLIC_PLATFORM_FIXTURES` without the NODE_ENV guard.
2. Skip links: add a "Skip to main content" link as the first focusable element in platform-admin's platform shell and help-center's site and admin layouts, targeting `<main id="main">` (add the id where missing). Reuse web's `SkipLink` implementation pattern (copy the component into each app's components dir if it cannot be imported; keep identical behavior).
3. help-center tokens: replace raw hex in `app/admin/layout.tsx:28-37` with the matching tokens from `@aivo/design-tokens`; where no exact token exists, use the nearest semantic token and list the substitutions in the PR.
4. `/design-system`: return `notFound()` when `NODE_ENV === "production"` unless env `AIVO_SHOW_DESIGN_SYSTEM=1`; add `robots: { index: false }` metadata.

## Design constraints
- Use existing design tokens and shared components. Do not introduce new colors, spacing values, or one-off components.
- Accessibility: skip link visible on focus, meets AA contrast, moves focus to `main`.
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not modify API clients beyond the two fixture checks, or change request shapes.
- Do not add dependencies.

## Tests to write
- `apps/platform-admin/src/lib/platform-api/__tests__/fixtures-guard.test.ts`: production + flag true → fixtures off.
- `scripts/__tests__/check-platform-admin-no-fixtures.test.mjs` case for the new rule.
- Component tests for skip links in both apps (Tab once → link focused; Enter → focus on main).
- `apps/web` test: design-system page 404s in production mode.

## Verification
```
pnpm --filter @aivo/platform-admin typecheck && pnpm --filter @aivo/platform-admin test
pnpm --filter @aivo/help-center typecheck && pnpm --filter @aivo/help-center test
pnpm --filter @aivo/web test
node scripts/check-platform-admin-no-fixtures.mjs
pnpm ci:design-system
pnpm e2e:plane
```
Manual: Tab from the address bar on platform-admin and help-center; skip link appears and works.

## Definition of done
- Verification passes.
- Screenshots of the focused skip link and the recolored help-center admin header at 360, 768, 1280 attached to the PR.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
