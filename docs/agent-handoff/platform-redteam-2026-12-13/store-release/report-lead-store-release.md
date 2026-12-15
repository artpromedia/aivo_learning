# Lead report: store release (D19)

Second lead session. Updated 2026-12-15, about 01:30 UTC. Integration branch only; nothing is on `main`, no workflow was started, staging was not touched.

## Where each item stands

| Item | State | Where |
|---|---|---|
| M2 artifact read | Done. Cause found; neither earlier hypothesis holds | `../evidence/mobile-e2e-49390751469.md`, "Shard 5: what the artifacts show" |
| M2 and M6 fix | Open, Antigravity (one item now) | same section, "Who fixes it" |
| M3 digest covers every failed flow | Built, tested | `80dfbafb85b` |
| M4 classifier reason and repeated failures | Built, tested | `3826791cda2` |
| M5 shard balance | No balance fits. Baseline not changed. The case is written for the owner | `m5-shard-balance.md` |
| M1, M7 | Open, Antigravity | not yet pushed |
| M8 pull request | Not opened: waits for M1, M2 with M6, and M7 | see "The pull request" below |
| R1 to R5, I2 run, I6 | Not started: each waits for a green run or the owner's word | |

## M2: what failed in shard 5

All four failed attempts (`language-family-parent` twice, and the first attempts of `login-teacher` and `clerk-email-wrong-code`) stopped at the same step: typing the email on the sign-in screen. Maestro's `inputText` hit its 120 s deadline.

- In each failed attempt the system logged at launch that the launch-screen hand-over timed out, and then every 5 s that the app window's `starting_reveal` animation had not finished.
- Each injected key waited for that animation, so a key took 10 s where it normally takes under 1 s.
- `language-family-parent` never reached the family language screen. The Android layout and the shared fixture state were not involved.

## M3 and M4: what changed

- **Runner (`apps/mobile/scripts/run-maestro-flows.mjs`).**
  - `explainAttempt` returns the class with the rule that fired: no JUnit file, a JUnit with no test case, or the signature that matched and where.
  - Each failing attempt's journal record now has `classificationReason`, `failureText` (the JUnit failure's first line) and `failingStep` (from the attempt's own `commands.json`; typed text is never included).
  - Two attempts that stop at the same step with the same message end as `repeated-failure`. Numbers are ignored in the comparison, so a different port or duration does not hide the repeat. The retry count is unchanged: one.
  - The warning before the retry no longer says "no test verdict was produced" when a verdict exists.
- **Lane result (`scripts/ci/e2e-lane-result.mjs`).** A new class `repeated_failure`. It fails the lane like every other class. In the certification's classes such a flow counts as a product or test failure, not infrastructure.
- **Job log (`scripts/ci/print-failed-attempts.mjs`, `mobile-e2e.yml`, Android and iOS shard jobs).** For every failing attempt the log prints why it got its class, the failing step, the failure text and the command trail from that attempt's own debug directory. The old trail read the newest Maestro folder only.

### Checks run

- `apps/mobile` unit tests: 1,634 of 1,634 (`npm test`), which includes `run-maestro-flows.test.ts` 41 of 41 with 10 new cases.
- `node --test scripts/ci/__tests__/print-failed-attempts.test.mjs`: 11 of 11 (4 new). One new case builds a shard where an early flow fails twice and the last flow passes, and checks that the early flow's step, text and trail are printed and the last flow's are not.
- `e2e-lane-result.test.mjs`: 9 of 9 (1 new). Together with the digest and known-failures test files: 54 of 54. `e2e-certification.test.mjs`: 35 of 35.
- `bash scripts/ci/validate-workflows.sh`: pass.

### Not checked

- The new log output on a real device run. No run was started.
- The two device-matrix jobs still print failing attempts without the command trail.

## M5: the balance

`m5-shard-balance.md` has the numbers. In short:

- The planner refuses the measured numbers at five shards, and at six and eight in a trial.
- The unit that holds the lesson walks and billing (today's shard 2) needs a lease window of 9,550 s against a lease of 7,800 s.
- Folding the numbers in would also raise three per-flow caps, which D19 does not approve.
- So the baseline file is unchanged and the trial output is kept as evidence.

## The pull request (M8)

Not opened yet. Two things the owner should know before it is:

1. **It cannot be only M1 to M7.** `main` does not have the per-attempt evidence the digest reads. Four earlier commits on this branch add it: `58e5c9f92a3`, `bf4e4730d23`, `c1902f16cf3` and, for the cancelled-run guard, `35894415d9f`. The pull request will carry those with M3 and M4, each named.
2. **M5 adds no code to it** unless the owner chooses a sixth shard.

## Owner decisions

1. **The shard balance** (D19 choice 7, wider than first written): run once on today's plan after the fixes; or add a sixth Android shard; or wait for faster lesson walks. The recommendation is in `m5-shard-balance.md`: ask Antigravity for faster lesson walks, and add the sixth shard.
2. **Order:** D19's M items before D18 Phase B step 2, as the brief recommends, or the reverse.

## Still running

Run 49390751469 was still in progress at 00:10 UTC on 2026-12-15: `ios-e2e (shard 2)` and `device-turn`, both started 23:03 UTC. Their final results are not recorded yet.
