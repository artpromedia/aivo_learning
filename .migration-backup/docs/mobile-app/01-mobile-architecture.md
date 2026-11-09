# Mobile architecture

## Shape

`apps/mobile` is an Expo app that shares the monorepo's data layer rather than
duplicating it. Three aliases carry that:

| Alias | Target | Why |
| --- | --- | --- |
| `@/*` | `apps/web/src/*` | one typed API client, one set of contracts, one `useResult` |
| `@messages` | `apps/web/messages/*` | one locale catalog for both platforms |
| `@aivo/*` | `packages/*/src` | design tokens, nav registry, state/accessibility/i18n contracts, lesson shell, stage engine |

There is no mobile-only API client, tutor list, role table, navigation registry
or message catalog. A change to any of those lands on both platforms at once,
and the parity tests fail the build when they drift.

## State, separated

| Concern | Where | Notes |
| --- | --- | --- |
| Session / role / active learner | `AppContext` | `authRole`, `currentUser`, `availableRoles`, `activeLearnerId` |
| Navigation | `AppContext` over `src/navigation/navState.ts` | pure reducer, unit-tested independently of React |
| Server state | `useData` over the shared `useResult` | per-screen, keyed on the ids in its deps |
| Learner accessibility + tier theme | `learnerProfile` | drives font scale, motion, scan delay, response modes |
| Switch scanning | `SwitchScan` | provider + `ScanTarget` |
| Lesson lock | `LessonLockProvider` | AIVO Pad device lock during a session |
| Offline queue | `src/lib/offline.ts` | SecureStore-backed outbox, foreground auto-flush |

`AppContext` is not a god-provider: it holds session and navigation, and
nothing else. Learner accessibility, scanning and lesson lock each own their
own provider so a learner-only concern never re-renders an adult shell.

## Fail-closed identity

`useSessionUserId()` and `useSessionTenantId()` **throw** when called outside an
authenticated session (or, for the tenant hook, outside a tenant). They do not
fall back to a placeholder. The app-level `ErrorBoundary` turns that invariant
violation into a calm, recoverable screen.

This matters because the failure it replaces was silent: a `?? "liam"` /
`?? "family"` fallback issued real backend reads and writes against a
fabricated identity, and looked like working software.

## The dev-only scenario simulator

`useData` can return synthetic empty/error states for the in-app scenario
toggle. Both the toggle and the substitution are `__DEV__`-gated, so a release
build always runs the real fetcher with no artificial latency. Gating it at the
data layer — not only in the toggle UI — is what makes a mis-set value unable
to fabricate a 5XX for a signed-in parent.

## Directory map

```
apps/mobile/
  App.tsx                  shell: auth gate, role shells, deep links, push
  src/
    AppContext.tsx         session + navigation + active learner
    navigation/
      navState.ts          pure navigation reducer (no React, no storage)
      destinations.ts      per-role navigable sets, DERIVED from registry+parity
      navBadges.tsx        live counts for the registry's badgeSource
    auth.ts                tokens, refresh, MFA, PIN, invite accept, role switch
    routeParity.ts         web↔mobile route table + deep-link resolver
    nav.ts                 nav items, generated from @aivo/nav-registry
    shared.ts              the single import point for the shared API layer
    useData.ts             Result-shaped reads
    theme.ts               RN surface of @aivo/design-tokens
    i18n.tsx               ICU-lite translator over the web catalogs
    lib/offline.ts         outbox + lesson cache, wired to SecureStore
    components/            shared primitives, chrome, state kit
    screens/               60 role surfaces
    __tests__/             node:test units + jest-expo component suites
  .maestro/                E2E flows and reusable sign-in helpers
  scripts/                 audit:copy, audit:design, store asset export
```
