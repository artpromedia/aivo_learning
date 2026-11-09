# D10 — learning-support inbox and browser-handoff recovery

## Shipping surfaces and contracts

| Surface              | Route / component                                                            | Contract                                                                                             |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Parent web           | `/parent/support-requests`, `ParentSupportRequests` / `AdultSupportRequests` | Server-authenticated actor; browser BFF loads authoritative family roster, then one read per learner |
| Parent native        | `parent-support-requests`, `ParentSupportRequests`                           | Authenticated adult plus active learner; shared inbox state hook                                     |
| Staff native handoff | `WebHandoff`                                                                 | Existing teacher quiz/access/review-queue and therapist IEP-input allowlist only                     |

Existing APIs, unchanged endpoints:

- `GET /api/family/activity-feed/:parentId` supplies the canonical parent roster. This surface opts into `listLearnersForParent(id, { authoritative: true })`: no legacy local-empty or fixture-empty fallback on failure.
- `GET /api/family/learners/:learnerId/voice/shared` supplies visible shares.
- `POST /api/family/learners/:learnerId/voice/shares/:id/acknowledge` returns the canonical share. Retries keep the same learner/share/status; family-svc supports replay of that transition. A timeout does not establish that the write failed or succeeded.

## State and recovery inventory

| Situation                                                       | Rendered result / permitted recovery                                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial read / refresh                                          | Loading announced; no empty claim before completion; Refresh is aria-disabled with guarded activation, retains keyboard focus; ACK disabled |
| Authorized complete empty response                              | Empty inbox; an empty verified roster is distinct from a failed roster                                                                      |
| Roster error / malformed roster                                 | Unavailable; refresh retries the cookie-authenticated browser BFF roster; no empty claim                                                    |
| 401/403/404 or revoked relationship                             | Access unavailable/ended; discard that learner's private rows                                                                               |
| Authorization lookup outage                                     | Unavailable, not a claimed revocation                                                                                                       |
| All learner reads fail / GET500 / timeout                       | Per-learner unavailable; refresh; never an authorized empty inbox                                                                           |
| Partial failure                                                 | Preserve healthy rows and identify the failed learner; inbox labelled incomplete                                                            |
| Refresh fails with prior rows                                   | Prior information remains explicitly stale; ACK disabled until a successful reread                                                          |
| ACK in flight                                                   | Row-level pending state; duplicate same-share write and refresh blocked                                                                     |
| ACK error / conflict / invalid receipt                          | Row retained, confirmation unproven; refresh canonical state or retry the same operation identity                                           |
| Valid ACK receipt                                               | Replace row from canonical share, including ACK status; do not infer success from submission                                                |
| Concurrent ACK denial then late success                         | A late sibling receipt cannot restore a denied inbox or conceal the denial with empty                                                       |
| Actor/learner/role change or unmount                            | Scope-keyed remount clears private rows and operation state; old generations cannot publish                                                 |
| Browser launch rejection/cancel                                 | Observable error; retry exact approved URL; selectable link and OS share fallback                                                           |
| Share sheet open / error / dismiss                              | Pending/disabled controls; observable share error; dismissal is not website success                                                         |
| Browser launch accepted / return                                | Explicitly says launch is not a website-action receipt; no educational mutation inferred                                                    |
| Unapproved path, traversal, fragment, invalid configured origin | Handoff closed; no arbitrary-path escape hatch                                                                                              |

No support-request note draft is created by this slice. Existing request content stays with its canonical learner/share; uncertain ACK identity is retained through transient failures and cleared on account/context changes.

## Executed shell evidence

These are deterministic fixtures/component tests, **not** live-service or device certification:

```sh
cd apps/web
pnpm exec vitest run src/components/learning-experience/AdultSupportRequests.test.tsx src/components/learning-experience/learning-experience.test.tsx src/lib/api/__tests__/support-roster.test.ts src/lib/api/__tests__/timeouts.test.ts
pnpm exec tsc --noEmit
pnpm run lint

cd ../mobile
npm run test:components -- --runInBand src/__tests__/screens/support-recovery.test.tsx src/__tests__/components/d4-intent-runtime.test.tsx
npm run typecheck

cd ../..
node scripts/i18n-audit.mjs
node scripts/check-ux-parity.mjs
```

- Web: 60 cases across four passing suites, including 24 inbox/roster-consumer cases, 11 authoritative-roster API cases, seven existing deadline cases and 18 existing learning-experience regressions.
- Native: 34 cases across two passing suites (OS `Linking`/`Share` bridges mocked).
- Web and mobile TypeScript: pass.
- Full web lint: pass, with existing warnings outside this slice. Focused lint of modified web source/tests: no warnings or errors.
- Ten-locale audit: zero findings. UX parity: zero findings.

## Browser, native-device and manual evidence boundary

Rendered-browser execution and actual OS/device handoff evidence are recorded separately from the shell checks. Component rerenders are not device background/foreground evidence; a mock OS launch is not a website action receipt. Real-service, signed iOS/Android and manual assistive-technology certification must not be inferred from these tests.

### Executed shipping-route browser evidence — synthetic upstream

Final run: **21 passed, 0 failed/skipped/flaky**, 2026-11-01 03:59 UTC,
201.3 seconds. Chromium rendered `/parent/support-requests` against the real
cookie-authenticated BFF and separate loopback family-service fixture. This is
not a live family-service or database-durability result.

```sh
source ~/.nvm/nvm.sh && nvm use 24
cd e2e
npx playwright test -c d10-support/playwright.config.ts
```

Reproducible source (isolated from normal `e2e/tests` API discovery):
`e2e/d10-support/{playwright.config.ts,fixture.mjs,helpers.ts,recovery.spec.ts,deadline.spec.ts,README.md}`.
The config supplies its own fixture/Next launch environment; existing servers
must match it. Fixture accepts only fake parent `d10-parent-a` / role `parent`
and its two fake learner relationships, with actor/role injected by the BFF.
The sanitized ledger contains method/path/body/identity/timing, not cookies or tokens.

| Executed browser assertion                                      | Result / evidence                                                                                                                                                                                                                                                |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial roster and learner loading versus verified empty        | Passed at 360/390/834/1440; held responses never displayed an empty claim; authorized empty roster/shares did                                                                                                                                                    |
| Roster GET500, malformed and revoked; retry                     | Passed at all four widths; unavailable/denied remained explicit, then permitted roster rendered Alex and Blair                                                                                                                                                   |
| All GET500, partial, stale and authorization outage             | Passed at all four widths; healthy rows retained, incomplete/stale labels present, stale ACK disabled; lookup outage not called revocation                                                                                                                       |
| Revoked private content                                         | Passed at all four widths; Alex's strength text explicitly verified healthy and stale before denial removed it, with no false empty                                                                                                                              |
| ACK failure, duplicate activation, retry and canonical readback | Passed at all four widths; pending write produced one POST, Refresh activation issued no reads during ACK, identical share/status retried; canonical changed text/status survived page reload; Blair stayed New                                                  |
| Actual read deadline and late empty response                    | Passed at 390; real 15s deadline and automatic bounded retry, then healthy refresh; released old empty results could not replace recovered rows                                                                                                                  |
| Keyboard focus and guarded Refresh                              | Passed at all four widths; native Tab/Enter navigation, focus retained during/after held reads, repeated Enter issued only one read per learner, Tab continued to Go back then Alex Acknowledge                                                                  |
| Visible focus, reduced motion and layout                        | Passed at all four widths; nontransparent nonzero computed outlines on Refresh/Go back/Acknowledge, pixel-inspected purple outlines; reduced-motion preference active, no measured horizontal document overflow, inbox action heights >=44px and within viewport |

Every state checkpoint has a full-page PNG; request ledgers are attached per
test in `e2e/d10-support/output/results.json`. Final generated artifacts are
gitignored under `e2e/d10-support/output/results/`. Earlier SSR transport,
Refresh focus-loss, and warm-theme invisible-focus findings were escalated
and fixed before this final run. StrictMode's second mount also required
releasing held fixture requests and disabling future holds atomically; this
was a test-control correction, not a production workaround.

One primary annotated recording covers ready → partial → stale → keyboard
refresh → ACK pending/duplicate → error → same-share canonical retry → revoked
private-row removal. Local session evidence inventory (paths are not portable
repository assets; attach them when sharing):

- Recording: `/home/ubuntu/screencasts/d10-final-recovery/d10-final-recovery-edited.mp4`
- 390 partial: `/home/ubuntu/screenshots/d10-final-390-partial.png`
- 834 stale: `/home/ubuntu/screenshots/d10-final-834-stale.png`
- 1440 busy Refresh focus: `/home/ubuntu/screenshots/d10-final-1440-keyboard.png`

### Explicitly unexecuted boundaries

- **Browser adult/learner switch race:** not exercised. Shipping page aggregates
  the parent's roster; topbar learner selection is not an inbox scope switch.
  No picker/identity transition was fabricated. Existing deterministic
  React/native switch tests remain separate evidence, not browser proof that
  A's outstanding response never renders under B.
- **Actual native OS browser refusal/cancel/return:** unavailable; no usable
  device/simulator was present. Mocked Linking/Share cases and Expo web are
  not device evidence.
- **Live service, real persistence, signed native builds, manual screen reader,
  real touch hardware and non-Chromium browsers:** untested here. Keyboard,
  computed styles and screenshots are not manual assistive-technology certification.
