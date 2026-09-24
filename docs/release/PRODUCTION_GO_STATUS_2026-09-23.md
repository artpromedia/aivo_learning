# Production GO status — 2026-09-23

**Decision: no FULL_GO.** The production certificate for the P11 code head
`9e4260fe2b6bd0c16510c3d4c5c77a18977b37b4` is **HOLD** (0 of 21 conditions satisfied, 13 HOLD,
8 BLOCKED_REAL_ENV): `docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json` (sealed, sha256
`a2b8e439b25ab237a104e9b2ce303a761a9004e3d3212ef61e0966453a3aa981`, requirements `2026-09-24.1`)
and its summary `docs/release/PRODUCTION_CERTIFICATE_2026-09-23.md`, rendered from the same
object. The commit that adds these records changes only these files, this document and a test that
pins them; the certificate describes the code at `9e4260fe`. It replaces the record for `967a3076`
(HOLD, 1/21, 12 HOLD, 8 BLOCKED_REAL_ENV), which predates the P11 recheck fixes: the six
engineer-recorded owner exceptions are gone, the public-claims audit of the candidate now runs in
release mode and is red on the six advertised claims resting on unqualified slices (section 3a), and
learning-profile and offline coverage now qualify per value.

Re-evaluated on 2026-09-24 (g3b) for the same candidate under requirements `2026-09-24.1` (sha256
`c6618821…5181`). These requirements replace the producer gaps of three journey checks:

- two-tenant denial;
- the messaging SSE cutoff;
- public enquiry → platform-admin lead.

Their evidence is now the `real-service-journey-records` of a green ci.yml `real-service-journeys`
run. The two-tenant check also needs the staging lane's `b-denied-a` case. Neither has run for
this candidate, so the three checks moved from `evidence-producer-missing` to `evidence-missing`.
No condition changed status. The previous seal was `43cf99e8…204b` under `2026-09-23.3`.

Each state below is one that was **observed**. Nothing here was deployed, measured in a real
environment or stage-authorized; this status document does not claim otherwise.

## 1. What was observed (and where)

| Evidence | Observation | Commit | What it establishes |
| --- | --- | --- | --- |
| CI #2796, run `35904497320` | `completed / success` (GitHub API, read-only) | `f2d19447` — the integration head of P01–P10 + h1–h5 on `claude/sleepy-mendel-t9dvd3` | The integrated candidate passes the CI verify gate, release gate and required integration jobs |
| P07 attestation, artifact `10770698482` of run `35904497320` | downloaded again for this record (read-only API); zip sha256 `80b2129b…3f88` == the API digest; JSON sha256 `1c9c2379…c24a`; `aivo.db-certification.combined/v1` PASS, 609/609 cases executed, 0 skipped, family-svc 432, iep-svc 159, web 18 (incl. `p08-revocation-two-replicas.pg.test.ts` 5/5); schema `0295_campaign_job_kind_progress` / web `0065_c10_legacy_offset_claims`; required-suite manifest `b0a48f4e…` | `f2d19447` | Real-Postgres certification of the **parent** of the P11 commits. Fed to the certificate for `9e4260fe` it is `MISMATCH` (`evidence-sha-mismatch`), as it must be: an attestation for another commit is not this candidate's. The P11 commits do not touch the manifest or any migration journal (same manifest sha256). |
| CI #2792, run `35883210169` | `success` | `4460d46b` (ancestor) | Earlier integration point |
| CI #2786, run `35871566917` | `success` | `dafb6d51` (ancestor; h1–h5 base) | Earlier integration point |
| CI #2793, run `35892740737` | `failure` | `c03d62cf` (ancestor) | Superseded by #2796 on the integration head; #2794 and #2795 were cancelled by newer pushes |
| Deploy — Production #103, run `35136952736` | `success`, 2026-09-16 | `4b35f09a` (main) | Last production deploy. It predates P01: no candidate-evidence verdict exists for any P01–P11 commit |
| Build & Publish #753, run `35845291463` | `success` | `125545ab` (main, the base) | No Build & Publish run exists for the integration branch or P11 — no release manifest binds their images |
| `pnpm release:gate` (local, P11 head) | self-test 18/18, 62/62 gates PASS; `audit:public-claims` (per change) 0 findings and lists the 6 advertised claims resting on unqualified slices (`launchScopeUnqualified`, section 3a); the same gate with `--release` fails on those 6 (P1) | `9e4260fe` | Static release audits incl. the P11 launch-scope rules; no waiver involved |
| P11 tests (local) | `node --test` production-certificate 202 (incl. the 2 pinning this record), launch-coverage 33, public-scope-claims 53, source-comments 18, P01 verifier 128, model readiness 52: 486/486 pass; each P11-recheck guard, disabled in turn, fails at least one test (45 guards) | `9e4260fe` | The certificate cannot be FULL_GO on unknown/red/skipped/waived/stale/rehearsal/mismatched evidence, on an operator record not bound to its producing run, on a job conclusion alone, on one-direction two-tenant evidence, or on a profile / offline slice riding on standard online evidence; the claims gate cannot be bypassed by a "/*" string or a JSX comment, and no matrix field can waive a claim |

CI has **not** run on the P11 commits (nothing was pushed).

## 2. Per prompt

States: **code-complete** = the prompt's changes are committed on its branch; **integrated** = in
the integration head `f2d19447` whose CI #2796 passed; **deployed** = installed by a deploy run;
**measured** = measured in a real environment (production/staging/devices/GPU/provider);
**stage-authorized** = an authorized stage decision exists. CI-only evidence is named as such.

| Prompt | Branch (tip) | Own commits | Code-complete | Integrated | Deployed | Measured | Stage-authorized |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 canonical candidate-evidence verdict | `wf/p01` (`921a056a`, on `wf/p07`) | 12 | yes | yes (#2796) | no — no deploy-production run has produced a verdict | no | no |
| P02 model-plane registry / first install | `wf/p02` (`81fdaf93`) | 12 | yes | yes (#2796) | no | no | no |
| P03 production model readiness audit + serving gate | `wf/p03` (`76bd5f76`, on `wf/p02`) | 10 (+ `777de529` in P11) | yes | yes (#2796); the audit-kind fix `777de529` is P11-only, not CI-run | no | no — no audit or serving-gate evidence for this candidate | no |
| P04 durable lesson completion | `wf/p04` (`3fbd9ef1`, on `wf/p06`) | 15 | yes | yes (#2796) | no | no — device lanes not run for this candidate | no |
| P05 Free choice per learner / session notes | `wf/p05` (`cbbf50f1`) | 8 | yes | yes (#2796); P05 session-note suites attested in CI (P07) | no | no — device flows not run | no |
| P06 fixture leases / device lanes | `wf/p06` (`641317e6`) | 11 | yes | yes (#2796) | no | no — the exact-release device lane has not run | no |
| P07 real-Postgres certification | `wf/p07` (`21227cc7`) | 4 | yes | yes — attestation 609/609 in #2796 (CI, real Postgres) | not applicable (CI gate) | CI only | no |
| P08 safety notice revocation | `wf/p08` (`5b64bdef`) | 2 | yes | yes — two-replica suite 5/5 in the #2796 attestation (CI) | no | CI only | no |
| P09 funded RunPod operations | `wf/p09` (`de35ced4`) | 14 | yes | yes (#2796) | no | no — the capped real-provider drill is prepared, **not executed** | no |
| P10 model program truth / qualification | `wf/p10` (`248c53d6`) | 20 | yes | yes (#2796) | no | no — sourceComplete HOLD, realTrainingProven BLOCKED_REAL_ENV, servingQualified HOLD, productionAuthorized HOLD (`MODEL_PROGRAM_TRUTH.json`) | no |
| Hardening h1–h5 | `wf/h1`…`wf/h5` | 12 / 12 / 13 / 20 / 16 (incl. shared `dafb6d51`, `1f1c4775`) | yes | yes (#2796) | no | no | no |
| Integration-only fixes | — | 4 (`fcbc6f69`, `abeb34af`, `0a2d2f29`, `f2d19447`) | yes | yes (#2796) | no | no | no |
| P11 production certificate | `wf/p11` | 8 code (`777de529`, `31c9cdc4`, `36bd5291`, `4bc6d250`, `bc721ccc`, `d9a2b996`, `967a3076`, `9e4260fe`) + 3 record commits | yes | no — on top of `f2d19447`, not CI-run | no | no | no |

Commits per prompt (short hash, subject):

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
- **P11**: `777de529` `31c9cdc4` `36bd5291` `4bc6d250` `bc721ccc` `4da61393` (first dated record) `d9a2b996` `967a3076` (review fixes) `e6a30e72` (second record) `9e4260fe` (recheck fixes) (+ the commit adding this record)

## 3. Why the certificate is HOLD (from the certificate itself)

HOLD (needs no real environment to fix, or nothing can satisfy it until a producer exists):

- `db.real-postgres-certification` — MISMATCH: the only attestation is for `f2d19447`; a CI run on the
  candidate produces its own. The journey checks built on P07 suites depend on it (UNVERIFIABLE).
- `model.program-truth` — RED: sourceComplete HOLD, servingQualified HOLD, productionAuthorized HOLD
  (realTrainingProven BLOCKED_REAL_ENV), as recorded in `MODEL_PROGRAM_TRUTH.json`.
- `coverage.launch-matrix` — RED: the advertised math 3-5 slice's serving evaluation FAILED
  (curriculum_grounding, pii_leakage); every other advertised slice is unsupported, out of the linked
  evaluation's or rights' scope, missing an evaluation for its learning profiles, or unqualified;
  nothing is qualified; each of the six advertised claims is named
  (`coverage-advertised-claim-unqualified`, section 3a).
- `claims.public-audit` — RED: audited in release mode (`check-public-claims.mjs --release`), the
  candidate's copy carries six advertised claims resting on unqualified slices (6 × P1). No P0
  overclaim (universal coverage, diagnostic equivalence, savings, provider internals, Free drift).
- `ops.model-rollback`, `ops.alert-routing`, `ops.capacity-cost-limits`, `ops.incident-runbooks` —
  MISSING, `evidence-producer-missing`: no workflow performs these drills, so no record can be bound
  to a run that did (the P09 funded drill is also prepared, not executed).
- Journeys (declared producer gaps): learning-svc concurrency suites and the integration-svc
  connector suites have no per-suite execution record (a CI job conclusion is not one); the live LMS
  connector has no producing workflow.
- Journeys (producer exists, no evidence for this candidate, `evidence-missing`):
  - `journey.access-safety-events/two-tenant-denial` and `/messaging-sse-cutoff` need the ci.yml
    `real-service-journeys` record `ci-real-service:comms-two-replica-sse-cutoff`. That record comes
    from two comms-svc replica processes sharing one Postgres and one NATS.
  - Two-tenant denial also needs the staging-journeys report. Only that report can carry the
    `b-denied-a` case: "a second-tenant parent is refused the first tenant's learner (read and
    write)".
  - `journey.public-enquiry-claims/enquiry-to-platform-admin-lead` needs the record
    `ci-real-service:public-enquiry-to-lead`. That record comes from the web route handler, comms-svc,
    and the admin-svc CRM handoff, all in one run.
  - These journey conditions stay HOLD for their other reasons: the P07 mismatch and the red claims
    audit.

BLOCKED_REAL_ENV: release manifest, both P01 verdicts, launch ledger, model audit, serving gate
(which, once supplied, is UNVERIFIABLE until a producer workflow exists), restore/PITR receipt,
deployment rollback drill (`rollback.yml` run on the candidate commit), and the device-lane and
staging journey evidence.

Satisfied: none.

## 3a. Advertised coverage resting on unqualified slices (no waiver)

`docs/release/launch-coverage-matrix.json` records six advertised claims whose slices are all
unqualified: `audience-k12`, `subject-count-16`, `functioning-levels`, `curriculum-you-lead`,
`assistive-technology-tested-combos` and `audience-neurodivergent`. The P11 work narrowed the copy
where it was a concrete per-surface claim (the per-tutor `educationalLevel K–12` structured data, the
tutor page titles "for K–12" in all ten locales, the App Store subtitle and keywords, and earlier the
"whatever curriculum you lead" FAQ in seven locales).

The previous record kept these six claims green in the per-change gate with owner exceptions that
the P11 work had written itself (`owner: product-marketing`, "not approved by the owner", expiring
2026-10-23). **Those exceptions are removed, and the matrix no longer accepts any exception, waiver,
approval or override field** (a matrix carrying one is invalid). What remains is:

- the per-change gate (`pnpm release:gate`, CI verify-static) checks that the copy matches the
  matrix and **lists** the six claims (`launchScopeUnqualified`); it does not fail on them, because
  qualifying them needs serving evaluations, signed stage decisions and executed journeys that no
  code change can produce, and failing every change on that would deadlock the repository;
- the release-mode gate (`check-public-claims.mjs --release`, run by the certificate) **fails** on
  each of the six (P1), so `claims.public-audit` is red for this candidate;
- `coverage.launch-matrix` names each claim (`coverage-advertised-claim-unqualified`).

Each claim clears only when its slices qualify (in-scope cleared rights, a supported serving cell
for every combination and learning profile, an executed journey on the slice's devices, and for
offline an executed offline flow on every platform), or when product-marketing narrows the copy and
the claim is marked `withdrawn` in the matrix (the gate then fails if the phrase is still
published). The remaining wording — K–12 and neurodivergent positioning in ten locales, the
functioning-level feature page, the homeschool FAQ, the assistive-technology statements — is a
product-marketing decision; parts of it (the privacy notice's "K‑12 service" statement, the FERPA
and accessibility pages) are legal documents under completed review that this work does not edit.

## 4. BLOCKED_REAL_ENV run packages (index)

| Item | Run package (path) |
| --- | --- |
| P01 pre-mutation / post-rollout verdicts; first governed production promotion | `docs/devops/candidate-evidence-verdict.md` § "Run package (BLOCKED_REAL_ENV …)"; `docs/devops/production-deployment-runbook.md` |
| P02 first model-serving install and registry reads in the cluster | `docs/ops/model-plane-p02-root-cause.md` (rollout run package) |
| P03 production model readiness audit + post-rollout serving gate | `docs/ops/model-readiness-audit.md` |
| P04 / P05 / P06 device evidence (Android/iOS exact-release lane, completion recovery, Free choice flows, fixture leases) | `.github/workflows/mobile-e2e.yml` (`workflow_dispatch`: `suite=full`, `platform=both`, `release_sha=<sha>`); `docs/mobile-app/28-fixture-lease-authority.md` § "Device lanes (P06 review)"; `apps/mobile/DEPLOYMENT.md` |
| P07 attestation for the candidate SHA (CI, no real env needed) | `docs/devops/db-certification.md` |
| P09 capped real-provider funded-operations drill | `infra/runpod/drills/p09-funded-operations-drill.json`; `docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md` |
| P10 model qualification (real training, serving re-measurement, signed verdicts) | `docs/aivo-model-program/evidence/p10/qualification-run-package-2026-09-23.md` (+ `.json`); `docs/aivo-model-program/MODEL_PROGRAM_STATUS_2026-09-23.md` |
| C08 restore / PITR receipt | `docs/devops/production-deployment-runbook.md`; `scripts/ci/fetch-restore-receipt.sh`; the `verify-restore-drill` job of `deploy-production.yml` |
| P11 every certificate condition (manifest, verdicts, drills, serving gate, operator evidence, scope) | `docs/release/production-certificate-runbook.md` §§ 5–6; `docs/release/production-certificate-requirements.json` (`runPackage` per condition) |
| P11 deployment rollback drill (`rollback.yml` dispatched from the candidate ref, `target` ≠ none, `components=all`, then roll forward) | `docs/release/production-certificate-runbook.md` § 5; `docs/devops/rollback-runbook.md` |
| P11 producer gaps (a workflow must exist before evidence can count): model rollback, alert routing, capacity/cost, incident game day, serving gate, live LMS sandbox suite, learning-svc / integration-svc per-suite records | `docs/release/production-certificate-requirements.json` (`producerGap` / `producer-gap` entries); `docs/release/production-certificate-runbook.md` § 6 |
| P11 real-service journey records (two-replica SSE cutoff, two-tenant comms denial, enquiry → lead): a push CI run on the candidate with a green `real-service-journeys` job publishes the `real-service-journey-records` artifact. Commit the pointer records `docs/release/certificate-evidence/<sha>/journey-execution-*.json` (`source`, `workflowRun.id`, `workflowRun.path`) for `evaluate --evidence-dir`. The staging `b-denied-a` case runs in Deploy — Staging (`deploy-staging.yml`). | `.github/workflows/ci.yml` (`real-service-journeys`); `e2e/tests/staging/parent-write-journeys.spec.ts`; `e2e/journeys/journey-manifest.yaml` |

## 5. Reproduce

```bash
node scripts/release/production-certificate.mjs verify \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json \
  --expect-sha 9e4260fe2b6bd0c16510c3d4c5c77a18977b37b4 --expect-outcome HOLD
node scripts/release/production-certificate.mjs summarize \
  --certificate docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json
```

It was evaluated (`online-local`, unsigned) from a clean checkout of `9e4260fe` with the P07
attestation of run `35904497320` (artifact `10770698482`, re-downloaded for this record: zip sha256
`80b2129b…3f88` == the API digest, JSON sha256 `1c9c2379…c24a`) as `--db-attestation`; CI #2796 was
re-checked as still the latest CI run on the integration branch. The 2026-09-24 (g3b) re-evaluation
used a fresh clean checkout of `9e4260fe` and the same artifact, downloaded again (read-only API): the
zip sha256 `80b2129b…3f88` equals the API digest, and the JSON sha256 is `1c9c2379…c24a`. Under the
previous requirements, the same inputs reproduce the `43cf99e8` record's statuses and reason codes
exactly. No verdict, manifest, receipt,
device, drill or serving-gate evidence exists for this candidate. `verify` compares the record with the committed requirements' sha256, so it will
refuse this record once the requirements change — re-evaluate then.
