# Candidate-evidence verdict (P01) — binding production promotion to one exact candidate

> Canonical verifier: `scripts/ci/verify-candidate-evidence.mjs`
> (pure core `scripts/ci/candidate-evidence-core.mjs`, GET-only fetch layer
> `scripts/ci/candidate-evidence-github.mjs`). Policy:
> `scripts/ci/candidate-evidence-policy.json`. Release scope:
> `scripts/ci/production-release-scope.json`. Tests:
> `scripts/ci/__tests__/verify-candidate-evidence.test.mjs`,
> `scripts/ci/__tests__/production-mutation-graph.test.mjs`,
> `scripts/rollback/__tests__/rollback-from-manifest.test.mjs`.

## Why

Before P01, `deploy-production.yml` checked image/manifest identity, the sealed
agent certification, mobile store evidence, Clerk capability, migrations,
restore drill and branch governance, but it had **no unified check of the
selected SHA's results**: CI, Security, API/UI E2E, real-infra E2E, device and
model evidence were never read. Staging certification is triggered by the
build, independently of CI — at `bb496d41`, CI run
[35779589215](https://github.com/artpromedia/aivo_learning/actions/runs/35779589215)
**failed** while Deploy — Staging run
[35782771730](https://github.com/artpromedia/aivo_learning/actions/runs/35782771730)
**succeeded** and stamped the marker production trusts. Branch protection
(`scripts/ci/check-branch-protection.mjs`) describes *policy* for merges; it
says nothing about the selected commit's *results*.

Other production mutations had no evidence barrier at all: a push to `main`
published an **over-the-air update to the EAS `production` branch**
(`mobile.yml`, e.g. run 35805407753 for `966512ff`, whose device lane then
failed); `migrations.yml` applied a commit's **schema changes to the
production database** without looking at that commit's CI; and `rollback.yml`
could **re-pin any successful build** (or a manifest from any run) into
production. Each now has its own exact-SHA phase of the same verifier.

## What the verdict proves

For one candidate SHA, per phase, from the Actions REST API (never from a
display name, a staging tag or an old attempt):

| Evidence | Trusted workflow (path + numeric id) | Required jobs (latest execution) / bound artifacts |
| --- | --- | --- |
| `build` | `build-artifacts.yml` (302784704) | setup, certification-inputs, `certify / certify`, manifest, ≥1 `matrix-build (…)`; `release-manifest` (bytes == the manifest deployed, `commit` == SHA, `runId` == this run), `agent-certification-scorecard` |
| `staging` | `deploy-staging.yml` (302713687) | resolve, verify-certification, `deploy / deploy`, `deploy-backend / deploy`, `smoke-backend / smoke`, journey-evidence, certify; its `release-manifest` bytes == the manifest deployed (dispatch lanes bind through the manifest's `commit`) |
| `ci` | `ci.yml` (299163572) | verify-static/-test/-build, verify, release-gate, cross-platform-status, admin-svc-district-certification, `migration-cycle / migration-cycle`, billing/infra/model integration jobs, `ml-validate / validate`, every `python-validate (…) / validate`, `real-service-journeys` (the P11 two-replica SSE / two-tenant and enquiry → lead records) |
| `db-certification` (P07) | `ci.yml` | db-certification-family, db-certification-iep, db-certification-web, db-certification-learning, db-certification-integration, db-certification-assessment, db-certification-tutor, db-certification; `db-certification-attestation` verified with `db-certification.mjs verifyCombined` against the **candidate's** committed required-suite manifest (PASS, zero skips, this SHA), then against two floors. (1) **Policy-pinned suites** (`requiredSuites` in `candidate-evidence-policy.json`): every required family-svc, iep-svc, web, learning-svc, integration-svc, assessment-svc and tutor-svc suite of the reviewed manifest — all acceptance groups plus the authorization/IDOR/scope suites such as `learner-read-authorization`, `session-notes-authorization`, `caregiver-invite-idor`, `therapist-scope` and IEP `team` — must be in the attestation with suite verdict PASS, zero failed/skipped/todo and **at least the pinned number of executed cases** (e.g. all 18 `observations-atomic` cases). This floor does not move with the candidate's manifest, so a candidate that deletes a suite or lowers its `minCases` HOLDs (`db-certification-below-floor`) — also when the candidate **is** main HEAD. Removing a suite or lowering a count is an explicit edit to the policy (it changes `policy.sha256`; the verifier test suite fails while the manifest drops a pinned suite). Nothing in-repo stops one unreviewed commit from editing the manifest **and** the policy together; that needs code-owner review of the policy (no CODEOWNERS exists today). (2) **Evaluator-ref manifest** (the verifier's own checkout, `--db-cert-floor`): every service it names is required (data-driven — a third certified DB service such as `web` is required as soon as the reviewed manifest lists it) and its acceptance-group suites must be certified and executed. It catches an older or divergent candidate; it adds nothing when the candidate is the evaluator ref itself (same bytes) |
| `security` | `security.yml` (302784719) | gitleaks, trivy-fs, trivy-config, kube-policy, actions-security, sbom-validate, security-gate |
| `gitleaks`, `sbom-sign` | `gitleaks.yml` (299515337), `sbom-sign.yml` (300215689) | scan; sbom |
| `e2e-api-ui` | `e2e.yml` (299518286) | api-e2e |
| `e2e-realinfra` | `e2e-realinfra.yml` (303699891) | realinfra |
| `mobile-device-certification` (mobile scope) | `mobile-e2e.yml` (323891131), schedule / dispatch lanes | plan, seed-preflight, android/ios build + shards + `-cert`, ≥2 device jobs per platform, mobile-e2e-verdict; `e2e-certification-{android,ios}` verified with `verify-e2e-certification.mjs verifyOne`, suite `full` |
| `mobile-store-release` (mobile scope) | `mobile-release.yml` (302784710) | certification-gate, release; `mobile-release-evidence` (`gitSha` == SHA, production track/profile, PASS). Binds through that evidence's `gitSha`: a `release_sha=<sha>` dispatch at a newer main HEAD is evidence for `<sha>` only. A run without that evidence (failed at the certification gate, still running) is about the SHA its title names (`Mobile Release internal|production — <sha>`, `subjectTitle`), never about the head it ran on; a production-track one titled for the candidate at another head is negative/pending evidence about it (`negativeEvidenceTitle`, case-insensitive) |
| `model-runtime-qualification` (model scope) | `model-runtime-qualification.yml` (345023937) | Resolve candidate, the three source-level qualification jobs, Candidate attestation; `model-runtime-qualification-attestation` (`aivo.candidate-attestation/v1`: the SHA every job checked out and verified, this run and its head, every job covered). Binds through the attestation: a `candidate_sha=<sha>` dispatch at a newer main HEAD is evidence for `<sha>` only. A run without an attestation (a qualification job failed, so the success-only attestation job was skipped; or still running) is about the SHA its title `model-runtime-qualification — candidate: <sha>` names (case-insensitive): negative/pending evidence about `<sha>`, never evidence about the head it ran on. A title naming no commit (a malformed input `Resolve candidate` refuses) is about no SHA |
| `production-rollout` (post-rollout) | **this** `deploy-production.yml` run (302713686) | verify-candidate-evidence, promotion-ready, publish-scorecard-secret, `deploy / deploy`, verify-release-identity, `deploy-backend / deploy`, `smoke-backend / smoke`, finished ≤ 72 h ago; `deploy-report-production` (ok, not a dry run, same manifest, no unjustified HELD component) |
| `production-quiescence` (post-rollout) | `deploy-production.yml`, `rollback.yml` (302713691), `migrations.yml` (302784708) | no other promotion, production rollback or production migration ran — or is pending — after this run's `deploy-backend / deploy` completed. Runs that cannot touch production do not count: a run title naming a non-production target (`Rollback staging …`, `Database Migrations staging|schedule — …` — both workflows' `run-name` carries the target; untitled/legacy runs stay watched) and a watched reusable call GitHub lists under its bare caller name because it was **skipped** (`migrate-production` on the nightly migration cycle, real run 35822511972). A watch entry is pinned by numeric id, or — for a workflow with no id yet (not on the default branch) — has no `workflowId` and is watched by its file name (`workflows/<file>/runs`; every run of that path counts, whatever its id) |
| `model-production-readiness` (model scope, post-rollout) | `model-production-readiness.yml` (364996276) | audit whose evidence began **after** this rollout completed (its `audit` job and its latest attempt both started after it — re-running some other job of a pre-rollout audit does not count; ≤ 24 h); `model-readiness-production-<runId>` with exitCode 0, no blockers, **every desired replica (> 0) Ready**, rollout observed, and the deployment serving exactly `<manifest model-serving-svc repository>@<digest>`; its declared `scope` must be exactly the COMMITTED model scope (`production-release-scope.json` `model`: release kind + required pools — a subset, superset, other kind or no scope is `model-scope-mismatch`). The SAME run's `serving-gate / gate` job must have succeeded and published `serving-gate-production`: GO for exactly the committed pools, subject = this candidate + production, one identity-verified synthetic canary per pool on the traffic lane pinning the gated deployment/digest/stage — which must be exactly what the audit observed served (`canary-not-bound-to-audit`). A run whose own artifact is `model-readiness-staging-<runId>` audited staging and is ignored (`identity-environment-mismatch`) — a later staging audit never supersedes the production one; a run of unknown environment (e.g. failed before uploading) still counts |
| `production-release` (rollback-target, mobile-ota) | `deploy-production.yml` runs bound through their `candidate-evidence-post-rollout` artifact | `deploy-backend / deploy`, verify-post-rollout-evidence, release-metadata; the post-rollout verdict of that run: sealed (HMAC when configured), online, evaluated by that run, a verified rollout (`ROLLOUT_VERIFIED[_PARTIAL]`) of this commit (and, for a re-pin, byte-identical manifest) — ≤ 90 days. Its policy digest is recorded, not compared (a release made under an earlier main policy stays re-pinnable) |
| `release-currency` (mobile-ota) | `deploy-production.yml`, `rollback.yml` | that verified release is what production **currently** runs: no promotion or production rollback mutated production — or is pending — after the accepted release run's `deploy-backend / deploy` completed (a later promotion that HOLDs before mutating does not count; production migrations are forward-compatible and not watched here) |

Identity rules for every run: repository and head repository
`artpromedia/aivo_learning` (no forks), workflow path **and**
numeric id, an allowed event, head branch `main` (the `staging-certification`
phase accepts `main` pushes, and `claude/**` CI runs started by `push` or by
`workflow_dispatch`, plus `workflow_dispatch` on `main` under the same override;
never `pull_request`), exact head SHA — or, for lanes that
can test a SHA other than their own head (staging, device lanes, the store
release, model runtime qualification), the SHA their own bound artifact names,
and then **only** that SHA. `pull_request` runs are never accepted as evidence
because a pull-request run tests a synthetic merge commit while reporting the
PR head SHA, so accepting one would certify a SHA whose own tree never ran. A run of such a lane WITHOUT its artifact (it
failed before producing it, or is still running) whose run title names the
SHA it was dispatched for (`negativeEvidenceTitle` / `subjectTitle`, matched
case-insensitively — the `run-name` carries the raw input) is about THAT SHA
(negative or pending evidence only, never positive), and a title naming no
commit at all is about no SHA. So a `release_sha` / `candidate_sha` / exact-
release dispatch at main HEAD for another SHA neither certifies nor holds that
HEAD — green, failed before its artifact, or still running (release-DAG
liveness: an exact candidate can get this evidence after main advanced).
`model-runtime-qualification.yml` and `mobile-release.yml` refuse (never
normalize) an input that is not exactly a lower-case 40-hex SHA, so the SHA a
run tests is byte-identical to the one its title names. The most recently
**executed** identity-matching run is the evidence — ordered by its latest
attempt's start (`run_started_at` resets on a re-run), so a failed re-run of an
older-created run outvotes a green run created after it — and its **latest
attempt** is judged (`jobs?filter=latest`); artifacts must come from that run,
that head SHA and the producing job's latest execution window, not expired,
with the downloaded zip matching the API digest.

* **Negative evidence is never discarded.** A completed run of the same
  trusted workflow for the exact candidate whose latest attempt **executed
  after the accepted run's evidence began** and **failed** HOLDs the
  candidate (`newer-run-failed`) even when its event is not one the policy
  accepts as positive evidence — e.g. the post-deploy `workflow_run` device
  lane (35810184806) failing after a green scheduled full lane. "Evidence
  began" is the earliest start of the accepted run's required jobs in its
  latest-attempt job list (`evidenceSince` in the verdict), never later than
  its latest attempt's start: a **partial** re-run ("Re-run this job" on a
  cheap gate job, "Re-run failed jobs") wins selection above but carries the
  other jobs over with their original times, so it can never launder a
  failure observed since; a **"Re-run all jobs"** re-executes everything and
  legitimately supersedes an earlier failure. An identity-matching run for
  the candidate still **in progress** since then HOLDs as
  `evidence-pending` — and so does a dispatch titled for the candidate that is
  still running at another head (bound by title). "For the candidate" means
  its head SHA or, for a lane that tests a SHA other than its own head, its
  bound certification artifact (then only the SHA it names) or, without one,
  its policy-pinned run title (`negativeEvidenceTitle`, case-insensitive: the
  operator-dispatched `Mobile E2E — exact-release lane: <sha>` runs at main
  HEAD and, failing at seed-preflight, uploads no artifact). A run whose
  title names ANOTHER SHA is never "for" the head it ran on. Pull-request runs
  (a synthetic merge commit), forks, other branches and runs executed before
  the accepted evidence began do not count.
* **A cancelled run is judged, not dropped.** A run for the candidate that
  concluded `cancelled` (or `neutral`, `stale`, `action_required`, unknown)
  after the accepted evidence began HOLDs as `newer-run-failed` when a job
  **failed before the cancellation** (a failed job that completed no later
  than the first cancelled job — the scan that failed before
  cancel-in-progress stopped the run), and as `newer-run-inconclusive` /
  `newer-run-failed` when it is a **re-run** whose earlier attempt was not
  observed / failed: GitHub reports only the latest attempt, so the fetch
  layer reads each earlier attempt (`/attempts/{n}` and `jobs?filter=all`) and
  a read failure is never "fine". A job that fails only **after** the
  cancellation is the cancellation's consequence (the `always()` gate judging
  cancelled inputs: real Security run 35843762180 — scans cancelled, then
  `security-gate` "failure"; exact-release lane 34181232340 — every leg
  cancelled, then `mobile-e2e-verdict` "failure"), so a post-deploy lane that
  is merely superseded mid-suite (the designed `cancel-in-progress` of the
  shared `staging-fixtures-mutation` group) is not a verdict about the code.
* **A partial re-run never yields a better verdict.** The newest
  identity-matching run executed since the accepted evidence began is the run
  that would be THE evidence without that partial re-run; it is judged in full
  (recursively, for every binding — head SHA, artifact-bound, the model
  audit) and each reason it would HOLD for holds the candidate:
  `newer-run-failed` (it failed), `newer-run-inconclusive` (cancelled, a
  skipped required job, an artifact problem, ...), `evidence-pending` /
  `evidence-unobservable` passed through. Its age is not re-judged (the
  accepted run's is). One click can no longer launder: "Re-run this job" on an
  old run's gate joins the same `cancel-in-progress` group
  (`security.yml`, `ci.yml`, `e2e-realinfra.yml`, `mobile-e2e.yml`) and
  cancels the newer in-progress run — that cancelled run now HOLDs. The
  remedy is evidence that began after it: "Re-run all jobs" of the accepted
  run, or re-running the cancelled run.
* The fetch layer keeps failed, cancelled or unfinished runs for the
  candidate even beyond the per-evidence run cap (too many =>
  `evidence-unobservable`, never a silent cut). The model audit's "after this
  rollout" bound is judged the same way as negative evidence (evidence start,
  not attempt start).
* **Freshness is measured from the OLDEST required job** of the judged run.
  "Re-run failed jobs" carries the untouched siblings over with their
  original completion times, so re-running one job never refreshes an expired
  scan. Maximum age 168 h (model audit 24 h, production release 90 days); the
  current run's rollout is judged from when it finished (≤ 72 h), so a
  post-rollout verdict re-run days later HOLDs.

### Reason codes (all HOLD)

`evidence-missing`, `evidence-pending`, `evidence-stale`,
`evidence-unobservable` (API failure — unknown is never a pass),
`evidence-timestamp-invalid`, `evidence-predates-rollout`, `run-failed`,
`run-cancelled`, `run-skipped`, `newer-run-failed`, `newer-run-inconclusive`, `job-missing`,
`job-failed`, `job-cancelled`, `job-skipped` (a skipped required job HOLDs
although GitHub calls the run "success"), `identity-repository-mismatch`,
`identity-workflow-mismatch`, `identity-event-mismatch`,
`identity-branch-mismatch`, `identity-sha-mismatch`, `identity-run-mismatch`,
`identity-environment-mismatch` (recorded on an ignored run), `artifact-missing`, `artifact-expired`, `artifact-not-from-run`,
`artifact-not-from-latest-attempt`, `artifact-ambiguous`,
`artifact-unreadable`, `artifact-content-invalid`, `manifest-missing`,
`manifest-digest-mismatch`, `manifest-commit-mismatch`,
`manifest-run-mismatch`, `image-digest-mismatch`, `image-not-in-manifest`,
`component-held`, `production-changed-after-rollout`,
`db-certification-manifest-missing`, `db-certification-floor-missing`,
`db-certification-below-floor`,
`pre-mutation-verdict-missing|invalid|mismatch`, `evaluator-untrusted`,
`scope-invalid`, `policy-invalid`, `candidate-invalid`. Each is reported as
`<evidenceId>:<code>` with a one-line detail.

## Phases and decisions

| Phase | Where (trusted evaluator workflow) | Requires | Possible decisions |
| --- | --- | --- | --- |
| `staging-certification` | `deploy-staging.yml` → `verify-candidate-ci` (needed by `certify`) | CI + P07 DB certification for the exact SHA; waits up to 60 min while CI is only pending | `PHASE_PASS`, `HOLD` |
| `pre-mutation` | `deploy-production.yml` → `verify-candidate-evidence` (needed by `promotion-ready`; re-checked after their own Environment approval by `publish-scorecard-secret` and inside `reusable-deploy.yml` / `reusable-helm-deploy.yml` by `deploy` / `deploy-backend` — at most `maxVerdictAgeHours` = 4 h old) | everything above except the live production audit and this run's rollout | `PHASE_PASS`, `HOLD` |
| `post-rollout` | `deploy-production.yml` → `verify-post-rollout-evidence` (needed by `release-metadata`) | everything again + this run's sealed pre-mutation verdict + rollout jobs + deploy report + quiescence (+ model audit bound to the manifest digest for model scope) | `ROLLOUT_VERIFIED` (full scope), `ROLLOUT_VERIFIED_PARTIAL` (emergency-partial), `HOLD` — a verified rollout, **never a production GO** |
| `production-migration` | `migrations.yml` → `verify-migration-evidence` (needed by `migrate-production`) | the migrated commit (`github.sha`): build, staging, CI incl. migration cycle, P07, Security, gitleaks, sbom-sign | `PHASE_PASS`, `HOLD` |
| `mobile-ota` | `mobile.yml` → `verify-ota-evidence` (needed by `publish-update`, which re-checks it after the `mobile-production` approval — at most 4 h old) | a verified production release (`ROLLOUT_VERIFIED[_PARTIAL]`) of the commit that production **still runs** (`release-currency`: its backend is what the OTA talks to) + its device certification + CI/P07/Security/supply chain | `PHASE_PASS`, `HOLD` |
| `rollback-target` | `rollback.yml` → `verify-rollback-target` (needed by `rollback`, production re-pin only) | a verified production release (`ROLLOUT_VERIFIED[_PARTIAL]`) of the commit for byte-identical manifest bytes (never current CI) | `PHASE_PASS`, `HOLD` |

A complete candidate passes **its own phase only**: a pre-mutation
`PHASE_PASS` is never a GO, and consumers verify the phase. An
**emergency-partial** scope can never emit `ROLLOUT_VERIFIED` — only
`ROLLOUT_VERIFIED_PARTIAL` (enforced in the core and re-checked by every
consumer).

**Single GO authority.** No P01 decision is a production GO. Exactly one
artifact can claim one: the **P11 production certificate**
(`production-certificate.yml`, artifact `production-certificate-<sha>`;
outcome `FULL_GO` | `PARTIAL_SCOPED` | `HOLD` | `BLOCKED_REAL_ENV`;
`docs/release/production-certificate-runbook.md`), which consumes the
post-rollout verdict as one of its conditions (`FULL_GO` needs
`ROLLOUT_VERIFIED`). The post-rollout success decisions were renamed from
`FULL_PRODUCTION_GO` / `PARTIAL_SCOPED_GO` to `ROLLOUT_VERIFIED` /
`ROLLOUT_VERIFIED_PARTIAL` because the P01 record could read "full production
GO" while the certificate was HOLD (on claims, ops drills or journeys). The
retired names are refused wherever a verdict is consumed (`verify`, surfaces,
the rollback-target / mobile-ota release record); no deploy-production run
ever produced one (P01 had not reached main). `release-metadata` records the
GitHub Deployment as a verified rollout whose payload names the certificate as
the GO authority (`productionGo.decidedHere: false`), and the operator
surfaces render the certificate's outcome as the production GO decision
(`PRODUCTION_CERTIFICATE_RUN_ID=<production-certificate.yml run id>` — run
identity — or `PRODUCTION_CERTIFICATE=<certificate.json>`, a decision other
than HOLD then only with a verified `PRODUCTION_CERTIFICATE_HMAC_KEY`; a
hash-only certificate renders HOLD) above the rollout verification.

Every mutation job of these workflows `needs` its verdict job with plain
`success()` semantics — no `if: always()` / `!cancelled()` / `failure()` on
any barrier path, in any letter case (GitHub function names are
case-insensitive, so `Always()` is `always()`). No job and no step on a
barrier path — including every job/step of a reusable workflow such a job
calls — sets `continue-on-error`: a tolerated HOLD exit would conclude the
verdict job "success" and release the mutation behind it. The single
tolerated step is `deploy-production.yml` → `verify-manifest` → "Download the
release manifest built for this commit", an artifact fetch whose miss the
next steps handle fail-closed (closed allowlist in the graph test). Every
verdict step runs unconditionally (only `rollback-target` is production-only)
and, as defence in depth, each consumer also re-requires the verdict job's
`decision` output: `certify`, `migrate-production` and `publish-update`
carry `needs.<verdict job>.outputs.decision == 'PHASE_PASS'` in their `if`,
`rollback` requires it for a production re-pin, `promotion-ready` fails
unless the pre-mutation decision is `PHASE_PASS`, and `release-metadata`
unless the post-rollout decision is `ROLLOUT_VERIFIED[_PARTIAL]`. All of this is graph-tested in
`scripts/ci/__tests__/production-mutation-graph.test.mjs` with injected
mutants.

**Verdict TOCTOU (approval waits).** A verdict is evaluated *before* the
Environment approval wait, which can take days while evidence goes stale or a
newer run for the SHA goes red. The first production mutation job
(`publish-scorecard-secret` in `deploy-production.yml`; `deploy` and
`deploy-backend` need it) and `publish-update` in `mobile.yml` bind their
Environment, so their steps run only after approval; before any mutating step
they re-check THIS run's verdict artifact with the workflow ref's verifier:
`verify --same-run --expect-sha … --expect-phase <phase> --expect-decision
PHASE_PASS --enforce-max-age` (policy `phases.<phase>.maxVerdictAgeHours`,
4 h). Too old ⇒ nothing is mutated; **Re-run all jobs** to re-evaluate (a
"re-run failed jobs" keeps the old verdict). The frontend `deploy` therefore
waits for that re-check (one more approval click than before).

The frontend `deploy` and backend `deploy-backend` jobs run inside
`reusable-deploy.yml` / `reusable-helm-deploy.yml`, which bind the production
Environment themselves — each waits for its OWN approval, which can come days
after the verdict and after `publish-scorecard-secret`'s re-check. So they
re-check again: `deploy-production.yml` passes `verdict_artifact` /
`verdict-artifact` (`candidate-evidence-pre-mutation`) and `verdict_sha` /
`verdict-sha` (`needs.verify-promotion.outputs.sha`, the SHA the verdict
evaluated), and the reusable job — after its approval, before kubectl/helm is
installed or a kubeconfig written — runs `verify --same-run --expect-sha …
--expect-phase pre-mutation --expect-decision PHASE_PASS --expect-environment
production --enforce-max-age`, bound to exactly what it rolls out
(`--expect-image` for every frontend image; `--expect-manifest` for the
release-manifest bytes of the backend rollout). The reusable workflows refuse,
unconditionally and first, to run for any environment other than `staging`
(or for the `aivo-prod` namespace under any name) without that verdict, so a
new production caller cannot silently skip it; `deploy-staging.yml` calls them
unchanged. `smoke-backend` (`reusable-smoke.yml`) is read-only. Residual,
tracked as a follow-up outside this change: `migrate-production`
(`reusable-db-migrate.yml`) re-checks nothing after its own approval.

**No installation deadlock.** The pre-mutation phase never requires a live
production audit, so a not-yet-installed production service (e.g.
`model-serving-svc`, today `cluster-read-not-found:deployment`) can receive its
first controlled installation. `deploy-from-manifest.sh` HOLDs a component
whose operator prerequisites are missing and records it in the deploy report;
the post-rollout phase accepts a HELD component only when its scope
(`heldComponentScopes`: `model-serving-svc` → `model`) is justified
not-applicable. Nothing in `deploy-production.yml` creates a model traffic
binding (`POST /internal/deployments` on model-serving-svc) — graph-tested — so
unqualified model traffic stays closed after installation. Production
migrations do not depend on production promotion (they depend on the
migrated commit's CI/staging), and `verify-migrations-current` still runs
before promotion, so the migrate-then-promote order has no cycle.

**Traffic activation.** Learner traffic for every runtime-routed model is held
by the durable `AIVO_MODEL_KILL_SWITCH` lever in
`values-production-model-serving-svc.yaml`. Removing a model from it (or the
key itself) is refused unless `scripts/ci/production-model-traffic.json`
carries a committed activation for that model and its artifact digest: the
passing serving-gate evidence run (workflow that runs `python -m
model_serving_svc.serving_gate`, run id, artifact, environment, and the
artifact's committed `aivo.model-serving.serving-gate-evidence/1` bytes under
`docs/release/model-traffic/`, sha256-pinned — decision GO, pool PASS,
runtime identity accepted, a traffic stage and an identity-verified canary
served by exactly that digest) and a signed `aivo.model-traffic-stage-decision/1`
under `ml/approvals/` (active governance key version, payload digest
recomputed from the file, same model/digest/stage, `environment: production`,
reviewing exactly that evidence, within the model's signed serving ceiling).
`scripts/ci/production-model-traffic.mjs` enforces it through
`model-serving-production-install.test.mjs` in CI job
`model-program-integration` — a required job of the pre-mutation policy — so
a candidate that opens traffic without that evidence cannot pass
`verify-candidate-evidence`. The HMAC value and the run's artifact bytes are
verified by the reviewer with the keyring and `gh api
repos/<repo>/actions/runs/<run id>/artifacts` (CI holds neither the key nor
the evidence run); today no model is activated.

## Store release: native-fingerprint carry-forward

`apps/mobile/app.json` uses the Expo `fingerprint` runtimeVersion policy, so a
store binary's `runtimeVersion` is the hash of its native layer. A commit whose
iOS **and** Android fingerprints equal the newest PASS production store
release's runs on the binaries already in the stores; its JavaScript reaches
them over the air (`mobile.yml` `publish_ota`). For such a commit the
`mobile-store-release` evidence is a carry-forward record, not a resubmission
(`scripts/ci/mobile-native-baseline.mjs`):

* `gitSha` = the candidate; `result` PASS, production track/profile,
  `submitMode` exact-id — the same content checks as a store build;
* `builds`, `iosSubmissionId`, `androidSubmissionId` = the root store build's
  exact ids; `nativeFingerprints` = the candidate's; `nativeBaseline` = the
  root store build (`gitSha`, `runId`, sha256 of its evidence bytes) and
  `carriedFrom` = the evidence it was derived from (chains stay rooted);
* the Mobile Release run is still `workflow_dispatch`, still needs the E2E
  certification gate and the `mobile-production` approval, so the evidence
  identity (`workflowId`, jobs `certification-gate` + `release`) is unchanged.

Fail closed: no baseline, an unusable one (not PASS / production / exact-id /
FINISHED submissions / fingerprint runtimeVersions), an unresolvable or
non-fingerprint candidate runtimeVersion, or any mismatch → `build` (a real
store build and submission). `store_build=never` fails instead of building;
`store_build=always` forces a store build. `deploy-production.yml`
re-proves every carry-forward before promotion: the named root run must be a
successful dispatched `mobile-release.yml` whose `mobile-release-evidence`
bytes hash to `nativeBaseline.evidenceSha256` and carry the same build and
submission ids and fingerprints (`verify-carry-forward`). Mobile device
certification (`mobile-device-certification`) is untouched: it is still
required for every mobile-scope promotion.

## Scope: full vs emergency-partial

* **full** (default, `scripts/ci/production-release-scope.json` ships with no
  exclusions): every component is required. The same file's `model` block is
  the release's committed model scope (release kind + required pools); the
  verdict records it (`scope.model`) and binds the model audit and the serving
  gate to it.
* **emergency-partial**: at least one justified exclusion. Sources:
  * `require_mobile=false` + `mobile_waiver_reason` (existing dispatch input)
    → `mobile` not applicable for this run;
  * a reviewed PR adding a waivable component (`mobile`, `model`) to
    `scripts/ci/production-release-scope.json` → `notApplicable.<component>`
    with `justification`, `ticket` and a UTC `expires` date (expired → HOLD);
  * existing-gate waivers are recorded as scope waivers and cap the decision
    at partial: `require_restore_drill=false` (`restore-drill`),
    `accept_governance_waiver=true` (`branch-governance`), and any image
    promoted under the Clerk-waiver marker (`clerk-matrix`).
  Justifications must be explicit (≥ 10 non-space characters). Build,
  staging, CI, DB certification, Security, supply chain, both E2E suites, the
  production rollout and a production release are **never** waivable.

## Operator flow

1. Pick the candidate: the newest `main` SHA whose CI, Security, E2E, real-infra,
   gitleaks and sbom-sign runs are **completed and green**, whose staging run
   stamped `staging-certified-<sha>` (now requires green CI), and — for full
   scope — whose nightly/dispatched **full** Mobile E2E lane, Mobile Release and
   model runtime qualification are green for that SHA (a later failed
   exact-release lane for the same SHA HOLDs). Deploy — Staging dispatches the
   full exact-release Mobile E2E lane (`dispatch-mobile-e2e`, `suite=full`) and,
   for a SHA on `main`, model runtime qualification (`dispatch-model-qualification`,
   `candidate_sha=<sha>`) after every successful deployment, so both exist for
   every staged candidate without an operator step; Mobile E2E has no
   `workflow_run` lane.
2. Production schema first (only if the release adds migrations):
   `gh workflow run migrations.yml --ref main -f environment=production -f action=migrate`
   — `verify-migration-evidence` must PASS for the dispatched commit before the
   `production` reviewer is asked; artifact `candidate-evidence-production-migration`
   records which commit's migrations production received.
3. Dispatch: `gh workflow run deploy-production.yml -f git_sha=<sha>` (plus the
   existing waiver inputs only when justified).
4. `verify-candidate-evidence` publishes artifact
   `candidate-evidence-pre-mutation` (`pre-mutation-verdict.json`,
   `pre-mutation-snapshot.json`) and the job summary table. HOLD → fix the
   named evidence and re-dispatch; nothing was mutated.
5. Approve the `production` Environment only after reading that summary, and
   within 4 h of it (`publish-scorecard-secret` re-checks the verdict's age and
   decision after the approval; later ⇒ nothing is mutated, Re-run all jobs).
6. After rollout, `verify-post-rollout-evidence` publishes
   `candidate-evidence-post-rollout`. For model scope, dispatch
   `gh workflow run model-production-readiness.yml -f environment=production
   -f candidate_sha=<sha> -f release_scope=committed -f required_pools=committed
   -f run_serving_gate=true` **after** `deploy-backend` finished (the serving
   gate can only GO once the committed pools serve a traffic binding); if the post-rollout job already
   HOLD-ed on `model-production-readiness:evidence-missing|evidence-predates-rollout`,
   re-run that failed job once the audit passed — within 72 h of the rollout
   and before any other production mutation (otherwise promote again).
   `release-metadata` records the GitHub Deployment (payload: decision, scope,
   verdict sha256, and `productionGo` naming the P11 certificate as the GO
   authority) only on `ROLLOUT_VERIFIED` / `ROLLOUT_VERIFIED_PARTIAL`. The
   production GO decision is the outcome of `production-certificate.yml`
   (triggered by the deploy run's completion).
7. Mobile JS/asset hotfix over the air (never on push):
   `gh workflow run mobile.yml --ref main -f publish_ota=true -f ota_sha=<released sha> [-f ota_base_sha=<previous OTA sha>]`
   — `verify-ota-evidence` requires a verified production release of `<released sha>`
   that production still runs (no later promotion or production rollback) and
   its full device certification; then the `mobile-production` reviewer
   (within 4 h — `publish-update` re-checks the verdict after approval).
8. Rollback is the separate emergency path (`docs/devops/rollback-runbook.md`):
   previous-ReplicaSet revert, or a production re-pin gated by `rollback-target`.

### Certify a branch SHA on staging

Because pushes to `claude/**` do not trigger `ci.yml`, certifying a branch commit
on staging uses `workflow_dispatch`. Every `git_sha` must be the full 40-character
lowercase hex SHA; the workflows reject short SHAs.

1. Run CI on the branch with `workflow_dispatch`:

   ```bash
   gh workflow run ci.yml --ref claude/<branch>
   ```

2. Wait for that CI run (including the P07 `db-certification` jobs) to pass.
3. Build and certify the candidate images for the exact SHA:

   ```bash
   gh workflow run build-artifacts.yml --ref claude/<branch> -f git_sha=<full 40-character SHA>
   ```

4. Deploy and certify the candidate on staging:

   ```bash
   gh workflow run deploy-staging.yml --ref claude/<branch> -f git_sha=<full 40-character SHA>
   ```

5. Check that `verify-candidate-ci` reports `PHASE_PASS` and `certify` ran
   (stamping `staging-certified-<sha>`).

Notes:
* The branch must contain the merged policy change allowing `workflow_dispatch`
  on `staging-certification` (`scripts/ci/candidate-evidence-policy.json`).
* Only `claude/**` branches (in addition to `main`) are trusted staging
  evaluators today (`phases.staging-certification.evaluatorWorkflow.refs` and
  the `ci` / `db-certification` phase overrides).

### Exact verification commands

```bash
RUN=<deploy-production run id>; SHA=<candidate sha>
# 1. Key-less provenance (preferred): read the verdict that run PUBLISHED, via the
#    Actions API (run = deploy-production.yml, id 302713686, on main; artifact
#    produced by verify-post-rollout-evidence in the latest attempt; zip digest checked).
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify \
  --run "$RUN" --expect-sha "$SHA" --expect-phase post-rollout \
  --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL
# 2. A downloaded copy: must equal the published one (with --run — run identity)
#    or carry a verified HMAC (with the key — proves only that a key holder sealed
#    it). Both refuse a verdict evaluated under a policy other than the committed
#    one; for a release made before a policy change, extract that policy
#    (git show <evaluator.workflowSha>:scripts/ci/candidate-evidence-policy.json > /tmp/policy.json)
#    and add --policy /tmp/policy.json — only if you trust that policy.
gh run download "$RUN" -n candidate-evidence-post-rollout -D verdict
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify \
  --run "$RUN" --verdict verdict/post-rollout-verdict.json --expect-sha "$SHA" \
  --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL
CANDIDATE_EVIDENCE_HMAC_KEY=... node scripts/ci/verify-candidate-evidence.mjs verify \
  --verdict verdict/post-rollout-verdict.json --expect-sha "$SHA" \
  --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED --require-signature
# Human-readable table:
node scripts/ci/verify-candidate-evidence.mjs summarize --verdict verdict/post-rollout-verdict.json
# Reproduce the decision offline from the recorded snapshot. The result is a
# REPRODUCTION (evaluator.mode offline-snapshot): never signed and never
# accepted by `verify` or any surface as a decision.
GITHUB_RUN_ID="$RUN" GITHUB_RUN_ATTEMPT=<attempt> \
node scripts/ci/verify-candidate-evidence.mjs evaluate --phase post-rollout --sha "$SHA" \
  --snapshot verdict/post-rollout-snapshot.json --now <verdict generatedAt> \
  --manifest <release-manifest.json> --db-cert-manifest scripts/ci/db-certification-manifest.json \
  --pre-mutation-verdict <pre-mutation-verdict.json> --out /tmp/re-evaluated.json
# Live preview of any candidate from a workstation (read-only; needs actions:read).
# Outside GitHub Actions this is an "online-local" PREVIEW — never a decision.
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs evaluate \
  --phase pre-mutation --sha "$SHA" --manifest <release-manifest.json> \
  --db-cert-manifest scripts/ci/db-certification-manifest.json \
  --scope-file scripts/ci/production-release-scope.json --out /tmp/pre.json
```

Exit codes: `0` PHASE_PASS / ROLLOUT_VERIFIED[_PARTIAL] (or an accepted verdict), `1` HOLD (or a rejected verdict), `2` usage/config error.

The production GO itself is verified on the certificate:
`node scripts/release/production-certificate.mjs verify --run <production-certificate run id> --expect-sha "$SHA" --require-provenance`
(or `--certificate <certificate.json> --require-provenance` with `PRODUCTION_CERTIFICATE_HMAC_KEY`).

### Surfaces that consume the verdict

* The `deploy-production.yml` job summaries (rendered from the verdict).
* `scripts/ci/generate-operational-readiness-report.mjs` and
  `scripts/ci/generate-enterprise-release-evidence.mjs`:
  * `CANDIDATE_EVIDENCE_RUN_ID=<deploy-production run id>` + `GITHUB_TOKEN`
    (optionally `CANDIDATE_EVIDENCE_PHASE`, default `post-rollout`): the
    surface reads the verdict from that run's artifact through the API —
    run-identity provenance without a key;
  * or `CANDIDATE_EVIDENCE_VERDICT=<verdict.json>`: a decision other than HOLD
    is shown only with `CANDIDATE_EVIDENCE_HMAC_KEY` (verified HMAC — labelled
    as "sealed by a key holder, not run identity").
  They render the **production GO decision** from the P11 certificate only
  (`PRODUCTION_CERTIFICATE_RUN_ID=<run id>` — run identity — or
  `PRODUCTION_CERTIFICATE=<certificate.json>` with a verified
  `PRODUCTION_CERTIFICATE_HMAC_KEY`; verified: sealed, this SHA, the committed
  requirements, the FULL_GO invariant, self-consistent; absent/invalid/
  hash-only => HOLD)
  and, below it, the **rollout verification**: the verdict's decision
  verbatim only for the **post-rollout verdict for `production`** of the SHA
  the surface names, after re-checking
  integrity, SHA, the trusted online evaluator, the committed policy digest
  (`policy.sha256`) and provenance. A pre-mutation verdict (in flight), a
  staging-certification or any other phase's verdict, a verdict for another
  environment, a surface that does not know its SHA ("SHA unknown"), and
  absent, unreadable, tampered, foreign, offline-reproduced, other-policy or
  unproven verdicts all render as **HOLD**. A valid `ROLLOUT_VERIFIED` is
  labelled as a rollout verification, never as a GO. The enterprise report's
  own "GO" is the admin-certification *lane* decision, not a production GO.

## Integrity, signing and provenance

* **sha256** over canonical JSON (`integrity.sha256`) is always present. It
  proves only **self-consistency**: anyone can recompute it after an edit.
* **HMAC-SHA256** over the same bytes when `CANDIDATE_EVIDENCE_HMAC_KEY` is set.
  Only the trusted **online** evaluation inside GitHub Actions is signed;
  offline reproductions (`--snapshot`) and local previews never are, even with
  the key in the environment. With the key set the post-rollout phase
  **requires** the pre-mutation verdict's signature, and the
  `production-release` evidence requires the release verdict's. Same
  convention as `verify-restore-receipt.mjs`.
  **What a verified HMAC proves — and what it does not:** only that a holder of
  the key sealed the verdict. Provisioned as a *repository* secret (the run
  package's default, so the read-only verdict jobs need no Environment), it is
  readable by a workflow run on **any branch** of this repository: anyone who
  can push a branch can make a workflow sign a hand-written verdict that claims
  `evaluator.mode online` and a `deploy-production.yml@refs/heads/main`
  workflow ref. It is therefore **not run identity**. The gates themselves
  never rely on it (they bind provenance by run identity: same-run artifacts,
  or the producing run's artifact read through the API), and `verify` /
  surfaces label it "sealed by a key holder — not run identity". For the
  provenance of a production decision use `verify --run <id>`
  (`CANDIDATE_EVIDENCE_RUN_ID` for surfaces). Making the HMAC mean more is an
  operator/security-owner decision: store the key only as a secret of an
  Environment whose deployment-branch policy is `main` with no required
  reviewers, and bind the verdict jobs to it (not done here — the
  staging-certification evaluator also runs on `claude/**` branches, and an
  Environment that does not exist is auto-created unprotected).
* **Policy digest**: `policy.sha256` is the sha256 of the policy bytes the
  verdict was evaluated under. `verify` and every surface refuse a decision
  evaluated under any policy other than the committed one (a weakened policy —
  e.g. from a `claude/**` staging evaluation — is not this policy's decision).
  To check an older verdict after a policy change, pass the policy it was
  evaluated with explicitly: `git show <evaluator.workflowSha>:scripts/ci/candidate-evidence-policy.json > /tmp/p.json`
  then `verify … --policy /tmp/p.json` (new verdicts record
  `evaluator.workflowSha`).
* **Evaluator provenance**: every verdict records `evaluator` (`mode`
  `online` | `online-local` | `offline-snapshot`, repository, workflow ref,
  workflow sha, run id). A decision other than HOLD is consumed only when the
  evaluator is the phase's trusted workflow (policy
  `phases.<phase>.evaluatorWorkflow`) on a trusted ref, online, under the
  committed policy — and provenance is **established**: `verify --run <id>`
  (the verdict as published by that run's artifact, read through the API — run
  identity), `verify --same-run` inside the producing run (run identity), or a
  verified HMAC (key possession only, see above). A HOLD verdict needs only
  integrity (it can never authorize anything).
* **Consumption age**: `verify --enforce-max-age` (policy
  `phases.<phase>.maxVerdictAgeHours`) or `--max-age-hours <n>` refuses a
  verdict that is older than the bound when it is consumed (see "Verdict
  TOCTOU" above).

## Run package (BLOCKED_REAL_ENV — cannot be executed from a source workspace)

1. Merge the P07 certification jobs and this change to `main`; wait for CI,
   Security, E2E, real-infra, gitleaks, sbom-sign and Build & Publish on the
   merge SHA; Deploy — Staging must show `verify-candidate-ci` PHASE_PASS and
   stamp the marker. Mobile pushes no longer publish an OTA (Mobile run on the
   merge SHA: `publish-update` / `verify-ota-evidence` skipped).
2. Evidence expected to be missing today (HOLD by design): the scheduled full
   Mobile E2E lane last failed (run 35815707186) and the post-deploy lane for
   `966512ff` failed (35810184806 — now `newer-run-failed`); production
   `model-serving-svc` is not installed (audit 35845313162); the
   model-runtime-qualification workflow is path-filtered on push (Deploy —
   Staging's `dispatch-model-qualification` now dispatches it for every staged
   `main` SHA; to produce it by hand, dispatch
   `gh workflow run model-runtime-qualification.yml --ref main -f
   candidate_sha=<sha>` (works whenever `<sha>` is on main, not only while it
   is main HEAD; expected evidence: run title `model-runtime-qualification —
   candidate: <sha>`, artifact `model-runtime-qualification-attestation` with
   `sha` = `<sha>`; the GPU preflight stays off unless `-f gpu_preflight=true`);
   Mobile Release must run on the production track for it: `gh workflow run
   mobile-release.yml --ref main -f track=production -f platform=all -f
   release_sha=<sha>` (expected: title `Mobile Release production — <sha>`,
   `mobile-release-evidence.gitSha` = `<sha>`). With the default
   `store_build=auto` it submits to the stores only when `<sha>`'s native
   runtime fingerprints differ from the newest PASS production store
   release's; otherwise it records `releaseMode: carry-forward` evidence (see
   "Store release: native-fingerprint carry-forward" below). After a green
   exact-release Mobile E2E lane, `mobile-release-carry-forward.yml`
   dispatches the carry-forward run automatically (`store_build=never`, still
   behind the `mobile-production` approval). `deploy-production.yml`
   verifies that evidence against the manifest commit directly, so the
   Build & Publish manifest need not be rebuilt.
3. If the release carries migrations: `gh workflow run migrations.yml --ref main
   -f environment=production -f action=migrate`; record the
   `candidate-evidence-production-migration` artifact.
4. Dispatch `deploy-production.yml -f git_sha=<sha>` and record: the
   `candidate-evidence-pre-mutation` artifact, the approval, the
   `candidate-evidence-post-rollout` artifact, the GitHub Deployment payload,
   and `verify --run <run id>` output. Expected honest outcome now: **HOLD**
   (full scope), or `ROLLOUT_VERIFIED_PARTIAL` only for a reviewed
   emergency-partial scope whose every remaining component is green; then the
   `production-certificate.yml` run for the deploy run and its
   `production-certificate-<sha>` artifact (the production GO decision —
   expected HOLD / BLOCKED_REAL_ENV today).
5. Only after a verified release: an OTA via `mobile.yml` (`publish_ota`) — of the
   release production still runs — and, if ever needed, a production re-pin
   via `rollback.yml` can pass their gates.
6. Expected on the first real production dispatch after this change: the
   `production` approval is asked first for `publish-scorecard-secret` (its
   log shows `verify … --enforce-max-age` passing "within 4h") and then,
   separately, for `deploy / deploy` and `deploy-backend / deploy`, whose
   first steps log the same re-check (`Re-check the pre-mutation verdict
   after approval`, with `--expect-image` / `--expect-manifest`); approving
   ANY of the three more than 4 h after the pre-mutation verdict must fail
   that job before any `kubectl`/`helm` (expected evidence: the job log line
   `verdict is <n>h old … it may be consumed for at most 4h` and no
   `Install kubectl` step executed).
   The first nightly `Database Migrations` run after the merge must be titled
   `Database Migrations schedule — migration cycle`.
