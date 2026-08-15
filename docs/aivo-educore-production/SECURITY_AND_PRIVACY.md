# AIVO EduCore — Security & Privacy

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companions: [BASE_MODEL_APPROVAL_PLAN.md](BASE_MODEL_APPROVAL_PLAN.md)
  (candidate lifecycle §2, acquisition CLI procedure §8),
  [TRAINING_DATA_PLAN.md](TRAINING_DATA_PLAN.md) (learner-data prohibitions
  §12), [SERVING_ARCHITECTURE.md](SERVING_ARCHITECTURE.md),
  [GAP_LEDGER.md](GAP_LEDGER.md) (EP rows cited below),
  [`subsystem-audits/infra-ci.md`](subsystem-audits/infra-ci.md),
  [`subsystem-audits/ml-python.md`](subsystem-audits/ml-python.md),
  [`subsystem-audits/ai-svc.md`](subsystem-audits/ai-svc.md),
  [`subsystem-audits/tutor-stack.md`](subsystem-audits/tutor-stack.md),
  [`subsystem-audits/model-serving.md`](subsystem-audits/model-serving.md)
  (evidence).
- Every CURRENT-state claim below cites executable evidence at the audited
  base or in this program's branch; everything else is **planned (this
  program — EP-n)** or **blocked-external(<what>)**. Per rule 30, the CPU
  pipeline-proof artifact (`ml/artifacts/aivo-educore-v0.1.0/`) is never
  presented as production security evidence — it is a mechanism proof whose
  own receipts are unverifiable without the unrecorded session key
  (`ml/src/aivo_ml/receipts.py:303-305`; CURRENT_STATE_AUDIT §4).

## 1. Model acquisition security — planned (this program — EP-5/EP-8)

At the audited base **no mechanism exists to load, hash, or verify external
model weights** — no transformers/safetensors/huggingface_hub dependency
anywhere (`ml/requirements.txt`: torch CPU wheel only;
`subsystem-audits/ml-python.md` §BEHAVIOR(1), §8; CURRENT_STATE_AUDIT §3.1).
That absence is the honest baseline this section replaces with a controlled
path, not with convenience.

The acquisition domain lands with this program under
`ml/src/aivo_ml/acquisition/` (policy, cache, providers, receipts, service —
the package's own docstring records honest CPU-proof status: gates, cache
verification, receipts and the full `acquire()` pipeline are exercised
offline via `LocalDirProvider`; live Hugging Face hub calls have **not** been
exercised from this repository, `ml/src/aivo_ml/acquisition/__init__.py`).
Vocabulary is frozen in
`packages/aivo-intelligence-contracts/src/educore-production.ts`. Controls,
all fail-closed:

1. **Provider allowlist, closed.** `BASE_MODEL_PROVIDERS = ["huggingface"]`
   (`educore-production.ts:46`). Adding a provider is a reviewed contract
   change, never a config knob. No generic "download from URL" exists or
   will: an acquisition names a `candidateId` already registered in the base
   model registry (migration 0225), never a caller-supplied URL.
2. **HTTPS only.** The provider speaks TLS to its official endpoint;
   plain-HTTP, redirect-to-HTTP, and proxy-stripped schemes are refusals.
3. **Immutable revisions only.** `immutableRevision` is a commit SHA, "never
   a branch name" (`educore-production.ts:98`); `modelRef` is
   revision-pinned (`hf:<org>/<repo>@<sha>`, `educore-production.ts:95`).
   Acquiring `main` or any mutable ref is a refusal. Exact revisions are
   never invented: candidates stay `metadata_unverified`
   (`BASE_MODEL_APPROVAL_STATES`, `educore-production.ts:57-67`) until a
   credentialed operator runs the CLI against official sources —
   blocked-external(network egress + human review), EP-8/EP-X1.
4. **Content-addressed cache + per-file digests.** Every acquired file is
   sha256-recorded in an immutable `BaseModelSnapshot` (`fileManifest`,
   ordered `weightsDigest`/`tokenizerDigest`/`configDigest`/
   `modelCardDigest`/`licenseTextDigest`, `educore-production.ts:124-140`).
   A re-acquisition producing different bytes is a **new snapshot, never an
   update**. Cache reads re-verify digests before use (`verify_cache`);
   digest mismatch quarantines the entry.
5. **Download receipts.** Every acquisition — including refusals — writes an
   `AcquisitionReceipt` naming operator, candidate, revision, byte counts,
   digests, and outcome, following the house receipt discipline
   (`ml/src/aivo_ml/receipts.py` pattern: every exit writes a receipt,
   `subsystem-audits/ml-python.md` §CONVENTIONS).
6. **Size/quota policy.** `AcquisitionPolicy` carries per-file and per-run
   byte ceilings sized from the candidate's published parameter count; a
   download exceeding its declared size aborts and quarantines. No unbounded
   streaming to disk.
7. **Malware/archive checks.** Acquired files must be plain weight/config
   files; archives, executables, and pickle-bearing formats are refused at
   acquisition (see §3), and the separate security review records
   `malwareScanStatus: clean | findings` per snapshot
   (`educore-production.ts:254`) — `findings` cannot pass.
8. **No credentials in logs or receipts.** Hub tokens live only in operator
   env for the run; receipts and logs carry provider + revision, never
   tokens (existing precedent: `sk-` masking in
   `services/ai-svc/src/ai_svc/services/gateway_error.py:16,28`).
9. **No untrusted URLs, no arbitrary paths.** Acquisition writes only under
   the content-addressed cache root; path traversal in upstream filenames is
   a refusal. Precedent already executable in the training runner: campaign
   `file://` storage URIs must resolve under `--corpus-root`
   (`ml/src/aivo_ml/campaign.py:148-159`).
10. **Offline reuse.** After one verified acquisition, training runs consume
    the cache with zero network: cache verification is digest-only and
    stdlib-importable. Training pods therefore need no route to the hub at
    all (§6).

## 2. `trust_remote_code=false` doctrine

Program law: every model load sets `trust_remote_code=false`. The default
posture is encoded in the security-review contract
(`educore-production.ts:236`: "default posture: false"). The reviewed
architecture-adapter set is **closed** — `ARCHITECTURE_FAMILIES = qwen3_dense
| qwen2_5_dense | llama_3_1 | mistral_7b` (`educore-production.ts:78-84`);
"there is no generic 'any architecture' adapter by design (an unreviewed
architecture cannot load)".

A model that *requires* remote code follows the **separate review path**,
recorded as a `BaseModelSecurityReview` (`educore-production.ts:232-260`):
`trustRemoteCodeRequired: true` makes `remoteCodeReview` mandatory — pinned
`codeRevision`, `vendored: true` (code vendored/isolated, never fetched
live), static and runtime review references — plus execution with no
unrestricted network (the training NetworkPolicy of §6 applies regardless).
A remote-code model without a completed code review structurally cannot
reach `verdict: pass`; verdicts are `pass | fail | needs_isolation`
(`educore-production.ts:226`). None of the six named candidates is expected
to need this path; if one does, the review is
blocked-external(security reviewers), EP-X2.

## 3. Weight deserialization: the pickle problem and the safetensors rule

**Current risk (executable, cited):** every internal weight load at the
audited base uses `torch.load(..., weights_only=False)` — arbitrary pickle
deserialization:

| Site | Line |
|---|---|
| checkpoint resume | `ml/src/aivo_ml/training/pretrain.py:257` |
| SFT init_from | `ml/src/aivo_ml/training/sft.py:117` |
| DPO init_from | `ml/src/aivo_ml/training/dpo.py:131` |
| runtime bundle load | `ml/src/aivo_ml/runtime.py:46` |
| quantize source/artifact | `ml/src/aivo_ml/training/quantize.py:94,133` |

Bundle loads are digest-verified first (`ml/src/aivo_ml/export.py:117-144`),
which mitigates tampering for bundles but **not** for `resume_from`
checkpoint paths (`subsystem-audits/ml-python.md` §RISKS). Program rules:

- **Safetensors-only for acquired weights.** External base weights are
  loaded exclusively from safetensors; `WEIGHT_FORMATS = ["safetensors",
  "other_reviewed"]` (`educore-production.ts:229`), where `other_reviewed`
  exists solely so a security review can record an explicit exception — it
  is never a default. A candidate revision shipping only pickle-format
  `.bin` weights fails acquisition unless its security review says
  otherwise. Nothing ever calls `torch.load` on downloaded bytes.
- **Internal checkpoints move to `weights_only=True`** where the payload
  permits, and remaining `weights_only=False` sites are confined to paths
  whose inputs are digest-verified before deserialization — planned (this
  program); production-path checkpoints additionally move to PyTorch
  Distributed Checkpoint (pinned decision; rank-0 monolithic optimizer
  checkpoints are prohibited on the production path).

## 4. Supply chain

**Executable today** (`subsystem-audits/infra-ci.md` §workflows, §signing):

- SBOM: syft SPDX+CycloneDX repo-level (`security.yml` sbom-validate,
  blocking non-empty) and per-image via BuildKit attestations
  (`build-artifacts.yml`: `sbom: true, provenance: mode=max`).
- Scanning: gitleaks (full tree), trivy fs/config/image (CRITICAL blocking),
  kubeconform `-strict` + kube-linter, actionlint + zizmor — all blocking in
  `security.yml`/`build-artifacts.yml`.
- **Cosign today signs SBOM blobs only**: keyless `cosign sign-blob` in
  `.github/workflows/sbom-sign.yml:38-41` (and `aivoos-ci.yml`). **No image
  signing, no `cosign attest`, no KMS/HSM-backed signing exists anywhere**
  (`subsystem-audits/infra-ci.md` §signing).
- Release path is digest-only: every deploy surface rejects non-`@sha256`
  refs (`reusable-helm-deploy.yml:123-135`, `reusable-deploy.yml:118-119`).

**Named holes at the audited base** (infra audit §GAPS 4, 7, 8, 9):

1. Digest-pinning periphery: training Job image
   `ghcr.io/artpromedia/aivo-ml-runner:latest`
   (`infra/k8s/training-campaign-job.yaml:51` — pin-by-digest is a comment,
   not enforcement); `restore-verify-cronjob.yaml` `:latest`;
   `infra/helm/values/hetzner.yaml` `:latest` + `pullPolicy: Always`;
   Dockerfile base images tag-pinned; GitHub Actions tag-pinned not
   SHA-pinned (self-acknowledged, `zizmor.yml:13-19`; Renovate digest-pin
   preset not enabled, `renovate.json`).
2. **`security.yml:26-29` claimed SAST was owned by `codeql.yml` — a file
   that did not exist at the audited base** (CURRENT_STATE_AUDIT §1,
   EP-35). The workflow lands with this program's branch
   (`.github/workflows/codeql.yml`), scoped JS/TS + Python; on a private
   repo without GHAS it fails as an honest NOT RUN rather than silently
   passing — the same posture as `security.yml`'s dependency-review gate,
   which is by design permanently NOT-RUN-capable on this repo class
   (`security.yml:109-140`).
3. **No CODEOWNERS at the audited base** (CURRENT_STATE_AUDIT §3.11). A root
   `CODEOWNERS` lands with this program (EP-34) covering `ml/**`,
   `services/model-serving-svc/**`, model-program migrations
   (`packages/db/drizzle/`, model-program/model-deployments schema), the
   contracts package, routing/receipt code in ai-svc, deploy workflows,
   `ci/components.json`, and training/inference infra. GitHub only enforces
   it when branch protection enables "Require review from Code Owners" —
   REQUIRED, not claimed enabled (§13).
4. Model-plane images: at the audited base `model-serving-svc` and the ml
   runner are absent from `ci/components.json` — no image is ever built,
   scanned, or attested for the model plane (infra audit §GAPS 2/3).
   Dockerfiles + components rows land with this program (EP-39).

**Planned (this program — EP-38) / blocked-external:** cosign **image**
signing on model-plane images and **bundle** signing on export bundles
(export bundle v2, EP-22), behind a signer abstraction whose KMS/HSM backend
refuses silently-unverifiable claims; production keys are
blocked-external(KMS provisioning, EP-X9).

## 5. Secrets

- **Current risk — co-location:** the single k8s Secret
  `aivo-training-runner` carries both the runner-protocol token
  (`AIVO_TRAINING_RUNNER_TOKEN`) and the receipt-signing HMAC keyring
  (`AIVO_TRAINING_RECEIPT_KEY_V<N>`)
  (`infra/k8s/training-campaign-job.yaml:11-14`). Compromise of the runner
  pod yields both the *claim* capability and the *attestation* capability
  (`subsystem-audits/infra-ci.md` §RISKS) — and the pod has no egress fence
  today (§6). Program rule: split into two Secrets with distinct RBAC, and
  move receipt signing behind the signer abstraction (EP-38) so the runner
  holds a signing *capability reference*, not key material —
  blocked-external(KMS provisioning) for the production backend.
- **Rotation:** the keyring is already versioned
  (`_KEY_ENV_RE = ^AIVO_TRAINING_RECEIPT_KEY_V(\d+)$`,
  `ml/src/aivo_ml/receipts.py:54`); verification accepts any configured
  version, signing uses the highest — rotation is add-V(N+1), re-verify,
  retire. The HMAC keyring is retained (pinned decision) alongside the
  planned KMS/HSM signer.
- **Delivery:** Vault KV → External Secrets Operator `ClusterSecretStore
  k8s-secret-store` → non-optional `secretRef` is the standing convention
  (`infra/k8s/base/external-secrets/`; infra audit §CONVENTIONS 4); called
  workflows receive explicit secret lists, never `secrets: inherit`. New
  model-plane secrets (runner token, keyring, service tokens, hub token for
  operator acquisition runs) follow that path; none are ever inlined in
  manifests or workflows. Object-storage credentials are written to Vault,
  never to terraform outputs
  (`infra/terraform/modules/object-storage/main.tf`).

## 6. Egress controls

**Executable today, two layers:**

1. **Code-level denylist, unconditional:** the serving gateway's egress
   policy suffix-denies every hosted provider (openai / anthropic /
   googleapis / cohere / mistral / groq / bedrock / azure / together /
   replicate — `services/model-serving-svc/src/model_serving_svc/egress.py:31-46`);
   an allowlist entry **cannot** re-enable a denylisted host (tested,
   `test_egress.py:22-31`); otherwise loopback/`.svc`/`.local` only;
   unparseable hosts fail closed (`egress.py:85-117`). Upstream, ai-svc
   never hands an `aivo-*` model id to a vendor SDK
   (`services/ai-svc/src/ai_svc/services/self_hosted_route.py:105-113`;
   `llm_gateway.py:311-319`).
2. **NetworkPolicy:** default-deny egress for `model-serving-svc` pods (DNS,
   postgres, and `app.aivo.dev/role: model-runtime`:8000 only —
   `infra/k8s/base/model-serving-networkpolicy.yaml:25-56`) and the
   platform-admin policy. **These are the only two NetworkPolicies in the
   repo** (infra audit §GAPS 5).

**The training-job egress gap (current, named):** the training Job's "talks
only to the campaign service" claim
(`infra/k8s/training-campaign-job.yaml:40-41`) has **no NetworkPolicy
enforcing it** — a compromised runner can egress anywhere. The Helm chart's
`networkPolicy:` values render nothing (no template; default values even say
allow-all egress) — dead config that reads as enforcement
(CURRENT_STATE_AUDIT §4; EP-43). Closures planned (this program):
`infra/k8s/training/` overhaul with a default-deny egress NetworkPolicy for
the `aivo-ml` namespace (DNS + model-serving-svc + object storage only;
EP-14), a chart networkPolicy template so values render (EP-43), and an
inference-namespace policy alongside the vLLM manifests (EP-24). Cluster
application is blocked-external(cluster access). Acquisition runs (§1) are
operator-executed outside training pods precisely so training networks never
need hub egress.

## 7. Object storage: encryption and immutable retention

Current: the MinIO module encrypts every bucket with SSE-KMS (KES key per
env) and gives `compliance-evidence` Object-Lock COMPLIANCE (WORM) retention
(`infra/terraform/modules/object-storage/main.tf`; infra audit §object
storage). **No corpus or model-artifact bucket exists**, and CI's S3
evidence is moto (mock) — never cite it as storage proof.

Planned (this program — EP-37): `s3://aivo-models/educore/` as a MinIO
module extension — content-addressed keys (digest-derived), SSE-KMS,
versioning + deletion protection, and WORM retention on receipts, snapshots,
scorecards and acquisition evidence (the same posture compliance-evidence
already has). Git holds only metadata/digests/receipts/model cards/manifests;
weights are never committed (rule 28/29; CI guard per EP-45 — the existing
`model.pt` proof artifact is retained with a correction note, EP-41). Apply
is blocked-external(infra dispatch, EP-X9).

## 8. Least-privilege service accounts

Current baseline, preserved and extended to all model-plane workloads:
training Job runs `runAsNonRoot` uid 10001, seccomp RuntimeDefault,
`readOnlyRootFilesystem`, drop ALL capabilities, and
`automountServiceAccountToken: false` — the pod cannot speak to the k8s API
at all (`infra/k8s/training-campaign-job.yaml:42-47,78-82`); corpus PVC is
mounted read-only. Service-to-service auth is scoped static tokens:
`x-service-token` for platform ops, `x-runner-token` for the runner's narrow
claim/heartbeat/complete protocol; unconfigured token → 503 (closed), wrong
→ 401 (`subsystem-audits/model-serving.md` §CONVENTIONS). Human-only
campaign edges are structurally unreachable with the runner token
(`routes/model_program.py:1585-1597`). Known weaknesses to fix (planned,
this program): model-serving token comparison is non-constant-time `!=`
(`routes/deployments.py:45`, `routes/model_program.py:66`; ai-svc already
does `hmac.compare_digest`, `routes/generate.py:61-65`), and unauthenticated
public GETs expose registry metadata to anyone with network reach
(model-serving audit §GAPS 8). Inference pods (EP-24) get their own service
account with no API automount, a digest-verifier init container, and read
access to exactly one bundle prefix.

## 9. Log hygiene rules

Program rules, with current enforcement and current findings:

- **No PII in logs.** Moderation events mask PII before persistence
  (`services/ai-svc/src/ai_svc/services/moderation_client.py:58-89`); the
  PII gate itself runs on all learner-visible output
  (`quality_gate.py:62-70,166-195`).
- **No model prompts in infra logs.** Routing receipts store **sha256 of
  system prompt and response — user content is never stored**
  (`services/ai-svc/src/ai_svc/services/routing_receipts.py:55-134`).
  Gateway error strings are redacted and truncated, `sk-` keys masked
  (`gateway_error.py:16-31`). Decision traces store a 16-hex
  `observationDigest`, not raw learner text
  (`services/tutor-svc/src/agent/orchestrator.ts:362-367`).
- **No training text in error logs.** The ml package reports refusals as
  issue lists naming reasons, not content
  (`ml/src/aivo_ml/corpus/deidentify.py` — refuse-not-rewrite; house
  convention). This becomes an explicit review criterion for all EP-code.
- **Current finding — trace rationale:** `tutor_decision_traces.rationale`
  persists model-generated text (≤500 chars, capped by
  `ai_svc/agent/actions.py:101,106`, prompted as audit prose,
  `agent/prompts.py:88`) and the adult review projection returns it
  **verbatim** as `why`
  (`services/tutor-svc/src/routes/agentSession.ts:129-183`), while ops
  reads exclude it (`routes/agentOps.ts:531-547`). This is bounded
  structured output, not hidden chain-of-thought — but it is unreviewed
  model text landing in Postgres and on a parent-facing surface
  (`subsystem-audits/tutor-stack.md` §RISKS). Program rule: rationale
  remains capped, is excluded from all infra/ops logs, passes the output
  safety gate before persistence, and its adult-surface rendering is
  re-reviewed as part of per-tutor certification (EP-21).

## 10. Privacy rules 11–13 and 22–23

These rules pre-date this program and stand unchanged; open-weight
production adds **no** new learner-data surface.

1. **No per-student or per-tenant weights, ever (rule 11).** Retired
   platform-wide (`docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md`).
   Enforcement is executable: the canonical path is gated behind
   `perStudentLoraEnabled()`, which returns true only for the literal
   `legacy-opt-in` — `"on"` is not a valid value
   (`apps/web/src/server/services/brain/personalization.ts:281-283`). The
   model family has exactly one shared primary plus reserved specialist ids
   ([OPEN_WEIGHT_STRATEGY.md](OPEN_WEIGHT_STRATEGY.md) §6); no campaign for
   a per-learner id is representable. The `infra/lora/` scaffold is
   out-of-cluster legacy with known weaknesses (optional auth,
   `infra/lora/trainer/app.py:65-67`; infra audit §RISKS) and is never part
   of this program's path.
2. **Personalization inputs allowlist (rule 12).** Learner personalization
   is minimized runtime context, not weights. Anything extracted toward
   training passes the de-identification allowlist: only generalized keys
   survive `MINIMIZED_STATE_ALLOWLIST`, numeric values are coarsened (miss
   streaks capped, seconds bucketed), and everything not explicitly
   permitted is projected away
   (`ml/src/aivo_ml/corpus/deidentify.py:30-41`).
3. **No raw learner records in training (rule 13).** Enforced at the schema
   layer today: identifier-shaped fields and raw-media keys (chat logs,
   audio, images, video) are refused by key pattern
   (`ml/src/aivo_ml/corpus/tutor_agent.py:60-71`); free-text PII scrub
   refuses rows rather than rewriting them; k-anonymity floor per
   (tutorKey, gradeBand, functioningLevel) bucket (`deidentify.py`
   docstring items 3–5). Full prohibition list and the sole admissible
   de-identified class: [TRAINING_DATA_PLAN.md](TRAINING_DATA_PLAN.md) §12.
   No production extraction has ever run.
4. **No hidden chain-of-thought persistence (rules 22–23).** IEP contracts
   state and shape-enforce it: "No hidden chain-of-thought is persisted
   anywhere in these shapes" — persisted records are reason codes, evidence
   refs, tool receipts, policy verdicts, concise explanation
   (`packages/iep-contracts/src/agent.ts:1-12`;
   `subsystem-audits/tutor-stack.md` §INVENTORY). Tutor traces persist a
   validated action + bounded rationale, never raw model output
   (tutor-stack audit §BEHAVIOR, per-turn persistence). Program rule
   extended to the self-hosted plane: the vLLM runtime (EP-24) logs no
   prompt or completion bodies; only the receipt fields of
   `ModelRoutingReceipt` (EP-28) are durable.

## 11. Prompt-injection posture

**Current scope, stated precisely:** the always-on lexical guard is **six
regex patterns** ("ignore previous instructions", "override system prompt",
"jailbreak", "developer mode", "disregard rules", "act as unfiltered" —
`services/ai-svc/src/ai_svc/services/injection_guard.py:15-29`), enforced
**only on the homework route**: a flagged learner message gets a
deterministic redirect with zero LLM calls
(`routes/homework.py:159-172`), and flagged problem lines are dropped from
the prompt (`routes/homework.py:182-187`). `/tutor/chat` messages and
`/generate` `brain_context` are interpolated with no input screen — defense
there is output-side gating only (`subsystem-audits/ai-svc.md` §GAPS 6).
responsible-ai-svc runs the same patterns flag-gated and advisory.

**The load-bearing defense is structural, not lexical** (executable): the
agent turn accepts only a closed action vocabulary with `extra="forbid"`
pydantic and `MAX_SAY_CHARS=600` (`ai_svc/agent/actions.py:27`), JSON-only
reply protocol, an allowed-tool allowlist filtered to executor-wired tools
(`orchestrator.ts:675-681`), and the deterministic `SessionMachine` mirror
has the last word on every transition
(`packages/stage-runtime/src/SessionMachine.ts:196-236`). Red-team suites
cover field smuggling, fence smuggling, oversized text, and shell-shaped
tool names (`tests/test_tutor_agent_redteam.py`; ai-svc audit
§prompt-injection). An injected instruction can at most propose an
in-vocabulary action that policy then rejects.

Program rules: a fine-tuned open-weight model changes the injection surface
(instruction-following is now *our* training target), so `edu-eval/2.0.0`
carries a blocking injection-resistance category and per-tutor adversarial
probes (EP-21); the lexical guard's coverage extends to `/tutor/chat` and
`brain_context` interpolation — planned (this program); the structural
defenses apply identically to self-hosted and hosted serving paths by
construction (the gateway returns the same wire shape either way).

## 12. Cross-tenant safety

- Serving: tenant re-anchoring on session open
  (`routes/agentSession.ts:618`), per-tenant budget caps and receipts
  (`ai_svc/services/budget_caps.py`; `ai_routing_receipts` carries tenant),
  deterministic tenant/learner-hash rollout cohorts — no cross-tenant
  bleed in admission (`self_hosted_route.py:175-200`;
  `tutor-lifecycle.ts:201-211`). RLS behavior is exercised against real
  Postgres in CI (`ci.yml` infra-integration; infra audit §workflows).
- Training: one shared model means no tenant's data may be identifiable in
  weights. Enforcement: the rule-13 pipeline (§10.3 — tenant identifiers
  refused, k-anonymity floor), tenant opt-out honored at extraction, and
  tenant-isolated leakage-safe splits
  (`docs/aivo-model-program/DATA_RIGHTS_PLAN.md` §2.5). Membership-inference
  and model-inversion are blocking evaluation categories — currently
  `not_run` against the proof artifact for missing assets
  (`subsystem-audits/ml-python.md` §BEHAVIOR(6)); assets supplied and
  categories measured under EP-20/EP-21, with a production-scale measured
  scorecard blocked-external(GPU + real artifact).
- No per-tenant weights (§10.1) removes the sharpest cross-tenant risk
  class outright.

## 13. Required GitHub branch/environment protection — REQUIRED, not claimed enabled

GitHub settings are not in-tree; **nothing in this repository can prove they
are enabled, and this document explicitly does not claim they are**
(CURRENT_STATE_AUDIT §1 "Branch protection"; EP-X10,
blocked-external(org admin)). The in-tree references are comments only
(`security.yml:4-5,353`; `deploy-production.yml:14-15`;
`migrations.yml:60`). The following are REQUIRED for the program's gates to
mean what they say:

| Setting | Requirement |
|---|---|
| Branch protection on `main` | Required status checks: `Security & Supply-Chain / security-gate`, CI `verify`, `python-validate` (incl. model-serving-svc), `ml-validate`, `model-program-integration`, `migration-cycle`; strict up-to-date merges; no force-push; no deletion |
| Code Owners review | "Require review from Code Owners" enabled so the landed `CODEOWNERS` routes ml/**, model-serving-svc/**, migrations, contracts, workflows, and routing/receipt code to their owners (§4.3) |
| Review counts | ≥1 approving review (≥2 on `ml/**` and model-program migrations once teams exist); dismiss stale approvals; restrict who can dismiss |
| `production` environment | Required reviewers (the human promotion gate behind `deploy-production.yml`); deployment branch restricted to `main` |
| `staging`, `mobile-*` environments | Required reviewers per current workflow bindings |
| GPU workflow environments | `gpu-release-qualification` / `gpu-runtime-qualification` (EP-33) bind an environment with required reviewers before any self-hosted GPU runner executes |
| Actions hardening | Restrict repository variables that steer certification (`AGENT_EVAL_PROVIDER/MODEL` outrank in-tree defaults — infra audit §RISKS); require approval for outside-collaborator workflow runs; scoped `GHCR_PAT` |
| Tag/registry | Restrict tag creation for `staging-certified-*` markers (a mutable tag whose digest the production gate re-compares, `deploy-production.yml:125-137`); GHCR package write limited to CI |

Verification of these settings is an operator action recorded outside the
tree (screenshot/API export attached to the program's evidence bucket, §7);
until that record exists, the honest status is **unverified**.
