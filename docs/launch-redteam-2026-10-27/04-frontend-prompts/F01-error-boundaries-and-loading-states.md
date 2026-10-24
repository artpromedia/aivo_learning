# [F01] Error boundaries for platform-admin and help-center; route-level loading skeletons

## Gaps closed
- G-044 platform-admin has no error boundary; help-center also (P1)
- G-083 No `loading.tsx` anywhere; server-awaited admin pages appear frozen (P2)

## Prerequisites
None (no backend contract change).

## App and routes
- `apps/platform-admin`: root `src/app`, and `src/app/platform` (every console).
- `apps/help-center`: root `src/app`, `(site)` group, `admin`.
- `apps/web`: `src/app/admin` (district and school consoles), `src/app/(iep-workspace)`, `src/app/(staff)`.

## Context
apps/web has a styled `app/error.tsx` and `app/global-error.tsx` that log the error digest and offer retry. platform-admin and help-center have neither, so an uncaught render error in the support control plane or the help site shows Next's unstyled default page with no retry and no reference for support. No Next app has a `loading.tsx`, so server components that await data (for example `apps/web/src/app/admin/district/overview/page.tsx:26`, `apps/platform-admin/src/app/platform/layout.tsx:19` which awaits notifications for every console) show nothing while waiting. Users: internal support operators on desktop for platform-admin; parents and educators on phone or laptop for help-center; district and school admins mostly on desktop for `/admin`.

## Files to read first
1. `apps/web/src/app/error.tsx`, `apps/web/src/app/global-error.tsx`
2. `apps/web/src/components/states/Loading.tsx`, `ErrorState.tsx`, `EmptyState.tsx`
3. `apps/platform-admin/src/app/layout.tsx`, `src/app/platform/layout.tsx`
4. `apps/help-center/src/app/layout.tsx`, `src/app/(site)/layout.tsx`, `src/app/admin/layout.tsx`
5. `packages/design-tokens/src/index.ts`
6. `apps/web/src/app/admin/layout.tsx`, `src/app/(iep-workspace)/layout.tsx`

## Required changes
1. platform-admin: add `src/app/error.tsx` (client component) and `src/app/global-error.tsx` modeled on web's, using platform-admin's existing shell styles and tokens. Copy:
   - Heading: "Something went wrong on this page"
   - Body: "The page hit an error. Your work on other pages is not affected."
   - Reference line: "Reference: {digest}" (only when `error.digest` exists)
   - Buttons: "Try again" (calls `reset()`), "Back to overview" (link to `/platform`)
   Add `src/app/platform/error.tsx` so a console error keeps the platform nav visible.
2. help-center: add `src/app/error.tsx` and `src/app/global-error.tsx`. Copy:
   - Heading: "We couldn't load this page"
   - Body: "Please try again. If it keeps happening, you can still contact support."
   - Buttons: "Try again", "Contact support" (link to `/contact`)
3. Loading skeletons: add `loading.tsx` to `apps/web/src/app/admin`, `apps/web/src/app/(iep-workspace)`, `apps/web/src/app/(staff)`, `apps/platform-admin/src/app/platform`, `apps/help-center/src/app/(site)`. Each renders the shared `Loading` component (web) or the app's equivalent inside the page frame, with an accessible label: "Loading…" announced via `role="status"` and `aria-live="polite"`. Keep skeletons simple: header bar plus three content blocks using token spacing.
4. Do not add `loading.tsx` to learner routes; the learner stage has its own transitions and an extra skeleton would cause a flash.

## Design constraints
- Use existing design tokens from `packages/design-tokens` and shared state components in `apps/web/src/components/states/`. Do not introduce new colors, spacing values, or one-off components. help-center currently uses raw hex in `app/admin/layout.tsx:28-37`; use tokens in the new files.
- Accessibility: error pages move focus to the heading on mount (`tabIndex={-1}` + `focus()`); buttons are real `<button>`/`<a>` with visible focus rings; loading status uses `role="status"`; respect `prefers-reduced-motion` (no shimmer animation when reduced).
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not modify API clients outside `apps/web/src/lib/api` (none needed here) or change request shapes.
- Do not add dependencies.
- Do not change middleware or layouts' auth logic.

## Tests to write
- `apps/platform-admin/src/app/__tests__/error-boundary.test.tsx`: renders heading and digest; "Try again" calls `reset`.
- `apps/help-center/src/app/__tests__/error-boundary.test.tsx`: same.
- Playwright `e2e/tests/plane/platform-error-boundary.spec.ts`: a test-only route or fixture that throws during render shows the boundary, not Next's default.
- axe check on both error pages in the existing help-center axe e2e.

## Verification
```
pnpm --filter @aivo/platform-admin typecheck && pnpm --filter @aivo/platform-admin lint && pnpm --filter @aivo/platform-admin test
pnpm --filter @aivo/help-center typecheck && pnpm --filter @aivo/help-center lint && pnpm --filter @aivo/help-center test
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web test
pnpm e2e:plane
pnpm ci:design-system
```
Manual: run platform-admin locally, throw in a console page component, confirm the boundary at three widths; throttle the network in devtools and open `/admin/district/overview` on web, confirm the skeleton appears.

## Definition of done
- Verification passes.
- Screenshots of each changed state (error page, loading skeleton) at 360, 768, 1280 widths attached to the PR.
- No render error in platform-admin or help-center produces Next's default error page.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
