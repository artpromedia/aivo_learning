# Launch gates

- **Packet:** L0.
- **Audited tree:** `e636cec9`.
- **Status:** proposal for owner review.

Each criterion below can be checked in one of three ways:

- **Command:** a `pnpm` script whose exit code decides the result.
- **Test:** a named test suite that must pass against the candidate.
- **Signed artefact:** a committed record with a named signer role and a sha256. Where a producer workflow exists, the artefact must come from that workflow run, read back the way `scripts/release/production-certificate.mjs` already reads ops-drill records.

The "Exists?" column says whether the check runs today:

- **yes:** it runs today.
- **extend:** it exists but must be widened by the named packet.
- **build:** the named packet creates it.

A criterion counts as met only when its check passes for the exact candidate commit.

Register rows (`LG-nn`) are in [launch-register.md](launch-register.md).

## 0. Baseline for every stage

| ID | Criterion | Check | Exists? |
|---|---|---|---|
| G0-1 | The adaptive and curriculum invariants stay green. | `pnpm adaptive:no-bypass`, `pnpm curriculum-target:no-bypass`, `pnpm main-brain:invariants`, `pnpm mastery:write-authority` | yes |
| G0-2 | Migrations are reversible. | `pnpm db:check:down`, `pnpm db:verify:reversibility` | yes |
| G0-3 | The static audit battery passes. | `pnpm release:gate` | yes |
| G0-4 | Production configuration fails closed. | `pnpm env:check:production`, with the safety, consent and vendor settings added by L1 to L3 | extend (L1, L2, L3) |
| G0-5 | Public claims are honest. | `pnpm audit:public-claims` reports 0 P0 and 0 P1. It also passes when bound to the readiness model (L5). | extend (L5) |
| G0-6 | The certificate requirements are valid. | `pnpm release:certificate:validate` | yes |

## 1. Stage 1: limited family launch on the web

Stage 1 covers only the subjects and grades D5 names. The rows marked "if …" apply only when decisions N3 to N5 put that feature in scope.

### 1a. Child safety (L1, D1)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-SAF-1 | Every learner input channel passes through the shared screen. | `pnpm learner:safety` fails when a channel in the declared channel inventory bypasses the screen. A planted-bypass test proves the failure. | extend (L1) | LG-01 to LG-03 |
| S1-SAF-2 | Each category and context routes as D1 specifies. | A database test suite for the safety case package, one case per category × {family, district} × severity. | build (L1) | LG-04 |
| S1-SAF-3 | Production refuses to boot without its safety destinations. | `pnpm env:check:production`, plus a boot test per service that sends safety mail or pages. | build (L1) | LG-05 |
| S1-SAF-4 | Safety events page a person, and unacknowledged cases escalate. | `ops-drill-alert-routing.yml` run for the candidate, including a safety route. The drill record is the signed artefact. | extend (L1, L7) | LG-06 |
| S1-SAF-5 | A disclosure drill passes in staging within the D1 response targets. | A signed drill record, `docs/launch/evidence/safety-drill-<date>.json`, from a workflow run, timings included. | build (L1) | LG-08 |
| S1-SAF-6 | The learner reply is age-appropriate and gives crisis resources for the learner's country. | A contract test over the learner safety response fixture, one country per supported locale. | build (L1) | LG-01 |
| S1-SAF-7 | If adult messaging is on: messages are screened, and report and block work. | comms-svc test suite. | build (L1) | LG-07 |

### 1b. Consent, age and retention (L2, D2)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-CON-1 | A forged consent method is rejected. | A route test: a client-supplied `method` returns 400, and consent records only verifier output. | build (L2) | LG-09 |
| S1-CON-2 | One consent ledger, with existing records flagged `method_unverified`. | A migration with up and down passing G0-2, plus a database test over migrated fixtures. | build (L2) | LG-10, LG-11 |
| S1-CON-3 | No child data leaves the platform without the matching scope. | One database test per outbound path (model, OCR, speech-to-text, email content, push), each refusing without the scope. | build (L2, L3) | LG-12 |
| S1-CON-4 | Age band or birth year is captured, and under-13 decisions read it. | Tests in identity-svc and web. | build (L2) | LG-13 |
| S1-CON-5 | The retention sweep runs on schedule and respects legal holds. | A sweep test in a disposable database, plus a staging dry-run receipt. | build (L2) | LG-14 |
| S1-CON-6 | A written security program and a retention policy exist. | A signed artefact: counsel and security approval of the DRAFT documents. | build (L2) | LG-15 |
| S1-CON-7 | Re-consent policy at the deadline is approved. | A signed artefact: owner approval of the policy. | build (L2) | LG-10 |

### 1c. Data flows and vendors (L3, D4)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-DAT-1 | Every vendor used in code or config is in the registry, with its contract status recorded truthfully. | `node scripts/check-subprocessors.mjs`, wired into `pnpm release:gate`. | build (L3) | LG-16, LG-18 |
| S1-DAT-2 | Unverified vendors are off in production. | A config test over the rendered production values. | build (L3) | LG-19 |
| S1-DAT-3 | No direct identifier reaches a model, OCR or speech-to-text provider. | Minimization tests on the IEP parse, OCR, speech-to-text and tutor-chat paths. | build (L3) | LG-20 |
| S1-DAT-4 | Backup location matches the public statements. | `pnpm audit:public-claims`, plus a registry-to-config comparison test. | build (L3) | LG-17 |
| S1-DAT-5 | The subprocessor page is generated from the registry. | A drift test. | build (L3) | LG-21 |
| S1-DAT-6 | Contracts for every active vendor are verified. | A signed artefact: one operator record per vendor, naming the contract document. | operator | LG-16 |

### 1d. AI interaction safeguards (L4, D3)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-AI-1 | AI disclosure, break reminders for minors and crisis protocols are on in every jurisdiction counsel names. | One test per jurisdiction configuration. | build (L4) | LG-22 |
| S1-AI-2 | If tutor chat is on: it refuses to start without a passing chat-safety evaluation for its exact model and prompt version. | A verifier script, modelled on `scripts/ci/verify-lesson-scorecard.mjs`, plus a refusal test. | build (L4) | LG-24 |
| S1-AI-3 | Parents can view and delete every tutor memory store. | An end-to-end test. | extend (L4) | LG-23 |

### 1e. Content and honest catalogue (L5, D5, D6, D9)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-CNT-1 | A learner never receives a pack outside their band. | A tutor-svc test: a grade 10 math learner gets no K pack. | build (L5) | LG-26 |
| S1-CNT-2 | The readiness model matches inventory. | A readiness-service test against the content registry. | build (L5) | LG-27 |
| S1-CNT-3 | No learner hits a dead end, and nothing repeats silently. | A lesson-shell test for exhausted bands. | build (L5) | LG-28 |
| S1-CNT-4 | No claim exceeds the readiness model. | G0-5, bound to the readiness model. | extend (L5) | LG-33 |
| S1-CNT-5 | The tutor is never told to teach in an uncertified language. | A prompt-builder test. | build (L5) | LG-32 |
| S1-CNT-6 | The launch matrix is qualified for every D5 slice. | Certificate condition `coverage.launch-matrix`. | yes | LG-33 |
| S1-CNT-7 | If generated lessons are in scope: the D6 cell has a sealed scorecard. | `node scripts/ci/verify-lesson-scorecard.mjs` | yes | LG-31 |

### 1f. Billing and unit economics (L6, D7, D8)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-BIL-1 | Every AI call is costed by learner, plan and feature. | An ai-svc test over the routing receipts. | extend (L6) | LG-34 |
| S1-BIL-2 | Spend caps survive restarts, and database-failure behaviour is explicit. | An ai-svc test. | extend (L6) | LG-37 |
| S1-BIL-3 | The pricing page, Terms and billing catalogue agree. | `pnpm billing:audit` | extend (L6) | LG-38, LG-39 |
| S1-BIL-4 | Paid plans are metered, and fair use degrades gracefully. | tutor-svc and billing-svc tests. | build (L6) | LG-36 |

### 1g. Operations and certificate (L7)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-OPS-1 | A restore drill passes, with RPO and RTO recorded. | `pnpm backup:restore:verify-receipt` on the staging receipt, then the production receipt (`ops.restore-pitr`). | yes (verifier) | LG-40 |
| S1-OPS-2 | The rollback, alert-routing, incident and capacity drills have run for the candidate. | Certificate `ops.*` conditions. | yes | LG-44 |
| S1-OPS-3 | A load test at Stage 1 volume passes on staging, covering lesson prepare, answer, tutor chat and the safety path. | k6 run record from `ops-drill-capacity-cost.yml`. | extend (L7) | LG-42 |
| S1-OPS-4 | The status page is hosted off the platform. | A smoke check that the status origin resolves outside the cluster. | build (L7) | LG-43 |
| S1-OPS-5 | The Stage 1 certificate has no HOLD. | `pnpm release:certificate -- --stage stage-1` (proposed, section 5). | build (L7) | LG-45 |

### 1h. Delivery (L10, D14)

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S1-DEL-1 | `main` branch protection matches the documented settings. | A committed readback passing `scripts/ci/check-branch-protection.mjs`. | extend (L10) | LG-60 |
| S1-DEL-2 | The release train and rollback plan are documented, and the candidate came through the train. | `docs/devops/release-train.md`, plus the train record for the candidate. | build (L10) | LG-59 |

### 1i. Decisions recorded

S1 requires a signed decision record (section 4) for D1, D2, D4, D5, D7, D8 and D9, and for N1 to N5. It requires D3 where counsel names a jurisdiction. It requires D6 only if generated lessons are in scope.

## 2. Stage 2: mobile

Every Stage 1 criterion, plus:

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S2-MOB-1 | Age signals change behaviour as the law requires, and minors cannot buy without parental consent. | Sandbox tests for Apple Declared Age Range and Google Play Age Signals. | build (L9) | LG-54 |
| S2-MOB-2 | Store listings match the release profile. | The scope gate in `scripts/ci/check-release-scope.mjs`, with tokens extended to "Focus & devices", or a new listing check under `pnpm mobile:store-identity`. | extend (L9) | LG-53, LG-56 |
| S2-MOB-3 | Privacy labels and the Data safety form are generated from the data-flow inventory. | A generator plus a drift test. | build (L9) | LG-57 |
| S2-MOB-4 | Both stores have accepted the resubmission. | A signed artefact: an operator record of App Store and Play acceptance for the build. | operator | LG-55 |
| S2-MOB-5 | Device certifications have run for the candidate. | Certificate `journey.*` device-flow checks and `release.launch-evidence-ledger` `signed_mobile_artifacts`. | yes | LG-45 |
| S2-MOB-6 | D10 and D11 are decided. | Decision records. | build (L0 template) | — |

## 3. Stage 3: district pilots, then district sales

Every Stage 1 criterion, plus:

| ID | Criterion | Check | Exists? | Rows |
|---|---|---|---|---|
| S3-DIS-1 | axe covers every learner, parent, teacher and admin route. | A Playwright axe suite whose route list is derived from the app routers, with a test that fails on an uncovered route. | extend (L8) | LG-46 |
| S3-DIS-2 | A third-party accessibility audit has been done to the D13 standard. | A signed artefact: the auditor's report, plus the ACR approval in `packages/accessibility-evidence/src/approvals.json`. | operator | LG-46 |
| S3-DIS-3 | The contract pack is approved by counsel. | A signed artefact: counsel approval of the NDPA-based DPA and the state exhibits. | operator | LG-47 |
| S3-DIS-4 | Rostering and LMS are verified against live sandboxes. | Execution records from `lms-connector-live.yml` for Clever and ClassLink. LTI 1.3 conformance record. Certificate `journey.curriculum-context`. | extend (L8) | LG-48, LG-49 |
| S3-DIS-5 | District learners route to the district safety designee. | Part of S1-SAF-2, with district settings populated for the pilot tenant. | build (L1) | LG-04 |
| S3-DIS-6 | `district_authority` consent is tied to a signed agreement reference. | Part of S1-CON-1. | build (L2) | LG-09 |
| S3-DIS-7 | A pilot report generates from fixtures, and outcomes are measured. | A report-export test and an intervention-ledger test. | build (L8) | LG-51 |
| S3-DIS-8 | IEP import works for scanned PDFs. | A rendered-manifest test for `OCR_SVC_URL`, plus an import test. | build (L8) | LG-50 |
| S3-DIS-9 | A pilot playbook and ESSA Tier 4 logic model exist. | Documents in `docs/launch/`. | build (L8) | — |
| S3-DIS-10 | D12 and D13 are decided. | Decision records. | build | — |

## 4. Decision records

A decision counts as made when `docs/launch/decisions/<ID>.json` exists. Each record has:

- `id`
- `decision`: the chosen option, in words
- `approverRoles`
- `approvedAt`
- `evidenceRef`: for example a ticket or a signed memo stored outside the repository
- `supersedes`, where one exists

The certificate reads these records the way it reads the scope file. It never infers a decision from code or configuration. No legal conclusion is written into code. Code reads the configured policy that the decision record names.

## 5. Proposed machine-checkable form (not built)

The gates above should become data that `scripts/release/production-certificate.mjs` evaluates. This section is a proposal only. L7 builds it after owner approval.

**Why not the existing scope file?** `docs/release/production-certificate-scope.json` can already remove the `mobile` or `model` component. But every constraint caps the outcome at `PARTIAL_SCOPED` and must expire. That suits a temporary exception. It does not suit a planned staged launch, where Stage 1 without mobile is a full GO for Stage 1, not a partial one.

**Proposal.**

1. **A new file: `docs/release/launch-stages.json`.** It uses schema `aivo.launch-stages/v1`, is data only, and is reviewed like the requirements file. Each stage has:
   - `id`: `stage-1`, `stage-2` or `stage-3`.
   - `extends`: for example `stage-2` extends `stage-1`. The validator rejects a stage that drops a condition its parent requires.
   - `requiredConditions`: ids from `production-certificate-requirements.json`.
   - `requiredJourneyChecks`: journey id and check id pairs. This lets Stage 1 require `journey.family-learning` without its device-flow checks, which move to Stage 2.
   - `conditionalOn`: decision ids that switch groups of conditions on. For example, N3 = "model-served learner paths in scope" turns on `model.*` and the S1-AI-2 gate.
   - `gates`: the new condition kinds below.
2. **Three new condition kinds** in the requirements file. Each names its canonical verifier, as existing conditions do:
   - `static-gate`. It runs a named `pnpm` script in the candidate checkout, in a clean environment, and consumes the exit code and a JSON report. The script must already be in `run-all-audits.mjs`, or be listed in the stage file, so the certificate never re-derives a verdict. Examples: `check-subprocessors`, `learner:safety`, `billing:audit`.
   - `test-suite`. It consumes a vitest or pytest JSON report artefact from a CI run that the Actions API binds to the candidate SHA, as `db.real-postgres-certification` does today. A file on an operator's disk is not evidence.
   - `signed-artefact`. It reads a committed record that has a signer role, `signedAt`, the sha256 of the signed document stored outside the repository, and, where one exists, the producer workflow run. Examples: counsel approvals, store acceptance, vendor contracts, the accessibility audit, and decision records.
3. **CLI.** `release:certificate -- --stage stage-1` filters the requirements to the stage set. It records `stage`, the stage file's sha256 and the resolved decision records in the certificate object. `FULL_GO` then means "GO for that stage", and the Markdown summary says so in its title. With no `--stage`, behaviour stays exactly as it is today: full scope.
4. **Validation.** `release:certificate:validate` checks four things:
   - every stage references real condition and journey ids;
   - every `static-gate` script exists in `package.json`;
   - every `test-suite` names a real workflow job;
   - every `conditionalOn` decision id has a schema.
5. **Freshness.** The requirements `version` must change whenever the file's bytes change. LG-45 shows the file changed while keeping `2026-09-24.int`. Validation should fail when the committed sha256 differs from the sha256 recorded for that version in a small version ledger.
6. **Tests.** These extend `scripts/release/__tests__/production-certificate.test.mjs`:
   - a stage that extends another inherits its conditions;
   - `--stage stage-1` cannot produce GO while any Stage 1 condition is unknown, red, stale or supported only by fixtures;
   - a dropped parent condition fails validation;
   - omitting `--stage` produces output byte-identical to today's for the same inputs.

**What this does not change.** It leaves the single-GO-authority rule, the P01 verdicts as mutation gates, the evidence provenance checks and the scope file exactly as they are.
