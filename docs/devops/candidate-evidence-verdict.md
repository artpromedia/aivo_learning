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
[35779589215](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/35779589215)
**failed** while Deploy — Staging run
[35782771730](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/35782771730)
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
| `ci` | `ci.yml` (299163572) | verify-static/-test/-build, verify, release-gate, cross-platform-status, admin-svc-district-certification, `migration-cycle / migration-cycle`, billing/infra/model integration jobs, `ml-validate / validate`, every `python-validate (…) / validate` |
| `db-certification` (P07) | `ci.yml` | db-certification-family, db-certification-iep, db-certification; `db-certification-attestation` verified with `db-certification.mjs verifyCombined` against the **candidate's** committed required-suite manifest (PASS, zero skips, this SHA, family-svc + iep-svc) |
| `security` | `security.yml` (302784719) | gitleaks, trivy-fs, trivy-config, kube-policy, actions-security, sbom-validate, security-gate |
| `gitleaks`, `sbom-sign` | `gitleaks.yml` (299515337), `sbom-sign.yml` (300215689) | scan; sbom |
| `e2e-api-ui` | `e2e.yml` (299518286) | api-e2e |
| `e2e-realinfra` | `e2e-realinfra.yml` (303699891) | realinfra |
| `mobile-device-certification` (mobile scope) | `mobile-e2e.yml` (323891131), schedule / dispatch lanes | plan, seed-preflight, android/ios build + shards + `-cert`, ≥2 device jobs per platform, mobile-e2e-verdict; `e2e-certification-{android,ios}` verified with `verify-e2e-certification.mjs verifyOne`, suite `full` |
| `mobile-store-release` (mobile scope) | `mobile-release.yml` (302784710) | certification-gate, release; `mobile-release-evidence` (`gitSha` == SHA, production track/profile, PASS) |
| `model-runtime-qualification` (model scope) | `model-runtime-qualification.yml` (345023937) | the three source-level qualification jobs |
| `production-rollout` (post-rollout) | **this** `deploy-production.yml` run (302713686) | verify-candidate-evidence, promotion-ready, publish-scorecard-secret, `deploy / deploy`, verify-release-identity, `deploy-backend / deploy`, `smoke-backend / smoke`, finished ≤ 72 h ago; `deploy-report-production` (ok, not a dry run, same manifest, no unjustified HELD component) |
| `production-quiescence` (post-rollout) | `deploy-production.yml`, `rollback.yml` (302713691), `migrations.yml` (302784708) | no other promotion, production rollback or production migration ran — or is pending — after this run's `deploy-backend / deploy` completed |
| `model-production-readiness` (model scope, post-rollout) | `model-production-readiness.yml` (364996276) | audit dispatched **after** this rollout completed (≤ 24 h); `model-readiness-production-<runId>` with exitCode 0, no blockers, **every desired replica (> 0) Ready**, rollout observed, and the deployment serving exactly `<manifest model-serving-svc repository>@<digest>` |
| `production-release` (rollback-target, mobile-ota) | `deploy-production.yml` runs bound through their `candidate-evidence-post-rollout` artifact | verify-post-rollout-evidence, release-metadata; the post-rollout verdict of that run: sealed (HMAC when configured), online, evaluated by that run, a GO for this commit (and, for a re-pin, byte-identical manifest) — ≤ 90 days |

Identity rules for every run: repository and head repository
`artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (no forks), workflow path **and**
numeric id, an allowed event, head branch `main` (the staging-certification
phase also accepts `claude/**` pushes), exact head SHA. The **newest**
identity-matching run is the evidence and its **latest attempt** is judged
(`jobs?filter=latest`); artifacts must come from that run, that head SHA and
the producing job's latest execution window, not expired, with the downloaded
zip matching the API digest.

* **Negative evidence is never discarded.** A completed run of the same
  trusted workflow for the exact SHA that **failed after** the accepted run
  HOLDs the candidate (`newer-run-failed`) even when its event is not one the
  policy accepts as positive evidence — e.g. the post-deploy `workflow_run`
  device lane (35810184806) failing after a green scheduled full lane.
  Pull-request runs (a synthetic merge commit), forks, cancellations and older
  runs do not count.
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
`run-cancelled`, `run-skipped`, `newer-run-failed`, `job-missing`,
`job-failed`, `job-cancelled`, `job-skipped` (a skipped required job HOLDs
although GitHub calls the run "success"), `identity-repository-mismatch`,
`identity-workflow-mismatch`, `identity-event-mismatch`,
`identity-branch-mismatch`, `identity-sha-mismatch`, `identity-run-mismatch`,
`artifact-missing`, `artifact-expired`, `artifact-not-from-run`,
`artifact-not-from-latest-attempt`, `artifact-ambiguous`,
`artifact-unreadable`, `artifact-content-invalid`, `manifest-missing`,
`manifest-digest-mismatch`, `manifest-commit-mismatch`,
`manifest-run-mismatch`, `image-digest-mismatch`, `image-not-in-manifest`,
`component-held`, `production-changed-after-rollout`,
`db-certification-manifest-missing`,
`pre-mutation-verdict-missing|invalid|mismatch`, `evaluator-untrusted`,
`scope-invalid`, `policy-invalid`, `candidate-invalid`. Each is reported as
`<evidenceId>:<code>` with a one-line detail.

## Phases and decisions

| Phase | Where (trusted evaluator workflow) | Requires | Possible decisions |
| --- | --- | --- | --- |
| `staging-certification` | `deploy-staging.yml` → `verify-candidate-ci` (needed by `certify`) | CI + P07 DB certification for the exact SHA; waits up to 60 min while CI is only pending | `PHASE_PASS`, `HOLD` |
| `pre-mutation` | `deploy-production.yml` → `verify-candidate-evidence` (needed by `promotion-ready`) | everything above except the live production audit and this run's rollout | `PHASE_PASS`, `HOLD` |
| `post-rollout` | `deploy-production.yml` → `verify-post-rollout-evidence` (needed by `release-metadata`) | everything again + this run's sealed pre-mutation verdict + rollout jobs + deploy report + quiescence (+ model audit bound to the manifest digest for model scope) | `FULL_PRODUCTION_GO` (full scope), `PARTIAL_SCOPED_GO` (emergency-partial), `HOLD` |
| `production-migration` | `migrations.yml` → `verify-migration-evidence` (needed by `migrate-production`) | the migrated commit (`github.sha`): build, staging, CI incl. migration cycle, P07, Security, gitleaks, sbom-sign | `PHASE_PASS`, `HOLD` |
| `mobile-ota` | `mobile.yml` → `verify-ota-evidence` (needed by `publish-update`) | a GO production release of the commit + its device certification + CI/P07/Security/supply chain | `PHASE_PASS`, `HOLD` |
| `rollback-target` | `rollback.yml` → `verify-rollback-target` (needed by `rollback`, production re-pin only) | a GO production release of the commit for byte-identical manifest bytes (never current CI) | `PHASE_PASS`, `HOLD` |

A complete candidate passes **its own phase only**: a pre-mutation
`PHASE_PASS` is never a GO, and consumers verify the phase. An
**emergency-partial** scope can never emit `FULL_PRODUCTION_GO` (enforced in
the core and re-checked by every consumer).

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
unless the post-rollout decision is a GO. All of this is graph-tested in
`scripts/ci/__tests__/production-mutation-graph.test.mjs` with injected
mutants.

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

## Scope: full vs emergency-partial

* **full** (default, `scripts/ci/production-release-scope.json` ships with no
  exclusions): every component is required.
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
   post-deploy lane for the same SHA HOLDs).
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
5. Approve the `production` Environment only after reading that summary.
6. After rollout, `verify-post-rollout-evidence` publishes
   `candidate-evidence-post-rollout`. For model scope, dispatch
   `gh workflow run model-production-readiness.yml -f environment=production`
   **after** `deploy-backend` finished; if the post-rollout job already
   HOLD-ed on `model-production-readiness:evidence-missing|evidence-predates-rollout`,
   re-run that failed job once the audit passed — within 72 h of the rollout
   and before any other production mutation (otherwise promote again).
   `release-metadata` records the GitHub Deployment (payload: decision, scope,
   verdict sha256) only on `FULL_PRODUCTION_GO` / `PARTIAL_SCOPED_GO`.
7. Mobile JS/asset hotfix over the air (never on push):
   `gh workflow run mobile.yml --ref main -f publish_ota=true -f ota_sha=<released sha> [-f ota_base_sha=<previous OTA sha>]`
   — `verify-ota-evidence` requires a GO production release of `<released sha>`
   and its full device certification; then the `mobile-production` reviewer.
8. Rollback is the separate emergency path (`docs/devops/rollback-runbook.md`):
   previous-ReplicaSet revert, or a production re-pin gated by `rollback-target`.

### Exact verification commands

```bash
RUN=<deploy-production run id>; SHA=<candidate sha>
# 1. Key-less provenance (preferred): read the verdict that run PUBLISHED, via the
#    Actions API (run = deploy-production.yml, id 302713686, on main; artifact
#    produced by verify-post-rollout-evidence in the latest attempt; zip digest checked).
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify \
  --run "$RUN" --expect-sha "$SHA" --expect-phase post-rollout \
  --expect-decision FULL_PRODUCTION_GO,PARTIAL_SCOPED_GO
# 2. A downloaded copy: must equal the published one (with --run) or carry a
#    verified HMAC (with the key).
gh run download "$RUN" -n candidate-evidence-post-rollout -D verdict
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify \
  --run "$RUN" --verdict verdict/post-rollout-verdict.json --expect-sha "$SHA" \
  --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO,PARTIAL_SCOPED_GO
CANDIDATE_EVIDENCE_HMAC_KEY=... node scripts/ci/verify-candidate-evidence.mjs verify \
  --verdict verdict/post-rollout-verdict.json --expect-sha "$SHA" \
  --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO --require-signature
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

Exit codes: `0` PASS/GO, `1` HOLD (or a rejected verdict), `2` usage/config error.

### Surfaces that consume the verdict

* The `deploy-production.yml` job summaries (rendered from the verdict).
* `scripts/ci/generate-operational-readiness-report.mjs` and
  `scripts/ci/generate-enterprise-release-evidence.mjs`:
  * `CANDIDATE_EVIDENCE_RUN_ID=<deploy-production run id>` + `GITHUB_TOKEN`
    (optionally `CANDIDATE_EVIDENCE_PHASE`, default `post-rollout`): the
    surface reads the verdict from that run's artifact through the API —
    provenance without a key;
  * or `CANDIDATE_EVIDENCE_VERDICT=<verdict.json>`: a decision other than HOLD
    is shown only with `CANDIDATE_EVIDENCE_HMAC_KEY` (verified HMAC).
  They render the verdict's decision verbatim after re-checking integrity,
  SHA, the trusted online evaluator and provenance; absent, unreadable,
  tampered, foreign, offline-reproduced or unproven verdicts render as
  **HOLD**. The enterprise report's own "GO" is the admin-certification
  *lane* decision, not a production decision.

## Integrity, signing and provenance

* **sha256** over canonical JSON (`integrity.sha256`) is always present. It
  proves only **self-consistency**: anyone can recompute it after an edit.
* **HMAC-SHA256** over the same bytes when `CANDIDATE_EVIDENCE_HMAC_KEY` is set
  (optional repository secret, not an Environment secret so the read-only
  verdict jobs need no approval). Only the trusted **online** evaluation inside
  GitHub Actions is signed; offline reproductions (`--snapshot`) and local
  previews never are, even with the key in the environment. With the key set
  the post-rollout phase **requires** the pre-mutation verdict's signature,
  and the `production-release` evidence requires the release verdict's.
  Same convention as `verify-restore-receipt.mjs`.
* **Evaluator provenance**: every verdict records `evaluator` (`mode`
  `online` | `online-local` | `offline-snapshot`, repository, workflow ref, run
  id). A decision other than HOLD is consumed only when the evaluator is the
  phase's trusted workflow (policy `phases.<phase>.evaluatorWorkflow`) on a
  trusted ref, online — and provenance is **established**: a verified HMAC,
  `verify --run <id>` (the verdict as published by that run's artifact, read
  through the API), or `verify --same-run` inside the producing run. A HOLD
  verdict needs only integrity (it can never authorize anything).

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
   model-runtime-qualification workflow is path-filtered on push, so dispatch
   `gh workflow run model-runtime-qualification.yml --ref main` for the
   candidate SHA; Mobile Release must run on the production track for it.
3. If the release carries migrations: `gh workflow run migrations.yml --ref main
   -f environment=production -f action=migrate`; record the
   `candidate-evidence-production-migration` artifact.
4. Dispatch `deploy-production.yml -f git_sha=<sha>` and record: the
   `candidate-evidence-pre-mutation` artifact, the approval, the
   `candidate-evidence-post-rollout` artifact, the GitHub Deployment payload,
   and `verify --run <run id>` output. Expected honest outcome now: **HOLD**
   (full scope), or `PARTIAL_SCOPED_GO` only for a reviewed emergency-partial
   scope whose every remaining component is green.
5. Only after a GO release: an OTA via `mobile.yml` (`publish_ota`) and, if
   ever needed, a production re-pin via `rollback.yml` can pass their gates.
