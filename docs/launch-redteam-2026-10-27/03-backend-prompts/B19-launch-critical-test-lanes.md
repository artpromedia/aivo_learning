# [B19] Launch-critical test lanes: fullstack certification in CI, sandbox checkout, account deletion, regression tests for P0s

## Gaps closed
- G-040 Fullstack enterprise certification suite runs in no workflow (P1)
- G-041 No sandbox payment checkout e2e (P1)
- G-028 (test half) No account-deletion e2e (P1)
- Regression coverage for G-001 to G-004 at the API e2e layer

## Prerequisites
B02, B04, B06 (the regression specs assert their fixed behavior). B07 for the deletion journey to pass end to end; if B07 is not merged, land the spec marked as an expected failure with a linked note, never skipped.

## Context
`e2e/tests/fullstack/*` (production web build + four real services, minimum 19 journeys, `e2e/fullstack/run.sh`, `package.json:191` `e2e:fullstack`) is referenced by no workflow. The money path is tested only in its "no provider" state (`e2e/tests/billing-trial-free-plan.spec.ts:10-31`). Account deletion is unit-tested in data-governance-svc only. PR-blocking e2e lives in `.github/workflows/e2e.yml`; the cross-tenant RBAC step is an explicit named step there. `scripts/ci/assert-journeys-ran.mjs` enforces ran-count floors.

## Files to read first
1. `.github/workflows/e2e.yml`, `e2e-realinfra.yml`
2. `e2e/fullstack/run.sh`, `e2e/playwright.fullstack.config.ts`, `e2e/tests/fullstack/*`
3. `scripts/ci/generate-enterprise-release-evidence.mjs`
4. `e2e/tests/cross-tenant*.spec.ts`, `auth-rbac.spec.ts`
5. `e2e/golden-journey/scripts/run.sh` (service stack bootstrapping)
6. `services/billing-svc/tests/trial-lifecycle.test.ts`
7. `services/data-governance-svc/src/__tests__/deletion-workflow.test.ts`

## Required changes
1. Fullstack lane: add a job `fullstack-certification` to `e2e.yml` (PR to main and push to main) that runs `pnpm e2e:fullstack`, with the ran-count floor 19 enforced by `assert-journeys-ran.mjs` and artifacts uploaded. Add it to `REQUIRED_CHECKS` in `scripts/ci/check-branch-protection.mjs:61`. If runtime exceeds the job budget, shard it like the UI lane.
2. Sandbox checkout: add `e2e/tests/billing-stripe-sandbox.spec.ts` in a new job that runs on push to main and nightly (not on fork PRs) with Stripe test-mode secrets from the `e2e-stripe-test` environment: start the golden-journey stack plus billing-svc with `STRIPE_SECRET_KEY=sk_test_...`, create a Checkout Session for a pro plan with a test card through Stripe's API (no browser card entry), forward the resulting webhook with the Stripe CLI (`stripe listen --forward-to`) or replay the signed event, and assert: entitlement active at Pro, invoice recorded, a `charge.refunded` replay (after B15) revokes to Free.
3. Deletion journey: `e2e/tests/account-deletion.e2e.spec.ts` on the golden-journey stack: parent requests deletion of the golden learner through the product API, admin approves with step-up, fulfillment runs, assert DSAR `allConfirmed` with 13 owner receipts (or `blocked_review` with an explicit table list until B07), and the learner's SEL check-ins and messages are gone.
4. P0 regression specs in `e2e/tests/cross-tenant-launch-p0.spec.ts` (api project, PR-blocking): tenant-B parent cannot read tenant-A SEL check-ins (G-001); cannot create or complete an assessment for a tenant-A learner (G-002); learner token cannot send email via `/api/bff/comms/...` (G-003); parent cannot write consent for a non-child (G-004). These run against the in-process stack with the relevant services started, following how `iep-canonical` and golden-journey start real services.

## Constraints
- No test may skip silently: missing prerequisites fail the job.
- Secrets only from GitHub environments; never in the repo.
- No new npm dependencies; Stripe CLI via the official pinned action or binary checksum.

## Tests to write
The four specs above, plus a unit test for any new helper.

## Verification commands
```
cd e2e && npx playwright test tests/cross-tenant-launch-p0.spec.ts --project=api
pnpm e2e:fullstack
pnpm e2e:golden-journey
cd e2e && npx playwright test tests/account-deletion.e2e.spec.ts -c playwright.golden.config.ts
node scripts/ci/assert-journeys-ran.mjs --help
pnpm ci:validate && pnpm ci:workflow-lint
```

## Definition of done
- Fullstack lane green and required; P0 regression spec green and PR-blocking; sandbox checkout green on main; deletion journey green or an explicit expected-failure tied to B07.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B19`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Report lane runtimes.
