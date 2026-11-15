# What landed on main, by source

Repository: artpromedia/AIVO-LEARNING-ENTERPRISE-READY
Audit pin (old main): `dda9a65be8272056d264552b81fb0a70b50d6080` (2026-11-13)
New main: `0005a08a7ab0d0cc53a6159f9cd0e527ee0edc13` (commit time 2026-11-15 00:36 UTC)
Range: `dda9a65be..0005a08a7` holds **341 commits**, 31 of them merge commits.
Record finalized 2026-11-15, after the staging deploy of `0005a08a7` finished.

Sources for this file: `git log` on the range, the 28 lane files in `scratchpad/lanes/`, the port, review, merge, validate and fix records in the session's workflow journals, `staging-migration-state.md`, `release-run-failures.md`, the reconciliation ledger (`ledger.csv`, `ledger-summary.md`), and GitHub API reads of the runs, jobs, job logs and pull requests named below. Test counts are quoted as the port and review records state them. "not recorded" means no record gives the fact. I checked every commit SHA cited in backticks below with `git merge-base --is-ancestor <sha> origin/main`: all are on main. SHAs written without backticks after "from" are source-branch tips; they are not on main, and their content reached main through the commits listed.

## Staging deploy of the new main

All runs are for `0005a08a7`. Attempt 2 of CI and of the deploy are re-runs of failed jobs, started by the artpromedia account (GitHub records it as the triggering actor). I read each run, its jobs and the logs named below through the GitHub API.

| Run | Link | Conclusion | What it shows |
|---|---|---|---|
| CI 43659006784 | https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43659006784 | success (attempt 2, 02:37:06 UTC) | Attempt 1: verify-test passed (test step 68 min, 2 min inside its 75-minute cap) and verify-build was cancelled by its 45-minute cap while the web build was still compiling. Attempt 2 re-ran the failed jobs and verify-build passed in 20 min. |
| Build & Publish Artifacts 43659006846 | https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43659006846 | success | Built and published the images the deploy pinned by digest (00:36 to 01:32 UTC). |
| Deploy - Staging 43663609078 | https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43663609078 | success (attempt 2, 02:41:14 UTC) | Attempt 1 failed only at verify-candidate-ci (01:40:02 UTC) because verify-build was recorded cancelled; attempt 2 re-ran the failed jobs after CI went green. All 18 jobs succeeded; two of them succeeded only by a waiver (below). In attempt 2 only verify-candidate-ci, certify, dispatch-model-qualification and dispatch-mobile-e2e ran (02:40 to 02:41 UTC); the other 14 results are carried over from attempt 1, whose jobs ran from 01:33 to 02:39 UTC. |
| model-runtime-qualification 43668929277 | https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43668929277 | success (02:43:18 UTC) | Dispatched by the deploy at 02:41:09 for the exact SHA. Five jobs passed (resolve, adversarial isolation, runtime hardening with local fakes, manifests and image pins, candidate attestation); the three credential and RunPod/GPU preflight jobs were skipped, and the qualification package step expects BLOCKED_REAL_ENV in credential-free CI. No real GPU qualification ran. |
| Mobile E2E exact-release lane 43668927185 | https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/43668927185 | failure (02:44:00 UTC) | Dispatched by the deploy at 02:41:07. Failed in job seed-preflight, step "Converge staging fixtures": 26 of 27 required aliases verified; `curriculum.version_publishable` failed with "teacher curriculum upload failed: HTTP 500 Internal Server Error" (POST /api/bff/family/api/teacher/curriculum/documents as the fixture teacher). Every build and device job was skipped. No device evidence exists for this release. |

Deploy - Staging jobs, all success in attempt 2: resolve, verify-certification, verify-identity-schema / migrate, clerk-capability-gate, verify-migrations-current / migrate (no pending migrations), preflight, publish-scorecard-secret, deploy / deploy (web and platform-admin), deploy-backend / deploy (finished 02:24:11), smoke-backend / smoke, supersede-mobile-e2e, district-fixture-probe, platform-login-gate, journey-evidence (job 132674146653), verify-candidate-ci, certify (staging-certified marker stamped on the deployed digests), dispatch-model-qualification, dispatch-mobile-e2e.

Two of those successes are waivers, which I read in the job logs:
- platform-login-gate (job 132674146882): the STAGING_PLATFORM_GATE_* fixture variables and secrets were empty and `PLATFORM_LOGIN_GATE_WAIVER` was `pending-fixture-provisioning`, so the job printed "password/MFA/session sign-in was NOT verified" and exited 0. Operator sign-in on platform-admin was not verified for this release.
- district-fixture-probe (job 132674146646): `STAGING_DISTRICT_ADMIN_TOKEN` and `STAGING_DISTRICT_TENANT_ID` were empty and `DISTRICT_STAGING_PROBE_WAIVER` was `pending-fixture-provisioning`, so the authenticated district overview probe did not run.

### Journey evidence (job 132674146653)

The journey summary records candidate SHA, test checkout and deployed `/api/health` all equal to `0005a08a7`. Lane by lane, from the job log:

| Lane (step) | Ran | Passed | Skipped | Journeys |
|---|---:|---:|---:|---|
| core, "Run exact-SHA journeys against staging" | 15 | 15 | 0 | app-links AASA and assetlinks; exact-SHA spec: health reports ok and the exact deployed commit, signed-out /learner redirects to sign-in, adult sign-in form, learner chooser and PIN pad, marketing home, adult UI login with staging credentials; marketing collector receipt, aggregation and rejection; parent write paths: adaptive baseline start persists, respond writes and a fresh start resumes, cross-tenant learner access fails closed, second-tenant parent refused; store listing actions |
| fixture, "Run the fixture-manifest journeys against staging" | 20 | 20 | 0 | strict browser Focus lesson lock (5), notification destinations (4), collaboration invitation acceptance (6), identity invitation acceptance (5) |
| contract, "Contract lane - canonical host" | 5 | 5 | 0 | apex /signin, /welcome and /parent each a single 308 to the app host; POST www /api/auth/clerk/session answers 404; no email, phone, token or subject-shaped substring in any hop |
| clerk-exchange (first half of the Clerk step) | 1 | 1 | 20 | history-scrub ran and passed; the 20 exchange-contract journeys (never-stranded typed outcomes x11, deterministic-no-retry, transient-backoff x3, stale-token, review-and-lifecycle legacy, learner-memory, a11y-states, analytics-allowlist) self-skipped on missing credentials |
| clerk, "Clerk adult journey matrix" | 21 | 21 | 0 | J1 to J21 (pre-Clerk parent password and OTP, social provider inventory, unsupported-hash recovery, migration-ledger reconcile, new-parent bootstrap, invited teacher, caregiver and therapist, district pre-link and SSO door, duplicate email and phone review, deactivated account, suspended tenant, legacy-pinned and Clerk-pinned tenants, identity-link invariant, parent refused district surfaces, staff email never auto-links, unlinked platform admin refused, district password form never mints a customer session) |

Did the Clerk matrix run? Yes. The step is named "Clerk adult journey matrix (waived by staging policy unless provisioned)" and the job carries the env text `CLERK_STAGING_POLICY_WAIVER: Clerk staging test credentials intentionally unused; native AIVO staging journeys remain required.`, but the operator waiver variable `CLERK_MATRIX_WAIVER` was empty, the Clerk credentials were present, and the step took the full-matrix path: `CLERK_MODE: full`, `CLERK_WAIVED: false`, scope "none: full Clerk matrix executed", and "OK: 21 staging journey(s) ran, 0 skipped, 0 failed (minimum 21). All 21 required "clerk" journeys present and passed." The exchange-contract half is recorded as "partial" with 20 skips. The summary's auth traceability table ends "Auth launch verdict: HOLD": 15 of the 28 auth requirements in that table are HOLD because their evidence is hermetic (render or client tests) with no deployed fault or live observation; the other 13 are SATISFIED. One more point I could not resolve from the log: the exchange-contract runner labelled its result a partial pass under an operator waiver and said the 20 skips were for missing credentials, although `CLERK_MATRIX_WAIVER` was empty and the Clerk credential variables were set (masked). I did not establish which credential those 20 journeys lacked.

### Database and production

Staging database: all 410 journal entries recorded (418 rows). Runs of migrations.yml on staging: dry-run 43643906657 (plan mismatch, nothing applied), dry-run 43645781157 (matched), backfill-journal-heal 43647408815, migrate 43648934402 (0408 re-asserted `chk_mbf_finding_type`), dry-run 43650459636, backfill-journal-heal 43651807518 (healed `0409_hot_table_learner_indexes`). In this deploy, verify-migrations-current found no pending migrations. Production: nothing applied and nothing deployed by this session.

Earlier staging runs on this line, both re-read on GitHub: 43658828043 (`40fe46cdb`) cancelled; 43650497118 (`24ad140ca`) failed. I did not re-read which job failed in 43650497118; the earlier record says verify-candidate-ci.

### The open release blocker: teacher curriculum upload

The Mobile E2E lane stopped because the fixture teacher's syllabus upload returned HTTP 500. I did not read the family-svc pod log, so the cause below is inferred from configuration, not observed. family-svc stores an uploaded document through `services/family-svc/src/lib/curriculum-storage.ts`, which writes to S3 when `SYLLABUS_S3_BUCKET` is set and otherwise to `SYLLABUS_STORAGE_DIR` or `<cwd>/../../data/syllabi`. No helm values file (`infra/helm/aivo-service/values-staging.yaml`, `values-production.yaml`), ExternalSecret or terraform bucket sets or provisions either variable. The chart runs containers with `readOnlyRootFilesystem: true`; its only writable mounts are the emptyDir volumes at `/tmp` and `/home/nodejs/.cache` (`infra/helm/aivo-service/values.yaml`), and the default path `<cwd>/../../data/syllabi` is under neither, and `values-staging.yaml` sets `replicaCount: 2` for every service it deploys, family-svc included, so even a `/tmp` path would not be shared between replicas. The upload became part of fixture convergence with `cf776accd` (alias `curriculum.version_publishable`). identity-svc reads the same variables (`src/lib/curriculum-sync-storage.ts`, `src/routes/district-curriculum-library.ts`), as does `services/family-svc/src/lib/syllabus-storage.ts`. The same gap exists in the production values. Owner: an operator with cluster access to read the pod log and provision the bucket, then engineering for the values change.

### CI split trial (not on main)

Branch `claude/new-session-bghnlv`, commits 79226bc15 and 520d3e5a6, trial run 43667298452 (workflow_dispatch, started 02:20:14 UTC). It is not part of this release. Shards ran 4.7 to 14.6 min; verify-build-target web 15.3 min; the verify-build fan-in succeeded at 02:35:46. Two shards failed, learning-svc and tutor-svc, each on one test file with ERR_MODULE_NOT_FOUND for `services/problem-session-svc/node_modules/@aivo/audit-svc/dist/index.js`: `services/learning-svc/tests/problem-session-ledger-service-auth.test.ts` and `services/tutor-svc/tests/e3-homework-problem-session-complete.test.ts` import `../../problem-session-svc/src/server.js`, whose dependency `@aivo/audit-svc` is built only as part of problem-session-svc's own test task, which those shards never run. The split needs that build dependency declared before it can replace the single-runner leg (73 min verify-test after a 25-minute wait; 17 min verify-build with a 45-minute cap).

## Staging URLs by role

From repository evidence only: `infra/k8s/web/overlays/staging/ingress.yaml`, `infra/k8s/web/overlays/staging/shop-ingress.yaml`, `infra/k8s/web/platform-admin/`, `infra/helm/aivo-service/values-staging.yaml`, `.github/workflows/deploy-staging.yml`, `.github/workflows/mobile-e2e.yml`, `.github/workflows/provision-staging-e2e-fixtures.yml`, `e2e/tests/staging/` and the `apps/*/src/app` route tree. The web app host `staging.aivolearning.com` serves every web persona from one Next.js app; `app.staging.aivolearning.com` is the canonical app host (same service) that the Clerk exchange certifies against. Account columns name the secret or variable, never a value. I did not open any of these URLs.

| Role | Staging URL | Sign-in path | First screen to check for this release | Fixture account (name only) |
|---|---|---|---|---|
| Parent | https://staging.aivolearning.com | /signin | /parent/sessions (older-sessions paging and its error state), then /parent/learners/<learnerId>/this-week (classroom-alignment weekly sources) and child settings grade after a date-of-birth change | web journeys: secrets E2E_STAGING_PARENT_EMAIL, E2E_STAGING_PARENT_PASSWORD; mobile: secrets MAESTRO_PARENT_EMAIL, MAESTRO_PARENT_PASSWORD (and MAESTRO_ANDROID_* / MAESTRO_IOS_* variants) |
| Learner | https://staging.aivolearning.com | /signin/learner (learner chooser and PIN pad) | /learner (kindergarten stage for a K learner; a quiz not assigned to the learner answers 404 "Quiz not available") | secret MAESTRO_LEARNER_PIN; learner ids in var MAESTRO_LEARNER_ID and secret E2E_STAGING_LEARNER_ID |
| Teacher | https://staging.aivolearning.com | /signin | /teacher/syllabus (syllabus upload: the call that returned HTTP 500 in Mobile E2E 43668927185), then /teacher/weekly | secrets MAESTRO_TEACHER_EMAIL, MAESTRO_TEACHER_PASSWORD (and MAESTRO_ANDROID_TEACHER_* / MAESTRO_IOS_TEACHER_*) |
| Caregiver | https://staging.aivolearning.com | /signin | /caregiver/sessions | secrets MAESTRO_CAREGIVER_EMAIL, MAESTRO_CAREGIVER_PASSWORD (and platform variants) |
| Therapist | https://staging.aivolearning.com | /signin | /therapist/caseload | secrets MAESTRO_THERAPIST_EMAIL, MAESTRO_THERAPIST_PASSWORD (and platform variants) |
| District admin | https://staging.aivolearning.com | /signin/district | /admin/district/overview (the probe that was waived), then /admin/district/curriculum | var STAGING_PLATFORM_GATE_DISTRICT_EMAIL, secret STAGING_PLATFORM_GATE_DISTRICT_PASSWORD; probe bearer secret STAGING_DISTRICT_ADMIN_TOKEN, var STAGING_DISTRICT_TENANT_ID. All were empty in deploy run 43663609078. |
| Platform admin operator | no public staging host: `deploy-staging.yml` reaches it with `kubectl port-forward` to deploy/web-platform-admin in namespace aivo-staging (container port 3000) | /login | /platform, then /platform/support and /platform/billing (support case PATCH, Stripe-confirmed plan change) | var STAGING_PLATFORM_GATE_ADMIN_EMAIL, secrets STAGING_PLATFORM_GATE_ADMIN_PASSWORD, STAGING_PLATFORM_GATE_ADMIN_TOTP_SECRET (SUPPORT_ variants for the support fixture). All were empty in deploy run 43663609078. |
| Shop | https://shop-staging.aivolearning.com | none found in the repository | home page | none found in the repository |
| Help center | https://help.staging.aivolearning.com | none found in the repository | home page | none found in the repository |
| Marketing site | https://staging-marketing.aivolearning.com and https://staging-www.aivolearning.com (stand-ins on the web-learner service) | auth paths redirect to staging.aivolearning.com with a single 308 | home page, and /signin redirect (contract lane passed) | none needed |
| API host | api.staging.aivolearning.com is named in `values-staging.yaml` (OAuth callback) and `docs/auth/clerk-dashboard-configuration.md` (Clerk webhook), but no ingress in the repository defines it (`ingress.enabled: false`, "Using Kong gateway instead"). The path the journeys verified is https://staging.aivolearning.com/api/health and the web BFF under /api/bff/. Mobile builds and the Mobile E2E fixture steps read var EXPO_PUBLIC_STAGING_API_URL; its value is not in the repository, and `mobile-e2e.yml` falls back to https://staging.aivolearning.com when it is unset. | not applicable | /api/health on the web host reports the deployed commit `0005a08a7` | fixture route bearer: secrets FIXTURE_AUTH_TOKEN, STAGING_FIXTURE_AUTH_TOKEN |

## How the work reached main

The owner directed on 2026-11-14 that the work be pushed to main directly ("push the unreviewed work all to main and lets fix it on main"), and later asked for one final push after everything finished. Main's tip moved through these steps. Each tip is an ancestor of the next (checked with `git merge-base --is-ancestor`), and each count is `git rev-list --count <previous tip>..<tip>`:

| Step | Main commit | What it brought | Commits in step |
|---|---|---|---|
| 1 | `f5ea5b252` | PR #444 (opened by the artpromedia account from `claude/new-session-bghnlv`; GitHub marks it merged at 2026-11-14 20:52:42 UTC, and PR #443 with it): the finished integration lanes, merged with the isolated mobile fixes branch `claude/mobile-fixes-bghnlv` (second parent `fd5f789f1`, 7 commits) | 131 |
| 2 | `cfc6056d4` | Mobile E2E fixture fix and its note (`3b9a8837c`, `cfc6056d4`) | 2 |
| 3 | `faf39bcf1` | One merge of local branch `int/stacks` (second parent `2e1ffa556`): the Claude PreK-12 adaptive stack `c5287fc3d` (58 commits), the Devin classroom-alignment stack `0fa74f168` (71 commits, its nine `sca-*` satellite heads are ancestors) and 20 integration commits | 149 |
| 4 | `853810dda` | identity-svc operation ids for the whole-learner policy routes | 1 |
| 5 | `e56a656f6` | Release-policy pins for the merged stacks' real-Postgres suites | 1 |
| 6 | `135c5222f` | Session paging, backend and web | 4 |
| 7 | `0e0cd885c` | K12-6 kindergarten owner attestation and regenerated ledgers | 2 |
| 8 | `7e89d066a` | Web older-sessions error state | 1 |
| 9 | `24ad140ca` | The owner's own commits: `af06f92e6`, merge `67fe03be7` (merges main at `7e89d066a` into `claude/nice-goodall-seves7`), `24ad140ca` | 3 |
| 10 | `40fe46cdb` | The final push, 46 commits: the integration branch `claude/new-session-bghnlv` after it merged main three times (`88f2fdf79` brings in `7e89d066a`, `af3946dc0` brings in `67fe03be7`, `4a28ec8cf` brings in `24ad140ca`) and merged the stack follow-ups (`45990baf3`, second parent `f9924b790`). Content: migrations 0408 and 0409 and the staging reconcile rehearsal, four tutor-svc K and PreK fixes, the integration-branch copy of session paging, native older-sessions control, quiz 404, the curriculum fixture re-arm and per-flow drafts, regenerated OpenAPI, i18n matrix and journey inventory, the release-gate and static fixes, and the mobile lint directive fix | 46 |
| 11 | `0005a08a7` | Bound the two registry-wide seed tests in content-pack (no assertion changed); GitHub marked PR #441 merged when this push landed (its head had been moved to `40fe46cdb`) | 1 |
| | | Total | 341 |

Every one of the 341 commits in the range is cited in a section below; I checked this by matching the full `git rev-list dda9a65be..origin/main` against the SHAs in this file. The 46 commits of step 10 are in sections 11 (tutor-svc K and PreK fixes, regenerated OpenAPI, i18n and web fixes), 12 (family-svc OpenAPI, planning-service copy, route-intent), 13 (`df2daf456`, `075d3b6f9`, `a22e36089`, `2aa145cf3`, `19cdedcdb`, `27b9491be`), 14 (`4d12baa4b` to `7d6a95d7a`, native `e78413af4` to `294b88e85`), 15 (`46cd3d736`), 16 (`ba45fdc5d`, `cf776accd`, `c4a66444d`, `92f6fd2b1`, `f2da9f551`, `b229a7533`, `af4d7cf51`) and 17 (generated files, `40fe46cdb`, and the merges); `0005a08a7` is in section 17.

How `git log --first-parent` reads this range: because steps 10 and 11 fast-forwarded main to the integration branch, `git log --first-parent dda9a65be..origin/main` shows 161 commits along `claude/new-session-bghnlv`, not the step table. That line runs `0218d81a5` to `35cf5e412` (123 commits), then `4d12baa4b` to `7d6a95d7a` (5), the merges `88f2fdf79`, `af3946dc0` and `45990baf3`, 27 more commits to `af4d7cf51`, merge `4a28ec8cf`, `40fe46cdb` and `0005a08a7`. Main's earlier tips (steps 1 to 9, from `f5ea5b252` to `24ad140ca`) are reached through the second parents of `88f2fdf79`, `af3946dc0` and `4a28ec8cf`. The step table is the order in which main's tip moved, not the first-parent chain.

Note on SHAs: the session paging commits exist twice in the range, once as landed in step 6 (`b8696e0c7`, `17e618e8e`, `634f7dd25`, `135c5222f`) and step 8 (`7e89d066a`), and once on the integration branch line merged in step 10 (`4d12baa4b`, `5500df2ff`, `6c8203a14`, `5695dc785`, `7d6a95d7a`). Both copies are listed in section 14.

Merge commits on the main and integration-branch lines (7; the other 24 merges in the range are inside the two stacks or are the stack merges `066a7298e` and `0286fe35c`): `f5ea5b252`, `faf39bcf1`, `88f2fdf79`, `67fe03be7`, `af3946dc0`, `45990baf3`, `4a28ec8cf`.

## By source

How I attributed commits. Git records three signals per commit: the author, the committer, and trailers (`Co-Authored-By`, `Claude-Session`). In the range the authors are Claude (239 commits), an identity with the owner's personal address and handle (83), Replit Agent (13), the artpromedia GitHub account (3) and the owner's full-name identity (3). Trailers: 258 commits carry `Claude-Session`, 64 carry `Co-Authored-By: Devin AI`, 2 carry `Co-authored-by: Copilot`. I combined these with the source branch name (`devin/*`, `claude/*`, `fix/*`, `worktree-agent-*`) and the ledger's `contributor_evidence` and `lane` columns, and assigned each commit to one source by these rules, in order:

1. Devin: the Devin AI co-author trailer (64), or a commit inside the Devin stack `0fa74f168` (7 more: six merges of `sca-*` branches or of main, and `225a31851`), or a port that keeps the original Devin commit's author from a `devin/*` branch (12: `9a2143b08` #428, `5c71ea817` #429, `b8152f42a` #430, `102c361c8` #431, `873b5b90e` and `c3ec8250f` #432, `083474999` #433, `0c7c3a7b2` #434, `746adb270`, `913935ae5` and `d4a2d0060` #435, `6a0f6fe8b` from `devin/1793645056-handoff-release-gate`). Devin sessions commit under the owner's personal git identity, so author alone does not separate Devin from the owner.
2. Replit Agent: author Replit Agent (13), all from `fix/admin-saas-authority-repairs` and committed by Claude when ported.
3. Repository owner: commits with the owner's full-name identity (3) and the two PR #443 commits by the artpromedia account with no agent trailer (2).
4. Claude Code: author Claude (239), plus `b16677e48`, which keeps the artpromedia author of the #385 source commit but was ported by a Claude session (Claude committer and trailers).

| Source | PRs | Refs or stacks | Commits on main after the pin | What it delivered |
|---|---|---|---:|---|
| Devin | #428, #429, #430, #431, #432, #433, #434, #435 (all still open); no PR found for the classroom-alignment stack or the hand-off branch | `devin/1794335004-syllabus-classroom-alignment` (`0fa74f168`) and its nine `devin/1794335004-sca-*` satellites; the eight `devin/1794171994` to `devin/1794228384` branches behind #428 to #435; `devin/1793645056-handoff-release-gate` | 83 (71 stack, 12 ported) | Classroom alignment (revision-bound curriculum authoring and publish, syllabus ingestion fidelity, effective weekly sources, weekly plans, pacing receipts, web and native surfaces, migrations 0402 to 0406); the #428 to #434 tenant and ownership fences; #435 guardian scope and grade labels; hand-off receipt atomicity |
| Claude Code | #444 (merged); ported from #374 (open draft), #305 (open, branch commits authored by Claude), #385 (open draft, CI parity steps only), #94 (merged at an earlier head) and #40 (state not checked), residual fixes only | `claude/new-session-bghnlv` (integration), `claude/mobile-fixes-bghnlv`, `claude/new-session-twf6vb` (`c5287fc3d`, the PreK-12 stack), `claude/quirky-euler-p3slxb` (DOB), `claude/serene-ptolemy-02srkv` (#374), `claude/aivo-privacy-analytics-system-ok561g`, `claude/jolly-newton-4z013h`, `claude/affectionate-franklin-lcpkit`, `worktree-agent-abdd80e82f67b6554`, `worktree-agent-ac964d1d83e4a4ceb`, local `int/stacks` | 240 (58 PreK-12 stack, 182 integration and ports) | The PreK-12 adaptive stack (B01 to B16, K1 to K6, K packs, migrations 0395 to 0401); integration fixes after both stack merges; migrations 0407 to 0409; P11 restore content verification follow-ups; fixture authority; DOB and roster placement; #374 security residuals; constant-time secrets; add-on grace expiry; session paging on web and native; quiz 404; the Mobile E2E harness and curriculum fixture work; owner attestation records; CI and release-gate fixes; `0005a08a7` |
| Replit Agent | none found | `fix/admin-saas-authority-repairs` (source tip 56949f94d, not on main) | 13 (ported by Claude Code, which added 15 follow-up commits of its own in section 6, counted under Claude Code) | The admin authority repairs R1 to R10: legacy alias, SCIM, roster, grant and role transactions; per-request access-token authority recheck; support case PATCH; invoice outcome; fail-closed Stripe plan change |
| Repository owner | #443 (merged) | `fix/p11-restore-chain-deploy-es-workflow-ids`; `claude/nice-goodall-seves7` | 5 (`0218d81a5`, `d048fe169`, `af06f92e6`, `67fe03be7`, `24ad140ca`) | P11 hash-chain audit verify, ExternalSecret fast-fail and pinned P11 workflow ids; seed-account can seed a TEACHER; the cross-tenant surfaces assertion |
| GitHub Copilot | none landed; its own PRs #17 and #20 are superseded per the ledger | none | 0 own commits; co-author on 2 owner commits (`af06f92e6`, `24ad140ca`) | Co-authored the two owner commits above |
| Gemini Antigravity | none found | none found | 0 | No commit, trailer, branch name or ledger row in the range names Gemini Antigravity. The string "Gemini" appears only as a model provider in code and CI step names. |
| github-actions bot (#441) | #441 (merged per GitHub at 00:36:24 UTC, merged_by artpromedia) | `l10n/machine-translation` | 0 | No commit of its own in the range: its head had been moved to `40fe46cdb`, and its earlier change was already on main at the pin (ledger: equivalent, `52c8039d0`) |

Total: 83 + 240 + 13 + 5 = 341.

Where attribution is uncertain:
- The 83 Devin commits and the owner's 3 full-name commits share one personal address; I separated them by the Devin trailer, the `devin/*` branch and the ledger. If the owner hand-edited any Devin-branch commit, git does not show it.
- The two PR #443 commits are authored by the artpromedia account with no agent trailer. PR #443 was opened by the same account and carries one COMMENTED review by devin-ai-integration[bot]. Whether a person or an agent session using that account wrote them is not recorded; I count them as the repository owner's.
- The 13 Replit Agent commits were re-committed by Claude sessions with Claude co-author trailers; the content originated on the Replit Agent branch, and some ports were re-implemented on main's layout (section 6), so the Replit share of the final text is not measurable from git.
- The 12 ported Devin PR commits keep the Devin author but were re-committed by Claude sessions, and review fixes were sometimes folded in; their content is not byte-identical to the PR heads.
- `b16677e48` keeps the artpromedia author of the #385 source commit; I count it under Claude Code, which ported it.

### GitHub state of the PRs (read 2026-11-15)

| PR | State | Head (ref, SHA) | Note |
|---|---|---|---|
| #444 | closed, merged 2026-11-14 20:52:42 UTC | `claude/new-session-bghnlv`, `f5ea5b252` | Opened by artpromedia |
| #443 | closed, merged 2026-11-14 20:52:42 UTC | `fix/p11-restore-chain-deploy-es-workflow-ids`, `d048fe169` | Marked merged when main reached its head with #444 |
| #305 | open | `fix/staging-fixture-readiness`, 7323bff71 | Its fixes were ported; the PR itself was not closed |
| #304 | open | `fix/staging-learner-district-compatibility`, 02a39622a | Not ported; superseded by main's migration 0349 |
| #428 | open | `devin/1794171994-security-model`, 20ac2b48f | Ported |
| #429 | open | `devin/1794172099-homework-parent-admin-fence`, 1119f377c | Ported |
| #430 | open | `devin/1794172079-comms-user-tenant-scope`, 5c91caa4e | Ported |
| #431 | open | `devin/1794172088-billing-district-admin-tenant-scope`, b655bd9b1 | Ported |
| #432 | open | `devin/1794172165-family-consent-ownership`, f0ced76c0 | Ported |
| #433 | open | `devin/1794172094-baseline-learner-access`, 0e192c3d5 | Ported |
| #434 | open | `devin/1794172100-quiz-submit-learner-idor`, 08fdd205e | Ported |
| #435 | open | `devin/1794228384-parent-journey-fixes`, af342de99 | Ported |
| #374 | open, draft | `claude/serene-ptolemy-02srkv`, 7f166d80a | Partly ported (section 7); the rest is deferred |
| #441 | closed, merged 2026-11-15 00:36:24 UTC, merged_by artpromedia | `l10n/machine-translation`, `40fe46cdb` | Head equals main's tip before the last push |
| #346 | open | `fix/staging-serverless-balancer-deploy`, c0266988b | Blocked; nothing landed |

The PR heads without backticks are branch tips that are not ancestors of main. The PRs left open after their content landed (#305, #428 to #435, #374 in part) need the repository owner to close them or mark them superseded; I made no GitHub writes.

---

## 1. P11 and restore integrity (PR #443)

The restore drill now verifies restored `audit_events` rows by content: it recomputes each row's canonical hash from the writer's key set and checks `prev_hash` linkage ordered by `seq, id`, so lawful sequence gaps from rolled-back inserts pass and altered, re-hashed, unhashed or upper-case-uuid rows are handled as the tests pin. The backup-dr image (`docker/Dockerfile.pgbackrest`) now carries nodejs and `verify-audit-chain.mjs`, and the restore receipt gate can require audit content verification through an opt-in flag. `deploy-from-manifest` forces one ExternalSecret re-sync, fails fast on a persistent `SecretSyncedError`, reports ExternalSecret sync status and recent events when an upgrade or rollout fails, and never treats an unreadable or cut-off Secret as complete. The P11 producer workflow ids are pinned in the production certificate requirements.

Main commits (10; `0218d81a5` and `d048fe169` are the two PR #443 commits, `d048fe169` is the PR head SHA):
- `0218d81a5` fix(release): hash-chain audit verify, fast-fail ES diagnostics, pin P11 workflow IDs
- `d048fe169` fix(backup): read raw boolean from information_schema for hash-chain detection
- `263efda35` fix(backup): verify restored audit rows by content, not only by linkage
- `74ca5f0f0` fix(deploy): force one ExternalSecret re-sync before failing fast on SecretSyncedError
- `10e26bca1` fix(deploy): report ExternalSecret sync status when an upgrade or rollout fails
- `8d0623e60` docs(release): record the pinned producer workflow ids and the content-verifying restore check
- `a3d0f18f4` feat(backup): let the restore receipt gate require audit content verification
- `4ac5e8da3` test(db): give the restore audit-chain suite room on a loaded runner
- `ac47ac40a` fix(deploy): never take an unreadable or cut-off Secret for one that carries every key
- `dd4f7f495` fix(backup): verify an audit row whose writer passed a uuid in upper case

Tests as recorded:
- port:p11-443: `verify-audit-chain.test.mjs` 13/13; `verify-restore-real-postgres.test.mjs` 2/2 on PostgreSQL 16 binaries (CI uses 15); `restore-audit-chain-verifier.db.test.ts` 9/9 on real Postgres; `verify-restore-fake.test.mjs` 34/34; backup restore file list 163 tests, 160 pass, 3 skipped (pgBackRest suites); `scripts/deploy/__tests__` 31/31; `production-certificate.test.mjs` 300/300; restore-drill-gate plus verify-release-manifest 362/362.
- review:p11-443: `deploy-from-manifest.test.mjs` 25/25; `verify-audit-chain.test.mjs` 14/14; `pnpm backup:restore:test` 79/82 (the 3 failures say pgbackrest is not installed); `restore-audit-chain-verifier.db.test.ts` 10/10; `scripts/release/__tests__` 657/657.
- Not run anywhere in the records: the pgBackRest C08 probes and the `docker build` of the new backup image.
- PR #443's GitHub state: closed and marked merged at 2026-11-14 20:52:42 UTC, together with PR #444 (read 2026-11-15).

## 2. Fixture authority (PR #305; PR #304 status)

The manual staging fixture workflow (`.github/workflows/provision-staging-e2e-fixtures.yml`) forwards `MAESTRO_CARE_TEAM_INVITE_EMAIL` to the fixture controller. `notification.destination_rows` writes no fixture rows on a non-mutating verb and creates rows only under the `parent.notifications.read-state` lease; `learner.alpha.entry_check` verify does a read-only readiness read, and mutating lanes without the lease fail with the lease message. Read-only verbs no longer rewrite the baseline-handoff PIN, and the care-team invite secret is withheld from the manifest in any letter case. PR #304 was not ported: main's migration `0349_bx10_district_id_aliases` already preserves the legacy column, the one-off repair script stays in the operator evidence lane, and PR #304 is still open on GitHub (read 2026-11-15), as is PR #305 itself.

Main commits (4):
- `3b2e32997` fix(e2e): correct fixture verification and invite input wiring
- `9150143d3` fix(e2e): keep read-only fixture verbs from rewriting the baseline-handoff PIN
- `aef155959` fix(e2e): keep the care-team invite secret out of the manifest in any letter case
- `2545fcc7a` test(e2e): pin the entry-check lease refusal for renew and cleanup

Tests as recorded:
- port:fixture-305: `staging-fixture-controller.test.mjs` 185/185; the ci.yml step "Fixture controller + Mobile E2E verdict self-tests" 320/320; `e2e-plan.test.ts` 57/57; exclusive-gate and journey suites 25/25.
- review:fixture-305: `staging-fixture-controller.test.mjs` 187/187; the other suites of the ci.yml step 191/191; mobile `e2e-plan` and exclusive-gate 82/82; workflow-parsing suites 92/92.
- actionlint on the changed workflow: not run.

## 3. Parent onboarding and placement (PR #435, DOB follow-up 27a0b4cc)

After a guardian accepts an invitation, the web BFF refreshes that parent's guardian scope for the specific learner, with a 5 s per-parent fetch floor and a 60 s per-learner miss window, and an empty family roster no longer closes the guardian's learner window. The family learning profile labels bare enrolled and target grade codes as a localized "Grade N" (`parent.learningProfile.gradeValue` in ten catalogs), and a failed baseline-contributor leg writes a PII-free diagnostic line. From the DOB follow-up: child settings on web and mobile moves the grade to the suggestion for a newly entered date of birth unless identity-svc says the grade on file is the parent's override; the parent roster reads canonical grade, age and name back from identity-svc onto the local row; parent surfaces say an unknown age or grade is unknown, never "Age 0"; a View As session reads the canonical placement and writes no local row.

Main commits (18):
- `746adb270` feat(web-i18n): add parent.learningProfile.gradeValue to all ten catalogs
- `913935ae5` fix(web): label bare enrolled and target grade codes on the family learning profile
- `d4a2d0060` fix(web): refresh guardian scope per learner after invitation acceptance
- `ed831e16a` test(web): pin the assessment and consent readback after a guardian accepts
- `56b9fef08` fix(web): log a PII-free diagnostic line when a baseline-contributor leg fails
- `b40767848` fix(web): keep an empty family roster from closing a guardian's learner window
- `7c4e2a5cb` fix(web): child settings grade follows the suggestion for a new date of birth
- `092f02ead` fix(web): the parent roster reads the canonical grade, age and name back from identity-svc
- `84dadef75` docs(onboarding): describe the roster's placement read-back and the grade that follows a new date of birth
- `a74aaa965` fix(web): parent surfaces say an unknown age or grade as unknown, never as "Age 0"
- `95a3ca444` feat(web-i18n): add mobile.components.learnerMeta.placementUnavailable to all ten catalogs
- `892f68433` fix(web): child settings keeps a grade unless identity-svc says it is not the parent's override
- `33313e000` fix(web): a View As session reads the canonical placement and writes no local row
- `995749fc0` docs(onboarding): state where child settings reads the grade source and what a View As session writes
- `c7912e6e8` test(web): pin the learner profile header's wording for an unknown age or grade
- `de3db49d4` fix(mobile): child settings grade follows the suggestion for a new date of birth
- `eac5be40a` fix(mobile): the roster meta line says an unread placement is unavailable
- `fd5f789f1` fix(mobile): child settings keeps a grade unless identity-svc says it is not the parent's override

Tests as recorded:
- port:parent-435: `FamilyLearningProfileView.test.tsx` 33; learning-profile directory 11 files, 130 tests; `caregiver-scope-sync.test.ts` 34; `guardian-acceptance-readback.test.ts` 4; `consent-decision-authority.pg.test.ts` 5 on PostgreSQL 16.
- review:parent-435: the two lane suites 42 tests; 83 files, 696 tests passed, 15 skipped; 9 further files, 100 tests.
- port:dob: web 22 files, 324 tests; mobile `EditLearner.test.tsx` 16 and `learner-meta-line` 3; mobile `npm test` 1402 passed.
- review:dob: web 29 files, 376 tests (edit-learner-dob 31, canonical-placement-sync 40, parent-learners-canonical-placement 36, layout-placement 5); mobile EditLearner 27 and learner-meta-line 3; mobile `npm test` 1402.
- Native device evidence for the guardian acceptance journey: none (the PR's Mobile E2E run 42643197016 stopped at fixture reconvergence).

## 4. Devin security PRs #428 to #434

#428: `SECURITY_MODEL.md` adds the repository threat model (it describes this lane's controls only). #429: `GET /api/tutors/homework/parent/:parentId` fences admin reads to the admin's own tenant, excludes district-released learners and fails closed with 503 when the audit append fails. #430: comms-svc tenant-scopes `DISTRICT_ADMIN` on notification preference and inbox routes. #431: billing-svc scopes district admins to their own tenant on the plans and Apple/Google store routes. #432: family consent writes require parent ownership, and admin-svc counts only the parent of record's consent rows as consent. #433: assessment-svc learner-baseline routes authorize through `canAccessLearner`. #434: quiz submit binds a LEARNER token to its own learner, and the quiz relationship scope and the learner id echo are read inside the caller's tenant context.

Main commits (21; `61de7db24` pins the new assessment-svc suite in the release policy):
- `102c361c8` fix(billing): scope district admins to their own tenant on plans and store routes
- `2056f65a5` test(billing): pin the district-admin tenant fence across the plans and store surface
- `b8152f42a` fix(comms): enforce tenant scope on notification preference and inbox routes
- `30e93210b` test(comms): cover the user tenant-scope decision and its four routes
- `873b5b90e` fix(family-svc): require parent ownership for family consent writes
- `5c71ea817` fix(tutor): fence admin reads on the parent homework route
- `c3ec8250f` fix(admin-svc): count only the parent of record's consent rows as consent
- `8632f2167` test(tutor): cover the parent homework admin fence on Postgres and its fail-closed audit
- `9a2143b08` docs(security): add the repository threat model as SECURITY_MODEL.md
- `173d26d5b` docs(inventory): record the admin scope on the parent homework and inbox routes
- `083474999` fix(assessment-svc): authorize learner-baseline routes via canAccessLearner
- `0c7c3a7b2` fix(family-svc): bind learner quiz submissions to the token's own learner
- `e6711eec2` docs(assessment-svc): list the learner-baseline routes in the learner-access scope note
- `51f3a233a` test(comms): type the request helper in the user-scope route test
- `73447bc13` test(family-svc): pin the consent ownership decisions on the RLS runtime role
- `e5feb03f8` fix(family-svc): read a learner's own id echo inside the tenant context on quiz submit
- `1735dc08b` test(comms): cover the audit row of a platform admin's cross-tenant preference write
- `67f8ad6c6` docs(security): state the push route's rule and four more limits of the admin-scope controls
- `341c308a6` fix(family-svc): read the quiz relationship scope inside the caller's tenant context
- `00063e5bb` test(tutor): read the support-access rows in chain order in the Postgres fence suite
- `61de7db24` fix(ci): pin assessment-svc learner-baseline-access DB suite in the release policy

Tests as recorded:
- review:devin-428-431: billing-svc 464/464; comms-svc 427 tests, 424 pass, 3 skipped; tutor-svc 1651/1651.
- port:sec-432-434: db-certification family-svc 113 required suites, 711 cases passed; assessment-svc 54 suites, 374 cases passed (the harness verdict was exit 1 only for tracked changes in the shared checkout).
- review:sec-432-434: the lane suites with the `app_runtime` role 24/24; family-svc full suite 896 tests, 893 pass, 3 skipped; assessment-svc 842/842 after both bank imports; admin-svc school-actions and overview-honesty 11/11.
- GitHub (read 2026-11-15): PRs #428 to #434 are all open; I made no GitHub writes. PR #435 (section 3) is open too.

## 5. Hand-off receipt atomicity (51755144)

Hand-off issue and complete now commit the receipt write and its audit event in one transaction. A failed audit append leaves no receipt behind, a completion that cannot be audited answers 503 instead of resolving, and unauthorized, foreign-tenant, foreign-actor, expired or repeated completions create no audit event. A refused commit on real Postgres keeps no audit event.

Main commits (3):
- `6a0f6fe8b` fix(web): commit a hand-off receipt write and its audit event together
- `bd21ec4b5` test(web): certify hand-off receipt and audit atomicity on real Postgres
- `968a7791f` test(web): show on Postgres that a refused hand-off receipt commit keeps no audit event

Tests as recorded:
- port:handoff: `web-handoffs.test.ts` 36 (26 existing, 10 new); `web-handoffs-atomicity.pg.test.ts` 3 on PostgreSQL 16; strict run of the web DB suites 31 files, 160 tests; `db-certification.test.mjs` 97.
- review:handoff: `web-handoffs.test.ts` 39; `web-handoffs-atomicity.pg.test.ts` 4, repeated 5 more times; the nine web DB suites 9 files, 31 tests; `db-certification.test.mjs` 97 with the web total pinned at 31.

## 6. Admin authority preview (56949f94)

The lane record (`lanes/admin-authority.json`) names ten items, R1 to R10; it records no R11. All ten are now on main as invariants re-implemented on main's layout; none of the branch's Replit relocation commits was ported.

- R1, legacy `/api/admin/users` mutation aliases: customer accounts only, no role or tenant moves, session revocation, audit row in the mutation transaction. `74db22160`, `a5f42000b`.
- R2, SCIM bearer door: token expiry, scheduled revocation and scope enforced. `a3c175cb7`.
- R3, SCIM user writes: all platform roles refused, atomic and session-revoking writes (`7f7372d20`); after the owner approved them, strict PUT/PATCH compile, 409 on a colliding POST and 409 on a stale write (`a66ca6506`); a failed write is reported to operators (`b454ed34d`); under-lock re-checks and SIS student deactivation pinned (`b47ecda6a`).
- R4, roster-core: locked upsert and deactivate transactions that revoke sessions. `727f2491a`.
- R5, delegated grants: atomic create and revoke, scope check on revoke, closed to platform staff. `91ac3587a`, test `d0480b02d`.
- R6, additional roles: atomic grant and revoke, session-revoking, closed to platform staff. `ba990ae07`.
- R7, per-request access-token authority recheck against the identity store, after the owner approved it: `a2314572a`, `43b9d89d3`; legacy impersonation token ends when its operator is revoked `bdaa2ff73`; web BFF stand-in keeps a sponsor admin's canonical role `a681c893d`; web learner stand-in accepted for a legacy tenant-less learner `568b2bc1e`. E2E fixtures made real accounts for the check: `9b53bc397`, `036eb6211`, `013de3f09`, `c700c8b11`. Installed in identity-svc, admin-svc and billing-svc only.
- R8, support case PATCH: the resulting case is validated and written atomically, malformed ids answer 404. `c0b1b7daf`, `6986839a8`, `afe26d328`, `c13494274`.
- R9, billing webhook: the outcome is decided from the invoice, not the event name; a paid row holds against unsettled snapshots; a receiver-clock `paid_at` is never kept. `75978b085`, `f384bb17f`.
- R10, platform-admin plan change: never recorded unless Stripe confirmed it (fail closed), after the owner approved it. `122952998`.
- Also from the lane: case normalization of a stored email is not an email change. `5c8931c2a`.

Main commits (28; 13 authored by Replit Agent on `fix/admin-saas-authority-repairs` and ported by Claude Code, 15 by Claude Code):
- `74db22160` fix(identity-svc): make the legacy admin user aliases customer-only, atomic and session-revoking
- `a3c175cb7` fix(identity-svc): enforce SCIM token expiry, scheduled revocation and scope at the bearer door
- `727f2491a` fix(identity-svc): make roster upsert and deactivate locked transactions that revoke sessions
- `7f7372d20` fix(identity-svc): refuse all platform roles through SCIM and make user writes atomic and session-revoking
- `91ac3587a` fix(identity-svc): make delegated grant create and revoke atomic, scope-checked and closed to platform staff
- `ba990ae07` fix(identity-svc): make additional-role grant and revoke atomic, session-revoking and closed to platform staff
- `a5f42000b` fix(identity-svc): append the legacy alias audit row from the route, inside the mutation transaction
- `5c8931c2a` fix(identity-svc): do not treat case normalization of a stored email as an email change
- `b47ecda6a` test(identity-svc): pin the under-lock re-checks and the SIS student deactivation path
- `b454ed34d` fix(identity-svc): report a failed SCIM user write to operators instead of a silent no-op
- `c0b1b7daf` fix(admin-svc): validate the resulting support case on PATCH and write it atomically
- `d0480b02d` test(identity-svc): pin that a grant racing a writer outside the subject lock is decided under the lock
- `6986839a8` test(admin-svc): type the timeline bodies in the support PATCH rules suite
- `75978b085` fix(billing-svc): decide an invoice event's outcome from the invoice, not the event name
- `afe26d328` test(admin-svc): stop the support PATCH suite changing the tenant population; pin two more rules
- `c13494274` fix(admin-svc): answer a malformed support case id with 404 on PATCH and comments
- `f384bb17f` fix(billing-svc): hold a paid invoice row against every unsettled snapshot, and never keep a receiver-clock paid_at
- `122952998` fix(billing-svc): never record a plan change Stripe has not confirmed
- `a2314572a` feat(security): recheck access-token authority against the identity store on every request
- `a66ca6506` fix(identity-svc): compile SCIM user writes strictly and refuse stale or colliding writes
- `43b9d89d3` test(db): pin access-token shape classification and the no-query paths of the authority check
- `bdaa2ff73` fix(db): end a legacy impersonation token when its operator is revoked
- `a681c893d` fix(web): keep a sponsor admin's canonical role in the BFF stand-in token
- `568b2bc1e` fix(db): accept the web learner stand-in for a legacy tenant-less learner user
- `9b53bc397` test(e2e): seed the lms-passback district admin as a real account
- `036eb6211` test(web): sign the P11 journey's admin-svc bearers for real accounts
- `013de3f09` test(e2e): back every fullstack certification bearer with a live session
- `c700c8b11` test(e2e): sign the public-enquiry operator in with a real account and session

Tests as recorded:
- port:admin-identity: the five lane files 46 tests (30 new); against pre-port sources 30 fail and 16 pass; identity-svc full suite 954 tests, 952 pass, 2 fail (helm missing).
- review:admin-identity: the lane files 70/70; `admin-grants.test.ts` 14/14.
- port:admin-authority-approved: `packages/security` 202/202; enterprise-core 98/98; admin-svc 479/479; identity-svc 982/984 (2 helm failures).
- review:admin-authority-approved: access-token-authority plus SCIM suites 41/41; admin-svc 479/479; billing-svc 502/502; web `auth.test.ts` and `bff-impersonation-expiry.test.ts` 18/18.
- port and review:admin-support-billing: admin-svc 471/471 then 479/479 run one file at a time; support suites 17/17 and 45/45; billing-svc 478/478 and 488/488 with a throwaway Redis.
- R10 (port and review:admin-billing-approved): `plan-change-provider.test.ts` 9/9; billing-svc 498/498.
- E2E after R7 (status:pr-444): lms-passback and real-service-journeys passed on PR head `35cf5e41`.

## 7. PR #374 reconciliation

From the #374 security items carried in the #432-#434 lane (R4, R5, R6, R7, R10): a web View As session is read-only, never re-mints a subject token and ends at `imp_exp`; the web BFF forwards only an allowlist of client headers; unsafe requests on web and platform-admin must be same-origin; platform-admin drops a spoofed Cloudflare edge identity header and follows only a safe post-SSO `next`; admin-svc and reports-svc use the shared CORS allowlist. The review removed an unused `resolveSession` option that skipped Clerk verification. R8, R9, R11, the R6 CF_ACCESS gate and the R4 plane-audience work were deferred (see `deferred.md`); the rest of PR #374 stays an open draft (read 2026-11-15).

Main commits (4):
- `2e8887008` fix(platform-admin): drop spoofed edge identity, safe sso next, same-origin writes
- `2b86f1238` fix(cors): use the shared cors allowlist in admin-svc and reports-svc
- `fbdcef9e7` fix(web): bff header allowlist, read-only time-boxed view-as, same-origin writes
- `07c809b3f` fix(web): drop the unused resolveSession option that skipped Clerk verification

Tests as recorded:
- port:sec-374: platform-admin 167 files, 1512 tests; reports-svc 63 pass, 20 skipped; web 38 files, 417 tests; the 50 web files touching actor, impersonation or session 601 of 602 (one timeout, passed alone).
- review:sec-374: platform-admin 167 files, 1512 tests; admin-svc 479/479; web 30 files, 366 tests before the fix and 26 files, 329 tests after it.

## 8. Other older-ref residuals (CI and infra, security, add-on grace expiry)

CI and infra: the e2e compose file probes Postgres readiness over TCP (from source tip 4aee014b4 on `origin/claude/aivo-privacy-analytics-system-ok561g`); `deploy-from-manifest.sh` has its executable bit back and pinned (from `origin/claude/jolly-newton-4z013h` 863c1ded2); the ZIP resolver parity test runs with both toolchains in `k12-curriculum-gates` (from #385 ffeb96e61); the `LEARNER_ENROLLED` audit row for teacher enroll is pinned (from `origin/claude/affectionate-franklin-lcpkit` 0fe767a31); staging runs at `LOG_LEVEL` info (OLD1-SP-08, #374 branch); the Stripe env preflight models what billing requires, refuses unknown arguments and never prints a value (from `origin/worktree-agent-abdd80e82f67b6554` acccbb677); the addon-grace-expiry DB suite is pinned in the release policy.
Security (source commits on the #374 branch, OLD1-SP-05 to SP-07): tutor-svc serves its Swagger docs only outside production, and not when the environment is unset or unknown; comms-svc refuses to boot without a deliverable safety moderator address, stops paging `safety@aivo.local`, never answers "queued" for a hard flag the queue did not take, and audits a moderator page only when the send was accepted; ai-svc never posts a moderation alert to `safety@aivo.local`; internal service secrets are compared in constant time at every receiver; family-svc holiday-progress refuses the public dev token outside development and test.
Add-on grace expiry (from acccbb677, B15/G-049): a tutor add-on in `grace_period` stops granting at `grace_ends_at`; legacy rows with NULL `grace_ends_at` keep granting (by design, documented).

Main commits (31):
- `96aa1a43a` fix(e2e-infra): probe postgres readiness over TCP, not the init-phase socket
- `d86a9d9c7` fix(deploy): restore the executable bit on deploy-from-manifest.sh and pin it
- `b16677e48` ci(curriculum): run the ZIP resolver parity test with both toolchains
- `d7671e812` test(family-svc): pin the LEARNER_ENROLLED audit row for teacher enroll
- `70be6c7c2` fix(comms-svc): stop paging the undeliverable safety@aivo.local for hard flags
- `f12988283` fix(infra): run staging at LOG_LEVEL info instead of debug
- `ddc85e45e` fix(tutor-svc): serve the swagger docs only outside production
- `e1b91c17a` fix(comms-svc): refuse to boot without a deliverable safety moderator address
- `30e6eefa0` fix(ai-svc): never post a moderation alert for the undeliverable safety@aivo.local
- `f250ddbd9` fix(billing): make the Stripe env preflight model what billing requires
- `0113f88fc` fix(security): compare the internal service secret in constant time
- `c50e24b78` fix(enterprise-core): compare the governance internal key in constant time
- `ce05abf1b` fix(ops-alerts): compare the outbox endpoints' service token in constant time
- `830647419` fix(family-svc): refuse the public dev token on holiday-progress outside development and test
- `2d2f944b2` fix(tutor-svc): compare the service token in constant time
- `6cfd614da` fix(learning-svc): compare the service token in constant time
- `4dfc7bc2c` fix(ai-svc): compare internal tokens in constant time on the remaining routes
- `abe0668dc` fix(brain-svc): compare the service token in constant time
- `cac3497bb` fix(billing): refuse unrecognized preflight arguments and accept --self-test
- `260d427c0` fix(security): compare internal secrets in constant time at every receiver
- `81066fe41` test(billing): pin that the preflight never prints a misplaced or malformed value
- `d458fb2ff` docs(comms-svc): leave the safety moderator address unset in the dev env example
- `e21a6d0ac` test(billing): pin that household coupons are read only behind the ladder flag
- `3744ac5cf` fix(comms-svc): never answer "queued" for a hard flag the safety queue did not take
- `ae0922483` fix(tutor-svc): do not serve the swagger docs when the environment is unset or unknown
- `0c4b6caf0` test(security): cover the constant-time secret check at four receivers that had no allow/deny test
- `de4f2b12c` test(security): pin wrong and wrong-length bearers at the internal report guards
- `add677d58` fix(comms-svc): audit a moderator page only when the send was accepted
- `309909d1f` fix(billing): end a tutor add-on's grace period at grace_ends_at
- `a62e2728b` test(tutor-svc): pin grace_ends_at on the learner tutor catalog route
- `35cf5e412` fix(ci): pin learning-svc addon-grace-expiry-gate DB suite in the release policy

Tests as recorded:
- port and review:misc-ci-infra: rollback and deploy script tests 21/21; curriculum-svc pytest 73 passed (resolver parity test PASSED); `teacher-enroll.test.ts` 1/1 with a mutation probe; `check-billing-env.mjs --selftest` 11 cases; `check-billing-env.test.mjs` 12/12.
- review:misc-security: `packages/security` 202/202; tutor-svc 1654/1654; comms-svc 433 tests, 430 pass, 3 skipped; learning-svc 1236/1236 plus 11/11 and 4/4; assessment-svc 842/842; ai-svc 2269 passed, 15 skipped; brain-svc 904 passed, 94 skipped; enterprise-core 98/98; ops-alerts 19/19.
- port and review:misc-entitlement-grace: billing-entitlements 127/127; tutor-svc 1657/1657 then 1658/1658; billing-svc 502/502; `addon-grace-expiry.test.ts` 4/4 under three time zones.

## 9. Owner attestations

Four owner statements were recorded. Each record states what was said and that it is not a named-reviewer or qualified-educator review.

- **K12-3 v3 item bank** (`a5005f6ef`, notes superseded in `65ced449b`). Commit body: Owner confirmation (2026-11-14, in writing): "My approval covers those two sets as well" - the K12-3 v3 item bank and the studio practice lesson copy. Recorded in `packages/item-bank/data/assessment-bank-v3/bank.json` as `attestation: { reviewer: "owner-attested:2026-11-14", items: 18810, contentSha256: "8d764a98d813b539d01d2a7f4b37f5e09ff03b516db91b76693e41d5a6f97861" }`. Per-item records keep `owner-attested:2026-11-06`. Not granted: import, calibration and runtime delivery of v3 items.
- **Studio practice lesson copy** (`ced438a50`). Same owner quote. Recorded in `docs/teaching-studios/studio-kind-checklist.json` as `practice_copy_review`: provenance "generated", reviewer "owner-attested:2026-11-14", scope "The wrapper copy of the 126 studio-practice/v1 lessons ...: the shared lesson frame, and each tutor's lesson titles and descriptions that fill it", frame digest `b70548ec5bed...`, with per-tutor digests. The two Nova pinned-studio lessons added later are listed under `pending_review` with reviewer null and status `pending_owner_review`.
- **168 studio kinds** (`04714293a`). Recorded as `studio_kind_attestation`: reviewer "owner-attested:2026-11-14", `tutor_kind_count` 168, `kinds_sha256` `364b50fd4fa8b93482537aa659a4548d2f05c5cc53bdab9196f907109c75847e`, context "On 2026-11-14 the repository owner stated in writing that the studio kinds themselves were approved, in reply to the release lead's note that web_journey and native_journey were 'unverified' for all 168 tutor-kinds and that nova logic_graph and finance_ledger had no serving skill." Limits: "A human approval, not journey evidence: no browser or device journey has been run for any studio kind, and journey_evidence stays empty. It names no individual reviewer and is not a qualified-educator review." Checklist counts: journey-tested 0, owner-attested 168, unverified 0 per column.
- **K12-6 kindergarten packs** (`e376f75eb`, ledgers regenerated in `0e0cd885c`). Each of the 16 pack headers now reads: "Human review: the project owner stated on 2026-11-14 that they had reviewed this generated kindergarten content and approved it. The release lead recorded that statement as an owner attestation (owner-attested:2026-11-14). The level-variant prompts were regenerated the same day, after that statement, so that every variant restates the whole base prompt; the owner directed that the content land as reviewed with that fix." The commit body adds: "It does not claim that the owner read the regenerated level-variant strings, which were produced after the statement." `0e0cd885c` regenerated the coverage report (334 to 664 complete entries) and the depth ledger (318 to 649 complete).

Main commits (6):
- `a5005f6ef` feat(curriculum): record the owner's 2026-11-14 attestation of the v3 item bank against its content digest
- `65ced449b` docs(curriculum): mark the notes that still describe the v3 bank as unreviewed as superseded
- `ced438a50` feat(learning-svc): record the owner's 2026-11-14 attestation of the studio practice lesson copy
- `04714293a` docs(teaching-studios): record the owner's 2026-11-14 approval of the 168 studio kinds
- `e376f75eb` docs(curriculum): record the owner's review attestation for the K12-6 kindergarten packs
- `0e0cd885c` chore(curriculum): regenerate the coverage report and depth ledger with the attested K packs

Tests as recorded:
- port:owner-attestation: curriculum script tests 63 tests, 0 failed; `k12-3-item-work-order --check` 18810/18810; coverage ratchet 334/4452; depth ledger 318/4428 complete; `baseline-coverage.test.ts` 9; `studio-practice-copy-attestation.test.ts` 3; studio prepare integration 12 on real Postgres; lesson-shell checklist and practice 32; web `studioKindChecklist.test.ts` 171.
- review:owner-attestation: bank tests 29/29; copy attestation 3/3; lesson-shell checklist 4/4; web checklist 171/171.
- port and review:owner-attestation-studio (before the commit was allowed): lesson-shell checklist and practice 36/36, then 8/8; copy attestation 3/3; web checklist 171/171.
- K12-6 attestation (`e376f75eb`) and ledger regeneration (`0e0cd885c`): no test record; the commit says `k12:coverage:check` and `k12:depth:check` failed on main before the regeneration.

## 10. Nova pinned-studio skill maps

Nova's `finance_ledger` and `logic_graph` studio kinds, which no serving skill reached, are now reachable through two pinned-studio practice lessons: `finance_ledger` on `ccss-math.7.RP.A.3` (spec from `NOVA_PROPOSED_TOPICS` M20 discount_tax) and `logic_graph` on `ccss-math.HSF.BF.A.2` (spec from M19 recursion_trace). The topic map is unchanged, the lessons are practice only and served behind `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`, and their copy (digest `c9a24f6e6c7a...`) is recorded as pending owner review. Web and native render the pinned segments.

Main commits (3):
- `e08626730` feat(lesson-shell): reach nova finance_ledger and logic_graph through pinned-studio practice lessons
- `7a5e8289c` test(lesson-shell): render nova's pinned-studio practice segments on web and native
- `8bc8318a0` docs(teaching-studios): fix two wording slips in the pinned-studio notes

Tests as recorded:
- port:nova-skill-maps: lesson-shell 243 files, 21348 tests; `studio-practice-prepare.integration.test.ts` 6/6 on real Postgres (128 practice lessons served including both pinned rows); copy attestation 5/5; `lx-content-reviews.integration.test.ts` 4/4; web checklist 171; mobile checklist 168.
- review:nova-skill-maps: lesson-shell 243 files, 21348 tests; studio and checklist suites 104 tests; web `nova-pinned-practice-studios.test.tsx` and `nova-proposed-workspaces.test.tsx` 4 tests; mobile `novaPinnedPracticeStudios.test.tsx` 2 tests.

## 11. Claude PreK-12 adaptive stack (c5287fc3) and fixes after the merge

The stack landed whole through `066a7298e` (into `int/stacks`) and `faf39bcf1` (into main). B01 to B16 foundations: quiz take and submit bind to the authenticated learner, tenant and assignment, with exactly-once grading and an Idempotency-Key replay (B01, B02, B15 question builder); adult review resolves the canonical graph skill and decides in one compare-and-set transaction (B03, B04); tutor planning reads one canonical per-subject teaching context and reports plan readiness, with explicit functioning-level negotiation (B05, B06); a PreK observation evidence store with tutor-svc and learning-svc probe producers (B07); a ten-layer coverage record (B08); PreK packs for every tutor and a world-languages inventory (B09); Pixel assessed-code receipts, Lingua speech-capture receipts and Speech Discovery probes (B10); completion evidence exactly once with delivery freshness (B11); a versioned math surface API with NOVA-RATIO rational scoring and web and native clients (B12); typed baseline access-mode states and LearnerVoice errors (B14); destination-school lookup for continuity drafts (B16). K1 to K6 flows: PreK-to-K placement provenance (K1), kindergarten lesson sessions and stage mounting on web and native (K2), summative rubric reviews (K3), parent progress projection (K4), try-at-home tasks (K5) and facilitator observations (K6). Content: 16 generated kindergarten packs, 328 skills, 2,624 activities, registered as reviewed under the owner attestation in section 9.

Fixes made on `int/stacks` before main and after the merge: K lesson level variants keep the whole question, with a failing test for a lost question and a delta report; `math-prek-fall-2026` versioned 1.0.1 for the orientation-probe tag; an exact lesson-shell resume link stays off the kindergarten stage switch; main's lesson-shell suites answer the K stage eligibility read; the stack's real-Postgres suites are registered in the db-certification manifest; tutor-svc keeps PRE_K packs behind the K-2 packs for a pinned grade 1 or 2 learner, picks the legacy plan's pack by PreK-ness, enforces the per-learner tutor entitlement on the K lesson open and opens K lessons only once the learning profile is approved; the PreK/K observation service token is compared in constant time; tutor-svc audits every issued assessed-code receipt; world-language endonyms come from the locale registry; the kindergarten stage uses the card radius token; the Arabic continuity-destination denial uses المتعلّم; the learner math-unavailable copy drops an em dash; tutor-svc OpenAPI and types regenerated. The mobile `LearnerVoice.tsx` duplicate `saveCard` (the stack's red native typecheck) was resolved inside the merge (merge:claude-clients).

Stack commits (58, all reachable from `c5287fc3d` and not from `cfc6056d4`; 11 of them are merges; source: Claude Code, 51 with the Claude Fable 5.1 co-author trailer and 7 merges):
- `428f9496d` fix(assessment): bind quiz submissions to identity and make adult review atomic
- `7a11fa7b3` fix(tutor-svc): plan from one canonical per-subject teaching context
- `bb65c903a` feat(contracts): quiz builder, rational scoring, verified shop and help-center receipts
- `7fa487afa` docs(audit): backend contracts, migration 0388 plan, runtime band matrix; schema + allowlist for new quiz routes
- `2e071bf9d` docs(audit): backend workstream report; quiz fixture answers per question type
- `2de0625a6` test(learning-svc): K-T3 English NOVA-RATIO case follows the B12 equivalence contract
- `f0459f45b` docs(audit): record full-suite results for family-svc and learning-svc
- `311176053` Merge remote-tracking branch 'origin/claude/new-session-ftvl6b' into claude/new-session-twf6vb
- `f8c55eee1` feat(family-svc): destination-school lookup and scoped school-link invitations (B16)
- `dfde5beea` feat(learning-svc): versioned math surface task catalogue, attempts, ink artifacts, assignment launches (B12)
- `be6b27aed` feat(pixel): assessed-code receipt path for PIXEL-CODE scoring (B10)
- `476a01b74` feat(assessment): PreK observation evidence store, routes and honest status derivation (B07)
- `081aacc44` feat(web,mobile): destination search for school-link and school-change drafts (B16)
- `f4dd752ca` docs(audit): B16 continuity contract — destination lookup, invitations, replay rule
- `71b447613` feat(learning-svc): PreK first-lesson probe observations to assessment-svc (B07)
- `e2bc9e140` docs(audit): B07 PreK observation evidence contract
- `ddc37391b` feat(web,mobile): math surface through the canonical learning-svc API; honest unavailable fallback (B12)
- `70960432c` Merge branch 'worktree-agent-afaf61276723d49f7' into twf6vb-integration
- `3198b4e8f` Merge branch 'worktree-agent-a8cc9b12dab06dd87' into twf6vb-integration
- `d71a0246b` feat(lingua): speech response mode with verified speech-eval receipts (B10)
- `0ffd6b53b` feat(curriculum): layered K-12 coverage record derived from real pack bindings (B08)
- `2b51db364` feat(assessment,family,db): typed baseline access-mode states with optimistic access preferences (B14)
- `95c778d8e` feat(mobile,web): render baseline access-mode states and LearnerVoice typed errors (B14)
- `0d782c570` Merge branch 'worktree-agent-aa5ce009406398e67' into twf6vb-integration
- `3c5867948` feat(assessment): Speech Discovery educational probes with specialist review (B10)
- `3f1c819ff` docs(audit): B10 evidence contracts — code receipts, speech capture, speech probes
- `83f40323b` Merge branch 'claude/new-session-twf6vb' into twf6vb-integration
- `698ad0a7d` fix(learning-svc): completion evidence exactly once, honest delivery freshness, durable 5xx retry (B11)
- `8edcac636` test(learning-svc): pin the mastery-model flag off inside the reconciler suite
- `29431d8ff` docs(audit): B11 journey proof report and completion delivery-freshness contract
- `c94dd6cba` feat(tutor-svc): PreK first-lesson probe observations from PRE_K agent plans (B07)
- `546d2c804` Merge branch 'worktree-agent-a57832418d0653c5a' into twf6vb-integration
- `b4480ac7d` test(learning-svc): isolate the planted reconciler session from sibling suites' default-window scans
- `9932b77ea` feat(content-pack): PRE_K packs for every tutor and the world-languages inventory (B09)
- `1f5b24e27` feat(tutor-svc): bind a PRE_K pack first for every tutor; serve the world-languages inventory
- `35512b05d` docs(curriculum): regenerate ledgers for B09 and record the PreK pack hand-off
- `40a94561b` Merge branch 'worktree-agent-aca2d211837e5b3dd' into twf6vb-integration
- `7919ad754` docs(curriculum): regenerate objective-depth ledger and layered coverage report after merging the B07-B16 streams
- `08dc056e0` docs(audit): regenerate the runtime band matrix on the integrated tree
- `87e45ce5d` docs(audit): Phase 2 delivered/remaining table for B07-B16
- `921795014` docs(audit): Phase 2 gate and stream-suite results on the integrated tree
- `d54c0dc6c` docs(audit): full service suite results on the integrated tree and branch layout
- `0812fdb9e` Merge origin/claude/new-session-ftvl6b (owner-approved PreK program) into twf6vb-integration
- `a41812459` Reconcile the owner-approved PreK program merge: inventory, tests, ledgers, docs
- `e02d748c9` K12-6 pilot: kindergarten skill-lesson generator, Forge K pack, grade-2 fluency loop
- `064848041` K12-6: kindergarten skill lessons for every tutor (328 skills, 16 generated packs)
- `cefb1eda3` Merge origin/devin/1794111535-classroom-screen-wiring into twf6vb-integration
- `40170cf6e` docs(K1-K6): binding design for the kindergarten backend contracts and screen wiring
- `5ec90ebfb` feat(learning-svc): K3 summative rubric reviews and K4 progress projection
- `5617f8a74` feat(db): 0394 K facilitator observations on prek_observation_evidence (K6)
- `614b3fe6d` feat(assessment-svc): K facilitator observation routes and per-band statuses (K6)
- `68096994a` feat(assessment-svc): K placement provenance — PreK transition + placements fields (K1)
- `97032b113` feat(web): K observations API client, placements provenance types, BFF allowlist (K1, K6)
- `9bea664ff` docs(K1,K6): as-built section for stream S1
- `c915e5452` Merge stream S1: K1 placement provenance and K6 facilitator observations (assessment-svc)
- `2c55de4b7` feat(web,mobile): K3 teacher rubric review and K4 parent progress mounts
- `092adc8fe` Merge stream S3: K3 summative rubric reviews, K4 progress projection, teacher and parent mounts (learning-svc, web, mobile)
- `c5287fc3d` Merge stream S2: K2 kindergarten lesson sessions, K5 try-at-home, learner stage mounting (tutor-svc, web, mobile)

Fixes and integration commits for this stack (21):
- `066a7298e` Merge branch 'claude/new-session-twf6vb' (c5287fc3) into the integration branch
- `982bf66b8` fix(ci): require the stack's learning-svc real-Postgres suites in the db-certification manifest
- `ef6e95b36` fix(ci): require the stack's assessment and family real-Postgres suites in the db-certification manifest
- `c5b652f61` fix(web): keep an exact lesson-shell resume link off the kindergarten stage switch
- `510d8676d` test(mobile): answer the K stage eligibility read in main's lesson-shell suites
- `789c9dd46` fix(curriculum): keep the whole question in every K lesson level-variant prompt
- `34e06406d` test(curriculum): fail when a K lesson level variant loses its question
- `c742452c6` fix(curriculum): stop K lesson guided prompts ending a question hint with "?."
- `674a557a0` docs(curriculum): report the regenerated K lesson level-variant prompts
- `2e1ffa556` fix(content-pack): version math-prek-fall-2026 1.0.1 for the orientation-probe tag
- `69d4824ff` fix(tutor-svc): keep PRE_K packs behind the K-2 packs for a pinned grade 1 or 2 learner
- `ae04be34e` fix(tutor-svc): pick the legacy plan's pack by the learner's PreK-ness, not the resolver order
- `3561f63e7` fix(tutor-svc): enforce the per-learner tutor entitlement on the K lesson open
- `bc6c12f4b` fix(tutor-svc): offer and open K lessons only once the learner's learning profile is approved
- `d775d61bf` chore(api-client): regenerate tutor-svc OpenAPI and types for the merged tree
- `077811e9c` fix(web): use the card radius token on the kindergarten stage
- `c3bdf9092` fix(web-i18n): render learner as المتعلّم in the Arabic continuity-destination denial
- `adb2f8f3d` fix(assessment-svc): compare the PreK/K observation service token in constant time
- `2dedd656d` fix(tutor-svc): audit every issued assessed-code receipt
- `d03a7eeee` fix(content-pack): take world-language endonyms from the locale registry
- `91ac7eb4b` fix(web/i18n): drop the em-dash from the learner math-unavailable copy

Tests as recorded:
- validate:claude-backend-a: db-certification assessment-svc 58 required suites, 398 passed; family-svc 120 suites, 786 passed (strict, `app_runtime` provisioned); speech-eval-svc 54/54; math-recognizer-svc 85/85; lesson-shell 243 files, 21335 tests; ui-state-contracts 53/53; security 181/181.
- validate:claude-backend-b: tutor-svc 1654 passed on real Postgres; learning-svc 1306 passed; the eight new learning-svc DB suites b10 5/5, b11 8/8, domain-review-integrity 7/7, k-progress 3/3, k-summative-reviews 5/5, math-surface-api 11/11, pixel-code-receipt-scoring 7/7, prek-observation-probe 6/6; db-certification learning-svc 115 suites, 616 passed; iep-svc 45 suites, 211 passed.
- validate:claude-web: 130 files, 1218 tests; kindergarten components 4 files, 26 tests; shop 25/25.
- validate:claude-mobile: `npm test` 1413/1413; `test:components` 292/292 suites, 3632/3632 tests after the fix.
- validate:claude-content: `k12-6-k-lesson-packs.test.mjs` 3/3; content-pack 29 files, 1188 tests; skill-graphs 19; CI curriculum gate self-tests 59/59; tutor-svc K and PreK suites 176/176.
- review:shared-runtime: tutor-svc 1531 tests, 1496 pass, 35 skipped; `k-lessons-route.test.ts` 13/13 on real Postgres; `k12-5-prek-binding.test.ts` 14/14.
- fix:service-suites: tutor-svc 150/150 and 180/180; learning-svc 4/4 and 283/283; assessment-svc observation and constant-time suites 25/25.
- verify:final-static: tutor-svc 1719/1719 on a database migrated through 0408; assessment-svc PreK and K observation suites 15/15.
- fix:release-gate: `internal-code-runs.test.ts` 8/8; content-pack world-languages and entry-points 16/16.

## 12. Devin classroom-alignment stack (0fa74f16) and fixes after the merge

The stack landed through `0286fe35c` (into `int/stacks`) and `faf39bcf1` (into main), with its nine `sca-*` satellite heads as ancestors. Teacher curriculum drafts are revision-bound: save, validate-standards and publish carry the revision, publish is a compare-and-set, and objectives expose their source excerpt; syllabus extraction separates body text from the filename hint, measures coverage, keeps stated terms, anchors, dates and teacher constraints, runs as leased parse jobs and writes the draft tree atomically; a published syllabus links atomically with a durable upload link intent. Parents get a server-resolved "this week" effective-sources read per subject and week; weekly plans carry stable objective ids, revision-bound writes, retry and two-plan conflict resolution; teacher constraints and the source anchor reach the lesson contract, the script cache key and the AI prompt; an objective-alignment gate rejects wrong-concept lessons; pacing application receipts are durable with an application-status route; agent session open reports the binding it achieved. Teacher and parent surfaces ship on web and native.

Fixes after the merge: other suites' parse jobs are kept out of the ingestion suite; brain-svc's receipt fold has a typed callable for mypy; a syllabus link reads the published revision instead of settling it; the objective source excerpt route is listed once in the BFF allowlist; the unit source anchor test id is kept out of the copy audit; family-svc OpenAPI and types regenerated; the planning-service copy says "not connected" instead of "isn't available yet"; the curriculum-publish route-intent evidence points at the revision-bound publish call. The classroom-alignment migrations were renumbered after the PreK/K set (`caa260a48`, section 13). The `teacher.curriculum.version` lease re-arm and per-flow drafts are in section 16.

Stack commits (71, all reachable from `0fa74f168` and not from `cfc6056d4`; 11 of them are merges; source: Devin, 64 with the Devin AI co-author trailer and 7 without it under the same author):
- `3410d1153` docs(curriculum): add native-teacher progress note
- `e3e4d6b61` feat(web): add effective-sources and revision-bound weekly-plan clients
- `9de4a6d7b` feat(web): add revision-bound teacher curriculum client and draft model
- `3d9382836` feat(ai-svc): render lesson role, teacher constraints and source anchor as quoted data
- `2cc10bd80` feat(db): add curriculum ingestion fidelity columns and parse-job lease (0392)
- `dbb204def` feat(db): add stable weekly-plan objective ids and migration 0394
- `46cd07690` feat(family-svc): link a published syllabus atomically and keep the upload class intent
- `a0079def8` feat(learning-svc): carry teacher constraints and source anchor into contract and cache key
- `095600f28` feat(ai-svc): scope teacher methods to the class objective on bridge lessons
- `ece07eff0` feat(brain-svc): serve objective teacher constraints and source anchor from the resolver
- `5ccc00a6d` feat(family-svc): separate syllabus body text from the filename hint and measure coverage
- `46bf42856` feat(web): show server-resolved weekly sources on the parent curriculum hub
- `519198092` test(web): cover parent weekly sources against mocked contract responses
- `d37b603ce` feat(mobile): add parent this-week source cards and weekly-plan recovery
- `9cc357d9b` feat(curriculum): add exact-revision authoring, publish compare-and-set and source read
- `7ee60db22` fix(web): reuse the hub version label on class-plan cards
- `afb793f84` feat(family-svc): add the parent effective-sources read resolved per subject and week
- `ba626acdf` docs(curriculum): record web-parent progress and shared edits
- `8c6f0d074` feat(web): bind curriculum review, validation and publish to the saved revision
- `3d409c6b3` test(family-svc): cover atomic syllabus link rollback, concurrency and upload intent states
- `a240ad91a` fix(mobile): localize the week placeholder and re-read this-week cards after a plan write
- `c9d302c02` feat(family-svc): bind weekly-plan writes and evidence to revision and objective id
- `b00c84ce5` test(mobile): cover read-only waiting labels and 48dp targets on parent weekly plans
- `382e4bcaa` feat(mobile): add revision-safe curriculum review with source view and web handoff
- `badddf4a0` test(family-svc): cover effective sources precedence, future isolation, degraded and access
- `d0267a0fc` test(curriculum): cover exact-revision saves, publish compare-and-set and source read
- `9725ac979` feat(family-svc): keep one served plan per week and honour ingestion extraction verdicts
- `95d9fe68c` feat(i18n): add teacher curriculum revision, source and published copy in ten locales
- `b9263b459` feat(learning-svc): reject wrong-concept lessons that echo the requested ids
- `5079a6483` test(mobile): cover revision-safe curriculum review states 5a to 5c
- `bb8b6ec40` docs(family-svc): record be-parent-sources contract notes and progress
- `63b69869b` feat(db): add pacing application receipts table (migration 0395)
- `71079baf6` feat(brain-svc): record durable pacing application receipts and resume unfinished fan-outs
- `4d24a6150` fix(curriculum): write standards verdicts only for the revision that was checked
- `75911a07c` test(learning-svc): cover revised weekly plans in the resolver and teacher coverage read
- `b2346e9a6` docs(curriculum): record native-teacher contract differences and gate results
- `62eaf77e0` test(mobile): label review tests with the pack scenario ids
- `f54e2e8d4` test(brain-svc): pin pacing receipt lifecycle, replay resume and stale events on real postgres
- `266133e5d` test(web): cover curriculum revision safety, source fidelity and exact version views
- `b01ee89bb` feat(family-svc): add curriculum application-status route backed by pacing receipts
- `7677ed1c7` feat(web): keep started curriculum requests resumable and narrate real parse status
- `be037dfd2` feat(tutor-svc): report the binding an agent session open actually achieved
- `f6504138c` fix(web): open the exact curriculum draft from assistant links and in-page version links
- `71c2e23f6` docs(curriculum): record be-serving contract notes and progress
- `0ecab463b` docs(curriculum): note the objective columns the serving reads assume
- `d98c23760` docs(curriculum): record the be-ingestion column check for serving reads
- `e51b7be28` test(mobile): add maestro flows for the curriculum review states
- `225a31851` feat(ai-svc): keep stated terms, anchors and teacher constraints in parse output
- `d297b98eb` feat(family-svc): add source fidelity shapes for curriculum serializers
- `d13c6c921` feat(family-svc): lease parse jobs, write the draft tree atomically and store source fidelity
- `8903e0a6d` test(family-svc): cover parse-job lease, atomic draft tree and unreadable documents
- `dab8b1fda` docs(curriculum): update be-ingestion progress
- `d89260a77` feat(family-svc): expose extraction fidelity on curriculum document rows
- `0e555fcb9` docs(curriculum): record be-ingestion test reruns
- `f1807ff8d` Merge remote-tracking branch 'origin/devin/1794335004-sca-be-authoring' into devin/1794335004-syllabus-classroom-alignment
- `a22689fdc` Merge remote-tracking branch 'origin/devin/1794335004-sca-be-ingestion' into devin/1794335004-syllabus-classroom-alignment
- `64cf6d04a` Merge remote-tracking branch 'origin/devin/1794335004-sca-be-parent-sources' into devin/1794335004-syllabus-classroom-alignment
- `c1ec76878` Merge remote-tracking branch 'origin/devin/1794335004-sca-be-weekly' into devin/1794335004-syllabus-classroom-alignment
- `911344c53` Merge remote-tracking branch 'origin/devin/1794335004-sca-be-serving' into devin/1794335004-syllabus-classroom-alignment
- `c4553359c` Merge remote-tracking branch 'origin/devin/1794335004-sca-web-teacher' into devin/1794335004-syllabus-classroom-alignment
- `5291b5a65` Merge remote-tracking branch 'origin/devin/1794335004-sca-web-parent' into devin/1794335004-syllabus-classroom-alignment
- `41be718c8` Merge remote-tracking branch 'origin/devin/1794335004-sca-native-parent' into devin/1794335004-syllabus-classroom-alignment
- `c2174492c` Merge remote-tracking branch 'origin/devin/1794335004-sca-native-teacher' into devin/1794335004-syllabus-classroom-alignment
- `23931a69a` Merge remote-tracking branch 'origin/main' into devin/1794335004-syllabus-classroom-alignment
- `6d8d75f8b` chore(generated): regenerate api and journey artifacts
- `33edbf475` fix(mobile): add parent curriculum copy
- `19bda1ef3` fix(i18n): restore curriculum catalog keys dropped in merge
- `3fdf48ff6` fix(weekly-plans): send both plan revisions when resolving a conflict
- `5cae87060` fix(mobile): wire curriculum Maestro journeys
- `85295d3ee` fix(mobile): isolate curriculum E2E shard
- `0fa74f168` Merge remote-tracking branch 'origin/main' into devin/1794335004-syllabus-classroom-alignment

Fixes and integration commits for this stack (10):
- `0286fe35c` Merge branch 'devin/1794335004-syllabus-classroom-alignment' (0fa74f16) into the integration branch
- `ee1be4271` fix(ci): register the classroom-alignment real-Postgres suites in the db-certification manifest
- `5b205298a` test(family-svc): keep other suites' parse jobs out of the ingestion suite's recorded parser calls
- `b9fe0789d` fix(brain-svc): give the receipt fold a typed callable so the mypy gate passes
- `c76b6bab0` fix(db): a syllabus link reads the published revision instead of settling it
- `e10ce4bd4` fix(web): list the objective source excerpt route once in the BFF allowlist
- `07d6085f4` fix(mobile): keep the unit source anchor test id out of the copy audit
- `cfb18394a` chore(api-client): regenerate family-svc OpenAPI and types for the merged tree
- `d0ec76298` fix(web/i18n): say the planning service is not connected instead of "isn't available yet"
- `a6cf28876` fix(route-intent): point the curriculum-publish evidence at the revision-bound publish call

Tests as recorded:
- merge:devin-stack: family-svc stack suites on real Postgres 14/14, 14/14, 10/10, 9/9, 10/10, 10 pass plus 1 skipped, 6/6, 12/12, 14/14; learning-svc stack suites all pass (sg07 9/9, weekly-plan-target 6/6, sg08 6/6, sg13 12/12, bx06 9/9, ix03 8/8, lesson-source-provenance 18/18); brain-svc pacing pytest 43 passed; tutor-svc `agent-session-route.test.ts` 49/49; pedagogy 197/197; web 15 files, 267 tests; mobile e2e suites 119/119; db-certification check-manifest passes (family-svc 116, learning-svc 107 suites).
- validate:devin-family-ai: db-certification family-svc 116 required suites, 761 passed at schema 0399; ai-svc 2277 passed, 15 skipped; syllabus source-fidelity pytest 298 passed.
- validate:devin-web: curriculum and weekly components 14 files, 250 tests; `src/lib/api` 80 files, 723 tests; `bff-allowlist.test.ts` 21.
- validate:devin-tutor-learning: tutor-svc 1487 tests, 1452 pass, 35 skipped; DB-gated agent session suites 40 pass; brain-svc 1003 passed; learning-svc 1249 of 1251 (2 failures in suites the stack never touched).
- validate:devin-mobile: `npm test` 1413/1413; the six suites that timed out under load 150/150 when run in band; TeacherSyllabusReview and TeacherWeekly 27/27.
- Native device and browser evidence for these surfaces: none recorded.

## 13. Migrations 0395 to 0409

Main's journal now runs to `0409_hot_table_learner_indexes`. The seven Claude migrations are `0395` to `0401` with SQL byte-identical to `c5287fc3` under new tags; the five Devin migrations are `0402` to `0406`; `0407_math_surface_erasure_fence` fences the math surface tables against writes under erasure; `0408_shadowed_constraint_reassert` re-asserts `chk_mbf_finding_type` and `learning_content_reviews_content_kind_check` through a guarded block that is a no-op on current definitions and fails on violating rows; `0409_hot_table_learner_indexes` adds learner indexes on `tutor_sessions` and `lesson_sessions` and actor and tenant indexes on `audit_events` (reverted in `19cdedcdb` until staging recorded 0408, restored in `27b9491be`). Claude-first numbering keeps Devin's data-only `weekly_plan_objective_ids` (now 0405) on the ordinary migrator path, and `curriculum_versions_revision_ck` in 0402 is guarded.

Staging: all 410 journal entries recorded, 418 rows, head `created_at` 1794672007000, through these GitHub runs: dry-run 43643906657 (plan mismatch, nothing applied), dry-run 43645781157, backfill-journal-heal 43647408815, migrate 43648934402, dry-run 43650459636, backfill-journal-heal 43651807518. Production: nothing applied by this session.

Main commits (8; the forward SQL arrived with the stack merges `066a7298e` and `0286fe35c`):
- `caa260a48` refactor(db): number the classroom-alignment migrations after the PreK/K set
- `57d281d4d` fix(db): fence the math surface tables against writes under erasure
- `df2daf456` fix(db): re-assert the finding-type and review-kind checks staging's head shadowed
- `075d3b6f9` test(db): rehearse the staging reconciliation of the renumbered migrations on real Postgres
- `a22e36089` fix(db): guard the 0408 check re-assert so it is a no-op on current definitions
- `2aa145cf3` perf(db): index tutor/lesson sessions by learner and audit events by actor
- `19cdedcdb` revert(db): hold the 0409 hot-table indexes until staging is reconciled through 0408
- `27b9491be` perf(db): restore the 0409 hot-table indexes now that staging records 0408

Tests as recorded:
- verify:staging-replica: a rebuilt staging history on real PostgreSQL 16 with the integrated tree deployed onto it, 39 PASS, 0 FAIL; `verify-reversibility.mjs --k 3` rolls 0408, 0407 and 0406 back and re-applies them with 0 schema differences; launch-completion and schema-migration-parity 4 tests; `cycle-lib.test.mjs` 13/13.
- migrations:trailing: `packages/db/scripts/__tests__` 23/23; `verify-migration-cycle.mjs --min-window 14` baseline to HEAD to rollback of 14 (including 0409 and 0408) with schema and pg_dump identical; `shadowed-constraint-reassert-migration.db.test.ts` 6/6.
- merge:claude-start: `db:check:down` 424/424.
- `learning-migration-compatibility.integration.test.ts` could not run in the session (no Docker); it passed in green CI 43444270053 at `dda9a65be` (11 tests), per fix:verify-test-leg.

## 14. Session paging (backend, web, native) and the end-time fix

`GET /api/family/learners/:learnerId/sessions` takes an optional keyset cursor (`before`, `beforeId`) and `limit`, ordered by start time and id descending, so a parent can list sessions older than the newest 20. A session that never completed now reports an unknown end instead of start plus 30 minutes. Web `SessionsView` and native `ParentSessions` load older sessions page by page with an "older sessions" control, render newest first, and treat a failed older page as an error with a retry, never as the end of the list; the native deep link pages back at most five pages per press. The Maestro session-review flow pages back with the control when the row is not shown.

Main commits (14):
- `4d12baa4b` feat(family-svc): cursor paging on the learner sessions list
- `5500df2ff` fix(family-svc): a session that never completed has an unknown end, not start + 30 minutes
- `6c8203a14` feat(web-i18n): add the parent sessions "older sessions" control copy to all ten catalogs
- `5695dc785` feat(web): the parent Sessions view loads older sessions page by page
- `b8696e0c7` feat(family-svc): cursor paging on the learner sessions list
- `17e618e8e` fix(family-svc): a session that never completed has an unknown end, not start + 30 minutes
- `634f7dd25` feat(web-i18n): add the parent sessions "older sessions" control copy to all ten catalogs
- `135c5222f` feat(web): the parent Sessions view loads older sessions page by page
- `7d6a95d7a` fix(web): a failed older-sessions page is an error, not the end of the list
- `7e89d066a` fix(web): a failed older-sessions page is an error, not the end of the list
- `e78413af4` feat(web-i18n): add the native parent sessions "older sessions" and deep-link seek copy to all ten catalogs
- `34eda6aa7` feat(mobile): the parent Sessions screen loads older sessions page by page
- `3e89f6f66` test(mobile-e2e): session-review pages back with the older-sessions control when the row is not shown
- `294b88e85` fix(mobile): an older sessions page that cannot be read is an error with a retry, never the end of the list

Tests as recorded:
- port:session-paging: `sessions-cursor-paging.test.ts` 8/8 on throwaway Postgres; `SessionsView.paging.test.tsx` 7/7; web neighbours 31 files, 282 tests; `verify-candidate-evidence.test.mjs` 159/159; api-client 16/16.
- review:session-paging: `list-sessions-paging.test.ts` failed 4 of 7 before the fix; after it 4 files, 26 tests and 32 files, 289 tests; `sessions-cursor-paging.test.ts` 8/8.
- build and review:native-older-sessions: `parent-sessions-paging.test.tsx` 16/16 then 20/20; mobile `npm test` 1415/1415; e2e certification suites 37/37; e2e and parity suites 212/212; web family-read-policy and SessionsView 16/16.
- verify:final-static: mobile paging and session-review jest 8 suites, 77 tests; web paging suites 3 files, 23 tests.
- On a device: not run.

## 15. Quiz take and submit 404 contract

On the owner's 2026-11-14 decision ("return 404 for both"), a published quiz that is not assigned to the learner answers exactly like a quiz that does not exist: 404 `{"error":"Quiz not available"}`, byte for byte, from one frozen constant, on take, submit and the learner's own-submission read. Every actor check (tenant-scoped user, learner or linked adult, learner identity, relationship) now runs before the quiz is read, so a refused actor gets the same answer for a real or a fake quiz id. PLATFORM_ADMIN stays refused, relationship reads stay in the caller's tenant context, and the submit 409s are reachable only after the actor is proven assigned.

Main commit: `46cd3d736` fix(family-svc): answer 404 for an unassigned quiz and close the existence oracles

Tests as recorded (fix:quiz-404): quiz suites plus teacher-parity-concurrency on real Postgres with the `app_runtime` role 41 pass, 0 skipped; family-svc full suite 1014 tests, 1011 pass, 3 skipped (live ClamAV); `verify-candidate-evidence.test.mjs` 159 pass.

## 16. Mobile E2E harness and fixture work

The lesson walk arms every band whose Check starts disabled, reveals lesson-start on the resume path without a centring trap, and a device lane's gate wait outlasts its peers' capped holds. The fixture controller converges `session.completed_alpha` to the newest Sessions row, and the journey manifest names the family-svc sessions read the screen uses. `teacher.curriculum.version` is re-armed with a fresh teacher-owned draft uploaded through the normal syllabus intake (no published version is reverted), converge releases that lease, the lane preflight proves the adopted draft is publishable, and each teacher-curriculum flow now opens its own adopted draft per flow and per platform, with `MAESTRO_CURRICULUM_VERSION_ID` and the per-flow ids taken from the adopted manifest only.

Main commits (13):
- `2ac84a388` fix(mobile-e2e): the lesson walk arms every band whose Check starts disabled
- `29122efb6` fix(mobile-e2e): reveal lesson-start on the resume path without a centring trap
- `5f30fccb3` fix(mobile-e2e): a device lane's gate wait outlasts its peers' capped holds
- `9e16f5b7e` docs(mobile-e2e): the band helper's audit says a non-print reader renders no Check
- `3b9a8837c` fix(mobile-e2e): session.completed_alpha converges to the newest Sessions row
- `cfc6056d4` docs(mobile-e2e): say where the newest Sessions row renders on device
- `ba45fdc5d` test(e2e-fixtures): converge releases the teacher.curriculum.version lease too
- `cf776accd` fix(e2e-fixtures): re-arm teacher.curriculum.version with a fresh teacher-owned draft
- `c4a66444d` ci(mobile-e2e): take MAESTRO_CURRICULUM_VERSION_ID from the adopted manifest only
- `92f6fd2b1` fix(mobile-e2e): the curriculum lane preflight proves its adopted draft is publishable
- `f2da9f551` fix(e2e-fixtures): arm one curriculum draft per teacher-curriculum flow and platform
- `b229a7533` fix(mobile-e2e): each teacher-curriculum flow opens its own adopted draft
- `af4d7cf51` ci(mobile-e2e): take the per-flow curriculum draft ids from the adopted manifest only

Tests as recorded:
- fix and review:mobile-e2e: mobile `npm test` 1404/1404; `e2e-plan.test.ts` 57/57; CoordinatePlane and Literacy jest 19/19; affected jest suites 629/629; flow contract suites 48/48.
- fix and review:mobile-round3: controller bundle 326/326 including the verify zero-write tests; journey manifest and closure 26/26; journey groups and plan 19/19 and 57/57.
- build:curriculum-lease-rearm: controller curriculum tests 9/9; controller bundle 335/335 including the re-armed-or-repeatable guard; mobile journey and plan suites 107/107; CI tests that read `mobile-e2e.yml` 241/241.
- fix:curriculum-flow-isolation: controller bundle 337/337; mobile e2e suites 156/156; CI suites 241/241.
- Device runs on staging after these changes: none. Mobile E2E 43668927185 for `0005a08a7` stopped in seed-preflight because the `curriculum.version_publishable` upload that `cf776accd` added to fixture convergence returned HTTP 500 (staging section); every build and device job was skipped.

## 17. CI and release-gate fixes

The api-client duplicate identifier `postDistrictWholeLearnerPolicyDecision` is gone because the whole-learner policy approve and reject routes have their own operation ids; the merged stacks' real-Postgres suites are pinned in the release policy; the journey inventory, route-control contract and platform i18n matrix were regenerated on the merged tree and again for paged `listSessions` and the native older-sessions copy; a mobile lint directive naming a rule the app does not define was dropped; the two registry-wide seed tests in content-pack are bounded explicitly. The owner's own commits landed in step 9: `af06f92e6` lets seed-account seed a TEACHER and verify its address, and `24ad140ca` aligns the cross-tenant surfaces assertion.

Main commits (8):
- `853810dda` fix(identity-svc): give the whole-learner policy approve and reject routes their own operation ids
- `e56a656f6` fix(ci): pin the merged stacks' real-Postgres suites in the release policy
- `f9924b790` chore(generated): regenerate the journey inventory and route-control contract on the merged tree
- `03de734e0` chore(i18n): regenerate the platform i18n matrix for the merged catalogs
- `22cef0115` chore(generated): regenerate the journey inventory and route-control contract for paged listSessions
- `ba890fba7` chore(i18n): regenerate the platform i18n matrix for the native older-sessions copy
- `40fe46cdb` fix(mobile): drop a lint directive that names a rule the app does not define
- `0005a08a7` test(content-pack): bound the two registry-wide seed tests explicitly

Owner's commits (2, plus merge `67fe03be7`; both carry a Copilot co-author trailer):
- `af06f92e6` feat(identity-svc): seed-account can seed a TEACHER and verify its address
- `24ad140ca` test(e2e): align cross-tenant surfaces assertion

Tests as recorded:
- fix:static-gates: `pnpm turbo typecheck` 100/100 tasks; `pnpm turbo lint` 4/4 tasks; family-svc OpenAPI coverage 265/326 within baseline.
- verify:final-static: `pnpm turbo build` 47/47 and `api:check` with no diff; `pnpm turbo typecheck` 100/100; content-variants 10/10 and 11/11.
- fix:release-gate: `pnpm release:gate` self-test 22/22, 61 of 63 gates pass (the two failures are helm and kustomize missing locally; both passed in main's CI run 43645609544); `pnpm backup:restore:test` 79 pass, 3 skipped.
- fix:verify-test-leg: `pnpm turbo test --filter='!@aivo/web'` 149 of 151 tasks (the two failures need Docker and helm); `pnpm coverage:gate` passes.
- `40fe46cdb`, `af06f92e6` and `24ad140ca`: no test record in the session journals.
- `0005a08a7`: CI run 43659006784 passed on it (attempt 2), and the staging deploy 43663609078 certified it; see the staging section.
