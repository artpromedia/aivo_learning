# Completion prompt for Devin (2026-12-14)

Hand this whole file to Devin.

---

Devin, state on `3bf359b2` (2026-12-14, after the lead's check of `20f1db97`, `737d0a41`, `a00a9a00` and `17471398`): **findings 51 and 53 are closed, DV2-12 is accepted with two small points owed, and the go-ahead on DV2-2 is recorded: build option C.** Nothing of yours in the second session's list blocks the pull request. The owner's order of 2026-12-14 stands: the two P0 special-education items come ahead of the rest of the dashboard work.

Where your work stands. Finding 6 is closed and D11-R7 is accepted (`8a727c70`). Your shared dashboard types are accepted (`ac14fcca`). **The built sponsor privacy rule (`b2d9a2a0`, `aba839d6`) is accepted and finding 7 is closed for the service**: billing-svc passes 654 of 654 on a real database on the lead's run, and the lead's own reader check finds no leak. What is left of that finding is the page, which is Codex's (finding 10), and reading twice, which is with the owner. Of your Option 1 routes (`5eb5c014` to `f89555c2`), the district overview part is reverted (`6f74dec6`), which closes finding 11, and the other four stay on the branch with seven notes to answer when you return to D14. **DV2-1 (`b47c5f08`) is checked on `8b15c876`: the link is accepted as built.** On the lead's run the learning-svc certification passes 1,163 of 1,163 and the iep-svc certification 263 of 263, and the code before your commit fails your new tests. Finding 12, which it left, is closed (`07a48803`), and the question about the authoring screen became the skill picker, DV2-11 and CX2-6 (`evidence/wave2-dv2-1-2026-12-14.md`).

**The order.** What blocks the pull request comes first: whatever the D15 review holds open against you (`lead-status.md`, "D15"). Then the two points on DV2-12 and the build of DV2-2. D15 has its own prompt, `one-product/prompt-devin.md`, and its place in your order is in `lead-status.md`, "D15", "Where D15 goes in each agent's order".

**The gates on `3bf359b2`: 67 of 67 audits pass, the certification manifest matches and the policy test passes 168 of 168.** On your `17471398` the policy test failed (167 of 168) until the lead pinned the new learning-svc suite. Before every push run `node scripts/run-all-audits.mjs`, `node scripts/ci/db-certification.mjs check-manifest`, `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`, and the typecheck and build of each service you touched; name each new database suite and its case count under "Requests for the lead" in the same push. Keep the `Lane: devin` trailer.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row and the "D14" section in `lead-status.md`: they hold where this file and they differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or production; give the lead any query that must run against a real environment. No new runtime dependency, no migration, no index, no table. No flag or manifest. Change no role map, route guard or service role check: your sections 7.3 and 7.4 are with the owner. Your lane, plus the extensions the lead has written down for one item at a time. One commit per work item, Conventional Commits, `Lane: devin`, a commit body that says what changed and how it was tested. Never loosen or delete a check to pass.

## The work, in order

1. **DV2-12, two small points, one commit.** The read is accepted (`17471398`): the lead ran the iep-svc route against the real learning-svc route and it answers `no_lesson_data` and then `ready` with the stored estimate. (a) For a learner whose profile is on hold or whose consent is withdrawn the route answers `unavailable` with the reason `learning_service_http_409`; a card draws that as a passing failure with "try again". Answer `not_applicable` there, with a test. (b) `reason` carries internal text to the browser (`learning_service_unconfigured`, `learning_service_http_409`): keep it to a closed list. Say in the client type that `estimate` is a probability from 0 to 1. In your report, two lines on what "independent" and "estimate" mean. Codex and Antigravity have started from your read.
2. **DV2-2: build option C of your page (`a00a9a00`).** The go-ahead is recorded under the owner's D8, D5 as amended and D9. No migration, table, index, event type or flag; if one proves necessary, stop, push what stands and say so. Seven conditions:
   1. **One source,** as your page says: a live confirmed row (`decision = 'confirmed'`, not superseded) for that learner, for a plan in force whose active version still holds that wording, or the parent's own item. Every support is one of `SUPPORT_TOKENS`.
   2. **A learner with no profile on file gets the confirmed supports.** Your page keeps them back until the first approved profile. Lessons run for such a learner today, from baseline evidence and with no required support (`services/learning-svc/src/services/support-delivery.ts:136`), and D8 says a plan's accommodations apply without an approval of the learning profile. The lookup's status stays `none_on_file`, no profile row is written, and the confirmed supports come back with it and are applied. Under `authority_withdrawn`, and for a Discovery learner whose release is not approved, no lesson is served, so nothing applies; that stays as it is. Your test 3 asserts the supports.
   3. **The tenant.** `sped_accommodation_confirmations` is under forced row security (`0495`, lines 123 to 131): with no `app.tenant_id` set, a role that does not bypass row security reads zero rows and no error. learning-svc and tutor-svc call `lookupGoverningProfile` with a plain connection and set no tenant, and learning-svc does not run as `app_runtime` (its entry in the certification manifest has no `runtimeRole`); your page says it does. So the helper sets the tenant itself for that read. The tests call the helper exactly as the routes call it, as a role that does not bypass row security, and one test shows that the same read with no tenant set returns nothing. A test that passes as the `postgres` superuser proves nothing here.
   4. **A failed read is not an empty list.** If the read of the confirmed supports fails, the lookup answers `temporarily_unavailable`, as it does today when the profile read fails. A lesson is never served as if there were no supports.
   5. **Lessons built ahead.** Reserve lessons and studio plans are keyed on the profile revision (`services/learning-svc/src/services/lesson-reserve.ts:450-458`, `:627`, `:678`) and are built with the required supports of that moment (`:1357`). Option C changes no revision, so a lesson built before a confirmation would be served after it. Either the key carries the set of confirmed supports, or a change to that set invalidates the learner's ready rows with a typed reason. Two tests: a ready row built before a confirmation is not served after it, and the same after the plan ends. The key is text, so this needs no migration; if it does, stop.
   6. **Cost.** `lookupGoverningProfile` runs more than once in a lesson request. Say in the report how many statements the lookup adds, show that the read uses `sped_accommodation_confirmations_learner_idx`, and raise no limit in any performance test (rule 4).
   7. **The notice to the parent (D8),** as your page says: a row in `parent_notifications` written the way `services/iep-svc/src/routes/content-exclusions.ts:113` writes one, when a confirmed accommodation starts to apply (a confirmation on a plan in force, or an activation with confirmed rows), once per change and not on a repeat, and none for a parent's own item.
   The eight tests of your page stand, with a test for each of conditions 2 to 5, each failing on the base. List the new database suites in the certification manifest in the same commit and name them with their case counts under "Requests for the lead". Not in this item: the screens' "applied in lessons" wording.
3. **DV2-9**, with all seven of the lead's conditions under "Notes for Wave 2 items". You may edit `packages/lesson-shell/src/types.ts` for it. Antigravity's AG2-8 waits on it.
4. **D14 Phase B, the rest of your steps.** Finding 11 is closed by your revert (`6f74dec6`): the district overview part is not built and returns here, to the finding's conditions. The seven notes on the other four routes (a to g in finding 11's write-up). Step 2's item 1.4, the new sponsor fields: each with its rule written into the proposal file and the reader test extended to it before it is built. Step 3, the view-model builders: comparison, series and direction on every figure that has them and an explicit "none" with its reason on the rest; the sponsor home's own scope and builder, taking its scope from the verified tenant and the role in the token; no learner's name in the rebuilt school and special education view models, while the flag-off view model stays exactly as it is today; fixtures for every state; at most three items for the attention strip and, where there are more, the link to the rest. Nothing for the platform home may depend on what exists only when the control plane flag is on. Codex's homes and Antigravity's step 7 wait on step 3, so say in your report when you start it.
5. **Step 6, with Codex:** the read for the plan reviews queue page and the test that each tile's count equals the rows under the same filter.
6. **The other special-education items of Wave 2:** DV2-3, DV2-4, DV2-6. For DV2-5 build only the data shape, the test that fails while the list is empty for a launch locale, and the fallback to the adult alert path: the list itself waits for the owner's decision D4.
7. **Proposals only, nothing built:** DV2-7, DV2-8, the band proposal in DV2-9 and the classic mastery proposal. Each goes to the owner under Gate B. "Reading twice" is with the owner, with the lead's recommendation; build nothing for it.
8. **Handwritten-math Phase 1 (HW-DV1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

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
