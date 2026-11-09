# Runtime network bridge — Hetzner gateway → RunPod inference (C09)

**Status:** implemented and locally verified (process tests over loopback);
**not yet exercised against a real Pod** — every real-environment step below
carries the exact command, and its result is recorded only after execution.

## 1. What the network does and does not provide

| Mechanism | What it gives | What it does **not** give |
|---|---|---|
| RunPod private networking / internal DNS (`pods/networking`) | Same-account Pod ↔ Pod reachability by private IP / DNS name | **No route from the Hetzner cluster** to a Pod. It is not a VPN and the gateway is not a Pod. |
| UDP / WireGuard | — | **Unsupported** in the documented Pod environment; nothing here assumes it. |
| Kubernetes projected service-account tokens | Authentication to the cluster's own API server / in-cluster services | **Nothing to a Pod outside the cluster**: the Pod cannot validate them and never sees them. |
| NetworkPolicy (`infra/k8s/model-serving/networkpolicy.yaml`, the Helm egress policy) | Shapes what the gateway and balancer may dial from inside the cluster | **No control over the Pod side** and no authentication of the hop; it is the cluster half only. |
| `AIVO_RUNTIME_EGRESS_DISABLED=1` | A posture flag the startup gate reads | **Not network enforcement** — the live egress probe (below) performs a real connect attempt and is the evidence. |

The supported bridge is therefore an ordinary **authenticated TCP/TLS hop**
from the in-cluster balancer to the Pod's ingress, verified on both halves.

## 2. Topology

```
model-serving-svc (Hetzner)  ──►  aivo-runtime-balancer-<pool> (in-cluster, :9090)
   x-aivo-runtime-token = AIVO_MODEL_RUNTIME_<ID>_TOKEN     │  x-aivo-runtime-token = AIVO_BALANCER_UPSTREAM_TOKEN_<NAME>
   (= AIVO_BALANCER_INBOUND_TOKEN on the balancer)          ▼
                                       https://<podId>-9090.proxy.runpod.net   (RunPod HTTP proxy, TLS by RunPod)
                                    or https://<public-ip>:<tcp-port>           (Pod public TCP port, TLS by the ingress)
                                                              │
                                              supervisor ─► ingress 0.0.0.0:9090 ─► vLLM 127.0.0.1:8000
```

* **Ingress** (`ml/runtime/ingress.py`, started by `ml/runtime/supervisor.py`
  from the release target): `POST /invoke`, `GET /healthz`, `GET /ping`;
  everything else 404. Token from the env var named by
  `endpoint.authRef` (RunPod secret reference → env), comma-separated
  `current,next` during a rotation; or mutual TLS
  (`AIVO_RUNTIME_TLS_CERT_FILE` / `_KEY_FILE` / `_CLIENT_CA_FILE`). **No secret
  in the URL path; no unauthenticated startup** (`ingress-auth-required`).
* **Balancer** (`infra/runpod/balancer/balancer.py`): upstreams are bare
  origins (`upstream-url-carries-path` is refused), `https` is required off
  cluster, optional client certificate for mTLS, the pool's expected identity
  is asserted on every probe and every response.
* **Gateway** (`services/model-serving-svc`): sends the token, the request id
  and the remaining deadline on every hop; refuses a response whose identity
  (digest, version, bundle, stage) is not the binding's.

Rotation: put `current,next` on the receiving side first (ingress token env /
`AIVO_BALANCER_INBOUND_TOKEN`), switch the sender, then drop `current`. No
replica is ever dropped because both values are accepted during the overlap.

## 3. Verify the bridge (read-only)

From the balancer's vantage point (its container, or an operator host with
the same egress):

```bash
unset HISTFILE; set +o history
export AIVO_BALANCER_UPSTREAM_TOKEN_A=…        # the ingress token, never echoed
python3 infra/runpod/scripts/verify_bridge.py \
  --url https://<podId>-9090.proxy.runpod.net \
  --expected-artifact-digest sha256:… --expected-model-id aivo-tutor \
  --expected-model-version <version> --expected-stage shadow \
  --token-env AIVO_BALANCER_UPSTREAM_TOKEN_A --out bridge-cluster-side.json
```

Checks, in order: `endpoint-shape` (origin only, https off cluster),
`credential-present` (a NAME resolved, never printed), `dns-resolves`,
`tcp-connects`, `tls-verifies` (chain + SNI, TLS ≥ 1.2, days to expiry),
`ping-200`, `healthz-without-token-refused` (401/403 expected),
`healthz-with-token-200`, `identity-matches` (exact digest / model / version /
stage / bundle, `readiness.ready`), `raw-path-refused` (`/v1/models` → 404).

From the Pod (beside the supervisor):

```bash
python3 /opt/aivo/infra/runpod/scripts/verify_bridge.py --pod-side --ingress-port 9090 --raw-port 8000
```

Checks: `ingress-bound-as-declared` (a non-loopback listener on the declared
port) and `raw-port-loopback-only` (8000 has no non-loopback listener), read
from the kernel socket tables.

Both print an `aivo.bridge-verification/1` record — names and statuses only.
Exit 0 pass · 1 fail · 2 `blocked_real_env` (unreachable; the record names
the failing hop). A `blocked_real_env` is never a pass.

## 4. The two supported bridge shapes

**A. RunPod HTTP proxy** — `https://<podId>-9090.proxy.runpod.net`. TLS is
terminated by RunPod; the token header is the credential. Expose port 9090
as an HTTP port on the Pod template; **do not** expose 8000/8001, SSH or a
notebook port as inference ingress.

**B. Public TCP port with ingress-terminated TLS** — expose 9090 as a TCP
port; give the ingress `AIVO_RUNTIME_TLS_CERT_FILE` / `_KEY_FILE` (a cert
whose SAN is the Pod's public address) and, for mutual TLS,
`_CLIENT_CA_FILE` (the balancer then presents
`AIVO_BALANCER_CLIENT_CERT_FILE` / `_KEY_FILE` and pins `_CA_FILE`). A
partial TLS configuration refuses to start on either side.

## 5. What the local tests prove (and do not)

`ml/tests/test_balancer_identity.py`, `ml/tests/test_runtime_ingress.py`,
`ml/tests/test_gateway_runtime_integration.py` and
`services/model-serving-svc/tests/test_runtime_contract_integration.py` run
the real balancer, ingress, proxy and gateway code as processes on loopback
against a FakeEngine: token/rotation, quarantine on wrong digest / model /
version / stage / bundle, no-capacity / degraded / mixed identity, deadline,
cancellation, failover, drain/resume, raw-path refusal. They prove the
**contract**, not the network: DNS, TLS, the RunPod proxy and the real GPU
runtime are proven only by §3 against a real Pod, and that record is the
evidence — never a fake-transport test.

## 6. One authorized real request (to run only when authorized)

After §3 passes on both halves and the gateway carries the pool URL + token
(`infra/helm/aivo-service/values-<env>-model-serving-svc.yaml`):

```bash
curl -sS -H "x-service-token: $INTERNAL_SERVICE_TOKEN" \
  -H 'content-type: application/json' \
  "$GATEWAY/api/model-serving/v1/aivo-tutor/invoke" \
  -d '{"messages":[{"role":"user","content":"Explain in one sentence why the sky looks blue."}],"trafficDataClass":"synthetic"}'
```

The response's `runtimeArtifactDigest`, `modelVersion` and `stage` must equal
the binding's; `output.attribution` is the ingress's verified identity.
Record the redacted response beside the bridge records. This is a synthetic
request under the current serving ceiling — not learner traffic, and not a
stage authorization.
