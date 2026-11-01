# D10 — fixture-backed shipping browser regression

Explicitly isolated from `e2e/tests` and the normal API suite. No test routes
or fixture fallbacks are added to the application.

```sh
source ~/.nvm/nvm.sh && nvm use 24
cd e2e
npx playwright test -c d10-support/playwright.config.ts
```

The config starts Next on loopback :3310 and this separate synthetic family
service on :4311 (or reuses compatible existing servers). Existing servers
must use the exact config environment and this fixture source. Ports may be
overridden with `D10_WEB_PORT` / `D10_FIXTURE_PORT`.

Auth uses existing `roleContext`/`mintCookie` signing semantics. Fake permitted
parent `d10-parent-a` has fake learners Alex Example and Blair Example. Fixture
requires identity injected by the real BFF and validates these relationships.
State controls (`/__control`) exist only on the separate loopback fixture.
No service tokens/cookies are stored in its request ledger or test attachments.

Evidence is **synthetic-upstream browser evidence**, not live family-service
authorization/durability or native-device/AT certification. ACK persistence is
the fixture's canonical receipt contract, not a real database claim.

Every state checkpoint takes a full-page PNG; final sanitized request ledger is
attached per test. Four widths: 360, 390, 834, 1440. Real 15s read deadlines plus
automatic retry are exercised once at 390. Reduced motion is requested.
Keyboard coverage uses native Tab/Enter traversal and verifies a nontransparent,
nonzero computed outline on Refresh, Go back and Acknowledge (plus screenshot
inspection). Held refresh checks focus retention and ignores repeated Enter.
Release controls disable future holds atomically to avoid dev StrictMode replay
requests being stranded after the first held batch is released.

No account/learner switch race is fabricated: this shipping page aggregates
the parent's roster; a topbar learner choice does not change support scope.
Existing React/native scope-change tests are separate evidence.
