# Lead plan: Claude Code

The lead owns L-1 to L-4, every git action other than the collaborators' commits and pushes to the integration branch, the full verification, and the pull request.

## Lead file lane

- L-1: `services/learning-svc/src/services/{objective-alignment-gate,served-lesson-gate,served-objective-context,lesson-generation-topic,lesson-script-generator,grounding-gates}.ts`, `services/learning-svc/src/routes/lesson-shell.ts` (refusal envelope, and the prepare-side depth answer DV-1 needs), their tests, `packages/skill-graphs/**` (data fixes the sweep finds), `e2e/tests/staging/focus-browser-strict-lock.spec.ts` (error line only), `e2e/utils/prepare-outcome.ts` and its test (the refusal summary), and a proposal file for `services/ai-svc` if O-2 is needed
- L-2: `scripts/ci/assert-journeys-ran.mjs`, `scripts/ci/__tests__/assert-journeys-ran.test.mjs`, `.github/workflows/deploy-staging.yml`
- L-3: shared generated files (`docs/i18n/platform-i18n-matrix.json`, machine-translated locale keys, journey inventories), and any fix needed to make lanes build together
- L-4: `services/identity-svc/**`, only if O-1 is answered yes

## L-1 · Correct lessons for 4.NF.C.5 are refused (prompt P1)

Diagnosis, task and constraints as in prompt P1 of the red-team doc. In short:

1. One shared function derives the contract's concept families from the skill's curriculum texts (title, description, evidence statements), used by both the served-lesson gate and generation. 4.NF.C.5 must yield fractions and decimals. (Landed: a family from the skill's own texts counts when at least two of them name it; one passing mention does not widen the check.)
2. The generation-time drift check runs for every validated target, so a drifting script is never stored and the reserve can stock.
3. A sweep over every seeded math skill reachable by the fixture learner lists skills whose title families disagree with their description and evidence; each is fixed and pinned in a table test.
4. The `schema_invalid` refusal names its stage (shape, activity, schema) and the first problem path, as enums and paths only.
5. Real drift is still refused (fractions contract with a geometry lesson). No prompt change without O-2.

## L-2 · Deferred rows are not a waiver (prompt P6)

`assert-journeys-ran.mjs` prints deferred `test.fixme` rows as "operator waiver ... missing credentials". Split deferred from other skips, print "operator waiver" only when the workflow says a waiver is in effect (`--waiver operator|policy|none`, set in each branch of the Clerk step), keep the summary JSON backward compatible, and add tests. Pass and fail behaviour does not change.

## L-3 · Integration procedure

After each collaborator push:

```bash
git fetch origin integration/staging-evidence-2026-12-11
```

```bash
git log --format='%h %s%n  %b' claude/busy-goldberg-upcblj..origin/integration/staging-evidence-2026-12-11
```

Read every new commit. Reject (by a "Requests for the lane" note in `lead-status.md`, never by rewriting their commits) anything that leaves its lane, weakens a gate, or lacks a test that fails on the base. Then:

```bash
git merge --no-ff origin/integration/staging-evidence-2026-12-11
```

Run the verification below, fix integration breaks on the lead branch, push the lead branch, and log the result in `lead-status.md`. The lead does not push to the integration branch except to create it and, when a lane needs it, to land a lead commit the lane depends on (announced in `lead-status.md`).

## Verification (all on the integrated lead branch)

Baseline every command on the base commit first; a failure that also happens there is listed as pre-existing, not fixed silently.

- `pnpm turbo typecheck` and `pnpm turbo lint`
- `pnpm --filter @aivo/learning-svc test`, `pnpm --filter @aivo/web test`, `pnpm --dir e2e typecheck`
- `node --test scripts/ci/__tests__/assert-journeys-ran.test.mjs scripts/__tests__/staging-fixture-controller.test.mjs`
- `pnpm release:certificate:test`, `node --test scripts/release/__tests__/produce-launch-ledger-block.test.mjs`
- `pnpm audit:focus-truth`, `pnpm audit:release-scope`, `pnpm ci:flag-parity`, `pnpm ci:web-feature-flags`
- `pnpm --filter @aivo/web i18n:check` and the i18n matrix refresh
- `node scripts/ci/check-journey-manifest.mjs`
- `pnpm ci:workflow-lint` for the workflow change

## Staging proof and pull request

1. When every item is closed and verification is green, the lead records the integrated SHA in `lead-status.md` and asks the owner to dispatch `Build & Publish Artifacts` and then `Deploy - Staging` with that `git_sha` (O-4). The lead cannot start GitHub Actions from its environment.
2. The lead reads the run's journey summaries. Any red journey goes back to its owner with the evidence; nothing is relaxed.
3. Only when the definition of done in `README.md` is met does the lead open one pull request from `claude/busy-goldberg-upcblj` to `main`, using the repository's pull request template, listing every lane's commits, the verification results and the staging run id.
