# Completion prompt for Devin (2026-12-14)

Hand this whole file to Devin.

---

Devin, state on `24452ed8` (2026-12-14, after the lead's check of `33bf3999`, `d1f5c33d` and `7cd95966`): **your revert of DV2-2 is exact and closes findings 47 to 50; finding 11 is closed by your earlier revert; the three gates and the manifest of finding 51 pass.** Two things block the pull request and are yours: iep-svc does not compile (the point left of finding 51), and a goal that stores an earlier skill reference can get no measurement plan and no objective (finding 53, new). The owner approved option A of your lesson-evidence proposal: it is DV2-12, below. And the lead owes you a correction on DV2-2: the owner decided in the special-needs round how a plan's accommodations reach lessons, so your page changes (item 3). The owner's order of 2026-12-14 stands: the two P0 special-education items come ahead of the rest of the dashboard work.

Where your work stands. Finding 6 is closed and D11-R7 is accepted (`8a727c70`). Your shared dashboard types are accepted (`ac14fcca`). **The built sponsor privacy rule (`b2d9a2a0`, `aba839d6`) is accepted and finding 7 is closed for the service**: billing-svc passes 654 of 654 on a real database on the lead's run, and the lead's own reader check finds no leak. What is left of that finding is the page, which is Codex's (finding 10), and reading twice, which is with the owner. Of your Option 1 routes (`5eb5c014` to `f89555c2`), the district overview part is reverted (`6f74dec6`), which closes finding 11, and the other four stay on the branch with seven notes to answer when you return to D14. **DV2-1 (`b47c5f08`) is checked on `8b15c876`: the link is accepted as built.** On the lead's run the learning-svc certification passes 1,163 of 1,163 and the iep-svc certification 263 of 263, and the code before your commit fails your new tests. Finding 12, which it left, is closed (`07a48803`), and the question about the authoring screen became the skill picker, DV2-11 and CX2-6 (`evidence/wave2-dv2-1-2026-12-14.md`).

**The order.** What blocks the pull request comes first: findings 51 and 53 below, and whatever the D15 review holds open against you (`lead-status.md`, "D15"). Then the page on DV2-2, DV2-12 and the rebuild of DV2-2. D15 has its own prompt, `one-product/prompt-devin.md`, and its place in your order is in `lead-status.md`, "D15", "Where D15 goes in each agent's order".

**The gates on `7cd95966`: 67 of 67 audits pass, and the certification manifest matches.** The audits do not typecheck a service. On the same head `tsc --noEmit` in iep-svc exits 2 and `@aivo/iep-svc#build` fails (item 1). Before every push run `node scripts/run-all-audits.mjs`, `node scripts/ci/db-certification.mjs check-manifest`, and the typecheck and build of each service you touched. Your last three commits carry the `Lane: devin` trailer; keep it.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row and the "D14" section in `lead-status.md`: they hold where this file and they differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or production; give the lead any query that must run against a real environment. No new runtime dependency, no migration, no index, no table. No flag or manifest. Change no role map, route guard or service role check: your sections 7.3 and 7.4 are with the owner. Your lane, plus the extensions the lead has written down for one item at a time. One commit per work item, Conventional Commits, `Lane: devin`, a commit body that says what changed and how it was tested. Never loosen or delete a check to pass.

## The work, in order

1. **Finding 51, the point left: iep-svc does not compile. It blocks the pull request.** `d1f5c33d` sends the audit event `IEP_SKILL_REFS_RESOLVED` from `services/iep-svc/src/routes/skills.ts:180`, and the union `IepAuditEventType` in `services/iep-svc/src/lib/audit.ts:17` does not hold it: `error TS2322`. Your tests pass because vitest does not check types; the service image is built with `tsc` and cannot be built. Add the name to the union. Add one assertion to `dv2-11-skills-and-validation.test.ts` that a resolve call leaves one audit row of that type: `emitIepAudit` catches a failed write, so nothing else would notice a missing row. The suite is pinned in the release policy as you asked (`4cbf5bce`).
2. **Finding 53, new. It blocks the pull request.** A goal that stores an earlier reference such as `aivo-core:fluency.oral` can get no measurement plan and no objective. The plan screen copies the goal's references into each new plan (`apps/web/src/components/iep-canonical/GoalMeasurementPlanBuilder.tsx:376`); your check compares a new plan and a new objective with an empty list (`services/iep-svc/src/routes/goals.ts:439` and `:297`); the service answers 400 `invalid_skill_refs`. The lead ran it on `be7b2912`: 201 for a goal with a lesson skill, 400 for a goal with the stored earlier reference, 400 for an objective that carries it. The fix: on a new measurement plan and a new objective, a reference already stored on the goal the row belongs to counts as stored and is accepted; any other unknown reference is still refused; no stored reference is rewritten. Four tests, each failing on `d1f5c33d`: plan with the goal's stored reference 201, plan with a different unknown reference 400, and the same two for an objective. In the same commit add the optional `skillRefs` to `CreateGoalObjectiveInput` (`apps/web/src/lib/api/iepCanonical.ts:587`): Codex's screen sends it with a local type today.
3. **The page on DV2-2 again, no code: `proposal-iep-accommodations-in-lessons.md`.** A correction first, and it is the lead's error as much as yours. The owner decided this on 2026-12-05 and 2026-12-06 (`docs/release/special-needs-fix/DECISIONS.md`). D8: an activated plan's accommodations reach lessons without a second approval of the learning profile, and the parent is notified. D5 as amended: a rule proposes each mapping from an accommodation's wording to a support and the case manager confirms it on the IEP screen before it changes that learner's lessons. D9: IEP, 504, MTSS and a parent's own accommodations share one pipeline. The parts exist from the unfinished task DV7: the rules (`accommodation_token_mappings`, migration `0491`, and `services/iep-svc/src/lib/accommodation-tokens.ts`), the list of unread wording (`sped_accommodation_unmapped`), and the confirmations (`sped_accommodation_confirmations`, migration `0495`, with `GET` and `PUT /api/iep/learners/:learnerId/accommodation-confirmations`). No service outside iep-svc reads the confirmations (`one-product/iep-planes.md:33`). DV2-2 is that last step. So, on the page:
   - Take out option A: a second approval is what D8 ruled out, and `revise_discovery_brain` carries seven supports only.
   - Take out section 3: the unread list and the case manager's confirmation exist, and a confirmation may name a support for wording no rule covers.
   - The one source of a support for lessons is a live confirmed row: not superseded, for that learner, for a plan in force whose active version still holds that wording, or the parent's own item. The hand-written table of `941ca3ec` does not come back.
   - Compare your option C (the one helper that reads the governing profile also reads the confirmed supports and merges them; no profile row is written) with your option B (a release function and a migration). The lead leans to C: it writes nothing, so it cannot lift a guardian's hold, create a profile, drop a column or apply events out of order, and a plan that ends takes effect at the next read.
   - For each, answer: where the read or write lives, so that every reader in learning-svc and tutor-svc gets the same answer; whether the reading service's database role can read the confirmations and the plan tables under the tenant rule as they are, or needs a grant (a migration), or reads through iep-svc (then the added wait at lesson start, and what a lesson does when iep-svc does not answer); what applies for a learner with no profile and for one under a guardian's hold; which existing notice tells the parent (D8), when, and its test; how a support's source reaches the reader, so that the screens can say "applied in lessons" and be right; and the eight tests of `evidence/wave2-dv2-2-dv2-11-2026-12-14.md` restated for the design.
   If the page shows that no migration is needed, the lead records the go-ahead from D8, D5 and D9. If it needs one, the lead takes that one question to the owner.
4. **DV2-12, new: the read behind the lesson practice card.** The owner approved option A of your `proposal-lesson-evidence-on-goals.md` on 2026-12-14. The whole item is in `handoff-devin.md`. In short: an internal read in learning-svc for one learner and a list of skill references; `GET /api/iep/goals/:goalId/lesson-context` in iep-svc with the statuses `ready`, `not_applicable`, `no_lesson_data` and `unavailable`, gated as the goal's progress read is; nothing stored, nothing counted, no migration, table, bus event or flag; seven tests; the client function in `iepCanonical.ts`. Push the read first: Codex (CX2-7) and Antigravity (AG2-10) start from it. Do it while the lead reads your page.
5. **DV2-2 again, after the lead records the go-ahead on the page,** to the eight tests, with the new database suites listed in the certification manifest in the same commit and named under "Requests for the lead" for the policy pin.
6. **DV2-9**, with all seven of the lead's conditions under "Notes for Wave 2 items". You may edit `packages/lesson-shell/src/types.ts` for it. Antigravity's AG2-8 waits on it.
7. **D14 Phase B, the rest of your steps.** Finding 11 is closed by your revert (`6f74dec6`): the district overview part is not built and returns here, to the finding's conditions. The seven notes on the other four routes (a to g in finding 11's write-up). Step 2's item 1.4, the new sponsor fields: each with its rule written into the proposal file and the reader test extended to it before it is built. Step 3, the view-model builders: comparison, series and direction on every figure that has them and an explicit "none" with its reason on the rest; the sponsor home's own scope and builder, taking its scope from the verified tenant and the role in the token; no learner's name in the rebuilt school and special education view models, while the flag-off view model stays exactly as it is today; fixtures for every state; at most three items for the attention strip and, where there are more, the link to the rest. Nothing for the platform home may depend on what exists only when the control plane flag is on. Codex's homes and Antigravity's step 7 wait on step 3, so say in your report when you start it.
8. **Step 6, with Codex:** the read for the plan reviews queue page and the test that each tile's count equals the rows under the same filter.
9. **The other special-education items of Wave 2:** DV2-3, DV2-4, DV2-6. For DV2-5 build only the data shape, the test that fails while the list is empty for a launch locale, and the fallback to the adult alert path: the list itself waits for the owner's decision D4.
10. **Proposals only, nothing built:** DV2-7, DV2-8, the band proposal in DV2-9 and the classic mastery proposal. Each goes to the owner under Gate B. "Reading twice" is with the owner, with the lead's recommendation; build nothing for it.
11. **Handwritten-math Phase 1 (HW-DV1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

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
