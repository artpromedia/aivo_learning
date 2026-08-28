# Command results — Secure Intake & Governed Training (Prompt 02)
Starting commit: 344982ecf089735ac07a3485b12c46a147fbeb77
Branch: claude/aivo-ali-secure-intake-training
Date: 2026-08-28T16:29:36Z

## Full ml suite (python -m pytest ml/tests -q)
321 passed, 6 skipped in 5.63s

## New suites individually
54 passed in 0.36s
27 passed in 0.21s
39 passed in 0.08s

## Lint + types
All checks passed!
Success: no issues found in 50 source files

## Offline synthetic smoke (acquisition -> verify -> dry-run train)
acquisition smoke OK (snapshot snap-a47d631fcd9f51bd; receipt.validate()==[]; verify_cache==[])
CLI verify: {"verified": true, "issues": []}
dry-run training smoke OK (status=dry_run signed; real-run without authority => refused)

## Capacity probe CLI (no GPU here)
estimatedPeakGiB: 7.3 (9B nf4 QLoRA); both profiles FITS_ESTIMATED; allocationTest: BLOCKED_REAL_ENV; exit=1 (honest non-success)

## Workflow validation
PASS: 1  SKIP: 6  FAIL: 0
All installed validators passed.

## Model-program truth gate
check-model-program-truth — self-test passed
PASS: total=0
