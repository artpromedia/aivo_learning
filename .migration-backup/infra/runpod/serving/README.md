# infra/runpod/serving — RETIRED lane (C08/C09, 2026-09-22)

This directory held the first RunPod serving shape: `start.sh` booted vLLM on
`127.0.0.1:8001` and `adapter.py` owned the exposed `:8000`, authenticating the
RunPod HTTP proxy with a **path secret** (`/t/<token>/…`). That lane is
retired. The files stay for history and for the redaction-parity tests in
`ml/tests/test_dual_model_runtime.py`, but neither can serve:

* `start.sh` prints `{"event": "refusing-to-start", "reason": "serving-lane-retired"}`
  and exits 2;
* `python3 adapter.py` exits 2 the same way (its pure functions are still
  importable for the parity tests);
* the `Dockerfile` here builds an image whose entrypoint is that refusal.

## The supported path

One signed image, one process contract, shared by RunPod Pods and the k8s pools:

```
docker/Dockerfile.ali-inference
CMD python3 -m supervisor --release-target /etc/aivo/release-target.json
```

`ml/runtime/supervisor.py` takes every input from the C01-rendered
`aivo.release-target/1` document (image + weights + tokenizer + manifest +
bundle digests, model id/version, stage, pool, bounds, endpoint, deployment
id); the environment supplies only the secret VALUES the document names by
reference (`endpoint.authRef`, e.g. `AIVO_RUNTIME_INGRESS_TOKEN`). It runs:

1. the STATIC startup gate (`startup_validation --phase static`) — exit 3 before
   any process when the bytes, posture or approval chain fail;
2. the verified, sealed cache check — exit 4;
3. vLLM on `127.0.0.1:8000` with the hardened argv (`vllm_config`), under a
   startup deadline — exit 5;
4. the authenticated ingress (`ml/runtime/ingress.py`) on the declared port
   (`0.0.0.0:9090` on a Pod): `POST /invoke`, `GET /healthz`, `GET /ping`,
   everything else 404; `x-aivo-runtime-token` (comma-separated current+next
   for rotation) or mutual TLS — **no secret in the URL path**, no
   unauthenticated startup;
5. LIVE verification through that listener (the real schema / explanation /
   hint-only / math-tool / multimodal smoke probes, a real hosted-provider
   egress connect attempt that must be refused, the raw-port and
   unauthenticated-access probes) before readiness flips;
6. supervision: a dead child stops the other (exit 7); SIGTERM drains in-flight
   work and exits 0; a fresh pid file refuses a repeated start (exit 6).

The in-cluster balancer (`infra/runpod/balancer/balancer.py`) dials
`https://<podId>-9090.proxy.runpod.net` (an origin, never a path) with the
upstream token and asserts the pool's exact identity on every probe and every
response. Bridge verification: `infra/runpod/scripts/verify_bridge.py`;
runbook: `docs/aivo-model-program/RUNTIME_NETWORK_BRIDGE.md`.

## Migrating a template that still points here

* Replace the image with the signed `aivo-ali-inference` digest and drop the
  `start.sh` entrypoint (the image CMD is the supervisor).
* Mount the compiled release target at `/etc/aivo/release-target.json` and the
  signed snapshot document at `/etc/aivo/snapshot.approved.json`.
* Replace `AIVO_RUNTIME_TOKEN` (path secret) with the RunPod secret the release
  target's `endpoint.authRef` names (a header token) — the same value goes to
  the balancer as `AIVO_BALANCER_UPSTREAM_TOKEN_<NAME>`.
* Expose port 9090 only (HTTP proxy or a TLS-terminated public TCP port);
  8000/8001 stay on loopback.
* Point the Vault upstream map at bare origins:
  `a=https://<pod-a>-9090.proxy.runpod.net,b=https://<pod-b>-9090.proxy.runpod.net`.
