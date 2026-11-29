# CX-2 IEP cutover and S12 handover

Scope is E2E-05 and S12. The audited base is `68fca8b2`. The production decision under D4 is pending. Staging already enables `AIVO_FEATURE_IEP_CANONICAL_CUTOVER`. Preserve the legacy stores through the reversible cohort rehearsal.

## Readers and writers

| Surface or store | Entry points | Authoritative path and remaining work |
| --- | --- | --- |
| Legal plan and version history | `services/iep-svc/src/routes/plans.ts`, `versions.ts`, `drafts.ts`, `goals.ts`, `version-sections.ts`, `version-supports.ts`, `service-prescriptions.ts`, `team.ts`, `case-manager.ts`, `meetings.ts`, `notices.ts`, `consents.ts`, `signatures.ts`, `responsibilities.ts`, `recommendations.ts`, `progress.ts`, `progress-report-delivery.ts`, `service-deliveries.ts`, `exports.ts` | `iep-svc` writes the `sped_*` legal record. The web `/staff/iep`, `/learners/:id/iep`, `/providers/me/services` and `/family/:id` pages use the existing `/api/iep-canonical` proxy. Staff initial-services requests pin the draft version so the guardian’s grant can authorize activation. |
| Staff and district projections | `services/iep-svc/src/routes/read-models.ts`, `teacher-projection.ts`, `apps/web/src/app/admin/school/[schoolId]/sped/page.tsx`, `apps/web/src/components/iep-canonical/SchoolSpedWorkspaceCanonical.tsx`, `services/admin-svc/src/lib/iep-oversight.ts` | SPED lead caseload and queues already use `iep-svc` when enabled. Admin profile and evaluation oversight still query canonical tables directly for cut-over tenants. |
| Parent reports and family plans | `services/family-svc/src/routes/iep.ts`, `parent-iep-reports.ts`, `reports-recs.ts`, `family-goals.ts`, `collaboration.ts`, `data-export.ts` and `packages/db/src/iep-family-read-projections.ts` | Live family projections use the active version and released school reports. Scheduled bundles use the version in force at period close, counts from scoped observations, approved school report status and the provider ledger. The privacy export retains a labeled legacy history. |
| Family care-team and roster projections | `services/family-svc/src/routes/teacher.ts`, `therapist.ts`, `services/family-svc/src/lib/roster-iep.ts` | Roster summaries select the effective version for each enabled learner. Therapists still maintain independent therapy goals and notes. The legacy goal contribution answers 410 using the learner's tenant decision after relationship authorization. Canonical provider input is `POST /api/iep/learners/:learnerId/provider-contributions`. |
| Web Living IEP | `apps/web/src/app/api/iep`, `apps/web/src/server/services/iep`, `apps/web/src/server/services/special-needs` | Legacy workflow remains available to flag-off tenants. Existing cutover guards block writes for enabled cohorts. Audit the remaining direct legacy API reads before a global change. Its source adapter exports a snapshot for the cohort migration. |
| Web privacy export and erasure | `apps/web/src/server/services/compliance/dataRights.ts` | The export still emits web-local profiles, goals, present levels and services. Erasure removes eligible legacy rows and does not author an IEP. Coordinate with CC-3 to add the canonical data-rights contract and preserve appropriate legal history. The family-svc export handles canonical data separately. |
| Assessment IEP and ingestion | `services/assessment-svc/src/routes/iep.ts`, `iep-authoring.ts`, `iep-collab.ts`, `iep-updates.ts`, `iep-parent-share.ts`, `iep-documents.ts`, `iep-evaluations.ts` | Existing draft and amendment write gate answers 410 for enabled tenants. Assessment owns evidence and evaluated intake. Its legacy learner packet and draft history reads remain to be retired or adapted. |
| Identity compliance mirror | `services/identity-svc/src/routes/district.ts`, `services/identity-svc/src/lib/iep-cutover.ts` | Existing mirror write gate prevents edits after cohort cutover. Identity's enablement gate checks migration receipt, adoption and post-parity source drift. |
| Learning and brain | `services/learning-svc/src/services/generation-learner-context.ts`, `iep-goal-summary.ts`, `services/brain-svc/src/brain_svc/services/clone_inputs.py`, `jobs/iep_progress_sync.py` | Learning uses governed canonical projections after cutover. Brain clone has a direct canonical read. The old mastery-to-IEP progress worker has an existing no-op compatibility entry point. Evidence producers supply goal-linked observations for `iep-svc` to record. |
| Mobile canonical IEP | `IepCreate`, `IepLivingCanonical`, `ParentIepReviewCanonical`, `ParentIepFamilyActions`, `TherapistSessions`, `ProviderServiceLog` | Case managers can save supported sections, guardians can decide consent and open released reports, and therapists can log real service delivery. Meeting administration and activation use the web staff pages. |

See the detailed table inventory and ownership map in [Data migration plan](../iep-platform/DATA_MIGRATION_PLAN.md) and [Canonical ownership](../iep-platform/CANONICAL_OWNERSHIP.md).

## Migration rehearsal

Use the existing [cohort cutover runbook](../iep-platform/runbooks/cutover-rehearsal.md). It supports the platform legacy source and the web Living IEP snapshot. Dry run inventories counts and digests without writing plans. Apply is transactional and requires a signed receipt, and parity checks ownership. Rollback removes rows belonging to the run if no later canonical work depends on them. CX-2 also compares platform profile, goal, present-level, service and signature counts in both cutover readiness gates. A post-parity deletion now blocks readiness.

The existing adapters preserve historical IEPs and version provenance and require human adoption for in-force records. Services with incomplete scheduling data require structured entry by the case manager. The adapter still omits some legacy legal artifacts, including historical meetings, notices, consents and recommendation workflows. Use the source inventory to review those gaps before D4. Existing tests certify the supported migration without making a production readiness claim.

Local commands use a scratch PostgreSQL 16 database and synthetic records.

```sh
pnpm -r --filter '@aivo/family-svc^...' --filter '@aivo/iep-svc^...' run build
DATABASE_URL="$SCRATCH_IEP_DB" pnpm --filter @aivo/db run db:migrate
DATABASE_URL="$SCRATCH_IEP_DB" AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/family-svc exec tsx --test test/parent-iep-reports.test.ts test/iep-cutover.test.ts
AIVO_TEST_DATABASE_URL="$SCRATCH_IEP_DB" AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/iep-svc exec vitest run --testTimeout 25000 src/routes/__tests__/cutover-rehearsal.test.ts src/routes/__tests__/service-deliveries.test.ts
AIVO_TEST_DATABASE_URL="$SCRATCH_IEP_DB" AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/iep-svc exec vitest run --testTimeout 25000 src/routes/__tests__/activation-authority.test.ts src/routes/__tests__/progress-report-scope.test.ts
pnpm --filter @aivo/web exec vitest run src/components/staff-iep/decide/StaffConsentView.test.tsx
```

The two family suites passed all 22 cases, the four IEP service suites passed all 16 cases, and the staff consent suite passed 16 cases. The consent suite checks that the existing alert surfaces a failed request. `node scripts/check-iep-canonical-plane.mjs` started with 55 P0 findings at the audited base. It now reports 36 P0 findings in the family roster, admin oversight and brain clone paths. These paths query the canonical store directly. Migrating them to the read boundary remains part of closing the canonical-plane check.

## Candidate S12

The Playwright journey uses one synthetic learner with one canonical draft and goal, a held meeting with the required roles recorded, and the remaining eligibility, content, provider and implementation prerequisites for initial activation. Leave the draft unsigned and let the browser record the goal edit, meeting decision and version-bound consent. The test uses the actors’ browser sessions for signatures, the remaining staff review transitions, and creating and releasing the report. The parent opens the resulting report and sees the exact edited goal and the therapist’s logged minutes. Use a service day within the prescription and a fresh report period with zero existing deliveries for that prescription.

For Playwright, configure `E2E_BASE_URL` and provide `E2E_S12_CASE_MANAGER_EMAIL`, `E2E_S12_CASE_MANAGER_PASSWORD`, `E2E_S12_CASE_MANAGER_NAME`, `E2E_S12_PARENT_EMAIL`, `E2E_S12_PARENT_PASSWORD`, `E2E_S12_PARENT_NAME`, `E2E_S12_THERAPIST_EMAIL`, `E2E_S12_THERAPIST_PASSWORD`, `E2E_S12_LEARNER_ID`, `E2E_S12_PLAN_ID`, `E2E_S12_VERSION_ID`, `E2E_S12_GOAL_ID`, `E2E_S12_MEETING_ID`, `E2E_S12_MEETING_PURPOSE`, `E2E_S12_PRESCRIPTION_ID`, and `E2E_S12_SERVICE_DATETIME_UTC` in `YYYY-MM-DDTHH:mm` form. Then run the dedicated lane.

```sh
cd e2e
E2E_S12_SYNTHETIC_IEP=1 npx playwright test --project staging-iep-s12-chromium
```

For Maestro, use fresh cohort state per platform. Pass the synthetic account credentials as `MAESTRO_S12_CASE_MANAGER_EMAIL`, `_PASSWORD`, `MAESTRO_S12_PARENT_EMAIL`, `_PASSWORD`, `MAESTRO_S12_THERAPIST_EMAIL`, `_PASSWORD`. Give the draft phase `MAESTRO_S12_DRAFT_LEARNER_ID` for a case-manager-assigned learner with an empty canonical plan head. Use a guardian with only one assigned learner. Pass `MAESTRO_S12_CONSENT_ID` for their pending request. After the consent phase, use the staff web meeting and activation pages. Pass `MAESTRO_S12_PRESCRIPTION_ID` and `MAESTRO_S12_SERVICE_DATETIME` in the simulator's `YYYY-MM-DD HH:mm` time for the service phase. Release a report for the logged service period, then pass `MAESTRO_S12_REPORT_ID` and `MAESTRO_S12_GOAL_STATEMENT` to the report phase. These are explicit fixtures in `pending-fixture` until the staging fixture controller owns their setup and reset.

```sh
maestro check-syntax apps/mobile/.maestro/pending-fixture/s12-canonical-iep-*.yaml
maestro test apps/mobile/.maestro/pending-fixture/s12-canonical-iep-draft.yaml
maestro test apps/mobile/.maestro/pending-fixture/s12-canonical-iep-consent.yaml
maestro test apps/mobile/.maestro/pending-fixture/s12-canonical-iep-service.yaml
maestro test apps/mobile/.maestro/pending-fixture/s12-canonical-iep-report.yaml
```

Playwright collected one S12 test and Maestro syntax passed for all four files. The two React Native suites passed 25 tests. Candidate and device journeys need lead execution. The production flag change in the enterprise and web base ConfigMaps requires D4 and a separate change following the candidate receipt.
