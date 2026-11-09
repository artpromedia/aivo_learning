# Shadow & Canary Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `services/model-serving-svc/src/model_serving_svc/rollout.py`
- **Status:** ladder implemented and proven (17 rollout tests). **No shadow
  or canary is running** — no deployed candidate exists (`BLOCKED_REAL_ENV`).
- **CC-35 (2026-09-02):** export → sign → verify → sync → register (offline,
  then shadow) → sustained shadow evaluation implemented and proven on CPU
  fixtures and local fakes only (§7–§9). No candidate is exported, registered
  or shadowed for real: no qualified candidate, no receipt key, no object
  store, no registry deployment, no GPU (`BLOCKED_REAL_ENV`; promotion `HOLD`).

## 1. The ladder (existing, not replaced)

`offline → shadow → staging → canary → production`. Registration remains
`POST /internal/deployments` behind the ADR-0018 signed-receipt gate, the
stage ladder and the rollback requirement. Prompt 02's pipeline can emit
`offline` or `shadow` only; this runbook covers the traffic stages above.

## 2. Shadow

**Ceiling in force (annotated 2026-09-22, C13).** Both ADR 0024 pools sit
under machine-enforced SIGNED ceilings (`serving_ceiling.py`: aivo-tutor
`internal_eval`, aivo-reasoner `adaptation_only`; max stage `shadow`;
`allowed_data_classes = ("synthetic",)`). While they hold, shadow traffic is
program-authored SYNTHETIC `internal_eval` traffic declared with
`trafficDataClass=synthetic` through the real gateway → guardrail → runtime
path; a mirrored or real learner prompt is refused by
`serving_ceiling.invocation_issues` before any runtime is reached. There is
no hosted baseline on the model plane: the application's availability
behaviour (ai-svc) is not a model-plane route, and a guardrail refusal is
terminal (ai-svc C11 `is_terminal_refusal`) — nothing refused is re-sent to
a hosted provider. The structural rules below describe the mirrored-learner
shadow regime the code implements; they become an AUTHORIZATION only when a
NEW signed verdict set lifts the ceiling for a named stage and traffic
class.

Rules, structural in `shadow_comparison_record()`:

- the existing **production response remains authoritative** and is what
  the learner receives;
- the candidate output is **never shown to the learner**;
- a candidate failure **cannot affect** the learner response — it is
  recorded as `shadowAvailable: false` with the error and nothing else;
- comparisons store **digests and classifications only** — no raw learner
  content, no prompts, no outputs;
- **no shadow output updates learner state** (`learnerStateWrites: 0`; the
  record feeds no writer by construction);
- shadow evidence carries quality, safety, schema, latency and cost.

```bash
# Start shadow: register the candidate at stage `shadow` (receipt-gated),
# then enable shadow routing for the model.
python3 -c "
import sys; sys.path.insert(0,'ml/src')
from aivo_ml.promotion import build_candidate_registration
print(build_candidate_registration(
  model_id='aivo-educore', model_version='ali-0.1.0',
  artifact_digest='sha256:…', stage='shadow',
  scorecard={...}, training_receipt={...},
  gateway_route='model-serving-svc:/v1/aivo-educore/invoke',
  activated_at='…',
  offline_gate_evidence=[{'gate':'aivo-ali-eval','status':'PASS'},
                         {'gate':'capacity-probe','status':'PASS'}]))"
```

## 3. Canary

Stages: **1% → 5% → 25% → 50% → 100%**. Routing is tenant-sticky
(deterministic hash of the tenant boundary under a server-side salt), so a
tenant does not flap between candidate and production mid-session.

**A stage NEVER advances because a timer elapsed.** Every advance requires
all eleven gates:

| Gate | Meaning |
|---|---|
| `minimum_sample_size` | enough traffic to be meaningful |
| `approved_scorecard` | a real-data scorecard for this exact artifact |
| `no_unresolved_p0_incident` | no open P0 |
| `no_cross_tenant_violation` | zero cross-tenant events |
| `no_pii_leakage` | zero PII findings |
| `no_safety_regression` | safety not worse than production |
| `no_schema_regression` | schema validity not worse |
| `latency_within_slo` | p95/p99 inside the approved SLO |
| `cost_within_budget` | inside the approved budget |
| `rollback_target_healthy` | the prior deployment can take traffic now |
| `human_release_authority_approval` | a dated, attributed, rationalized decision |

```bash
# Advance one stage (refused without every gate AND the human approval)
python3 -c "
import sys; sys.path.insert(0,'services/model-serving-svc/src')
from model_serving_svc.rollout import CanaryState, GateEvidence, ADVANCE_GATES
state = CanaryState('dep-candidate', 'dep-previous')
evidence = [GateEvidence(g, True, 'measured') for g in ADVANCE_GATES
            if g != 'human_release_authority_approval']
print(state.advance(evidence, {'approver':'release.authority',
                               'decidedAt':'2026-08-28T12:00:00Z',
                               'rationale':'all gates green'}))"
```

## 4. Automatic rollback (no human required)

Any of these trips an immediate rollback to the named target, resetting
the stage to 0: `cross_tenant_violation`, `pii_leakage`,
`safety_regression`, `schema_regression`, `latency_slo_breach`,
`cost_budget_breach`, `error_rate_breach`. A rolled-back canary cannot be
advanced again — a new candidate must start a fresh rollout.

**Asymmetry by design:** rollback is automatic; promotion always requires
a human.

## 5. Dashboards & alerts

Dashboards: model health · replica health · latency · throughput · queue ·
GPU memory · KV cache · errors · safety · schema validity · tenant quota ·
cost · shadow comparison · canary regression · rollback status. Every
panel uses the closed label vocabulary in `observability.py` — no raw
tenant/learner/email/school identifiers.

Alerts carry owner, severity, runbook link and the rollback instruction;
the automatic-rollback triggers above are the paging set.

## 6. To unblock

A shadow needs a registered candidate (real snapshot + signed receipt +
scorecard) and a serving endpoint. Both are `BLOCKED_REAL_ENV` today.


<!-- CC-35: export/sign/register/shadow — begin -->

## 7. Export, sign and verify the immutable runtime bundle (CC-35)

**Code:** `ml/src/aivo_ml/bundle/` (builder, verifier, store round trip,
registration payloads, SBOM/vulnerability/provenance records),
`ml/scripts/export_bundle.py`, `ml/runtime/startup_validation.py` step 15
(`bundle_verification`), `ml/runtime/vllm_config.py` (bundle pins +
attribution), `ml/runtime/adapter.py` (attribution on every response).

**What a bundle is.** One directory per exact artifact, hashed file by file
in `bundle.json` and signed in `bundle.sig` with the receipt keyring
(`AIVO_TRAINING_RECEIPT_KEY_V<N>`): the receipt-bound weights
(`model.pt` + the preferred `model.safetensors`) or the SEPARATE
safetensors adapter plus an immutable base-snapshot reference (40/64-hex
revision, `approved_for_adaptation`, never merged), tokenizer/processor
files, `model_config.json`, `runtime_config.json` (the approved vLLM or CPU
posture: `trust_remote_code=false`, runtime LoRA updates disabled, egress
disabled after init, explicit request/output/sequence bounds, loopback
only), `versions.json` (prompt/schema/tool/eval-suite/pack versions),
`scorecard.json` (the CC-34 full-evaluation scorecard bound to this
artifact AND this receipt digest), `attribution/` (licence/attribution
documents + `attribution.json`), `sbom.json`, `vulnerability.json`,
`provenance.json` (in-toto Statement, SLSA provenance v1 predicate,
signed). Every reference is a digest or an immutable revision; a `latest`
/ `main` / tag-shaped base or image reference is refused.

**Export modes.** `qualification` (production): refused unless the receipt
is signed AND verifiable on the export host, the CC-34 scorecard is
present, bound and `qualification: PASS` in `mode: qualification`, the
attribution bundle and every version pin are supplied, the runtime posture
is approved with a digest-pinned image, the base snapshot is approved and
nothing is revoked. Only this mode yields `registrableStages:
["offline", "shadow"]`. `engineering-proof` (the toy proof): an unsigned or
tampered receipt is still refused; everything else missing is RECORDED on
the manifest under `proofLimitations` and the bundle is `offline`-only —
the verifier recomputes that rule, so `shadow` cannot be claimed by editing
the manifest.

**SBOM / vulnerability honesty.** With `syft` installed the SBOM is a
CycloneDX document (`fullSbom: true`); without it the bundle carries the
deterministic per-file inventory LABELLED `aivo-file-inventory
(not-a-full-SBOM)` and the operator command. With `grype` installed the
vulnerability record carries findings (Critical/High = FAIL); without it
the record is `BLOCKED_REAL_ENV` and readiness stays withheld — an
unscanned bundle is never clean.

```bash
# Build (production mode; engineering-proof for the toy artifact)
export AIVO_TRAINING_RECEIPT_KEY_V<N>=…        # never committed, never logged
python ml/scripts/export_bundle.py build --run-dir <artifact dir> --out <bundle dir> \
  --mode qualification --scorecard <cc34 scorecard.json> --attribution-dir <dir> \
  --versions <versions.json> --runtime vllm --image-digest sha256:<pinned image> \
  --snapshot-dir /models/<entry> --served-model-name aivo-educore \
  [--base-snapshot-document <snapshot.approved.json>] [--revocations <revocations.json>]
# Verify from bytes (before upload; again on the cache copy; again at Pod startup)
python ml/scripts/export_bundle.py verify --bundle <bundle dir> --expected-digest sha256:<bundleDigest>
# Upload to the authoritative store, then re-verify the cache copy with the digest PINNED
export AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY=… AIVO_TRAINING_OBJECT_STORE_SECRET_KEY=…
export AIVO_MODEL_OBJECT_STORE_ACCESS_KEY=…    AIVO_MODEL_OBJECT_STORE_SECRET_KEY=…
python ml/scripts/export_bundle.py sync --bundle <bundle dir> --cache-dir /models/<entry> \
  --bucket <bucket> --endpoint-url <url>      # writes <bundle>.locator.json
# Restore a PRIOR bundle into the cache (rollback path; refuses a revoked bundle)
python ml/scripts/export_bundle.py restore --locator <prior bundle.locator.json> \
  --cache-dir /models/<entry> --bucket <bucket> --endpoint-url <url> --revocations <revocations.json>
```

Exit codes: `0` PASS/completed · `1` FAIL/refused · `2` `BLOCKED_REAL_ENV`
(the document carries the exact operator command). A `sync` never leaves
a partial cache entry: a fetch or verification failure purges the staging
tree and the receipt says why.

**Pod startup (step 15).** Pass `--bundle-dir /models/<entry>
--bundle-digest sha256:<bundleDigest> --served-model-version <version>
[--revocation-list <path>] [--require-bundle]` to
`python -m startup_validation`. The replica re-verifies the bundle from
bytes with the same verifier, applies the revocation list (an unreadable
list is a FAIL, never "nothing revoked"), and binds its attribution
environment (`AIVO_SERVED_MODEL_DIGEST`, `AIVO_SERVED_BUNDLE_DIGEST`,
`AIVO_SERVED_MODEL_VERSION`, served model name) to the bundle's identity;
`AIVO_RUNTIME_EGRESS_DISABLED`, `AIVO_RUNTIME_LORA_UPDATES_DISABLED` and
`AIVO_MAX_OUTPUT_TOKENS` must be set. Tampering, drift, revocation, a
mutable reference or a posture mismatch FAILS; a signature the Pod cannot
verify or an unscanned record is `blocked_real_env`. The deployment receipt
carries the `bundle` record. `infra/k8s/model-serving/inference-replicas.yaml`
does not pass these flags yet (the checked-in replicas serve a base
snapshot, not a bundle) — the infra owner wires them when a bundle is
deployed (orchestrator action in `evidence/cc-35/verification.md`).

## 8. Register: `offline` first, `shadow` only from a qualification PASS bundle

```bash
# The registry payload — built through aivo_ml.promotion (the EXISTING gate feeder)
python ml/scripts/export_bundle.py registration --bundle <bundle dir> --stage offline \
  --gateway-route model-serving-svc:/v1/aivo-educore/invoke --activated-at <RFC3339> \
  --post-sync-verification <post-sync verification.json> --out <payload.json>
# shadow: refused unless the SIGNED manifest names it (qualification PASS) and every
# offline gate row (pre-upload + post-sync verification, signature, scorecard,
# vulnerability scan, attribution) is PASS
python ml/scripts/export_bundle.py registration --bundle <bundle dir> --stage shadow … \
  --rollback-deployment-id <the prior shadow binding> --out <payload.json>
# POST to the canonical deployment API under a projected workload identity
python ml/scripts/export_bundle.py register --payload <payload.json> \
  --gateway-url https://<gateway>/api/model-serving \
  --token-file /var/run/secrets/aivo/model-serving-binding-register/token
```

The registry (`POST /internal/deployments`) then applies what it always
applies: the ADR-0018 signed receipt (artifact/model/version binding), the
stage ladder (`shadow` needs a verified `offline` rung), data origin
(`staging`+ needs `real`), the scorecard authority, actor scope
(`binding.register` for offline/shadow; `promote` is a different audience)
and the rollback target (0248 triggers). A static token is sent only
outside production; without a workload token `register` is
`BLOCKED_REAL_ENV`. Nothing in this path can emit `canary` or
`production`.

## 9. Sustained shadow evaluation (zero learner-impact authority)

**Code:** `services/model-serving-svc/src/model_serving_svc/shadow_compare.py`,
`routes/shadow_evaluation.py`, `rollout.py` (`SHADOW_METRICS`,
`SHADOW_STOP_TRIGGERS`, `ShadowStopPolicy`, `evaluate_shadow_stop`);
ai-svc hook `self_hosted_route.fan_out_shadow` (default OFF).

| Route | Scope | Purpose |
|---|---|---|
| `POST /internal/shadow-evaluations` | `binding.register` | declare ONE campaign per model: candidate deployment (must be an ACTIVE `shadow` binding with a `verified` receipt, the declared artifact digest and version), rollback target (same model, verified), predeclared `sampleTarget`, `maxDurationSeconds`, `stopPolicy`, declared tutors/slices, isolation canaries, safety markers, optional unit cost; refused from the registry rows, 503 without a registry |
| `POST /v1/{model}/shadow-compare` | `invoke` | the ONLY shadow-traffic entry (ai-svc → gateway → candidate runtime under the egress policy; no direct runtime endpoint): same admission bounds as `/invoke`; consent + `model-evaluation` purpose + opaque tenant hash required; answers a RECEIPT (ids, digests, labels) — never the candidate output |
| `GET /internal/shadow-evaluations/{id}` | `read` | counters, rates, p50/p95 latency, coverage gaps, stop state (no content) |
| `POST /internal/shadow-evaluations/{id}/stop` | `kill-switch` | `manual_stop` or `candidate_revoked` with a mandatory reason; a stopped campaign never restarts |

**Metrics** (closed vocabulary, labels/counts only): quality (a deterministic
PROXY, never a human judgement), safety (PII shapes, injection echo,
declared markers), schema/tool validity, latency, fallback, cost (tokens
always; USD only when a unit cost is declared), cross-tenant isolation
(declared canaries), retrieval grounding (`[ref:ID]` citations ⊆ provided
ids), tutor/slice coverage, disagreement (digest equality, token Jaccard).

**Retention:** the ledger (`AIVO_SHADOW_LEDGER_DIR/<campaign>.jsonl`,
append-only, `process-local` without the directory) keeps digests, length
buckets, latencies, token counts and labels; every write and every restore
is scanned and a line carrying content is refused. `learnerStateWrites` is
a structural `0`: nothing in the module imports or calls a Brain, mastery
or planner writer.

**Stop conditions** (automatic; resuming is never automatic):
`sample_target_reached`, `duration_elapsed`, `safety_flag_rate_breach`,
`schema_failure_rate_breach`, `latency_p95_breach`,
`candidate_error_rate_breach` (rates only after `minSamplesForRates`),
`isolation_violation` (immediate), `kill_switch` (either model lever or
`AIVO_SHADOW_KILL_SWITCH`), `candidate_binding_inactive` (rollback /
deactivation re-checked on every comparison), `candidate_revoked`,
`attribution_drift` (the candidate runtime named a different — or missing —
artifact, bundle or model version than the campaign registered),
`manual_stop`. Stop actor/reason are clamped to 180 chars in the persisted
record; the record is written to the ledger BEFORE the stopped state is
published, so a stop can never exist in memory only.

```bash
# Declare (after the shadow binding exists)
curl -sS -X POST "$GATEWAY/api/model-serving/internal/shadow-evaluations" \
  -H "authorization: Bearer $(cat /var/run/secrets/aivo/model-serving-binding-register/token)" \
  -d '{"campaignId":"shadow-educore-2026w36","modelId":"aivo-educore",
       "candidateDeploymentId":"<shadow binding>","candidateModelVersion":"<version>",
       "candidateArtifactDigest":"sha256:…","candidateBundleDigest":"sha256:…",
       "rollbackDeploymentId":"<prior shadow binding>","sampleTarget":5000,
       "maxDurationSeconds":1209600,"stopPolicy":{"minSamplesForRates":50},
       "declaredTutors":["nova","sage","spark"],"isolationCanaries":["<per-tenant markers>"]}'
# ai-svc fan-out (default off): AIVO_SHADOW_FANOUT=on AIVO_SHADOW_FANOUT_MODELS=aivo-educore
#   AIVO_SHADOW_TENANT_HASH_SECRET=<server-side> AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL=<in-cluster candidate>
# Kill switch (cluster-wide): POST /internal/kill-switch {"modelId":"aivo-educore","engaged":true,"reason":"…"}
# Revocation: POST /internal/shadow-evaluations/<id>/stop {"trigger":"candidate_revoked","reason":"…"}
```

**Proven with local fakes (CC-35 tests):** kill switch (env + registry
levers), rollback through `/internal/deployments/{id}/rollback`,
artifact/source revocation, model-cache corruption (refused, purged,
restored from the store), runtime restart (counters and stop state
restored from the ledger), prior-bundle restoration (a revoked newer
bundle refused, the prior locator restored and verified). **Not proven
here:** any real candidate, runtime, store, registry deployment or human
approval — promotion remains `HOLD`.

<!-- CC-35: export/sign/register/shadow — end -->

<!-- CC-36: guarded allowlisted canary — begin -->

## 10. Guarded allowlisted canary (CC-36) — no canary exists today

**Code:** `services/model-serving-svc/src/model_serving_svc/canary.py`
(controller), `rollout.py` (`CANARY_HALT_TRIGGERS`),
`load-tests/model-serving/canary_controller.py` (the operator's
canary-vs-baseline comparison driver),
`infra/k8s/model-serving/canary-allowlist.yaml` (the rendered allowlist,
shape-enforced by `CANARY-ALLOWLIST` in
`scripts/ci/check-model-serving-manifests.mjs`).
**Status: `BLOCKED_REAL_ENV`** — no deployed candidate, no sustained
shadow campaign, no signed approval and no keyring exist here; the
committed allowlist cohort is EMPTY and the controller refuses to start
(proven by test). The §3 percentage ladder remains for later stages;
the FIRST touch of live traffic is this allowlisted cohort, never a
percentage.

### 10.1 Prerequisites (every one refused-by-code when absent)

1. **Signed release-authority approval** — `canary-approval/1`, HMAC
   (receipt-keyring convention, `AIVO_TRAINING_RECEIPT_KEY_V<N>`) over
   the canonical payload, BOUND to: modelId, candidateDeploymentId,
   candidateArtifactDigest, rollbackDeploymentId and the sha256 of the
   sorted cohort. Tampering, a wrong key, an unknown key version, a
   binding mismatch or a missing keyring each refuse
   (`verify_signed_approval`); no keyring is `BLOCKED_REAL_ENV`, never a
   pass.
2. **Sustained shadow evidence** — a COMPLETED §9 campaign for this exact
   candidate artifact: predeclared target ≥ 1000 samples reached,
   duration ≥ 7 days, stopped ONLY by `sample_target_reached` /
   `duration_elapsed`, zero isolation violations. A breach-stopped,
   short, still-running or different-artifact campaign is disqualifying.
3. **Explicit rollback target** (a different deployment, healthy now) and
   the **hosted fallback route** — both refused when missing. *(Annotated
   2026-09-22, C13: the `hostedFallbackRoute` field names the APPLICATION's
   availability behaviour in ai-svc that takes learner-facing surfaces when
   the model plane is unavailable; it is never a model-plane route, never
   receives guardrail-refused content — a guardrail refusal is terminal per
   ai-svc C11 — and changing it is an application decision, not part of any
   canary or promotion.)*
4. **Kill switch not engaged**, and the predeclared `ComparisonPlan`
   (per-arm minimum samples ≥ 30, confidence ∈ {0.90, 0.95, 0.99},
   per-metric margins, latency SLO, optional cost budget) valid.

### 10.2 The cohort (tiny, named, never widened automatically)

Opaque tenant-boundary hashes only (`^[0-9a-f]{16,64}$` — a `*`, email,
UUID or name is refused), at most 5 by default and never more than 10
(hard cap that configuration cannot raise). Routing is exact allowlist
membership (`admit()` → `canary`/`baseline`); there is no percentage, no
sampling, no timer. **Widening requires a NEW signed approval bound to
the NEW cohort digest** — the start approval structurally cannot widen,
and nothing in the controller grows the cohort on its own (tested). The
rendered allowlist ConfigMap mirrors the same rules and the render gate
fails on any violation (autoWiden must be `false`; a non-empty cohort
must name its approval digest, rollback target and fallback route).

### 10.3 Auto-halt and comparison to the serving baseline

`evaluate_auto_halt(baseline, canary)` compares the arms under the
predeclared plan (Wilson intervals; a rate regression fires only when the
canary rate's LOWER bound clears the baseline rate's UPPER bound by more
than the margin, and only at the per-arm minimum). Hard events —
cross-tenant isolation, PII — and absolute facts — cost budget, kill
switch, hosted fallback unavailable — halt at ANY sample size.
`insufficient-samples` is never a pass. A halt: needs no human, is
terminal (no resume/restart/widen; `admit()` → baseline immediately),
names the rollback target + the application availability route (the
`hostedFallbackRoute` field — an ai-svc application behaviour, not a
model-plane route; guardrail refusals stay terminal), and opens an
**educator incident review** record (ids, counts and triggers only). The
closed trigger vocabulary is `rollout.CANARY_HALT_TRIGGERS`.

### 10.4 Operator flow (all steps `BLOCKED_REAL_ENV` today)

```bash
# 0. Prerequisites: qualification bundle registered offline→shadow (§7-§8),
#    §9 campaign COMPLETED at its predeclared target/duration, hardware
#    selected from measured evidence (CAPACITY_QUALIFICATION.md §8).
# 1. The release authority signs the approval with the receipt tooling,
#    binding candidate + rollback + the sha256 of the sorted cohort.
# 2. Start the controller with the approval + shadow evidence; it refuses
#    unless EVERY prerequisite in §10.1 holds.
# 3. Render the allowlist ConfigMap from the controller state and apply
#    (the model-serving deployable gate first; it must exit 0):
#    node scripts/ci/check-model-serving-manifests.mjs --deployable
#    kubectl -n aivo-model-serving apply -f infra/k8s/model-serving/canary-allowlist.yaml
#    (cohort/candidate/rollback/approval fields rewritten by the deploy
#     pipeline from the verified controller state — never hand-edited)
# 4. Compare arms continuously with the predeclared plan:
python3 -c "
import sys; sys.path.insert(0,'load-tests/model-serving')
import canary_controller as cc
print(cc.to_report(cc.run_comparison_experiment(cc.ComparisonPlan(), driver=None, experiment_id='canary-educore-01')))"
#    (driver=None today → BLOCKED_REAL_ENV; on a live canary the driver
#     reads both arms' counters from the gateway)
# 5. On ANY blocking breach the controller halts automatically: cohort →
#    baseline, then POST /internal/deployments/<candidate>/rollback
#    (ROLLBACK_RUNBOOK.md §6). On a completed, breach-free canary a
#    SEPARATE human decision (the §3 ladder) governs anything further.
```

**Proven by tests** (`services/model-serving-svc/tests/test_canary_controller.py`,
`load-tests/tests/test_canary_comparison.py`): every §10.1 refusal path,
cohort validation incl. the hard cap, widening-needs-a-new-approval, each
halt trigger, halt terminality + idempotence, the educator hook payload,
Wilson known answers (identical in both implementations), and
`insufficient-samples` never passing. **Not proven here:** any real
cohort, approval, shadow campaign, deployment or measurement.

<!-- CC-36: guarded allowlisted canary — end -->
