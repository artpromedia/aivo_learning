# CURRENT_STATE_AUDIT — services/model-serving-svc

## INVENTORY

**Runtime: Python 3.11 / FastAPI + uvicorn + SQLAlchemy(raw SQL) + httpx** (`requirements.txt:1-6`, `pyproject.toml:8`). Not Node. ~2,900 LOC source, ~2,000 LOC tests. No Dockerfile, no k8s Deployment manifest for the service itself (only `infra/k8s/base/model-serving-networkpolicy.yaml` and `infra/k8s/training-campaign-job.yaml` which addresses it at `http://model-serving-svc.aivo.svc.cluster.local/api/model-serving`, line 62 — a service that has no committed Deployment).

Files:
- `src/model_serving_svc/main.py` — app assembly + `/health` (44 lines)
- `src/model_serving_svc/contracts.py` — Python twin of `@aivo/aivo-intelligence-contracts` model-plane vocab + `validate_binding` (120)
- `src/model_serving_svc/model_program.py` — Phase 2-4 governance vocab, campaign transition map + digest, validators (375)
- `src/model_serving_svc/db.py` — lazy engine from `DATABASE_URL`; no URL → every route returns unavailable envelope (50)
- `src/model_serving_svc/egress.py` — hosted-provider denylist + allowlist egress policy (126)
- `routes/deployments.py` (308), `routes/invoke.py` (255), `routes/readiness.py` (146), `routes/model_program.py` (1597)
- Tests (9 files): `test_binding_validation.py`, `test_contract_parity.py`, `test_egress.py`, `test_model_program_contracts.py` (infra-free); `test_gateway.py`, `test_receipt_gate.py`, `test_readiness.py`, `test_model_program_api.py` (11 tests), `test_e2e_model_program.py` (all skip unless `DATABASE_URL`; e2e also `importorskip("torch")`, line 41)
- Depends on local path package `./ml` (aivo_ml: receipts, evals, runtime, campaign runner) — `requirements.txt:15`

DB tables: `model_deployment_bindings` (migration `packages/db/drizzle/0201`), receipt-gate columns + CHECK constraints (`0215`, incl. DB-level `receipt_status IN ('verified','unverified_legacy')` and verified-requires-evidence check, lines 19-30), governance tables (`0214`).

## API SURFACE (all under `/api/model-serving`, main.py:26-32)

| Route | Auth | File:line |
|---|---|---|
| `GET /health` | none | main.py:32 |
| `GET /deployments` (?modelId,active) | none | deployments.py:63 |
| `POST /internal/deployments` | x-service-token | deployments.py:92 |
| `POST /internal/deployments/{id}/rollback` | x-service-token | deployments.py:228 |
| `POST /v1/{model_id}/invoke` | x-service-token | invoke.py:82 |
| `POST /v1/{model_id}/shadow-invoke` | x-service-token | invoke.py:198 |
| `GET /readiness` | none | readiness.py:52 |
| Model-program (model_program.py): `POST /internal/model-program/sources` (:153), `GET /model-program/sources` (:201), `POST .../sources/{id}/grants` (:218), `POST .../sources/{id}/revoke` (:272), `POST /internal/model-program/manifests` (:343), `.../{id}/build` (:395), `.../{id}/reports` (:575), `.../{id}/decision` (:632), `GET /model-program/manifests[/{id}]` (:731,:749), `POST /internal/model-program/base-models` (:807), `.../{id}/evaluation` (:858), `.../{id}/decision` (:914), `GET /model-program/base-models` (:980), `POST /internal/model-program/campaigns` (:999), `.../{id}/transition` (:1123, x-service-token), runner protocol `claim/heartbeat/suspend/complete/fail` (:1289,:1358,:1384,:1418,:1512, x-runner-token), `GET /model-program/campaigns[/{id}]` (:1542,:1560) |

## BEHAVIOR (executable evidence)

**Attribution contract in invoke responses** (invoke.py:143-151): `{modelId, deploymentId, modelVersion, artifactDigest, stage, latencyMs, output}` — binding fields come from the DB row, `output` is the runtime's JSON verbatim. Shadow-invoke adds `shadow: {deploymentId, modelVersion, available, agrees, output}` (invoke.py:237-245). The aivo_ml runtime independently stamps `modelId/modelVersion/artifactDigest/bundleDigest` inside `output` (ml/src/aivo_ml/runtime.py:102-109), asserted end-to-end at test_e2e_model_program.py:455.

**Binding verification** (contracts.py:62-120): digest regex `^sha256:[0-9a-f]{64}$` (:54), model-family/stage enums, RFC3339 activatedAt, scorecard must name the bound model (:104-111), canary/production require `dataOrigin=="real"` scorecard + `rollbackDeploymentId` (:113-118). Issue-list convention (all violations at once).

**Receipt gate (ADR 0018)** (deployments.py:110-139): registration REQUIRES a signed `TrainingReceipt`; `evaluate_promotion` (ml/src/aivo_ml/receipts.py:332-359) fails closed: HMAC-SHA256 signature verify, staging+ requires real corpus origin, canary/production require contamination-scan digest; plus artifact/model/version cross-match. Missing verification key fails closed (test_receipt_gate.py:108-113). Receipt+digest stored on the row, `receipt_status='verified'`.

**Promotion ladder (GL-A8-5)** (deployments.py:148-171): stage N requires a prior row at stage N-1 for the same (modelId, modelVersion) **with `receipt_status='verified'`** — `unverified_legacy` rungs cannot justify promotion (tested test_receipt_gate.py:129-152). `_STAGE_PREDECESSOR` in contracts.py:44-52; entry stage = offline.

**Registration swap**: new active binding deactivates prior active (model,stage) in the same transaction, returns it as rollback pointer (deployments.py:172-223).

**Rollback** (deployments.py:228-306): one call; fails closed on not-active, no-rollback-target, missing target, cross-model/cross-stage target (409s); `FOR UPDATE` row locks; swap tested (test_receipt_gate.py:155-212).

**Kill switch**: `AIVO_MODEL_KILL_SWITCH` comma list checked before DB (invoke.py:50-52,92-93); 503 `reasonCodes:["kill-switch"]` (tested test_gateway.py:194-198). Exposed in `/health` (main.py:39-43). Env-var only — flipping it requires a redeploy/restart of env; no API to set it.

**Serving path** (invoke.py:95-141): active binding with `stage IN ('canary','production') ORDER BY activated_at DESC LIMIT 1` → runtime URL from `AIVO_MODEL_RUNTIME_<MODEL_ID>_URL` → egress check → `POST {runtime}/invoke` (httpx, timeout `AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS` default 30s). Every other condition → 503 `UnavailableStateEnvelope` `{state, capabilityId, reasonCodes, fallback:"none"}`. **No mock inference exists anywhere in the service** (verified: no stubbed outputs; all failure paths return the envelope).

**Egress enforcement (invariant 13)** (egress.py:85-117): hosted-provider suffix denylist (openai/anthropic/google/cohere/mistral/groq/bedrock/azure/together/replicate, :31-46) is unconditional — even an allowlist entry cannot re-enable (tested test_egress.py:22-31); explicit allowlist is default-deny; otherwise loopback/`.svc`/`.local` only; unparseable host fails closed. Network half: `infra/k8s/base/model-serving-networkpolicy.yaml` (default-deny egress; DNS + postgres + pods labeled `app.aivo.dev/role: model-runtime`:8000 only).

**Shadow (dark-launch)** (invoke.py:198-255): serves production result; if an active `shadow` binding exists AND `AIVO_MODEL_SHADOW_RUNTIME_<ID>_URL` is set, computes shadow output and returns non-authoritative `agrees` comparison; shadow failure never affects the caller.

**Readiness** (`GET /readiness`, readiness.py:52-146): one row per family member composed from real binding rows; never-deployed → `observed: null` + `reasonCodes:["never-deployed"]`; `servable` derived from the exact invoke condition; registry outage → 503 envelope, not an empty matrix. This is a **console read model, not a k8s probe** — no liveness/readiness probe endpoints beyond `/health`, and no committed Deployment to wire probes into.

**Model program**: full governed chain executes against Postgres — source→grant→manifest build (live-grant check per source, model_program.py:462-467; derived data_origin :507-513; shard digest/contiguity checks :480-500)→5 report kinds insert-only→two-person approval binding seen digests (:673-699)→base-model candidate/evaluation/two-person decision→campaign draft (approved manifests + approved base model + planned-family gate, :1023-1061; config digest must match config :1012)→closed transition map with human-only edges structurally unreachable by the runner token (assertion :1585-1597)→SKIP LOCKED lease-based runner claim (:1303-1321)→completion only via signed receipt cross-checked against campaign pins (:1442-1481)→qualification requires a scorecard whose suite ran every category (`not_run` blocks — ml/src/aivo_ml/evals/scorecard.py:143-159 + runners' `not_run` results) and binding cross-checks (model_program.py:308-350)→serving-ladder campaign states require a matching deployment binding (:1198-1216); demotions canary→staging / production→canary require a reason (:1120,:1159).

**How models are served today**: no inference in-process. Gateway proxies to per-model runtime URLs. The only runtime implementation in the repo is `ml/src/aivo_ml/runtime.py` — stdlib `ThreadingHTTPServer` + CPU torch, loads a **local verified export bundle directory** (`ModelRuntime.from_bundle_dir`; `torch.load(map_location="cpu")`, runtime.py:47), greedy/temperature decoding, `/generate` + `/invoke` + `/healthz`. **CPU-only pipeline-proof runtime by its own admission** (runtime.py:10-14: "a production GPU runtime (vLLM et al.) replaces the process, not the contract"). **No vLLM/ONNX/triton/GPU code exists anywhere in the repo** — those words appear only in docstrings/comments (main.py:4-5, invoke.py:13, networkpolicy comment) and design docs (`design_handoff_aivo_educore/11-GPU-CAPACITY-SPEC.md`). `ml/requirements.txt` pins the torch **CPU** wheel index.

**Artifact acquisition**: no object-storage client anywhere in the service or aivo_ml (no boto3/S3/GCS). Manifest shards record `storage_key`/`storage_uri` as **opaque strings** (model_program.py:497,:565); the e2e uses `file://` URIs of tmp dirs. Runtimes load bundles from local disk. Fetching artifacts from remote storage is **not implemented** — metadata-only.

**Tests run in this audit**: infra-free suites pass — `36 passed` (`test_binding_validation`, `test_contract_parity`, `test_egress`, `test_model_program_contracts`, with `PYTHONPATH=ml/src`; one test needs aivo_ml importable). DB-backed suites could not run here (no `DATABASE_URL`; sandbox lacks fastapi/sqlalchemy). CI evidence: `.github/workflows/ci.yml` job `model-program-integration` (blocking, postgres:16 service, drizzle-migrated schema, CPU torch) runs `test_model_program_api.py test_receipt_gate.py test_gateway.py test_readiness.py test_e2e_model_program.py` (ci.yml:396-401); `python-validate` matrix includes model-serving-svc (ci.yml:306).

**E2E proof** (`test_e2e_model_program.py`): trains a tiny CPU model (vocab 420 / hidden 32 / 2 layers / 8 steps, :277-286) through the whole governed chain over real HTTP, registers up the full ladder receipt-gated, invokes via gateway with attribution asserted, then proves ai-svc self-hosted routing served without fallback (:458-480). Its own docstring is honest: "Nothing here is a production AIVO model" — pipeline proof, not model quality.

## CONVENTIONS

- Issue-list validation: return every violation; refuse on non-empty with `{"error": "..._rejected", "issues": [...]}` 422/409.
- Truthful `UnavailableStateEnvelope` `{state:"unavailable", capabilityId, reasonCodes, fallback:"none"}` for every degraded path; never fabricate.
- Twin-literal contract parity: Python literals pinned against frozen JSON Schemas in `packages/aivo-intelligence-contracts/schemas/` (test_contract_parity.py) and a canonical transitions digest pinned on both TS and Python sides (model_program.py:152-154).
- Raw SQL via `sqlalchemy.text` with bound params; `FOR UPDATE`/`SKIP LOCKED` for mutations; `# noqa: S608` only where interpolants are fixed literals.
- Header-token auth: `x-service-token` (`INTERNAL_SERVICE_TOKEN`) for platform ops, `x-runner-token` (`AIVO_TRAINING_RUNNER_TOKEN`) for the runner's narrow protocol; unconfigured token → 503 (closed), wrong → 401.
- Human decisions carry `actorId` (UUID validated, model_program.py:101-108); two-person rules compare against `created_by`.
- Per-model env config: `AIVO_MODEL_RUNTIME_<ID>_URL`, `AIVO_MODEL_SHADOW_RUNTIME_<ID>_URL`.
- Tests: DB-backed suites `skipif(not DATABASE_URL)`; conftest injects `src` on sys.path.

## GAPS (vs "open-weight production serving")

1. **No real model runtime deployed or deployable**: no vLLM/triton/GPU code, no runtime container image, no Deployment/HPA manifests for either the gateway or any runtime. Serving proof is CPU-only, tiny-model, in-test.
2. **No rollout/cohort logic in the gateway**: invoke picks the single most-recently-activated active canary/production binding (invoke.py:103-104) — a canary binding activated after production takes **100% of gateway traffic**; there is no percentage split or cohort routing at this layer. Percentage/tenant-cohort rollout + automated SLO canary halt live **upstream in ai-svc** (`services/ai-svc/src/ai_svc/services/self_hosted_route.py`: deterministic tenant-hash buckets, `AIVO_SELF_HOSTED_ROLLOUT_PERCENT[_<MODEL>]`, `AIVO_CANARY_MAX_FALLBACK_RATE` halt) and only gate self-hosted-vs-hosted, not new-version-vs-old-version.
3. **No automated canary halt in this service**: halting = manual rollback endpoint, env kill switch, or human campaign demotion (reason required). No SLO monitor touches `model_deployment_bindings`.
4. **Hosted fallback is external**: this service always answers `fallback:"none"`; the hosted cascade (LiteLLM chain) and fallback accounting are ai-svc's (`self_hosted_route.py`, `llm_gateway.py`). In-process counters there are explicitly "not a substitute for real telemetry" (self_hosted_route.py:60-62).
5. **No metrics**: zero Prometheus/OTel instrumentation in model-serving-svc; only `latencyMs` per response and the `/health` JSON.
6. **No artifact-fetch path**: `artifact_digest` is verified as a *string format* and against the receipt, but nothing downloads or hashes actual artifact bytes at registration or serve time; digest-vs-bytes verification happens only in aivo_ml `export.load_bundle` on the runtime side, and only for local dirs.
7. **No k8s probes/deployment**: `/health` exists but no manifest wires liveness/readiness; `GET /readiness` is a console read model despite the name.
8. **Auth**: single shared static tokens compared with `!=` (non-constant-time; deployments.py:45, model_program.py:66); unauthenticated public GETs (`/deployments`, `/readiness`, all `/model-program` list/get) expose registry metadata to anyone with network reach.
9. **Kill switch/runtime URLs are env-only** — no runtime-mutable control; a halt requires an env change + restart.
10. **`activatedAt` is caller-supplied** and drives which binding serves (ORDER BY activated_at DESC) — a backdated/future-dated registration silently reorders serving; only format is validated (contracts.py:86-87).

## RISKS

- **Metadata-only registry**: a binding can point at any digest/route; if an operator sets `AIVO_MODEL_RUNTIME_<ID>_URL` to a runtime serving *different* weights than `artifact_digest`, the gateway attributes the wrong artifact — attribution is by construction of the *row*, not verified against the runtime (the aivo_ml runtime echoes its own digest in `output`, but invoke.py does not cross-check `output.artifactDigest` against the binding).
- **Canary = full cutover** at the gateway (gap 2): promoting to canary immediately serves all gateway traffic for that model if activated later than production.
- **Shadow runtime env var, not binding-bound**: shadow uses `AIVO_MODEL_SHADOW_RUNTIME_*` independent of the shadow binding's artifact — same attribution drift risk.
- **CI is the only place DB-backed behavior is proven**; local/dev runs silently skip all registry tests without `DATABASE_URL` (8 of 9 behavioral suites).
- **`postgres` pod-label assumption** in the NetworkPolicy (and `model-runtime` label assumption, stated in the manifest comment) — if labels differ, egress silently fails or opens nothing.
- **Runner protocol trust**: `complete` verifies the receipt cryptographically, but the HMAC keyring is a shared env secret (`AIVO_TRAINING_RECEIPT_KEY_V1`) — any holder of the key + runner token can mint a "verified" artifact digest; no asymmetric signing.
- Docstring claims ("vLLM/ONNX/triton attach per model", main.py:4-5) describe intent, not code — nothing in the repo implements those runtimes; treat all GPU/production-serving language as **claims in comments/docs**, not executable evidence.