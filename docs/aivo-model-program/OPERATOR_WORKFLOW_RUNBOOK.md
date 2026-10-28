# Operator workflow runbook — the resumable RunPod training → serving workflow (C12)

**Status (2026-09-22): implemented and test-pinned; the REHEARSAL lane runs end to end in CI
(`.github/workflows/model-runtime-qualification.yml`); NO real step has been executed against
RunPod, the gateway or a GPU.** Every real-lane step below stops, by design, at the first named
missing input (a secret NAME, a file, a gateway token file, an approval document) and prints the
producer and the exact next command. Nothing here allocates a GPU or opens learner traffic on its
own: a validated plan is required before any provider / gateway step, and traffic needs a
qualified stage, a read-back registry identity and a recorded recovery path.

The workflow is ONE CLI over the modules the other slices repaired — it reimplements none of them:

| concern | module the CLI drives |
|---|---|
| provider control plane (create / drain / terminate, budget ledger, watchdog lease, storage bindings) | `infra/runpod/aivo_runpod` through `DeploymentLifecycle` (the same code `infra/runpod/scripts/deploy.py` runs) |
| executable release target (every field resolved or owned) | `infra/runpod/scripts/deploy.py check-target / compile` (C01) |
| sealed training inputs, closed recipe, signed campaign scope | `aivo_ml.training.materialize` (C05), `campaign_request` (C06) |
| training under the campaign service's lease, remote checkpoints, candidate export | `aivo_ml.campaign` / `aivo_ml.adaptation_campaign` ON the Pod (C07); observed here by readback |
| Pod / GPU / storage / security / capacity qualification | `infra/runpod/scripts/run_pod_qualification.sh` ON the Pod (CC-02) |
| serving qualification through the real gateway route | `ml/scripts/qualify_serving_candidate.py` (C11) |
| registry, rollback, kill switch | model-serving-svc `GET /deployments`, `POST /internal/deployments`, `POST /internal/deployments/{id}/rollback`, `POST /internal/kill-switch` (C02 scopes) |
| operator status DTOs (console) | `GET /model-program/status/campaigns/{id}` (C13) — its blocked reason is mapped onto the CLI vocabulary (`readiness.C13_BLOCKED_REASON_MAP`) so the console and the CLI say the same thing |

## 1. The command

```bash
python ml/scripts/model_program_ops.py <step> --plan <plan.json> --state-dir <dir OUTSIDE the repo> [--fake] [--json]
python ml/scripts/model_program_ops.py status|readiness --plan … --state-dir …
python ml/scripts/model_program_ops.py vocabulary
```

Steps, in order: `plan`, `preflight`, `materialize`, `qualify`, `train`, `resume`, `cancel`,
`evaluate`, `export`, `register`, `deploy-evaluation`, `promote`, `rollback`, `drain`, `cleanup`.
Each invocation runs ONE step against ONE durable workflow. `--state-dir` holds the workflow
document (`workflow-state.json`), the side-effect ledger, the budget ledger, the watchdog leases
and the evidence the steps write; it is refused inside the repository and it never contains a
secret value (the store scans every write). A changed plan is a NEW workflow (`state-plan-mismatch`):
use a fresh state dir or restore the plan.

The console's execution detail view is `/platform/intel/campaigns/{id}` (it renders the C13
`campaign-detail/1` document); console decisions are approve / reject (step-up) and queue / retry /
cancel / demote — everything else stays CLI and the view shows the exact command from this runbook.

Exit codes are the outcome vocabulary: `0` PASS / NOT_APPLICABLE, `1` FAIL, `2` BLOCKED_REAL_ENV
(a named missing input and the exact next command), `3` HOLD (waiting on a producer or a human
decision).

### GitHub credential preflight versus credential-free CI

The normal qualification run-package step deliberately receives **no secrets**.
Its `absent` statuses describe that test runner, not GitHub or Vault inventory.
Do not inject credentials into PR tests to turn this expected BLOCKED result green.

To inspect the configured GitHub credentials without starting a GPU or contacting
RunPod, dispatch the existing workflow on the reviewed operator branch:

```bash
gh workflow run model-runtime-qualification.yml --ref <reviewed-ref> \
  -f credential_preflight=true
```

The separate manual job exposes only the derivative-training preflight's named
long-lived credentials to its check step. It validates the signing policy and
verifies historical release signatures when V2 is supplied; it never signs.
The `model-program-credential-preflight` artifact contains names and statuses only.
Its scratch evidence directory is temporary, not a durable operator workspace.
Missing credentials or runtime inputs still fail explicitly; HOLD is not GPU,
provider-access, or model-qualification evidence.

To verify the configured RunPod key against the provider, separately opt into
the read-only API check:

```bash
gh workflow run model-runtime-qualification.yml --ref <reviewed-ref> \
  -f runpod_access_preflight=true
```

This step uses the existing REST v2 client to list Pods and read the existing
snapshot volume `zwm555gmyp`. It never creates, starts, stops, or deletes a
resource and never invokes a model. The `runpod-access-preflight` artifact
contains only allowlisted statuses, a Pod count, and the expected volume ID;
raw provider records and error bodies are not published. `READ_ACCESS_VERIFIED`
proves only these two read permissions, not resource-creation authority, volume
contents, available GPUs, signed release approval, or GPU qualification.

An existing key must be imported from its custodian, never regenerated under the
same version. Verify the historical V2 key against signed records before copying
it from another store. `AIVO_MODEL_PROGRAM_URL` and `AIVO_EVAL_GATEWAY_URL` are
GitHub variables only after their actual routes are verified. Gateway read,
binding-register, and evaluation tokens must be issued through the configured
short-lived workload identity path; do not substitute stored admin tokens.
Volume readbacks, budget/release authority, and Pod qualification are separate
evidence requirements, not credentials that this job can fabricate.

### Current evaluator record and signing-key recovery

The serving qualifier defaults to `ml/evals/registry/suites/edu-eval-2.0.1.json`.
Check that record against the full teaching evaluator, not the V1-only file list
used by `evaluator_digest()` without arguments. The CLI includes the teaching
runners and serving validator automatically. An in-sync record does not need a
new version solely because a V1-only comparison differs. It still needs a verified
evaluation-custodian signature; an in-sync record is not a qualified model.

```bash
python ml/scripts/eval_registry.py suite-record edu-eval \
  --version edu-eval/2.0.1 --supersedes edu-eval/2.0.0 \
  --from edu-eval/2.0.0 --check
python ml/scripts/eval_registry.py verify-suite ml/evals/registry/suites/edu-eval-2.0.1.json
```

The second command requires a signed record and the matching evaluation key
version; it refuses unsigned or unverifiable records. The operator authorized a
new evaluation-only `AIVO_EVALUATION_SUITE_KEY_V2` on 2026-10-28 after V1 recovery
failed. The current teaching-record signature is reviewed in
[PR #303](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/303).
Use the protected evaluation-key backup described in
[EVALUATION_REGISTRY.md](./EVALUATION_REGISTRY.md) once that signature is adopted.

A Vault entry with the expected name is not sufficient: a signature mismatch
forbids copying or using it as a recovered identity. Never replace V1 with newly generated bytes,
borrow a training-receipt key, rewrite historical signatures, or rebind old
scorecards as fresh measurements. A different key version requires an explicit
custodial rotation decision, as recorded for V2; this does not make old V1
signatures verifiable. Historical run-package/scorecard pins are not
automatically migrated; they remain separate evidence gates.

### Signed balancer candidate (2026-10-28; not deployed)

[Main-only supply-chain run 40684328877](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/40684328877)
built and verified this candidate from reviewed source
`6d5e89ac388729002f2cd6e90f0408ef082cf98b`:

- Image: `ghcr.io/artpromedia/aivo-runtime-balancer@sha256:34d0ef55243b332660b083b4f7898b9f81a2b1902a0aed4e68e7cedf52f15974`.
- Base: official `python:3.12-alpine`, pinned to
  `sha256:5789aa194f757888f41fa3d48e14b6feaa1b57c0af0b56fcb1372d6474d3bff0`.
- In-image contract: PASS, Python 3.12.16, UID 10001, no application
  third-party packages.
- Scan: zero Critical and zero High findings, no ignored findings or cataloger
  exclusions. Both Debian candidates failed the unchanged High/Critical gate;
  their signing steps were skipped.
- Keyless signing and verification completed in the main-only workflow.
  The downloaded SBOM, scan, provenance and contract hashes match the
  `image-evidence-runtime-balancer` artifact.

This selects a different base distribution, not a vulnerability exception.
Review the Alpine candidate and its evidence before changing deployment pins.
The workflow does not deploy it, grant a model binding, verify the volume's
contents, or install an external budget/deadline controller. Those remain
independent activation gates; the existing HOLD manifests are unchanged.

The run also exposed an evidence-emitter defect: `scan.failOn` was hard-coded
to `critical`, although Grype's recorded configuration and the workflow command
enforced `high`. The emitter now reads the actual threshold from Grype's
`descriptor.configuration.fail-on-severity` and refuses missing/unknown values.
Do not hand-edit the downloaded artifact. Rebuild through the reviewed main-only
workflow after this correction merges to obtain consistent generated metadata.

`--fake` is the REHEARSAL lane: in-memory control plane, gateway and trainer, persisted under the
state dir between invocations (`rehearsal-plane.json`, `rehearsal-gateway.json`,
`rehearsal-store/`). It exercises the driver — interruption at `rehearsal.interruptAtStep`, resume
from the recorded remote checkpoint, a canary breach (`rehearsal.canaryBreach`) with verified
recovery — and marks EVERY artifact `lane: rehearsal` with a notice. The readiness ladder never
trusts it (`evidence-rehearsal-only`). Rehearsal volume ids are `rehearsal-vol-<purpose>`; the
real lane never fills a provider id.

## 2. The plan document (`aivo.operator-plan/1`)

`ml/configs/operator/plan.schema.json` is the schema; `ml/configs/operator/plan.example.json` is
a complete example whose every value is a committed or known identity — unknown provider ids are
`null`, never invented. A real run copies it and resolves the nulls through the producers
`preflight` names. Identity fields only: environment, cloud type, template + serving templates,
GPU profile, data center, pinned image digest, budget (aggregate cap, campaign spend, hourly
ceiling), storage bindings by purpose (resource ids), the signed snapshot document, the image
evidence, `sourceSha` (must equal git HEAD when set), the training section (campaign id, run id,
stage, config, run config, release id / dir / source, recipe, release authority, pod
qualification, campaign request), the serving section (model id, identity kind, offline binding
document, suite record, gateway route, evaluation stage, traffic stage, rollback target or
fail-closed path), the gateway (URL env NAME and per-scope token FILE env NAMES) and the balancer
URLs. A plan that names a secret value is refused (`secret-value-in-state`).

`plan` cross-checks the document against the artifacts it names: template GPU/DC/region/cloud,
cost ceiling and spend caps, storage binding purposes and pinned ids, the pinned image digest, the
snapshot document's weights and revision against the template, the offline binding document's
model / artifact / version / stage / identity kind, the image evidence kind, `sourceSha` against
HEAD, the campaign request digest and the release authority binding. Any disagreement is FAIL
with its code (`plan-image-digest-mismatch`, `plan-data-center-mismatch`,
`plan-source-sha-mismatch`, `plan-binding-model-mismatch`, …). Then the C01 compiler runs
(`check-target`, `compile`) and the compiled release target is recorded as evidence; unresolved
executable fields are listed with their producers — they do not fail `plan`, they fail
`--deployable` compiles later.

## 3. Step by step (real lane)

| step | what it does | prerequisites it names (never values) | outcome when something is missing |
|---|---|---|---|
| `plan` | validate + cross-check the plan; compile the release target | template, snapshot document, image evidence, `node` | FAIL with the disagreement codes |
| `preflight` | resolve every prerequisite of every step; run the C01/C10 node gates | `AIVO_RUNPOD_API_KEY`, `AIVO_PRIVATE_EVIDENCE_DIR`, the object-store key PAIRS, `AIVO_TRAINING_RECEIPT_KEY_V<active>` (from `ml/approvals/signing-policy.json`), `AIVO_EVAL_GATEWAY_URL` / `_TOKEN`, `AIVO_BALANCER_ADMIN_TOKEN`, the gateway URL env and the per-scope token files, pinned storage bindings, the release package, the training documents | BLOCKED_REAL_ENV: `secret-absent:<NAME>` / `prerequisite-missing:<NAME>` / `evidence-missing:<NAME>` + the producer's command |
| `materialize` | the sealed materialization of the signed release (`aivo_ml.training.materialize`; idempotent, never partial) into the private evidence dir | signing key NAME, store key pair when `releaseSource: artifact-store` | BLOCKED_REAL_ENV `secret-absent:AIVO_TRAINING_RECEIPT_KEY_V4` (signatures unverifiable), FAIL on a contradiction |
| `qualify` | the CC-02 Pod qualification (`run_pod_qualification.sh`) — ON the Pod only | `host-role:pod` (`RUNPOD_POD_ID`), torch, the API key | BLOCKED_REAL_ENV with the exact on-Pod command |
| `train` | read the campaign back (must exist and be approved/queued — campaign creation and approval are HUMAN console decisions, C02), start the watchdog lease, reserve budget and provision the training Pod (`provision:<idempotencyKey>` side effect; a lost response is adopted by readback, never re-created), then OBSERVE the campaign: the runner (`python3 -m aivo_ml.campaign --job-kinds qlora-adaptation --once …`, C07) executes ON the Pod under the service lease | as `preflight` | HOLD `human-decision-required:campaign-approval` (console entry), HOLD `step-not-run:runner` (the exact on-Pod command), HOLD `training-interrupted:<step>` (resume), PASS when the service verified the completion (receipt digest + candidate read back; the training Pod is then terminated and its reservation released) |
| `resume` | after a preemption or a lost response: recreate the Pod by the SAME idempotency key and re-claim; the runner resumes from the remote checkpoint the service recorded | `state.ids.checkpointRef` | HOLD until the runner completes |
| `cancel` | stop the training Pod (SIGTERM → the runner suspends on its last verified checkpoint) | `state.ids.trainingPodId` | — |
| `export` | read the exported candidate back (`aivo.candidate-bundle/1`); `NOT_APPLICABLE` for an approved stock candidate | — | FAIL `candidate-not-exported:ineligible` (a failed evaluation never becomes ready by retrying) |
| `deploy-evaluation` | register the EVALUATION binding (offline/shadow) through `binding.register` — idempotent by (model, stage, artifact), read back before it counts; learner prompts stay refused (the ceiling is unchanged) | offline binding document (stock) or the candidate digest (derivative), the gateway URL + `binding.register` token file | BLOCKED_REAL_ENV `prerequisite-missing:gateway-scope:binding.register` |
| `evaluate` | `qualify_serving_candidate.py` through the real gateway route (`internal-eval` lane, synthetic prompts) | `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`, the suite record | FAIL `serving-not-qualified:<outcome>` + the blockers (the ceiling stands) |
| `register` | register the qualified candidate at the evaluation stage, read back the exact stage-qualified id, then render/validate/diff/hash the executable manifests against the readback (`deploy.py compile --deployable --registry-readback`) | as `deploy-evaluation` | HOLD `registry-identity-drift:compile-unresolved` |
| `promote` | refused unless `sourceComplete` and `servingQualified` are PASS on FRESH evidence and a recovery path is recorded (`traffic_refusals`); then the traffic binding through `promote` (with the rollback pointer), a bounded canary (`--canary-checks`, `--canary-interval-seconds`), and — with `balancerUrls` + `AIVO_BALANCER_ADMIN_TOKEN` — capacity and two-replica failover | the `promote` token file, balancer URLs | HOLD `evidence-stale:…` / `serving-not-qualified` / `rollback-target-missing`; FAIL `canary-halted:<id>` after the verified recovery ran |
| `rollback` | the recorded target if it is a QUALIFIED traffic deployment (`POST …/rollback`), else the recorded fail-closed path (kill switch engaged for the model) — never an unqualified old model, never a hosted provider | `rollback` / `kill-switch` token files | — |
| `drain` | one replica through the application drain on EVERY balancer replica while the other serves (`aivo_runpod.drain`) | `balancerUrls`, `AIVO_BALANCER_ADMIN_TOKEN` | BLOCKED_REAL_ENV `prerequisite-missing:balancerUrls` |
| `cleanup` | release outstanding budget reservations, terminate the training Pod, keep every piece of evidence | — | — |

Every boundary (`lease`, `budget-reservation`, `provision`, `checkpoint`, `upload`,
`registration`, `rollout`, `rollback`, `kill-switch`, `drain`, `terminate`) is persisted BEFORE and
AFTER the effect under an idempotency key. A pending effect (a process died between the two writes)
blocks every other step until its own step reconciles it by READBACK (`step-not-run:reconcile:<step>`);
a retry with a different request is refused (`side-effect-request-drift`).

## 4. The four readiness results (`status` / `readiness`)

`sourceComplete` (M0/M1), `realTrainingProven` (M2/M3), `servingQualified` (M4),
`productionAuthorized` (M5) — always all four, each with its evidence refs (kind, digest, instant,
age, lane, producer), a blocked reason and a next action from the CLOSED vocabulary
(`python ml/scripts/model_program_ops.py vocabulary`; the C13 console DTOs map onto it). A result
is PASS only on real-lane, signed, FRESH evidence of every required kind (max ages:
sourceComplete 14 d, realTrainingProven 90 d, servingQualified 30 d, productionAuthorized 24 h)
and the ladder is monotone along two tracks sharing their root: `sourceComplete →
realTrainingProven` and `sourceComplete → servingQualified → productionAuthorized` — an approved
stock candidate reaches serving qualification without a derivative campaign, and M2 is reachable
without M5. Stale, unsigned or rehearsal evidence is HOLD, never PASS.

## 5. First real run — the order and what is still missing

1. `plan` and `preflight` on the operator host with the plan copied from the example. The
   preflight report (`<state>/evidence/preflight-report.json`) is the names-only missing-input
   list; its producers are the ones in the pack's "External inputs" table.
2. `materialize` once the active receipt key (`AIVO_TRAINING_RECEIPT_KEY_V4`) is present.
3. Create + approve the campaign in the console (`/platform/intel/campaigns`, two-person rule),
   then `train`: the Pod is provisioned under the budget ledger and watchdog lease; start the
   runner ON the Pod with the command the step prints; `qualify` on the same Pod.
4. `train` again (readback) until PASS; `resume` after any preemption.
5. `deploy-evaluation` → `evaluate` → `register` (stock candidate: independent of 3–4).
6. A NEW signed verdict set for the measured qualification (`review_serving_scorecards.py`, four
   roles) and a signed release authority are human decisions outside this CLI.
7. `promote` only after `readiness` shows `servingQualified: PASS` and a rollback target or the
   recorded fail-closed path; `drain` / `rollback` are the rehearsed recovery.

Named remaining external inputs (values never here): the RunPod control-plane credential and
account; per-DC volume ids (`checkpoint-staging`, `weights-cache`); the object-store key pairs; the
V4 receipt key; the gateway URL and the read / binding.register / promote / rollback / kill-switch
token files; the internal-eval gateway URL + token; the balancer admin token and URLs; the signed
release authority; the Pod qualification summary; the adaptation-compatibility receipt; a registered
rollback deployment.

## 6. Read-only deployed readiness audit

Run **Model Production Readiness Audit** (`.github/workflows/model-production-readiness.yml`)
with `environment=production`, the release candidate's `candidate_sha`, an explicit
`release_scope` (`approved-stock` | `aivo-derivative`) and its `required_pools` to inspect the
deployed service using the existing protected GitHub Environment and its kubeconfig. The job
retains the environment's approval rules. It reads deployment metadata and uses a loopback-only
port-forward for GET requests to the model service's health, dependency readiness (`/readyz`),
operator readiness, binding readiness, dataset-release list and serving-gate endpoints. It does
not deploy, start GPUs, change registry records, mint workload identities, or train.

P03: the reads are AUTHENTICATED with the job's short-lived GitHub OIDC assertion for audience
`model-serving:read` (screened before use; never logged). Every identity problem is an explicit
blocker and the audit is never GO without a usable, workflow-bound identity. What is SENT differs
by case, exactly as the collector behaves:

- **Unconfigured** (no OIDC request URL/token — the job lacks `id-token: write` — or no identity
  source): `audit-identity-unconfigured`, and the audit still sends the four authenticated reads
  **anonymously, as diagnostics only** (no Authorization header). The gateway decides whether its
  dual-mode legacy window still admits them; after the sunset they answer
  `401 static-token-sunset`. Nothing observed this way can yield GO.
- **Acquisition failed or unsafe assertion** (audience, lifetime, issuer, expiry, not yet valid,
  malformed): `access.mode = withheld`; the authenticated reads are **not sent at all**
  (`endpoint-not-attempted:<route>:identity-unusable`) — never downgraded to anonymous.
- **Workflow-unbound or other-environment subject**: the read-only assertion IS presented (it
  carries one audience only), and `audit-identity-subject-not-workflow-bound` /
  `audit-identity-environment-mismatch` keeps the audit from GO.

A 401/403 is a named blocker carrying the gateway's closed auth reason, never a reason to relax
authentication. A 404 is `ENDPOINT_MISSING`, which can identify an older deployed service.
Reports contain allowlisted status fields, aggregate counts and the allowlisted identity of each
governance result's evidence items (name, state, a digest / committed path / scorecard id, date):
no tokens, notes, dataset contents, learner identifiers, or raw error bodies. The sanitized JSON
and summary are retained for seven days, including failed audits. The kubeconfig lives at one
private `RUNNER_TEMP` path and is removed exactly there — its real path, never a `..` escape — on
success, failure and cancellation.

The audit consumes no canary evidence: `verdict.canaryTransaction` is always `NOT_OBSERVED` and
`verdict.servingReadHalf` covers only the serving gate's read route. A synthetic canary is proven
only by the serving gate's evidence document (`python -m model_serving_svc.serving_gate`), a
separate input required before any traffic activation.

Exit 0 requires every predicate in `docs/ops/model-readiness-audit.md` §4: the canonical
Deployment fully rolled out on the candidate's exact digest-pinned image (mapped from its release
manifest), dependency-ready, every endpoint observed, the registry and cross-replica state usable,
every required pool servable with an accepted runtime identity, and the governance results the
release scope requires PASS without contradiction or stale evidence. A healthy process, an
existing dataset, or a successful artifact upload is not release authority. In particular, dataset counts do not establish consent or permission to train on
learner data; that still requires the dataset-release and human-approval paths above.

An unreadable registry answers a typed, bounded result instead of a 500: a 503 whose
`unavailable.reasonCodes` names the class (`registry-schema-missing`,
`registry-permission-denied`, `registry-database-unreachable`, …) with a `correlationId`, or —
for operator readiness — BLOCKED_REAL_ENV under the same code. The id matches exactly one
sanitized gateway log line (exception class, SQLSTATE and a closed `failureClass` that separates,
say, a missing CONNECT grant from a refused host or a silent path). A relation the role cannot
read is never reported as zero rows, and a path that goes silent under an open connection — or
a registry that answers every statement slowly — is answered within the client-side deadlines
and the read's total registry budget (8 s), not left status-less. The report's `inventory` names
the canonical target from `ci/components.json`, a fingerprint of the selected kubeconfig's API
server (a correlation aid, not a secret and not a staging/production discriminator — on a shared
cluster both environments have the same one; the namespace is the discriminator), and whether
the Deployment is installed or HELD on a missing operator prerequisite. Root cause, remediation
by code and the rollout/re-audit run package: `docs/ops/model-plane-p02-root-cause.md`.
