# Continue here

Written 2026-11-15 at 20:20 UTC by the release integration session, for the session that takes over on another Claude Code account. The owner moved the work because the first account was running out of usage. This file is the whole brief: read it first, then `handoff/HANDOFF.md` and `handoff/burndown-status.md`.

Repository `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Audit pin (old main): `dda9a65be8272056d264552b81fb0a70b50d6080`.

## 0. Update by the session that took over (2026-11-15, 22:00 UTC)

Read this first; where it and the sections below disagree, this is newer.

- **PRODUCTION WAS DEPLOYED BY THE OWNER, AND THE RUN FAILED PART-WAY** (Deploy — Production #120, run 43773286332, `21dc22a5e`, second attempt, 23:11 to 00:19 UTC on 2026-11-15/16).
  - Done: the pre-deploy gates passed (the mobile-evidence and restore-drill gates by recorded waiver), the migration gate found nothing pending (so 0395 to 0412 are applied in production, and 0412's seven-day grace clock is running), the web apps and platform-admin rolled out at 23:27 UTC, and 31 backend services were upgraded.
  - Failed: the first install of `model-serving-svc`. Its default-deny network policy admitted the database only as CloudNativePG pods, and production's Postgres is db1 at 10.0.0.1 outside the cluster, so every connect was refused, `/readyz` answered 503 and Helm uninstalled the release. It had never been installed in production before, and all three AIVO models are on its kill switch there.
  - Skipped because of the failure: the backend smoke test, the platform login gate, the post-rollout evidence check and the release metadata. Production runs `21dc22a5e` without them.
  - Fix: commit `7c436a362` in pull request 445 sets `networkPolicy.egress.externalDatabaseHost: "10.0.0.1"` for production, as staging has had since Deploy — Staging #904. The owner chose to ship it in pull request 445. Until a commit carrying it is promoted, every production deploy fails at the same step.
  - Live in production now: the quiz defect (a family learner cannot open a quiz from a parent-invited teacher) and the twelve onboarding and invitation defects; the fixes are in pull request 445. 0413 is not applied in production.
- **The owner said (2026-11-16, about 00:50 UTC): "apply 0413 to production when the PR is green".** The repository's own gate does not allow it at that point: a production `migrate` needs the production-migration verdict for the exact commit (`.github/workflows/migrations.yml`, job `verify-migration-evidence`; `scripts/ci/candidate-evidence-policy.json`, phase `production-migration`, evaluator ref `refs/heads/main`): that commit's CI with the database certification, Security, supply chain, build and staging deployment must be green, and the `production` Environment reviewer approves the run. `allow_unmerged_journal` is refused for production. So the order is: pull request 445 green, the owner merges it, the merge commit's staging deploy certifies, then dispatch `migrations.yml` on main for production (`dry-run`, check the plan is a tail of one, 0413; `migrate`; `dry-run` again), and the owner approves the production environment prompt. The owner was told this. Do not merge the pull request; that is the owner's.
- **The owner said (2026-11-16, about 01:45 UTC): "merge the PR when the device lane passes".** This is the owner's own ask to merge pull request 445, and it holds only for that condition. At 01:42 UTC all 136 check runs on head `7c436a362` were success or skipped except the Android and iOS device stages of Mobile E2E run 43782455630. If that lane passes and the head is still `7c436a362`: merge with a merge commit whose title follows the commit rule, as main's own merges do (for example `chore: merge the onboarding, invitation, baseline, quiz and model-gateway fixes (#445)`), passing `expectedHeadSha`. If the lane fails, or the merge is refused (the pull request showed `mergeable_state: blocked`; a required review may be missing), do not merge and tell the owner why. Never approve it. After the merge: watch main's CI, Build & Publish and the staging deploy, then the production migration of 0413 as described in the entry above.
- **Working branch:** `claude/dazzling-ride-p3bilg` (main `21dc22a5e` plus this directory, the diagnostics commits and the two fix commits). `claude/new-session-bghnlv` is not used any more.
- **Main moved without this session:** the owner pushed `21dc22a5e` at 20:34 UTC (the staging baseline test now finalizes a finished run). Other people or tools push to main; fetch before assuming its head.
- **Staging is certified on `21dc22a5e`:** deploy run 43763796026 passed (core lane 22:19 UTC, fixture lane with the invitation acceptance specs 22:26 UTC, contract and Clerk lanes), and the staging-certified marker was stamped at 22:29 UTC. Before that, deploy run 43752834961 (`f4b777749`) failed its baseline write journey at 20:32 UTC and again on a re-run at 21:20 UTC.
- **No device evidence yet.** Mobile E2E run 43769604940 (dispatched by that deploy) failed at its seed preflight at 22:32 UTC. Fixture convergence is now READY 27 of 27 (the syllabus fix works). The new stop is one health check: the learner's quiz is listed as assigned, but `GET /api/family/quizzes/:id` answers 404 for the same learner token. An agent is finding which 404 exit fires and whether it is a product or a fixture defect (worktree `/home/user/AIVO-quiz`, branch `fix/learner-quiz-take-404`).
- **The owner said (22:31 UTC): "open the PR once the 12 fixes are reviewed".** Its content, chosen in the question dialog: code fixes only, from a clean branch `fix/onboarding-invites-baseline` (main, 0413 and its log fix, the twelve defect fixes). The handoff documents and the diagnostics workflow changes stay on the working branch. Never approve or merge it.
- **Cause:** baseline finalize fails for every learner on staging (SQL state 23502 at the mastery seed), because staging's `learner_skill_mastery.created_at` has no database default: mastery-svc's `create_all` made the table before migration 0123. Full account: `handoff/work/onboarding-invites-baseline-check.md` section 2.
- **Fix:** migration `0413_mastery_tables_restore_defaults` and a log fix, commits `115379bb7` and `0a21eb13b` on the working branch (the same two commits alone, on main, are the local branch `fix/mastery-schema-defaults`, `98fbc9e5f`). The next migration number is 0414, and the studio design's L6 migration takes 0414, not 0413.
- **0413 is applied on staging:** dry-run 43765763367 (plan: tail of one, 0413), migrate 43767133118 with `allow_unmerged_journal=true`, finished 22:12 UTC. Read back at 22:15 UTC: the four defaults are there, and the reconciliation job logged no failure after 22:08 UTC.
- **0413 is not on main.** This account cannot push to main: the push was declined at 22:16 UTC ("Changes must be made through a pull request", "10 of 10 required status checks are expected"). Do not work around it. The owner chose (22:17 UTC, question dialog) one pull request later that carries 0413 together with the twelve defect fixes. A pull request still needs the owner's word when it is opened.
- **The owner asked (22:02 UTC): "fix the 12 open defects too".** Two agents are building them in the worktrees `/home/user/AIVO-inv` (branch `fix/invitation-defects`: defects 2, 3, 4, 5, 7, 8, 10 and the accept page's literals) and `/home/user/AIVO-onb` (branch `fix/onboarding-baseline-defects`: defects 6, 9, 11, 12 and "your child"), both based on `98fbc9e5f`. Review each before it joins the batch.
- **Production** was read with the owner's word (run 43765766149): its `learner_skill_mastery` has the defaults, so its finalize is not affected.
- **Pull request 445 is open** (`fix/onboarding-invites-baseline` into main, 16 commits: 0413, its log fix, the fixes for the twelve defects and one mobile correction). The owner chose "watch and fix": this session is subscribed to its activity, fixes check failures its own changes caused by pushing to that branch, and never approves or merges. Verified before opening: web and mobile typechecks, web 1287 tests, mobile logic 1441 and component 3721 tests, the service suites per stream, the original reproductions against the fixed code, the release gate (56 auditors pass, 2 need helm and kustomize). Its description lists what was left open as product decisions.
- **The mobile suites do run here:** `npm ci` in `apps/mobile` works (about 25 seconds). The fix agents assumed it could not and skipped them; one real failure was found that way.
- **The device run's quiz 404 is a product defect.** Since the merge of 2026-11-14 a family learner cannot open a quiz from a teacher their parent invited: the teacher's account and quiz live in the teacher's own tenant, and the take route reads only the learner's tenant. The owner decided (23:30 UTC, question dialog): the learner can take a quiz from any teacher holding an accepted link, whatever the teacher's tenant; an unlinked quiz stays the one 404; the child's answers are stored under the family's tenant. An agent is building it in `/home/user/AIVO-quiz` (branch `fix/learner-quiz-take-404`, rebased onto the pull request's branch). It needs its own pull request, and the owner's word for that.
- **Update 2026-11-16 00:10 UTC: the quiz fix is in pull request 445.** The owner chose to add it there (5 commits, head `73b6cd30a`, 21 commits in all) and accepted its four conservative choices as built (they are listed in the pull request description, section 3). Reviewed by the lead: 63 quiz cases pass on a fresh database with the runtime role, 0 skipped.
- **Pull request 445's first CI run** (on `d8c765177`) passed every job except the learning-svc database certification: 2 of 618 cases (`lx-e1-co-learning` "debrief + supported-only follow-up (science)" and `whole-learner-share-delivery` BH-04). learning-svc is not in the diff; both pass alone and as a pair locally. Suspected causes, read not reproduced: `lx-content-reviews.integration.test.ts:175-179` approves the same science follow-up key in the shared database, and BH-04's stub counts every fetch the process makes. The one allowed re-run was used on that run; the push of the quiz fix then started a new run. If they fail again on the new head, say so once on the pull request.
- **Studio lanes L1 to L4 are built** on the local branch `studio/l1-l13` in `/home/user/AIVO-studio` (commits `a86d2c6b6`, `8b5d066ff`, `865cf6487`, `03e8ecc7f`), not reviewed by the lead yet and not pushed. The native test of L4 was not run by its author; run it now that the mobile install works. Next: L5 to L13, with L6's migration numbered 0414 or later.
- **Studio lane L6 is built** on the local branch `studio/l6` in `/home/user/AIVO-studio-l6` (commits `8f0c64ced`, `503bde77d`, `c4adf045a`), not pushed and not yet reviewed by the lead. Migration `0414_studio_lesson_review_kinds` (idx 414, no idx 413 on that branch, `when` later than 0413's) is applied to no shared database: staging needs the owner's word before it merges. The gate is `studioContentGate(db)` in `services/learning-svc/src/services/content-review/studio-content-gate.ts`; L12 calls `gate.kStudioKind(tutor, kind)`, L13 calls `gate.lessonContent(tutor)`, and tutor-svc reads `GET /api/learning/content-reviews/studio-gate?tutor=`. Two choices its author made, kept by the lead: the environment is read from `ENV` and `NODE_ENV` (the charts set only `NODE_ENV`), and a kindergarten kind needs both its own review and the tutor's lesson-content review in production. 109 review items now wait for people (14 tutors, 95 kindergarten kinds). When `studio/l6` meets the 0413 branch, `packages/db/README.md` and the rehearsal script's expected tail conflict: keep both, 0413 before 0414.
- **Studio lanes L8 to L11 are built** (2026-11-16, about 00:55 UTC) on `studio/l1-l13` in `/home/user/AIVO-studio`: `8343de3b5` (L8 structure), `bdc6b00b0` (L9 presentation), `d2686ea84` (L10 reteach), `7ba59aa68` (L11 homework), all behind `lesson.layout`, which only the tenant flag `AIVO_FEATURE_STUDIO_LED_LESSONS` (default off) plus the client's `acceptsLayouts` produce. L6's three commits were then cherry-picked on top (`6ef4a7a80`, `612f70f1f`, `d2f2054e9`). Not pushed; not reviewed line by line by the lead. Findings to carry forward: the reading-demand re-measure does flip lessons back to the shell structure (6 under `all`: `chrono.moving-west` and five studio practice lessons); exit tickets keep the kicker "Reflect" because the wire cannot tell a graded exit from a self-report; with the flag off the layout outcome goes to the log only, because an L2 test pins `lessonLayout` as undefined then; the web mirror never serves the compiled homework program (it predates this work).
- **Running now:** lane L13 (own-skill lessons) in `/home/user/AIVO-studio`, whose first task is registering the L8 to L11 database suites in the certification manifest (the check fails without them); lane L5 (watch mode, large) in `/home/user/AIVO-studio-l5` on `studio/l5`, which may stop at a tutor boundary and report what remains. L12 (kindergarten) waits for L5; L7 (journey tests) is not started.
- **Diagnostics from a branch:** `identity-auth-diagnose.yml` on the working branch reads every pod's error log for `assessment-svc` and prints the six mastery tables' columns, defaults, triggers and indexes. Dispatch it with `ref` set to the branch. Each use on a cluster needs the owner's word.
- **The onboarding, invitations and baseline check is done:** `handoff/work/onboarding-invites-baseline-check.md`, with the verifiers' notes and reproductions in `journey-check/`. It lists 13 defects; the baseline one is fixed by 0413, the other 12 are open.
- **Studio questions are answered** (all six with the recommended option; the default graded block is `all`): see section 4 of `handoff/work/studio-led-design.md`. The owner chose the build scope "L1 to L13". Lanes L1 to L4 are being built in the worktree `/home/user/AIVO-studio` on the local branch `studio/l1-l13`.
- The multi-agent workflow switch was not turned on in this session; work is delegated one agent at a time.

## 1. State at handoff

| Item | Value |
|---|---|
| main | `f4b77774900977942d41edaf5cb1f4f633edee55`, 606 commits after the pin |
| This branch | `claude/new-session-bghnlv` = main plus one commit that adds this directory. No code differs from main |
| CI on `f4b777749` | Run 43747405357, passed, release gate included |
| Web image | Run 43747405259, passed (the Dockerfile memory fix) |
| Build & Publish | Run 43747405337, passed |
| Deploy to staging | Run 43752834961, started 19:30:50 UTC, still running at 20:15 UTC. The last two deploys took about 90 minutes, so certification was expected near 21:00 UTC. Not confirmed |
| Staging, last certified | `4ece0717a` at 15:51 UTC (run 43726155967) |
| Staging database | Migrations through 0412 applied at 18:16 UTC (run 43744838873). Dry-run 43746102512: 413 of 413 journal entries recorded, nothing pending |
| Device evidence | None for any commit. The deploy dispatches a Mobile E2E run after certification. It is the first that carries the fixture syllabus fix (`ff32925e8`), so the first that can pass the fixture preflight |
| Production | Nothing applied or deployed by this engagement. Migrations 0395 to 0412 are unapplied there. Promotion is a separate decision by the owner. `handoff/HANDOFF.md` section 8 lists what the Production Certificate holds |
| Annual Stripe prices | Ids are in `infra/helm/aivo-service/values-production.yaml`; the owner confirmed them. Amounts and intervals were not read from Stripe |

## 2. What the owner has asked for and is still open

In priority order. Quotations are the owner's words.

1. **A final staging deploy, ready for promotion to production.** "let the burn down go to main so that we can have a final deploy to staging ready for promotion to production by 1pm" (the time zone was never stated). The candidate is `f4b777749`. Watch run 43752834961 to certification, record the time in `handoff/HANDOFF.md` section 1, then follow the Mobile E2E run it dispatches.
2. **"check to ensure that parent onboarding-invitations-assessments and baseline assessments have been fixed without any error".** A verification workflow started at 19:55 UTC and was stopped at 20:13 UTC to save usage, before any verifier had reported. There are no findings, positive or negative. Nothing may be reported as verified. To redo it: `workflows/verify-onboarding-invites-baseline.js` is the script (five phases: trace and test per journey, independent challenge, hosted evidence, browser journeys, report). Its `SP` and `OUT` constants point at the old session's scratchpad; point them at yours. Also read the staging deploy's journey-evidence job for the same four journeys once the deploy has certified. `journey-check-partial/` holds two probe tests a stopped verifier had begun; they are unreviewed and prove nothing.
3. **Studios as the teaching surface of every lesson, kindergarten included.** "studios are supposed to be used for teaching not just practice. the studios are supposed to replace the current lesson chat-based learning design." Then "make the studios the teaching surface for every lesson" and "include kindergarten too".
   - Gap report: `handoff/studio-teaching-gap.md`.
   - Design: `handoff/work/studio-led-design.md` (16 lanes, L1 to L16). Three independent designs (`studio-led/`) were judged and merged, and a checker verified 96 claims and had nine corrected. Nothing is built.
   - Six owner questions (section 4 of the design) were shown to the owner at about 20:05 UTC. No answer yet. Until answered, the build default for question 1 is one server-checked question per lesson; the design recommends keeping every graded step after the studio.
   - L1 to L7 need no answer and no human review and change nothing a learner sees: start there. L8 to L13 are learner-visible only behind switches that default to off. L14 to L16 wait on answers and human reviews.
   - Studio journey tests (item S16): `handoff/work/s16-design.md`, lanes B to E, with code maps in `handoff/work/s16-map-*.md`. Not started. Kindergarten is in scope, so the real-service stack needs tutor-svc.
4. **"accept all recommended defaults"** (decision-sheet sections 1 to 9 only; it does not cover the studio questions). Group A is built and on main. Still to build: group B (O17, O18, O19, X23, O4 and B6, X21) and group C (X2, X3, X5, X6 and B4, B7), plus S8, the rest of O3 and the O14 inputs. See `handoff/accepted-defaults-plan.md`.
5. **Open items** listed at the end of `handoff/burndown-status.md`: 18 for engineering, 18 for the owner or an operator.

## 3. Rules the owner set, and rules learned the hard way

- Role: release integration lead. Bring main up to date with verified work, publish to staging, keep the handoff and the reconciliation ledger current. Production promotion is the owner's separate decision.
- **Every push to main needs the owner's explicit word for that push.** The permission system refused a push made without it. Do not retry or work around a refusal; ask the owner.
- **Exempting anything from a release gate is the owner's decision.** A gate allowlist edit made on the session's own initiative was refused. The owner later chose to accept the two shop routes.
- **Ask blocking questions with the question dialog** (AskUserQuestion), with a recommended option first. A question written in plain chat went unanswered for two and a half hours; the dialog was answered at once.
- Each push to main restarts CI, Build & Publish and the staging deploy (about two hours to certification) and supersedes the device run. The owner dislikes queued pipelines: batch changes and push once.
- No pull request unless the owner asks. Never approve a pull request. Never skip, disable or weaken a test or gate. GitHub comments only when asked.
- Commit subjects must match `^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([A-Za-z0-9._/-]+\))?(!)?: .+`. Use your own session's attribution trailers. No model name anywhere else in the repository.
- The owner's email and project details are private; never send them to an outside service. Never print a secret value.
- Reports to the owner: plain and precise, the answer first, concrete numbers, no filler.
- The first session ran with multi-agent workflows switched on by the owner ("ultracode"). The owner has to opt in again on the new account.

## 4. How the pipeline works

- Push to main starts CI and **Build & Publish Artifacts**. Build & Publish is the only workflow that starts **Deploy — Staging**. "Web image (GHCR)" is a separate workflow that builds the same `apps/web/Dockerfile`.
- The deploy's migration gate fails closed on pending migrations. Before pushing a commit that adds migrations, run `migrations.yml` by workflow dispatch on staging: `action=dry-run`, check the plan matches, `action=migrate`, then `dry-run` again. Inputs: `environment` (staging or production), `action` (status, validate, dry-run, migrate, backfill-journal, backfill-journal-heal), `allow_unmerged_journal`. The next migration number is 0413.
- Hosted runners have 2 cores, 7.9 GB of memory and 3 GB of swap. The web `next build` fits only with `NODE_OPTIONS=--max-old-space-size=5120` and `NEXT_BUILD_CACHE=off` (about 6 GB peak). `ci.yml`, `e2e.yml`, `e2e-realinfra.yml` and `apps/web/Dockerfile` all use those two settings.
- Release gate: `pnpm release:gate` runs 64 auditors with zero tolerance. On a machine without helm and kustomize two of them fail with RENDER-TOOL-MISSING; they pass on hosted runners.
- Staging runs the login gate and the district probe under waivers.

## 5. Working notes

- Reading hosted logs: get the run's log URL (`get_workflow_run_logs_url`), download the zip, unzip, grep (`grep -l "##\[error\]"`). Logs return 404 while a run is in progress.
- Never list a run's jobs with a large page: the output is enormous. Use `perPage` 1 to 4 with a page number, or `get_workflow_job` with a job id. `get_job_logs` with `failed_only` looks at the first 30 jobs only; Build & Publish has about 43.
- GitHub tools can disconnect; load them again by name.
- Cloud container: after a restart PostgreSQL is down (`pg_ctlcluster 16 main start`; superuser via `su postgres -c psql`). Foreground `sleep` is blocked; schedule a check-in instead. Docker works if you start `dockerd`; builds need `--network host` and the session proxy CA, and the disk allowance is small, so prune images and build cache afterwards.
- Workflows of agents: this machine ran two agents at a time. Do not run two workflows that execute tests at once; timing failures look like defects.
- Learner identity: a web PIN session's token has `sub = learners.id`; identity-issued tokens have `sub = users.id` plus a `learnerId` claim. `resolveLearnerAccess` (`packages/db/src/learner-access.ts`) accepts a learner as self only by subject, with the opt-in `learnerSession`. Four older gates still accept `sub === learnerId` without role or tenant checks (open engineering item).
- The staging fixture syllabus must put each unit's bullets under an `Objectives:` line, because staging answers with the deterministic parser.
- Regenerating `handoff/burndown-status.md`: `handoff/work/gen-status.py` reads `post/*-review-*.json` and `handoff/work/status-data.json`.

## 6. This directory

It mirrors the old session's scratchpad. Where a document says `scratchpad/...`, read it as a path under this directory.

| Path | What it is |
|---|---|
| `handoff/HANDOFF.md` | The handoff: result, how work reached main, commits by source, migrations, builds, staging URLs, open items, production holds |
| `handoff/burndown-status.md` | Every burn-down item: closed, closed in part, open |
| `handoff/decision-sheet.md`, `handoff/accepted-defaults-plan.md` | The owner decisions and where each accepted default goes |
| `handoff/deferred.md`, `handoff/landed-by-source.md`, `handoff/ledger.csv`, `handoff/ledger-summary.md` | Deferred items, what landed by source, and the reconciliation ledger of 600 refs |
| `handoff/studio-teaching-gap.md`, `handoff/work/studio-led-design.md`, `studio-led/` | Studio gap report, the final design, and the three designs it was built from |
| `handoff/work/s16-design.md`, `handoff/work/s16-map-*.md` | Studio journey test design and code maps |
| `post/` | Reviewer results per burn-down lane |
| `workflows/` | The two workflow scripts (studio design, journey verification) |

This commit was pushed with `[skip ci]` so that it did not queue a CI run next to the staging deploy. It is documentation only. Whether it ever goes to main is the owner's choice; if the branch is later pushed to main and the owner does not want it there, drop this commit first.

## 7. First steps

1. Read this file, `handoff/HANDOFF.md` sections 1, 8 and 9, and the end of `handoff/burndown-status.md`.
2. Check Deploy — Staging run 43752834961. If it passed, record the certification time, tell the owner, and follow the Mobile E2E run. If it failed, read the failing job's log, tell the owner the cause, and change nothing on main without their word.
3. Redo the onboarding, invitations, assessments and baseline verification (section 2, item 2) and report with proof per step.
4. Ask the owner the six studio questions if still unanswered, and start lanes L1 to L7.
5. Keep `handoff/HANDOFF.md` current as you go.
