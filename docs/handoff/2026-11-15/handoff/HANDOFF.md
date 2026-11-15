# Release integration handoff

Repository `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Written 2026-11-15 by the release integration lead. Updated 2026-11-15 20:20 UTC, at the handoff to another account (see `../CONTINUE.md`).

## 0. Update, 2026-11-15 22:00 UTC

- Main is `21dc22a5e` (the owner's push at 20:34 UTC). **Staging runs it and is certified:** deploy run 43763796026 passed every journey lane and stamped the staging-certified marker at 22:29 UTC on 2026-11-15. The earlier candidate `f4b777749` failed its baseline write journey twice (run 43752834961).
- Device evidence: still none. Mobile E2E run 43769604940 for `21dc22a5e` stopped at its seed preflight (22:32 UTC): the learner's assigned quiz answers 404 on the take API. The cause is being investigated.
- The cause is on the staging database: baseline finalize fails for every learner because `learner_skill_mastery.created_at` has no default there. Migration `0413_mastery_tables_restore_defaults` repairs it (working branch `claude/dazzling-ride-p3bilg`, commits `115379bb7` and `0a21eb13b`). It was applied on staging at 22:12 UTC (run 43767133118) and the defaults were read back. It is not on main yet: this account must use a pull request there, and you chose one pull request later that also carries the twelve defect fixes.
- Production was read: its table has the defaults, so its baseline finalize is not affected by this. Production still needs migrations 0395 to 0413.
- Your request to check parent onboarding, invitations, assessments and the baseline is done: `work/onboarding-invites-baseline-check.md`. Thirteen defects, one fixed, twelve open.
- The six studio questions are answered and recorded in `work/studio-led-design.md` section 4.

## 1. Result

| Item | Value |
|---|---|
| Old main (audit pin) | `dda9a65be8272056d264552b81fb0a70b50d6080` |
| New main | `f4b77774900977942d41edaf5cb1f4f633edee55` (606 commits after the pin) |
| Staging, last certified | `4ece0717a` (the learner identity fix), stamped staging-certified on 2026-11-15 15:51 UTC |
| Staging, running now | `4ece0717a`. `91d1e9d7c` never deployed: its web image failed to build (out of memory, three times). The final candidate is `f4b777749` (burn-down, accepted defaults, 7-day grace, annual prices, and the web image memory fix); CI run 43747405357 and Build & Publish run 43747405337 both passed on it, and Deploy — Staging run 43752834961 started at 19:30 UTC |
| Staging database | Migrations 0395 to 0412 applied; 0410 to 0412 went in at 18:16 UTC on 2026-11-15 (run 43744838873). All 413 journal entries recorded, nothing pending (dry-run 43746102512) |
| Device evidence | None. Both Mobile E2E runs today (43722369874 for `2bcf1534d`, 43732098961 for `4ece0717a`) stopped at the fixture preflight: the curriculum drafts the fixture prepares had no objectives. The cause is the fixture's own test syllabus; the fix (`ff32925e8`) is on the working branch and takes effect once it is on main |
| Waiting for you | Nothing blocks the staging deploy. Section 9 lists what is still yours to decide |
| Production | Nothing applied and nothing deployed by this session |

Production promotion is a separate decision. Section 8 lists what the Production Certificate still holds.

## 2. How the work reached main

1. PR #444 (merge `f5ea5b252`): the finished integration lanes from `claude/new-session-bghnlv`, merged with `claude/mobile-fixes-bghnlv`.
2. Merge `faf39bcf1`: the Claude PreK-12 adaptive stack (`c5287fc3`) and the Devin classroom-alignment stack (`0fa74f16`, with its nine `sca-*` satellites), followed by `853810dda` and `e56a656f6`.
3. Direct pushes, which you ordered on 2026-11-14: session paging (`b8696e0c7` to `135c5222f`), the kindergarten K12-6 attestation and regenerated ledgers (`e376f75eb`, `0e0cd885c`), `7e89d066a`, and your own `af06f92e6`, `67fe03be7` and `24ad140ca`.
4. The final push of 46 commits ending at `40fe46cdb`, then `0005a08a7` (a test timeout fix).
5. Twelve commits ending at `1a2165876`, pushed on your instruction once the review passed and the curriculum bucket existed: the CI split, curriculum document storage, the fixture error message and the corrected bucket runbook.
6. `2bcf1534d`, the CI memory fix for the web build, pushed at 12:01 UTC on 2026-11-15 when you said "push the fix".
7. Ten commits ending at `4ece0717a`, the web learner identity fix, pushed at 13:44 UTC on 2026-11-15 after both security reviews passed, on your instruction to push it when the review passes. A learner signed in on the web with a PIN was refused by the tutor service's shared access check, so "Start with Nova" did nothing; the same refusal existed on four routes in learning-svc, billing-svc, engagement-svc and assessment-svc.
8. 241 commits ending at `91d1e9d7c`, pushed at 17:53 UTC on 2026-11-15 on your instruction to let the burn-down go to main for a final staging deploy: burn-down rounds one to four, the first 33 accepted defaults, the 7-day grace migration (0412), the fix for the Mobile E2E fixture syllabus, the annual price mapping fix and the two annual Stripe price ids you supplied. You chose to accept the two shop routes in the audit gate.
9. `f4b777749`, pushed at 18:33 UTC on 2026-11-15 after you chose "Push to main now": the web image (`apps/web/Dockerfile`) now builds with a 5120 MB heap ceiling and webpack's cache off, the settings CI already uses. On `91d1e9d7c` the image build was killed for memory at 163, 168 and 172 seconds into `next build` (Web image run 43743687016; both attempts of the web-learner job in Build & Publish run 43743687128), so no deploy of `91d1e9d7c` could start. Built here in Docker under 2 cores and a 7,931 MiB limit with no swap, the fixed build finished in 398 seconds with a peak of 5,796 MiB and never reached the limit. The old settings, in the same setup with the limit raised to 10,931 MiB, reached 8,515 MiB during the compile; that run then stopped because my local disk filled with webpack's cache, so it is a memory reading and not a reproduction of the kill. On hosted runners the fixed image built: Web image run 43747405259 on `f4b777749` succeeded in 14.5 minutes.

My push identity bypasses the branch rules on main, so none of the direct pushes had an approving review.

## 3. Commits and pull requests by source

| Source | Commits on main after the pin | Pull requests | What it delivered |
|---|---|---|---|
| Claude Code | 505 | #444 merged. Ports from #374 (open draft), #305 (closed), #385 (open draft) | PreK-12 adaptive stack with migrations 0395 to 0401, integration fixes after the merge, migrations 0407 to 0409, session paging on web and native, the quiz 404 contract, Mobile E2E harness and fixtures, CI and release-gate fixes |
| Devin | 83 | #428 to #435, closed by you after the port | Classroom alignment (revision-bound curriculum, syllabus ingestion, weekly plans, migrations 0402 to 0406), tenant and ownership fences from #428 to #434, guardian scope and grade labels from #435, hand-off receipt atomicity |
| Replit Agent | 13 | none found | Admin authority repairs R1 to R10 from `fix/admin-saas-authority-repairs`, ported and partly re-implemented |
| Repository owner | 5 | #443 merged | P11 hash-chain audit verify, pinned P11 workflow ids, seed-account and cross-tenant assertions |
| GitHub Copilot | 0 of its own | none landed | Co-author trailer on `af06f92e6` and `24ad140ca` only |
| Gemini Antigravity | 0 | none found | No author, trailer, branch or ledger row names it |

The counts sum to 606. Devin's 83 include 12 commits I ported from its PR branches; they keep the Devin author and are not byte-identical to the PR heads. You closed 12 superseded pull requests. Eight remain open: #385, #374, #350, #346, #304, #20, #17 and #6.

Reconciliation ledger: 600 remote refs. 568 integrated, 20 superseded, 6 equivalent, 3 evidence-only, 1 duplicate, 2 blocked (`fix/staging-serverless-balancer-deploy`, PR #346, and `worktree-agent-aededccda`). Six refs are recorded as integrated with parts held back; `deferred.md` section 8a names what was held.

## 4. Migrations

On main: 0395 to 0401 (Claude stack, SQL byte-identical to its source), 0402 to 0406 (Devin stack), `0407_math_surface_erasure_fence`, `0408_shadowed_constraint_reassert`, `0409_hot_table_learner_indexes`.

Staging runs of `migrations.yml`, in order:

| Run | Action | Result |
|---|---|---|
| 43643906657 | dry-run | Plan did not match my prediction, so I applied nothing |
| 43645781157 | dry-run | Matched |
| 43647408815 | backfill-journal-heal | 2 healed, 7 rows inserted |
| 43648934402 | migrate | Applied; 0408 re-asserted `chk_mbf_finding_type` |
| 43650459636 | dry-run | Matched |
| 43651807518 | backfill-journal-heal | Healed 0409 (missing statements only) |
| 43743693920 | dry-run, on `91d1e9d7c` | Matched: nothing to heal, migrator tail of exactly 0410, 0411 and 0412 |
| 43744838873 | migrate, on `91d1e9d7c` | Applied 0410, 0411 and 0412 at 18:16 UTC. 0412 reported 0 tutor add-on rows in 0 tenants given grace (staging has none in a grace period), with an end time of 2026-11-22 18:16 UTC |
| 43746102512 | dry-run, on `91d1e9d7c` | Matched: 413 of 413 journal entries recorded, nothing pending, empty migrator tail |

The deploy's migration gate then found nothing pending. Main now also carries `0410_session_paging_grace_expiry_indexes`, `0411_safety_hard_flag_queue` and `0412_tutor_addon_grace_provision` (the 7-day grace: it gives tutor add-ons whose grace has lapsed or has no end seven days from the migrate step). Production has none of 0395 to 0412.

## 5. Builds, rollout and journeys on `0005a08a7`

| Step | Run | Result |
|---|---|---|
| CI | [43659006784](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43659006784) | Success on attempt 2. On attempt 1 `verify-build` hit its 45-minute cap; `verify-test` finished 2 minutes inside its 75-minute cap |
| Build and publish | [43659006846](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43659006846) | Success |
| Staging deploy | [43663609078](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43663609078) | Success on attempt 2, 18 jobs green, staging-certified marker stamped |
| Model runtime qualification | [43668929277](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43668929277) | Success on local fakes. Three credentialed and GPU preflights were skipped, so there is no real GPU qualification |
| Mobile E2E, exact release | [43668927185](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43668927185) | Failed at fixture setup. All build and device jobs skipped |

After `0005a08a7`, main moved to `1a2165876`:

| Step | Run | Result |
|---|---|---|
| CI | [43676636033](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43676636033) | Failed. The web build target lost its runner on all three attempts. The build peaks at 9.1 GB on a runner with 7.9 GB |
| Staging deploy | [43680720165](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43680720165) | Web and backend rolled out and the smoke test passed. The run failed at `verify-candidate-ci` because CI was red, so the commit is not certified and no Mobile E2E started |

The fix, `2bcf1534d`, is now on main: the web build runs with a 5,120 MB heap and without the webpack disk cache.

| Step | Run | Result |
|---|---|---|
| CI | [43711721296](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43711721296) | Success in 32.6 minutes on the first attempt |
| Build and publish | [43711721319](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43711721319) | Finished; it started the deploy |
| Staging deploy | [43716754956](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43716754956) | Success on the first attempt, 18 jobs green in 64 minutes, staging-certified marker stamped at 14:04 UTC. The journey job passed. The Platform Admin login gate and the district probe each finished in under two seconds, which matches the waiver they have been running under; I did not read their logs |
| Mobile E2E, exact release | [43722369874](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43722369874) | Dispatched by the deploy at 14:04 UTC, in progress |

`4ece0717a` (the web learner identity fix):

| Step | Run | Result |
|---|---|---|
| CI | [43720578564](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43720578564) | Success |
| Staging deploy | [43726155967](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43726155967) | Success, staging-certified marker stamped at 15:51 UTC |
| Mobile E2E, exact release | [43732098961](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43732098961) | Failed at the fixture preflight (`curriculum-version.publishable`), as run 43722369874 did for `2bcf1534d`. The syllabus upload now succeeds; the drafts it produced had no objective for the device flows to edit |

Journeys that ran against staging in the `0005a08a7` deploy (job 132674146653): exact-commit journeys 15 of 15, fixture-manifest journeys 20 of 20, canonical-host journeys 5 of 5, Clerk adult journey matrix 21 of 21 in full mode.

What the green deploy waived or held:

- Platform Admin login gate: waived (`pending-fixture-provisioning`). Password, MFA and session sign-in were not verified.
- District overview probe: waived for the same reason. The authenticated probe did not run.
- Postmark credential check in the backend smoke: waived. Staging uses the Postmark sandbox token.
- Clerk exchange-contract lane: 1 passed, 20 skipped for a missing credential I could not identify from the log.
- Auth launch verdict: HOLD, 15 of 28 requirements.

Correction to my earlier status messages: I reported the login gate and the district probe as passed. Both jobs concluded success under a waiver and neither check ran.

## 6. Staging URLs by role

Taken from repository files. I did not open any of these URLs. Account names are the secrets or variables that hold the fixture accounts.

| Role | URL | First screen to check | Fixture account |
|---|---|---|---|
| Parent | https://staging.aivolearning.com/signin | `/parent/sessions` (older-sessions control) | `E2E_STAGING_PARENT_EMAIL`, `MAESTRO_PARENT_EMAIL` |
| Learner | https://staging.aivolearning.com/signin/learner | `/learner` (kindergarten stage; an unassigned quiz answers 404 "Quiz not available") | `MAESTRO_LEARNER_PIN`, `MAESTRO_LEARNER_ID` |
| Teacher | https://staging.aivolearning.com/signin | `/teacher/syllabus` (upload fails today, see section 7), `/teacher/weekly` | `MAESTRO_TEACHER_EMAIL` |
| Caregiver | https://staging.aivolearning.com/signin | `/caregiver/sessions` | `MAESTRO_CAREGIVER_EMAIL` |
| Therapist | https://staging.aivolearning.com/signin | `/therapist/caseload` | `MAESTRO_THERAPIST_EMAIL` |
| District admin | https://staging.aivolearning.com/signin/district | `/admin/district/overview`, `/admin/district/curriculum` | `STAGING_PLATFORM_GATE_DISTRICT_EMAIL` (empty in the deploy run) |
| Platform admin | No public host. Port-forward `deploy/web-platform-admin` in `aivo-staging`, then `/login` | `/platform`, `/platform/support`, `/platform/billing` | `STAGING_PLATFORM_GATE_ADMIN_EMAIL` (empty in the deploy run) |
| Shop | https://shop-staging.aivolearning.com | Home page | none in the repository |
| Help center | https://help.staging.aivolearning.com | Home page | none in the repository |
| Marketing | https://staging-marketing.aivolearning.com and https://staging-www.aivolearning.com | Home page; auth paths redirect to the app host | not needed |
| API | https://staging.aivolearning.com/api/health | Should report `0005a08a7`; the deploy's exact-commit journey checked it | `FIXTURE_AUTH_TOKEN` for fixture routes |

## 7. Open items

`deferred.md` held 161 open items with evidence and an owner role each when it was written. You said nothing should stay deferred, so I sorted them: 68 that engineering can close, 42 that need your decision, 37 that need an operator, 8 that need a named person's review and 6 that can only happen in a production promotion. `burndown-status.md` tracks the engineering ones (51 closed and 20 more found and closed in review so far, all on the working branch) and `decision-sheet.md` holds the rest with a recommended default for each. The ones that matter most:

| Item | Evidence | Owner |
|---|---|---|
| Curriculum and syllabus documents had no storage. Closed for staging: the configuration is on main and you reported that the bucket exists and works. Production still needs its bucket | Run 43668927185; commits `8f132e001`, `c29ffd3fc` | An operator with cluster access, for production |
| No device evidence for any commit: `session-review.yaml`, the native older-sessions control and the per-flow curriculum drafts are unproven on a device | Run 43668927185; no Mobile E2E ran for `1a2165876` | Mobile E2E owner, once main CI is green |
| SCIM: `GET /scim/v2/Users` still lists child accounts, so an identity-provider cleanup can deactivate a child account | Ledger notes for `admin-saas` | Repository owner with the SSO and SCIM owner |
| Functioning-level refusal is live without confirmation that production profiles carry `responseModes` | Validation record for the Claude backend lane | IEP and Discovery owners |
| Kindergarten lessons skip `baseline_required`, the whole-learner serve policy and the tutor-unavailable check; `topic` and `graphSkillId` deep links still go through the kindergarten switch | `kLessons.ts` near line 405; stage page lines 82 to 92 | Repository owner with Claude Code |
| An unmapped Stripe price falls back to the family plan | `billing-svc` `webhooks.ts` lines 617 and 693 | Billing product owner |
| Legacy add-on rows in grace with no end date grant access forever | Port record for the grace expiry change | Billing and product owner |
| Database pooler decision (connection limit 200 against autoscaling to 20 pods) | Gap register G-009 | Repository owner with an operator |
| CI on main was red on the web build target (memory). Closed: green at `2bcf1534d` | Runs 43676636033 and 43711721296 | Closed |

## 8. Production Certificate: outstanding holds

The latest production deploy (run 43536978359, candidate `255dca5c`) failed part-way, so production is partially promoted on that candidate and unverified. The latest certificate run (43542438120) is HOLD. No production run has started since 2026-11-14 01:45 UTC.

| Gate | State | What clears it | Owner |
|---|---|---|---|
| `release.post-rollout-verdict` | Unverifiable | A completed production deploy | Release lead |
| `db.real-postgres-certification` | Missing | A candidate certified with a DB-certification attestation | Release lead |
| `model.production-readiness-audit` | Missing | Post-rollout verdict and an accepted audit | Model program operator |
| `model.program-truth` | Red | Real-environment model qualification | Model program operator |
| `coverage.launch-matrix` | Red | Qualify or withdraw the failing slice (`math-3-5-en-us-ccss-web`) | Repository owner with the model program operator |
| `claims.public-audit` | Red, 4 P1 findings | Fix or withdraw the claims | Repository owner |
| `journey.family-learning` | Missing | A passing Mobile E2E exact-release run | Mobile E2E owner |
| `journey.curriculum-context`, `formal-iep`, `access-safety-events` | Missing | Attestations and live reports for one candidate | Release lead |
| `journey.public-enquiry-claims` | Red | Clear the claims audit, then the enquiry report | Repository owner |
| `auth.host-traceability` | Blocked on real environment | Deployed fault and observation evidence | Auth owner |
| `enrollment.runtime-enforcement`, `focus.candidate-certification` | Blocked on real environment | Run the pinned producers and pass their run ids | Operator with cluster access |
| `release.launch-evidence-ledger` | Blocked on real environment | Signed mobile artifacts and producer records | Release lead with the Mobile E2E owner |
| `model.serving-gate` | Blocked on real environment | Provider secret for `model-serving-svc` in production, then a completed deploy | Infra and secrets operator |
| `ops.restore-pitr` and five ops drills | Blocked on real environment | Run each drill workflow | Operators |

Other production items before any promotion: migrations 0395 to 0412 are unapplied in production. The two annual Stripe prices exist and their ids are in `infra/helm/aivo-service/values-production.yaml`; you confirmed the ids on 2026-11-15 (Pro `price_1Uc7QAGfp5ieRP4ZM7SfZlFa`, Premium `price_1Uc7QtGfp5ieRP4Z3JIfHYQS`). I did not read the amounts or intervals from Stripe. Migration 0412 gives every tutor add-on whose grace has lapsed or has no end date seven days from the production migrate and prints the row and tenant counts; after those seven days the grace-expiry job removes those tutors, so production must deploy within seven days of its migrate and the affected customers need a message inside that window (`docs/devops/production-deployment-runbook.md`, step 5).

## 9. Branch state and what is still yours to decide

`claude/new-session-bghnlv` and main are the same commit, `f4b777749`. No reviewed work is waiting off main.

Answers you gave on 2026-11-15, all acted on: "push the fix" (`2bcf1534d`); push the identity fix when the review passes (`4ece0717a`); "accept all recommended defaults" (33 built and on main, the rest listed in `accepted-defaults-plan.md` groups B and C); let the burn-down go to main (`91d1e9d7c`); accept the two shop routes in the audit gate; the two annual price ids, later confirmed; push the web image fix (`f4b777749`).

Still yours:

1. Production promotion. It is a separate decision and section 8 lists what the Production Certificate holds.
2. The studio decisions. "Make the studios the teaching surface for every lesson" and "include kindergarten too" settle the direction. The design is `work/studio-led-design.md` (16 lanes). Its six questions were shown to you on 2026-11-15 at about 20:05 UTC and are unanswered.
3. The owner and operator items in `burndown-status.md`.
4. Your request to check parent onboarding, invitations, assessments and the baseline assessment is not done: the verification was stopped unfinished at 20:13 UTC when the work moved to another account. `../CONTINUE.md` says how to redo it.

## 10. What I did not verify

- The cause of the upload HTTP 500 in a pod log. You reported that uploads work now that the bucket exists; no Mobile E2E run has confirmed it yet.
- Any staging URL in a browser.
- Thirty deferred items that need staging or production data, a device, a third-party account or a human review.
- Anything on staging at `1a2165876` beyond the deploy's own smoke test: the certification journeys did not run for it.
- Whether the images built by run 43659006846 are byte-for-byte the digests the deploy pinned.
- Test counts quoted in `landed-by-source.md` come from session records and were not re-run for this handoff.

## Files

- `landed-by-source.md`: what landed, section by section, with every commit.
- `deferred.md`: every open and closed item with evidence and owner role, as written at `0005a08a7`.
- `burndown-status.md`: what the burn-down has closed, what is closed in part, and what is still open.
- `decision-sheet.md`: the questions only you can answer, the operator checklist and the human-review list.
- `ledger.csv` and `ledger-summary.md`: one row per remote ref in the audit snapshot.
