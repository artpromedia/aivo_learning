# Onboarding and discovery release certification

This is the readable view of `docs/release/onboarding-discovery-certification.json`,
the role x entry x platform x policy x checkpoint ledger for briefs 02, 03 and 04.
The JSON file is the record. `pnpm onboarding-discovery:certification` checks it and
exits nonzero while any path is open; `pnpm onboarding-discovery:certification:structure`
checks only that the ledger is internally consistent.

**Release verdict: open.** 28 of 36 paths are certified. 8 are open, and each open path names its blocker, owner and recovery below.

## Candidate

| | |
| --- | --- |
| Candidate commit | `2785adaa9c15123e8b61ee65e84943afe67e6e36` |
| Service schema | `0394_baseline_finalization_state` (395 journal entries applied to a fresh database) |
| Web BFF schema | `0074_assessment_actor_scope_outbox_snapshot` |
| Pre-change baseline | `347925ee848cea1ec4c08cb00bfc01d7e74eded9`, schema `0393_studio_practice_review_kinds`: assessment-svc certification 333 executed, 333 passed, 0 failed, 0 skipped, 48 required suites |
| Commits per lane | Each lane records the commit it ran at. The web lanes and the web DB certification ran at the candidate commit above, after the school proctoring branch was merged. The browser lane ran there too and was run again later, at the commit its row records (see the end of this note). The native unit lanes, the family-svc certification, the invitation suites and the readiness and golden-journey end-to-end lanes ran at 87eb438501cd98e767833181089e70e1931b3914, the commit before it: the candidate differs from that commit by one import on a web page (`apps/web/src/app/parent/learners/[learnerId]/readiness/page.tsx`), which none of those lanes builds or imports. The assessment DB certification ran at 88733a65189bd7cc81dff764b615c98cffcae737: no file under `services/assessment-svc` or `packages/db`, and no package assessment-svc depends on, changed between that commit and the candidate. The 0394 migration test ran at 39ee40b96b8b50ca0ca4626286e83e84eab44751; `packages/db` is byte-identical since then. The commits after the candidate do not change the onboarding, Discovery or school proctoring code these lanes cover. They change: documentation and this ledger; 23 translated strings in five message catalogs (one word each: the term-consistency gate requires one rendering of "learner" per language); generated route inventory documents and the i18n coverage matrix; the journey inventory's persona table; RunPod scripts and their tests under `infra/` and `ml/`, from another branch; and the investor case study branch (`feat/case-study-iep-ell-spotlight`), which adds three web routes (`/case-study`, `/console/pilot-monitor`, `/investor-teaser`), two packages (`@aivo/case-study-kit`, `@aivo/analytics-case-study`), its own browser tests, one rewrite and one transpiled package in `next.config.mjs`, and one content path in the web Tailwind config; and the planning inputs of the mobile device suite (the measured timing baseline under `apps/mobile/scripts`, the planner's run-lease constant and `leases.ttlMinutes` in `e2e/fixtures/required-state.yaml`), which no lane in this ledger reads; the Playwright project list of the API lane (the investor case study browser suite is excluded from it); and a fix to the parent notifications inbox (`apps/web/src/components/parent/views/NotificationsView.tsx`, with its unit tests and its staging journey), a file no lane in this ledger runs. Because that branch changes how the web app is built, the browser lane was re-run with a full production build after it was merged, at bf6ca525. A later commit, c0ff7cfd, changes the build again (each bundle is compiled in its own worker process, `experimental.webpackBuildWorker` in `apps/web/next.config.mjs`), so the browser lane was run once more on a build made that way; that is the commit its row records. The other web lanes were not re-run: the branch adds routes and packages of its own and changes no file they test. A second case study branch (`feat/investor-case-study-parent-testimonials`) was merged after that run. It changes 18 files, all inside those three routes, those two packages and that branch's browser suite, and it changes no build configuration, lockfile or shared component, so no lane in this ledger was re-run for it. After that, the web builds of the real-infra and E2E workflows were changed to run without webpack's on-disk cache (`NEXT_BUILD_CACHE=off`, read in `apps/web/next.config.mjs`) and under a 5 GB heap ceiling; a build that does not set the variable is unchanged. The cache does not change what is built: a cache-on and a cache-off build of the same tree differ from each other as two cache-off builds do (839 of 879 browser chunks byte-identical in either comparison). The browser lane was not re-run locally for this change. The same twelve journeys ran on a cache-off production build in the `discovery-ui` job of E2E run 43369818398 at 27785fcc and passed. |
| Environment | Cloud container, Linux, Node with tsx, PostgreSQL 16.15 on a disposable local cluster, Chromium through Playwright, the mobile app's dependencies installed with npm ci for its unit tests. No hardware virtualization, so no usable Android emulator (measured below); no iOS simulator (Linux); no device, staging access or mail inbox. |

All identities, learners, families and schools in every lane are synthetic and are
created by the lane in a disposable PostgreSQL cluster. No lane read or wrote a
real learner record, a pilot account or a staging account.

## Merged client branch

The client branch `devin/1794428207-onboarding-discovery-ui` (4 commits, 36 files) is merged. It shares the base commit with the backend work and touched no file the backend work had touched, so the merge was textual only.

After the merge the clients were changed to read the new contracts:

- both runners treat a refused run write as a state: a consent refusal on an answer, a skip or a finalize opens the consent step for an adult and the neutral waiting screen for a learner session; a finished run is finalized; a concurrent write re-reads the run. Answers carry an operation id;
- a learner session is no longer shown the guardian's consent form;
- the family setup home shows each child's canonical stage from the roster;
- the accept page names a role mismatch and takes an accepted contributor to their own task (Start, Resume or View submission from the server's task state);
- the BFF proxy now allows the canonical reads (state, finalization, waiting, next action). Without that no browser or native client could reach them.

A later change closed the next-action detail (path WEB-08) on screens that already existed. No new screen was needed:

- the instrument's submitted panel already showed a contributor whether their submission was syncing or synced. The browser journey written for it holds the canonical store and found a defect: a teacher whose required submission was still syncing was told "Discovery doesn't wait for it". A requirement addressed to a whole role belongs to no member until a submission is confirmed, so the contributor's readiness has no row for it. The receipt (web and native) now reads the adult's own obligations from `GET /next-action` beside readiness, and says the status is unavailable when it cannot tell. The journey sees "syncing" and no claim that the input counted, lifts the hold, and sees the same submission counted once without a resubmit;
- the setup home's checklist compared requirement rows against `<role>_report` names, which the backend never sends (it sends `<role>_assessment`). On real data the parent's own instrument was listed twice and never recognised as theirs. Rows are now read in the backend's vocabulary, the signed-in adult's own row comes from `GET /next-action`, another adult's requirement offers no Start, and each required document is its own row named by its type;
- the web runner showed one generic error for every finalize refusal. It now names the reason as the native runner already did (a required input that went missing, an unresolvable grade, an unavailable service, a transaction failure), sends a learner session to the waiting screen, and offers Retry only where a retry can help.

The branch `feat/discovery-school-proctoring` is merged (the school proctoring UI plus 16 other commits from its integration line: iep-svc, learning-svc, the tutor evaluation, lesson-shell, pedagogy, RunPod control and CI gates). It adds:

- a per-learner district control on the district learner page, a read-only copy for school staff, and one read-only line for a parent when proctoring is permitted;
- a staff entry on the teacher's roster and learner page and on the school admin's learner page, in five states (start, resume, not permitted, waiting on the family, and no entry at all when the learner is out of scope);
- the proctored run at `/discovery/:learnerId`: a banner that names the facilitator and the learner for the whole run, calm stops for a withdrawn policy, a withdrawn consent and a lost connection, and a plain receipt at the end with no profile, levels or scores.

Three files conflicted, all in the web client, because both branches had taught the runner about refused writes. They were resolved so both behaviours are kept: one relabel function and one operation id per serving; a consent refusal opens the form for a parent, the waiting screen for a learner and the proctor's own stop for school staff; the typed finalize card stays for parents. While merging I found that `data-testid="baseline-error"` had been on the wrong card, so a journey's "no error card" check could not see the generic error card; it is on the right card now.

One release gate failed on the merged tree, and fails on the source branch itself: the surface-contract gate reported the parent readiness page's `api.getBaselineRequirements(...)` call as a call with no export, because the gate does not follow the API index's star re-exports. The page now imports the function from its own module, as the district card does, and the web BFF regression passes again.

Two CI jobs failed on `main` after the merge, both from the merged branch's files, and both are fixed: the term-consistency check (23 school proctoring strings in Spanish, French, Portuguese, Chinese and Korean used an avoided word for "learner") and the journey inventory gate (the new `/discovery/:learnerId` route had no persona mapping, and three generated inventory documents were stale). I had not run those two jobs locally before the merge reached `main`; the full release gate and every step of the static verification job were run locally afterwards.

## Proof classes

- `source`: read in the code, not executed
- `unit`: executed in-process (includes the web BFF on PGlite)
- `real_service_api`: real service processes or route handlers against a PostgreSQL server
- `browser`: production web build driven in a browser against real services
- `device`: an iOS or Android build driven on a simulator, emulator or device
- `staging`: the deployed candidate environment with sanctioned disposable accounts

A path is certified only by lanes of the class its platform needs: `api` needs
`real_service_api`, `web` needs `browser`, `android` and `ios` need `device`,
`staging` needs `staging`. A lower class is listed as supporting evidence and
does not close the path.

## Lanes

Counts are executed / passed / failed / skipped.

| Lane | Proof class | Counts | Floor | Covers |
| --- | --- | --- | --- | --- |
| `assessment-db-certification` | real_service_api | 366 / 366 / 0 / 0 | 332 | assessment-svc routes and workers against PostgreSQL: run state machine, operation replay, consent gate, run capabilities, readiness, projection, next action, finalizer, reconciliation worker (51 required suites) |
| `baseline-readiness-e2e` | real_service_api | 20 / 20 / 0 / 0 | 20 | assessment-svc, family-svc, brain-svc and comms stand-in over HTTP against PostgreSQL: 20 readiness scenarios |
| `family-golden-journey-e2e` | real_service_api | 6 / 6 / 0 / 0 | 6 | second parent invitation through to a recommendation-pinned lesson, idempotent finalize, superseded revision refusal |
| `family-invitation-suites` | real_service_api | 45 / 45 / 0 / 0 | 45 | family-svc invitation routes against PostgreSQL: seating eligibility, role-verified accept, single-use token, expiry, decline, truthful email delivery, outbox mirror |
| `family-db-certification` | real_service_api | 699 / 699 / 0 / 0 |  | every required family-svc DB suite (111) under the runtime role |
| `service-migration-0394` | real_service_api | 8 / 8 / 0 / 0 | 8 | 0394 forward mapping of legacy rows, DB-enforced vocabularies, consent gate lock, down file, forward again |
| `discovery-ui-browser` | browser | 12 / 12 / 0 / 0 | 12 | production web build in Chromium against real services and PostgreSQL: the four FD-2 journeys, consent withdrawn mid-run, a finalize that never arrived, the family setup home with each child's stage, an invitation refused for the wrong account role then accepted into its task, a finalize blocked by a required input that went missing, the setup home's rows for each adult and each required document, a contributor's submission shown as syncing and then counted, and a school-proctored run that starts only while the district permits it and stops calmly when it is withdrawn |
| `web-db-certification` | real_service_api | 27 / 27 / 0 / 0 | 27 | the web app's own journal on a PostgreSQL server, with independent connections: consent decisions under concurrent grants and withdrawals, one version and one snapshot from concurrent submits, exactly-once delivery by two workers, an acknowledgement that clears only its own version; plus the existing safety and event suites (8 required suites) |
| `web-bff-consent-and-instrument` | unit | 78 / 78 / 0 / 0 |  | BFF consent decision authority, receipts, supersession and withdrawal; actor-scoped drafts; outbox snapshot and version-exact acknowledgement; task state, sync state and the roster setup stage (OD-2); 0073 and 0074 up and down. Runs the real route services on PGlite (in-process PostgreSQL), not a PostgreSQL server |
| `web-bff-regression` | unit (regression only) | 2213 / 2213 / 0 / 30 |  | every BFF server, API and service suite on PGlite; the skipped cases are the PostgreSQL-gated suites, which need a server URL and run in web-db-certification or its CI leg |
| `web-client-setup-home` | unit | 209 / 209 / 0 / 0 |  | the web client: setup home roster and stage, the setup checklist's rows (the backend's evidence vocabulary, the signed-in adult's own row, one row per required document), the contributor receipt (a role-wide requirement is read from the adult's own obligations, never guessed), typed run-write and finalize refusals, the accept page's role mismatch and task, the proxy allowlist for the canonical reads, and school proctoring (the district control keeps the district's own rows on a write, the staff entry's states, and the proctored runner's calm stops) (jsdom, no services) |
| `web-client-regression` | unit (regression only) | 1194 / 1194 / 0 / 0 |  | the web client's API layer, onboarding and readiness models, journey and invitation components and message catalogues |
| `mobile-unit-discovery-outcomes` | unit | 50 / 50 / 0 / 0 |  | the native runner: typed Discovery outcomes, resume to the exact learner, consent order, finalize gate, and refusals that are states (consent mid-run, awaiting finalization, state conflict, operation id); node:test and jest with mocked API, no device |
| `mobile-component-regression` | unit (regression only) | 3554 / 3554 / 0 / 0 |  | every native component and screen suite (jest, mocked API, no device) |
| `mobile-fd2-android` | device | not run |  | the three FD-2 native journeys on an Android build |
| `mobile-fd2-ios` | device | not run |  | the three FD-2 native journeys on an iOS build |
| `staging-journey` | staging | not run |  | the full journey on the candidate environment with its real feature values, real email delivery and real identity provider |

Exact commands:

- `assessment-db-certification`

  ```bash
  DATABASE_URL=<scratch> node scripts/ci/db-certification.mjs run --service assessment-svc --out <dir>
  ```

  53 required suites; schema 0394_baseline_finalization_state (395 applied); PostgreSQL 16.15; attestation verdict PASS.

- `baseline-readiness-e2e`

  ```bash
  pnpm e2e:baseline-readiness
  ```

- `family-golden-journey-e2e`

  ```bash
  pnpm e2e:golden-journey
  ```

- `family-invitation-suites`

  ```bash
  cd services/family-svc && DATABASE_URL=<scratch> npx tsx --test test/invite-eligibility-and-delivery.test.ts test/collaboration.test.ts test/teacher-parent-invite.test.ts test/full-chain-invite-flows.test.ts test/co-parent-invite-lifecycle.test.ts test/co-parent-membership.test.ts test/relationship-outbox-mirror.test.ts test/caregiver-invite-idor.test.ts test/access-invitation-accept-atomicity.test.ts
  ```

- `family-db-certification`

  ```bash
  DATABASE_URL=<scratch> node scripts/ci/db-certification.mjs provision-runtime-role --service family-svc --disposable-cluster --env-out <file> && . <file> && node scripts/ci/db-certification.mjs run --service family-svc --out <dir>
  ```

  111 required suites; schema 0394_baseline_finalization_state (395 applied); PostgreSQL 16.15; attestation verdict PASS.

- `service-migration-0394`

  ```bash
  cd packages/db && DATABASE_URL=<scratch, migrated> npx vitest run src/__tests__/baseline-finalization-state-migration.db.test.ts
  ```

  Test files: 1 passed (1).

- `discovery-ui-browser`

  ```bash
  NODE_OPTIONS=--max-old-space-size=10240 pnpm e2e:discovery-ui
  ```

  Ran with a full production build from a cold cache at c0ff7cfd, the commit that makes the web build compile each bundle in its own worker process: the twelve journeys pass on that build. It also ran at bf6ca525, after the investor case study branch was merged and its screens were moved onto the design tokens. The syncing journey holds the canonical store with a database trigger so the delivery fails for real, then waits for the web app's own worker to retry it (about 40 seconds). The school proctoring journey changes the policy with the same PUT the district control makes, using a district admin token.

- `web-db-certification`

  ```bash
  DATABASE_URL=<scratch web database> node scripts/ci/db-certification.mjs migrate --service web && node scripts/ci/db-certification.mjs run --service web --out <dir>
  ```

  8 required suites; schema 0074_assessment_actor_scope_outbox_snapshot (75 applied); PostgreSQL 16.15; attestation verdict PASS.

- `web-bff-consent-and-instrument`

  ```bash
  cd apps/web && npx vitest run src/server/__tests__/consent-decision-authority.test.ts src/server/__tests__/consent-ledger.test.ts src/server/__tests__/consent-ordering.test.ts src/server/__tests__/consent-third-party-ai.test.ts src/server/__tests__/assessment-submission-version.test.ts src/server/__tests__/assessment-submit-outbox.test.ts src/server/__tests__/assessment-store.test.ts src/server/__tests__/route.test.ts src/server/db/__tests__/consent-and-assessment-scope-migrations.test.ts
  ```

  Test files: 9 passed (9).

- `web-bff-regression`

  ```bash
  cd apps/web && npx vitest run src/server src/app/api src/lib/services
  ```

  Test files: 283 passed | 9 skipped (292).

- `web-client-setup-home`

  ```bash
  cd apps/web && npx vitest run src/lib/onboarding/setup-roster.test.ts src/components/journey/SetupHomeStation.test.tsx src/lib/api/__tests__/support-roster.test.ts src/lib/api/__tests__/baseline-run-write-failures.test.ts src/components/invite/AcceptInviteClient.test.tsx src/server/__tests__/bff-allowlist.test.ts src/lib/journey/setup-checklist.test.ts src/lib/api/__tests__/baseline-finalize-failure.test.ts src/lib/readiness/model.test.ts src/components/assessment/__tests__/fd1-discovery-next-steps.test.tsx src/lib/api/__tests__/school-proctoring.test.ts src/components/admin/school-proctoring/__tests__/DistrictSchoolProctoringCard.test.tsx src/components/discovery/__tests__/StaffDiscoveryEntryCard.test.tsx src/app/onboarding/baseline-adaptive/__tests__/school-proctor-runner.test.tsx
  ```

  Test files: 14 passed (14).

- `web-client-regression`

  ```bash
  cd apps/web && npx vitest run src/lib/onboarding src/lib/api src/lib/readiness src/lib/journey src/components/journey src/components/invite src/components/assessment src/components/admin/school-proctoring src/components/discovery src/app/onboarding src/i18n
  ```

  Test files: 111 passed (111).

- `mobile-unit-discovery-outcomes`

  ```bash
  cd apps/mobile && npm ci --ignore-scripts && node --experimental-strip-types --test src/__tests__/activation-resume-learner.test.ts src/__tests__/baseline-outcome.test.ts && npx jest --config jest.config.cjs src/__tests__/components/assessment-submit-gate.test.tsx src/__tests__/components/baseline-consent-order.test.tsx src/__tests__/components/baseline-discovery-sections.test.tsx src/__tests__/components/baseline-finalize-gate.test.tsx src/__tests__/components/baseline-run-write-refusals.test.tsx
  ```

  node:test 6 passed; jest 44 passed.

- `mobile-component-regression`

  ```bash
  cd apps/mobile && npm ci --ignore-scripts && npx jest --config jest.config.cjs
  ```

  Test suites: 287 passed, 287 total.

- `mobile-fd2-android`

  ```bash
  maestro test apps/mobile/.maestro/flows/fd2-*.yaml -e MAESTRO_FD2_* (Mobile E2E workflow, Android lane)
  ```

- `mobile-fd2-ios`

  ```bash
  maestro test apps/mobile/.maestro/flows/fd2-*.yaml -e MAESTRO_FD2_* (Mobile E2E workflow, iOS lane)
  ```

- `staging-journey`

  ```bash
  Staging E2E workflow against the deployed candidate with sanctioned disposable accounts and the verified test inbox
  ```

Lanes that did not run:

- `mobile-fd2-android`. Blocker: The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned and the candidate is not deployed to staging. This environment cannot stand in for a device: it has no hardware virtualization, an Android emulator in software mode took 16 seconds for one key event, and the Maestro CLI could not be downloaded. The flows are still under pending-fixture/. Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner. Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here. The full prompt is docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md.
- `mobile-fd2-ios`. Blocker: Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging. An iOS simulator needs macOS; this environment is Linux. Owner: staging fixture owner and the mobile E2E owner. Recovery: Same as mobile-fd2-android, on the iOS lane (docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).
- `staging-journey`. Blocker: The candidate is not deployed to staging and this session holds no sanctioned staging accounts or test inbox. Owner: release owner. Recovery: Deploy the candidate, run the staging lane with disposable synthetic accounts, record build id, commit and counts here (step 5 of docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).

## Pinned baselines

| Pinned lane | Floor | Result at the candidate |
| --- | --- | --- |
| `e2e:baseline-readiness` | 20 | 20 / 20 / 0 / 0 |
| `e2e:discovery-ui` | 12 | 12 / 12 / 0 / 0 |
| family golden journey | 6 | 6 / 6 / 0 / 0 |
| assessment DB certification | 332 | 366 / 366 / 0 / 0 |

Documented changes to the assessment DB certification coverage (333 cases in 48 suites before, 366 cases in 53 suites now):

- five new suites: `test/baseline-finalization-state.test.ts` (10), `test/baseline-run-authority.test.ts` (8), `test/onboarding-run-projection.test.ts` (5), `test/adult-instrument-staff-scope.test.ts` (3), `test/discovery-state-and-roster-stage.test.ts` (5);
- `test/baseline-one-in-progress.test.ts` went from 10 to 12 cases. Two cases pinned behaviour the briefs remove (a run with nothing left to serve was abandoned and replaced by a fresh run) and were replaced by four: such a run now awaits finalization and is the session `/start` returns; a run an older image marked completed is mapped to awaiting finalization; a run whose pinned pool no longer verifies is still abandoned;
- one case in `test/care-team-profile-authorization.test.ts` was rewritten: it asserted that a live teacher could drive a baseline; it now asserts that no professional can, revoked or live, and that the learner and a guardian seat can;
- `test/baseline-measurement-persistence.test.ts`, `test/onboarding-projection.test.ts` and `test/baseline-requirements-api.test.ts` keep their case names. Their assertions follow the new state (`awaiting_finalization` after the last answer, projection 1.1) and the requirements fixture enrolls the learner at a campus, because district authority now follows enrollment;
- outside the DB certification, three mock-database cases in `test/teacher-assessment.test.ts` and `test/therapist-assessment.test.ts` asserted that district or SPED staff of the learner's tenant could submit an instrument. They now assert the refusal; the accepted path (campus scope) is in the new real-database suite;
- readiness scenario S11 enrolls its learner at a campus for the same reason. No scenario was removed, skipped or weakened.

Other coverage added after the first ledger: the web DB certification grew from 6 to 8 suites (18 to 27 cases) with the two server-backed consent and instrument suites; the browser lane grew from 4 to 12 journeys and its floor is raised to 12.

## Paths

| Path | Role | Entry | Platform | Policy | Checkpoints | Lanes | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-01 | learner | own_session_start_and_resume | api | guardian_consent_effective | discovery_start, respond, lost_response_replay, last_answer_awaiting_finalization, resume_exact_run, finalize, receipt | `assessment-db-certification` | certified |
| API-02 | primary_parent | family_onboarding | api | family_default_no_required_contributors | guardian_consent, parent_instrument, readiness, discovery_start, finalize, profile_readback, guardian_review, first_lesson | `baseline-readiness-e2e`, `family-golden-journey-e2e`, `assessment-db-certification` | certified |
| API-03 | co_parent | emailed_invitation | api | premium_plan_second_guardian | invite, seating_eligibility, role_verified_accept, seat_and_membership, duplicate_invite_idempotent | `family-invitation-suites`, `family-golden-journey-e2e` | certified |
| API-04 | teacher | emailed_invitation | api | required_teacher_member_specific_and_role_any | invite, role_verified_accept, instrument_submit, requirement_counted, run_write_denied, decline_parks_readiness, revocation_blocks | `family-invitation-suites`, `baseline-readiness-e2e`, `assessment-db-certification` | certified |
| API-05 | therapist | emailed_invitation | api | discipline_specific_requirement | role_verified_accept, instrument_submit, discipline_match, run_write_denied | `baseline-readiness-e2e`, `assessment-db-certification`, `family-invitation-suites` | certified |
| API-06 | caregiver | emailed_invitation | api | caregiver_requirement | role_verified_accept, structured_instrument_counts, observation_does_not_count, access_profile_not_overwritten, run_write_denied | `baseline-readiness-e2e`, `assessment-db-certification`, `family-invitation-suites` | certified |
| API-07 | school_admin_or_sped_lead | campus_enrollment | api | school_proctoring_permitted_and_not_permitted | proctor_start_where_permitted, typed_denial_where_not_permitted, performance_recorded_adult_mediated | `assessment-db-certification` | certified |
| API-08 | district_admin | campus_enrollment | api | district_mandated_requirement | requirement_set_by_enrollment_scope, tenant_only_scope_refused, parent_waive_refused, no_run_capability | `baseline-readiness-e2e`, `assessment-db-certification` | certified |
| API-09 | guardian | consent_withdrawn_mid_run | api | guardian_consent_withdrawn_then_regranted | respond_parked, pause_parked, finalize_parked, answers_preserved, resume_after_regrant, write_and_withdrawal_serialized | `assessment-db-certification`, `service-migration-0394`, `baseline-readiness-e2e` | certified |
| API-10 | guardian | rebaseline_with_active_profile | api | prior_governing_revision_exists | old_revision_does_not_complete_new_run, prior_revision_reported_apart, active_learning_permitted_flag, pinned_policy_rechecked_at_finalize | `assessment-db-certification`, `baseline-readiness-e2e` | certified |
| API-11 | guardian_and_contributors | next_action_and_waiting | api | per_adult_scoped_projection | typed_next_action_per_adult, contributor_sees_own_obligations_only, learner_waiting_neutral, document_requirement_per_document | `assessment-db-certification` | certified |
| API-12 | operator | legacy_rows_and_rollback | api | migration_0394_forward_and_down | deterministic_legacy_mapping, reconciliation_ledger, down_migration, forward_again, worker_recovers_awaiting_runs | `service-migration-0394`, `assessment-db-certification` | certified |
| API-16 | district_admin_or_sped_lead | staff_entered_instrument | api | campus_assignment_vs_tenant_membership | campus_scope_accepted, other_campus_refused, no_campus_refused, other_tenant_refused, refusal_writes_nothing | `assessment-db-certification` | certified |
| API-17 | guardian | roster_setup_stage | api | full_read_access_vs_other_family_or_contributor | stage_is_projection_current_stage, setup_complete, other_learner_unavailable_without_reason, bounded_batch | `assessment-db-certification` | certified |
| API-18 | learner_and_guardian | discovery_canonical_state | api | run_capabilities_learner_neutral_view | state_follows_run, ready_to_finalize_never_startable, superseded_session_names_current_run, learner_gets_no_reason, contributor_typed_denial, revision_source_session | `assessment-db-certification` | certified |
| API-13 | guardian_or_district | bff_consent_decision | api | decision_authority_guardian_vs_district | authority_required, validated_scope_and_method, policy_version_and_receipt, one_active_decision_per_authority, withdrawal_across_active_rows, concurrent_grants_serialized, withdrawal_racing_a_grant | `web-db-certification` (supporting: `web-bff-consent-and-instrument`, `discovery-ui-browser`) | certified |
| API-14 | adult_respondent | bff_instrument_submit | api | actor_role_scoped_draft_and_snapshot | draft_bound_to_actor_tenant_role, one_version_from_concurrent_submits, delivered_exactly_once_by_two_workers, ack_only_own_version_after_resubmission, snapshot_delivered_not_live_answers, task_state, sync_state_never_overstated | `web-db-certification` (supporting: `web-bff-consent-and-instrument`, `discovery-ui-browser`) | certified |
| API-15 | family_staff_all | family_svc_full_regression | api | runtime_role_rls | all_required_family_db_suites | `family-db-certification` | certified |
| WEB-01 | primary_parent | web_assessment_to_discovery | web | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `discovery-ui-browser` | certified |
| WEB-02 | primary_parent | web_consent_step | web | guardian_consent_absent_then_granted | consent_blocker, consent_granted_in_ui, discovery_start | `discovery-ui-browser` | certified |
| WEB-03 | teacher_and_parent | web_required_teacher | web | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `discovery-ui-browser` | certified |
| WEB-04 | caregiver | web_caregiver_submission | web | caregiver_requirement | caregiver_instrument, access_profile_not_overwritten | `discovery-ui-browser` | certified |
| WEB-05 | guardian | web_resume_awaiting_finalization | web | last_answer_saved_finalize_lost | finalize_never_arrived, run_awaits_finalization_no_profile, return_finishes_same_run, no_new_run, revision_is_this_runs | `discovery-ui-browser` | certified |
| WEB-06 | guardian | web_consent_withdrawn_mid_run | web | guardian_consent_withdrawn_mid_run | withdrawal_through_the_real_route, next_write_refused, consent_step_not_error_card, run_kept_nothing_scored, same_run_resumes_after_consent | `discovery-ui-browser` | certified |
| WEB-07 | teacher | web_invitation_accept | web | account_role_mismatch_then_match | not_seated_silently, role_mismatch_named, invitation_stays_pending, right_account_accepts, task_start_from_server_state | `discovery-ui-browser` | certified |
| WEB-08 | contributors_and_guardians | web_next_action_detail | web | per_adult_scoped_projection | syncing_vs_counted_shown_to_a_contributor, per_document_requirement_states, own_obligation_named_per_adult, finalize_blocked_reason_shown | `discovery-ui-browser` (supporting: `assessment-db-certification`, `web-client-setup-home`) | certified |
| WEB-09 | linked_teacher_or_campus_staff | web_school_proctored_run | web | school_proctoring_permitted_then_withdrawn | staff_entry_not_permitted, parent_cannot_grant, staff_entry_startable_once_permitted, proctored_start, performer_vs_facilitator_shown, answer_attributed_to_the_proctor, withdrawn_mid_run_calm_stop_nothing_written, parent_resumes_same_run | `discovery-ui-browser` (supporting: `assessment-db-certification`, `web-client-setup-home`) | certified |
| WEB-10 | primary_parent | web_family_setup_home | web | two_children_at_different_stages_and_a_foreign_learner | roster_from_family_service, each_child_shows_canonical_stage, parent_chooses, foreign_learner_refused | `discovery-ui-browser` (supporting: `web-client-setup-home`) | certified |
| WEB-11 | district_admin | web_district_proctoring_control | web | per_learner_district_policy | policy_switch_on_the_district_learner_page, district_rows_kept_on_write, read_only_for_school_staff | none (supporting: `assessment-db-certification`, `web-client-setup-home`, `discovery-ui-browser`) | open |
| ANDROID-01 | primary_parent | native_assessment_to_discovery | android | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `mobile-fd2-android` (supporting: `mobile-unit-discovery-outcomes`) | open |
| ANDROID-02 | primary_parent | native_consent_step | android | guardian_consent_absent_then_granted | consent_granted_in_app, discovery_start | `mobile-fd2-android` (supporting: `mobile-unit-discovery-outcomes`) | open |
| ANDROID-03 | teacher_and_parent | native_required_teacher | android | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `mobile-fd2-android` (supporting: `mobile-unit-discovery-outcomes`) | open |
| IOS-01 | primary_parent | native_assessment_to_discovery | ios | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `mobile-fd2-ios` (supporting: `mobile-unit-discovery-outcomes`) | open |
| IOS-02 | primary_parent | native_consent_step | ios | guardian_consent_absent_then_granted | consent_granted_in_app, discovery_start | `mobile-fd2-ios` (supporting: `mobile-unit-discovery-outcomes`) | open |
| IOS-03 | teacher_and_parent | native_required_teacher | ios | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `mobile-fd2-ios` (supporting: `mobile-unit-discovery-outcomes`) | open |
| STG-01 | all_roles | candidate_environment_full_journey | staging | candidate_feature_values | signup, verified_email, invitation_mail_delivered, consent, instruments, discovery, finalize, review, first_lesson | `staging-journey` | open |

## Open paths

### WEB-11: district_admin, web_district_proctoring_control (web)

- Blocker: The district control is built and is on the district learner page. Its write is proven three ways: against the real service by the browser journey of WEB-09 (the same PUT, with a district token), by API-07, and by jsdom suites for the card. The screen itself is not driven in a browser: the district learner page reads the district's settings and the learner record from identity-svc, and the browser lane does not run identity-svc.
- Owner: e2e and frontend
- Recovery: Add identity-svc to the browser lane's stack (district settings with per-learner drill-down on, and the district learner read), or run the step on staging: a district admin opens /admin/district/learners/:id, flips the switch, and the requirement set shows permitted with the district's rows intact.

### ANDROID-01: primary_parent, native_assessment_to_discovery (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned and the candidate is not deployed to staging. This environment cannot stand in for a device: it has no hardware virtualization, an Android emulator in software mode took 16 seconds for one key event, and the Maestro CLI could not be downloaded. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here. The full prompt is docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-assessment-discovery.yaml`

### ANDROID-02: primary_parent, native_consent_step (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned and the candidate is not deployed to staging. This environment cannot stand in for a device: it has no hardware virtualization, an Android emulator in software mode took 16 seconds for one key event, and the Maestro CLI could not be downloaded. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here. The full prompt is docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-consent-to-discovery.yaml`

### ANDROID-03: teacher_and_parent, native_required_teacher (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned and the candidate is not deployed to staging. This environment cannot stand in for a device: it has no hardware virtualization, an Android emulator in software mode took 16 seconds for one key event, and the Maestro CLI could not be downloaded. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here. The full prompt is docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-teacher-parent-readiness.yaml`

### IOS-01: primary_parent, native_assessment_to_discovery (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging. An iOS simulator needs macOS; this environment is Linux.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane (docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-assessment-discovery.yaml`

### IOS-02: primary_parent, native_consent_step (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging. An iOS simulator needs macOS; this environment is Linux.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane (docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-consent-to-discovery.yaml`

### IOS-03: teacher_and_parent, native_required_teacher (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging. An iOS simulator needs macOS; this environment is Linux.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane (docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-teacher-parent-readiness.yaml`

### STG-01: all_roles, candidate_environment_full_journey (staging)

- Blocker: Lane staging-journey has not passed. The candidate is not deployed to staging and this session holds no sanctioned staging accounts or test inbox.
- Owner: release owner
- Recovery: Deploy the candidate, run the staging lane with disposable synthetic accounts, record build id, commit and counts here (step 5 of docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md).

## Native FD-2 lanes

The three FD-2 flows are still in `apps/mobile/.maestro/pending-fixture/` and were not promoted. Promotion needs the candidate deployed to staging, the three synthetic fixtures provisioned there, and a device or emulator that can drive the app. `apps/mobile/.maestro/README.md` forbids promoting them earlier, and the gate script keeps every path that depends on a pending flow open.

I tried to stand up an Android emulator in the build container to run the flows against scratch services. What I measured:

| Check | Result |
| --- | --- |
| Hardware virtualization | none: no `/dev/kvm`, no `vmx` or `svm` CPU flag |
| Android emulator | the SDK installs; a headless API 30 x86_64 image boots in software mode (`-no-accel`) in about 268 seconds |
| Emulator speed | one `adb shell input keyevent` took 16.5 seconds, so a UI flow with 30 to 60 second waits cannot pass |
| Maestro CLI | not installable: its release download returned 403 through this session's network policy |
| App build | not attempted: 8.7 GB of disk was free after the SDK, too little for a React Native build with the NDK |
| Sign-in | the app's adult sign-in needs an identity backend that the scratch stack does not run |
| iOS | impossible on Linux |

The SDK was removed afterwards. The native lanes therefore stay `not_run`, and the prompt for the person or agent with staging and device access is `docs/onboarding-discovery/OD-4-native-and-staging-certification-prompt.md`.

The backend changes add two requirements to the fixture contracts in `docs/discovery-handoff/FD-2-mobile-fixture-request.md`:

- the required-teacher account must hold the `TEACHER` role and a verified address, or its invitation will not be accepted;
- the no-consent learner's consent must be granted in the app by the fixture parent, who must hold a guardian seat. A teacher or district fixture account cannot record it.

## Migration and rollback

| Migration | Forward | Down | Executed evidence |
| --- | --- | --- | --- |
| `packages/db/drizzle/0394_baseline_finalization_state.sql` | durable run states, state version, finalize outcome, collection hold, actor and assent columns, deterministic mapping of legacy rows with a reconciliation ledger, consent gate lock trigger | maps `awaiting_finalization` back to `completed`, restores the 0297 index and column width, drops the added columns and ledger (irreversible for the ledger rows; registered in `destructive-exports.json`) | lane `service-migration-0394`; applied by every service lane on a fresh database |
| `apps/web/.../0073_consent_decision_authority.sql` | decision authority, policy version, supersession; retires duplicate active decisions with a ledger event; one active decision per authority | superseded becomes revoked, never active; drops the added columns; keeps ledger rows | `src/server/db/__tests__/consent-and-assessment-scope-migrations.test.ts` in lane `web-bff-consent-and-instrument` |
| `apps/web/.../0074_assessment_actor_scope_outbox_snapshot.sql` | actor and role scoped drafts, legacy ambiguity flag, outbox snapshot and hash | refuses while one person holds two roles' drafts for a learner; otherwise restores the old key and drops the snapshot columns | same test |

All three are registered as unsafe for application rollback in `docs/devops/rollback-runbook.md`, with what an older image does against the new schema.

## Recovery

- A run whose last answer was saved and whose finalize never arrived stays `awaiting_finalization`. `/start` returns that run and the reconciliation worker finalizes it; the worker orders by oldest attempt first so one blocked run cannot starve the rest.
- A lost `/respond` response is recovered by retrying with the same `operationId`.
- A run parked by a consent withdrawal keeps every answer and resumes after consent is granted again.
- A pre-0394 image that marks a run `completed` during a rollout is normalized to `awaiting_finalization` by `/start` and by the worker.
- To re-run any lane, use the command in the lane list against a fresh disposable database. `n5-document-retention.test.ts` in family-svc fails on a reused database because it writes fixed storage keys, so recreate the database before a certification run.

## Findings recorded, not fixed here

- The native runner's fixes are proven by jest with a mocked API only. The same behaviour on a device is part of the open native lanes. Owner: mobile E2E.
- `GET /api/assessments/baseline/:learnerId/readiness` strips a contributor's view to rows whose member is the caller (`filterForContributor` in `services/assessment-svc/src/routes/baseline-requirements.ts`). An open requirement addressed to a whole role has no member, so the contributor it applies to sees no row for it. The clients now read `GET /next-action` for that case; the readiness filter itself is unchanged. Owner: backend, to decide whether readiness should carry that row too.
- School proctoring is built and merged. The staff side is certified in a browser (WEB-09). The district control screen is not (WEB-11): it reads district settings and the learner record from identity-svc, which the browser lane does not run, so the journey changes the policy with the same PUT the control makes. The control is per learner; a template-level policy would still need a backend field. Owner: e2e and frontend for the screen, product for the template question.
- The school proctoring screens are web only: the merged branch changes no native file. Its transport change (a capability refusal keeps its own code on reads as well as writes) is shared with the native app, whose lanes were re-run. Owner: mobile, if school staff are meant to proctor from the native app.
- The parent home and the brain-clone screens compare readiness sources against `<role>_report` names. They read a different contract from the setup checklist, and I did not check them against real data. Owner: frontend.
- Writing the PostgreSQL-server consent suite exposed a race: two concurrent grants for one learner collided on the one-active-decision index and the second answered 500. It is fixed with a per-learner transaction lock. Any other BFF write that reads then writes without a lock has not been audited the same way. Owner: backend.
- A `SERVICE` caller may submit a teacher or therapist instrument for any learner: the web BFF relay submits on behalf of an adult the BFF already authorized. The BFF's own check for district and SPED staff was not re-audited against the campus rule the service now applies. Owner: backend.
- `POST /api/family/collaboration/accept-invite` without a token and without a role and learner scope still claims every pending invitation addressed to the caller's verified address that matches the caller's account role. Owner: product decision on whether a token or explicit scope becomes mandatory.
- Access-grant invitations accepted through the same route are not role-gated.
- `packages/db/src/learner-lifecycle-inventory.test.ts` is outside the vitest include and fails at the pre-change commit (`baseline_skill_evidence` is not registered). Owner: backend.
- `scripts/ci/__tests__/copy-selector-ratchet.test.mjs` fails at the pre-change commit: `getByText` counts in four e2e specs (`discovery-ui/discovery-journeys.spec.ts`, `plane/plane-overview.plane.spec.ts` and two `ui/aivo-redesign` specs) exceed their allowance. The browser spec changed here adds no `getByText` (6 before, 6 after); the other three files were not touched. It is the only failure among 1,187 `scripts/ci` self-test cases. Owner: frontend and e2e.
- Learner assent is recorded when a client sends it and is not required by any route. `PLATFORM_ADMIN` keeps the `platform_support` run capability. Both are owner decisions.
- Reported by code search and not verified by me: the access-invitation token path may skip the verified-email check; `submitterRelationship` on the parent assessment may be client-controlled; the SAML default role may be `DISTRICT_ADMIN`.
