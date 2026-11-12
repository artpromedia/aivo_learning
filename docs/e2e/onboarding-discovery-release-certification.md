# Onboarding and discovery release certification

This is the readable view of `docs/release/onboarding-discovery-certification.json`,
the role x entry x platform x policy x checkpoint ledger for briefs 02, 03 and 04.
The JSON file is the record. `pnpm onboarding-discovery:certification` checks it and
exits nonzero while any path is open; `pnpm onboarding-discovery:certification:structure`
checks only that the ledger is internally consistent.

**Release verdict: open.** 18 of 32 paths are certified. 14 are open, and each open path names its blocker, owner and recovery below.

## Candidate

| | |
| --- | --- |
| Candidate commit (service source) | `ac11369011e3016a65124659fa3bad4954988fba` |
| Service schema | `0394_baseline_finalization_state` (395 journal entries applied to a fresh database) |
| Web BFF schema | `0074_assessment_actor_scope_outbox_snapshot` |
| Pre-change baseline | `347925ee848cea1ec4c08cb00bfc01d7e74eded9`, schema `0393_studio_practice_review_kinds`: assessment-svc certification 333 executed, 333 passed, 0 failed, 0 skipped, 48 required suites |
| Commits per lane | Each lane records the commit it ran at. The assessment certification and the three end-to-end lanes ran at the commit above. The family-svc certification, the invitation suites and the 0394 migration test ran at 39ee40b96b8b50ca0ca4626286e83e84eab44751; family-svc and packages/db are byte-identical between the two commits. The two web lanes ran at 65c07cd8c06125fd1f9c824e99a2a774b65eb7c1; apps/web is byte-identical from that commit on. The commit that adds this ledger and its gate changes no service or web source. |
| Environment | Cloud container, Linux, Node with tsx, PostgreSQL 16.15 on a disposable local cluster, Chromium through Playwright. No emulator, simulator, device, staging access or mail inbox. |

All identities, learners, families and schools in every lane are synthetic and are
created by the lane in a disposable PostgreSQL cluster. No lane read or wrote a
real learner record, a pilot account or a staging account.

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
| `assessment-db-certification` | real_service_api | 361 / 361 / 0 / 0 | 332 | assessment-svc routes and workers against PostgreSQL: run state machine, operation replay, consent gate, run capabilities, readiness, projection, next action, finalizer, reconciliation worker (51 required suites) |
| `baseline-readiness-e2e` | real_service_api | 20 / 20 / 0 / 0 | 20 | assessment-svc, family-svc, brain-svc and comms stand-in over HTTP against PostgreSQL: 20 readiness scenarios |
| `family-golden-journey-e2e` | real_service_api | 6 / 6 / 0 / 0 | 6 | second parent invitation through to a recommendation-pinned lesson, idempotent finalize, superseded revision refusal |
| `family-invitation-suites` | real_service_api | 45 / 45 / 0 / 0 | 45 | family-svc invitation routes against PostgreSQL: seating eligibility, role-verified accept, single-use token, expiry, decline, truthful email delivery, outbox mirror |
| `family-db-certification` | real_service_api | 699 / 699 / 0 / 0 |  | every required family-svc DB suite (111) under the runtime role |
| `service-migration-0394` | real_service_api | 8 / 8 / 0 / 0 | 8 | 0394 forward mapping of legacy rows, DB-enforced vocabularies, consent gate lock, down file, forward again |
| `discovery-ui-browser` | browser | 4 / 4 / 0 / 0 | 4 | production web build in Chromium against real services and PostgreSQL: four FD-2 journeys (parent assessment to discovery, consent granted in the UI, teacher input while the parent's assessment is outstanding, caregiver web submission) |
| `web-bff-consent-and-instrument` | unit | 57 / 57 / 0 / 0 |  | BFF consent decision authority, receipts, supersession and withdrawal; actor-scoped drafts; outbox snapshot and version-exact acknowledgement; 0073 and 0074 up and down. Runs the real route services on PGlite (in-process PostgreSQL), not a PostgreSQL server |
| `web-bff-regression` | unit (regression only) | 2199 / 2199 / 0 / 21 |  | every BFF server, API and service suite; the skipped cases are seven PostgreSQL-gated suites that need a server URL and are unrelated to this change |
| `mobile-fd2-android` | device | not run |  | the three FD-2 native journeys on an Android build |
| `mobile-fd2-ios` | device | not run |  | the three FD-2 native journeys on an iOS build |
| `staging-journey` | staging | not run |  | the full journey on the candidate environment with its real feature values, real email delivery and real identity provider |

Exact commands:

- `assessment-db-certification`

  ```bash
  DATABASE_URL=<scratch> node scripts/ci/db-certification.mjs run --service assessment-svc --out <dir>
  ```

  52 required suites; schema 0394_baseline_finalization_state (395 applied); PostgreSQL 16.15; attestation verdict PASS.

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

- `web-bff-consent-and-instrument`

  ```bash
  cd apps/web && npx vitest run src/server/__tests__/consent-decision-authority.test.ts src/server/__tests__/consent-ledger.test.ts src/server/__tests__/consent-ordering.test.ts src/server/__tests__/consent-third-party-ai.test.ts src/server/__tests__/assessment-submission-version.test.ts src/server/__tests__/assessment-submit-outbox.test.ts src/server/__tests__/assessment-store.test.ts src/server/db/__tests__/consent-and-assessment-scope-migrations.test.ts
  ```

  Test files: 8 passed (8).

- `web-bff-regression`

  ```bash
  cd apps/web && npx vitest run src/server src/app/api src/lib/services
  ```

  Test files: 283 passed | 7 skipped (290).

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

- `mobile-fd2-android`. Blocker: The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned, the candidate is not deployed to staging, and this environment has no emulator or device. The flows are still under pending-fixture/. Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner. Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here.
- `mobile-fd2-ios`. Blocker: Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging, no simulator in this environment. Owner: staging fixture owner and the mobile E2E owner. Recovery: Same as mobile-fd2-android, on the iOS lane.
- `staging-journey`. Blocker: The candidate is not deployed to staging and this session holds no sanctioned staging accounts or test inbox. Owner: release owner. Recovery: Deploy the candidate, run the staging lane with disposable synthetic accounts, record build id, commit and counts here.

## Pinned baselines

| Pinned lane | Floor | Result at the candidate |
| --- | --- | --- |
| `e2e:baseline-readiness` | 20 | 20 / 20 / 0 / 0 |
| `e2e:discovery-ui` | 4 | 4 / 4 / 0 / 0 |
| family golden journey | 6 | 6 / 6 / 0 / 0 |
| assessment DB certification | 332 | 361 / 361 / 0 / 0 |

Documented changes to the assessment DB certification coverage (333 cases in 48 suites before, 361 cases in 52 suites now):

- four new suites: `test/baseline-finalization-state.test.ts` (10), `test/baseline-run-authority.test.ts` (8), `test/onboarding-run-projection.test.ts` (5), `test/adult-instrument-staff-scope.test.ts` (3);
- `test/baseline-one-in-progress.test.ts` went from 10 to 12 cases. Two cases pinned behaviour the briefs remove (a run with nothing left to serve was abandoned and replaced by a fresh run) and were replaced by four: such a run now awaits finalization and is the session `/start` returns; a run an older image marked completed is mapped to awaiting finalization; a run whose pinned pool no longer verifies is still abandoned;
- one case in `test/care-team-profile-authorization.test.ts` was rewritten: it asserted that a live teacher could drive a baseline; it now asserts that no professional can, revoked or live, and that the learner and a guardian seat can;
- `test/baseline-measurement-persistence.test.ts`, `test/onboarding-projection.test.ts` and `test/baseline-requirements-api.test.ts` keep their case names. Their assertions follow the new state (`awaiting_finalization` after the last answer, projection 1.1) and the requirements fixture enrolls the learner at a campus, because district authority now follows enrollment;
- outside the DB certification, three mock-database cases in `test/teacher-assessment.test.ts` and `test/therapist-assessment.test.ts` asserted that district or SPED staff of the learner's tenant could submit an instrument. They now assert the refusal; the accepted path (campus scope) is in the new real-database suite;
- readiness scenario S11 enrolls its learner at a campus for the same reason. No scenario was removed, skipped or weakened.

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
| API-13 | guardian_or_district | bff_consent_decision | api | decision_authority_guardian_vs_district | authority_required, validated_scope_and_method, policy_version_and_receipt, one_active_decision_per_authority, withdrawal_across_active_rows | none (supporting: `web-bff-consent-and-instrument`, `discovery-ui-browser`) | open |
| API-14 | adult_respondent | bff_instrument_submit | api | actor_role_scoped_draft_and_snapshot | draft_bound_to_actor_tenant_role, snapshot_delivered_not_live_answers, ack_only_own_version, legacy_ambiguity_flagged | none (supporting: `web-bff-consent-and-instrument`, `discovery-ui-browser`) | open |
| API-15 | family_staff_all | family_svc_full_regression | api | runtime_role_rls | all_required_family_db_suites | `family-db-certification` | certified |
| WEB-01 | primary_parent | web_assessment_to_discovery | web | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `discovery-ui-browser` | certified |
| WEB-02 | primary_parent | web_consent_step | web | guardian_consent_absent_then_granted | consent_blocker, consent_granted_in_ui, discovery_start | `discovery-ui-browser` | certified |
| WEB-03 | teacher_and_parent | web_required_teacher | web | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `discovery-ui-browser` | certified |
| WEB-04 | caregiver | web_caregiver_submission | web | caregiver_requirement | caregiver_instrument, access_profile_not_overwritten | `discovery-ui-browser` | certified |
| WEB-05 | learner_and_guardian | web_resume_awaiting_finalization | web | last_answer_saved_finalize_pending | resume_offers_finalize_not_new_run, receipt_matches_session, prior_profile_labelled | none (supporting: `assessment-db-certification`) | open |
| WEB-06 | learner | web_parked_waiting | web | guardian_consent_withdrawn_mid_run | neutral_waiting_screen, no_reason_shown_to_learner, adult_routed_to_consent | none (supporting: `assessment-db-certification`) | open |
| WEB-07 | teacher_caregiver_co_parent | web_invitation_accept | web | account_role_match_and_mismatch | verified_recipient, role_mismatch_message, decline, expired_link, delivery_status_shown | none (supporting: `family-invitation-suites`) | open |
| WEB-08 | all_adults | web_next_action_surfaces | web | per_adult_scoped_projection | typed_next_action, syncing_vs_counted, per_document_requirements | none (supporting: `assessment-db-certification`) | open |
| WEB-09 | school_admin_or_sped_lead | web_school_proctored_run | web | school_proctoring_permitted | policy_toggle, proctored_start, performer_vs_facilitator_shown | none (supporting: `assessment-db-certification`) | open |
| ANDROID-01 | primary_parent | native_assessment_to_discovery | android | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `mobile-fd2-android` | open |
| ANDROID-02 | primary_parent | native_consent_step | android | guardian_consent_absent_then_granted | consent_granted_in_app, discovery_start | `mobile-fd2-android` | open |
| ANDROID-03 | teacher_and_parent | native_required_teacher | android | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `mobile-fd2-android` | open |
| IOS-01 | primary_parent | native_assessment_to_discovery | ios | guardian_consent_effective | parent_instrument, readiness, first_discovery_item | `mobile-fd2-ios` | open |
| IOS-02 | primary_parent | native_consent_step | ios | guardian_consent_absent_then_granted | consent_granted_in_app, discovery_start | `mobile-fd2-ios` | open |
| IOS-03 | teacher_and_parent | native_required_teacher | ios | required_teacher_and_parent_outstanding | teacher_instrument, parent_still_outstanding | `mobile-fd2-ios` | open |
| STG-01 | all_roles | candidate_environment_full_journey | staging | candidate_feature_values | signup, verified_email, invitation_mail_delivered, consent, instruments, discovery, finalize, review, first_lesson | `staging-journey` | open |

## Open paths

### API-13: guardian_or_district, bff_consent_decision (api)

- Blocker: The decision rules are executed on PGlite inside the web test runner. No lane runs them against a PostgreSQL server; the web DB certification manifest (6 suites) does not include them. The browser lane covers only the guardian grant.
- Owner: backend
- Recovery: Add PostgreSQL-server variants of the consent suites to the web entry of scripts/ci/db-certification-manifest.json and run the web certification.

### API-14: adult_respondent, bff_instrument_submit (api)

- Blocker: Same as API-13: executed on PGlite, not against a PostgreSQL server. The browser lane covers parent, teacher and caregiver submissions end to end but not the concurrent-edit and stale-acknowledgement cases.
- Owner: backend
- Recovery: Add PostgreSQL-server variants of the outbox suites to the web certification manifest.

### WEB-05: learner_and_guardian, web_resume_awaiting_finalization (web)

- Blocker: The web runner does not yet read awaitingFinalization, operationId replay, stateVersion or the finalize receipt fields. No browser journey drives them.
- Owner: frontend (web and native)
- Recovery: Implement the client against docs/discovery-handoff/BD-2-backend-contract-ledger.md sections 1.2 to 1.6 and add the journey to e2e/tests/discovery-ui.

### WEB-06: learner, web_parked_waiting (web)

- Blocker: No learner surface reads GET /waiting or the parked state, and no browser journey withdraws consent mid-run.
- Owner: frontend (web and native)
- Recovery: Implement the waiting surface (contract ledger 1.7) and add the journey.

### WEB-07: teacher_caregiver_co_parent, web_invitation_accept (web)

- Blocker: The accept page does not read notAccepted, and no browser journey covers signup from an emailed link, role mismatch, decline or expiry.
- Owner: frontend (web and native)
- Recovery: Implement contract ledger section 5 on /accept-invite and add browser journeys with the verified test inbox.

### WEB-08: all_adults, web_next_action_surfaces (web)

- Blocker: No web surface consumes GET /next-action or the projection 1.1 baselineRun block.
- Owner: frontend (web and native)
- Recovery: Implement contract ledger sections 2.2 and 2.3 and add browser journeys per adult role.

### WEB-09: school_admin_or_sped_lead, web_school_proctored_run (web)

- Blocker: No web surface sets schoolProctoring or starts a proctored run.
- Owner: frontend (web and native)
- Recovery: Implement contract ledger 1.1 and 2.4 and add the journey.

### ANDROID-01: primary_parent, native_assessment_to_discovery (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned, the candidate is not deployed to staging, and this environment has no emulator or device. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-assessment-discovery.yaml`

### ANDROID-02: primary_parent, native_consent_step (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned, the candidate is not deployed to staging, and this environment has no emulator or device. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-consent-to-discovery.yaml`

### ANDROID-03: teacher_and_parent, native_required_teacher (android)

- Blocker: Lane mobile-fd2-android has not passed. The three staging fixture contracts in docs/discovery-handoff/FD-2-mobile-fixture-request.md are not provisioned, the candidate is not deployed to staging, and this environment has no emulator or device. The flows are still under pending-fixture/.
- Owner: staging fixture owner (scripts/ops/staging-fixture-controller-core.mts) and the mobile E2E owner
- Recovery: Deploy the candidate to staging. Provision the three synthetic fixtures (the required-teacher account must hold the TEACHER role with a verified address; consent must be recorded by the fixture parent through the consent route). Move the three YAML files into apps/mobile/.maestro/flows/, run the Mobile E2E Android lane and the flow and testID audits, then record the run here.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-teacher-parent-readiness.yaml`

### IOS-01: primary_parent, native_assessment_to_discovery (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging, no simulator in this environment.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-assessment-discovery.yaml`

### IOS-02: primary_parent, native_consent_step (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging, no simulator in this environment.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-consent-to-discovery.yaml`

### IOS-03: teacher_and_parent, native_required_teacher (ios)

- Blocker: Lane mobile-fd2-ios has not passed. Same as mobile-fd2-android: fixtures not provisioned, candidate not on staging, no simulator in this environment.
- Owner: staging fixture owner and the mobile E2E owner
- Recovery: Same as mobile-fd2-android, on the iOS lane.
- Pending flow: `apps/mobile/.maestro/pending-fixture/fd2-teacher-parent-readiness.yaml`

### STG-01: all_roles, candidate_environment_full_journey (staging)

- Blocker: Lane staging-journey has not passed. The candidate is not deployed to staging and this session holds no sanctioned staging accounts or test inbox.
- Owner: release owner
- Recovery: Deploy the candidate, run the staging lane with disposable synthetic accounts, record build id, commit and counts here.

## Native FD-2 lanes

The three FD-2 flows are still in `apps/mobile/.maestro/pending-fixture/` and were not promoted. Promotion needs three things this session did not have: the candidate deployed to staging, the three synthetic fixtures provisioned there, and an emulator or device. `apps/mobile/.maestro/README.md` forbids promoting them earlier, and the gate script keeps every path that depends on a pending flow open.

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

- A `SERVICE` caller may submit a teacher or therapist instrument for any learner: the web BFF relay submits on behalf of an adult the BFF already authorized. The BFF's own check for district and SPED staff was not re-audited against the campus rule the service now applies. Owner: backend.
- `POST /api/family/collaboration/accept-invite` without a token and without a role and learner scope still claims every pending invitation addressed to the caller's verified address that matches the caller's account role. Owner: product decision on whether a token or explicit scope becomes mandatory.
- Access-grant invitations accepted through the same route are not role-gated.
- `packages/db/src/learner-lifecycle-inventory.test.ts` is outside the vitest include and fails at the pre-change commit (`baseline_skill_evidence` is not registered). Owner: backend.
- `scripts/ci/__tests__/copy-selector-ratchet.test.mjs` fails at the pre-change commit: `getByText` counts in four e2e specs (`discovery-ui/discovery-journeys.spec.ts`, `plane/plane-overview.plane.spec.ts` and two `ui/aivo-redesign` specs) exceed their allowance. None of those files was changed here. It is the only failure among 1,182 `scripts/ci` self-test cases. Owner: frontend and e2e.
- Learner assent is recorded when a client sends it and is not required by any route. `PLATFORM_ADMIN` keeps the `platform_support` run capability. Both are owner decisions.
- Reported by code search and not verified by me: the access-invitation token path may skip the verified-email check; `submitterRelationship` on the parent assessment may be client-controlled; the SAML default role may be `DISTRICT_ADMIN`.
