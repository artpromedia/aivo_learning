# Onboarding: date of birth and grade, Gate B report (Prompt 1, backend)

- **Branch:** `claude/onboarding-dob-grade`, started from `main` at
  `e050b9f7`.
- **Draft PR:** artpromedia/AIVO-LEARNING-ENTERPRISE-READY#380.
- **Design note:** `dob-grade-design.md`.
- **Wire contract for the screens:** `dob-grade-wire-contract.md`.
- Nothing was merged, deployed, or run against a shared database.

## Decisions recorded (5 November 2026)

1. Work goes on a separate branch with its own draft PR.
2. The grade is selected automatically from the child's date of birth, and
   the parent can change it. The new grade source `suggested_auto` records
   this case.
3. Old mobile builds that send a grade range are still accepted. They get
   the lowest grade in the range, are recorded as `legacy_band`, and are
   flagged so the parent home asks for the date of birth once.
4. Defaults from the brief: the full date is collected; the plan choice comes
   after the first lesson (screens, Prompt 2); and grades the bank cannot
   measure start with a lesson without placement.

## What was built, by brief item

**1. Date of birth contract**
- **Validation:** `dateOfBirth` is `YYYY-MM-DD`, validated in the web BFF
  and in identity-svc by the same package (`@aivo/grade-placement`): a real
  date, not in the future, age 2 to 22.
- **Bad input:** an invalid value is `400 INVALID_DATE_OF_BIRTH` with a
  `detail`, never a 500 or a retryable 503.
- **Storage:** the platform database column is now a `date` (migration
  `0382_learner_dob_grade_placement`, with a down file). It is converted with
  `((date_of_birth AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::date`, which keeps
  the day in any session time zone. The expression first proposed shifted
  birthdays a day in a Los Angeles session; a test now covers that. The web
  app's own store has the same column (`0070`).

**2. Grade suggestion**
- **Package:** `@aivo/grade-placement` is pure and versioned. The suggested
  grade comes from the jurisdiction's kindergarten entry age and cutoff; the
  school year starts on `08-01` by default.
- **Endpoint:** `POST /api/parent/learners/grade-suggestion` returns
  `{ suggestedGrade, alternatives, confidence, ageYears, ageBand, schoolYear,
  ruleVersion, cutoff }`.
- **Confidence:**
  - `default_rule` when the location is unknown, or the source says districts
    decide;
  - `near_cutoff` within 30 days of the cutoff, with the other likely grade;
  - `cutoff_rule` otherwise.
- **Edge cases:** leap-day births turn a year older on 1 March in common
  years; children younger than PreK and learners past grade 12 are covered;
  learners past grade 12 are offered "12" or the transition track.
- **Cutoff data:** 50 states plus DC, each row citing its source and
  retrieval date:
  - **Sources:** ECS 2026, NCES Tables 5.3 (2018) and 1.3 (2020), and statute
    text for UT, NV and NE.
  - **Districts decide (default rule):** MA, NH, NY, OH and PA.
  - **Districts may vary (parent asked once):** NJ, VT and MO keep their cited
    date but carry `districtMayVary`.
  - **ZIP to state:** derived from Census 2020 ZIP areas by a committed,
    reproducible script.
  - Sources and every disagreement between them are in
    `grade-cutoff-sources.md`.

**3. Grade source and consistency**
- **Stored with each learner:** `grade_source`, `grade_school_year`,
  `grade_rule_version` and `grade_needs_confirmation`.
- **Parent choices:** a choice more than one grade from the suggestion is
  accepted and recorded as `parent_override`.
- **No default grade:** the `"Grade 3"` default is gone; a parent request
  with neither grade nor date is `400 GRADE_OR_DOB_REQUIRED`.
- **Grade values:** identity-svc accepts only PreK, K and 1 to 12 (or the
  stored spelling `Grade N`).
- **Not covered:** roster and SIS imports still store their own spellings;
  that path was not part of this work.

**4. Grade ranges**
- The middle-grade mapping is removed. Old band codes give the band's lowest
  grade, as `legacy_band`, with `needsGradeConfirmation`.
- The activation v2 codes are refused with `400 GRADE_RANGE_NOT_ACCEPTED`,
  which tells the client to send a date of birth or an exact grade.
- A contract test sends every grade value a client can send.

**5. Age-based fields from the date of birth**
- The under-13 consent rule and minor status use the real date in
  identity-svc, family-svc and the web. Without a date, the child is still
  treated as under 13 and flagged `needsDateOfBirth`.
- The displayed age and the presentation age band follow age; content still
  follows grade.
- Only guardians receive the date of birth. Other roles get `ageYears` and
  `ageBand`.

**6. New school year**
- **Command:** `pnpm --filter @aivo/identity-svc rollover:school-year`. It is a
  dry run by default; `--apply` writes.
- **Moving up:** each child moves up one grade and keeps their offset from
  the age-expected grade. Grade 12 is flagged instead of moved. A
  per-learner, per-year record makes reruns change nothing.
- **Notice:** the parent gets an in-app notice with a one-tap edit link and no
  date of birth.
- **Schedule:** the CronJob manifest ships with `suspend: true`.

**7. Existing learners**
- **Report:** `pnpm --filter @aivo/identity-svc report:grade-backfill`. It is
  read-only by default and counts, per tenant, learners with no date of
  birth, unknown grade source, and the legacy band and Grade 3 defaults (from
  the web audit log). `--apply-markers` sets `legacy_band` and
  `legacy_default` only.
- **Flags:** every learner read carries `needsGradeConfirmation` and
  `needsDateOfBirth`.

**8. Data lost today**
- `reportedIepStatus` is the single IEP field; `hasIep` is no longer
  forwarded.
- `schoolingMode` is forwarded and stored, in the existing column.
- The welcome-screen terms and guardian confirmations are stored as
  separate, versioned, idempotent records:
  - identity-svc: `/api/users/me/onboarding-confirmations`;
  - web: `/api/parent/onboarding/confirmations`.

**9. Errors**
- identity-svc 4xx answers pass through the BFF with their status and code,
  and `retryable: false`.
- Only 5xx and no answer give `503 IDENTITY_UNAVAILABLE` with
  `retryable: true`.
- The full table is in the wire contract.
- `learner-create-operation.ts` reads `details.retryable`. The retry fix
  (Prompt 2, Part A) should read `error.retryable`.

**10. Consent before baseline**
- The refusal is unchanged.
- `409 COPPA_CONSENT_REQUIRED` now carries `action: "record_consent"`,
  `retryable: false` and `learnerId`, on the BFF gate and the baseline route.

**11. Baseline coverage**
- **Report:** `pnpm assessment:baseline:coverage` writes `baseline-coverage.md`;
  `--check` fails when the doc is stale.
- **Findings:**
  - The approved v2 bank measures every grade from PreK to 12.
  - The v1 bank alone cannot measure K or grades 6 to 12.
  - PreK reads as measurable only because the readiness validator does not
    recognise "PreK", and the bank has no PreK items. This needs a separate
    fix.
- **Unmeasurable grades:** the lesson gate answers `placement_deferred` and
  serves a first lesson at the enrolled grade. A durable marker
  (`placement-deferral/1`) asks for the baseline once the bank covers the
  grade.
- **Older clients** that don't opt in get `ready` with the same lesson.

**12. Prefill**
- `GET /api/parent/onboarding-context` returns the ZIP, country, state,
  district choice, schooling mode, and per learner the grade, grade source,
  the two flags and the communication and response modes.
- It returns no date of birth.

## Privacy checks

- **No date in logs, audit or outbound payloads.** Tests capture identity-svc
  logs (trace level) and audit rows, and the web audit and analytics calls,
  and fail if a date of birth appears.
- **Redaction:** the web audit log redacts every spelling of the date.
- **Outbound:** learner context sent to AI services carries only the age band.
- **One place the date is stored at rest:** identity-svc's idempotency replay
  cache keeps a parent's own create response, date included, inside
  identity-svc's database (`learner_provision_operations`).

## Changes to existing tests (none weakened, skipped or deleted)

- **identity-svc:**
  - Fixtures that created a learner with neither grade nor date now send a
    grade, as the new contract requires.
  - A test that stored an unparseable grade now expects `400 INVALID_GRADE`
    and checks the grade was left unchanged.
- **Date fixtures:** test fixtures in identity-svc, family-svc and
  learning-svc that inserted `new Date(...)` into `date_of_birth` now insert
  the day string.
- **`e2e/tests/baseline-readiness.e2e.spec.ts`:** compared the parked
  session's `itemsAnswered` with every response sent. That count includes
  supported retests, which are deliberately not counted as items. The spec
  had never run in CI, so the expectation was stale. It now checks that every
  independent answer is preserved, and that the total is at least that.

## Tests and commands

All suites ran on the combined branch, one at a time, against a local
Postgres 16 where they need one. Each new test was run against the code
before its change and failed there; the exceptions are noted below.

| Check | Result |
|---|---|
| `@aivo/grade-placement` unit tests | 53/53 |
| identity-svc full suite (Postgres) | 906/906. Its 30 new tests fail on the old code. |
| identity-svc new date tests under `TZ=America/Los_Angeles`, `UTC` and `Asia/Kolkata` | 14/14 each |
| learning-svc full suite (Postgres) | 1099/1099 |
| assessment-svc full suite (Postgres) | 726/726 once the v1 and v2 banks are imported (`pnpm assessment:bank:import`, `:v2`) |
| family-svc full suite (Postgres) | 819 pass, 5 skipped. The 3 failures need a provisioned `app_runtime` role (`AIVO_RLS_RUNTIME_DATABASE_URL`); they predate this branch. |
| web: full `pnpm --filter @aivo/web test` | 938 files passed, 7 skipped, 8,882 tests (before the last web commit). The 21 related files were rerun after it: 205 tests. |
| web `tsc --noEmit` | clean |
| eslint on the 37 web files this PR changes | 0 errors, 8 warnings (hook dependencies, in existing large files) |
| `e2e/tests/onboarding-dob-grade.e2e.spec.ts` (real BFF, local dev server) | 5/5. With only a name, a date of birth and a ZIP: grade, `suggested_auto`, under-13 consent and the age band; an invalid date is 400. |
| `e2e/tests/baseline-readiness.e2e.spec.ts` (`pnpm e2e:baseline-readiness`, real stack) | 16/16 |
| `pnpm db:check:down` | OK |
| `pnpm db:verify:reversibility 3` | passes |
| `pnpm assessment:baseline:coverage --check` | current |
| Typecheck: grade-placement, identity-svc, learning-svc, assessment-svc, family-svc, lesson-shell, ui-state-contracts | clean |

**Fail-before exceptions.**
- **Regression pins:** two web privacy tests (the identity-path request and
  the IEP snapshot) and two baseline guard tests (covered grade, consent
  lock) already passed on the old code. They pin behaviour that must not
  change.
- **New modules:** some new test files import modules that didn't exist
  before, so they can't run on the old code. Their call-site tests were run
  with the source change reverted instead.

**Environment notes.**
- **Shared test database:** assessment-svc's
  `n5-document-retention.test.ts` inserts fixed storage keys, so a second run
  in the same database fails until those rows are removed. This is
  pre-existing and not caused by this branch.
- **Stale builds:** a checkout that built packages on another branch must
  rebuild them (or clear their `dist` folders), because `tsc` does not delete
  stale outputs.

**Not run here:**
- a repo-wide `pnpm typecheck` and `pnpm lint` (touched packages only);
- `next build`;
- `learning-migration-compatibility`, which needs Docker;
- `pnpm i18n:all`, since no messages were added (the copy for Prompt 2 is in
  the wire contract).

**CI:**
- **New job:** a `baseline-readiness` job in `e2e.yml` runs the real stack
  and fails on any skip or fewer than 16 passes. It is not a required check
  yet; making it one is a repository setting.
- **Dependencies:** the PR adds one workspace package,
  `@aivo/grade-placement`, with no runtime dependencies.

## Operator steps (not performed)

1. Import the v2 baseline bank into staging and production (see
   `docs/release`). Until then, children in K and grades 6 to 12 get lessons
   without placement and no learning profile (see open decision 1).
2. Run the backfill report in staging, then production (read-only). Review
   the rows it lists whose stored time was not midnight UTC, then decide on
   `--apply-markers`.
3. Apply migration `0382` through the usual migration workflow. If the
   security PR (#374) merges first, renumber this one after its `0382` to
   `0384`.
4. Set `AIVO_SCHOOL_YEAR_START` if the school year should not start on
   1 August, then unsuspend the rollover CronJob after a dry run.
5. Ask counsel to confirm the purpose wording for collecting the date of
   birth.

## Open decisions

1. **Profile for deferred learners.**
   - **The gap:** a child's learning profile is built only after a finished
     baseline. On a v1-only deployment, a child whose grade cannot be
     measured stops at `missing_brain` before reaching the new lesson path.
   - **The default fix:** import the v2 bank (operator step 1).
   - **The extra option:** let brain-svc build a profile for a learner whose
     placement is deferred, still behind guardian consent and parent approval.
     This needs a decision.
2. **NJ, VT and MO** use their cited state dates and ask the parent once.
   Treating any of them as "districts decide" is a one-line change per state.
3. **New-school-year notices** go to the parent of record only, not
   co-parents. Learners placed two or more years ago are listed for review
   rather than moved.

