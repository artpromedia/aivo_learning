# After the Wave 2 checks: later commits, the database suites and the sponsor privacy fix (2026-12-13)

The second lead session checked the 17 Wave 2 commits on the tree at `ac94ee19` (`wave2-integration-2026-12-13.md`, findings 1 to 5). This file is the third lead session's record of what it ran on the later head, and two more findings that block a pull request to `main`. They are numbered 6 and 7 so that the two files read as one list.

- **Tree checked:** the integration branch at `76229972`, which adds Devin's `a6ad7c62`, `f9bcf25b`, `81052482`, `2e2ac32c` and `76229972` and the three Phase A deliveries to the tree the second session checked. The gate re-run after the lead's fix was on `fa633eb8`.
- **Where:** the lead's container. Node 22, pnpm 10.26.1. No Docker daemon and no helm. **Postgres 16 and Redis are installed here but stopped**, so the database suites can run: `pg_ctlcluster 16 main start`, give the `postgres` role a password, create a scratch database, `DATABASE_URL=... pnpm --filter @aivo/db run db:migrate`, and `redis-server --daemonize yes`. The earlier records say the database suites cannot run in the lead's environment; they can.

## What was run

| Check | Command | Result |
| --- | --- | --- |
| Install, package builds | `pnpm install --frozen-lockfile`; `pnpm turbo build --filter="./packages/*"` | Pass; 62 of 62 |
| `verify-static`, every `run` step from 4 to 68 except typecheck and lint | each step's own script, one by one | 61 steps: 55 pass. 5 cannot run here (1 needs Docker, 4 need helm). **1 fails** (finding 6, first part), and passes after the lead's fix: 437 of 437 |
| Web typecheck | `pnpm --filter @aivo/web exec tsc --noEmit` | Clean |
| Web unit tests | `pnpm --filter @aivo/web test` | The run finished after this file was first written. 1,320 files: 1,301 pass, 6 fail, 13 skipped. 13,843 tests: 13,689 pass, 106 fail, 48 skipped. The six files are those of finding 2 in the other file, with the same counts (96, 3, 1, 1, 4, 1: 106). Nothing else fails |
| Lesson shell, whole suite | `pnpm --filter @aivo/lesson-shell test` | 283 files, 21,961 of 21,961 |
| Design tokens, lesson media, brand | each package's `test` | 76 of 76; 79 of 79 and a clean typecheck; 86 of 86 |
| Raw colours | `node packages/design-tokens/scripts/check-raw-colours.mjs` and its test | Clean; 2 of 2 |
| Database migrations | `pnpm --filter @aivo/db run db:migrate` on an empty Postgres 16 | Applied, exit 0 |
| billing-svc, whole suite, real Postgres and Redis | `pnpm --filter @aivo/billing-svc test` | 631 of 631. Without Redis, 15 tests in `enrollment-certification-transactions.test.ts` fail on the connection; with Redis they pass |
| billing-svc typecheck | `pnpm --filter @aivo/billing-svc exec tsc --noEmit` | Clean |
| Devin's D11-R7 database test, as the service's own runner runs it | `LESSON_CHOICE_SHUFFLE=off node --test --import tsx tests/d11-exploration-evidence.test.ts` | 1 of 1 |
| The same test, as the certification job runs it | the same without `LESSON_CHOICE_SHUFFLE` | **Fails, 3 runs of 3** (finding 6, second part) |
| Sponsor privacy fix, `81052482` | an independent review, each claim reproduced by running the committed functions | **Does not hold** (finding 7) |

**Not run:** the second session's full web run at `ac94ee19` counted 13,867 tests and this one 13,843 on `76229972`; the 106 failures are the same, and the difference in the total was not traced. Not run in this session: the platform admin and mobile suites and the release-gate audits, which the second session ran at `ac94ee19` and which none of the later commits touch; the Docker and helm steps; anything in Actions, on staging or on a device.

## Finding 6. Devin's D11-R7 database test is not pinned in the release policy, and fails the way certification runs it (`f9bcf25b`)

Two parts. The first is the lead's file and is fixed. The second is Devin's.

**The pin (fixed by the lead).** `f9bcf25b` added `tests/d11-exploration-evidence.test.ts` to `scripts/ci/db-certification-manifest.json`, which is right: certification cannot then skip it. The release policy pins every learning-svc suite by name, and the test `the policy pins every required family/IEP suite` in `scripts/ci/__tests__/verify-candidate-evidence.test.mjs` fails when the manifest holds a suite the policy does not (436 of 437). The lead added `"tests/d11-exploration-evidence.test.ts": 1` to `requiredSuites` in `scripts/ci/candidate-evidence-policy.json`. A new certified suite always needs both files; the policy is the lead's, so say so in the report and the lead adds the pin.

**The test fails in the certification job (Devin).** The test serves the same lesson to two learners and asserts the two lessons are equal (`the paired sessions serve the same lesson`). Choice order is shuffled for each serve unless `LESSON_CHOICE_SHUFFLE=off` (`services/learning-svc/src/routes/lesson-shell.ts:633`). `tests/run-tests.sh` exports that setting, so `pnpm test` passes. The certification job does not go through that script: `node scripts/ci/db-certification.mjs run --service learning-svc` starts `node --test` with the job's environment (`suiteEnv`, `scripts/ci/db-certification.mjs:972`), and the learning-svc entry has no `runnerEnv`. There the two lessons differ in choice order and the assertion fails: 3 runs of 3 on real Postgres. `db-certification-learning` is a required job.

What to do: ten other learning-svc suites that depend on authored choice order start with `process.env.LESSON_CHOICE_SHUFFLE ??= "off";` (for example `tests/k12-7-evidence-pathways.integration.test.ts:77`). Do the same at the top of this file, before the service is imported. Or, better for what the test is about, compare the two lessons with choices sorted by key, so the test holds with shuffling on, which is how learners are served. Then run it once without the variable set. Do not add `runnerEnv` to the manifest for it: that would switch shuffling off for every certified suite.

## Finding 7. The sponsor privacy fix narrows the leak and does not close it (`81052482`, Devin)

### What the commit is

It changes `services/billing-svc/src/lib/sponsor-vouchers.ts` (the sponsor dashboard and the impact report with its CSV), `apps/web/src/components/admin/SponsorDashboard.tsx`, one existing test and adds `tests/sponsor-privacy-suppression.test.ts`. Before it, the dashboard showed active and dormant seat counts at any size, a failed usage read showed as zero, and the impact report withheld only a cohort of 1 to 4.

### Who is reading, and what is protected

A sponsor administrator assigns the seats and enrols learners in cohorts by identifier (`services/family-svc/src/routes/community-facilitator.ts:800-965`). They know how many learners are in each cohort and who they are. **What they must not learn is a usage figure for a group of 1 to 4 learners:** minutes, whether the learners were active, an average, an attendance rate, mastery growth, or cost for each active learner. Withholding a head count the sponsor already has protects nothing; withholding the wrong row can leave the usage figure derivable. The findings below are ordered by that.

### What holds

Checked by running the committed functions against an in-memory database that applies the same seat-holder filter as the usage query.

- The dashboard withholds active, dormant and cost for each active learner together when either active or dormant is 1 to 4; 5 and 5, 0 and N, N and 0 are shown.
- A cohort of 1 to 4 is withheld with every one of its figures. Exactly 5, and 0, are shown.
- With one or two cohorts whose members all hold seats, no sum or difference of the rows in one report isolates 1 to 4 learners: every layout by region size from 0 to 9 was tried (143 with one cohort, 9,999 with two).
- A failed usage read returns `null` and `unavailable`, in JSON and CSV, on the dashboard and in the report. Tenant, pool, contract, seat and renewal reads throw; they do not return zero.
- No route, tenant filter or role check changed. No learner identifier was added to a response.
- billing-svc: 631 of 631 on real Postgres and Redis; typecheck clean.

### What still gives a small group's usage

Every example is output of the committed code.

| # | Finding | Example |
| --- | --- | --- |
| 7a | **Three or more published rows.** The check looks at pairs of cohorts, the total less one cohort, and the total less all visible cohorts together (`sponsor-vouchers.ts:1024-1071`). A cohort that covers the leftover learners makes the last check pass | A and B of 5 each, disjoint, and a cohort "All" of 11 holding both and one more learner. Published: A 300 min, B 300 min, All 1,377 min. 1,377 less 300 less 300 is 777, **one learner's minutes**. Nested cohorts do the same: Site 14 holding Morning 6 and Afternoon 6 gives the other 2 learners' 627 minutes. Of 390,624 three-cohort layouts tried, 543 leak |
| 7b | **The cell size counts membership rows, not the learners whose usage is in the cell** (`:993-999`, `:1076-1088`). Usage is read for current seat holders only (`:944`); a cohort member need not hold a seat on the latest contract, and nothing removes membership when a seat is revoked or a contract renewed | A cohort of one seat holder with 432 minutes and four members without a current seat is published as 5 learners, 432 minutes, 20% attendance. That is one learner's exact figure. The read path is older than the commit; the new rule inherits the wrong count |
| 7c | **A failed cohort read publishes the total that is otherwise withheld** (`:1016`): every complementary check is skipped when the cohort read fails | 10 seats, North 7, South 3. A normal read withholds the total and shows North 721 min. A read where the cohort query fails shows the total, 1,045 min. South's three learners have 324 min |
| 7d | **The attendance rate gives back the active and inactive counts the dashboard withholds** (`:1088`, `:1118`, `:1138`). For up to 100 learners, active is the rate times the count, exactly. Both pages use the same 30-day window | 8 seats, 6 active: the dashboard withholds active, dormant and cost; the report on the same page shows 8 learners at 75%. A cohort of 5 with 4 active is published as 5 at 80%: one inactive learner |
| 7e | **Reading twice.** A sponsor can enrol or remove one learner and read again. No rule applied to one request can stop this | Cohort of 5 shows 300 min; after a sixth is enrolled it shows 418 min. The sixth has 118 min. Both reports pass every check |
| 7f | **The withheld total is on the dashboard.** `seats.assigned` is the count the report withholds (`:657-660`, `:764-767`) | 10 seats, North 7, South 3: the report withholds the total and shows North 7; the dashboard shows 10 assigned. Counts only, which the sponsor has anyway. The point is the design: withholding the total is not a complementary step when the reader knows it. A second cohort row has to be withheld instead, and then 7c goes away too |
| 7g | **Which of two tied cohorts is published depends on row order.** The cohort query has no `ORDER BY` (`:963-970`) and a tie withholds the second (`:1034`) | Two cohorts of 6 that share 2 learners: one order publishes the first (615 min), the other the second (639 min) |

Two "<5" cohorts beside a visible total (North 6, East and West withheld, total 14) let a reader see both are 4. That is a head count, so it is noted and not listed.

### Failed reads that still look like data

- `SponsorDashboard.tsx:99-101` (not changed by the commit): when the impact report request fails, the card is absent on first load, and after a reload the earlier figures stay on screen. Nothing says "unavailable".
- A cohort of 6 whose members hold no seat on the latest contract is returned as 6 learners, 0 minutes, 0%, state `ok` (`:1080-1088` with `:944`).
- The JSON returns `cohorts: []` on a failed cohort read, marked only by `cohortsState`.
- The three `catch` blocks (`:677-680`, `:954-956`, `:985-989`) drop the error without logging it, though the module has a logger (`:42`).

### Old and new together

- **The earlier web page against the new service** does not crash and misleads until the web is deployed: withheld and unavailable counts render as blank numbers; a row withheld for a complementary reason renders as "< 5 (suppressed)", false for a total of 10; a failed usage read still renders "0 min" and "0%", because the earlier page uses `?? 0`.
- **The new web page against the earlier service** shows what that service sends and adds nothing misleading. In a promotion the web goes first, or both in one step.
- **The CSV changed for anyone who opens it in a spreadsheet:** numeric columns can now hold the words `suppressed` or `unavailable`, and a row "Cohort breakdown unavailable" can appear.

### Tests

- The new test's five layouts are written by hand (its title says "generated") and none has more than two cohorts. None covers 7a to 7g.
- It asserts only that numbers are absent. Code that withheld everything would pass.
- Its mock ignores `where`, `orderBy` and `limit`, so no seat-holder, tenant, status or date filter is exercised; that is why 7b cannot show.
- The J1 test's assertions moved from active 4, dormant 2 and the cost to `null`, which is right under the new rule. J1 was the only test that checked those numbers through the real filters, so a wrong count from 1 to 5 now passes. It needs a second case with at least 5 active and 5 dormant that asserts the numbers.
- The dashboard test's title claims a case with 5 or more on both sides and has none. The code handles it.
- Nothing tests the routes or the web component.

### The lead's decision

1. **`81052482` stays on the branch.** With it a sponsor sees fewer figures than without it, and taking it out would show again what it hides. It is **not accepted as closing the sponsor privacy item**, and nothing in D14 may rely on it as the suppression the brief asks for (BRIEF section 4, rule 9).
2. **The rule is rebuilt as one pure function** that both the dashboard and the report call, in Devin's lane, as part of the sponsor read model in D14 Phase B. The lead accepts it when:
   - **Cells are the regions, not the rows.** Take the rows that would be published (each cohort and the total). They cut the seat-holding learners into regions: in this cohort and that one, in this one only, in none. A row set may be published only if every region that holds any learner whose usage is counted holds at least 5. Rows are withheld, in an order fixed by cohort id, until that is true. This covers 7a and any number of rows. The total is never the row withheld (7f); if nothing else works, every cohort row is withheld and the total stands.
   - **The count is of the learners whose usage is in the cell** (7b): seat holders on the contract the usage is read for. A member without a seat is not counted and is not shown as a zero.
   - **A rate or an average follows the same pair rule as the dashboard** (7d): no attendance rate where the active or the inactive learners in the cell number 1 to 4.
   - **A failed read withholds what could not be checked** (7c): if the cohort read fails, cohort rows are `unavailable`, and the total is shown only because the rule above never depends on withholding it.
   - **Reading twice** (7e) needs a decision the lead cannot make alone: for example, a cohort's figures cover only the time since its membership last changed, or cohort figures are fixed once a day and a membership change shows from the next full period. Devin proposes one in `admin-dashboards/proposal-d14-dashboard-data.md`; it goes to the owner with Gate B, because it may need a stored date.
   - **Tests that try to break it:** every layout of up to three cohorts by region size up to a small bound, nested and overlapping, asserting for each that no sum or difference of published figures equals a figure for 1 to 4 learners; a case that asserts the published numbers when nothing is withheld; the J1 case above; a route test for each failed read; a component test that a failed impact request shows "Unavailable" and a retry.
   - The three `catch` blocks log the error without learner identifiers.
3. **A contract change and an edit outside the lane, recorded and not undone.** The commit changes a response shape and the CSV, which is a contract change. It edits `SponsorDashboard.tsx`, which is Codex's file in D14 and on the lead's list of current-path files to leave alone. **Added later the same day:** both were asked for. `admin-dashboards/followup-devin-1.md`, written on the lead's authoring branch and handed to Devin by the owner, told Devin to fix the gaps before Phase B, said rule 10 allowed it and that nothing in it was on the rule 11 list, and extended Devin's lane to that page for that item only. The lead had not seen that file when this was first written. So neither is counted against the commit. The lead's reading stays: a privacy or safety fix to the current path does not wait for Phase B, and the only caller was changed in the same commit, so the page and the service agree. A further change to a sponsor response is written into the proposal file first, and the lane extension is spent (see `lead-status.md`, D14). The words the commit adds to the page are English only, as the rest of that page is today; the rebuilt sponsor home carries them in ten locales.
4. **For the owner.** The sponsor console in production today is the page before this commit: active and dormant counts at any size, and a failed read shown as zero. This commit improves that and is not on `main`. It reaches staging and production only through the lead's pull request, with the findings above still open unless the rule is rebuilt first.

## The rule as written before the build (`e6d6fa53`): the lead's check

Devin wrote the rebuilt rule and its response shape into `proposal-d14-dashboard-data.md` (section 1.4a) before building it, as asked. **Not accepted yet: one hole, and the test described there would not find it.** Nothing in 1.4a is built until the next version is in the proposal file.

**How it was checked.** `evidence/sponsor-disclosure-model.py` is a model of the rule as 1.4a words it, and of a reader who knows who is in which cohort (a sponsor does), knows the rule, and uses everything on the page together: the figures, which figures are missing, and whether a minutes figure is zero. For one layout it takes every way the learners could be active, runs the rule on each, and groups the ways that publish the same thing; the reader cannot tell those apart. It reports a leak when, in a group, a known set of learners has 1 to 4 active or 1 to 4 inactive in every way of the group. What a reader may learn about a set of 5 or more is unchanged from the rule: nobody is active, everybody is, or at least 5 are and at least 5 are not. Run it with `python3 sponsor-disclosure-model.py` for the two examples and `python3 sponsor-disclosure-model.py search` for the search (about four minutes for each rule).

**What holds.** Who is counted (7b). The row rule for counts and minutes, by regions and in id order (7a, 7f, 7g): taken alone it is sound. Failed reads (7c) and the log line. The response shape is additive, and today's page draws a withheld rate or an empty cohort as "Unavailable" (`SponsorDashboard.tsx:338-349`, `:370-381`): the wrong word, and no number.

**The hole: minutes and rates are decided apart.** A row keeps its minutes when its rate is withheld. Minutes say whether anyone in the row is active, and with the total's rate that gives back what the rate rule withheld.

| # | Layout | Published by the rule as written | What the reader works out |
| --- | --- | --- | --- |
| 1 | 12 seats. Cohort C1 has 5 learners, none active. Of the 7 in no cohort, 5 are active | C1: 5 learners, 0 minutes, rate withheld. Total: 12 learners, 5 active | Nobody in C1 is active, so the 5 active learners are among the other 7: **2 of those 7 are inactive** |
| 2 | 25 seats, five cohorts of 5, one active learner in each | Every cohort: its minutes, above zero, rate withheld. Total: 25 learners, 5 active | Five cohorts with someone active and 5 active in all: one in each. **Each cohort's minutes are one learner's minutes** |

Withholding a row's minutes with its rate is not enough either. Which rates are withheld depends on who is active, the order is fixed, and the reader can run the rule: in example 2 "every cohort withheld, 5 active in all" has one arrangement only.

**What the search found.** Layouts of two cohorts with each of the four regions holding 0, 1, 4, 5, 6 or 10 learners (1,295 layouts), and of three cohorts with regions of 0 or 5 learners and at most five regions in use (218 layouts), every way of being active in each.

| Rule | Two cohorts | Three cohorts | Example 2 |
| --- | --- | --- | --- |
| As written in 1.4a | 945 layouts leak | 182 leak | leaks |
| Minutes withheld with the rate, same loop | 5 leak | 0 | leaks |
| Every cohort's usage or none: cohort minutes and rates are all published when every region passes the pair test, and none is when one fails; the total follows its own pair test | 0 | 0 | 0 |
| The longest run of cohorts in id order whose regions all pass | 0 | 0 | 0 |

The model treats a minutes figure as zero or not zero and nothing finer. It is a model of the text, not of code, and the last two rows are small searches, not proofs.

**What the lead asks for.**

1. **One decision for a row's usage.** Minutes, the average and the rate of a row are published together or withheld together. The count stays under the row rule.
2. **A rule whose pattern of withheld rows does not give the counts back.** "Every cohort's usage or none" is the simplest that passed here and is the one the lead will accept without more argument; the total is still never withheld for a cohort's sake. Devin may propose another, with the same test.
3. **The test is the reader above, not sums and differences layer by layer.** For each layout, enumerate every number of active learners in every region, including none; call the function as a black box; group by everything the response and the CSV would show, with the states and reasons; fail as described under "How it was checked". 1.4a's three activity patterns leave out "nobody active", and its oracle checks count rows and rate rows separately, which is why it would pass both examples. Minimum coverage: the 1,295 two-cohort layouts above; every three-cohort layout with regions of 0 or 5 (255 layouts, about 5.8 million calls); the two examples by name; the seven of finding 7.
4. **Reading twice also applies to the total.** A seat assigned to a learner who already has usage in the window adds that learner's minutes to the total on the next read. The option for the owner says what a newly seated learner's usage counts from.

## Later checks (2026-12-14)

**Finding 6 is closed.** Devin's `8a727c70` adds `process.env.LESSON_CHOICE_SHUFFLE ??= "off";` to `services/learning-svc/tests/d11-exploration-evidence.test.ts`, the fix the lead named. On a freshly migrated Postgres 16, with the variable unset as in the certification job (`env -u LESSON_CHOICE_SHUFFLE node --test --import tsx tests/d11-exploration-evidence.test.ts`): 3 runs, 1 of 1 each. Before the fix the same command failed 3 runs of 3. The manifest entry for learning-svc still has no `runnerEnv`, as asked. D11-R7 is accepted.

**The second written version of the sponsor rule (`caed7657`, `d6f03030`) is accepted for building.** It is the rule "every cohort's usage or none" of the search above, with a row's minutes, average and rate decided together, and the reader test with the coverage asked for. In the model that rule publishes the total's minutes even when the total's rate is withheld, which is more than the second version publishes, and it still found no leak. The four conditions on the build are in `lead-status.md`, "D14", "Phase B is open". Finding 7 stays open until the built function passes the reader test on the lead's run. 7e (reading twice) is not closed by any rule on one read; it is with the owner.

**The shared types (`ac14fcca`) are accepted.** `pnpm --filter @aivo/admin-contracts test`: 15 files, 216 of 216. `tsc --noEmit` in the package: clean; its `tsconfig.json` includes the tests, so the two `@ts-expect-error` lines in `dashboard-view.test.ts` are checked.

**Finding 7 is closed for the service** (lead, 2026-12-14). The built rule (`b2d9a2a0`, `aba839d6`) passes the reader test on the lead's run, a second reader check of the lead's own and a comparison with the written rule. The runs are in `evidence/d14-phase-b-2026-12-14.md`, section 1. Two things are left of it: the page that draws the rule, which is finding 10 in that file (Codex), and reading twice (7e), which is with the owner.
