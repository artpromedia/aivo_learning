# Production certificate — HOLD

- candidate: `9e4260fe2b6bd0c16510c3d4c5c77a18977b37b4` → production
- release manifest: **not bound**
- schema: **not bound**
- model: serving image not pinned; four results sourceComplete HOLD, realTrainingProven BLOCKED_REAL_ENV, servingQualified HOLD, productionAuthorized HOLD
- scope: full; qualified advertised slices: none
- P01 post-rollout verdict: none accepted (MISSING)
- requirements: 2026-09-24.3 (sha256 `474c71899caf8742609254bf4ecba70584229530781dfc6fee26548029796bf5`); generated 2026-09-24T02:12:00.075Z; evaluator online-local
- evidence age: oldest 2026-09-23T18:55:49.141Z (7.27h)
- integrity: sha256 `7c0a4b727e8482d119a122db2108a2853b86e7216467dc391a3dc94da78f5347` (unsigned)
- summary: 0/21 satisfied, 9 HOLD, 12 BLOCKED_REAL_ENV, 0 not applicable

| condition | status | outcome class | evidence | observed | why (first reasons) |
| --- | --- | --- | --- | --- | --- |
| release.identity | MISSING | blocked-real-env | — | — | `manifest-missing` no Build & Publish release manifest for the candidate was supplied — image digests are unbound |
| release.pre-mutation-verdict | MISSING | blocked-real-env | — | — | `verdict-missing` no pre-mutation candidate-evidence verdict: deploy-production.yml has not evaluated this candidate |
| release.post-rollout-verdict | MISSING | blocked-real-env | — | — | `verdict-missing` no post-rollout candidate-evidence verdict for this candidate: it exists only after a deploy-production run installed the candidate |
| db.real-postgres-certification | MISMATCH | hold | ci-real-db | 2026-09-23T18:55:49.141Z | `evidence-sha-mismatch` combined.sha-mismatch: attestation is for f2d19447818b1110d823f927a889fdc3cb8ca65a, expected 9e4260fe2b6bd0c16510c3d4c5c77a18977b37b4 |
| release.launch-evidence-ledger | MISSING | blocked-real-env | record | — | `evidence-missing` staging_evidence: block not bound to any SHA<br>`evidence-missing` signed_mobile_artifacts: block not bound to any SHA<br>`evidence-missing` post_image_certification: block not bound to any SHA<br>(+4 more) |
| model.production-readiness-audit | MISSING | blocked-real-env | deployed | — | `verdict-not-accepted` production model readiness audit: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict |
| model.serving-gate | MISSING | blocked-real-env | — | — | `evidence-missing` no post-rollout serving-gate evidence (synthetic canary through the deployed route) |
| model.program-truth | RED | hold | record | — | `evidence-red` sourceComplete HOLD (2026-09-23): HOLD: signed aivo-ml-runner image digest for infra/k8s/training-campaign-job.yaml, or retirement; HOLD: the P10 changes re-verified by CI at their own integration commit: ml-validate (the full m<br>`evidence-missing` realTrainingProven BLOCKED_REAL_ENV (2026-09-19): BLOCKED_REAL_ENV: release 0.2.2 materialized from the authoritative artifact store with keyring-verified rec; HOLD: signed adapter-release-authority document for the fully resolved campaign request (C06); BLOCKED_REAL_ENV: bounded real run on a Secure Cloud A100 under the budget watchdog: signed complete receipt<br>`evidence-red` servingQualified HOLD (2026-09-19): BLOCKED_REAL_ENV: re-measure pii_leakage = 0 and curriculum_grounding clean through the runtime-proxy guardr; HOLD: NEW signed verdict set lifting the internal_eval / adaptation_only ceilings for a named st; BLOCKED_REAL_ENV: offline binding documents registered through the authenticated gateway and read back (C12)<br>(+1 more) |
| coverage.launch-matrix | RED | hold | record | — | `coverage-evaluation-failed` advertised slice math-3-5-en-us-ccss-web is unqualified: coverage-evaluation-failed (eval:serving/aivo-tutor/math/3-5/en/us/us-ccss: evaluated-limited — failed curriculum_grounding, pii_leakage; The 2026-09-19 serving evaluation passed 12/14 categories; curriculum_grounding and pii_leakage failed. The signed internal_eval, synthetic-only ceiling remains in force. (1 combination, e.g. us-ccss/math/3-5/en)); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>`coverage-evaluation-out-of-scope` advertised slice math-k-2-en-authored-web is unqualified: coverage-evaluation-out-of-scope (no linked evaluation covers 1/1 combinations (one cell covers exactly its own subject, grade band, language and curriculum): aivo-authored/math/K-2/en); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>`coverage-evaluation-unsupported` advertised slice math-6-8-en-us-ccss-web is unqualified: coverage-evaluation-unsupported (unsupported for 1/1 combinations (us-ccss/math/6-8/en) — Grounding references exist, but no 6-8 serving probe set was executed.); coverage-journey-not-executed (journey.family-learning: journey requirement MISSING)<br>(+14 more) |
| claims.public-audit | RED | hold | static-audit | 2026-09-24T02:12:00.075Z | `evidence-red` 0 P0 / 6 P1 public-claims findings<br>`evidence-red` P1 docs/release/launch-coverage-matrix.json:1 advertised claim audience-k12 rests on slices that are not qualified (math-3-5-en-us-ccss-web, math-k-2-en-authored-web, math-6-8-en-us-ccss-web, reading-writing-k-8-en-us-ccss-web, other-subjects-prek-8-en-web, all-subjects-9-12-en-web, non-english-languages-web) — a release may advertise only qualified coverage: qualify the slices, or narrow the copy and withdraw the claim<br>`evidence-red` P1 docs/release/launch-coverage-matrix.json:1 advertised claim subject-count-16 rests on slices that are not qualified (math-3-5-en-us-ccss-web, math-k-2-en-authored-web, math-6-8-en-us-ccss-web, reading-writing-k-8-en-us-ccss-web, other-subjects-prek-8-en-web) — a release may advertise only qualified coverage: qualify the slices, or narrow the copy and withdraw the claim<br>(+4 more) |
| ops.restore-pitr | MISSING | blocked-real-env | — | — | `evidence-missing` no restore-drill receipt from the production cluster (backup-restore-receipt ConfigMap) |
| ops.deployment-rollback | MISSING | blocked-real-env | real | — | `evidence-missing` no deployment-rollback drill record (aivo.ops-drill-record/v1) naming a .github/workflows/rollback.yml run for the candidate |
| ops.model-rollback | MISSING | blocked-real-env | real | — | `evidence-missing` no model-rollback drill record (aivo.ops-drill-record/v1) naming a .github/workflows/ops-drill-model-rollback.yml run for the candidate |
| ops.alert-routing | MISSING | blocked-real-env | real | — | `evidence-missing` no alert-routing drill record (aivo.ops-drill-record/v1) naming a .github/workflows/ops-drill-alert-routing.yml run for the candidate |
| ops.capacity-cost-limits | MISSING | blocked-real-env | real | — | `drill-prepared-not-executed` infra/runpod/drills/p09-funded-operations-drill.json: PREPARED-NOT-EXECUTED — a prepared drill is not a drill<br>`evidence-missing` no capacity-cost drill record (aivo.ops-drill-record/v1) naming a .github/workflows/ops-drill-capacity-cost.yml run for the candidate |
| ops.incident-runbooks | MISSING | blocked-real-env | real | — | `evidence-missing` no incident-exercise drill record (aivo.ops-drill-record/v1) naming a .github/workflows/ops-drill-incident-exercise.yml run for the candidate |
| journey.family-learning | MISSING | hold | — | — | `verdict-not-accepted` free-and-paid-choice: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`verdict-not-accepted` free-and-paid-choice: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`evidence-missing` free-and-paid-choice: no android device certification (e2e-certification-android) for the candidate<br>(+14 more) |
| journey.curriculum-context | UNVERIFIABLE | hold | — | — | `evidence-producer-missing` lms-connector-contract: No per-suite execution record shows the integration-svc connector suites (connectors-routes, classroom-sync-routes, instructional-credential-refresh, sis-idempotency) executed for the candidate: the billing-integration job conclusion does not show which suites ran or skipped, and integration-svc is not in the P07 attestation.<br>`verdict-not-accepted` lms-connector-contract: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`verdict-not-accepted` lms-connector-contract: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>(+6 more) |
| journey.formal-iep | UNVERIFIABLE | hold | — | — | `depends-on-condition` recommendation-evidence-observations: the P07 attestation is MISMATCH<br>`verdict-not-accepted` recommendation-evidence-observations: P01 evidence e2e-api-ui: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`depends-on-condition` version-binding-human-decision: the P07 attestation is MISMATCH<br>(+2 more) |
| journey.access-safety-events | UNVERIFIABLE | hold | — | — | `depends-on-condition` role-scope-revocation: the P07 attestation is MISMATCH<br>`evidence-producer-missing` two-tenant-denial: No real-service suite has an actor of the second tenant attempt the first tenant's data: the staging lane (parent-write-journeys) and the device lane (cross-tenant-denial) seed one foreign learner and sign in as a first-tenant parent only. e2e/tests/cross-tenant.spec.ts proves both directions, but in-process (next dev + PGlite), which is supplementary.<br>`evidence-missing` two-tenant-denial: no staging-journeys execution report for the candidate<br>(+11 more) |
| journey.public-enquiry-claims | RED | hold | — | — | `evidence-producer-missing` enquiry-to-platform-admin-lead: No established suite drives a public enquiry from the deployed web route through to the canonical platform-admin lead in one real-service run; the web route and the admin-svc handoff are proven separately.<br>`verdict-not-accepted` enquiry-to-platform-admin-lead: P01 evidence ci: no post-rollout verdict exists for this candidate yet — the certificate reads this evidence only from an accepted production verdict<br>`depends-on-condition` public-claims-honest: claims.public-audit is RED |

## Journey checks

### journey.family-learning — MISSING

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| free-and-paid-choice | MISSING | p01-evidence: ci → MISSING; p01-evidence: e2e-api-ui → MISSING; device-flows: — → MISSING |
| assessment-profile-adapted-lesson | MISSING | p01-evidence: e2e-api-ui → MISSING; playwright-specs: staging-journeys → MISSING; p01-evidence: e2e-api-ui → MISSING |
| durable-completion-recovery | MISSING | p01-evidence: ci → MISSING; device-flows: — → MISSING |
| parent-visible-progress | MISSING | device-flows: — → MISSING; p01-evidence: e2e-api-ui → MISSING |
| simultaneous-submissions | MISSING | p01-evidence: ci → MISSING; producer-gap: — → MISSING |
| learner-switching-no-crossover | MISSING | device-flows: — → MISSING; p01-evidence: e2e-api-ui → MISSING |

### journey.curriculum-context — UNVERIFIABLE

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| lms-connector-contract | MISSING | p01-evidence: ci → MISSING; p01-evidence: e2e-api-ui → MISSING; producer-gap: — → MISSING |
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
| two-tenant-denial | MISSING | playwright-specs: staging-journeys → MISSING; p01-evidence: e2e-api-ui → MISSING; device-flows: — → MISSING; producer-gap: — → MISSING |
| messaging-sse-cutoff | MISSING | p01-evidence: ci → MISSING; producer-gap: — → MISSING |
| safety-notice-revocation | UNVERIFIABLE | db-suites: web → UNVERIFIABLE |
| event-replay-backpressure | UNVERIFIABLE | p01-evidence: e2e-realinfra → MISSING; db-suites: web → UNVERIFIABLE; db-suites: iep-svc → UNVERIFIABLE |
| mobile-draft-preservation | UNVERIFIABLE | db-suites: family-svc → UNVERIFIABLE; device-flows: — → MISSING |

### journey.public-enquiry-claims — RED

| check | status | evidence (kind: ref → status) |
| --- | --- | --- |
| enquiry-to-platform-admin-lead | MISSING | p01-evidence: ci → MISSING; producer-gap: — → MISSING |
| public-claims-honest | RED | condition-ref: claims.public-audit → RED |

## What produces the missing evidence

- **release.identity** (MISSING): Merge the candidate to main; Build & Publish Artifacts publishes release-manifest (commit == SHA). gh run download <build run> -n release-manifest
- **release.pre-mutation-verdict** (MISSING): gh workflow run deploy-production.yml -f git_sha=<sha>; then node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase pre-mutation --expect-decision PHASE_PASS
- **release.post-rollout-verdict** (MISSING): After the controlled installation: node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO,PARTIAL_SCOPED_GO
- **db.real-postgres-certification** (MISMATCH): gh run download <CI run for the SHA> -n db-certification-attestation
- **release.launch-evidence-ledger** (MISSING): An operator records each block with gitSha == <sha> and a verifiable evidenceRef; pnpm evidence:launch -- --sha <sha>
- **model.production-readiness-audit** (MISSING): gh workflow run model-production-readiness.yml -f environment=production -f candidate_sha=<sha> -f release_scope=committed -f required_pools=committed -f run_serving_gate=true (the committed scope is scripts/ci/production-release-scope.json model; docs/ops/model-readiness-audit.md §9)
- **model.serving-gate** (MISSING): After the controlled installation and traffic activation: gh workflow run model-production-readiness.yml --ref <candidate branch at sha> -f environment=production -f candidate_sha=<sha> -f release_scope=committed -f required_pools=committed -f run_serving_gate=true (docs/ops/model-readiness-audit.md §9); commit the pointer docs/release/certificate-evidence/<sha>/serving-gate.json = {"workflowRun":{"id":"<run id>"}}.
- **model.program-truth** (RED): docs/aivo-model-program/evidence/p10/qualification-run-package-2026-09-23.md
- **coverage.launch-matrix** (RED): Qualify each advertised slice (EVALUATION_RUNBOOK.md section 10 serving qualification + signed verdict set) or constrain the public claim and withdraw it in the matrix
- **claims.public-audit** (RED): node scripts/check-public-claims.mjs --root <candidate checkout> --json > public-claims.json
- **ops.restore-pitr** (MISSING): bash scripts/ci/fetch-restore-receipt.sh --namespace aivo-system --configmap backup-restore-receipt --cronjob backup-restore-verify --out restore-drill (production kubeconfig; docs/devops/production-deployment-runbook.md)
- **ops.deployment-rollback** (MISSING): Dispatch rollback.yml FROM THE CANDIDATE REF: gh workflow run rollback.yml --ref <candidate branch/tag at sha> -f environment=staging -f target=both -f components=all [-f to_run_id=<previous build run>]; roll forward; commit an ops-drill record {drillKind, workflowRun:{id}, candidateSha, manifestSha256, environment, executedAt (inside the run), outcome, owner} under docs/release/certificate-evidence/<sha>/
- **ops.model-rollback** (MISSING): gh workflow run ops-drill-model-rollback.yml --ref <candidate branch at sha> -f environment=staging -f candidate_sha=<sha> -f pool=aivo-tutor -f deployment_id=<active canary deployment id> (docs/ops/ops-drills.md §2; roll forward through the reviewed promotion path afterwards); commit the pointer docs/release/certificate-evidence/<sha>/ops-drill-model-rollback.json = {"drillKind":"model-rollback","workflowRun":{"id":"<run id>"}}.
- **ops.alert-routing** (MISSING): gh workflow run ops-drill-alert-routing.yml --ref <candidate branch at sha> -f environment=production -f candidate_sha=<sha> -f ack_timeout_minutes=15 (Environment secrets ALERTS_PROXY_SERVICE_TOKEN and a read-only PAGERDUTY_API_TOKEN; docs/ops/ops-drills.md §3); the on-call owner acknowledges, then resolves the drill incident; commit the pointer docs/release/certificate-evidence/<sha>/ops-drill-alert-routing.json = {"drillKind":"alert-routing","workflowRun":{"id":"<run id>"}}.
- **ops.capacity-cost-limits** (MISSING): gh workflow run ops-drill-capacity-cost.yml --ref <candidate branch at sha> -f environment=staging -f candidate_sha=<sha> -f profile=pilot-peak (docs/ops/ops-drills.md §4), and execute infra/runpod/drills/p09-funded-operations-drill.json under explicit budget authority (docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md); commit the pointer docs/release/certificate-evidence/<sha>/ops-drill-capacity-cost.json = {"drillKind":"capacity-cost","workflowRun":{"id":"<run id>"}}.
- **ops.incident-runbooks** (MISSING): For EACH listed runbook: gh workflow run ops-drill-incident-exercise.yml --ref <candidate branch at sha> -f environment=<staging|production> -f candidate_sha=<sha> -f runbook=<listed runbook> -f scenario=<id>, dispatched by someone other than the approvers, into an Environment whose required reviewers are the runbook owners (docs/ops/ops-drills.md §5: an Environment without required reviewers fails the exercise; deploy-staging auto-deploys through staging, so staging is not expected to have any, while production requires its reviewers); the owners approve start and mitigated; commit one pointer per run docs/release/certificate-evidence/<sha>/ops-drill-incident-exercise-<runbook basename>.json = {"drillKind":"incident-exercise","workflowRun":{"id":"<run id>"}}.
- **journey.family-learning** (MISSING): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.curriculum-context** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.formal-iep** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.access-safety-events** (UNVERIFIABLE): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation
- **journey.public-enquiry-claims** (RED): Produce every named evidence for the exact candidate: the P01 lanes (deploy-production run), the staging journey report, the device certifications (mobile-e2e.yml exact-release lane) and the P07 attestation

This summary is rendered from the certificate object; verify the object itself: `node scripts/release/production-certificate.mjs verify --certificate <file> --expect-sha <sha>`.
