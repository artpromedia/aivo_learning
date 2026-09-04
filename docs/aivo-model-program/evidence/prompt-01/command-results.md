# Command results — Red-Team Foundation Prompt 01
Starting commit: 22a45266b1bfbb93537ec2dbd99dae5425be44bf
Date: 2026-08-28T14:47:29Z

## ml/tests
..........................................................               [100%]
201 passed, 6 skipped in 4.53s

## services/model-serving-svc/tests
-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
90 passed, 38 skipped, 1 warning in 0.46s

## contracts (vitest)
 Test Files  12 passed (12)
      Tests  213 passed (213)

## contracts typecheck (tsc --noEmit)

exit=0

## model-serving-svc ruff + mypy
All checks passed!
Success: no issues found in 12 source files

## config-validator self-test
self-test PASS: every planted violation detected, control clean

## model-program truth gate self-test + real run
self-test PASS
PASS: total=0

## release-gate aggregator + engine meta-tests
# tests 13
# pass 13
# fail 0
# tests 18
# pass 18
# fail 0

## pnpm typecheck (full monorepo, turbo) — executed 2026-08-28
Tasks: 76 successful, 76 total — exit 0

## pnpm lint (full monorepo, turbo) — executed 2026-08-28
Tasks: 3 successful, 3 total (the 3 packages defining a lint script) — exit 0
