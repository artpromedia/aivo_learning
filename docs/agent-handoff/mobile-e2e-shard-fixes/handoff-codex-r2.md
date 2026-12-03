# Codex round 2 handoff for Bug 5

- Branch `codex/mobile-e2e-bug5-ios-gate`
- Round 2 base `cd504724dafed612e12d7f8752ede561edba1804`. Original main base `195069a37ec1934a574f7953c2ea06310e38470e`.
- Implementation head `4f412ac7db02fc77b9323d2cc37d41ddc7bf7a6b`. This handoff is committed on top.

## Recovery timing and integration check

The primary iOS exclusive gate now reserves the workflow's full 720-second simulator recovery timeout and its retried flow. It keeps the original late-reader allowance and increases the job cap to cover a retry at the runner budget boundary. The full plan reserves 3,000 seconds for the iOS language segment and caps that shard at 262 minutes. The run lease covers the manifest adoption chain and queue allowance at 598 of 600 minutes.

Main-phase packing continues to use the existing 180-second timing estimate. Applying 720 seconds globally with the previous overflow accounting required an 8,500-second preflight lease window for the largest iOS shard, beyond the 7,800-second planned bound. This follow-up uses 720 seconds for the exclusive gate and its job cap. A main-phase retry that uses the full command timeout can use some of the existing lease release margin. Changing main-phase retry admission would require a separate timing decision.

Antigravity's branch at `82d0fc94501afb0c7376c59766d53dcb1fa8c3bc` merged into local scratch head `889a8034b24cfc5968d8204082cbc955b5eaaec9`. The 140 tests passed there and the scheduled planner output matched this branch byte for byte. The three language flows retain their scroll timeouts and now bound scroll settling at 500 ms. Existing iOS per-flow caps of 480, 680 and 700 seconds leave 120, 140 and 145 seconds over the recorded worst times for settings change, restart later and sign-in reconciliation, respectively. The static review showed no need to change the baseline or the segment budget beyond the recovery correction. Live durations on integrated devices are pending.

## Learner alpha lesson demand

| Lane | Lesson complete | Lesson complete recovery | Planned executions | Maximum attempts |
|---|---:|---:|---:|---:|
| Android shards | 1 | 1 | 2 | 4 |
| iOS shards | 1 | 0 | 1 | 2 |
| Android device lanes | 2 | 0 | 2 | 4 |
| iOS device lanes | 2 | 0 | 2 | 4 |
| Full run | 6 | 1 | 7 | 14 |

Recovery is Android-only and is a separate flow that relaunches the existing lesson. The runner allows one diagnostic retry for each flow after an infrastructure failure. Fourteen is the upper bound if every first attempt reached prepare and every retry also prepared a new lesson. The count covers flow attempts. Seed and gate servability prepares are additional and should be included if they draw down reserve.

On the default shared family, at most one of these flows runs at a time. Android shards precede iOS shards, both finish before device lanes, and `learner.alpha.progress` serializes the device segments. Split mode uses different actual learners per fixture family. The five-runner split fallback still allows up to three concurrent attempts across distinct families because the shared device turn waits for the iOS shards and the Android shards may still be active. With enough runners to overlap the phases, up to four can run across distinct families. The per-learner limit remains one in all modes.

## Files and verification

- `apps/mobile/scripts/e2e-plan.mjs` reserves the hard recovery timeout for the gated iOS segment, sizes its lease window, and includes recovery in the derived job cap.
- `apps/mobile/src/__tests__/e2e-plan.test.ts` checks the timeout against the workflow and verifies the segment reserve, lease hold and job cap.
- `docs/agent-handoff/mobile-e2e-shard-fixes/handoff-codex-r2.md` records integration and execution counts.

From each checkout's `apps/mobile` directory, the following command passed 140 tests with zero failures.

```sh
npx --yes --package=node@22.22.1 node --experimental-strip-types --test src/__tests__/e2e-plan.test.ts src/__tests__/e2e-exclusive-gate.test.ts src/__tests__/run-maestro-flows.test.ts src/__tests__/e2e-timing-baseline.test.ts src/__tests__/e2e-flow-contracts.test.ts
```

From the repo root, `node apps/mobile/scripts/e2e-plan.mjs --event schedule` produced identical output on this branch and on the scratch merge. `/workspace/scratch/actionlint/actionlint .github/workflows/mobile-e2e.yml` passed in both worktrees. `node --check apps/mobile/scripts/e2e-plan.mjs` and `git diff --check` passed.

From `apps/mobile`, the initial `npx tsc --noEmit` was killed with exit 137 while other branch checks were running. `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` passed on retry.

The scratch merge was created locally with `git merge --no-ff --no-edit origin/antigravity/mobile-e2e-bug3-bug4-handoff-scroll`. Only the Codex branch is delivered. This follow-up changes no round-two shared workflow or gate-script hunks. The lead owns the lesson servability check and its alias scope. No staging fixture or workflow was run for this verification.
