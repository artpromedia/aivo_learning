# M5: Android shard balance from measured times (lead, 2026-12-15)

**Result: no balance of the current flows fits, with five shards or with more.** The timing baseline is not changed on the branch. This page is the case for the owner (D19 choice 7), and it shows that a sixth shard alone is not enough.

## What was measured

The baseline's own script folded in the 20 Android shard job logs of the last four exact-release runs that ran Android:

| Run | Commit | Android shards |
|---|---|---|
| 49390751469 | `7eaba0228` | 5 (this run) |
| 48925160766 | `8771b9f1a` | 5 |
| 47167137880 | `195069a37` | 5 |
| 45406225137 | `3112309fe` | 5 |

Run 47453447884 (`02923b556`) skipped Android, so the next older run took its place. The command, from `apps/mobile`:

`node scripts/e2e-timing-baseline.mjs --log <run>:<job>:<sha>:<log> (20 times) --base scripts/e2e-timing-baseline.json --out <file>`

The output is kept as `../evidence/mobile-e2e-timing-trial-2026-12-15.json`, because job logs expire. It is a trial file: nothing reads it.

- Android flows with their own measurement: 55 before, 70 after.
- Sum of Android planning numbers: 9,630 s before, 17,585 s after. The planner uses the worst sample ever seen times 1.1, so one slow run moves a flow's number for good.
- Measured Android job overhead: setup 320 s to 390 s, teardown 30 s to 40 s.

## What the planner says with those numbers

`node scripts/e2e-plan.mjs --event workflow_dispatch --suite full --platform both` stops with:

> android: 12 scheduling unit(s) (16415 s planned) do not fit 5 shard(s) (main-phase target 3300 s, lease window ≤ 7800 s): [billing+entry-check+learner-work+onboarding] main 7980 s, lease window 9550 s; [parent-curriculum+parent-navigation] main 3720 s, lease window 4440 s; [baseline-handoff+care-team+iep+role-journeys] main 3540 s, lease window 4180 s; [auth-doors+invitations+language-device+notifications] main 3660 s, lease window 4140 s

With the shard limit set to 6, and to 8, in a trial copy (reverted), one refusal remains:

> [billing+entry-check+learner-work+onboarding] main 7980 s, lease window 9550 s

That unit is the 20 flows of today's shard 2. Its groups share the `parent.billing` and `tenant.entitlements` domains, so they must stay on one device. Alone on a shard it needs a lease window of 9,550 s, and a fixture lease lasts 7,800 s. More shards do not change that.

## Each shard today

The plan run 49390751469 used, against the new numbers. "One retry" is the cap of the shard's longest flow.

| Shard | Flows | Old estimate | Budget | Measured in this run | New estimate | New estimate + one retry | Fits the budget |
|---|---|---|---|---|---|---|---|
| 1 | 3 | 1,425 s | 2,160 s | about 1,980 s, with one retry | 1,760 s | 2,360 s | no |
| 2 | 20 | 6,165 s | 7,740 s | 5,686 s | 7,875 s | 9,145 s | no |
| 3 | 15 | 2,390 s | 3,240 s | 2,412 s | 3,135 s | 3,855 s | no |
| 4 | 11 | 2,355 s | 3,120 s | 1,852 s | 2,365 s | 3,005 s | yes |
| 5 | 20 | 2,385 s | 3,120 s | 2,648 s when the budget ran out, 17 of 20 flows | 2,900 s | 3,380 s | no |

- Shard 2 in this run finished all 20 flows in 5,686 s of flow time. It fits on a good day. It does not fit on the worst day the logs hold.
- The flows whose numbers moved most: `learner-lesson-complete` 870 s to 1,255 s (it took 1,140 s in this run and passed), `learner-lesson-complete-recovery` 1,010 s to 1,110 s (1,006 s, passed), `entry-check-rhythm` 335 s to 490 s, `teacher-curriculum-web-handoff` 475 s to 805 s (measured only while failing, so the script scales it by 1.5), `rbac-learner-denied-parent-billing` 195 s to 390 s.

## Why the baseline is not committed

1. **The plan job would fail.** With these numbers every full-suite run stops in `plan`, before any device starts.
2. **It would raise three per-flow caps.** A cap is at least 1.25 times the planning number. `learner-lesson-complete` would go from 1,200 s to 1,570 s, `learner-lesson-complete-recovery` from 1,270 s to 1,390 s and `teacher-curriculum-web-handoff` from 600 s to 1,010 s. D19 does not approve raising a cap.

## What would make it fit

The two lesson walks are 2,365 s of the unit's 7,875 s. Three ways, in the order recommended:

1. **Make the slow flows faster (Antigravity).** M7 already covers the three curriculum flows of shard 1. The same is needed for `learner-lesson-complete` and `learner-lesson-complete-recovery`: both walk a whole generated lesson and each takes 17 to 19 minutes on Android. This costs no runner and weakens nothing. How much it saves is not known until it is measured.
2. **A sixth Android shard (D19 choice 7).** It gives shards 1, 3 and 5 room for one retry. It adds one emulator runner of 40 to 50 minutes to every exact-release and nightly run. It does not help the lesson unit.
3. **Split the lesson unit's lease domains (Devin and the lead).** `entry-check` and `onboarding` are tied to `billing` through `parent.billing`. Giving them their own fixture family would let them leave the unit. This is a fixture and lease change, with its own risk, and the prompt for this work says to keep lease groups together.

Not offered: a longer lease, a higher budget, a higher cap or dropping a flow.

## What this means for the next exact-release run

The fixes in hand (M1, M2 with M6, M7) remove the retries that emptied shards 1 and 5 in run 49390751469. With today's plan and those fixes, the run can pass, as shards 2, 3 and 4 did. It has no spare room: one infrastructure retry in shard 1, 3 or 5, or a slow day in shard 2, fails it again. The owner's choice is whether to run once on today's plan after the fixes, or to wait for item 1 or 2 above.

## Not checked

- Whether the pull-request and smoke plans still build with the trial numbers.
- A six-shard plan's exact numbers: the planner refuses to print any plan while the lesson unit does not fit.
- iOS. Its numbers were not refreshed here.
