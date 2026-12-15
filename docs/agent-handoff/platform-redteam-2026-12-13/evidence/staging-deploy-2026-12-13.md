# Deploy — Staging: why it keeps failing (lead item L2-4)

13 December 2026 | Lead | Read-only: run and job data from the GitHub API, and the `journey-evidence` job logs of 14 failed runs. Nothing was dispatched or re-run for this review.

## Headline

Of the last 30 Deploy — Staging runs (1268 to 1297, 4 to 13 December), 3 succeeded (1268, 1272, 1295), 19 failed, 7 were skipped and 1 was cancelled. Sixteen of the 19 failures are in one job, `journey-evidence`, and 15 of those 16 trace to one cause: staging could not serve a reviewed lesson to the fixture learner. The backend deploy and its smoke checks passed in every one of the 16.

Because `journey-evidence` fails, `certify` is skipped and the exact-release Mobile E2E run is never dispatched. The newest certified staging evidence is therefore run 1295, on `8771b9f1`, which is two merges behind `main`.

## Where each failed run stopped

| Job | Runs | What failed |
| --- | --- | --- |
| `journey-evidence` | 1269, 1270, 1271, 1273, 1275, 1278, 1281, 1282, 1284, 1285, 1286, 1288, 1292, 1294, 1296, 1297 | See the next table |
| `verify-candidate-ci` | 1291 (and 1279, which was then cancelled) | CI for the exact commit was not green within the bounded wait |
| `deploy / deploy` | 1277 | The platform-admin rollout |
| `verify-migrations-current / migrate` | 1274 | Pending migrations found by the read-only gate |

## Inside `journey-evidence`

The core lane (15 or 16 journeys) and the contract lane (5 journeys) passed in every run except 1278. The fixture lane is what fails.

| Failure | Runs | Cause | State on 13 December |
| --- | --- | --- | --- |
| `focus-browser-strict-lock.spec.ts`, "strict mode shows an unlock request and no learner save-and-exit", failing in its set-up at 0 ms, with the four later Focus journeys not run | 1269, 1270, 1271, 1275, 1281, 1282, 1284, 1285, 1286, 1288 | The journey's own message: "the stage's lesson-shell prepare (learning-svc) answered HTTP 503 code=lesson_generation_unavailable" (read in 1269, 1275 and 1288; in 1288 with `reason=schema_invalid`). The Focus lock itself was never reached | Same fault as the next row; it moved into the converge step when the `lesson.servable` alias was added on 10 December |
| Fixture converge fails on `lesson.servable`; five Focus journeys skipped | 1292, 1294, 1296, 1297 | No reviewed lesson claimable for learner.alpha's Nova cell (4.NF.B.3d): drafts refused by the `deterministic_math` stage and by the lesson parser (`evidence/staging-preflight-2026-12-13.md`, Findings 6 and 7) | PR 600 merged and fixed the first lesson; the reserve fill after it was still refused once (run 1297). The fix for that is release PR 601, waiting for the owner's approval |
| Fixture converge fails on `session.completed_alpha` and `notification.destination_rows`; `notification-destinations.spec.ts` fails | 1273, 1281 | The completed-lesson fixture needs a lesson too: `lesson_gate_failed (redteam-review)` in 1273, `lesson_generation_unavailable (fresh_deadline_exceeded)` in 1281 | Same lesson pipeline; not seen since 1281 |
| `invitation-collaboration-acceptance.spec.ts` | 1281 (converge: `register failed: HTTP 410 use_family_signup`), 1282, 1284, 1285, 1286, 1288 | The invitation journeys had not been updated for account entry v2 | Fixed: the spec passes in 1292, 1294, 1296 and 1297 |
| `exact-sha-journeys.spec.ts`: adult and learner sign-in surfaces | 1278 | Seen once | Not seen again |
| `store-listings.spec.ts` in the core lane | 1282, 1284 | Failed once and passed on the lane's own retry; the lane reported 0 failed | Flaky; not the reason either run failed |

## What this means for L2-4

- **The recurring failure is the lesson pipeline for one cell, not the deploy.** Since run 1292 it is the only thing failing. Its fix is in release PR 601. Staging certification of that merge is the check that it worked; the lead is not re-running a failed job to find out, because each reserve fill stops at its first refusal and a re-run would be a retry hoping for green.
- **The stale evidence follows from the same failure.** A green `journey-evidence` on the merge of PR 601 lets `certify` run and dispatches the exact-release Mobile E2E run, which replaces the evidence from run 1295.
- **One structural weakness remains after that.** Every fixture journey that needs a lesson depends on live generation for a single cell succeeding inside the gate's window. Devin's pinned-lesson alias (`lesson.pinned_alpha`, `e4a0a521`) addresses that, but it is on the integration branch only and reaches staging with the Wave pull request.
- **Not in the lead's reach without an Action run:** confirming any of this on staging. That needs the owner's approval of PR 601 first.

## A second reading of run 1297 (added the same day)

The lead of the lesson-journey workstream, a different lead session, keeps notes on branch `ccr-586d77dd-r9ib4p` in `docs/release/lesson-journey-fix/COORDINATION.md`. Its entry of 16:00 UTC on 13 December reads run 1297 (run id 49121565376, `main` at `b0172b18`) the same way: the backend deploy, smoke checks and the core, contract and Clerk lanes passed, the fixture lane had 15 of 20 with the five Focus journeys skipped, and `lesson.servable` failed. It adds two things this note did not have:

- The first lesson for `ccss-math.4.NF.B.3d` was served that time (HTTP 200 after 63 s). The alias failed because 360 s later the reserve held no ready lesson. The prompt version moved to `lesson-shell/2.5.0` in PR 600, which re-keys every stored lesson, so the reserve had to be filled from nothing.
- A code finding, which that entry marks as not confirmed without logs: a draft that ai-svc rejects at validation is answered with the same 503 envelope as an unavailable vendor, learning-svc classifies it as `ai_unreachable`, and that reason ends a reserve fill. One rejected draft therefore ends the fill. Its proposed fix, a separate retryable reason, is not applied and waits for the owner.

What this changes here: release PR 601 removes a cause of rejected drafts, and the finding above would explain why one rejection is enough to leave the reserve empty. Both may be needed. Only a staging run on the merge can tell, and that still needs the owner's approval of PR 601. The same branch holds one learning-svc fix that is not on `main` (`c2f0a705`, readiness rotates away from recently taught skills). It belongs to that workstream; this lead has not merged or changed anything there.
