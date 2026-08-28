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
| No public runtime | Loopback bind enforced; Service exposes only the proxy :9090; CI refuses a Service on :8000 |
| No outbound network after init | `AIVO_RUNTIME_EGRESS_DISABLED=1` + default-deny NetworkPolicy with **no** internet egress rule |
| No raw learner content in logs | `--disable-log-requests`; adapter never echoes the prompt |
| API key is not the sole control | `API_KEY_IS_SOLE_CONTROL = False`; layered with mTLS/proxy + NetworkPolicy + loopback |

## 3. Production authentication (`internal_context.py`)

Static shared tokens are **development only** — `static` mode is refused
in production (`static-token-refused-in-production`). Production uses
mTLS + workload identity, service-mesh identity, or a short-lived signed
service assertion (≤5 min TTL) carrying: requestId, tenantBoundary, role,
authorizedLearnerScope, modelTask, policyVersion, expiry, issuer,
audience, nonce. Every nonce is single-use (replay rejected).

**No raw identity claim reaches vLLM.** `runtime_context()` emits only
`{requestId, cacheSalt, modelTask, policyVersion}`, and the adapter
structurally refuses to forward any identity-shaped key.

**Cache salt:** HMAC of the tenant boundary under the server-side
`AIVO_CACHE_SALT_SECRET` — never the tenant name, UUID, learner id or
email, and not a bare hash of any of them.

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
