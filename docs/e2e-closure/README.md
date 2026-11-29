# E2E closure — deterministic fixtures, truthful CI, journey contract

Implements design spec **AIVO-DR-0021-C** (`AIVO Journey & Recovery Contract`):
the fixture control plane, the mobile journey repairs for run #111's five
deeplink failures, executable web/mobile journey parity, and the same-SHA
certification tooling.

## Map

| Concern | Where |
|---|---|
| Run #111 failure classification (machine-readable) | `run-111-failure-classification.json` (+ schema) |
| Canonical fixture contract | `e2e/fixtures/schema.ts`, `journey-fixture.schema.json`, `required-state.yaml` |
| Staging fixture controller (provision/verify/reset/renew/cleanup) | `scripts/ops/staging-fixture-controller.mts` (+ `.md` runbook) |
| Semantic fixture health (no UNVERIFIED for required fixtures) | `scripts/e2e/staging-fixture-health.mjs` |
| Suite/tag plan (unit-tested; zero-flow selections fail) | `apps/mobile/scripts/e2e-plan.mjs` + `src/__tests__/e2e-plan.test.ts` |
| Mobile E2E workflow (manifest artifact, honest verdict job) | `.github/workflows/mobile-e2e.yml` (`mobile-e2e-verdict`) |
| Web E2E reliability (evidence-preserving concurrency) | `.github/workflows/e2e.yml` |
| Playwright fixture-manifest consumption | `e2e/utils/fixture-manifest.ts` |
| Executable journey manifest + validator | `e2e/journeys/` + `scripts/ci/check-journey-manifest.mjs` |
| Required platforms and last candidate receipts by journey | [Journey coverage ledger](journey-coverage.md) |
| Same-SHA closure aggregator (READY / NOT_READY) | `scripts/ci/e2e-closure.mjs` |
| Journey gap-closure (eleven-gap) verification report | `journey-gap-closure-verification.md` |
| Branch governance (required checks + `gh api` ruleset) | `docs/ops/branch-protection.md` + `scripts/ci/check-branch-protection.mjs` |
| Learner lifecycle triage (CC-3 phase 1, finding E2E-06) | `cc-3-lifecycle-triage.md` + `.csv`, `cc-3-lifecycle-rowcounts.sql`, hand-over in `handoffs/` |

## The five run-#111 repairs (Prompt 3)

| Flow | Root cause | Repair |
|---|---|---|
| `deeplink-learner-quiz-cold` | Boot-order: delayed persisted-nav restore overwrote the launch intent | Monotonic nav generation (`AppContext`): a stale SecureStore read can never overwrite a newer route; `quiz-take-root` record ids |
| `deeplink-back-restores-context` | Seeding the parent re-selected the active destination → pop-to-root destroyed history | `preserveStack` seeding (`navState.ts` + `App.tsx`); per-entry record attributes |
| `deeplink-homework-assignment` | Generic `DataState` erased the typed API envelope | `recoveryFor` taxonomy; `homework-session-{root,problems,processing,notfound,ingest-failed}` |
| `push-deeplink-open` | App/test disagreed on the signed-out invite surface (DDR-0001) | `InviteGate` + `previewInvite` reason mapping + identity-svc preview codes (`NOT_IDENTITY_INVITE`, 403 REVOKED, 429) |
| `deeplink-multichild-pin-handoff` | No not-started run seeded; `Age 0 · Grade Grade 4` metadata | `lesson_run.beta_not_started` fixture contract + semantic health; `presentation.ts` formatters; `pin-gate-root` identity |

The two PR #59 repairs (`deeplink-held-through-signin`,
`deeplink-billing-upgrade-context`) keep their historical copy assertions and
gain id/record assertions alongside; the persisted hold (`pendingLink.ts`)
makes `deeplink-held-through-relaunch` newly provable.

## Certification (Prompt 5)

`node scripts/ci/e2e-closure.mjs --sha <sha> --results <dir> --branch-protection <readback.json>`
emits `e2e-closure.json` + `e2e-closure.md` with the only legal verdicts
`READY` / `NOT_READY`. Aggregation fails on skipped required journeys,
zero-flow platforms, missing evidence, stale fixture revisions, foreign-SHA
results, cancellations, expired coverage debt, and unverified branch
protection. Certification is an EXECUTION, not a document: nothing here claims
readiness — run the twenty same-SHA lanes and let the aggregator decide.

## Coverage-debt decisions

A debt in `e2e/journeys/journey-manifest.yaml` is renewed only with a dated
decision here, in the same commit as the new expiry.

| Date | Journey · platform | Decision | New expiry | Revisit when |
|---|---|---|---|---|
| 2026-09-25 | `clerk-parent-social-oauth` · web | Renew as `provider:` debt. The Google/Apple/Microsoft consent round-trip runs on provider-owned UI that a certification browser must not script. The provider inventory render (`clerk-adult-journeys.spec.ts` J3) and the post-consent exchange contract (`clerk-parent-email-otp-link`) stay executed. | 2026-12-31 | A provider sandbox lane exists (for example, a mock OIDC provider configured as a Clerk custom OAuth connection on a non-production instance). |
| 2026-11-28 | `learner-lesson-durable-completion` · iOS | Retain the device-lab debt and its existing expiry. The iOS happy path and shared recovery tests are already mapped. | 2026-12-31 (existing) | An iOS device lane can interrupt connectivity during the completion request and verify the replay. |
| 2026-11-28 | `shop-stripe-purchase` and `staff-workforce-sign-in` · web | Record provider prerequisites for purchase and real workforce sign-in. | 2026-12-31 | Stripe sandbox checkout is isolated from fulfillment and DV-2 delivers the workforce provider and role fixtures. |

## Journey receipt ledger

Generate the ledger from the repo root with
`node apps/mobile/scripts/e2e-journey-coverage.mjs --ledger <receipt-directory>`.
The directory can contain generated mobile certification JSON and individual
closure receipts recorded by the lead. Each lead-recorded JSON object carries
`schema: "aivo.e2e-closure-journey-receipt/1"`, `journeyId`, `platform`,
`evidence` (the manifest's spec or flow path), `sha` (40 hex characters),
`finishedAt` (ISO timestamp), `receiptId` (artifact reference), and `outcome`
(`passed`, `failed`, `held`, or `unavailable`).

## CX-4 candidate commands

Use the deployed non-production candidate and synthetic fixtures.
From `e2e/` run the commands below with the same fixture contract as the candidate.

| Journey | Command and fixture |
|---|---|
| Sponsor redemption | `npx playwright test --config playwright.adaptive-persona.config.ts --grep 'S14 P3 voucher'` with the disposable P3 voucher and synthetic identities. |
| Family export and deletion request | `npx playwright test --config family-erasure/playwright.config.ts` with `E2E_BASE_URL`, `E2E_PARENT_STORAGE_STATE`, `E2E_STAGING_LEARNER_ID` and `E2E_S15_SIBLING_ID`. CC-3 must still supply end-of-grace erasure and export completeness evidence. |
| Help Center | `HELP_BASE_URL=<candidate-help-url> npx playwright test --config ../apps/help-center/e2e/playwright.config.ts help-center.spec.ts --grep search`. |
| Shop preview | `E2E_SHOP_BASE_URL=<candidate-shop-url> npx playwright test --config shop/playwright.config.ts shop-bag.spec.ts`. |
| Shop Stripe checkout | `E2E_SHOP_STRIPE_SANDBOX=1 E2E_SHOP_BASE_URL=<isolated-https-sandbox-url> npx playwright test --config shop/playwright.config.ts shop-stripe.spec.ts`. Requires the test-mode Stripe catalog, webhook and isolated inventory and fulfillment. The test checks the checkout session's test-mode identity before any payment entry. |
| Public enquiry | `npx playwright test --config playwright.public-enquiry.config.ts` with its synthetic public-intake, staff and CRM harness. |
| Learner Discovery | From the repo root, `AIVO_LJ_ACCEPTANCE=1 DISCOVERY_UI_PLAYWRIGHT_CONFIG=playwright.lj-discovery.config.ts DISCOVERY_UI_MIN_PASSED=1 pnpm e2e:discovery-ui`. This real-service harness starts a scratch Postgres and a production web build. |
| Learner Today | `AIVO_LJ_ACCEPTANCE=1 AIVO_LJ_FLAG_PROFILE=production npx playwright test --config playwright.learner-journeys.config.ts --grep @lj-today` against the staging flag profile and seeded Today tiles. |
| Learning Studio | `npx playwright test --config playwright.adaptive-persona.config.ts --grep 'S4 P1 opens'` with the P1 Studio envelope and prepared responses. |
| Generated lesson | `npx playwright test --config playwright.generated-lesson.config.ts` with `E2E_BASE_URL` and `E2E_GENERATED_LEARNER_STORAGE_STATE`. The synthetic learner needs a generated-content binding for `E2E_GENERATED_LEARNER_TUTOR` (defaults to Nova). |
| Scrap-pad turn-in | `AIVO_LJ_ACCEPTANCE=1 npx playwright test --config playwright.lj-scratchpad-turnin.config.ts` with `E2E_BASE_URL` and `AIVO_LJ_TURNIN_FIXTURES_JSON`. |

DV-2 supplies the real workforce provider test. CC-1 supplies the typed and
photo homework variants. Add their candidate evidence when those packages land.
