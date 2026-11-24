# C12 signed-in learner release matrix: execution record, 2026-11-24

**No journey was run. 0 of 672 were executed and 0 passed. This record does not recommend promotion.**

Work order C12 asks for every grade, subject and client to be run against a pinned candidate by signed-in fixture learners: 14 grades × 16 subjects × web, iOS and Android, 672 journeys. On 2026-11-24 none of the things that needs existed: no candidate environment, no installed iOS or Android client, no device or simulator, and no live model. This record states what was examined, what was run instead, why each platform could not be run, who owns each missing piece, and the commands an operator runs once they exist.

Nothing here is device evidence or learning evidence. A screenshot, a model evaluation, a service test and an API-only run are not journeys, and none is counted as one.

## 1. Result

| Platform | Journeys | Executed | Passed | Failed | Held | Unavailable | Untested |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Web | 224 | 0 | 0 | 0 | 0 | 0 | 224 |
| iOS | 224 | 0 | 0 | 0 | 0 | 0 | 224 |
| Android | 224 | 0 | 0 | 0 | 0 | 0 | 224 |
| **Total** | **672** | **0** | **0** | **0** | **0** | **0** | **672** |

- Receipts read: 0. Accepted as live evidence: 0. Rejected: 0. Passes awarded: 0.
- First attempts: 0. Retries: 0. First failures retained: 0.
- By grade, subject, input mode, access route, device class and source class: every group is 0 executed. The full tables are in [`evidence/journey-evidence.md`](c12-signed-in-learner-matrix/2026-11-24/evidence/journey-evidence.md).
- Learning measures (assessable work per eligible independent check, corrected revisions per first-cue opportunity, unaided transfer per fresh transfer opportunity, denied-input recovery, completion after mode recovery, false-negative scoring, unresolved submissions): every one is `unavailable`. Each has a zero denominator. None is 0% and none is 100%.

The committed coverage ledger (`docs/curriculum/k12-7/grade-learner-coverage.generated.json`) was not regenerated. It still records 672 untested journeys, and `--check` passes on it.

## 2. What was examined

| | |
| --- | --- |
| Candidate deployed | None |
| Candidate SHA | None. No build was deployed, so there is no candidate SHA |
| Source tree examined | `a55617884b5e0320c21a2fae8c4b5c067edd6e38` (the integration branch head), plus the change this record is committed with |
| Round | 0. No cell was run, so no cell needs a rerun after later changes |
| Live settings inspected | None. No staging, production or candidate setting could be read from here |

The manifest used for the empty run, [`candidate.no-candidate.synthetic.json`](c12-signed-in-learner-matrix/2026-11-24/candidate.no-candidate.synthetic.json), is a labelled placeholder. Its commit is the source tree above. Its candidate ID, environment and tenant reference name nothing that exists, and it has no client build. The importer treats it as synthetic and can award it nothing.

## 3. What was run here

Only this:

```bash
pnpm --filter @aivo/lesson-shell build
E=docs/release/c12-signed-in-learner-matrix/2026-11-24
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir $E/receipts --candidate $E/candidate.no-candidate.synthetic.json \
  --evidence-out $E/evidence --as-of 2026-11-24T12:00:00Z --strict
```

```text
Verified 0 receipts against 672 journeys: 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested; 0 refused as fixture or synthetic, 0 rejected.
```

Exit code 0: under `--strict` the importer fails only when a receipt is refused or rejected, and there were none to read. The gate that a promotion needs, `--require-all-clients-certified`, was not passed and would fail: 0 of 672.

```bash
node scripts/curriculum/grade-learner-coverage.mjs --check
```

```text
Verified 672 platform rows, 4428 distinct objective rows (16 shards) and 168 tutor-kind rows.
```

The tests of the tools built for this order ran against a test database and unit fixtures. They are listed in the pull request. They show that the tools work. They are not journeys and they add nothing to the table in section 1.

## 4. Why each platform could not be run

**Web.** There is no candidate to open. Separately, there is no web journey spec for the matrix. The one spec that records a receipt, `e2e/tests/learning-loop/learner-stage-v1.e2e.spec.ts`, covers one Grade 5 math cell, seeds its learner and finishes its lesson through the API, and runs against a local model double. Its receipt is labelled `fixture` and is awarded nothing. It was not run for this record, because it is not a journey against a candidate.

**iOS.** There is no candidate, no iOS build pointed at one, and no iPhone, iPad or simulator here. The Maestro flows also cannot produce a receipt today: the identifiers a receipt needs are not on screen (section 6).

**Android.** The same: no candidate, no Android build pointed at one, no device or emulator, and no way for a flow to produce a receipt.

**Generated lessons on any platform.** The candidate serves `llm_required`. learning-svc refuses to boot in that mode in staging or production without a sealed generated-lesson scorecard bound to the image. No scorecard exists and the generated-lesson evaluation has not run, so a candidate cannot start yet.

## 5. Blocked groups: owner and prerequisite

Owners are roles. The repository records no named assignment for them.

| # | Blocks | What is missing | Owner (role) | Prerequisite |
| --- | --- | --- | --- | --- |
| 1 | All 672 | An isolated candidate environment: its own namespace, database, credentials and media buckets, with fixture tenants only | Release operator, platform engineering | `docs/runbooks/generated-lesson-pilot.md` sections 3 and 4 |
| 2 | All 672 | A sealed generated-lesson scorecard for the candidate image | AI platform owner, release operator | The generated-lesson evaluation run on permitted model traffic. Not run |
| 3 | All 672 | A candidate image built from a commit that contains this change, deployed with its own `AIVO_LESSON_CANDIDATE_ID` | Release operator | Row 1. Lessons served by an older build record no build commit, and the exporter refuses them |
| 4 | All 672 | The candidate manifest, with the candidate's database reference | Release operator | Rows 1 and 3. Section 7, steps 1 and 2 |
| 5 | All 672 | Nonidentifying fixture learners: one per grade, Pre-K to 12, enrolled for all 16 subjects, with enrolled electives for the course-specific cells, plus a second learner for the account-switch case | QA fixtures owner | Row 1. Credentials kept in the E2E secret store, never in the repository |
| 6 | All 672 | A read-only database role for the exporter, and the export signing key (`AIVO_JOURNEY_EVIDENCE_HMAC_KEY`) held by the export job | Platform engineering, security | Row 1 |
| 7 | Web, 224 | The candidate's web URL and a web journey spec that walks each cell through the UI and records a `live_candidate` receipt | Web QA | Rows 1 and 5. `e2e/utils/journey-receipt.ts` is the recorder |
| 8 | iOS, 224 and Android, 224 | Installable client builds that point at the candidate | Mobile release engineering | Row 1. An EAS profile for the candidate's API URL |
| 9 | iOS, 224 and Android, 224 | Devices: at least one physical device and one simulator or emulator per platform, with the Maestro runner | Device QA | Row 8 |
| 10 | iOS, 224 and Android, 224 | Receipt recording in the mobile flows | Front-end developer for the client change, native QA for the flows | An evidence surface in the app, then the flow hand-off. `docs/curriculum/k12-7/journey-evidence.md`, "iOS and Android: the wiring that is needed" |
| 11 | Possibly every completed cell | Objective identifiers that agree (section 6, finding 1) | Backend owner with the curriculum owner | A decision on which identifier the completion records, or a reviewed mapping |
| 12 | Accessibility paths in every platform | AAC, switch, partner-assisted and eye-gaze input run for real; screen reader and switch control on devices | Accessibility owner, device QA | Rows 1, 8 and 9, and the assistive hardware and OS settings |
| 13 | Named cases | A denied capture, an offline resume, and a switch between two fixture learners, each on each client | Device QA | Rows 1, 5, 8 and 9 |
| 14 | Grade 7 science | The bridge (a Grade 5 prerequisite taught, then the Grade 7 target), a delayed review, and the return to the next lesson, on each client | Device QA with learning-science review | Rows 1 and 5. A delayed review needs real elapsed time or a clock the candidate lets QA move; neither was checked |
| 15 | Learning measures | Review of the observations the receipts carry | Learning-science reviewer | Executed journeys. None exist |

Row 14 refers to `docs/release/2026-11-19-grade-teaching-runtime-qualification-ledger.md` lines 174 to 179. That table lists, per grade, what the executed service flows do not cover: for Grade 7, the delayed review; for Kindergarten, Grade 1 and Grade 3, the delayed review and the next lesson; for Grades 2, 6 and 8 to 12, everything. Those flows are service responses over synthetic rows. None was a journey on a device, and none of those gaps was closed here. The Grade 7 service suite still passes on this tree (4 of 4), which says the service behaves as before and nothing about a learner on a client.

## 6. What building the exporter showed

These were found in a test database while building and testing the server-evidence exporter. They are findings about the tools and the data, not journey results.

1. **The completion's objective identifier is not the ledger's.** An authored Grade 3 math lesson, started through the lesson-shell prepare route and completed, recorded the objective `3.NF.A.1`. The ledger's `math:3` pool holds `u.math.ccss.3-nf-a-1`. The verifier rejects a receipt whose objective is outside its cell's pool (`objective_not_in_cell_pool`), so a live receipt for that lesson could not pass as things stand. It was not observed whether a generated lesson started from Today records the ledger's identifier. Until this is settled, a cell may be unable to pass for a reason that has nothing to do with the learner's experience. Owner: row 11.
2. **A lesson's skill code can be a display label.** One authored lesson stored `3.NF.A.2 — Fractions on a number line` as its skill code. The exporter exports identifiers only, so it does not use that value as an objective.
3. **The environment name in a manifest is not the process environment.** The runbook names the candidate environment after its namespace. The serving receipt records `ENV` or `NODE_ENV`, which is `staging` for a candidate deployed from the staging values. The exporter does not compare them. It binds a session to a candidate by the candidate label, the build commit, the tenant, the serving flags and the database.
4. **The serving receipt did not record the build.** It now records the image's commit (`scope.buildCommit`), so the exporter can refuse a session that another build served. Sessions served before that change carry no commit and are refused.
5. **The mobile app shows none of the identifiers a receipt needs.** Attempt keys are minted inside the app, and the completion ID is not on the ceremony screen. A Maestro flow cannot record a receipt until the app exposes them.

## 7. Commands for an operator, once the prerequisites exist

```bash
# 0. Deploy the candidate (docs/runbooks/generated-lesson-pilot.md, sections 3 and 4).

# 1. Name the candidate's database. Run once, against the candidate's database.
export AIVO_JOURNEY_EVIDENCE_DATABASE_URL=postgres://<read-only role>@<candidate database>
node scripts/release/journey-server-evidence-export.mjs --print-database-ref

# 2. Write the candidate manifest.
R=docs/release/c12-signed-in-learner-matrix/<YYYY-MM-DD>
node scripts/release/generated-lesson-candidate.mjs \
  --candidate-id <candidate-id> --commit <40-hex commit of the deployed build> \
  --environment <candidate-namespace> --tenant-id <fixture tenant ID> \
  --database-ref <reference from step 1> \
  --web-build "<label>" --ios-build "<label>" --android-build "<label>" \
  --not-before <YYYY-MM-DDTHH:MM:SSZ, after the rollout finished> \
  --out $R/candidate.json

# 3. Run the journeys as the fixture learners, through each client's ordinary entry point.
#    Write one aivo.client-journey-receipt/2 per attempt into $R/receipts/<platform>/.
#    Web: no matrix spec exists yet (section 5, row 7).
#    iOS and Android: the flows cannot record a receipt yet (section 5, row 10).
#    Keep the first failing receipt of a cell; a rerun is a new receipt with attempt.retestOf set.

# 4. Export what the server recorded for those learners.
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=<held by the export job>
node scripts/release/journey-server-evidence-export.mjs \
  --candidate $R/candidate.json --tenant-id <fixture tenant ID> \
  --learners-file <fixture learner IDs, one per line> \
  --out $R/server-evidence.json

# 5. Verify. --strict fails on any refused or rejected receipt.
pnpm --filter @aivo/lesson-shell build
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir $R/receipts --candidate $R/candidate.json \
  --server-evidence $R/server-evidence.json --evidence-out $R/evidence --strict

# 6. For a promotion decision on one consistent candidate: all 224 cells on each client.
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir $R/receipts --candidate $R/candidate.json \
  --server-evidence $R/server-evidence.json --evidence-out $R/evidence \
  --strict --require-all-clients-certified

# 7. Objective-level view of the same receipts. This rewrites the committed
#    docs/curriculum/k12-7/objective-delivery-validation files with the witnessed counts.
#    Commit that change only together with the round's record.
node scripts/curriculum/objective-delivery-validation.mjs \
  --receipts-dir $R/receipts --candidate $R/candidate.json --server-evidence $R/server-evidence.json
```

Then write a dated record like this one beside the evidence: the candidate SHA, each client's build, device, OS and whether it was physical, the totals with first attempts and retries apart, every blocked row with its owner, and the recommendation.

Rules for the run:

- A receipt, the manifest and the export carry identifiers, versions, modes and counts. They carry no learner work and no raw tenant or learner ID, so they can be committed under `$R`. Screenshots and traces of fixture learners belong in the CI artifact store, linked from each receipt's `evidenceLink`.
- A cell that is held, unavailable or blocked is recorded as that, with its stage and reason. A blocked attempt has no completion ID. None is made up, and no lesson is completed through the API to turn a row green.
- A pass on a simulator is counted as a pass and reported under its device class. Whether it is enough for release is the release owner's decision.
- After a feature change lands, rerun the cells it affects on the new commit. A manifest names one commit, so a promotion decision uses receipts from one candidate.

## 8. Release recommendation

**Do not promote.** No journey was executed on any client, so there is no evidence that a signed-in learner can start, work through and finish a lesson in any of the 672 cells, and no evidence about learning at all. Zero passes is not a finding against the product either: nothing failed, because nothing ran.

The recommendation changes only when the importer, run as in section 7 on one candidate, reports verified passes. Until rows 1 to 10 of section 5 are closed, the matrix cannot be started, and finding 1 of section 6 should be settled before the first round so that cells are not rejected over an identifier.

## 9. Files

| File | What it is |
| --- | --- |
| [`c12-signed-in-learner-matrix/2026-11-24/candidate.no-candidate.synthetic.json`](c12-signed-in-learner-matrix/2026-11-24/candidate.no-candidate.synthetic.json) | The labelled placeholder manifest |
| [`c12-signed-in-learner-matrix/2026-11-24/receipts/`](c12-signed-in-learner-matrix/2026-11-24/receipts/README.md) | The live receipts. There are none |
| [`c12-signed-in-learner-matrix/2026-11-24/evidence/journey-evidence.md`](c12-signed-in-learner-matrix/2026-11-24/evidence/journey-evidence.md) | The importer's report, as written |
| `c12-signed-in-learner-matrix/2026-11-24/evidence/journey-evidence.json` | The same report as data: 672 cells, each `untested`, each with no attempt |
| `scripts/release/journey-server-evidence-export.mjs` | The server-evidence exporter |
| `docs/curriculum/k12-7/journey-evidence.md` | How receipts, the manifest and the export are checked |
