# Production certificate (P11) — runbook

## Frozen candidate and external launch ledger

Do not commit post-freeze evidence into candidate A: recording A's SHA in a tracked file
creates B, and A's builds cannot certify B. The candidate checkout is data only and must
remain clean. Evidence is retrieved from Actions artifacts outside that checkout; the
workflow checks `git -C candidate status --porcelain --untracked-files=all` afterward.

The evaluator supports `--launch-ledger-run <id>` for a declared aggregate producer,
or `--launch-ledger <path>` / evaluator-ref
`docs/release/certificate-evidence/<A>/launch-ledger.json`. That file is only a pointer:
operator claims and hashes do not establish provenance. An aggregate's artifact replaces
its local copy. Separately owned blocks use `blockRecords`:

```json
{
  "blockRecords": {
    "accessibilityMatrix": {
      "workflowRun": { "id": "123456789", "attempt": 1 }
    }
  }
}
```

Each block needs a reviewed declaration under the ledger condition's `blockProducers`:

```json
{
  "accessibilityMatrix": {
    "producer": {
      "workflowPath": ".github/workflows/<producer>.yml",
      "workflowId": 123456,
      "branches": ["main"],
      "events": ["workflow_dispatch"],
      "candidateBinding": "record-and-title",
      "requiredJobs": ["<actual qualifying job>"],
      "artifact": { "name": "<actual artifact>", "file": "launch-ledger.json" }
    }
  }
}
```

The example identities are placeholders, not enabled producers. Do not declare a workflow
that only uploads operator assertions. Declare the actual qualification/review producer
only after it exists, with its numeric API workflow ID and substantive artifact.
Aggregate and per-block producers emit the same `aivo.launch-ledger/v1` envelope:

- `release`: exact `gitSha`, `manifestSha256` (digest of the promoted manifest bytes),
  `images`, `opsImages`, and `schemaJournals` (each journal's `latestTag` and `sha256`).
  Use `launchLedgerBinding(candidate)` from the core, not a parent commit or tag.
- `observedAt`: actual observation in the producer's current execution window.
- `workflowRun`: numeric `id`, latest `attempt`, exact `path`.
- Seven existing ledger blocks, or only the block the producer owns; each positive
  block carries A's SHA and substantive `evidenceRef`. Accessibility/defect and
  Focus-inclusive evidence additionally names an actual human `reviewer` and fresh
  `reviewedAt`; real human/device observations must never be inferred from fixtures.
- Focus-inclusive proof embeds `focusRequirements`; an evaluator-ref edit to the
  unverified Focus requirements template cannot satisfy external proof.

`candidateBinding: record-and-title` explicitly allows the evidence-only workflow's
head to differ from A. It must be `workflow_dispatch`, on a declared branch, with A's
**full** SHA in the run title; the artifact still binds A and the entire manifest/image/
schema identity exactly. Other producer types retain their strict head-SHA check.
API repository/head-repository, path/ID, latest run attempt, status/conclusion, required
jobs, observation window, freshness, artifact creation window, archive digest and file
digest are all verified. No unsigned local JSON, fork, failed rerun or modified archive
can turn a missing block green.

`--fetch-evidence` re-reads canonical P01 current producers for staging, sealed post-image
certification and signed mobile release, including latest-run/negative-rerun policy.
Mobile build/submission IDs and artifact bytes must match the promoted manifest. These
three blocks alone are automatically derived; a missing/red current producer overrides
an older positive operator claim. No automatic accessibility, learner-defect, Focus or
analytics assertion is generated. Their declared producer gaps remain HOLD.

Execution (no application rebuild for an evaluator-only evidence update):

```sh
node scripts/release/production-certificate.mjs evaluate \
  --sha "$A" --run "$DEPLOY_RUN_ID" --fetch-evidence \
  --candidate-root candidate --launch-ledger-run "$LEDGER_RUN_ID" \
  --out production-certificate/certificate.json \
  --summary-out production-certificate/certificate.md
```

Alternatively dispatch `production-certificate.yml` with `deploy_run_id` and optional
`launch_ledger_run_id`. Its normal online path performs the artifact retrieval. Evidence
produced after freezing A is uploaded by its producer, never copied into A. An operator
can update just reviewed evaluator-ref block pointers and re-run P11 against the same
deploy run. `pnpm evidence:launch -- --sha "$A" --certificate-run "$P11_RUN_ID"` reads
the provenance-verified P11 artifact; the tracked pending template cannot issue a green
standalone launch report. A launch-criteria pass alone is not production GO: every other
P11 condition must also pass. No merge or production mutation is authorized by this path.

The production certificate is **one machine-readable record** of whether one frozen candidate may
serve production, and why. It is assembled by `scripts/release/production-certificate.mjs` (thin
I/O) over `scripts/release/production-certificate-core.mjs` (pure) from the decisions the canonical
verifiers already made. It never re-derives them.

**It is the single production GO authority — and it gates no mutation.** Exactly one artifact can
claim a production GO: this certificate (`FULL_GO` / `PARTIAL_SCOPED`). The P01 candidate-evidence
verdicts are rollout-scoped and remain the MUTATION gates (`docs/devops/candidate-evidence-verdict.md`):
`PHASE_PASS` before the controlled installation, `ROLLOUT_VERIFIED` / `ROLLOUT_VERIFIED_PARTIAL` after
it (renamed from `FULL_PRODUCTION_GO` / `PARTIAL_SCOPED_GO`, which a verdict can no longer carry). The
certificate consumes them as conditions; nothing waits on the certificate, so a HOLD certificate
never takes a verified rollout out of rollback or OTA eligibility.

- `deploy-production.yml` → `release-metadata` records the GitHub Deployment as a **verified
  rollout** whose payload names this certificate as the GO authority (`productionGo`:
  `decidedBy: "P11 production certificate"`, `decidedHere: false`); it never claims a GO.
- Operator surfaces (`scripts/ci/generate-operational-readiness-report.mjs`,
  `scripts/ci/generate-enterprise-release-evidence.mjs`) render **"Production GO decision"** from this
  certificate only, verified by `productionGoSection` (sealed, this SHA, the committed requirements,
  the FULL_GO invariant, and **consistent with itself**: every condition's outcome class is the one
  its status implies, the summary counts are the conditions' counts, the outcome is no better than
  its conditions derive) — and below it the P01 **rollout verification**, labelled as never a GO.
  **A decision other than HOLD needs provenance**, as for the P01 surfaces:
  - `PRODUCTION_CERTIFICATE_RUN_ID=<production-certificate.yml run id>` + a `GITHUB_TOKEN`
    (actions:read) — **run identity** (`checkCertificateRunProvenance`): the certificate as that run
    published it, read through the Actions API — this repository (no fork), the workflow file
    `.github/workflows/production-certificate.yml` on `main`, event `workflow_run` or
    `workflow_dispatch`, completed; its `certificate` job's latest execution produced its one
    unexpired `production-certificate-<sha>` artifact (zip bytes = API digest; the name's SHA = the
    certificate's); the certificate names that run as its **online** evaluator on
    `…/production-certificate.yml@refs/heads/main`; and the run agrees with the outcome it published
    (`Evaluate` succeeded only for FULL_GO / PARTIAL_SCOPED, `Verify` and `Upload` succeeded, a
    FULL_GO / PARTIAL_SCOPED run concluded success). With `PRODUCTION_CERTIFICATE` also set, that file
    must equal the published one. The workflow is pinned by path: it has never run on `main`, so it
    has no numeric workflow id to pin yet — pin it in `CERTIFICATE_WORKFLOW` after its first run.
  - `PRODUCTION_CERTIFICATE=<certificate.json>` alone — shown as anything but HOLD only when its HMAC
    verifies with `PRODUCTION_CERTIFICATE_HMAC_KEY` (proves a key holder sealed it). A sha256 seal is
    **hash-only** — anyone can build a FULL_GO document and seal it — so it renders
    `HOLD — unproven (hash-only)`.
    No certificate, an invalid or self-contradicting one, a failed run read, or an unproven one ⇒ HOLD.
    `verify --run <id> --require-provenance` applies the same rule on the command line.

## 1. Outcome

Exactly one of:

| Outcome            | When                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `FULL_GO`          | Every required condition and journey check is `SATISFIED` by non-rehearsal evidence bound to the candidate; the post-rollout verdict is `ROLLOUT_VERIFIED` (full-scope verified rollout) with provenance; no scope constraint; re-proven from the certificate alone by `fullGoInvariantProblems`.                                                                                                      |
| `PARTIAL_SCOPED`   | Everything required is satisfied and at least one component (`mobile`, `model`) or `scopeable` journey check is `NOT_APPLICABLE` under a constraint in `docs/release/production-certificate-scope.json` that is justified, ticketed, unexpired, says how public claims are constrained and (for a component) matches the P01 verdict's own not-applicable scope. Needs an accepted production verdict. |
| `HOLD`             | Anything red, identity-mismatched, stale, skipped, waived or unverifiable, or evidence missing that needs no real environment to produce (a CI artifact, a declared evidence **producer gap**), or an invalid scope.                                                                                                                                                                                   |
| `BLOCKED_REAL_ENV` | Nothing is `HOLD`, but some evidence can only come from a real environment (production rollout, device lab, GPU, provider sandbox, a real drill) or exists only as a rehearsal.                                                                                                                                                                                                                        |

Per-condition statuses: `SATISFIED`, `NOT_APPLICABLE`, `MISSING`, `REHEARSAL`, `RED`, `MISMATCH`,
`STALE`, `SKIPPED`, `WAIVED`, `UNVERIFIABLE`. Every non-satisfied condition carries reason codes
(`evidence-stale`, `evidence-sha-mismatch`, `evidence-content-not-p01-judged`, …) and the run package
that produces the missing evidence.

The certificate binds: the candidate SHA, the release-manifest sha256 and every image / ops-image
digest, the schema revisions P07 certified (checked against the candidate's own migration journals),
the model-serving digest and the model-program four results, the target environment, the scope and
the evidence age. It is sealed like the P01 verdict: sha256 over canonical JSON; HMAC-SHA256 only
when evaluated online in Actions with `PRODUCTION_CERTIFICATE_HMAC_KEY` (not configured today — a CI
certificate's provenance is its workflow-run artifact, read back through the Actions API).

## 2. What it consumes (never re-derives)

| Condition                          | Canonical decision consumed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release.identity`                 | Build & Publish `release-manifest` (the deploy run's own copy, digest-checked)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `release.pre-mutation-verdict`     | P01 `verifyVerdictIntegrity` + `checkVerdictExpectations` + provenance; same deploy run as the post-rollout verdict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `release.post-rollout-verdict`     | P01 `assessVerdictForSurface` (integrity, SHA, trusted online evaluator, policy digest, run identity or HMAC); accepts `ROLLOUT_VERIFIED` / `ROLLOUT_VERIFIED_PARTIAL` — the verified rollout, a condition of the GO, never the GO                                                                                                                                                                                                                                                                                                                                                                          |
| `db.real-postgres-certification`   | P07 `verifyCombined` against the candidate's required-suite manifest; schema revisions vs the candidate journals; the bytes the P01 verdict judged                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `release.launch-evidence-ledger`   | `check-evidence-launch.mjs` `evaluateLaunch` at the SHA                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `model.production-readiness-audit` | the P01 verdict's `model-production-readiness` entry AND the report it judged (the same bytes) through `evaluateAudit` (image = manifest digest, environment production); 24 h freshness on both. A verdict entry whose report was not read is `UNVERIFIABLE`                                                                                                                                                                                                                                                                                                                                               |
| `model.serving-gate`               | `aivo.model-serving.serving-gate-evidence/1` from its producing workflow run's artifact: GO; every required pool (`requiredPools`) gated PASS with runtime identity accepted and sent a canary whose receipt pins the gated digest; that digest equals the one the production audit observed; observed after the rollout, inside the run. Producer (g2): `model-production-readiness.yml` dispatched for production with `run_serving_gate=true` — its `serving-gate / gate` job and artifact `serving-gate-production`; a document from any other run is refused. No such run exists for any candidate yet |
| `model.program-truth`              | `MODEL_PROGRAM_TRUTH.json` `runpodExecutionPathStatus` at the candidate, consumed as recorded                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `coverage.launch-matrix`           | `launch-coverage-core.mjs` `validateLaunchMatrix` (rights + serving evaluation + executed journey, per curriculum / subject / grade band / language combination, per learning profile and per connectivity mode)                                                                                                                                                                                                                                                                                                                                                                                            |
| `claims.public-audit`              | `scripts/check-public-claims.mjs --root <candidate> --release` (the evaluator's gate over the candidate's copy, in release mode)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `ops.restore-pitr`                 | C08 `verifyRestoreReceipt` (stanza/db/tables/age/RPO/image) — signed with the key, or vouched for by the certified run's `verify-restore-drill` job; `pgbackrest` only (a basebackup-archive restore is a rehearsal)                                                                                                                                                                                                                                                                                                                                                                                        |
| `ops.*` drills                     | the run of the drill's declared **producer** workflow (below): `rollback.yml` for `ops.deployment-rollback`, and the g2 dispatch-only `ops-drill-model-rollback.yml` (staging only until the P01 post-rollout quiescence watches it), `ops-drill-alert-routing.yml`, `ops-drill-capacity-cost.yml` and `ops-drill-incident-exercise.yml`, each publishing its record as an `ops-drill-<kind>` artifact. A record that is not that run's artifact HOLDs; none of these drills has run yet                                                                                                                    |
| `journey.*`                        | P07 suite results, the staging journey report of the run P01 accepted, device certifications (`verifyOne`, the bytes P01 judged, ledger checks), execution reports read from their producer run's artifact; P01 job conclusions only as supplementary context                                                                                                                                                                                                                                                                                                                                               |

**Operator-named evidence is bound to its producing run.** An ops-drill record, a serving-gate
document or a journey execution report is only a _pointer_ to the workflow run that produced it.
The CLI reads that run through the Actions API and the core (`runBindingParts`) accepts it only if:

- it is a run of the producer workflow the requirements declare (`producer.workflowPath`), in this
  repository (not a fork), `completed`/`success`;
- its `head_sha` is the candidate — dispatch drill workflows **from the candidate ref**;
- the record's observation time (`executedAt` / `observedAt`) lies inside the run's own window;
- its title (a dispatch's inputs, e.g. `rollback.yml`'s run-name) matches `producer.displayTitle` — a
  no-op rollback (`target none`, `components none`) is not a drill — and the jobs that do the work
  (`producer.requiredJobs`) concluded `success`;
- where the producer publishes an artifact, the evidence _is_ that artifact's bytes: a serving-gate
  document is replaced by the artifact, an execution report is re-normalized from the raw report in
  the artifact for the run's own head SHA; an operator-edited copy is refused.

Measurements (`requiredMeasurements`) are derived from the run (`producer.measure`, e.g. the
rollback job's duration and its fail-closed health-check conclusion), never read from the record.
The record must still name `candidateSha`, `manifestSha256` (required) and an `environment` that
agrees with the run. Where no producer exists, the requirements declare the gap (`producerGap`) and
the condition or check HOLDs (`evidence-producer-missing`); any records are listed as ignored.

A journey check is satisfied only when at least one satisfied item is a **real-service** execution
(`deployed`, `deployed-device`, `ci-real-service`, `ci-real-db`) that shows which cases executed. A P01
job conclusion (`ci-job-conclusion`) never counts, whatever class it is given: it does not show which
suites ran or skipped (DATABASE_URL-gated suites self-skip). In-process and static evidence are
supplementary. A `tenants: 2` check needs, for **each** direction (`a-denied-b`, `b-denied-a`), a
named executed test (`twoTenantCases`: spec + exact title, or a device flow) that passed in a
real-service item — an actor of each tenant refused the other's data. A `producer-gap` item (a
behavior no established suite exercises for the candidate) HOLDs until a producer exists.

## 3. How it is produced

`.github/workflows/production-certificate.yml` runs when a **Deploy — Production** run completes
(and on `workflow_dispatch` with `deploy_run_id`):

1. self-test (`node --test scripts/release/__tests__/production-certificate.test.mjs`);
2. `resolve --run <id>`: the SHA from the run's published verdicts (run identity);
3. checkout of the candidate tree **as data** into `candidate/` (nothing from it is executed);
4. `evaluate --sha <sha> --run <id> --fetch-evidence --candidate-root candidate --evidence-dir docs/release/certificate-evidence/<sha>`;
5. `verify --expect-sha <sha>` and upload `production-certificate-<sha>` (certificate.json +
   certificate.md, 90 days).

Permissions: `contents: read`, `actions: read`; GET requests only. The job is red whenever the
outcome is not `FULL_GO`/`PARTIAL_SCOPED` — "not certified", not a failure to block anything. The
deploy run publishes the receipt its C08 gate verified as `restore-drill-receipt`.

`ci.yml` `verify-static` runs the P11 tests (certificate, launch coverage, public-scope rules) and
`production-certificate.mjs validate` (every path, P01 evidence id, P07 suite, journey-manifest id
and Maestro flow in the requirements resolves; the matrix and scope are valid).

## 4. Verify a certificate (reproducible)

```bash
# run identity (preferred; GITHUB_TOKEN with actions:read):
node scripts/release/production-certificate.mjs verify --run <production-certificate run id> \
  --expect-sha <sha> --require-provenance [--expect-outcome FULL_GO,PARTIAL_SCOPED] [--max-age-hours 72]
# or the downloaded file (a decision other than HOLD is proven only by a verified HMAC):
gh run download <production-certificate run> -n production-certificate-<sha>
node scripts/release/production-certificate.mjs verify --certificate certificate.json \
  --expect-sha <sha> --require-provenance
node scripts/release/production-certificate.mjs summarize --certificate certificate.json
```

`verify` fails on any edit after sealing, a certificate for another SHA, evaluation under other
requirements than the committed ones (`requirements.sha256`), a forged `FULL_GO` that violates the
invariant, a certificate that contradicts itself (condition classes, summary counts, an outcome
better than its conditions derive), or an unexpected outcome. With `--run` it reads the certificate
as that run published it and fails on anything but the trusted workflow's own consistent
publication (see "Operator surfaces" above); `--require-provenance` fails a decision other than
HOLD that is hash-only. Without `--require-provenance` a hash-only certificate still verifies
(the producing workflow's own consumer check runs inside the run, before the artifact exists) —
and the output says `provenance: none`.

Re-evaluate from the same run (needs a token with `actions:read`; never printed):

```bash
GITHUB_TOKEN=... node scripts/release/production-certificate.mjs evaluate \
  --sha <sha> --run <deploy-production run id> --fetch-evidence \
  --candidate-root <checkout of sha> --evidence-dir docs/release/certificate-evidence/<sha> \
  --out certificate.json --summary-out certificate.md
```

Offline reproduction from local files (never signed): add `--now <iso>` and pass the verdicts with
`--pre-mutation-verdict/--post-rollout-verdict` (a non-HOLD verdict then needs
`CANDIDATE_EVIDENCE_HMAC_KEY`), `--manifest`, `--db-attestation`, `--model-audit`, `--serving-gate`,
`--restore-receipt-dir`, `--journey-execution`, `--device-certification`, `--ops-drill`.

The dated committed records were produced this way (`online-local`, unsigned, from a clean
checkout), both under the one merged requirements document `2026-09-24.int` (sha256 `013da0e5…`):

- `docs/release/PRODUCTION_CERTIFICATE_2026-09-24.{json,md}` is the current one. It covers the
  integrated head `e940c7a6`, with two artifacts of that commit's green CI #2807:

  - the P07 attestation, as `--db-attestation`;
  - the two `real-service-journeys` records, as `--journey-execution`.

  The record names each input exactly as it was passed, including `--candidate-root` in the
  claims-audit source. Pass evidence files by relative path. Without `--run`, the evaluator reads
  no producing run back, so those journey records count as `evidence-unverifiable`.

- `docs/release/PRODUCTION_CERTIFICATE_2026-09-23.{json,md}` is superseded. It covers the
  integration head `82ffb400` (g1–g4 merged onto g3a), with the P07 attestation of CI #2800.

Each record is bound to the requirements it was evaluated under and is never edited. Once the
requirements change, `verify` against the committed requirements refuses it; re-evaluate for a
current decision.

## 5. Supplying operator evidence

Commit, on the evaluator's branch, under `docs/release/certificate-evidence/<sha>/` — **pointers to
producing runs**, never hand-made evidence:

- `ops-drill-<name>.json` — one `aivo.ops-drill-record/v1` per executed drill, naming the run of the
  drill's producer workflow:

  ```json
  {
    "schema": "aivo.ops-drill-record/v1",
    "drillKind": "deployment-rollback",
    "evidenceClass": "real",
    "candidateSha": "<40-hex>",
    "manifestSha256": "<release-manifest sha256 (required)>",
    "environment": "staging | production (must agree with the run's inputs)",
    "workflowRun": {
      "id": "<run id>",
      "path": ".github/workflows/rollback.yml"
    },
    "owner": "<owning role>",
    "outcome": "passed",
    "executedAt": "<ISO-8601, inside the run>"
  }
  ```

  For `deployment-rollback`: `gh workflow run rollback.yml --ref <candidate ref> -f environment=staging
-f target=both -f components=all`, then roll forward. `rollbackSeconds` and `smokeAfterRollback`
  come from that run's `rollback` job. The other drill kinds (g2) have dispatch-only producer
  workflows — `ops-drill-model-rollback.yml`, `ops-drill-alert-routing.yml`,
  `ops-drill-capacity-cost.yml`, `ops-drill-incident-exercise.yml` (`docs/ops/ops-drills.md`) —
  that publish the record themselves as their `ops-drill-<kind>` artifact: the pointer then only
  needs `{"drillKind": "<kind>", "workflowRun": {"id": "<run id>"}}`, and the certificate replaces it
  with the artifact's bytes (measurements named `artifact:<field>` are read only from those bytes).
  None has run yet: the conditions are BLOCKED_REAL_ENV until a real run exists.
  A dry run, a rehearsal, a local cluster or a prepared-but-not-executed package
  (`infra/runpod/drills/p09-funded-operations-drill.json` with `executed != true`) is never a drill.

- `serving-gate.json` — `{ "workflowRun": { "id": "<run>" } }` of the serving gate's producer run:
  a `model-production-readiness.yml` run dispatched for production with `run_serving_gate=true`
  (title `Model readiness production — <sha> + serving gate`; jobs `audit` and
  `serving-gate / gate`; artifact `serving-gate-production`) — `docs/ops/model-readiness-audit.md`
  §9. A document from any other run, environment or commit is never satisfied.
- `journey-execution-<name>.json` — for an `execution-record` source with a producer: a record naming
  the producer run (`production-certificate.mjs journeys --report <json> --format playwright|vitest
--source <id> --sha <sha> --run-id <run> --workflow-path <workflow> --out <file>`). The certificate
  re-reads the raw report from that run's artifact; the committed counts are never used. The live LMS
  connector source has no producer yet (`producerGap`).

Staging journey reports, device certifications, the P07 attestation and the model audit are read by
`--fetch-evidence` from the runs the post-rollout verdict accepted. A read that fails (expired
retention, missing file) is recorded and the condition is `UNVERIFIABLE` — never a fallback to the
weaker job-level record.

## 6. Run packages (what produces each missing piece)

| Condition                          | Kind                   | Real env | Evidence source                                                                                                                                                                     | Run package                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release.identity`                 | release-identity       | yes      | build-artifacts.yml (302784704) artifact release-manifest for the candidate SHA                                                                                                     | Merge the candidate to main; Build & Publish Artifacts publishes release-manifest (commit == SHA). gh run download <build run> -n release-manifest                                                                                                                                                                              |
| `release.pre-mutation-verdict`     | p01-verdict            | yes      | deploy-production.yml (302713686) artifact candidate-evidence-pre-mutation                                                                                                          | `gh workflow run deploy-production.yml -f git_sha=<sha>`; then `node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase pre-mutation --expect-decision PHASE_PASS`                                                                                                                |
| `release.post-rollout-verdict`     | p01-verdict            | yes      | deploy-production.yml artifact candidate-evidence-post-rollout, read through the Actions API                                                                                        | After the controlled installation: `node scripts/ci/verify-candidate-evidence.mjs verify --run <run id> --expect-sha <sha> --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL`                                                                                                             |
| `db.real-postgres-certification`   | db-certification       | no       | ci.yml db-certification job artifact db-certification-attestation                                                                                                                   | `gh run download <CI run for the SHA> -n db-certification-attestation`                                                                                                                                                                                                                                                          |
| `release.launch-evidence-ledger`   | launch-evidence-ledger | yes      | docs/release/launch-evidence.json judged by evaluateLaunch                                                                                                                          | An operator records each block with gitSha == <sha> and a verifiable evidenceRef; `pnpm evidence:launch -- --sha <sha>`                                                                                                                                                                                                         |
| `model.production-readiness-audit` | model-audit            | yes      | model-production-readiness.yml artifact model-readiness-production-<runId>, for the COMMITTED model scope (production-release-scope.json model)                                     | `gh workflow run model-production-readiness.yml -f environment=production -f candidate_sha=<sha> -f release_scope=committed -f required_pools=committed -f run_serving_gate=true` (docs/ops/model-readiness-audit.md §9)                                                                                                        |
| `model.serving-gate`               | serving-gate           | yes      | the `serving-gate / gate` job of that run: artifact `serving-gate-production` (`python -m model_serving_svc.serving_gate`, committed pools, one synthetic canary each)              | the same dispatch (`run_serving_gate=true`) after the traffic activation; commit the `serving-gate.json` pointer                                                                                                                                                                                                                |
| `model.program-truth`              | model-truth            | yes      | MODEL_PROGRAM_TRUTH.json at the candidate                                                                                                                                           | docs/aivo-model-program/evidence/p10/qualification-run-package-2026-09-23.md                                                                                                                                                                                                                                                    |
| `coverage.launch-matrix`           | coverage-matrix        | yes      | docs/release/launch-coverage-matrix.json at the candidate                                                                                                                           | Qualify each advertised slice (EVALUATION_RUNBOOK.md section 10 + signed verdict set) or constrain the public claim and withdraw it in the matrix                                                                                                                                                                               |
| `claims.public-audit`              | public-claims          | no       | scripts/check-public-claims.mjs --root <candidate> --release                                                                                                                        | `node scripts/check-public-claims.mjs --root <candidate checkout> --json --release`                                                                                                                                                                                                                                             |
| `ops.restore-pitr`                 | restore-receipt        | yes      | backup-restore-verify CronJob receipt, verified by deploy-production verify-restore-drill                                                                                           | `bash scripts/ci/fetch-restore-receipt.sh --namespace aivo-system --configmap backup-restore-receipt --cronjob backup-restore-verify --out restore-drill` (production kubeconfig)                                                                                                                                               |
| `ops.deployment-rollback`          | ops-drill              | yes      | a `rollback.yml` run on the candidate commit with a real target, its `rollback` job green (record = pointer)                                                                        | `gh workflow run rollback.yml --ref <candidate ref> -f environment=staging -f target=both -f components=all [-f to_run_id=<previous build run>]`; roll forward; commit the pointer record                                                                                                                                       |
| `ops.model-rollback`               | ops-drill              | yes      | `ops-drill-model-rollback.yml` **staging** run on the candidate (production only once the P01 post-rollout quiescence watches the drill): artifact `ops-drill-model-rollback`       | `gh workflow run ops-drill-model-rollback.yml --ref <candidate ref> -f environment=staging -f candidate_sha=<sha> -f pool=aivo-tutor -f deployment_id=<active binding>` (docs/ops/ops-drills.md §2)                                                                                                                             |
| `ops.alert-routing`                | ops-drill              | yes      | `ops-drill-alert-routing.yml` run on the candidate: artifact `ops-drill-alert-routing`                                                                                              | `gh workflow run ops-drill-alert-routing.yml --ref <candidate ref> -f environment=production -f candidate_sha=<sha>` (docs/ops/ops-drills.md §3)                                                                                                                                                                                |
| `ops.capacity-cost-limits`         | ops-drill              | yes      | `ops-drill-capacity-cost.yml` run on the candidate (artifact `ops-drill-capacity-cost`) + the executed P09 drill                                                                    | `gh workflow run ops-drill-capacity-cost.yml --ref <candidate ref> -f environment=staging -f candidate_sha=<sha> -f profile=pilot-peak`; execute infra/runpod/drills/p09-funded-operations-drill.json under budget authority (docs/ops/ops-drills.md §4)                                                                        |
| `ops.incident-runbooks`            | ops-drill              | yes      | one `ops-drill-incident-exercise.yml` run on the candidate **per listed runbook**, each gate approved by a person other than the dispatcher: artifact `ops-drill-incident-exercise` | `gh workflow run ops-drill-incident-exercise.yml --ref <candidate ref> -f environment=<Environment whose required reviewers are the runbook owners> -f candidate_sha=<sha> -f runbook=<runbook> -f scenario=<id>`, per listed runbook (docs/ops/ops-drills.md §5; an Environment without required reviewers fails the exercise) |
| `journey.*`                        | journey                | mixed    | see docs/release/production-certificate-requirements.json                                                                                                                           | The P01 lanes of the deploy run, the staging journey report, the device certifications (`mobile-e2e.yml` exact-release lane: `suite=full`, `release_sha=<sha>`) and the P07 attestation                                                                                                                                         |

Declared producer gaps in the journeys (HOLD until a producer exists) — one remains:

- `journey.curriculum-context/lms-connector-live` — no workflow runs the gated Google Classroom
  suite with sandbox credentials (or an explicit scope constraint).

No longer gaps:

- requirements `2026-09-23.4` / `.5` (g3a): `journey.family-learning/simultaneous-submissions` and
  `durable-completion-recovery` rest on the P07 learning-svc leg (`db-certification-learning`), and
  `journey.curriculum-context/lms-connector-contract` — disconnect / imported-data delete and the
  credential-refresh bounded retry included — on the P07 integration-svc leg
  (`db-certification-integration`). They are satisfied only by the per-suite attestation for the
  candidate SHA, with zero skips.
- g3b (merged into `2026-09-24.int`): `journey.access-safety-events/messaging-sse-cutoff` rests on the
  `ci-real-service:comms-two-replica-sse-cutoff` record (two comms-svc replicas on one Postgres and
  NATS) and `journey.public-enquiry-claims/enquiry-to-platform-admin-lead` on
  `ci-real-service:public-enquiry-to-lead` (the shipping enquiry route to one canonical
  platform-admin lead and the admin-svc handoff), both published by the `ci.yml`
  `real-service-journeys` job as the `real-service-journey-records` artifact and read back from that
  run. `journey.access-safety-events/two-tenant-denial` names an executed case per direction: the
  staging lane now carries `b-denied-a` ("a second-tenant parent is refused the first tenant's
  learner (read and write)") next to `a-denied-b`. The P01 release policy requires the
  `real-service-journeys` job of the candidate's CI run.

Launch coverage: every advertised claim of `docs/release/launch-coverage-matrix.json` rests on
unqualified slices (`docs/release/PRODUCTION_GO_STATUS_2026-09-23.md` section 3a). Nothing waives a
claim — the matrix accepts no `exception` / `waiver` / `approval` field (a matrix carrying one is
invalid). The claims gate has two modes:

- per change (`pnpm release:gate`, `ci.yml` verify-static): copy must match the matrix — a
  coverage phrase no advertised claim explains is P1, a withdrawn claim still in the copy is P1 —
  and every advertised claim resting on unqualified slices is **listed** (`launchScopeUnqualified`,
  `[unqualified]` lines), not failed. Qualification needs serving evaluations, signed stage
  decisions and executed journeys that no code change can produce; failing every change on it
  would deadlock the repository, and a waiver recorded by engineering would be a fake decision.
- release (`--release`, run by the certificate): each such claim is a P1 finding, so
  `claims.public-audit` is red, and `coverage.launch-matrix` names each one
  (`coverage-advertised-claim-unqualified`). FULL_GO is impossible until the slices qualify, or the
  copy is narrowed and the claim withdrawn — a product-marketing decision recorded in the matrix
  (`state: "withdrawn"`) together with the copy change.

A slice qualifies per value of every dimension: a learning profile other than
`functioning:standard` needs a supported serving cell that itself declares that profile
(`learningProfiles` in `ml/evals/coverage/supported-matrix.json`) and a satisfied journey item that
declares and seeds it (`learningProfiles`, checked against the flow/spec text); an `offline` slice
needs a satisfied device item whose `offlineFlows` take the device offline (`setAirplaneMode:
enabled`) on every platform the slice names. Today the only offline flows are Android-only, so no
iOS offline slice can qualify.

## 7. Scope constraints

`docs/release/production-certificate-scope.json` is `FULL` (no constraints). A constraint:

```json
{
  "component": "mobile | model",
  "check": "<journey id>/<scopeable check id>",
  "justification": "why (>= 10 non-space characters)",
  "ticket": "approval reference",
  "expires": "YYYY-MM-DD",
  "publicClaimConstraint": "how the public copy is narrowed to match"
}
```

(`component` or `check`, not both.) A component constraint must match the P01 verdict's
not-applicable scope for the same deploy run. Any constraint caps the outcome at `PARTIAL_SCOPED`;
an invalid or expired one is `HOLD`. A P01 waiver (restore drill, branch governance, Clerk matrix)
is never a scope: it HOLDs the certificate.

## 8. Changing the requirements

`docs/release/production-certificate-requirements.json` is data. Every change must keep
`production-certificate.mjs validate` green. A check may set `realServiceRequired: false` only when
it is made of condition references (a statement about committed copy, not an execution). Removing a
condition or check to make a certificate pass is a requirement change that needs review — the
certificate records the requirements' sha256 and `verify` refuses a certificate evaluated under
other requirements.
