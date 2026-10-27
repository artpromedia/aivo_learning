# [F02] Shared API client: request timeouts and retry affordance (web and mobile)

## Gaps closed
- G-082 Shared API client has no fetch timeout; views hang in "loading" on stalled networks (P2)

## Prerequisites
None. No backend contract change. Existing error envelope codes used: `SERVICE_UNREACHABLE` (BFF 502), `SERVICE_UNCONFIGURED` (503).

## App and routes
- `apps/web/src/lib/api/index.ts` (`call()` at ~:290) and `apps/web/src/lib/api/wire/transport.ts` (`viaService` :58, `viaServiceWrite` :122).
- apps/mobile consumes the same layer via `apps/mobile/babel.config.js` aliases.
- Affects every view using `Result<T>` with `Loading`/`ErrorState`.

## Context
Neither transport passes an `AbortSignal`. On school Wi-Fi or a mobile network that stalls mid-request, a view stays in "loading" until the OS TCP timeout (minutes). Mobile writes are protected by the offline outbox, but reads and the learner stage hang. Learners on Chromebooks and phones are the most affected users.

## Files to read first
1. `apps/web/src/lib/api/index.ts` (the `call()` helper and `Result` type)
2. `apps/web/src/lib/api/wire/transport.ts`
3. `apps/web/src/components/states/ErrorState.tsx`, `Loading.tsx`
4. `apps/web/src/lib/api/__tests__/` (existing transport tests)
5. `apps/mobile/src/lib/offline.ts` (do not double-queue writes)

## Required changes
1. Add a timeout to every fetch in `call()`, `viaService`, `viaServiceWrite`: default 15 s for reads, 30 s for writes, overridable per call via an optional `timeoutMs` option (do not change positional parameters). Use `AbortSignal.timeout(ms)` combined with any caller signal via `AbortSignal.any` where available, with a small fallback for runtimes without `AbortSignal.any` (React Native: implement with an `AbortController` and `setTimeout`).
2. On timeout, return the existing error result with `code: "REQUEST_TIMEOUT"` and `retryable: true`; on network failure, `code: "SERVICE_UNREACHABLE"`, `retryable: true`. Do not throw to callers that currently receive a `Result`.
3. Reads only: one automatic retry with 500 ms jitter on `REQUEST_TIMEOUT` / `SERVICE_UNREACHABLE` / HTTP 502/503/504. Never auto-retry writes (mobile outbox owns write retry).
4. `ErrorState` gets copy for these codes when the view does not supply its own:
   - Title: "This is taking too long"
   - Body: "Check your connection, then try again."
   - Button: "Try again"
   For `SERVICE_UNREACHABLE`: Title "We can't reach AIVO right now", same body and button.
5. Learner-facing variant (learner shell): Title "Let's try that again", Body "The internet is slow right now.", Button "Try again". Use the existing learner copy keys pattern so it is translatable; add keys to all 10 message files with English text where translations are missing and flag them in the PR.

## Design constraints
- Use existing design tokens and `apps/web/src/components/states/*`. No new components.
- Accessibility: error state receives focus when it replaces loading content; "Try again" is the first focusable element; status text in `role="alert"` for the learner variant.
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not modify API clients outside `apps/web/src/lib/api/` or change request shapes or URLs.
- Do not add dependencies.
- Do not change the mobile offline outbox behavior.

## Tests to write
- `apps/web/src/lib/api/__tests__/timeouts.test.ts`: a fetch that never resolves yields `REQUEST_TIMEOUT` after the configured time (fake timers); read retried once, write never retried; caller abort still aborts.
- `apps/web/src/components/states/__tests__/ErrorState.timeout.test.tsx`: copy and focus.
- `apps/mobile/src/__tests__/api-timeout.test.ts`: RN fallback path aborts.
- Playwright: `e2e/tests/ui/slow-network.ui.spec.ts` routes one parent dashboard call to never respond and asserts the timeout state then recovery after "Try again".

## Verification
```
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web lint && pnpm --filter @aivo/web test
cd apps/mobile && npm test
cd e2e && npx playwright test tests/ui/slow-network.ui.spec.ts --project=ui-chromium
pnpm i18n:audit 2>/dev/null || node scripts/i18n-audit.mjs
```
Manual: Chrome devtools "Offline" while on `/parent` and on the learner today screen; confirm the state appears within 15 s and recovers.

## Definition of done
- Verification passes.
- Screenshots of timeout and unreachable states (adult and learner variants) at 360, 768, 1280 attached to the PR.
- No view stays in loading longer than 30 s on a stalled request.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
