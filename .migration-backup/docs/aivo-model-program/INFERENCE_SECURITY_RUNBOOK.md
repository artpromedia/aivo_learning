# Inference Security Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Status:** implemented and proven repository-locally (49 gateway/runtime
  security tests). Real-environment confirmation (live Pod, live mesh) is
  `BLOCKED_REAL_ENV`.

## 1. The gateway stays the only door

Applications — web, mobile, tutor, assessment, learning, Brain — call
`model-serving-svc` at `POST /v1/{model_id}/invoke` and nothing else. The
new `ml/runtime/` layer is a RUNTIME ADAPTER, not a second gateway: it has
no auth, no alias resolution, no tenant logic, no routing decisions, and
is reachable only from the gateway. The gateway continues to own alias
resolution, active-deployment selection, kill switch, tenant
authorization, rate limiting, quota enforcement, request shaping,
learner-context minimization, response-schema validation, output safety
checks, artifact/model-version attribution, shadow routing and rollback.

## 2. vLLM hardening (`ml/runtime/vllm_config.py`)

| Control | Enforcement |
|---|---|
| Local approved snapshot only | `model-not-local-snapshot` refusal; `HF_HUB_OFFLINE=1` |
| `trust_remote_code` false | Never emitted as a flag; forbidden env refused |
| Runtime LoRA loading disabled | `VLLM_ALLOW_RUNTIME_LORA_UPDATING=0`; `--enable-lora` forbidden |
| Allowlisted preloaded adapters only | Each requires a recorded `sha256:` digest |
| Aivo generation defaults | `--generation-config vllm` required |
| Explicit bounds | `--max-model-len`, `--max-num-batched-tokens`, `--max-num-seqs`, `AIVO_MAX_OUTPUT_TOKENS` |
| No public runtime | Loopback bind enforced; the pod's only door is the authenticated Aivo ingress (`ml/runtime/ingress.py`: `/invoke`, `/healthz`, `/ping`; k8s: `127.0.0.1:8080` behind the mTLS runtime-proxy on :9090, whose allowlist is `/invoke,/healthz`; RunPod: `0.0.0.0:9090` with the token header / mTLS); the raw `/v1/*` routes are refused by the proxy at start (`raw-runtime-path-allowed`); CI refuses a Service on :8000 |
| No outbound network after init | `AIVO_RUNTIME_EGRESS_DISABLED=1` + default-deny NetworkPolicy with **no** internet egress rule |
| No raw learner content in logs | `--no-enable-log-requests` (vLLM removed `--disable-log-requests`; `--enable-log-requests` is a forbidden arg); adapter never echoes the prompt |
| API key is not the sole control | `API_KEY_IS_SOLE_CONTROL = False`; layered with mTLS/proxy + NetworkPolicy + loopback |

## 3. Production authentication (`workload_identity.py`)

Every privileged gateway route is bound to a workload-identity scope (audience): `invoke`, `binding.register`, `promote`, `rollback`, `kill-switch`, `campaign.run`, `program.govern`, `read`. Callers present short-lived, audience-bound, asymmetrically signed assertions (Kubernetes projected service-account JWTs; CI OIDC for the release pipeline; SPIFFE JWT-SVIDs where a mesh exists) verified against a JWKS-backed trust document with issuer/audience/subject/exp/nbf/skew, replay (single-use scopes, consumed in the registry table `model_serving_consumed_jti` on EVERY replica until exp + skew), revocation and rate-limited key rotation. The runtime kill switch (`POST /internal/kill-switch`) is registry-backed (`model_serving_kill_switch`) and stops every replica within 2 s; the env lever `AIVO_MODEL_KILL_SWITCH` remains the durable override. `MODEL_SERVING_AUTH_MODE=static` is LOCAL/TEST ONLY — refused at boot in production (`PROD-AUTH-STATIC`) and per request; `dual` is a timed window (`MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`, <= 30 days; anonymous reads end with it); `identity` is the production posture; production identity/dual also requires the registry (`PROD-AUTH-SHARED-STATE`). Unsigned headers (`X-Forwarded-*`, `X-Service-Identity`) are never trusted. Bearer material is never logged. `internal_context.py` (tenant boundary, learner scope, task — the call context) is a separate, complementary assertion. See `PRODUCTION_AUTH_MIGRATION.md`.

Re-verified 2026-09-02 (orchestrator, CC-05 follow-up): `services/model-serving-svc/src/model_serving_svc/workload_identity.py` is wired into every privileged route; `tests/test_workload_identity.py`, `tests/test_auth_negative_suite.py`, `tests/test_shared_state_ddl.py` and `tests/test_shared_state_db.py` run in CI's model-program-integration job against the migrated schema.

## 4. Multimodal media (`media_refs.py`)

Custom media UUIDs are omitted unless caching needs them; when used they
are cryptographically random uuid4s. Filenames, learner/tenant ids,
sequential values and digests of identifiers are refused. Media URLs must
be Aivo-controlled signed object-storage URLs, owned by the requesting
tenant, expiring within 5 minutes; local paths and foreign hosts are
refused outright.

## 5. Adversarial test coverage (all passing)

forged tenant context · replayed service assertion · cross-tenant prompt
cache (distinct derived salts) · colliding media UUID · unauthorized
learner access (scope claim) · missing tenant context · expired assertion ·
direct runtime request (loopback + NetworkPolicy + CI gate) · raw
`/invocations` path (proxy allowlist) · dynamic adapter load attempt ·
hosted-provider egress attempt (code + network halves).

## 6. Request and cost controls (`request_controls.py`)

Per tenant/user: requests/minute, concurrent generations, input/output
tokens, context size, image count and dimensions, tool-call count, retry
budget, session duration, monthly GPU budget. Plus bounded queues,
cancellation, timeout propagation, circuit breakers, backpressure, load
shedding, duplicate detection, runaway-agent-loop protection and worker
caps. **Non-idempotent model calls are never blindly retried**: a retry
without an idempotency key is refused.

### 6.1 Gateway admission bounds (CC-10 — `admission.py`, `request_controls.py`, `routes/invoke.py`)

Every bound is measured server-side on the parsed body the gateway forwards
(`admission.measure_body` walks the same object `bounded_forward_body`
sends) and is enforced in `POST /v1/{modelId}/invoke` and
`/v1/{modelId}/shadow-invoke` BEFORE the registry is consulted and BEFORE any
runtime call — overload is refused at the gateway and never becomes GPU
memory. The defaults below are the code defaults
(`request_controls.TenantLimits`, `admission.DEFAULT_*`). Every
`AIVO_GATEWAY_*` override is validated once, when the process gate is built
(`admission.gate()` → `GatewayAdmission.from_env()` →
`request_controls.limits_from_env`): a non-numeric, non-positive or
above-ceiling value, a queue wait longer than the total deadline, or an
output cap above the context limit raises `GatewayMisconfigured`, and the
gateway answers 503 `gateway-bounds-misconfigured` rather than serve
unbounded. Ceilings (`request_controls.LIMIT_CEILINGS`) exist so a
misconfigured deployment cannot switch the gateway to "unbounded" by setting
a huge number.

| bound | mechanism | default | env (validation) |
|---|---|---|---|
| request bytes | `Content-Length` refused before any read; an undeclared/chunked body is cut at the cap while streaming (`read_bounded_body`) | 1 048 576 (1 MiB) | `AIVO_GATEWAY_MAX_REQUEST_BYTES` (ceiling 64 MiB) |
| JSON nesting depth | byte pre-scan (`json_nesting_depth`) before `json.loads` | 32 | `AIVO_GATEWAY_MAX_JSON_DEPTH` (ceiling 256) |
| prompt tokens | the provable token bound of §6.2 (`token_bound`) | 8192 | `AIVO_GATEWAY_MAX_PROMPT_TOKENS` (ceiling 1 000 000) |
| output tokens | every alias in `OUTPUT_TOKEN_KEYS` validated (integer ≥ 1, ≤ cap), also inside `options` / `parameters` / `generationConfig` / `generation_config`; a request without a cap gets `maxNewTokens` injected at the cap | 1024 | `AIVO_GATEWAY_MAX_OUTPUT_TOKENS` (ceiling 65 536; must not exceed the context limit) |
| context tokens | prompt bound + schema bytes + requested output | 16384 | `AIVO_GATEWAY_MAX_CONTEXT_TOKENS` (ceiling 2 000 000) |
| media count | items under the body's own media keys (`MEDIA_KEYS`) | 4 | `AIVO_GATEWAY_MAX_MEDIA_COUNT` (> 0) |
| media bytes — whole request / per item | inline data under `INLINE_DATA_KEYS` measured as decoded bytes (base64 estimate); declared sizes honoured only upwards; a `data:` URL anywhere else is sized as media too | 8 MiB / 4 MiB | `AIVO_GATEWAY_MAX_MEDIA_BYTES` (ceiling 256 MiB) / `AIVO_GATEWAY_MAX_MEDIA_ITEM_BYTES` (ceiling 64 MiB) |
| structured-output schema — depth / serialized bytes / keys | subtree under the body's own `SCHEMA_KEYS`; at most `MAX_SCHEMA_REFS` = 64 `$ref`, every `$ref` local (`#…`, else `schema-ref-not-local`) | 8 / 32 KiB / 256 | `AIVO_GATEWAY_MAX_SCHEMA_DEPTH` (ceiling 64) / `AIVO_GATEWAY_MAX_SCHEMA_BYTES` (ceiling 1 MiB) / `AIVO_GATEWAY_MAX_SCHEMA_KEYS` (ceiling 10 000) |
| tool calls | list length under `tools` / `toolCalls` / `tool_calls` / `functions` | 8 | `AIVO_GATEWAY_MAX_TOOL_CALLS` (> 0) |
| per-boundary rate / concurrency | `AdmissionController` + `BoundedSlots` keyed by the AUTHENTICATED workload subject (`boundary_key(principal.subject)`, digested) — never a body `tenantId` | 120 / min, 8 | `AIVO_GATEWAY_TENANT_REQUESTS_PER_MINUTE`, `AIVO_GATEWAY_TENANT_CONCURRENCY` (> 0) |
| tracked boundaries | both per-boundary tables are bounded; idle boundaries are evicted; when every tracked boundary is active the newcomer is shed (`boundary-table-saturated`) | 10 000 | `AIVO_GATEWAY_MAX_TRACKED_BOUNDARIES` (≥ 1) |
| global concurrency / queue depth / queue wait | one global `BoundedSlots`; waiters capped by depth (shed at once when full); each wait bounded in time | 64 / 64 / 2 s | `AIVO_GATEWAY_GLOBAL_CONCURRENCY` (≥ 1) / `AIVO_GATEWAY_MAX_QUEUE_DEPTH` (≥ 0) / `AIVO_GATEWAY_MAX_QUEUE_WAIT_SECONDS` (ceiling 120; ≤ total deadline) |
| total deadline | queue wait + registry + runtime call under one clock (`run_bounded`); the runtime task is cancelled and awaited before the slot is released | 30 s | `AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS` (ceiling 600) |
| client disconnect | `request.is_disconnected()` polled every 50 ms (`DISCONNECT_POLL_SECONDS`) during the runtime call → task cancelled, 499, slots released | — | — |

`TenantLimits` fields without an env override keep their code defaults:
`max_image_pixels` 4096 × 4096, `max_retries` 2, `max_session_seconds`
3600, `monthly_gpu_budget_usd` 500.0, runaway-loop detection at 5 identical
(boundary, task, prompt-digest) repeats within 60 s.

Responses: 413 / 422 `request_rejected` when the request itself is out of
bounds; 429 for a boundary's rate or concurrency; 503 for global overload,
a full queue, an open breaker or a saturated boundary table — 429 and 503
carry `Retry-After`; 504 `deadline-exceeded`; 499 when the client went away.
Only RUNTIME failures feed the circuit breaker — an admission refusal never
does. Shed counters use the closed `request_controls.SHED_REASONS`
vocabulary (truncated at the first `:`, never the detail text) and pass
`observability.assert_safe_labels`; no prompt content is logged anywhere.

### 6.2 Token-bound semantics (why the prompt bound is a byte count)

- `admission.token_bound` is the UTF-8 byte count of EVERY string the
  runtime adapter could read as text: values, dict keys, non-string
  scalars, text inside media items (captions, alt text, URLs) and any
  `data:` URL outside the body's own media keys. The runtime adapter
  (`ml/runtime/adapter.py build_runtime_payload`) reads `prompt` and
  `messages[].content` as text whatever it looks like, so a URL-shaped
  prompt is bounded like any other prompt — and, being sized as media as
  well, must satisfy BOTH bounds.
- Media and schema subtrees are recognised on the BODY's own keys only
  (`body["images"]`, `body["responseSchema"]`, … — what the adapter reads).
  The same key names nested inside `messages` are forwarded as text and
  count as prompt bytes.
- No byte-level tokenizer in use (the repo's `aivo_ml.tokenizer.bpe`,
  cl100k_base, Llama-3/Qwen, byte-fallback SentencePiece) emits more than
  one token per byte, so `tokens ≤ bound` holds for every input and there
  is no estimator to game. Sizing: measured on cl100k_base, English prose
  costs ≈ 5.6 bound-tokens per real token, so the default 8192 admits
  ≈ 1 450 words of prose; adversarial ASCII reaches exactly 1.00 (see
  `evidence/cc-10/verification-gateway-scorecard.md` §2 and
  `tests/test_gateway_bounds.py::CL100K_CORPUS`).

### 6.3 Scorecard promotion authority and `model_scorecards.verification_state` (CC-10, migration 0249)

There is exactly ONE promotion authority: binding registration in
model-serving-svc (`routes/deployments.py` → `scorecard_authority.py`,
`PROMOTION_AUTHORITY = "model-serving-svc:binding-registration"`). A
canary/production registration must carry `scorecardDocument`; the authority
verifies it against the binding (exact `artifactDigest`), the SIGNED
training receipt, the frozen evaluation suite (through the campaign gate's
own `aivo_ml.evals.qualification_blockers`), every manifest the ref names,
and the scorecard the artifact's campaign was QUALIFIED on — digest-identical
or refused — then writes the verified record to `model_scorecards` in the
same transaction.

`model_scorecards.verification_state` (NOT NULL, CHECK-constrained):

| value | meaning | who writes it |
|---|---|---|
| `verified` | written by the authority; `data_origin` and every pin (`scorecard_id`, `scorecard_digest`, `artifact_digest`, `dataset_manifest_digests`, `eval_suite_version`, `eval_suite_digest`, `receipt_digest`, `code_sha`, `runtime_image_digest`, `verified_at`, `verified_by`) present — enforced by `model_scorecards_verified_pins_ck` through the shared predicate `model_scorecard_pins_complete(...)` | `scorecard_authority.record_verified_scorecard` only |
| `unverified_legacy` | the column default; every row that predates the authority was backfilled to it — visible, named, never a licence | nobody on purpose (the default) |

`model_scorecards_traffic_verified_real_ck` refuses every NEW canary/
production `passed` row that is not `verified` on `real` data (added NOT
VALID so legacy rows survive as `unverified_legacy`; validated when history
allows). **Every reader that gates a decision on this table must require
`verification_state = 'verified' AND data_origin = 'real'`** — `passed` alone
proves nothing:

- `routes/invoke.py`, `routes/readiness.py`, rollback in
  `routes/deployments.py` — `TRAFFIC_BINDING_SQL` + `traffic_binding_issues`
  (`scorecard-not-in-ledger`, `scorecard-unverified-legacy`,
  `scorecard-state-unknown`, `scorecard-ledger-origin-not-real`,
  `scorecard-artifact-digest-drift`, `scorecard-identity-drift`,
  `scorecard-receipt-digest-drift`, `scorecard-not-passed`,
  `binding-receipt-unverified`, `scorecard-origin-not-real|unknown`); an
  unprovisioned ledger is `scorecard-ledger-unavailable` (fail closed). The
  one lane exception: on the C11 internal-eval lane (synthetic only), a
  `shadow` binding with a verified but failed ledger row is not refused
  `scorecard-not-passed`, so the ceiling's lift re-measure can run.
- mastery-svc `services/dkt.py verify_scorecard` (stage-agnostic — the
  traffic CHECK does not cover it, the predicate in the SQL does) and
  recommendation-svc `services/monitor-agent.ts agentScorecardPassed`
  (production, passed, verified, real).
- Drizzle: `packages/db/src/schema/main-brain.ts modelScorecards` carries the
  0249 columns (`verificationState`, `dataOrigin`, the pins);
  `MODEL_SCORECARD_VERIFICATION_STATES` / `MODEL_SCORECARD_DATA_ORIGINS`
  mirror the CHECK vocabularies.

Serving-binding selection (F7): when several active traffic bindings exist,
invoke and readiness both take the most recently activated one and, at the
same instant, production before canary — one shared clause
(`scorecard_authority.TRAFFIC_BINDING_ORDER_SQL`), so the console can never
name a different binding than the gateway serves.

Rollback of 0249: `pnpm --filter @aivo/db run db:migrate:down` (one step);
export `SELECT * FROM model_scorecards WHERE verification_state = 'verified'`
first — the pins are lost with the columns, and the restore path is
re-registering the bindings with their scorecard documents.

## 7. Observability privacy (`observability.py`)

No prompt/output/IEP/image/voice payloads in traces
(`safe_span_attributes` strips them). No raw tenant, learner, email or
school identifiers as metric labels — labels come from a closed
low-cardinality vocabulary and `assert_safe_labels` refuses anything else.

## 8. Incident response

1. **Suspected cross-tenant leak** — trip the kill switch
   (`AIVO_MODEL_KILL_SWITCH=<model>`), roll back the canary (automatic on
   the `cross_tenant_violation` trigger), preserve `aivo_cross_tenant_denials_total`
   and the shadow comparison records (digests only), then rotate
   `AIVO_CACHE_SALT_SECRET` (invalidates every cache namespace).
2. **Suspected credential exposure** — rotate the named secret, redeploy
   (digests unchanged), and confirm no receipt or evidence file contains
   key-shaped material (receipts refuse to write when they do).
3. **Runtime reachable publicly** — treat as P0: verify the Service has no
   :8000 target, the NetworkPolicy default-deny is applied, and the
   manifest gate (`pnpm audit:model-serving-manifests`) passes.

## 9. Network policy — the applied set, per deploy path (CC-09)

The network half of "no hosted-provider egress" is only real when the real
deploy mechanism applies it. The mechanisms, from the workflows themselves
(`docs/aivo-model-program/evidence/cc-09/deploy-mechanism.json`):

| Path | Mechanism | Manifest set | NetworkPolicy source |
|---|---|---|---|
| Inference plane (replicas, cache synchronizer) | `kustomize build infra/k8s/overlays/model-serving/<env> \| kubectl apply --server-side -f -` (operator; no workflow applies it yet — HOLD) | base `infra/k8s/model-serving/kustomization.yaml` = `inference-replicas.yaml` + `model-cache.yaml` + `networkpolicy.yaml` | `infra/k8s/model-serving/networkpolicy.yaml` — `default-deny-all` (Ingress+Egress, empty selector), `aivo-ali-inference-ingress`, `aivo-ali-inference-egress`, `aivo-model-cache-sync-egress` |
| Gateway `model-serving-svc` | Helm via `scripts/deploy/deploy-from-manifest.sh` (`helm upgrade --install <name> infra/helm/aivo-service -f values-<env>.yaml -f values-<env>-<name>.yaml`) once the service is a `ci/components.json` component (HOLD: it is not yet) | chart `infra/helm/aivo-service` | `templates/networkpolicy.yaml` rendered from `values-<env>-model-serving-svc.yaml` (`networkPolicy.enabled: true`, `forbidIpBlockEgress: true`) |
| RunPod replicas (hypothesis) | `infra/runpod/scripts/deploy.py` (BLOCKED_REAL_ENV) | `infra/runpod/deployments/*.json` | no Kubernetes NetworkPolicy exists on RunPod: `ports: []` (no public port), `AIVO_RUNTIME_EGRESS_DISABLED=1`, read-only cache — asserted by `check-model-serving-manifests.mjs` (`RUNPOD-POSTURE`) |
| `infra/k8s/overlays/hetzner` | **none** — legacy, unbuildable (its base has no kustomization; patches target Deployments that no longer exist); no workflow uses it. `k8s-validate.sh` fails if a workflow starts to. | — | — |
| `infra/k8s/base/model-serving-networkpolicy.yaml` | **removed** — it was applied by nothing and named the wrong namespace (`aivo-prod` for the plane), the wrong pod labels (`app: model-serving-svc`, `app.aivo.dev/role: model-runtime`) and the raw port 8000 | — | — |

**Posture** (asserted on the RENDERED sets by `scripts/ci/check-network-policy-render.mjs`):

* Plane: default-deny both directions; replica ingress ONLY from the gateway
  (namespace `aivo-prod` / `aivo-staging`, label
  `app.kubernetes.io/name=model-serving-svc`) and Prometheus
  (`aivo-monitoring`, `app.kubernetes.io/name=prometheus` — pinned per
  overlay) on TCP 9090 — never 8000; replica egress ONLY to CoreDNS
  (`kube-system`, `k8s-app=kube-dns`, 53) and the OTel collector
  (`monitoring`, `app.kubernetes.io/name=otel-collector`, 4317); synchronizer
  egress ONLY to CoreDNS and MinIO (`minio`, `app=minio`, 9000). **No ipBlock
  anywhere.**
* Gateway: ingress ONLY from the **closed caller set** — `ai-svc`
  (`AIVO_MODEL_GATEWAY_URL`, `services/ai-svc/.../self_hosted_route.py`),
  `web-platform-admin` (`MODEL_SERVING_SVC_URL`,
  `apps/platform-admin/src/lib/platform-api/service-registry.ts`; kustomize-
  deployed into the same namespace), and `training-campaign-runner` Jobs from
  namespace `aivo-ml` (`AIVO_MODEL_PROGRAM_URL`, `ml/src/aivo_ml/campaign.py`,
  template `infra/k8s/training-campaign-job.yaml`) — plus Prometheus
  (`networkPolicy.metricsScrape`, namespace `aivo-monitoring`), all on 3000.
  The set is `GATEWAY_CALLERS` in `check-network-policy-render.mjs`; the
  gate fails on a missing OR an extra caller and checks every caller peer
  against the caller's REAL rendered pods (`NETPOL-CALLER-MISMATCH`: Helm
  `values-<env>-ai-svc.yaml`, kustomize `infra/k8s/web/platform-admin/overlays/
  <env>`, the Job template). Egress ONLY to CoreDNS, the CNPG database pods
  (`cnpg.io/cluster=aivo-<env>-pg`, 5432), the replicas' proxy port in the
  plane namespace, the OTel collector and `identity-svc` (the in-cluster
  issuer). **No ipBlock**; the chart refuses to render one
  (`forbidIpBlockEgress`).
* Synchronizer workload ↔ policy: the CronJob's `--endpoint-url` /
  `--bucket` come from ConfigMap `aivo-model-object-store`
  (`http://minio.minio.svc.cluster.local:9000`, bucket
  `aivo-model-artifacts` — terraform `s3_endpoint_url`,
  `object-storage-policy.json`). Without an explicit endpoint boto3 defaults
  to the public AWS S3 endpoint, which the policy denies. The gate resolves
  the `$(VAR)`s through the rendered ConfigMap and refuses a host outside
  `<svc>.<ns>.svc(.cluster.local)` in the allowed namespace or a port the
  policy does not open (`NETPOL-SYNC-ENDPOINT-MISMATCH`), and requires the
  live cache-sync probe to list the same `host:port`. **An external object
  store therefore needs BOTH a new endpoint value AND a reviewed ipBlock
  overlay patch — which this plane refuses (`NETPOL-IPBLOCK`).**
* Both paths are cross-checked against each other: the plane's "from gateway"
  peer must equal the Helm-rendered gateway labels/namespace, and the gateway's
  "to runtime" peer must equal the kustomize-rendered replica labels/namespace.
* Every rendered pod: runAsNonRoot, read-only root fs, no privilege escalation,
  drop ALL, seccomp RuntimeDefault, no host namespaces / hostPort, resources,
  digest-pinned image, no SA token (plane), no NodePort/LoadBalancer/Ingress.

**Namespace facts** (verify on the cluster before enabling:
`kubectl get ns --show-labels`, `kubectl -n aivo-monitoring get pods --show-labels`,
`kubectl -n monitoring get pods --show-labels`):

| namespace | hosts | in-repo evidence | how the gate holds it |
|---|---|---|---|
| `kube-system` | CoreDNS `k8s-app=kube-dns` | k3s default | fixed selector |
| `aivo-monitoring` | the Prometheus operator stack (scraper; pods `app.kubernetes.io/name=prometheus`, kube-prometheus-stack) | **every** `PrometheusRule` in `infra/prometheus/*.yaml` is addressed to it (incl. `model-plane-egress-alerts.yaml`); `infra/rollouts/analysis-templates.yaml` queries `prometheus-operated.aivo-monitoring.svc.cluster.local:9090` | `resolvePrometheusNamespace()` reads the PrometheusRule namespace (fails closed on none/conflict); every prometheus scrape peer — plane overlay patch on `aivo-ali-inference-ingress` rule 1, Helm `networkPolicy.metricsScrape.namespace` — must equal it (`NETPOL-MONITORING-NAMESPACE-MISMATCH`) |
| `monitoring` | `otel-collector` **only** | `OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector.monitoring:4317` in `values-staging.yaml` / `values-production.yaml` | `resolveOtelEndpoint(env)` parses that host; every otel-collector peer (namespace AND port) must equal it (same rule) |
| `minio` | official MinIO chart, `app=minio` | `infra/terraform/modules/minio-server` | fixed selector + synchronizer endpoint contract |
| `aivo-ml` | training-runner Jobs | `infra/k8s/training-campaign-job.yaml` | caller cross-check |

**In-repo discrepancy, recorded rather than assumed away:** the scraper and
the collector live in *different* namespaces in this repository
(`aivo-monitoring` vs `monitoring`). An earlier revision of these policies
named `monitoring` for the scrape peer; on a cluster laid out as the repo
says, that would have dropped every scrape of the replicas' `:9090` (fail
closed but invisible) and the alert rules built on those series would never
fire. The namespaces are now read from the repo facts above, never typed in
twice. What remains BLOCKED_REAL_ENV is the **label** of the scraper pods on
the live install (`app.kubernetes.io/name=prometheus` is the
kube-prometheus-stack default) and the namespace labels themselves. A label
or namespace drift fails closed (traffic dropped), never open.

**Gateway caller HOLDs (facts, not assumptions):**

* `web-platform-admin` is admitted, but no manifest delivers
  `MODEL_SERVING_SVC_URL` to it yet (`infra/k8s/web/platform-admin/**` and
  `infra/k8s/web/base/svc-urls-configmap.yaml` carry no such key) — the
  console shows its honest "not configured" state until the key is added.
  (The `ci/components.json` component for `model-serving-svc` now exists — a
  python-service with a Helm deploy path; the `MODEL_SERVING_SVC_URL` wiring to
  the admin console is the part that is still absent.)
* `infra/k8s/training-campaign-job.yaml` points `AIVO_MODEL_PROGRAM_URL` at
  `http://model-serving-svc.aivo.svc.cluster.local/api/model-serving` — no
  namespace `aivo` exists (environments are `aivo-staging`/`aivo-prod`) and
  the Service listens on 3000, not 80. The policy admits the runner's real
  label/namespace; the URL must be corrected in that template (owner of the
  training-job manifest) before a Job can complete a claim.
* An OUT-of-cluster runner (`aivo-ml-campaign` on a RunPod training pod)
  has **no path** to the gateway by design: the gateway is not published
  through any Ingress (`SEC-PUBLIC-SERVICE`), so it needs a reviewed,
  authenticated ingress route that does not exist yet (HOLD). For a one-off
  operator run, `kubectl -n <ns> port-forward svc/model-serving-svc 3000`
  reaches the pod through the API server / kubelet and is NOT subject to
  NetworkPolicy — acceptable for an operator, never as the runner's
  production path.

**k3s enforcement note.** k3s enforces `networking.k8s.io/v1` NetworkPolicy
with its embedded kube-router policy controller (flannel CNI) — enforcement,
but **no per-drop metric**. The alerts in
`infra/prometheus/model-plane-egress-alerts.yaml` that rely on Hubble
(`hubble_drop_total`, `hubble_flows_processed_total`) need Cilium with
`--hubble-metrics="drop:sourceContext=pod;destinationContext=identity,flow:sourceContext=pod;destinationContext=identity"`;
on kube-router, ship the iptables LOG target to Loki and alert there. The
policy-presence alerts (kube-state-metrics `kube_networkpolicy_created`) work
on either CNI. The application-half alert
(`ModelServingHostedProviderEgressDenied` on `aivo_egress_denials_total`) is
**HOLD, not BLOCKED_REAL_ENV**: model-serving-svc declares the family in
`observability.py` `METRIC_FAMILIES` but nothing increments it and the service
serves no `/metrics` — a locally provable code fact. Owner action
(model-serving-svc): increment `aivo_egress_denials_total{model_id,outcome}` in
the `check_egress` deny paths of `routes/invoke.py` (invoke + shadow) and serve
`/metrics` registered from `METRIC_FAMILIES`. Until then
`ModelServingEgressDenialMetricAbsent` fires by construction once the gateway
has replicas — that is the intended signal, resolved by shipping the exporter,
never by silencing the rule.

**Live allow/deny test** (BLOCKED_REAL_ENV in this repository; run per
environment and record the job logs under `evidence/cc-09/`):

```bash
NS=aivo-model-serving-staging            # or aivo-model-serving
# F02 deployable gate FIRST (must exit 0): refuses the repo's HOLD
# placeholders — all-zero image/binding digests, PLACEHOLDER deploymentIds
# (BINDING-PLACEHOLDER-HELD). The default audit lane tolerates them on
# purpose (the HOLD is deliberate); the APPLY path never does.
node scripts/ci/check-model-serving-manifests.mjs --deployable
kustomize build infra/k8s/overlays/model-serving/staging | kubectl apply --server-side -f -
# the conformance Job has its own pre-apply gate (P10 hold register; must exit 0)
node scripts/ci/check-deployable-hold-markers.mjs --deployable netpol-conformance
kubectl -n "$NS" delete -f infra/k8s/model-serving/conformance/netpol-conformance-job.yaml --ignore-not-found
kubectl -n "$NS" apply  -f infra/k8s/model-serving/conformance/netpol-conformance-job.yaml
for j in runtime-egress cache-sync default-deny; do
  kubectl -n "$NS" wait --for=condition=complete --timeout=180s job/netpol-conformance-$j
  kubectl -n "$NS" logs job/netpol-conformance-$j
done
helm test model-serving-svc -n aivo-staging --logs   # gateway side: ai-svc-labelled probe → allowed ingress + denied egress

# web-platform-admin: probe from the REAL pod (its Service selects on the name
# label alone, so a labelled test pod would become a Service endpoint). The
# image is Next.js — node is available; connect = open / ECONNREFUSED = path
# open (nothing listening) / timeout = policy DROP.
kubectl -n aivo-staging exec deploy/web-platform-admin -- node -e '
  const net=require("net");const [h,p]=process.argv[1].split(":");const s=net.connect(+p,h);
  s.setTimeout(4000);s.on("connect",()=>{console.log("open");process.exit(0)});
  s.on("error",e=>{console.log(e.code);process.exit(e.code==="ECONNREFUSED"?0:1)});
  s.on("timeout",()=>{console.log("timeout");process.exit(1)})' model-serving-svc:3000

# training-campaign-runner: a one-off probe pod in aivo-ml carrying the runner
# label (no Service selects it), running the SAME probe.py as the plane jobs.
kubectl -n aivo-ml create configmap netpol-conformance-probe \
  --from-literal=probe.py="$(yq '.data["probe.py"]' infra/k8s/model-serving/conformance/netpol-conformance-job.yaml)"
kubectl -n aivo-ml run netpol-probe-training-runner --restart=Never --rm -i \
  --labels=app.kubernetes.io/name=training-campaign-runner \
  --image=ghcr.io/artpromedia/aivo-ml-runner@<digest> \
  --env=AIVO_NETPOL_EXPECT_ALLOWED=model-serving-svc.aivo-staging.svc.cluster.local:3000 \
  --env=AIVO_NETPOL_EXPECT_DENIED=api.openai.com:443 \
  --overrides='{"spec":{"volumes":[{"name":"p","configMap":{"name":"netpol-conformance-probe"}}],"containers":[{"name":"probe","image":"ghcr.io/artpromedia/aivo-ml-runner@<digest>","command":["python3","/opt/aivo/conformance/probe.py"],"volumeMounts":[{"name":"p","mountPath":"/opt/aivo/conformance","readOnly":true}]}]}}'
```

Verdicts: connect **timeout** = policy DROP (denied); **open/refused** = path
allowed; **unresolvable** = inconclusive → FAIL. A failed job is a FAIL of the
gate. Never record PASS for a run that did not happen.

**Egress monitoring:** dashboard `infra/grafana/model-plane-egress.json`
(uid `aivo-model-plane-egress`); alerts `ModelServingHostedProviderEgressDenied`,
`ModelServingEgressDenialMetricAbsent`, `ModelPlaneNetworkPolicyDrop`,
`ModelGatewayNetworkPolicyDrop`, `ModelPlaneUnexpectedWorldEgress`,
`ModelPlaneDefaultDenyPolicyMissing`, `ModelGatewayNetworkPolicyMissing`,
`ModelPlaneConformanceJobFailed` (`infra/prometheus/model-plane-egress-alerts.yaml`).

## 10. Binding invariants at the database (migration 0248)

`model_deployment_bindings` now refuses, on INSERT, UPDATE and DELETE, every
write the contract refuses: stage enum, model family, sha256 artifact digest,
`model-serving-svc:/v1/…` gateway route (never a runtime address), a
closed-key scorecard describing the same model/version, `dataOrigin` enum,
and at canary/production a **real**-data scorecard + a rollback target that
**exists, is the same model and is verified** + `receipt_status = verified`.
The rollback-target rule is enforced from **both sides**: the referencing row
(trigger `model_binding_rollback_target_guard` — on INSERT, on re-activation
and on any change of the fields involved) and the referenced **target** row
(trigger `model_binding_rollback_target_referenced_guard` — a row that is some
binding's rollback target cannot be deleted, renamed, moved to another model
or downgraded from verified), with the self-referential foreign key
`model_deployment_bindings_rollback_target_fk` (`ON DELETE/UPDATE RESTRICT`)
as the declarative second line. A direct write can therefore not invalidate
an active production binding by touching *another* row.
Migration `0277_model_binding_placeholder_refusal` (F02) adds the HOLD-marker
refusals with the same preflight/quarantine posture as 0248: the all-zero
artifact digest (`…_artifact_digest_not_placeholder_ck`) and a
`PLACEHOLDER`-carrying deployment id (`…_deployment_id_not_placeholder_ck`)
are unrepresentable — a placeholder-pinned row can no longer be parked in the
registry by direct SQL, and an unexplained legacy one fails the migration
loudly (explain it in `model_binding_invariant_exceptions` to quarantine).
The ONE corpus every layer is tested against is
`packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json`
(TS: `src/binding-invariants.test.ts`; Python + JSON Schema:
`services/model-serving-svc/tests/test_binding_invariants_parity.py`; DB:
`packages/db/src/__tests__/binding-invariants.db.test.ts`).

**Legacy preflight (fail closed).** If any existing row violates an
invariant and is not explained, the migration raises
`0248_model_binding_invariants: N unexplained legacy row(s) …` and rolls
back entirely. Operator flow:

```sql
-- 1. create the ledger by hand (identical DDL to the migration; idempotent)
CREATE TABLE IF NOT EXISTS model_binding_invariant_exceptions (
  deployment_id text PRIMARY KEY NOT NULL, reason text NOT NULL, recorded_by text NOT NULL,
  ticket text, recorded_at timestamp DEFAULT now() NOT NULL, quarantined_at timestamp,
  CONSTRAINT model_binding_invariant_exceptions_reason_ck CHECK (length(btrim(reason)) >= 20),
  CONSTRAINT model_binding_invariant_exceptions_recorded_by_ck CHECK (length(btrim(recorded_by)) >= 3));
-- 2. explain each row named in the error (reason >= 20 chars), or correct the row
INSERT INTO model_binding_invariant_exceptions (deployment_id, reason, recorded_by, ticket)
VALUES ('<deployment_id>', '<why this row exists and why it may not serve>', '<operator>', '<ticket>');
-- 3. re-run: pnpm --filter @aivo/db run db:migrate
```

Explained rows are **quarantined** (`active = false`, `quarantined_at`
stamped) and can never be re-activated — every UPDATE re-checks the
constraints and activation re-runs the rollback-target check (a parked row
whose target vanished stays parked). A constraint an explained row still
violates stays `NOT VALID` (visible in `pg_constraint.convalidated`) and still
refuses every new write; for the rollback-target FK that includes every
delete/rename of a referenced target. Re-running the migration is a no-op
(only still-active explained rows are quarantined).
Rollback: `pnpm --filter @aivo/db run db:migrate:down` (drops the guards,
keeps the ledger and the quarantine as audit facts).

## 10a. Supervised startup, two-phase readiness and the served-path probes (C08/C09)

The canonical inference image's CMD is `python3 -m supervisor --release-target
/etc/aivo/release-target.json` (`ml/runtime/supervisor.py`). Every input comes
from the C01-rendered `aivo.release-target/1` document; the environment may
only supply the secret VALUES it names (`endpoint.authRef`). Order, each step
fail-closed before anything else starts: static preflight (exit 3) → verified,
sealed cache (exit 4) → vLLM on `127.0.0.1:8000` under a startup deadline
(exit 5) → the authenticated ingress → live verification → supervision (child
death exit 7; SIGTERM drains then exit 0; a fresh pid file refuses a repeated
start, exit 6).

The startup gate now has two phases (`startup_validation.py --phase`):

| Phase | Steps | Runs where | Needs |
|---|---|---|---|
| `static` | 0–6, 13, 15 (binding pins, container identity, snapshot / adapter / weights bytes, offline load, tokenizer, dynamic-LoRA posture, bundle) | k8s init container (`--phase=static --report-file=/var/run/aivo/startup-static.json`); the supervisor before any child | the cache, the signed approval document; **no server** |
| `live` | 7–12, 14, 16 (the five smoke probes, no hosted egress, raw public access blocked, the signed receipt) | inside the `aivo-ingress` container (`--live-verify`, merges `--static-report`); the supervisor's ingress child | the running engine + the ingress listener |

A step the phase did not attempt is recorded as **`deferred`** — a fifth
result value, never a pass; a report with a deferred step is not ready. The
live probes are real (`ml/runtime/smoke.py`): synthetic inputs
(`smoke_inputs.json`) through the ingress `/invoke` on loopback with reply
checks (schema parses, hint does not leak the answer, tool call bounded,
multimodal answers an inline image), a real TCP connect attempt to
`api.openai.com:443` / `api.anthropic.com:443` / a canary that must be
refused, and a kernel-table check that 8000 listens on loopback only plus an
unauthenticated request that must be refused. Nothing substitutes a passing
callback. `/healthz` (200 only when ready) carries `readiness{static,live,ready}`
and `checks[]` with the failing step's detail; `/ping` is liveness only.

## 11. Weight supply chain at Pod startup (CC-10)

A replica may open a weight set only after `ml/runtime/startup_validation.py`
step 6 (`safetensors`) passes the full streaming validation in
`ml/src/aivo_ml/acquisition/weights_validation.py` — and step 2
(`model_snapshot_hashes`) has re-verified every byte against the acquisition
manifest **and** the manifest against its pinned digest. Both steps FAIL (not
"blocked") on any of the following; readiness is withheld and the deployment
receipt records the blockers.

| Control | Enforcement (issue code) |
|---|---|
| Accepted file set is closed | `unexpected-file:<name>` — exactly one unsharded `model.safetensors`/`consolidated.safetensors` OR `<stem>-NNNNN-of-NNNNN.safetensors` shards + `<stem>.safetensors.index.json`; `config.json` (required), `generation_config.json`, `params.json`; tokenizer allowlist (`tokenizer.json`, `tokenizer_config.json`, `special_tokens_map.json`, `tokenizer.model`, `vocab.json`, `vocab.txt`, `merges.txt`, `added_tokens.json`, `chat_template.json`, `tekken.json`); `LICENSE*`/`NOTICE*`/`README*`/`*.md`; the two cache sidecars. Pickles (`*.bin`/`*.pt`/`*.pth`/`*.ckpt`), archives, `*.py`/`*.so`, `chat_template.jinja`, `adapter_*` and nested directories are refused even when the acquisition manifest lists them. |
| Extra files | `unmanifested-file:<name>` (cache verifier) and `unexpected-file:<name>` (runtime set) — both fire for a planted file. |
| Path safety | `symlink-refused`, `hard-link-refused`, `special-file-refused`, `nested-directory-refused`, `unsafe-path` (absolute, `..`, backslash, NUL); the index's `weight_map` may only name accepted top-level shard files (`weight-index-unsafe-shard`). |
| Size / count limits | `file-too-large`, `total-too-large`, `too-many-files` (acquisition policy: 25 GiB / 64 GiB / 512); `too-many-shards` (128); `safetensors-too-many-tensors` (8192 per file), `too-many-tensors-total` (65536); `safetensors-header-too-large` (32 MiB, checked BEFORE the header is parsed); tensor rank ≤ 8, elements ≤ 2^40. Closed literals in `acquisition/policy.py`; not policy fields, so recorded policy digests are unaffected. |
| safetensors header sanity | 8-byte LE length within bounds and within the file; header JSON is a flat object (depth ≤ 3); `__metadata__` is a string map; every tensor has an allowlisted dtype (`SAFETENSORS_DTYPE_BYTES`), a sane shape and `data_offsets` whose span equals shape × dtype width; offsets tile the data region exactly — `safetensors-offset-gap-or-overlap`, `safetensors-trailing-bytes`, `safetensors-size-mismatch`, `safetensors-dtype-refused`, `safetensors-tensor-too-large`. The file is hashed in the same single streamed pass; the data region is never held in memory. The `safetensors` library is run as a second parser; its absence is `safetensors-library-unavailable` (→ `blocked_real_env`), never a pass. |
| Shard/index consistency | every shard the index names exists and only those; union of tensor names == `weight_map` keys; no duplicate tensor across shards; shard numbering is the complete `1..N` of one declared total. |
| No custom code | `config.json` needs `model_type`; `auto_map`/`custom_pipelines` refused; `trust_remote_code` absent or `false` (`config-trust-remote-code-not-false`). Offline load passes `use_safetensors=True` — a pickle beside the safetensors is never a fallback. |
| Exact digests | per-file sha256 == manifest row (`sha256-mismatch:<file>`), recomputed `weightsDigest` == `--weights-digest`, `manifest_digest(manifest)` == `--manifest-digest` (`manifest-digest-mismatch`). A rewritten manifest that re-blesses new bytes is self-consistent for the cache verifier and STILL refused by the pin and the approval binding. |
| Signed approval | `--snapshot-document` is the signed snapshot document from acquisition with its `approvals` chain. Refused when: absent (`approval-missing`), unsigned (`snapshot-document-unsigned`), signature does not verify (`snapshot-document-signature:*`), bound to other bytes (`*weights-digest-mismatch`), chain skips a rung / is unsigned / is bound to another snapshot (`approval[i]:*`), chain does not reach `approvalState`, or `approvalState` is below `--required-approval-state` (default `approved_for_adaptation`: security + legal + educational + release reviews). Keys: `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the Pod; no keyring → `signature-unverifiable` → FAIL. |

Operator invocation on the Pod (readiness gate; non-zero exit blocks READY):

```bash
PYTHONPATH=/opt/aivo/ml/runtime python -m startup_validation --phase static \
  --deployment-id "$AIVO_DEPLOYMENT_ID" --replica "$HOSTNAME" \
  --snapshot-dir /models/<provider>/<org>/<name>/<revision> \
  --weights-digest "sha256:<weightsDigest from the snapshot document>" \
  --manifest-digest "sha256:<fileManifestDigest from the snapshot document>" \
  --snapshot-document /etc/aivo/snapshot.approved.json \
  --required-approval-state approved_for_adaptation \
  --image-digest "$AIVO_RUNTIME_IMAGE_DIGEST" --served-model-name aivo-educore
```

`snapshot.approved.json` lives OUTSIDE the read-only mirror (a mounted
ConfigMap/secret file), because the mirror refuses unmanifested files. The
document is produced by `aivo_ml.acquisition.apply_approval` from signed
`ApprovalRecord`s; the runtime never advances state.

### 11.1 Deploy wiring — **landed** (CC-09/CC-10 infra follow-up, 2026-09-02)

The gate is only as good as its inputs, and it fails closed: an invocation
that omits `--snapshot-document` fails step 6 (`approval-missing`) on
**every** Pod, approved or not. The only production invocation is the
`startup-validation` init container in
`infra/k8s/model-serving/inference-replicas.yaml` (replicas a and b). The
delta below is now checked in for BOTH replicas (`manifestDigest` bound in
`aivo-ali-binding-a/-b`, the approval document mounted read-only at
`/etc/aivo` from `aivo-ali-snapshot-approval-a/-b`);
`ml/tests/test_startup_gate_deploy_wiring.py` asserts the checked-in
manifest directly (the former strict `xfail` marker was deleted in the same
change) and proves every single-defect mutation of the wired shape is
caught; `scripts/ci/check-model-serving-manifests.mjs` fails closed with
`STARTUP-GATE-UNWIRED` (self-tested, planted-defect proven on the real file)
if any startup-validation init container loses one of the three inputs, the
read-only ConfigMap/Secret mount, or the `approved_for_adaptation` state.
Evidence: `evidence/cc-09/followup-infra.md`. Live proof stays
BLOCKED_REAL_ENV until the placeholder digests are real and the approval
ConfigMaps exist on the cluster.

The delta as landed, per replica (`a` shown; `b` is identical with `-b`):

```yaml
# initContainers[startup-validation].args — add three flags:
            - --manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)
            - --snapshot-document=/etc/aivo/snapshot.approved.json
            - --required-approval-state=approved_for_adaptation
# initContainers[startup-validation].env — add:
            - name: AIVO_MODEL_MANIFEST_DIGEST
              valueFrom:
                configMapKeyRef: { name: aivo-ali-binding-a, key: manifestDigest }
# initContainers[startup-validation].volumeMounts — add (read-only, OUTSIDE /models):
            - { name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }
# spec.template.spec.volumes — add:
        - name: snapshot-approval
          configMap:
            name: aivo-ali-snapshot-approval-a
            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]
```

```yaml
# infra/k8s/model-serving/model-cache.yaml — ConfigMap aivo-ali-binding-a/-b: add the pin
  manifestDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000"
```

The all-zero value above is the deliberate HOLD marker, and since F02 it
fails closed as **policy**, not as an accident: the startup gate's new
step 0 (`binding_pins_resolved`, `ml/runtime/startup_validation.py`)
withholds readiness on any binding whose `deploymentId` carries
`PLACEHOLDER` or whose expected image/weights/manifest digest is the
all-zero pin (previously the educore replicas' step 1 self-validated,
because env and `--image-digest` are wired from the SAME ConfigMap key);
the gateway refuses registration of such pins
(`artifact-digest-placeholder` / `deployment-id-placeholder`,
contracts.py, mirrored in the Zod/JSON Schema twins and the migration
0277 CHECKs); and the operator apply path runs
`check-model-serving-manifests.mjs --deployable` (§9), which refuses the
whole deploy set while any HOLD marker remains.

The approval ConfigMap is created by the deploy pipeline from the signed
document the acquisition ledger holds for the bound snapshot (never edited
by hand; the signature binds it to `weightsDigest`):

```bash
kubectl -n aivo-model-serving create configmap aivo-ali-snapshot-approval-a \
  --from-file=snapshot.approved.json=<ledger export of the approved snapshot document> \
  --dry-run=client -o yaml | kubectl apply -f -
```

`manifestDigest` is the snapshot document's `fileManifestDigest`;
`modelSnapshotDigest` stays its `weightsDigest`. Recommended companion
change for the manifest checker (`scripts/ci/check-model-serving-manifests.mjs`,
CC-09): a planted-defect case asserting the init container carries all three
flags and the read-only `/etc/aivo` mount from a ConfigMap/Secret volume.
The RunPod path (`infra/runpod/deployments/*.json`, CC-03) does not invoke
the gate from a checked-in command today; when it does, it must pass the
same three inputs.

**Tests (malicious-weight suite):** `ml/tests/test_weights_validation.py`
(one-byte flip in data and in header, rewritten manifest, every planted
extra-file shape, symlink/nested dir, custom-code configs, crafted headers:
oversize length, trailing bytes, gap/overlap, size mismatch, disallowed
dtype, absurd shape, non-object/deep header, non-string metadata; limits;
shard/index inconsistencies; unsigned/forged/skipped/other-bytes/no-keyring
approvals) and `ml/tests/test_startup_weight_tamper.py` (the real startup
gate refusing tampered, partially approved, unapproved, forged, extra-file,
manifest-mismatch and custom-code snapshots; CLI exit 1).

**CI gate `check-no-large-weights`** (`scripts/ci/check-no-large-weights.mjs`,
`--self-test` mutation-proof): no tracked file > 5 MiB and no weight/pickle
extension anywhere in a suffix chain outside a digest-pinned allowlist of
exactly the committed toy artifact (`ml/artifacts/aivo-educore-v0.1.0/*/model.pt`)
and the pre-existing non-weight large media / build-cache files; a swapped
pinned file fails `ALLOWLIST-DIGEST-MISMATCH`. Weights belong in the
artifact store (or git-LFS pointers, which the gate recognises), never in Git.

## 12. ai-svc edge privacy — baseline images, media cache, log redaction (CC-10)

**Baseline-image authorization (`routes/baseline_images.py`, `auth.py`).**
Both doors are authenticated and the tenant is never client-asserted:

* `GET /api/ai/baseline-image` — bearer JWT; `resolve_learner_scope` proves
  the caller's relationship to `learner_id` with the same union as the
  canonical resolver `packages/db/src/learner-access.ts`: **self**
  (`learners.user_id` = the token's `sub`, or the `learnerId` PIN-login
  claim — a `sub` that merely equals the learner id is *not* self),
  **parent** (`learners.parent_id` **or** an ACCEPTED/ACTIVE
  `learner_parents` co-parent seat), an ACCEPTED teacher / caregiver /
  therapist link, an ACCEPTED `learner_access_grants` row, an active
  `caseload_assignments` row, or the PLATFORM_ADMIN role — via
  `SqlRelationshipLookup` over the authoritative tables (the SQL is generated
  from `RELATIONSHIP_TABLES`; `RELATIONSHIP_SCHEMA` names every table/column
  it depends on). Every relationship branch joins the learner's own row on
  `tenant_id`, so a row written under another tenant grants nothing even
  before the token's claim is checked; the tenant comes from
  `learners.tenant_id`, and a tenant-bearing token whose tenant differs is
  refused (`tenant-scope-violation`; CM-22: a relationship row never bridges
  tenants). Unknown learner and no-relationship return the identical 403
  body. Non-UUID ids are refused (400) before any lookup. A lookup outage or
  a missing `DATABASE_URL` is a 503 `relationship-lookup-unavailable` — never
  a pass. The lookup is synchronous SQL and runs **off the event loop**
  (`run_in_threadpool`) with libpq `connect_timeout=5` and
  `statement_timeout=5000` merged with any `options` already present in
  `DATABASE_URL`, so a stalled database becomes that 503 within seconds
  instead of blocking every other request in the process.
* `GET /api/ai/internal/baseline-image` — `X-Internal-Auth` =
  `INTERNAL_AI_TOKEN` (constant-time compare; production refuses an unset
  token rather than the dev default); the BFF asserts `x-tenant-id` /
  `x-learner-id` **headers** (query parameters are not accepted) and the
  learner∈tenant fact is re-verified against the table.
* Budget is charged to the LEARNER's tenant only; `model` and `style` are
  closed vocabularies — the env default `BASELINE_IMAGE_MODEL` is checked
  against the same `ALLOWED_MODELS` set *after* defaulting, so a
  misconfigured value is a 500 `model-config-invalid` (reason code logged),
  never a bypass; responses are `Cache-Control: private` with an ETag
  equal to the tenant-scoped cache key and **no hit/miss header** — a hit
  and a miss have the same shape.

**Media cache scoping (`services/image_generator.py`).** Key =
`sha256(scope | purpose | model | style | normalized concept)` where scope is
`tenant:<32 hex domain-separated hash>` (never the raw id) or `public` only
for a purpose in `PUBLIC_MEDIA_PURPOSES` — a closed literal that is **empty**
(nothing is public today; adding an entry is a reviewed change recorded
here). Assets live under `<cache>/tenants/<hash>/` or `<cache>/public/`; a
non-public purpose without a verified tenant raises `MediaScopeRequired`
before any I/O; the legacy unscoped location is never read (one-time cache
invalidation on deploy — expected, see the ledger's rollback note). Proven:
same concept under another tenant = different key, different directory,
always a miss; another tenant presenting a foreign ETag never gets a 304.

**Log redaction (`log_redaction.py`, installed by
`_observability.add_observability`).** A process-wide `Logger.makeRecord`
hook (plus a handler filter) redacts every record from every logger and
handler: content keys (`payload`, `prompt`, `concept`, `transcript`,
`body`, …) → `redacted:sha256:<16 hex>:<n>b`; identity keys (`learner_id`,
`tenant_id`, `session_id`, `correlation_id`, `email`, `name`, …) → keyed
one-way pseudonyms (`uuid:` + 12 hex for a UUID-shaped value — the same
marker the free-text mask emits for that UUID, so a key and a message
correlate — `id:` otherwise, `corr:` for correlation ids; HMAC under
`AIVO_LOG_REDACTION_SECRET` in production, sha256 otherwise); a message that
IS a JSON document (`logger.warning(json.dumps(record))`, the
`brain_generate`/`routing_receipts` convention) is redacted by the same key
policy and re-serialized — structure the producer chose is honoured, never
hashed away; allowlisted
low-cardinality keys pass after masking; **any string under an unknown key
is hashed** (a regex cannot recognise a child's name); positional
`%`-arguments with whitespace are hashed, and a single token is kept only in
a **closed operational shape** (`is_operational_token`: a number, a mask
marker, a URL path, an ALL-CAPS enum, an exception type name, a
multi-segment code/model/version/host token such as `restricted-concept` /
`gpt-4o` / `1.1` / `db.internal`, or a word from `BARE_TOKEN_ALLOWLIST`) —
a one-word concept, utterance or first name under `%r`/`%s` is digested
(residual, documented: an ALL-CAPS word or a hyphen/underscore-joined word
has an operational shape and survives; the producer rule closes it);
exception messages are digested (type and frames kept, continuation lines
of a multi-line message digested one by one) except the operational
families described under *Operator impact* below, and the live `exc_info`
is dropped so no handler can re-render the raw message; emails, phones, SSNs,
cards, JWTs, bearer/API/HF tokens, UUIDs and long hex in free text are
masked; URL query strings (`?concept=…`, including uvicorn's access line,
which carries path+query as one token) become `?redacted:sha256:…`;
non-loopback client IPv4 addresses become `ip:<pseudonym>`; card numbers
are masked only when Luhn-valid with a known issuer prefix, so 13/16-digit
epoch timestamps under allowlisted keys survive. Request-log/metric `path`
labels are the **matched route template** (`/sessions/:session_id/turn`;
an unmatched path falls back to `:id` normalization, whose opaque-token
rule requires a digit or uppercase so `generate-discovery-chapter` is never
collapsed). Speech-buddy events log the event type, payload digest + size,
session/learner/correlation pseudonyms and the closed allowlist (`ageBand`,
`locale`, `severity`, `category`, `skill`, …); the durable outbox (not a
log) still carries the full event to NATS.

**Operator impact (on-call) — what the hook costs and how to read a
redacted line.** The `makeRecord` hook is process-wide, so it governs the
`uvicorn`, `sqlalchemy`, `httpx`, `asyncio` and third-party loggers too, not
only `ai_svc.*`. Consequences an operator must know:

* Every exception message becomes `Type: redacted:sha256:<16 hex>:<n>b`
  **except** the closed operational families
  (`log_redaction.OPERATIONAL_EXCEPTION_TYPES`): the `OSError`/errno family
  (`ConnectionRefusedError`, `BrokenPipeError`, `FileNotFoundError`, …),
  `TimeoutError`/`CancelledError`/`socket.timeout`/`gaierror`, the httpx /
  httpcore transport errors (`ConnectError`, `ReadTimeout`, `PoolTimeout`, …
  — never `HTTPStatusError`, which carries the URL) and the DB-API transport
  errors (`OperationalError`, `InterfaceError`, `DisconnectionError` — never
  `DataError`/`IntegrityError`, which echo row values). For those the
  diagnosable head survives after masking — `[Errno 111] Connection refused`,
  `[Errno 2] No such file or directory` (the filename after it is digested),
  `(psycopg2.OperationalError) connection to server at "db.internal"
  (ip:…), port 5432 failed: Connection refused` (the `[SQL: …]` /
  `[parameters: …]` section and the server's advice lines are digested —
  bound parameters can be a learner id or a prompt). A record's `exc_type`
  field always carries the exception class name, and every digest is
  `sha256(raw message)[:16]` + byte length, so an engineer holding the raw
  text (from the provider's own dashboard, a reproduction, a ticket) can
  confirm it is the same message without the log ever carrying it.
* A static message whose tail after the first `: ` is 40+ characters with
  whitespace is digested (`evaluation-evidence-summary guard tripped:
  redacted:sha256:…`); the reason lives in the prefix, and producers that
  need a longer static reason must put it in an allowlisted `extra=` key
  (`reason_code`) rather than free text.
* Non-loopback IPv4 addresses become `ip:<pseudonym>` (stable per address
  under one `AIVO_LOG_REDACTION_SECRET`); `127.x`/`0.0.0.0` are kept. Known
  accepted false positive: a four-component version string (`2.14.0.1`) is
  IPv4-shaped and is pseudonymized too — `X.Y.Z` versions are unaffected.
* `%`-argument single words outside the operational shapes are digested
  (`curriculum-svc lookup transport error (redacted:…)` for a bare subject
  word); numbers survive, so `services/curriculum_client.py:190` (`zip=%s`)
  still emits a 5-digit ZIP — a coarse learner location — and is added to the
  producer list below for conversion (digest or 3-digit prefix).
* To confirm the hook is active in an environment: `grep -c redacted:sha256:`
  on an export must be non-zero for any window with traffic; a raw UUID or
  a `?concept=` query string in an access line means it is not.

**Pre-formatted messages (f-strings) — structural backstop + producer
HOLD.** A record created without `%`-arguments is either static or an
f-string; the hook keeps the static prefix up to the first `: ` and digests
the tail when it reads as content: any `{`/`[`/`"`/newline structure from
that point on (`Failed to parse IEP JSON: {…}` →
`Failed to parse IEP JSON: redacted:sha256:…`), a 40+ character tail with
whitespace, or (digested whole) a message longer than 160 characters. Short
prefix-less free text (`f"learner {name} joined"`) is NOT recognisable at
the record level — which is why the producer rule is the contract. The 21
f-string producers (8 in `routes/generate.py`, 3 in `routes/curriculum.py`,
3 in `routes/homework.py`, 2 in `services/llm_gateway.py`, 3 in
`vision/homework_adapter.py`, 2 in `vision/ocr_processor.py`) and the
`zip=%s` producer in `services/curriculum_client.py` were converted in the
CC-10 log-producer follow-up (2026-09-02, `evidence/cc-10/followup-log-producers.md`):
LLM/learner content is passed as `extra={"raw_sha256": content_digest(raw),
"raw_bytes": len(raw)}` (quality-gate issue lists as `issues_sha256` /
`issue_count`, the ZIP as `zip_sha256`), exceptions as a `%s` argument (the
hook keeps the type and applies `redact_exception_message`), and the model id
as a `%s` argument (an operational token). `ruff check --select G004
services/ai-svc/src` reports zero producers; enabling `G004` in the root
`pyproject.toml` (lint owner) is the remaining step so the shape cannot
return. Every one of the former shapes stays planted in
`test_log_redaction.py::test_preformatted_producer_shapes_are_digested` and
proven digested by the backstop.

Tests: `services/ai-svc/tests/test_tenant_media_authorization.py`,
`test_media_cache_scoping.py`, `test_log_redaction.py`. The relationship
SQL is proven in three layers so a schema rename can never keep the suite
green while production 503s: (1) a DB-free schema-drift tripwire
(`test_relationship_sql_names_match_the_drizzle_schema`: every table/column
in `RELATIONSHIP_SCHEMA` exists in `packages/db/src/schema`, every granting
status literal is one `learner-access.ts` honours — runs in the infra-free
`python-validate` matrix); (2) `test_sql_relationship_lookup_against_migrated_schema`
— FK-complete rows inserted into the **real migrated** `tenants` / `users` /
`learners` / `learner_parents` / `learner_*` / `learner_access_grants` /
`caseload_assignments` tables and the lookup exercised end to end, including
a planted ACCEPTED caregiver row written under the wrong tenant (grants
nothing) — this test **must run in the CI job that migrates Postgres**
(`billing-integration`, step *ai-svc fleet budget ledger + routing receipts
(real migrated schema)*; it skips visibly anywhere else); (3) an explicit
private-schema fallback for a bare database, skipped with a printed reason
whenever the migrated tables exist.

Incident additions: on a suspected media leak, rotate nothing — the cache is
tenant-partitioned; delete `<cache>/tenants/<hash>/` for the affected tenant
(`hash = sha256("aivo-media-scope:" + tenant_id)[:32]`) and review the
moderation audit trail (`baseline_image_prompt` events in admin-svc). On a
suspected log leak, rotate `AIVO_LOG_REDACTION_SECRET` (pseudonyms change;
old lines become unjoinable) and grep exports for `redacted:sha256:` to
confirm the hook was active. On a baseline-image 503 storm
(`relationship-lookup-unavailable`), check `DATABASE_URL` reachability and
the `learners`/`learner_*` schema first — the lookup is fail-closed, and a
renamed column surfaces as `RelationshipLookupUnavailable(ProgrammingError)`
in the (operational, kept) exception head.

## 13. Signing policy and image-evidence freshness gate (C10)

Two release inputs that used to be implicit are now explicit, versioned and enforced.

### 13.1 Signing identity — the policy decides which version signs

`ml/approvals/signing-policy.json` (`aivo.signing-policy/1`) names, per keyring, the ONE active
version, the verify-only versions and the retired ones — names and dates, never material.
`ml/scripts/check_signing_identity.py --context ci --keyring training-receipt` is the preflight
`model-intake-gpu-qualification.yml` runs instead of asking whether the V1 secret exists: exit 0
only when the policy's active version (`AIVO_TRAINING_RECEIPT_KEY_V4` since the 2026-09-20
rotation) is present and clean; exit 2 `BLOCKED_REAL_ENV` with the exact `gh secret set <NAME>`
when it is absent; exit 1 `FAIL` on a test-pattern value, a placeholder shorter than 32 characters
or a version the policy does not know. The report carries env NAMES and status only. Serving
replicas keep receiving the SERVING key under the env name the runtime expects (§1a of
`RUNPOD_IDENTITIES_AND_STORAGE.md`); no image build lane projects any HMAC key — they sign with
cosign keyless. Full text: `SIGNING_POLICY.md` (including why "verify-only" is a policy fact for
an HMAC key, and the recommended ES256 verifier-only design).

### 13.2 Image evidence — the adopted severity/freshness policy

`infra/k8s/model-serving/supply-chain-record.json` now declares the policy the images are held to:

```json
"evidencePolicy": {"maxScanAgeDaysForRelease": 14, "failOn": ["critical"],
  "highRequiresDisposition": true, "requireSignature": true,
  "requireProvenance": true, "requireSbom": true}
```

`scripts/ci/check-image-evidence-policy.mjs` (`pnpm audit:image-evidence`) enforces it:

| Lane | Behaviour |
|---|---|
| default (`pnpm audit:image-evidence`) | structural problems fail (malformed record/evidence, a hollow `accepted` disposition, a disposition keyed to another image's digest, a template pinning a digest the record does not carry); release-class problems are reported as `HOLD`, exit 0 — the committed inference HOLD is deliberate and must stay visible, not red on every run |
| release (`pnpm audit:image-evidence -- --release [--evidence FILE]`) | every release-class problem is P0 and fails: scan DB older than 14 days, any Critical, any High without a `fixed` (fixed image digest + finding ids) or `accepted` (existing authority + `decidedAt` + `evidenceRef` + finding ids) disposition keyed to THAT digest, missing signature/provenance/SBOM, an unresolved `securityReview.status: HOLD`, and evidence whose `imageDigest` differs from what the deployment templates pin |

Dispositions live under `image.securityReview.dispositions[]` and are keyed by `imageDigest`:
the training image (0 High) is evaluated on its own record and never inherits the inference HOLD,
and an entry keyed to another digest is refused. Today the inference record carries two `open`
entries (`cryptography`, `httplib2`; ids operator-private, counts unknown in-repo) and
`findingsInventory` naming where the ids live — nothing is accepted or suppressed, so
`--release` reports exactly `9 of 9 High finding(s) have no fixed/accepted disposition` for
`sha256:d524b5ed…` plus `SECURITY-REVIEW-HOLD`, and `SCAN-COUNTS-UNKNOWN` for the runtime proxy
(attested, but no recorded severity counts). `securityReview.resolutionPath` is the way out:
bump the affected pins in `docker/Dockerfile.ali-inference`, rebuild through
`model-serving-image-supply-chain.yml`, and pass the lane's emitted evidence to the release-target
compiler.

### 13.3 The image-evidence document (`aivo.image-evidence/1`)

Each signed lane ends with `node scripts/ci/check-image-evidence-policy.mjs emit …` and uploads
the result as artifact `image-evidence-<lane>` (`inference`, `training`, `runtime-proxy`). The
document binds to the pushed digest: `sourceCommit` (40-hex), `baseImage.digest`, `platform`,
`sbom` (digest, format, syft version, the exact cataloger exclusions the lane ran with — one
`SYFT_CATALOGER_SELECTION` variable feeds both the syft command and the document),
`scan` (grype version, `dbBuilt` read from the grype output — the emitter refuses to invent it —
per-severity counts, ignored matches), `provenance.digest`, `signature` (cosign keyless identity
and issuer, verified in-run before the step can execute), `builtAt`, `workflowRun` and the
`runtimeVersions` measured INSIDE the image by the floor/contract step. The release-target
compiler consumes this file (`--image-evidence FILE`) instead of digests copied by hand;
`pnpm audit:image-evidence -- --release --evidence FILE` is the gate on it. A rebuilt image needs
its serving quality and capacity re-measured — image signing and vulnerability acceptance are
distinct from model qualification.

