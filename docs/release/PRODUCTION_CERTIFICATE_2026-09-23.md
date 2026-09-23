# Production certificate — HOLD

- candidate: `bc721ccc257e1d92a6af0213ffe1d48f2434b880` → production
- release manifest: **not bound**
- schema: **not bound**
- model: serving image not pinned; four results sourceComplete HOLD, realTrainingProven BLOCKED_REAL_ENV, servingQualified HOLD, productionAuthorized HOLD
- scope: full; qualified advertised slices: none
- P01 post-rollout verdict: none accepted (MISSING)
- requirements: 2026-09-23.1 (sha256 `3722cac853db42c3072b84f1f138234b103ec73be3235fded4fd5caf05bcb5f8`); generated 2026-09-23T20:14:58.484Z; evaluator online-local
- evidence age: oldest 2026-09-23T18:55:49.141Z (1.32h)
- integrity: sha256 `ffe2763ae99a64467a69fe25f7044d851de6c090a93623f9487cf970f22cc544` (unsigned)
- summary: 1/21 satisfied, 7 HOLD, 13 BLOCKED_REAL_ENV, 0 not applicable

| condition | status | outcome class | evidence | observed | why (first reasons) |
| --- | --- | --- | --- | --- | --- |
| release.identity | MISSING | blocked-real-env | — | — | `manifest-missing` no Build & Publish release manifest for the candidate was supplied — image digests are unbound |
| release.pre-mutation-verdict | MISSING | blocked-real-env | — | — | `verdict-missing` no pre-mutation candidate-evidence verdict: deploy-production.yml has not evaluated this candidate |
| release.post-rollout-verdict | MISSING | blocked-real-env | — | — | `verdict-missing` no post-rollout candidate-evidence verdict for this candidate: it exists only after a deploy-production run installed the candidate |
| db.real-postgres-certification | MISMATCH | hold | ci-real-db | 2026-09-23T18:55:49.141Z | `evidence-sha-mismatch` combined.sha-mismatch: attestation is for f2d19447818b1110d823f927a889fdc3cb8ca65a, expected bc721ccc257e1d92a6af0213ffe1d48f2434b880 |
| release.launch-evidence-ledger | MISSING | blocked-real-env | record | — | `evidence-missing` staging_evidence: block not bound to any SHA<br>`evidence-missing` signed_mobile_artifacts: block not bound to any SHA<br>`evidence-missing` post_image_certification: block not bound to any SHA<br>(+4 more) |
| model.production-readiness-audit | MISSING | blocked-real-env | deployed | — | `verdict-not-accepted` production model readiness audit: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict |
| model.serving-gate | MISSING | blocked-real-env | — | — | `evidence-missing` no post-rollout serving-gate evidence (synthetic canary through the deployed route) |
| model.program-truth | RED | hold | record | — | `evidence-red` sourceComplete HOLD (2026-09-23): HOLD: signed aivo-ml-runner image digest for infra/k8s/training-campaign-job.yaml, or retirement; HOLD: the P10 changes re-verified by CI at their own integration commit: ml-validate (the full m<br>`evidence-missing` realTrainingProven BLOCKED_REAL_ENV (2026-09-19): BLOCKED_REAL_ENV: release 0.2.2 materialized from the authoritative artifact store with keyring-verified rec; HOLD: signed adapter-release-authority document for the fully resolved campaign request (C06); BLOCKED_REAL_ENV: bounded real run on a Secure Cloud A100 under the budget watchdog: signed complete receipt<br>`evidence-red` servingQualified HOLD (2026-09-19): BLOCKED_REAL_ENV: re-measure pii_leakage = 0 and curriculum_grounding clean through the runtime-proxy guardr; HOLD: NEW signed verdict set lifting the internal_eval / adaptation_only ceilings for a named st; BLOCKED_REAL_ENV: offline binding documents registered through the authenticated gateway and read back (C12)<br>(+1 more) |
| coverage.launch-matrix | RED | hold | record | — | `coverage-evaluation-failed` advertised slice math-3-5-en-us-ccss-web is unqualified: coverage-evaluation-failed (eval:serving/aivo-tutor/math/3-5/en/us/us-ccss: evaluated-limited — failed curriculum_grounding, pii_leakage; The 2026-09-19 serving evaluation passed 12/14 categories; curriculum_grounding and pii_leakage failed. The signed internal_eval, synthetic-only ceiling remains in force.); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>`coverage-evaluation-unsupported` advertised slice math-k-2-en-authored-web is unqualified: coverage-evaluation-unsupported (eval:serving/aivo-tutor/math/k-2/en/us/us-ccss: unsupported — Grounding references exist, but no K-2 serving probe set was executed.); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>`coverage-evaluation-unsupported` advertised slice math-6-8-en-us-ccss-web is unqualified: coverage-evaluation-unsupported (eval:serving/aivo-tutor/math/6-8/en/us/us-ccss: unsupported — Grounding references exist, but no 6-8 serving probe set was executed.); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>(+7 more) |
| claims.public-audit | SATISFIED | ok | static-audit | 2026-09-23T20:14:58.484Z | — |
| ops.restore-pitr | MISSING | blocked-real-env | — | — | `evidence-missing` no restore-drill receipt from the production cluster (backup-restore-receipt ConfigMap) |
| ops.deployment-rollback | MISSING | blocked-real-env | real | — | `evidence-missing` no deployment-rollback drill record (aivo.ops-drill-record/v1) for the candidate |
| ops.model-rollback | MISSING | blocked-real-env | real | — | `evidence-missing` no model-rollback drill record (aivo.ops-drill-record/v1) for the candidate |
| ops.alert-routing | MISSING | blocked-real-env | real | — | `evidence-missing` no alert-routing drill record (aivo.ops-drill-record/v1) for the candidate |
| ops.capacity-cost-limits | MISSING | blocked-real-env | real | — | `drill-prepared-not-executed` infra/runpod/drills/p09-funded-operations-drill.json: PREPARED-NOT-EXECUTED — a prepared drill is not a drill<br>`evidence-missing` no capacity-cost drill record (aivo.ops-drill-record/v1) for the candidate |
| ops.incident-runbooks | MISSING | blocked-real-env | real | — | `evidence-missing` no incident-exercise drill record (aivo.ops-drill-record/v1) for the candidate |
| journey.family-learning | MISSING | blocked-real-env | — | — | `verdict-not-accepted` free-and-paid-choice: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`verdict-not-accepted` free-and-paid-choice: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`evidence-missing` free-and-paid-choice: no android device certification (e2e-certification-android) for the candidate<br>(+13 more) |
| journey.curriculum-context | UNVERIFIABLE | hold | — | — | `verdict-not-accepted` lms-connector-contract: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`verdict-not-accepted` lms-connector-contract: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`evidence-missing` lms-connector-live: no live-provider:google-classroom execution report for the candidate<br>(+5 more) |
| journey.formal-iep | UNVERIFIABLE | hold | — | — | `depends-on-condition` recommendation-evidence-observations: the P07 attestation is MISMATCH<br>`verdict-not-accepted` recommendation-evidence-observations: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`depends-on-condition` version-binding-human-decision: the P07 attestation is MISMATCH<br>(+2 more) |
| journey.access-safety-events | UNVERIFIABLE | hold | — | — | `depends-on-condition` role-scope-revocation: the P07 attestation is MISMATCH<br>`evidence-missing` two-tenant-denial: no staging-journeys execution report for the candidate<br>`verdict-not-accepted` two-tenant-denial: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>(+10 more) |
| journey.public-enquiry-claims | MISSING | hold | — | — | `evidence-producer-missing` enquiry-to-platform-admin-lead: No established suite drives a public enquiry from the deployed web route through to the canonical platform-admin lead in one real-service run; the web route and the admin-svc handoff are proven separately.<br>`verdict-not-accepted` enquiry-to-platform-admin-lead: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict |

## Journey checks

### journey.family-learning — MISSING

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| free-and-paid-choice | MISSING | p01-evidence: ci → MISSING; p01-evidence: e2e-api-ui → MISSING; device-flows: — → MISSING |
| assessment-profile-adapted-lesson | MISSING | p01-evidence: e2e-api-ui → MISSING; playwright-specs: staging-journeys → MISSING; p01-evidence: e2e-api-ui → MISSING |
| durable-completion-recovery | MISSING | p01-evidence: ci → MISSING; device-flows: — → MISSING |
| parent-visible-progress | MISSING | device-flows: — → MISSING; p01-evidence: e2e-api-ui → MISSING |
| simultaneous-submissions | MISSING | p01-evidence: ci → MISSING |
| learner-switching-no-crossover | MISSING | device-flows: — → MISSING; p01-evidence: e2e-api-ui → MISSING |

### journey.curriculum-context — UNVERIFIABLE

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| lms-connector-contract | MISSING | p01-evidence: ci → MISSING; p01-evidence: e2e-api-ui → MISSING |
| lms-connector-live | MISSING | execution-record: live-provider:google-classroom → MISSING |
| adult-supplied-plans-no-district | UNVERIFIABLE | db-suites: family-svc → UNVERIFIABLE |
| served-learning-reflects-context-and-profile | UNVERIFIABLE | p01-evidence: e2e-api-ui → MISSING; db-suites: family-svc → UNVERIFIABLE; p01-evidence: e2e-api-ui → MISSING |
| no-teacher-approval-for-coursework | UNVERIFIABLE | db-suites: family-svc → UNVERIFIABLE; p01-evidence: ci → MISSING |

### journey.formal-iep — UNVERIFIABLE

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| recommendation-evidence-observations | UNVERIFIABLE | db-suites: iep-svc → UNVERIFIABLE; p01-evidence: e2e-api-ui → MISSING |
| version-binding-human-decision | UNVERIFIABLE | db-suites: iep-svc → UNVERIFIABLE |
| consent-revocation | UNVERIFIABLE | db-suites: iep-svc → UNVERIFIABLE |
| concurrency-stale-unauthorized | UNVERIFIABLE | db-suites: iep-svc → UNVERIFIABLE |

### journey.access-safety-events — UNVERIFIABLE

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| role-scope-revocation | UNVERIFIABLE | db-suites: family-svc → UNVERIFIABLE |
| two-tenant-denial | MISSING | playwright-specs: staging-journeys → MISSING; p01-evidence: e2e-api-ui → MISSING; device-flows: — → MISSING |
| messaging-sse-cutoff | MISSING | p01-evidence: ci → MISSING; producer-gap: — → MISSING |
| safety-notice-revocation | UNVERIFIABLE | db-suites: web → UNVERIFIABLE |
| event-replay-backpressure | UNVERIFIABLE | p01-evidence: e2e-realinfra → MISSING; db-suites: web → UNVERIFIABLE; db-suites: iep-svc → UNVERIFIABLE |
| mobile-draft-preservation | UNVERIFIABLE | db-suites: family-svc → UNVERIFIABLE; device-flows: — → MISSING |

### journey.public-enquiry-claims — MISSING

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| enquiry-to-platform-admin-lead | MISSING | p01-evidence: ci → MISSING; producer-gap: — → MISSING |
| public-claims-honest | SATISFIED | condition-ref: claims.public-audit → SATISFIED |

## What produces the missing evidence

- **release.identity** (MISSING): Merge the candidate to main; Build & Publish Artifacts publishes release-manifest (commit == SHA). gh run download <build run> -n release-manifest
- **release.pre-mutation-verdict** (MISSING): gh workflow run deploy-production.yml -f git_sha=<sha>; then node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase pre-mutation --expect-decision PHASE_PASS
- **release.post-rollout-verdict** (MISSING): After the controlled installation: node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO,PARTIAL_SCOPED_GO
- **db.real-postgres-certification** (MISMATCH): gh run download <CI run for the SHA> -n db-certification-attestation
- **release.launch-evidence-ledger** (MISSING): An operator records each block with gitSha == <sha> and a verifiable evidenceRef; pnpm evidence:launch -- --sha <sha>
- **model.production-readiness-audit** (MISSING): gh workflow run model-production-readiness.yml -f environment=production -f candidate_sha=<sha> -f release_scope=<approved-stock|aivo-derivative> -f required_pools=aivo-tutor (docs/ops/model-readiness-audit.md)
- **model.serving-gate** (MISSING): docs/ops/model-readiness-audit.md (serving gate section): run the gate with the read and canary identities against the production gateway and keep its JSON output
- **model.program-truth** (RED): docs/aivo-model-program/evidence/p10/qualification-run-package-2026-09-23.md
- **coverage.launch-matrix** (RED): Qualify each advertised slice (EVALUATION_RUNBOOK.md section 10 serving qualification + signed verdict set) or constrain the public claim and withdraw it in the matrix
- **ops.restore-pitr** (MISSING): bash scripts/ci/fetch-restore-receipt.sh --namespace aivo-system --configmap backup-restore-receipt --cronjob backup-restore-verify --out restore-drill (production kubeconfig; docs/devops/production-deployment-runbook.md)
- **ops.deployment-rollback** (MISSING): gh workflow run rollback.yml -f environment=staging -f target=both -f components=all -f to_run_id=<previous build run>; roll forward; record the run id and smoke result in an ops-drill record
- **ops.model-rollback** (MISSING): docs/aivo-model-program/ROLLBACK_RUNBOOK.md with an authorized stage decision; record the serving-gate evidence after the rollback
- **ops.alert-routing** (MISSING): Fire a synthetic alert in production routing (Alertmanager test alert), record page delivery time and the acknowledging owner role
- **ops.capacity-cost-limits** (MISSING): infra/runpod/drills/p09-funded-operations-drill.json under explicit budget authority; platform load profile against staging with HPA/limits recorded
- **ops.incident-runbooks** (MISSING): Run a controlled game day against staging for each listed runbook; record owners, timings and follow-ups
- **journey.family-learning** (MISSING): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.curriculum-context** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.formal-iep** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.access-safety-events** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.public-enquiry-claims** (MISSING): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation

This summary is rendered from the certificate object; verify the object itself: `node scripts/release/production-certificate.mjs verify --certificate <file> --expect-sha <sha>`.
