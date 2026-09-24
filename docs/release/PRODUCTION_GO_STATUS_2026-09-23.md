# Production GO status — 2026-09-23 (integrated head `e940c7a6`, 2026-09-24)

**Decision: no FULL_GO.** The production certificate for the integrated code head
`e940c7a6f7835071b407a1e468256fe4f071f925` is **HOLD**: 1 of 21 conditions satisfied, 6 HOLD,
14 BLOCKED_REAL_ENV. The record is `docs/release/PRODUCTION_CERTIFICATE_2026-09-24.json` (sealed,
sha256 `62e8ee3c457e696e9a81a5a746a818475a9b2754305bd29e75b3b8bd3b5e44c7`, `online-local`,
unsigned), and its summary `docs/release/PRODUCTION_CERTIFICATE_2026-09-24.md` is rendered from the
same object. It was evaluated under the merged requirements document `2026-09-24.int` (sha256
`013da0e528039da7e449263b8b5f434a82a930ed987bd8c61fb6844224a25426`).

`e940c7a6` is the pushed head of `claude/sleepy-mendel-t9dvd3`. It contains:
- the integration of g1–g4 (`82ffb400`) and its record commit `5310f6f3`;
- the remote head `7758c26a`, which is g3a (`db87ac90`), g5 (`a2c52d5c` `75f2b76b` `bd05a14e`
  `810fae4c`) and the billing-svc fail-closed fix (`7758c26a`);
- the merge of those two, `f8116de8`, which had no conflicts;
- the identity-svc test fix `e940c7a6` (section 5).

**CI #2807 (run `35957323141`) on `e940c7a6` is `completed / success`.** 27 jobs passed, 6 were
skipped and none failed. The passing jobs include all five P07 legs and the `db-certification`
fan-in, `real-service-journeys`, `migration-cycle`, `release-gate`, `verify-test` (26.6 min) and
`verify`. Its P07 attestation is the certificate's only satisfied condition:
`db.real-postgres-certification`, PASS, 887/887 executed, 0 skipped.

What moved from the `82ffb400` record (HOLD, 0/21, 9 HOLD, 12 BLOCKED_REAL_ENV, seal
`c28826d6…6711c`, kept as `PRODUCTION_CERTIFICATE_2026-09-23`):
- **P07.** `db.real-postgres-certification` went from MISMATCH to SATISFIED: the attestation is
  for this commit, this required-suite manifest (`b6f1736b…`), and all five legs.
- **Journeys that needed P07.** `journey.family-learning` and `journey.formal-iep` went from
  UNVERIFIABLE (HOLD) to MISSING (BLOCKED_REAL_ENV). Their P07 suites are satisfied, and what they
  still lack is only real-environment evidence: the P01 verdicts, the device lanes and the staging
  report.
- **CI journey records.** `journey.access-safety-events` stays UNVERIFIABLE and
  `journey.public-enquiry-claims` stays RED. The SSE-cutoff and enquiry-to-lead records of CI #2807
  were supplied (both PASS: 4/4 and 2/2). The evaluator reads an operator-named record's producing
  run back through the Actions API only in an evaluation with `--run <deploy-production run id>`
  and a read token, which is the `production-certificate.yml` path. This evaluation had neither, so
  the certificate marks both `evidence-unverifiable` and does not count them (section 3).

Each state below is one that was **observed**. Nothing here was deployed, measured in a real
environment or stage-authorized, and this document does not claim otherwise.

## 1. What was observed (and where)

| Evidence | Observation | Commit | What it establishes |
| --- | --- | --- | --- |
| CI #2796, run `35904497320` | `completed / success` (GitHub API, read-only) | `f2d19447`, the integration head of P01–P10 + h1–h5 | The integrated P01–P10 candidate passes the CI verify gate, release gate and required integration jobs |
| CI #2800, run `35933406632` | `completed / success` | `3241c5d0`, the P11 record head | P11 passes CI. Its attestation was the input of the `82ffb400` record, and is superseded by #2807's |
| P07 attestation, artifact `10781927583` of run `35933406632` | Downloaded again for the `82ffb400` record through the Actions API, read-only. Zip sha256 `80ad9fdc87a3448bb1a4503a6f7f5a1e85628c6aeb39069a1568e3f231c00220` equals the API digest. JSON sha256 `1931cde0a05737a55feaef287815ed0ad5da04e0fed701546e154920a266711c`. PASS, 609/609 executed, 0 skipped (family-svc 432, iep-svc 159, web 18). Schema `0295_campaign_job_kind_progress`. Manifest `b0a48f4e…` | `3241c5d0` | Given to the certificate for `82ffb400`, it was `MISMATCH` (`evidence-sha-mismatch`), as it must be. That record names every reason: another commit, another required-suite manifest (`82ffb400`'s is `b6f1736b…`), family-svc's `p08-family-stand-in-contract.test.ts` absent, and no learning-svc or integration-svc attestation. Not used for the `e940c7a6` record |
| CI #2802, run `35946696636` | `completed / cancelled` | `db87ac90`, the pushed g3a head | **Not a successful run, so its attestation is not used.** `verify-test` hit its 55-min timeout: it ran 02:18:39 → 03:13:59, the last flushed turbo task ended at 02:41:51, and a vitest worker was still alive when the job was cancelled. `verify` then failed and `cross-platform-status` was skipped. Every other job passed, including `db-certification-family`, `-iep`, `-web`, `-learning` and `-integration` and the `db-certification` fan-in. On #2800 `verify-test` took 40.7 min. The slow or hanging task is not named in the available log tail (section 5) |
| CI #2805, run `35952070076` | `completed / failure` | `7758c26a` (g3a + g5 + billing-svc fix) | One job failed: `migration-cycle`. identity-svc's "the sid binding survives token refresh" got 401 at its first step, because the test minted its bearer with a 1 s TTL and JWT `exp` has whole-second resolution. The same suite passed in that run's `billing-integration` job. Fixed in `e940c7a6` (section 5). `verify-test` passed in 48.2 min, so the #2802 timeout did not recur. Not a successful run, so its attestation is not used |
| **CI #2807, run `35957323141`** | **`completed / success`** (GitHub API, read-only): 27 passed, 6 skipped, 0 failed | **`e940c7a6`, the integrated head** | The integrated head passes every CI job, including `verify-test` (26.6 min), `migration-cycle`, `release-gate`, `real-service-journeys`, the five P07 legs and `verify`. It is the newest completed successful CI run on the branch and the one used for the `e940c7a6` record |
| P07 attestation, artifact `10791795237` of run `35957323141` | Downloaded read-only through the Actions API. Zip sha256 `7af5ce9b567006fa06546049d5bd2809b9bb8dc6a7339b504aff0ad93ca8ee5b` equals the API digest. JSON sha256 `6d5cad991e29f7a721cd27229deaf2d88c02b167a1455b0d12da7e8752c9d3f3`. PASS, 887/887 executed, 0 skipped, 168 suites: family-svc 440 (80 suites), iep-svc 159 (34), web 18 (6), learning-svc 191 (36), integration-svc 79 (12). Subject `e940c7a6`, job `db-certification`, tracked tree clean. Manifest `b6f1736b…`. Schemas `0295_campaign_job_kind_progress` (db) and `0065_c10_legacy_offset_claims` (web) | `e940c7a6` | `db.real-postgres-certification` SATISFIED, the record's only satisfied condition. P08's `p08-revocation-two-replicas.pg.test.ts` 5/5 and `p08-family-stand-in-contract.test.ts` 8/8 are in it, and so is P05's `session-notes-client-shape.test.ts` 12/12 |
| Real-service journey records, artifact `10790718816` of run `35957323141` | Downloaded read-only; zip sha256 `afff7f5886a6d2c9238e00524248ee3660f2487ae7f5f381fe8c1538e60769af`. `journey-execution-comms-two-replica-sse-cutoff.json`: 4/4 passed. `journey-execution-public-enquiry-to-lead.json`: 2/2 passed. Both name sha `e940c7a6` and run `35957323141` | `e940c7a6` | Supplied to the certificate, which marks both `evidence-unverifiable`: a file on an operator's disk is not evidence. The producing run is read back only by an evaluation with `--run <deploy-production run id>` and an Actions read token (the `production-certificate.yml` path), which needs a deploy-production run for the candidate |
| Deploy — Production #103, run `35136952736` | `success`, 2026-09-16 | `4b35f09a` (main) | The last production deploy. It predates P01, so no candidate-evidence verdict exists for any P01–P11 or g commit |
| Build & Publish #753, run `35845291463` | `success` | `125545ab` (main, the base) | No Build & Publish run exists for the integration branch, so no release manifest binds its images |
| Local, `82ffb400`, script suites | `node --test`, one file at a time: every `scripts/ci/__tests__` file, 43/44 files green. The exception is `copy-selector-ratchet`, which fails as it already does on main (section 5). `verify-candidate-evidence` 159, `production-mutation-graph` 48, `db-certification` 95, `e2e-certification` 28, `ops-drill` 21, `model-serving-gate-workflow` 12, `model-production-readiness` 57. `scripts/release/__tests__`: production-certificate 231, launch-coverage 33, public-scope-claims 53, source-comments 18 | `82ffb400` | Local evidence only, not CI |
| Local, `82ffb400`, gates | `pnpm release:gate` 62/62 PASS. `production-certificate.mjs validate` passes. `db-certification.mjs check-manifest` passes (family-svc 80, iep-svc 34, web 6, learning-svc 36, integration-svc 12 suites). `check-reusable-workflow-permissions` passes. `actionlint` over every workflow is clean. `check-journey-manifest` passes | `82ffb400` | Static gates |
| Local, `82ffb400`, real Postgres 16 | P07 learning-svc leg (`db-certification.mjs run`): PASS, 191/191, 36 suites, 0 skipped, including g4's tenant-row suite at 14/14. tutor-svc 1032/1032, including g4's tenant rows. billing-svc 334/334. entitlement-runtime 14/14. comms-svc two-replica SSE cutoff with NATS: 4/4. Web enquiry to lead, `AIVO_REQUIRE_REAL_SERVICE_JOURNEYS=1`: 2/2, and the whole enquiry dir 15/15. admin-svc lead suites 22/22. model-serving P02/P03 + serving gate, `AIVO_REQUIRE_REAL_DB=1`: 188/188. Mobile planner node tests 62/62. Web and learning-svc `tsc` clean. integration-svc without a DB, as verify-test runs it: 439 passed, 79 skipped, 31 s, no hang | `82ffb400` | Local evidence only, not CI. The certificate never counts it |

CI never ran on `82ffb400` itself. g1, g2, g3b and g4 were first run by CI as part of `e940c7a6`
(#2807). The local rows above are for `82ffb400`; the `e940c7a6` local checks are in section 6.

## 2. Per prompt and per group

States:
- **code-complete**: the changes are committed on their branch.
- **integrated**: merged into a head whose CI passed. Every row is now in `e940c7a6`, and CI #2807
  passed on it.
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
| P07 real-Postgres certification | `wf/p07` (`21227cc7`) | yes | yes: 609/609 in #2796 and #2800; five legs, 887/887 in #2807 (CI) | not applicable (CI gate) | CI only | no |
| P08 safety notice revocation | `wf/p08` (`5b64bdef`) | yes | yes: 5/5 two-replica in the #2800 and #2807 attestations (CI) | no | CI only | no |
| P09 funded RunPod operations | `wf/p09` (`de35ced4`) | yes | yes (#2796) | no | no: the capped real-provider drill is prepared, **not executed** | no |
| P10 model program truth / qualification | `wf/p10` (`248c53d6`) | yes | yes (#2796) | no | no (`MODEL_PROGRAM_TRUTH.json`: sourceComplete HOLD, realTrainingProven BLOCKED_REAL_ENV, servingQualified HOLD, productionAuthorized HOLD) | no |
| Hardening h1–h5 | `wf/h1`…`wf/h5` | yes | yes (#2796) | no | no | no |
| P11 production certificate | `wf/p11` (`3241c5d0`) | yes | yes (#2800) | no | no | no |
| g3a: P07 learning/integration legs, P08 real-route contract, LMS connector suites (P07/P08/P11) | `wf/g3a` (`db87ac90`) | yes | yes (#2807). #2802 on `db87ac90` alone was cancelled (verify-test timeout, section 5) | not applicable (CI gate) | CI only | no |
| g1: P01 approval re-checks, model-traffic hold, candidate_sha binding, single GO authority | `wf/g1` (`8331c3ef`) | yes | yes (#2807) | no | no | no |
| g2: P01/P03/P11 committed model scope, serving-gate producer, ops-drill producers | `wf/g2` (`a50ea5f5`) | yes | yes (#2807) | no | no: no drill or serving gate has run | no |
| g3b: P11 two-tenant, two-replica SSE, enquiry to lead real-service journeys | `wf/g3b` (`937ee2d6`) | yes | yes (#2807: `real-service-journeys` passed, SSE 4/4, enquiry 2/2) | no | CI only; the certificate cannot yet read the records back (header) | no |
| g4: P05 entitlement-runtime tenant rows, P06 test-plan digest + served SHAs | `wf/g4` (`d92ef82a`) | yes | yes (#2807) | no | no | no |
| g5: scheduler leader lock, fail-closed internal job triggers | `wf/g5` (`810fae4c`) + `7758c26a` | yes | yes (#2807). #2805 on `7758c26a` failed only on the identity-svc test fixed in `e940c7a6` | no | no | no |
| Integration | `82ffb400` + `5310f6f3`, merged with `7758c26a` as `f8116de8`, + `e940c7a6` | yes | yes (#2807) | no | no | no |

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
- **g5**: `a2c52d5c` `75f2b76b` `bd05a14e` `810fae4c` (`wf/g5`), plus `7758c26a` (billing-svc fail-closed internal job triggers, pushed with it).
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
  - `5310f6f3`: the `82ffb400` record;
  - `f8116de8`: merge of the remote head `7758c26a` (g3a record + g5 + billing-svc), no conflicts;
  - `e940c7a6`: the identity-svc step-up test gets a real token lifetime (section 5);
  - plus the commit adding the `e940c7a6` record.

## 3. Why the certificate is HOLD (from the certificate itself)

Satisfied (1): `db.real-postgres-certification`, from the CI #2807 attestation for `e940c7a6`
(section 1).

HOLD (6). These need no real environment to fix:

- `model.program-truth`: RED. sourceComplete, servingQualified and productionAuthorized are HOLD,
  and realTrainingProven is BLOCKED_REAL_ENV, as recorded in `MODEL_PROGRAM_TRUTH.json`.
- `coverage.launch-matrix`: RED. The advertised math 3-5 slice's serving evaluation FAILED
  (curriculum_grounding, pii_leakage). Every other advertised slice is unsupported, out of scope,
  rights-limited or unevaluated. Each of the six advertised claims is named (section 3a).
- `claims.public-audit`: RED. Audited in release mode, the candidate's copy carries six
  advertised claims resting on unqualified slices (6 × P1). No P0 overclaim.
- `journey.curriculum-context`: MISSING, HOLD class. It holds the **only remaining declared producer
  gap**, `lms-connector-live`: no workflow runs the gated Google Classroom suite with sandbox
  credentials. `adult-supplied-plans-no-district` is SATISFIED from the family-svc leg.
- `journey.access-safety-events`: UNVERIFIABLE. `two-tenant-denial` and `messaging-sse-cutoff`
  name the `ci-real-service:comms-two-replica-sse-cutoff` record. CI #2807 produced it (4/4), but
  this evaluation could not read its run back through the Actions API, so it is
  `evidence-unverifiable`. two-tenant also needs the staging report and the P01 lanes.
  `role-scope-revocation` and `safety-notice-revocation` are SATISFIED from the P07 legs.
- `journey.public-enquiry-claims`: RED. `public-claims-honest` depends on the red claims audit.
  `enquiry-to-platform-admin-lead` is UNVERIFIABLE for the same read-back reason (the record
  itself is 2/2).

BLOCKED_REAL_ENV (14):
- the release manifest
- both P01 verdicts
- the launch ledger
- the production model audit
- the serving gate (MISSING: no `run_serving_gate=true` run for the candidate)
- the restore/PITR receipt
- the deployment rollback drill
- the four g2 drills: model rollback (staging only), alert routing, capacity/cost (also needs the
  executed P09 funded drill) and incident game day
- `journey.family-learning` and `journey.formal-iep`. Their P07 checks are satisfied
  (`durable-completion-recovery` and `simultaneous-submissions` from the learning-svc leg; IEP
  `version-binding-human-decision`, `consent-revocation` and `concurrency-stale-unauthorized` from
  the iep-svc leg). What they still lack is the P01 lanes of a deploy-production run, the device
  certifications and the staging journey report.

None of these has a producing run for this candidate.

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
| CI evidence for the candidate (**no real env**): P07 attestation with all five legs, and the P11 real-service journey records | **Produced by CI #2807 for `e940c7a6`** (section 1). The P07 attestation is consumed and SATISFIED. The two journey records are read back through the Actions API only when the certificate is evaluated with `--run <deploy-production run id>` and a read token (`production-certificate.yml`; runbook §4). So they are counted once a deploy-production run for the candidate exists. Commit the pointers under `docs/release/certificate-evidence/<sha>/` and pass `--evidence-dir` then. Expected: the SSE, two-tenant (CI half) and enquiry checks are no longer UNVERIFIABLE. Each still depends on its non-CI evidence |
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

## 5. Open findings

1. **Resolved: CI #2802's `verify-test` timeout was a one-off.** #2802 on `db87ac90` was
   cancelled when `verify-test` hit its 55-min timeout (on #2800 it took 40.7 min). It did not
   reproduce locally: all 60 turbo tasks passed, including 6371 web tests, and integration-svc's
   vitest without a DB finished in 31 s. The next runs passed `verify-test`: #2805 on `7758c26a`,
   which contains `db87ac90`, took 48.2 min, and #2807 took 26.6 min. No change was made for it.
   If it recurs, the next step is to name the slow package from the full job log.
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
11. **Resolved: the remote branch is integrated.** `7758c26a` (g3a record + g5 + billing-svc) was
    merged with the `82ffb400` integration as `f8116de8`, with no conflicts. CI #2807 passed on the
    result (`e940c7a6`), and the certificate was re-evaluated for it.
12. **Fixed in this integration: billing-svc internal job triggers failed open** (`7758c26a`).
    `/internal/jobs/:jobName/run-now` skipped authentication whenever `AIVO_INTERNAL_SECRET` was
    unset. Production and staging refuse to boot without the secret, but the route did not. It now
    matches admin-svc's g5 contract:
    - 503 `internal_secret_unconfigured` when no secret (or an empty one) is configured;
    - 401 on a missing or wrong header, compared in constant time, before any job lookup.

    Covered by `services/billing-svc/tests/internal-jobs-auth.test.ts` (5 tests).
13. **Fixed in this integration: identity-svc step-up test flake** (`e940c7a6`). CI #2805's
    `migration-cycle` failed "the sid binding survives token refresh" at its first step. The test
    minted its bearer with a 1 s TTL, and JWT `exp` has whole-second resolution, so the token could
    lapse before `initiate` ran on a loaded runner. The bearer now lives 4 s, and the test waits
    until the token's own `exp` has passed. Every assertion is unchanged (401 expired, 403 foreign
    session, 200 re-minted).
14. **CI journey records are read back only on the deploy path.** The certificate counts the
    `real-service-journeys` records only when it is evaluated with `--run <deploy-production run
    id>` and an Actions read token (`production-certificate.yml`). A CI-green candidate without a
    deploy-production run therefore keeps those checks UNVERIFIABLE. This is by design, since
    those journeys also need the P01 lanes of that run, and it is not changed here.

## 6. Reproduce

```bash
node scripts/release/production-certificate.mjs verify \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-24.json \
  --expect-sha e940c7a6f7835071b407a1e468256fe4f071f925 --expect-outcome HOLD
node scripts/release/production-certificate.mjs summarize \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-24.json
# the superseded record for 82ffb400 still verifies:
node scripts/release/production-certificate.mjs verify \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json \
  --expect-sha 82ffb400f86e0196c4f14b65a45bd4e0c2b7e6bd --expect-outcome HOLD
```

How the `e940c7a6` record was made:
- Evaluated `online-local` and unsigned: no token and no HMAC key exist here, so its provenance
  is none (hash-only). A HOLD needs no provenance.
- Evaluated from a clean checkout of `e940c7a6`. The inputs were two artifacts of CI #2807, both
  downloaded read-only with their digests checked (section 1):
  - `--db-attestation`: the P07 attestation;
  - `--journey-execution` (×2): the two real-service journey records.
- The record names every input exactly as it was passed. The evidence files were passed by
  relative path (`ci-run-35957323141/…`). The candidate checkout was passed as
  `/home/user/candidate-e940c7a6`, which appears in the claims-audit source.
- Before using them, CI #2807 was checked: `completed / success` on `e940c7a6`, the newest CI
  run on the branch.
- No verdict, manifest, receipt, device, drill or serving-gate evidence exists for this candidate.
- `scripts/release/__tests__/production-certificate.test.mjs` pins the record: seal, rendering,
  outcome, counts, the one satisfied condition, and why the journey records are not counted.
- `verify` compares the record with the sha256 of the committed requirements. It will refuse this
  record once the requirements change, and the record must then be re-evaluated.

Local checks on `e940c7a6` with the record added:
- `scripts/release/__tests__`: production-certificate 233, launch-coverage 33, public-scope-claims
  53, source-comments 18.
- `production-certificate.mjs validate` passes. `verify` passes for both dated records.
- `pnpm release:gate`: 62/62 PASS.
- `check-reusable-workflow-permissions` passes, and `actionlint` over every workflow is clean.
- `db-certification.mjs check-manifest` passes (80 / 34 / 6 / 36 / 12 suites).
