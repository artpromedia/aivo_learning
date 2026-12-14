# Completion prompt for Devin (2026-12-14)

Hand this whole file to Devin.

---

Devin, the owner has changed your order (2026-12-14): **DV2-1 and DV2-2, the two P0 special-education items, now come ahead of the rest of the dashboard work.** DV2-1 is delivered and checked (`b47c5f08`). Two things come before DV2-2, because each blocks the pull request: finding 11 and finding 12, below.

Where your work stands. Finding 6 is closed and D11-R7 is accepted (`8a727c70`). Your shared dashboard types are accepted (`ac14fcca`). **The built sponsor privacy rule (`b2d9a2a0`, `aba839d6`) is accepted and finding 7 is closed for the service**: billing-svc passes 654 of 654 on a real database on the lead's run, and the lead's own reader check finds no leak. What is left of that finding is the page, which is Codex's (finding 10), and reading twice, which is with the owner. Your Option 1 routes (`5eb5c014` to `f89555c2`) are not accepted as delivered: the district overview route is finding 11, and the other four stay on the branch with seven notes to answer when you return to D14. **DV2-1 (`b47c5f08`) is checked on `8b15c876`: the link is accepted as built.** On the lead's run the learning-svc certification passes 1,163 of 1,163 and the iep-svc certification 263 of 263, and the code before your commit fails your new tests. It leaves finding 12, and a question about the authoring screen that is with the owner (`evidence/wave2-dv2-1-2026-12-14.md`).

**Since this prompt was written you pushed D15 Phase 0 and Phase A work (S1, S3, S5, S7 and the maps) ahead of findings 11 and 12. The order has not changed.** Findings 11 and 12 block the pull request and come first; then the findings the D15 review returned on S1 and S3 (17, 18 and 19; `lead-status.md`, "D15", "Phase 0 review"); then DV2-2 and DV2-11. D15 has its own prompt, `one-product/prompt-devin.md`, and its place in your order is in `lead-status.md`, "D15", "Where D15 goes in each agent's order".

**One release-gate audit fails on `1ef2dd2d` and is yours:** `journeys:inventory`. `c943c117` (S1) adds the route `/signin/workspace-not-set-up` without the route inventory. The commit that answers findings 17 and 18 carries the output of `pnpm journeys:inventory:write`, unedited. From now on run `node scripts/run-all-audits.mjs` before every push; it takes about two minutes.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row and the "D14" section in `lead-status.md`: they hold where this file and they differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or production; give the lead any query that must run against a real environment. No new runtime dependency, no migration, no index, no table. No flag or manifest. Change no role map, route guard or service role check: your sections 7.3 and 7.4 are with the owner. Your lane, plus the extensions the lead has written down for one item at a time. One commit per work item, Conventional Commits, `Lane: devin`, a commit body that says what changed and how it was tested. Never loosen or delete a check to pass.

## The work, in order

1. **Finding 11: the district overview route (`5eb5c014`, with `f89555c2`). It blocks the pull request.** The write-up is `evidence/d14-phase-b-2026-12-14.md`, section 3, and "D14", "Step 2, the Option 1 routes" in `lead-status.md`. In short: the route issues a ninth statement where the performance gate allows eight, and the commit raised the limit in the unit test; the generated API contract was not regenerated, so `api:check` fails; the new read runs on every request against a table with no index on the tenant; and four assertions were replaced. Fix it as the finding says, or revert the district part now and bring it back fixed when you reach D14 again. **Choose the revert if the fix would take more than an hour**: the owner put the special-education items first.
2. **Finding 12: the rest of DV2-1. It blocks the pull request.** The write-up is `evidence/wave2-dv2-1-2026-12-14.md`. Since `b47c5f08` a finished lesson sends iep-svc one event for each skill, for every learner. For a learner with a plan, active or in draft, a result that matches no goal is kept as an unlinked observation with a task for the case manager, one task for each event; the lead ran it on a database and three results gave three tasks. No goal written on today's authoring screen can match a lesson skill, so this is what every lesson of a learner with an IEP would do. **Write the rule in three lines in your report before you build it.** The bar:
   - A lesson result whose skill no goal and no objective of the plan names writes nothing in iep-svc: no observation, no task. Evidence that carries a goal or objective id, and the other source kinds, keep today's behaviour.
   - Where a goal or objective names the skill and the result cannot be recorded against it (no active measurement plan, or a unit it cannot be read in), one open task for that learner and goal however many lessons follow.
   - A learner with no plan: nothing written, as today. Say what the event costs for such a learner, and send it only where a plan exists if that is cheap to know.
   - Tests that fail on `b47c5f08`: three completions with no match give 0 rows and 0 tasks; three with a match that cannot be recorded give 1 task. No assertion removed, no migration. If the rule needs a switch, say so: flags are the lead's.
   - Do not change the authoring default or the skill reference schema. That question is with the owner.
3. **DV2-2: accommodation changes reach lessons (P0).** As `handoff-devin.md` writes it: produce the declared event on activation and amendment, consume it in assessment-svc into a new profile revision through the existing governance path, and test the round trip.
4. **DV2-11, new: staff can name a real lesson skill on an IEP goal (P0).** Added by the owner's decision of 2026-12-14; the whole item is in `handoff-devin.md`. In short: a list of the lesson skills in iep-svc for a person who may write a goal, with the graph id and skill id on each row; a check on every write that refuses a new skill reference the list does not hold and leaves stored ones alone; every writer of a skill reference listed in your report; four tests; a one-page proposal, not built, on what a lesson result is on a goal measured in another unit; and a read-only count for the lead to run. iep-svc may depend on `@aivo/skill-graphs` for it. **Push the list first and alone and tell the owner the SHA: Codex's picker (CX2-6) starts from it.** Where D15 Phase 0 fits is in `lead-status.md`, "D15"; DV2-11 comes ahead of it.
5. **DV2-9**, with all seven of the lead's conditions under "Notes for Wave 2 items". You may edit `packages/lesson-shell/src/types.ts` for it. Antigravity's AG2-8 waits on it.
6. **D14 Phase B, the rest of your steps.** The seven notes on the other four routes (a to g in finding 11's write-up). Step 2's item 1.4, the new sponsor fields: each with its rule written into the proposal file and the reader test extended to it before it is built. Step 3, the view-model builders: comparison, series and direction on every figure that has them and an explicit "none" with its reason on the rest; the sponsor home's own scope and builder, taking its scope from the verified tenant and the role in the token; no learner's name in the rebuilt school and special education view models, while the flag-off view model stays exactly as it is today; fixtures for every state; at most three items for the attention strip and, where there are more, the link to the rest. Nothing for the platform home may depend on what exists only when the control plane flag is on. Codex's homes and Antigravity's step 7 wait on step 3, so say in your report when you start it.
7. **Step 6, with Codex:** the read for the plan reviews queue page and the test that each tile's count equals the rows under the same filter.
8. **The other special-education items of Wave 2:** DV2-3, DV2-4, DV2-6. For DV2-5 build only the data shape, the test that fails while the list is empty for a launch locale, and the fallback to the adult alert path: the list itself waits for the owner's decision D4.
9. **Proposals only, nothing built:** DV2-7, DV2-8, the band proposal in DV2-9 and the classic mastery proposal. Each goes to the owner under Gate B. "Reading twice" is with the owner, with the lead's recommendation; build nothing for it.
10. **Handwritten-math Phase 1 (HW-DV1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

**What the owner's decision does and does not change.** It changes an order. It approves nothing new: no migration, no index, no table, no new event type, and no change to a scoring or mastery rule (rule 11). If finding 12 or DV2-2 needs one of those, stop, push what stands and write the need under "Requests for the lead" with the evidence. One commit per item, a test that fails on the base, exact counts before and after with and without a database.

## What the lead's checks found on earlier pushes

- A database suite added to `scripts/ci/db-certification-manifest.json` must also be pinned in `scripts/ci/candidate-evidence-policy.json`. The policy is the lead's file: name the suite and its case count under "Requests for the lead" and the lead adds the pin. Run this before you push; it fails until the pin is in:

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
```

- A suite that passes under the service's own runner can fail under certification, which sets no `LESSON_CHOICE_SHUFFLE`. Run a new or changed certified suite the way the certification job runs it, with no variable set by hand, on three runs in a row:

```bash
node scripts/ci/db-certification.mjs run --service learning-svc
```

- The two failures you saw in `tests/lesson-video-clips.integration.test.ts` do not happen on the lead's run (5 of 5, alone and inside the certification). The test builds video with `ffmpeg` and `libx264`, which `ci.yml` installs with `fonts-dejavu-core` before the shard that runs it. Install both, say in your report what `ffmpeg -version` prints, and run all three certification runs.

- You can run the iep-svc certification without a variable from the lead: the tool makes the `app_runtime` login. Only on a local Postgres made for tests, because the option alters a role for the whole cluster:

```bash
export AIVO_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_iep_cert
DATABASE_URL=$AIVO_TEST_DATABASE_URL pnpm --filter @aivo/db run db:migrate
node scripts/ci/db-certification.mjs provision-runtime-role --service iep-svc --disposable-cluster --env-out /tmp/iep-runtime.env
set -a; . /tmp/iep-runtime.env; set +a
node scripts/ci/db-certification.mjs run --service iep-svc --out /tmp/cert-iep
```

- A route change comes with its generated contract. Run `pnpm --filter @aivo/api-client run api:generate` in the same commit and `api:check` before the push (it needs the services built). A limit in a test or a gate is not raised to make a change pass: that is rule 4, and finding 11 has one.

## Report

Add a dated section to `report-devin-admin-dashboards.md` (D14) or `report-devin-wave2.md` (the rest): each commit, exact pass and fail counts before and after, with and without a database, what was not run, and requests for the lead. Push and stop at the end of each numbered item, and tell the owner the SHA.
