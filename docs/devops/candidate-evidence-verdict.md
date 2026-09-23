# Candidate-evidence verdict (P01) — binding production promotion to one exact candidate

> Canonical verifier: `scripts/ci/verify-candidate-evidence.mjs`
> (pure core `scripts/ci/candidate-evidence-core.mjs`, GET-only fetch layer
> `scripts/ci/candidate-evidence-github.mjs`). Policy:
> `scripts/ci/candidate-evidence-policy.json`. Release scope:
> `scripts/ci/production-release-scope.json`. Tests:
> `scripts/ci/__tests__/verify-candidate-evidence.test.mjs`,
> `scripts/ci/__tests__/production-mutation-graph.test.mjs`.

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
| `production-rollout` (post-rollout) | **this** `deploy-production.yml` run (302713686) | verify-candidate-evidence, promotion-ready, publish-scorecard-secret, `deploy / deploy`, verify-release-identity, `deploy-backend / deploy`, `smoke-backend / smoke`; `deploy-report-production` (ok, not a dry run, same manifest, no unjustified HELD component) |
| `model-production-readiness` (model scope, post-rollout) | `model-production-readiness.yml` (364996276) | audit dispatched **after** this rollout completed (≤ 24 h); `model-readiness-production-<runId>` with exitCode 0 and no blockers |

Identity rules for every run: repository and head repository
`artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (no forks), workflow path **and**
numeric id, an allowed event, head branch `main` (the staging-certification
phase also accepts `claude/**` pushes), exact head SHA. The **newest**
identity-matching run is the evidence and its **latest attempt** is judged
(`jobs?filter=latest`); artifacts must come from that run, that head SHA and
the producing job's latest execution window, not expired, with the downloaded
zip matching the API digest. Maximum age: 168 h (model audit 24 h).

### Reason codes (all HOLD)

`evidence-missing`, `evidence-pending`, `evidence-stale`,
`evidence-unobservable` (API failure — unknown is never a pass),
`evidence-timestamp-invalid`, `evidence-predates-rollout`, `run-failed`,
`run-cancelled`, `run-skipped`, `job-missing`, `job-failed`, `job-cancelled`,
`job-skipped` (a skipped required job HOLDs although GitHub calls the run
"success"), `identity-repository-mismatch`, `identity-workflow-mismatch`,
`identity-event-mismatch`, `identity-branch-mismatch`,
`identity-sha-mismatch`, `identity-run-mismatch`, `artifact-missing`,
`artifact-expired`, `artifact-not-from-run`,
`artifact-not-from-latest-attempt`, `artifact-ambiguous`,
`artifact-unreadable`, `artifact-content-invalid`, `manifest-missing`,
`manifest-digest-mismatch`, `manifest-commit-mismatch`,
`manifest-run-mismatch`, `image-digest-mismatch`, `image-not-in-manifest`,
`component-held`, `db-certification-manifest-missing`,
`pre-mutation-verdict-missing|invalid|mismatch`, `scope-invalid`,
`policy-invalid`, `candidate-invalid`. Each is reported as
`<evidenceId>:<code>` with a one-line detail.

## Phases and decisions

| Phase | Where | Requires | Possible decisions |
| --- | --- | --- | --- |
| `staging-certification` | `deploy-staging.yml` → `verify-candidate-ci` (needed by `certify`) | CI + P07 DB certification for the exact SHA; waits up to 60 min while CI is only pending | `PHASE_PASS`, `HOLD` |
| `pre-mutation` | `deploy-production.yml` → `verify-candidate-evidence` (needed by `promotion-ready`) | everything above except the live production audit and this run's rollout | `PHASE_PASS`, `HOLD` |
| `post-rollout` | `deploy-production.yml` → `verify-post-rollout-evidence` (needed by `release-metadata`) | everything again + this run's sealed pre-mutation verdict + rollout jobs + deploy report (+ model audit for model scope) | `FULL_PRODUCTION_GO` (full scope), `PARTIAL_SCOPED_GO` (emergency-partial), `HOLD` |

A complete candidate passes **its own phase only**: a pre-mutation
`PHASE_PASS` is never a GO, and consumers verify the phase. An
**emergency-partial** scope can never emit `FULL_PRODUCTION_GO` (enforced in
the core and re-checked by every consumer).

**No installation deadlock.** The pre-mutation phase never requires a live
production audit, so a not-yet-installed production service (e.g.
`model-serving-svc`, today `cluster-read-not-found:deployment`) can receive its
first controlled installation. `deploy-from-manifest.sh` HOLDs a component
whose operator prerequisites are missing and records it in the deploy report;
the post-rollout phase accepts a HELD component only when its scope
(`heldComponentScopes`: `model-serving-svc` → `model`) is justified
not-applicable. Nothing in `deploy-production.yml` creates a model traffic
binding (`POST /internal/deployments` on model-serving-svc) — graph-tested — so
unqualified model traffic stays closed after installation.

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
  staging, CI, DB certification, Security, supply chain, both E2E suites and
  the production rollout are **never** waivable.

## Operator flow

1. Pick the candidate: the newest `main` SHA whose CI, Security, E2E, real-infra,
   gitleaks and sbom-sign runs are **completed and green**, whose staging run
   stamped `staging-certified-<sha>` (now requires green CI), and — for full
   scope — whose nightly/dispatched full Mobile E2E lane, Mobile Release and
   model runtime qualification are green for that SHA.
2. Dispatch: `gh workflow run deploy-production.yml -f git_sha=<sha>` (plus the
   existing waiver inputs only when justified).
3. `verify-candidate-evidence` publishes artifact
   `candidate-evidence-pre-mutation` (`pre-mutation-verdict.json`,
   `pre-mutation-snapshot.json`) and the job summary table. HOLD → fix the
   named evidence and re-dispatch; nothing was mutated.
4. Approve the `production` Environment only after reading that summary.
5. After rollout, `verify-post-rollout-evidence` publishes
   `candidate-evidence-post-rollout`. For model scope, dispatch
   `gh workflow run model-production-readiness.yml -f environment=production`
   **after** `deploy-backend` finished; if the post-rollout job already
   HOLD-ed on `model-production-readiness:evidence-missing|evidence-predates-rollout`,
   re-run that failed job once the audit passed. `release-metadata` records
   the GitHub Deployment (payload: decision, scope, verdict sha256) only on
   `FULL_PRODUCTION_GO` / `PARTIAL_SCOPED_GO`.
6. Rollback is the separate emergency path (`docs/devops/rollback-runbook.md`).

### Exact verification commands

```bash
RUN=<deploy-production run id>; SHA=<candidate sha>
gh run download "$RUN" -n candidate-evidence-post-rollout -D verdict
# Tamper evidence + phase/decision/SHA binding (set the key to verify the HMAC):
CANDIDATE_EVIDENCE_HMAC_KEY=... node scripts/ci/verify-candidate-evidence.mjs verify \
  --verdict verdict/post-rollout-verdict.json --expect-sha "$SHA" \
  --expect-phase post-rollout --expect-decision FULL_PRODUCTION_GO --require-signature
# Human-readable table:
node scripts/ci/verify-candidate-evidence.mjs summarize --verdict verdict/post-rollout-verdict.json
# Reproduce the decision offline from the recorded snapshot (same policy; the
# post-rollout phase is bound to the deployment run, so name it):
GITHUB_RUN_ID="$RUN" GITHUB_RUN_ATTEMPT=<attempt> \
node scripts/ci/verify-candidate-evidence.mjs evaluate --phase post-rollout --sha "$SHA" \
  --snapshot verdict/post-rollout-snapshot.json --now <verdict generatedAt> \
  --manifest <release-manifest.json> --db-cert-manifest scripts/ci/db-certification-manifest.json \
  --pre-mutation-verdict <pre-mutation-verdict.json> --out /tmp/re-evaluated.json
# Live pre-mutation check of any candidate from a workstation (read-only; needs actions:read):
GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs evaluate \
  --phase pre-mutation --sha "$SHA" --manifest <release-manifest.json> \
  --db-cert-manifest scripts/ci/db-certification-manifest.json \
  --scope-file scripts/ci/production-release-scope.json --out /tmp/pre.json
```

Exit codes: `0` PASS/GO, `1` HOLD (or a rejected verdict), `2` usage/config error.

### Surfaces that consume the verdict

* The `deploy-production.yml` job summaries (rendered from the verdict).
* `scripts/ci/generate-operational-readiness-report.mjs` and
  `scripts/ci/generate-enterprise-release-evidence.mjs`: set
  `CANDIDATE_EVIDENCE_VERDICT=<verdict.json>` (optionally
  `CANDIDATE_EVIDENCE_HMAC_KEY`). They render the verdict's decision verbatim
  after re-checking integrity and SHA; absent, unreadable, tampered or foreign
  verdicts render as **HOLD**. The enterprise report's own "GO" is the
  admin-certification *lane* decision, not a production decision.

## Signing

`CANDIDATE_EVIDENCE_HMAC_KEY` (optional repository secret, not an Environment
secret so the read-only verdict jobs need no Environment approval). Unset: the
verdict carries only `integrity.sha256` over canonical JSON (edits are still
detected; a warning is emitted). Set: HMAC-SHA256 over the same canonical bytes
is added and the post-rollout phase **requires** the pre-mutation verdict's
signature. Same convention as `verify-restore-receipt.mjs`.

## Run package (BLOCKED_REAL_ENV — cannot be executed from a source workspace)

1. Merge the P07 certification jobs and this change to `main`; wait for CI,
   Security, E2E, real-infra, gitleaks, sbom-sign and Build & Publish on the
   merge SHA; Deploy — Staging must show `verify-candidate-ci` PHASE_PASS and
   stamp the marker.
2. Evidence expected to be missing today (HOLD by design): the scheduled full
   Mobile E2E lane last failed (run 35815707186); production
   `model-serving-svc` is not installed (audit 35845313162); the
   model-runtime-qualification workflow is path-filtered on push, so dispatch
   `gh workflow run model-runtime-qualification.yml --ref main` for the
   candidate SHA; Mobile Release must run on the production track for it.
3. Dispatch `deploy-production.yml -f git_sha=<sha>` and record: the
   `candidate-evidence-pre-mutation` artifact, the approval, the
   `candidate-evidence-post-rollout` artifact and the GitHub Deployment
   payload. Expected honest outcome now: **HOLD** (full scope), or
   `PARTIAL_SCOPED_GO` only for a reviewed emergency-partial scope whose every
   remaining component is green.
