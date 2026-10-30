# Claude Code session ↔ RunPod: connection and end-to-end verification

This runbook lets a Claude Code cloud session connect to the RunPod model
plane and verify, **read-only**, the end-to-end path: provider access →
deployment templates and release targets → pod runtime identity → gateway
serving. A session is an inspection and verification surface. It is never
the funded-operations host: every paid create runs under the resident
supervisor on a separate operator host (P09,
`docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md`), and nothing here
changes that.

Canonical references: [`infra/runpod/README.md`](../../infra/runpod/README.md),
[ADR 0023](../adr/0023-runpod-gpu-serving-topology.md),
`docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`.

## Connecting a session

1. **Provider credential.** Add `AIVO_RUNPOD_API_KEY` to the Claude Code
   cloud environment (environment settings → secrets / API credentials).
   Use a **read-only restricted RunPod API key** — the session lane below
   never mutates provider state, so the key should not be able to either.
   The value comes from the same Vault path as everywhere else
   (`aivo-<env>/model-plane`); it is never pasted into chat, committed, or
   echoed into logs. A new session picks the variable up automatically.
2. **Network egress.** The session must reach `rest.runpod.io`,
   `api.runpod.io`, `api.runpod.ai` and `proxy.runpod.net` (HTTPS only).
   Verified reachable from the standard cloud environment on 2026-10-30.
3. **Optional, for runtime-identity checks.** To run
   `verify_bridge.py` against a pod's authenticated ingress, the session
   additionally needs the upstream runtime token exposed as an environment
   secret (for example `AIVO_BALANCER_UPSTREAM_TOKEN_A`). Pass it by
   **name** via `--token-env`; without it, stop after the provider
   readback steps.

## Verification ladder (all read-only)

Run in order. Each step fails closed with an honest status — a blocked
step is a finding, not something to work around.

**Step 0 — no credentials needed (template and release-target hygiene):**

```bash
python3 infra/runpod/scripts/deploy.py verify --all
```

```bash
python3 infra/runpod/scripts/release_target.py inventory --check
```

```bash
node scripts/ci/check-runpod-release-target.mjs
```

**Step 1 — provider access preflight (needs `AIVO_RUNPOD_API_KEY`):**

```bash
python3 infra/runpod/scripts/access_preflight.py \
  --volume-id zwm555gmyp --out /tmp/runpod-access-preflight.json
```

```bash
python3 infra/runpod/scripts/serverless_access_preflight.py \
  --volume-id zwm555gmyp --data-center US-KS-2 \
  --out /tmp/runpod-access-preflight-serverless.json
```

`READ_ACCESS_VERIFIED` means the key authenticates and the snapshot
volume is visible. These prove read access only — never GPU readiness,
cache bytes, or write authority.

**Step 2 — provider readbacks (GPU profile, volumes):**

```bash
python3 infra/runpod/scripts/release_target.py observe \
  --gpu-profile a100-pcie-80gb --data-center US-KS-2 --out /tmp/gpu.json
```

```bash
python3 infra/runpod/scripts/release_target.py observe --volumes --out /tmp/volumes.json
```

**Step 3 — desired vs. actual (pure diff; no `--execute` from a session):**

```bash
python3 infra/runpod/scripts/deploy.py sync \
  --config infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json
```

**Step 4 — runtime identity on a serving pod (needs the runtime token):**

```bash
python3 infra/runpod/scripts/verify_bridge.py \
  --url https://<pod-id>-9090.proxy.runpod.net \
  --expected-artifact-digest sha256:<signed-digest> \
  --expected-model-id <model-id> \
  --token-env AIVO_BALANCER_UPSTREAM_TOKEN_A
```

The digests in `/healthz` are the ones the pod's startup gate verified
from bytes; a mismatch is a release blocker.

**Step 5 — platform serving.** The gateway (`services/model-serving-svc`)
reaches pods only through the in-cluster balancer, so end-of-path serving
is verified from the cluster, not from this session: the balancer
`/healthz` aggregate (`ok` / `degraded-redundancy` / …), the gateway
readiness matrix, and the k6 concurrency ladder
(`e2e/load/k6-model-concurrency.js`) against staging before learners.

## What a session must never do

- `deploy.py create` / `sync --execute`, `replace_training_pod.py
  --execute`, or any other funded create — those require the resident
  supervisor on the operator host (P09). A session is not that host.
- Serverless activation or endpoint mutation. The serverless planner is
  deliberately HOLD-only; the shutdown controller runs on `aivo-app1`.
- Registering or advancing deployment bindings, lifting holds, or
  treating any preflight output as qualification or serving evidence.
- Writing a key or token value anywhere: repository, receipts, chat, or
  command lines (env-sourced names only).

## Initial connection check — 2026-10-30

Recorded from the first session connection attempt, before
`AIVO_RUNPOD_API_KEY` was provisioned to the environment:

- Egress to `rest.runpod.io` (401 unauthenticated, reachable),
  `api.runpod.ai`, `api.runpod.io` — open.
- `deploy.py verify --all` — templates render and validate; the execute
  lane is refused on unpinned storage bindings, as designed.
- `release_target.py inventory --check` — 232 entries, 55 unresolved
  executable fields (hold markers and placeholders with named producers).
- Step 1 onward blocked on the missing environment secret
  (`missing-or-invalid-provider-key`), which is the honest fail-closed
  result, not an error in the lane.
