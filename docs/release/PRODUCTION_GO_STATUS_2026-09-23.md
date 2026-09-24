# Production GO status — 2026-09-23 (integration of g1–g4, 2026-09-24)

**Decision: no FULL_GO.** The production certificate for the integration code head
`82ffb400f86e0196c4f14b65a45bd4e0c2b7e6bd` is **HOLD** (0 of 21 conditions satisfied, 9 HOLD,
12 BLOCKED_REAL_ENV): `docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json` (sealed, sha256
`c28826d67041da01cf8326626292232962c6f87d99d52667ecfbf801d41336c6`, `online-local`, unsigned) and its
summary `docs/release/PRODUCTION_CERTIFICATE_2026-09-23.md`, rendered from the same object. It was
evaluated under the **one merged requirements document** `2026-09-24.int` (sha256
`013da0e528039da7e449263b8b5f434a82a930ed987bd8c61fb6844224a25426`). g1 and g3b had each written
their own `2026-09-24.1`, and g2 had written up to `.3`. The merged document keeps every branch's
producer and gap changes.

`82ffb400` is the g3a head `db87ac90` with the four reviewed branches merged in this order: g4
`d92ef82a`, g1 `8331c3ef`, g2 `a50ea5f5`, g3b `937ee2d6`. It also carries the integration commits
listed in section 2. The commit that adds these records changes only these files, this document,
the certificate runbook's record paragraph and the tests that pin the record. The certificate
describes the code at `82ffb400`.

It replaces the g3a record for `01e5731e`: HOLD, 0/21, 13 HOLD, 8 BLOCKED_REAL_ENV, requirements
`2026-09-23.5`, seal `1e5d59d5…184c`. What moved:
- **Drills.** g2 declared producer workflows for the model-rollback, alert-routing, capacity/cost
  and incident drills. Those four conditions moved from HOLD (`evidence-producer-missing`) to
  BLOCKED_REAL_ENV (`evidence-missing`): a drill has to run in a real environment.
- **Serving gate.** model.serving-gate also has a producer now (a `run_serving_gate=true` dispatch
  of `model-production-readiness.yml`).
- **Journeys.** g3b gave the two-tenant, two-replica SSE and enquiry-to-lead checks a CI producer:
  the `real-service-journeys` job. They now HOLD on a CI record the candidate lacks, not on a
  declared gap.
- **Remaining gap.** Only one producer gap is left: `journey.curriculum-context/lms-connector-live`.

**The pushed integration branch moved on during this work.** `claude/sleepy-mendel-t9dvd3` is now at
`7758c26a`, which is db87ac90 plus g5 (`a2c52d5c` `75f2b76b` `bd05a14e` `810fae4c`) plus a
billing-svc fix, `7758c26a`. CI #2805 on it was queued when checked. None of that is in `82ffb400`.
Merging the two gives a new SHA. That merge needs its own CI run and a fresh certificate, because
this record is bound to `82ffb400`.

Each state below is one that was **observed**. Nothing here was deployed, measured in a real
environment or stage-authorized, and this document does not claim otherwise.

## 1. What was observed (and where)

| Evidence | Observation | Commit | What it establishes |
| --- | --- | --- | --- |
| CI #2796, run `35904497320` | `completed / success` (GitHub API, read-only) | `f2d19447`, the integration head of P01–P10 + h1–h5 | The integrated P01–P10 candidate passes the CI verify gate, release gate and required integration jobs |
| CI #2800, run `35933406632` | `completed / success` | `3241c5d0`, the P11 record head | P11 passes CI. It is the **newest completed successful** CI run on the branch, so it is the one used for this record |
| P07 attestation, artifact `10781927583` of run `35933406632` | Downloaded again for this record through the Actions API, read-only. Zip sha256 `80ad9fdc87a3448bb1a4503a6f7f5a1e85628c6aeb39069a1568e3f231c00220` equals the API digest. JSON sha256 `1931cde0a05737a55feaef287815ed0ad5da04e0fed701546e154920a266711c`. PASS, 609/609 executed, 0 skipped (family-svc 432, iep-svc 159, web 18). Schema `0295_campaign_job_kind_progress`. Manifest `b0a48f4e…` | `3241c5d0` | Given to the certificate for `82ffb400`, it is `MISMATCH` (`evidence-sha-mismatch`), as it must be. The record names every reason: another commit, another required-suite manifest (`82ffb400`'s is `b6f1736b…`), family-svc's `p08-family-stand-in-contract.test.ts` absent, and no learning-svc or integration-svc attestation |
| CI #2802, run `35946696636` | `completed / cancelled` | `db87ac90`, the pushed g3a head | **Not a successful run, so its attestation is not used.** `verify-test` hit its 55-min timeout: it ran 02:18:39 → 03:13:59, the last flushed turbo task ended at 02:41:51, and a vitest worker was still alive when the job was cancelled. `verify` then failed and `cross-platform-status` was skipped. Every other job passed, including `db-certification-family`, `-iep`, `-web`, `-learning` and `-integration` and the `db-certification` fan-in. On #2800 `verify-test` took 40.7 min. The slow or hanging task is not named in the available log tail (section 5) |
| CI #2805, run `35952070076` | `queued` at 03:35 | `7758c26a` (g5 + billing-svc fix, pushed separately) | Not part of this integration (see the header) |
| Deploy — Production #103, run `35136952736` | `success`, 2026-09-16 | `4b35f09a` (main) | The last production deploy. It predates P01, so no candidate-evidence verdict exists for any P01–P11 or g commit |
| Build & Publish #753, run `35845291463` | `success` | `125545ab` (main, the base) | No Build & Publish run exists for the integration branch, so no release manifest binds its images |
| Local, `82ffb400`, script suites | `node --test`, one file at a time: every `scripts/ci/__tests__` file, 43/44 files green. The exception is `copy-selector-ratchet`, which fails as it already does on main (section 5). `verify-candidate-evidence` 159, `production-mutation-graph` 48, `db-certification` 95, `e2e-certification` 28, `ops-drill` 21, `model-serving-gate-workflow` 12, `model-production-readiness` 57. `scripts/release/__tests__`: production-certificate 231, launch-coverage 33, public-scope-claims 53, source-comments 18 | `82ffb400` | Local evidence only, not CI |
| Local, `82ffb400`, gates | `pnpm release:gate` 62/62 PASS. `production-certificate.mjs validate` passes. `db-certification.mjs check-manifest` passes (family-svc 80, iep-svc 34, web 6, learning-svc 36, integration-svc 12 suites). `check-reusable-workflow-permissions` passes. `actionlint` over every workflow is clean. `check-journey-manifest` passes | `82ffb400` | Static gates |
| Local, `82ffb400`, real Postgres 16 | P07 learning-svc leg (`db-certification.mjs run`): PASS, 191/191, 36 suites, 0 skipped, including g4's tenant-row suite at 14/14. tutor-svc 1032/1032, including g4's tenant rows. billing-svc 334/334. entitlement-runtime 14/14. comms-svc two-replica SSE cutoff with NATS: 4/4. Web enquiry to lead, `AIVO_REQUIRE_REAL_SERVICE_JOURNEYS=1`: 2/2, and the whole enquiry dir 15/15. admin-svc lead suites 22/22. model-serving P02/P03 + serving gate, `AIVO_REQUIRE_REAL_DB=1`: 188/188. Mobile planner node tests 62/62. Web and learning-svc `tsc` clean. integration-svc without a DB, as verify-test runs it: 439 passed, 79 skipped, 31 s, no hang | `82ffb400` | Local evidence only, not CI. The certificate never counts it |

CI has **not** run on `82ffb400` or on any g1, g2, g3b or g4 commit: nothing was pushed from this
integration.

## 2. Per prompt and per group

States:
- **code-complete**: the changes are committed on their branch.
- **integrated**: merged into a head whose CI passed. The "wf/int" rows are merged locally into
  `82ffb400`, which CI has not run.
- **deployed**: installed by a deploy run.
- **measured**: measured in a real environment (production, staging, devices, GPU or provider).
- **stage-authorized**: an authorized stage decision exists.
CI-only evidence is named as such.

| Prompt / group | Branch (tip) | Code-complete | Integrated | Deployed | Measured | Stage-authorized |
| --- | --- | --- | --- | --- | --- | --- |
| P01 candidate-evidence verdict | `wf/p01` (`921a056a`) | yes | yes (#2796) | no: no deploy-production run has produced a verdict | no | no |
| P02 model-plane registry / first install | `wf/p02` (`81fdaf93`) | yes | yes (#2796) | no | no | no |
| P03 model readiness audit + serving gate | `wf/p03` (`76bd5f76`) | yes | yes (#2796) | no | no: no audit or serving-gate evidence for this candidate | no |
| P04 durable lesson completion | `wf/p04` (`3fbd9ef1`) | yes | yes (#2796) | no | no: device lanes not run. The staging root cause is not identified | no |
| P05 Free choice per learner / session notes | `wf/p05` (`cbbf50f1`) | yes | yes (#2796) | no | no | no |
| P06 fixture leases / device lanes | `wf/p06` (`641317e6`) | yes | yes (#2796) | no | no: the exact-release device lane has not run | no |
| P07 real-Postgres certification | `wf/p07` (`21227cc7`) | yes | yes: 609/609 in #2796 and #2800 (CI) | not applicable (CI gate) | CI only | no |
| P08 safety notice revocation | `wf/p08` (`5b64bdef`) | yes | yes: 5/5 two-replica in the #2800 attestation (CI) | no | CI only | no |
| P09 funded RunPod operations | `wf/p09` (`de35ced4`) | yes | yes (#2796) | no | no: the capped real-provider drill is prepared, **not executed** | no |
| P10 model program truth / qualification | `wf/p10` (`248c53d6`) | yes | yes (#2796) | no | no (`MODEL_PROGRAM_TRUTH.json`: sourceComplete HOLD, realTrainingProven BLOCKED_REAL_ENV, servingQualified HOLD, productionAuthorized HOLD) | no |
| Hardening h1–h5 | `wf/h1`…`wf/h5` | yes | yes (#2796) | no | no | no |
| P11 production certificate | `wf/p11` (`3241c5d0`) | yes | yes (#2800) | no | no | no |
| g3a: P07 learning/integration legs, P08 real-route contract, LMS connector suites (P07/P08/P11) | `wf/g3a` (`db87ac90`) | yes | pushed. CI #2802 was cancelled (verify-test timeout) with all five DB legs green, so not integrated by the definition above | not applicable (CI gate) | no | no |
| g1: P01 approval re-checks, model-traffic hold, candidate_sha binding, single GO authority | `wf/g1` (`8331c3ef`) | yes | wf/int (`82ffb400`), not CI-run | no | no | no |
| g2: P01/P03/P11 committed model scope, serving-gate producer, ops-drill producers | `wf/g2` (`a50ea5f5`) | yes | wf/int, not CI-run | no | no: no drill or serving gate has run | no |
| g3b: P11 two-tenant, two-replica SSE, enquiry to lead real-service journeys | `wf/g3b` (`937ee2d6`) | yes | wf/int, not CI-run | no | no: local runs only | no |
| g4: P05 entitlement-runtime tenant rows, P06 test-plan digest + served SHAs | `wf/g4` (`d92ef82a`) | yes | wf/int, not CI-run | no | no | no |
| g5: scheduler leader lock, fail-closed internal job triggers | `wf/g5` (`810fae4c`) + `7758c26a` | yes | **not in wf/int.** Pushed on the integration branch (`7758c26a`), CI #2805 queued | no | no | no |
| Integration (this work) | `wf/int` (`82ffb400` + record) | yes | not CI-run | no | no | no |

Commits (short hash):

- **P01**: `921a056a` `a3a1660c` `4517dcce` `4a065575` `81a2c4bc` `342578e4` `b436f7f3` `0025584f` `b57945db` `fc6708b0` `af1d24d0` `40657ee8`
- **P02**: `81fdaf93` `d9d3cfe8` `2c0848c5` `fb865b1e` `a7bd6da7` `d3c92bca` `9803e620` `09df6861` `25d42088` `180ee89a` `257c4a15` `ddafb28e`
- **P03**: `76bd5f76` `287572c2` `3d21b023` `5a95f721` `a3225381` `62e6789a` `30cc837e` `416e3d2b` `096ccd64` `90013831`
- **P04**: `3fbd9ef1` `c9e6edfd` `4ebb4c60` `7c0994d2` `07654047` `71106363` `40acb208` `db6ba689` `985b6cf1` `29be5504` `b5aabeb8` `c902c694` `5e5a7e4d` `df9c26d4` `14591820`
- **P05**: `cbbf50f1` `ec96a253` `4a6eb606` `28e01bd2` `3de8fe8c` `e163e50d` `273862bd` `6260ee6c`
- **P06**: `641317e6` `8edd500c` `63e390c5` `fed2f87d` `8ffa805c` `fdbbe032` `adc2723d` `e476f5e4` `b93616f0` `2f733aae` `0dca30fe`
- **P07**: `21227cc7` `f80c1d5f` `165a3c9e` `05af02e8`
- **P08**: `5b64bdef` `c81696e4`
- **P09**: `de35ced4` `f2816c55` `32e92540` `a9bf3a04` `9d809ff7` `ae8e0ddc` `3d2a7faf` `2685fbdc` `1e522a74` `239978d8` `465d5ff5` `5a714022` `b39ad213` `7eeec621`
- **P10**: `248c53d6` `94b12959` `1bb84cd8` `07df9aa4` `8ad8e284` `f31f213c` `41054761` `a7e2821d` `9437efe7` `73705703` `d539a6c9` `ff44cd1f` `b66bcf8c` `0effa8fb` `4941fd71` `e0a5e211` `4d8951c3` `8fa0ec59` `c4e758b3` `e4a8ac2a`
- **h1**: `937d4ecc` `51f1f9df` `c86ff4ec` `b627f684` `1f35538a` `5fd092ba` `b00b66a5` `1eaa0628` `1f0bac0c` `61642ca4`
- **h2**: `844b0ec3` `c60f923c` `7af970b6` `d4a41cf7` `48b6c9a8` `e63fd76a` `6aeb2125` `e756138b` `72845208` `5e411390`
- **h3**: `dc2f0239` `2a9fb8ce` `751c8c62` `fc2c70de` `d0193da3` `eefd34df` `f465b2c7` `a8ae47c2` `31dc7b25` `05c5c59e` `98e7f74a`
- **h4**: `52e88f4a` `c6733159` `c4c00b96` `b11339a7` `6fb62af4` `a3bc1bed` `1bdf1bf6` `ec69b0ba` `d2c81ce0` `30bfe932` `27f531ed` `499ba50d` `7a34927c` `09da980e` `278da01c` `23ae0769` `2a718ee2` `2f58d201`
- **h5**: `d21b8b2d` `93396b79` `c1e949a3` `a90d13bd` `a3fdddeb` `1d5ae255` `2b334ced` `f0aaa109` `76e9d5fc` `d0ca94b8` `70d075c1` `2fb17228` `5cce1c1b` `86053988`
- **shared hardening base**: `dafb6d51` `1f1c4775`
- **P11**: `777de529` `31c9cdc4` `36bd5291` `4bc6d250` `bc721ccc` `4da61393` (first dated record), `d9a2b996` `967a3076` (review fixes), `e6a30e72` (second record), `9e4260fe` (recheck fixes), `3241c5d0` (third record)
- **g1**: `9b89b475` `dc13dd80` `68312daf` `c4b838fa` `c726c77d` `8331c3ef`
- **g2**: `426cae06` `8cd6ac97` `58ab50c7` `078eae9a` `acb036ce` `37414c15` `abc6e767` `0cef73f1` `65b9654b` `e3510254` `a50ea5f5`
- **g3a**: `65e978bb` `b6cbb99e` `dbc4211b` `18078809` `b5a4008e` `0a3b78aa` `740b2df9` `35157b96` `01e5731e`, plus the record `db87ac90`
- **g3b**: `dd194e41` `6b4e94f4` `87880660` `fcaefbf7` `ee4575dd` `8c5bdc0f` `79df69fc` `92d95d25` `937ee2d6`
- **g4**: `15359179` `fa9b15e9` `1b8ad934` `273e8534` `e66c526d` `d92ef82a`
- **g5**: `a2c52d5c` `75f2b76b` `bd05a14e` `810fae4c` (`wf/g5`), plus `7758c26a` (billing-svc fail-closed internal job triggers, pushed with it). **Not in wf/int.**
- **integration (wf/int)**:
  - merges `72bcd14f` (g4), `b5c33d68` (g1), `1bf233c1` (g2), `baeb0a72` (g3b);
  - `6c75a709`: the g4 learning-svc tenant-row suite now goes through the strict gate and is a
    required suite of the P07 learning leg. Without this, the merged manifest drifted;
  - `19c9d68d`: the release policy requires the g3a learning/integration legs, with every suite's
    floor pinned, and the g3b `real-service-journeys` job;
  - `35f6e1e1`: the P01 mutator watch can name a workflow by file, which was g2's follow-up;
  - `c29ce23f`: verify-static runs the Android image-install, secret-preflight and
    release-manifest suites, which no workflow ran before;
  - `82ffb400`: one merged requirements version, `2026-09-24.int`, and runbook sync;
  - plus the commit adding this record.

## 3. Why the certificate is HOLD (from the certificate itself)

HOLD (9). These need no real environment to fix, or a CI run on the candidate would produce the
evidence:

- `db.real-postgres-certification`: MISMATCH. The only attestation from a successful run is for
  `3241c5d0`. It predates the learning-svc and integration-svc legs and the g3a manifest. A green CI
  run on the candidate produces its own attestation (section 4). The journey checks built on P07
  suites depend on it, and are UNVERIFIABLE.
- `model.program-truth`: RED. sourceComplete, servingQualified and productionAuthorized are HOLD,
  and realTrainingProven is BLOCKED_REAL_ENV, as recorded in `MODEL_PROGRAM_TRUTH.json`.
- `coverage.launch-matrix`: RED. The advertised math 3-5 slice's serving evaluation FAILED
  (curriculum_grounding, pii_leakage). Every other advertised slice is unsupported, out of scope,
  rights-limited or unevaluated. Each of the six advertised claims is named (section 3a).
- `claims.public-audit`: RED. Audited in release mode, the candidate's copy carries six
  advertised claims resting on unqualified slices (6 × P1). No P0 overclaim.
- `journey.family-learning`, `journey.formal-iep`: UNVERIFIABLE. They depend on the P07
  attestation for the candidate, and on device and staging evidence.
- `journey.curriculum-context`: UNVERIFIABLE. It holds the **only remaining declared producer gap**,
  `lms-connector-live`: no workflow runs the gated Google Classroom suite with sandbox credentials.
- `journey.access-safety-events`: UNVERIFIABLE. `two-tenant-denial` and `messaging-sse-cutoff` are
  MISSING. They name the `ci-real-service:comms-two-replica-sse-cutoff` record, a CI artifact that
  needs no real environment, and two-tenant also names the staging report. Neither declares a
  producer gap any more (g3b).
- `journey.public-enquiry-claims`: RED. `public-claims-honest` depends on the red claims audit.
  `enquiry-to-platform-admin-lead` is MISSING its `ci-real-service:public-enquiry-to-lead` record.

BLOCKED_REAL_ENV (12):
- the release manifest
- both P01 verdicts
- the launch ledger
- the production model audit
- the serving gate (MISSING: no `run_serving_gate=true` run for the candidate)
- the restore/PITR receipt
- the deployment rollback drill
- the four g2 drills: model rollback (staging only), alert routing, capacity/cost (also needs the
  executed P09 funded drill) and incident game day

None of these has a producing run for this candidate.

Satisfied: none.

## 3a. Advertised coverage resting on unqualified slices (no waiver)

`docs/release/launch-coverage-matrix.json` records six advertised claims whose slices are all
unqualified: `audience-k12`, `subject-count-16`, `functioning-levels`, `curriculum-you-lead`,
`assistive-technology-tested-combos` and `audience-neurodivergent`.

The P11 work narrowed the copy wherever it was a concrete per-surface claim:
- the per-tutor `educationalLevel K–12` structured data;
- the tutor page titles "for K–12" in all ten locales;
- the App Store subtitle and keywords;
- earlier, the "whatever curriculum you lead" FAQ in seven locales.

No exception, waiver, approval or override field exists: a matrix carrying one is invalid. The
claims are handled in three places:
- **Per-change gate** (`pnpm release:gate`, CI verify-static). It **lists** the six claims but
  does not fail on them. Qualifying a claim needs serving evaluations, signed stage decisions and
  executed journeys, and no code change can produce those.
- **Release-mode gate** (`check-public-claims.mjs --release`, run by the certificate). It
  **fails** on each of the six (P1), so `claims.public-audit` is red for this candidate.
- **Certificate.** `coverage.launch-matrix` names each claim.

**Product decision pending (product-marketing, not engineering).** The public positioning still
rests on unqualified slices:
- neurodiverse / neurodivergent learners and K–12 across all ten locales (for example the tutor
  metaDescription "Built for neurodiverse K–12 learners");
- "16 subjects";
- the functioning-level feature page;
- the homeschool "curriculum you lead" FAQ;
- the assistive-technology statements.

FULL_GO is impossible until one of two things happens. Either the slices qualify (cleared rights,
a supported serving cell for every combination and learning profile, and an executed journey on
the slice's devices). Or product-marketing narrows the copy and marks the claim `withdrawn` in the
matrix; the gate then fails if the phrase is still published. Legal documents under completed
review (the privacy notice's "K‑12 service" statement, the FERPA and accessibility pages) are not
edited by engineering.

## 4. BLOCKED_REAL_ENV run packages (index)

| Item | Run package |
| --- | --- |
| CI evidence for the candidate (**no real env**): P07 attestation with all five legs, and the P11 real-service journey records | Push the candidate (wf/int merged with `7758c26a`) to `claude/sleepy-mendel-t9dvd3`. `ci.yml` then publishes `db-certification-attestation` (legs family, iep, web, learning and integration) and `real-service-journey-records` (`journey-execution-comms-two-replica-sse-cutoff.json`, `journey-execution-public-enquiry-to-lead.json`). Next, `gh run download <run> -n db-certification-attestation` and commit the journey pointers under `docs/release/certificate-evidence/<sha>/`. Finally, re-evaluate: `production-certificate.mjs evaluate --sha <sha> --candidate-root . --db-attestation <json> --evidence-dir docs/release/certificate-evidence/<sha>`. Expected: `db.real-postgres-certification` SATISFIED, and the two-tenant (CI half), SSE and enquiry checks no longer MISSING their CI records |
| P01 pre-mutation / post-rollout verdicts; the first governed production promotion | `docs/devops/candidate-evidence-verdict.md` § "Run package (BLOCKED_REAL_ENV …)"; `docs/devops/production-deployment-runbook.md`. `gh workflow run deploy-production.yml -f git_sha=<sha>`. The post-rollout decision is `ROLLOUT_VERIFIED[_PARTIAL]`, never a GO (g1) |
| P02 first model-serving install and registry reads | `docs/ops/model-plane-p02-root-cause.md` |
| P03 production model readiness audit + post-rollout serving gate (g2 producer) | `gh workflow run model-production-readiness.yml -f environment=production -f candidate_sha=<sha> -f release_scope=committed -f required_pools=committed -f run_serving_gate=true`, after the traffic activation. Commit the `serving-gate.json` pointer (`docs/ops/model-readiness-audit.md` §9). The committed model scope is `approved-stock` / `aivo-tutor` (`scripts/ci/production-release-scope.json`) |
| P04 / P05 / P06 device evidence, with the g4 test-plan digest and served SHAs | `mobile-e2e.yml` `workflow_dispatch`: `suite=full`, `platform=both`, `release_sha=<sha>`. Each certification now carries the executed plan's digest and seed-preflight's served-service SHAs (`docs/mobile-app/28-fixture-lease-authority.md`). This run also reads the new `lesson-complete-error-code-` / `-ref-` markers against the learning-svc logs to identify the P04 staging root cause |
| P09 capped real-provider funded-operations drill | `infra/runpod/drills/p09-funded-operations-drill.json`; `docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md` |
| P10 model qualification | `docs/aivo-model-program/evidence/p10/qualification-run-package-2026-09-23.md` (+ `.json`) |
| C08 restore / PITR receipt | `scripts/ci/fetch-restore-receipt.sh`; the `verify-restore-drill` job of `deploy-production.yml` |
| Deployment rollback drill | `gh workflow run rollback.yml --ref <candidate ref> -f environment=staging -f target=both -f components=all`, then roll forward and commit the pointer record (`docs/release/production-certificate-runbook.md` §5) |
| g2 ops drills (dispatch-only, Environment-gated, `ops-drill-<kind>` artifacts) | `docs/ops/ops-drills.md` §§2–5: `ops-drill-model-rollback.yml` (staging only), `ops-drill-alert-routing.yml`, `ops-drill-capacity-cost.yml` (+ the P09 drill), `ops-drill-incident-exercise.yml` (one run per listed runbook, each gate approved by a person other than the dispatcher) |
| Live LMS connector (still a **producer gap**) | Source work first: a workflow that runs `services/integration-svc/src/__tests__/google-classroom-live.gated.test.ts` with provider sandbox credentials, declared as the producer. Then a run of it. Or a scope constraint in `docs/release/production-certificate-scope.json` |
| Every certificate condition | `docs/release/production-certificate-runbook.md` §§5–6; `docs/release/production-certificate-requirements.json` (`runPackage` per condition) |

## 5. Open findings (outside this integration's scope)

1. **CI #2802 on `db87ac90` was cancelled: `verify-test` timed out at 55 min.** On #2800 it took
   40.7 min. The last flushed output is the learning-svc task at 02:41:51. A vitest worker and
   turbo were still alive at cancellation, so a vitest package was still running or hung. That
   package is not identified from the available log tail. Locally, integration-svc's vitest without
   a DB finishes in 31 s. The next CI run on the candidate has to show whether this is a regression
   or runner variance.
2. **Pre-existing on main `125545ab`:** `scripts/ci/__tests__/copy-selector-ratchet.test.mjs` fails.
   The cause is `e2e/tests/ui/admin-school-learners.ui.spec.ts`, with 5 `getByText` calls where the
   baseline allows 4, and `e2e/tests/ui/learner-today-review.ui.spec.ts`, with 2 where 0 are
   allowed. Both come from `d4589150`. No workflow runs the ratchet, and it is deliberately not wired
   until the specs or the baseline are fixed.
3. **Stale doc.** `docs/devops/production-deployment-runbook.md` §4 still says the reusable
   deploy workflows "do not yet re-check the verdict inside the job (follow-up)". g1 (`9b89b475`)
   made `reusable-deploy.yml` and `reusable-helm-deploy.yml` re-check it after their approvals.
4. **Migration approval re-check.** `migrate-production` (`reusable-db-migrate.yml`) re-checks
   nothing after its own approval. This residual is documented in
   `docs/devops/candidate-evidence-verdict.md`.
5. **Model-rollback drill in production.** The drill stays staging-only. Since `35f6e1e1`, a
   watch entry without `workflowId` is watched by its file name, so opening production no longer
   needs the workflow on main first. It is still one reviewed change, and it is not made here: the
   watch entry, the dispatch choice, `DRILLS`, the production credential with Environment approval,
   and the certificate title (`docs/ops/ops-drills.md`).
6. **g2 residuals** (`docs/ops/ops-drills.md`, `docs/ops/model-readiness-audit.md`):
   - The paging route still accepts only the shared `INTERNAL_SERVICE_TOKEN`; there is no
     drill-scoped identity.
   - The kill-switch store's first read on a cold replica is not safe under a race: it fails
     closed, transiently.
   - The GitHub `job_workflow_ref` trust rule for mutation scopes is an operator check, not code.
7. **Live LMS connector.** `journey.curriculum-context/lms-connector-live` is the only remaining
   declared producer gap.
8. **P04 root cause.** The staging root cause of the lesson-save failure is still not identified.
   Finding it needs the exact-release device lane (section 4).
9. **Unpinned certificate workflow id.** `production-certificate.yml` has never run on `main`, so
   `CERTIFICATE_WORKFLOW` is pinned by path only, with no numeric id (g1 runbook).
10. **Conservative status wording.** `MODEL_PROGRAM_TRUTH.json` keeps sourceComplete HOLD with
    wording that the P10 changes were not CI-verified. CI #2796 (`35904497320`, `f2d19447`) ran
    `ml-validate`, `python-validate (model-serving-svc)` and `model-program-integration` to success.
    The truth file is the model program owner's record and is not edited here. It stays HOLD on its
    runner-image gate either way.
11. **Remote branch not integrated.** The integration branch on GitHub (`7758c26a`: g5 + billing-svc)
    and wf/int have to be merged. The certificate must then be re-evaluated for the merged SHA.

## 6. Reproduce

```bash
node scripts/release/production-certificate.mjs verify \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json \
  --expect-sha 82ffb400f86e0196c4f14b65a45bd4e0c2b7e6bd --expect-outcome HOLD
node scripts/release/production-certificate.mjs summarize \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json
```

How the record was made:
- Evaluated `online-local` and unsigned: no token and no HMAC key exist here, so its provenance
  is none (hash-only). A HOLD needs no provenance.
- Evaluated from a clean checkout of `82ffb400`, with the P07 attestation of CI #2800 as
  `--db-attestation` (artifact `10781927583`, downloaded read-only; digests in section 1).
- Before using it, CI #2802 and #2805 were checked; neither is a completed successful run.
- No verdict, manifest, receipt, device, drill, serving-gate or journey-record evidence exists for
  this candidate.
- `verify` compares the record with the sha256 of the committed requirements. It will refuse this
  record once the requirements change, and the record must then be re-evaluated.
