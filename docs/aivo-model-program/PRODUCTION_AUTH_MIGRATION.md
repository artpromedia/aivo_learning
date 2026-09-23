# Production Authentication Migration — Model Plane (CC-05: implemented)

- **Base commit:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (`origin/main` at
  program start, 2026-09-01). Design origin: Red-Team Foundation Prompt 01
  (`22a45266`), ledger `P0-AUTH-STATIC-TOKEN`.
- **Status:** IMPLEMENTED in code and proven with repository-local tests
  (`services/model-serving-svc/tests/test_workload_identity.py`,
  `tests/test_auth_negative_suite.py`, `tests/test_config_validator.py`;
  `services/ai-svc/tests/test_self_hosted_workload_identity.py`;
  `ml/tests/test_campaign_client_auth.py`). **No production traffic, alias,
  deployment binding, DNS record or credential was changed** — the cluster
  cutover is an operator procedure (§6) and is `BLOCKED_REAL_ENV` here
  (no cluster, no issuer). Evidence: `docs/aivo-model-program/evidence/cc-05/`.
- **Independent review (2026-09-01) — fixed in this revision:** (P1) a
  single-use token could be replayed inside the clock-skew grace after `exp`;
  (P1) consumed-jti tracking and (P1) the runtime kill switch were
  process-local against a 3..20-replica production gateway; (P1) a due
  periodic JWKS refresh against an unreachable issuer became one blocking
  fetch per request. All four are closed by §3.1/§3.8 (registry-backed shared
  state, `exp + skew` deadline, rate-limited refresh outside the lock,
  threadpool dependency) and proven by the tests named in §7; the migration
  that provisions the shared tables is filed by the orchestrator (§3.8).
- **Owner:** application-security engineer + ML platform engineer.

## 1. The finding (unchanged) and what was actually wrong at the base commit

The gateway authenticated every privileged call — inference, shadow
inference, deployment registration, rollback and the whole model-program
governance/runner API — with **one static shared secret**
(`INTERNAL_SERVICE_TOKEN`, byte-compared in `routes/invoke.py`,
`routes/deployments.py`, `routes/model_program.py`; the runner protocol had
its own static `AIVO_TRAINING_RUNNER_TOKEN`). CC-01's re-audit found the
Prompt-03 `internal_context.py` (HMAC call-context assertion,
`AIVO_MODEL_AUTH_MODE`) **imported by no route**, the config validator with
**no auth-mode condition**, and `INFERENCE_SECURITY_RUNBOOK.md` **claiming a
refusal the code did not perform**. Consequences: no per-caller identity, no
separation between inference and deployment authority, flag-day rotation,
and a leaked string that granted everything.

## 2. What the real environment is, and the mechanism chosen

Inspected: `infra/helm/aivo-service/` (chart used for every service;
`serviceMesh.enabled: false`, no Istio/Linkerd resources rendered anywhere),
`infra/k8s/**` (no SPIRE/SPIFFE, no mesh CRDs), the CC-09 gateway values
(`values-*-model-serving-svc.yaml`: default-deny NetworkPolicy with
`forbidIpBlockEgress: true`). There is **no service mesh** and therefore no
mTLS peer identity to trust.

**Chosen assertion: Kubernetes projected service-account tokens** — the
platform-native, short-lived (`expirationSeconds`), **audience-bound**
(`audience:`), **asymmetrically signed** JWT the kubelet mints per Pod and
rotates automatically, verifiable offline against the cluster's OIDC JWKS
(`/openid/v1/jwks`). The release pipeline can use the same verifier with
**CI OIDC tokens** (GitHub Actions: `aud` = the scope, `sub` =
`repo:<org>/<repo>:environment:production`), and a mesh — when one exists —
with **SPIFFE JWT-SVIDs** (ES256; the verifier supports it, see §3). mTLS
peer identity remains an *equivalent* option: terminate at a sidecar and have
the sidecar mint the assertion; the gateway never trusts an unsigned
`X-Forwarded-Client-Cert` header (tested).

## 3. What is implemented

### 3.1 Verifier — `services/model-serving-svc/src/model_serving_svc/workload_identity.py`

| Check | Behaviour | Reason code |
|---|---|---|
| Header | `alg` ∈ {RS256, ES256} only; `none`, HS\* (key confusion), PS\*, RS384/512, ES384/512 refused; `kid` mandatory; `crit` refused; `typ` must be JWT if present; token ≤ 8 KiB | `algorithm-not-allowed`, `kid-required`, `critical-extension-unsupported`, `token-type-not-allowed`, `token-too-large`, `malformed-token` |
| Issuer | `iss` must be a configured issuer; per-issuer algorithm allowlist | `issuer-not-trusted` |
| Key | kid looked up in the issuer's JWKS (file or https URL). A changed mounted file is re-read at once (that is how a ConfigMap rotation lands without a restart); the initial load, the periodic refresh (`jwksRefreshSeconds`, default 300) and an unknown kid trigger **at most one fetch attempt per `jwksMinRefreshSeconds` (default 30) regardless of outcome** — an unreachable issuer never turns requests into fetches. The fetch runs **outside the verifier lock** and the FastAPI dependency is a plain function executed in Starlette's threadpool, so a blocking `jwksUrl` fetch (≤ 5 s) never stalls the event loop. A failed refresh keeps last-good keys | `unknown-kid`, `key-revoked` |
| Signature | pure-stdlib RSASSA-PKCS1-v1_5/SHA-256 and ECDSA-P-256/SHA-256 (`jws_verify.py`), validated against OpenSSL known answers in tests; key never re-interpreted under another alg | `signature-invalid` |
| Time | `exp`, `iat` required; `nbf` optional; bounded clock skew (default 60 s, max 300); `exp − iat ≤ maxTokenTtlSeconds` (default 3600) | `token-expired`, `token-not-yet-valid`, `token-issued-in-future`, `token-ttl-too-long` |
| Subject | `sub` required; if a `kubernetes.io` block is present it must agree with `sub` | `sub-required`, `k8s-claims-inconsistent` |
| Audience | every `aud` must be a model-serving scope audience; a token also valid for another service is a **confused deputy** and is refused outright | `audience-foreign`, `aud-required` |
| Authorization | (issuer, subject) must hold a **grant** for the required scope AND the token's audience must name it | `subject-not-granted`, `scope-not-granted` (403) |
| Revocation | trust-document lists: `jti`, `{issuer, subject}`, `{issuer, kid}`; hot-reloaded on file change | `token-revoked`, `subject-revoked`, `key-revoked` |
| Replay | single-use scopes consume `jti` **in the registry** (`model_serving_consumed_jti`, shared by every replica; the primary key makes a second insert a no-op and the no-op is the replay — §3.8) until **`exp + clockSkewSeconds`**, the last instant the verifier could still accept the token (recording only until `exp` left the whole skew grace replayable — review P1). A process-local cache is the fast path (bounded; **full ⇒ refuse**, never evict). Without a registry the cache is the only authority and every audit line says `replayStore: process-local` (refused in production at boot); with a registry that is missing the table or unreachable, single-use operations are **refused** (503), never downgraded to per-replica memory | `replay-detected`, `jti-required`, `replay-cache-full`, `replay-store-unprovisioned`, `replay-store-unavailable` |

Unsigned headers (`X-Service-Identity`, `X-Forwarded-*`,
`X-Forwarded-Client-Cert`) are never read for authorization.

### 3.2 Scopes = audiences (one per operation)

| Scope | Audience | Routes | Single-use |
|---|---|---|---|
| `invoke` | `model-serving:invoke` | `POST /v1/{model}/invoke`, `/shadow-invoke` | no (presented per call until kubelet rotation; exposure bounded by ttl) |
| `binding.register` | `model-serving:binding.register` | `POST /internal/deployments` at offline/shadow/staging | **yes** |
| `promote` | `model-serving:promote` | `POST /internal/deployments` at canary/production | **yes** |
| `rollback` | `model-serving:rollback` | `POST /internal/deployments/{id}/rollback` | **yes** |
| `kill-switch` | `model-serving:kill-switch` | `POST /internal/kill-switch` (new runtime lever; `GET` under `read`) | **yes** |
| `campaign.run` | `model-serving:campaign.run` | runner protocol: claim/heartbeat/suspend/complete/fail | no |
| `program.govern` | `model-serving:program.govern` | human-proxied governance (sources, grants, manifests, base models, campaign create/transition) | no |
| `read` | `model-serving:read` | `GET /deployments`, `/readiness`, `/internal/kill-switch`, `/model-program/*` | no |
| `internal-eval` | `model-serving:internal-eval` | C11 evaluation lane: held BESIDE `invoke` by the synthetic-only qualification subject; `/invoke` then resolves the model's newest active EVALUATION binding (shadow admitted) when the request declares `trafficDataClass: synthetic` — same guardrail, identity guard and ledger checks; never learner traffic | no |

`program.govern` is the eighth scope (not in the prompt's list of seven): the
model-program governance routes exist and fit none of the other scopes;
folding them into `binding.register` would have conflated registry authority
with data-rights governance. Single-use can be overridden per scope in the
trust document (`scopePolicy.<scope>.singleUse`).

**The runtime kill-switch lever is cluster-wide.** `POST /internal/kill-switch`
writes `model_serving_kill_switch` (one row per model, actor + reason kept
after release) and every replica reads it through a 2 s bounded cache
(`kill_switch.CACHE_TTL_SECONDS`), so learner traffic for the model stops on
all 3..20 replicas within one cache period. The response and
`GET /internal/kill-switch` / `/health` carry `propagation`
(`all-replicas` / `this-process-only`) and `replicaLocal`; a registry write
that fails engages this replica only as a best effort and answers **503**
`kill-switch-store-unavailable|unprovisioned` — the gateway never reports a
cluster-wide stop that did not happen. The env lever `AIVO_MODEL_KILL_SWITCH`
remains the durable override. Reads: a registry that cannot be read serves
the last-known shared state for at most 60 s (`MAX_STALE_SECONDS`) and then
**fails closed** (invoke answers `kill-switch-state-unavailable`); a missing
table (migration not applied) is reported as `unprovisioned` while the env +
process-local levers keep working.

**Separation of duties, enforced and tested:** an `invoke` token cannot
register/promote/roll back/kill-switch (403 `scope-not-granted`), even when
its *audience* names the mutation scope but the subject lacks the grant; a
`promote` token cannot invoke unless the subject is *separately* granted
`invoke` **and** presents an `invoke`-audience token; a register-audience
token cannot promote to a traffic stage and vice-versa.

### 3.3 Modes — `MODEL_SERVING_AUTH_MODE`

| Mode | Static `x-service-token` / `x-runner-token` | Workload assertion | Production |
|---|---|---|---|
| `static` (default when unset) | accepted | ignored | **refused at boot** (`PROD-AUTH-STATIC`) and per request (503 `static-mode-refused-in-production`) |
| `dual` | accepted **only for callers presenting no bearer token, until `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`**; an invalid bearer is rejected, never downgraded | verified | sunset **mandatory**, ≤ 30 days out (`PROD-AUTH-DUAL-SUNSET`); trust document mandatory (`PROD-AUTH-TRUST-UNCONFIGURED`) |
| `identity` | never | verified; `read` scope mandatory on GET routes too | trust document mandatory; JWKS file must parse at boot (`PROD-AUTH-TRUST-INVALID`) |

Read routes stay open in `static` and — **only while the static window is
open** — in `dual` (a presented bearer is still verified); once
`MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC` has passed, or in production without
one, anonymous reads are refused exactly like static tokens
(`static-token-sunset` / `dual-mode-sunset-unconfigured`), and `read` is
mandatory in `identity`. `/api/model-serving/health` stays open (probes) and
reports `authMode` plus `sharedState` (§3.8).

### 3.4 Trust document (`MODEL_SERVING_WORKLOAD_TRUST_FILE` or `…_TRUST_JSON`)

```json
{
  "issuers": [
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "jwksFile": "/var/run/aivo/workload-trust/jwks.json",
      "algorithms": ["RS256"], "maxTokenTtlSeconds": 3600 },
    { "issuer": "https://token.actions.githubusercontent.com",
      "jwksFile": "/var/run/aivo/workload-trust/github-jwks.json",
      "algorithms": ["RS256"], "maxTokenTtlSeconds": 900 }
  ],
  "grants": [
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "subject": "system:serviceaccount:aivo-prod:ai-svc", "scopes": ["invoke"] },
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "subject": "system:serviceaccount:aivo-prod:web-platform-admin", "scopes": ["read", "program.govern"] },
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "subject": "system:serviceaccount:aivo-ml:training-campaign-runner", "scopes": ["campaign.run"] },
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "subject": "system:serviceaccount:aivo-prod:ops-alerts", "scopes": ["kill-switch"] },
    { "issuer": "https://token.actions.githubusercontent.com",
      "subject": "repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:production",
      "scopes": ["binding.register", "promote", "rollback"] }
  ],
  "revocations": { "jti": [], "subjects": [], "kids": [] },
  "clockSkewSeconds": 60,
  "scopePolicy": {}
}
```

> **P03 (2026-09-23) — bind CI subjects to a workflow before granting them.** The CI grant
> above names the bare environment subject `repo:…:environment:production`, which matches EVERY
> job run in that environment — including the Model Production Readiness Audit job, which holds
> `id-token: write` to request its `model-serving:read` assertion. Before any CI grant is
> deployed, customize the repository's OIDC subject to include `job_workflow_ref` and grant each
> workflow its own subject: the release workflow's for `binding.register`/`promote`/`rollback`,
> the audit's for `read` only (`docs/ops/model-readiness-audit.md` §5). The audit refuses GO on a
> subject that is not bound to its workflow.

Rules (all fail closed, all tested): ≥ 1 issuer, ≥ 1 grant, every grant names
a configured issuer and only known scopes, no duplicate grants, `jwksUrl` must
be `https://`, exactly one of `jwksFile`/`jwksUrl`, bounded skew/ttl. The
document is **hot-reloaded on mtime change** (revocations and grant removals
take effect without restart — tested), and its `sha256` digest is reported by
`--trust-check`.

Why `jwksFile` for **both** issuers: the CC-09 gateway NetworkPolicy forbids
`ipBlock` egress, so the gateway can reach neither the API server's
`/openid/v1/jwks` nor GitHub's `.well-known/jwks` (an earlier draft of this
document configured the CI issuer with `jwksUrl`, which that policy would
have blocked — review P2). Both key sets are mirrored into the
`model-serving-workload-trust` ConfigMap by the operator procedure (§6.2) and
re-read on mtime change. `jwksUrl` remains supported for an in-cluster JWKS
proxy or an explicit egress allowance in CC-09's values (listed as an option
in the mission report's `orchestratorActions`); it is not used by the shipped
example.

### 3.5 Audit

Every decision is one JSON line on logger `model-serving-svc.auth`:
`{"event":"auth_decision","outcome":"accepted|rejected","reason":…,
"route":…,"requestId":…,"authMode":…,"scope":…,"subject":…,"issuer":…,
"jtiDigest":<16 hex>,"kid":…,"replayStore":"registry|process-local|null"}`.
Registration and rollback additionally log `deployment_registered` /
`deployment_rolled_back` with the actor; the kill switch logs
`kill_switch_engaged` / `kill_switch_released` (actor, mandatory reason,
`propagation`), `kill_switch_engaged_replica_local` when the registry write
failed, and `kill_switch_store_status` on every store-status change; a
failing replay store logs `auth_replay_store_failed` (status, scope, subject,
jti digest). Trust-document problems are logged (`auth_trust_reload_failed`)
and **not** returned to the unauthenticated caller, who gets the reason code
only. **No bearer material is ever logged** (`caplog` tests on both the
gateway and the ai-svc client assert the token, its signature segment, the
raw jti and the static secret are absent).

### 3.6 Boot-time gate — `config_validator.py` (conditions 8–13)

`PROD-AUTH-STATIC`, `PROD-AUTH-MODE-UNKNOWN`, `PROD-AUTH-DUAL-SUNSET`,
`PROD-AUTH-TRUST-UNCONFIGURED`, `PROD-AUTH-TRUST-INVALID`,
`PROD-AUTH-SHARED-STATE` (production `dual`/`identity` without `DATABASE_URL`
— the registry that carries the cross-replica state of §3.8) — all planted in
the validator's mutation-proof self-test, with a clean *production identity*
control. `main.py`'s lifespan already refuses to boot in production on any
violation; nothing there needed to change.

### 3.7 Callers

- **ai-svc** (`services/ai-svc/src/ai_svc/services/self_hosted_route.py`):
  reads `AIVO_WORKLOAD_TOKEN_FILE` **per call** (kubelet rotation needs no
  restart) and sends `Authorization: Bearer`; without it, the static
  `x-service-token` is sent **outside production only**; in production with
  no token the self-hosted call is **not attempted** — it falls back with
  reason `workload-token-unavailable` (counted, logged) rather than ever
  sending a static secret. AIVO model ids still never reach a vendor SDK.
- **Training runner** (`ml/src/aivo_ml/campaign.py`): `AIVO_WORKLOAD_TOKEN_FILE`
  (audience `model-serving:campaign.run`) is authoritative when set — an
  unreadable file fails the call closed (`WorkloadTokenUnavailable`), never a
  static downgrade; otherwise the legacy `x-runner-token`.
- **platform-admin proxy** (reads + governance) — **implemented** (follow-up,
  2026-09-01): `apps/platform-admin/src/lib/platform-api/model-serving-identity.ts`
  re-reads the projected token file **per request** (trimmed, never logged)
  and the proxy sends `Authorization: Bearer` to model-serving-svc —
  server-component reads (`server.ts` `svcJsonMeta`) present
  `AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_READ` (audience `model-serving:read`);
  browser-initiated governance mutations through the BFF route
  (`app/api/bff/[svc]/[...path]/route.ts`; source-card decide / revoke) present
  `AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_GOVERN` (audience
  `model-serving:program.govern`). The human actor still travels as
  `x-aivo-user` / `x-aivo-active-role`. When a file is unset, missing or empty
  the proxy keeps its session bearer — which this gateway ignores on open
  reads in `static` mode and **rejects** (`audience-foreign`, audited) in
  `dual` / `identity`, so an unmounted pod fails visibly; governance
  mutations need the mount in every mode (in `static`/`dual` the console has
  never carried the static `x-service-token`). The Deployment mounts both
  tokens via `infra/k8s/web/platform-admin/base/platform-admin.cc05.patch.yaml`
  (container `app`). Tests: `apps/platform-admin/src/lib/__tests__/model-serving-identity.test.ts`,
  `apps/platform-admin/src/app/api/bff/[svc]/[...path]/__tests__/bff-model-serving-identity.test.ts`.
- **the release pipeline** (register/promote/rollback): not in this mission's
  code area — the CI OIDC recipe is in §6.3; until it presents assertions it
  keeps working only in `dual` mode (the migration window), which is the
  point of the window.

### 3.8 Shared state across replicas — `shared_state.py` (review fix)

The production chart runs the gateway with `replicaCount: 3` and an HPA of
3..20 behind one Service (`infra/helm/aivo-service/values-production.yaml`).
Two controls therefore live in the **registry database**, not in process
memory:

| Table | Purpose | Written by | Read by |
|---|---|---|---|
| `model_serving_consumed_jti (issuer, jti PK, scope, subject, expires_at = exp + skew, consumed_at)` | every accepted single-use assertion; a second `INSERT … ON CONFLICT DO NOTHING` affecting 0 rows **is** the replay | `SharedReplayStore` on every single-use acceptance (rows past `expires_at` pruned every 60 s) | every replica, before granting a single-use scope |
| `model_serving_kill_switch (model_id PK, engaged, actor, reason, engaged_at, updated_at)` | the runtime kill-switch lever | `POST /internal/kill-switch` | every replica through a 2 s cache, on every invoke |

The DDL is the single source in `shared_state.SHARED_STATE_STATEMENTS`; the
migration the orchestrator files is rendered from it byte-for-byte
(`docs/aivo-model-program/evidence/cc-05/sql/0258_model_serving_shared_state.sql`
+ `.down.sql`; parity asserted by `tests/test_shared_state_ddl.py`). Nothing
creates tables at runtime. The posture is visible everywhere it matters:

| Situation | Single-use scopes | Runtime kill switch | Where it shows |
|---|---|---|---|
| registry, tables present | consumed cluster-wide | cluster-wide (≤ 2 s) | `--trust-check sharedState.status: ok`, `/health.sharedState` |
| registry, table missing (migration not applied) | **refused** 503 `replay-store-unprovisioned` | engage → 503 (engaged on this replica only, disclosed); reads: env + process-local levers only, `storeStatus: unprovisioned` | `--trust-check` exit 1 naming the migration; `/health` |
| registry unreachable | **refused** 503 `replay-store-unavailable` | engage → 503; reads: last-known ≤ 60 s, then invoke **fails closed** (`kill-switch-state-unavailable`) | `/health`, `kill_switch_store_status` log |
| no registry (`DATABASE_URL` unset) | process-local, `replayStore: process-local` on every audit line | process-local, `replicaLocal: true` in every response | refused in production at boot (`PROD-AUTH-SHARED-STATE`) |

Proven against real PostgreSQL 16 in `tests/test_shared_state_db.py` (two
`IdentityState` / `KillSwitchState` instances sharing one registry are two
replicas: a token consumed on A is refused on B; a switch engaged on A stops
B within one cache period; every failure row above).

## 4. Phases (implemented state → operator cutover)

| Phase | State | What changes | Rollback |
|---|---|---|---|
| 0 — design (Prompt 01) | done | finding, ledger, validator without auth condition | — |
| 1 — verifier + dual accept (this mission) | **done in code** | `workload_identity.py`, route scopes, validator conditions, ai-svc + runner clients, tests | none needed: default mode is `static` outside production; local/test behaviour is byte-for-byte the old one |
| 2 — caller cutover (operator) | `BLOCKED_REAL_ENV` (migration filing: HOLD, orchestrator) | **apply migration `0258_model_serving_shared_state` before rolling the gateway** (§3.8); mount projected tokens (audience per scope) on ai-svc / platform-admin / runner Job; publish the trust ConfigMap (cluster JWKS + mirrored GitHub JWKS); `--trust-check` must report `sharedState.status: ok`; set gateway `MODEL_SERVING_AUTH_MODE=dual` + `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC` (≤ 30 days); soak: `auth_decision` lines with `authMode=static` must go to zero | set mode back to `static` **only outside production**; in production the rollback lever is `dual` with an *earlier or later* sunset (still ≤ 30 days) — see §5; the migration is additive and has a reviewed down file |
| 3 — enforcement (operator) | `BLOCKED_REAL_ENV` | `MODEL_SERVING_AUTH_MODE=identity`; remove `INTERNAL_SERVICE_TOKEN` from the gateway's secrets | within the window: set `dual` + the original sunset again (static callers resume until the sunset) |
| 4 — decommission | after the sunset | delete the static secret from every caller; leave `static` mode for local development only | none (the secret no longer exists) |

## 5. Rollback within the timed window

The window is `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`. Until that instant:

1. `MODEL_SERVING_AUTH_MODE=identity` → `dual` re-admits static callers
   immediately (rolling restart of the gateway; no client change).
2. A caller whose projected token is broken is visible as a rejected
   `auth_decision` with a specific reason; fixing the mount is the repair,
   the static path is the bridge.
3. After the sunset, `dual` refuses static with `static-token-sunset`; the
   only rollback is a **new, reviewed sunset** (a config change the validator
   bounds to 30 days) — there is no silent re-opening.

`static` mode is never a production rollback: the validator refuses boot and
the verifier refuses per request.

## 6. Operator procedure (cluster; not executable here)

### 6.0 Provision the shared tables (before any gateway rollout on identity/dual)

```
pnpm --filter @aivo/db run db:migrate      # includes 0258_model_serving_shared_state once the orchestrator files it
```

Without it a production gateway refuses every single-use operation
(register/promote/rollback/kill-switch → 503 `replay-store-unprovisioned`)
and reports the runtime kill switch as `unprovisioned` — visible, never
silent (§3.8).

### 6.1 Preflight (in the gateway Pod, or any Pod with the trust mount and `DATABASE_URL`)

```
python -m model_serving_svc.workload_identity --scopes
python -m model_serving_svc.workload_identity --trust-check      # exit 0 = every issuer's keys loaded, posture consistent, sharedState.status == ok
python -m model_serving_svc.config_validator                      # PASS in production requires identity/dual posture + DATABASE_URL
```

### 6.2 Publish the trust document and the cluster JWKS

```
kubectl get --raw /.well-known/openid-configuration | jq -r .issuer      # → "issuer" in trust.json
kubectl get --raw /openid/v1/jwks > jwks.json                            # during rotation this holds BOTH keys
curl -fsSL https://token.actions.githubusercontent.com/.well-known/jwks > github-jwks.json   # CI OIDC issuer (mirrored: the gateway has no egress)
kubectl -n aivo-prod create configmap model-serving-workload-trust \
  --from-file=trust.json --from-file=jwks.json --from-file=github-jwks.json \
  --dry-run=client -o yaml | kubectl apply -f -
```

**Deploy hold until this exists.** `model-serving-svc` is a
`ci/components.json` component whose `deployPrerequisites` names this
ConfigMap. `scripts/deploy/deploy-from-manifest.sh` checks for it in the
target namespace before every install and, while it is absent, HOLDS the
release (a `::warning` in the deploy log, `held:` in the summary, every other
service still rolls) instead of installing pods that can never mount it —
Deploy — Staging #717 wedged the whole backend rollout that way. The first
deploy after the ConfigMap exists installs the gateway. Run the same recipe
per environment with that environment's namespace (`aivo-staging` /
`aivo-prod`) and ServiceAccount subjects in `trust.json`.

The gateway re-reads each `jwksFile` on mtime change and — rate-limited to
one attempt per `jwksMinRefreshSeconds` — on an unknown `kid` or when the
periodic refresh is due, and `trust.json` on mtime change — no restart.
**Rotation without downtime** = update the ConfigMap with both keys → wait
for the kubelet ConfigMap sync (≤ `syncFrequency`, default 1 min) → rotate the
signer → update again with only the new key. Tested end-to-end with a fixture
issuer (`test_rotation_without_downtime`). Refresh the GitHub mirror on the
same cadence as any other trust change (GitHub rotates its OIDC signing keys
rarely; an unknown `kid` from the release pipeline is the signal).

### 6.3 Mount the callers' projected tokens

Rendered and kubeconform-validated values/manifests live in
`docs/aivo-model-program/evidence/cc-05/k8s/`:

- `ai-svc.values.cc05.yaml` — `serviceAccountToken` source with
  `audience: model-serving:invoke`, `expirationSeconds: 600`, plus
  `AIVO_WORKLOAD_TOKEN_FILE`.
- `model-serving-svc.values.cc05.yaml` — gateway env + `model-serving-workload-trust`
  ConfigMap mount (layers on CC-09's `values-*-model-serving-svc.yaml`).
- `training-campaign-job.cc05.yaml` — dedicated `training-campaign-runner`
  ServiceAccount, projected token with `audience: model-serving:campaign.run`.
- `platform-admin.cc05.patch.yaml` — two projected sources (`model-serving:read`,
  `model-serving:program.govern`); **applied** as
  `infra/k8s/web/platform-admin/base/platform-admin.cc05.patch.yaml` (kustomize
  `patches:` entry in the base kustomization; the container is `app`, the
  base's container name — the evidence copy's `web-platform-admin` name renders
  a second, imageless container instead of merging). The TS proxy reads the
  files per request and sends `Authorization: Bearer` (§3.7). Rendered through
  both overlays with `kustomize build` + kubeconform (4/4 valid each).
- Release pipeline: request a CI OIDC token per operation with
  `audience: model-serving:<scope>` (`binding.register` per ladder step,
  `promote` for canary/production, `rollback`), and grant the environment
  subject in `trust.json`. Every one of these scopes is single-use: one token,
  one operation.

### 6.4 Cutover checklist

0. Migration `0258_model_serving_shared_state` applied (§6.0);
   `--trust-check` reports `sharedState.status: ok` and both tables `ok`.
1. Trust ConfigMap published (cluster JWKS + GitHub JWKS mirror);
   `--trust-check` exit 0 in the gateway Pod.
2. Every caller mounts its token; the audit log shows `authMode=identity`
   for it (`kubectl logs deploy/model-serving-svc | grep auth_decision`).
3. Gateway: `MODEL_SERVING_AUTH_MODE=dual`, `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`
   ≤ 30 days out. Soak until `authMode=static` acceptances are zero for a full
   window (the readiness/console proxy included).
4. Gateway: `MODEL_SERVING_AUTH_MODE=identity`; remove `INTERNAL_SERVICE_TOKEN`
   from the gateway's env. Confirm `GET /api/model-serving/health` reports
   `"authMode": "identity"` and that a static header now answers 401.
5. After the sunset: delete the static secret from the callers; record the
   change in the release evidence.

## 7. Acceptance mapping (all proven by tests in this repository)

| Criterion | Proof |
|---|---|
| Inference identity cannot mutate deployments | `test_privilege_escalation_invoke_identity_cannot_mutate` (unit, ×5 scopes; HTTP, ×6 routes), `…cannot_mint_its_way_up` |
| Deployment identity cannot invoke unless separately granted | `test_deployment_identity_cannot_invoke_unless_separately_granted` (unit + HTTP) |
| Static tokens refused in production after cutover | `test_static_token_is_refused_in_production_after_cutover`, `test_static_mode_cannot_even_boot_in_production`, `test_static_token_after_sunset_in_dual_mode_is_refused`, validator `PROD-AUTH-STATIC` |
| Rotation without downtime | `test_key_rotation_overlap_then_retirement`, `test_rotation_without_downtime` (HTTP), `test_unknown_kid_refresh_is_rate_limited`, `test_jwks_fetch_failure_keeps_last_good_keys`, **`test_periodic_refresh_with_the_issuer_down_is_rate_limited`, `test_initial_jwks_load_failure_is_rate_limited_and_fails_closed`, `test_scope_dependency_runs_in_the_threadpool`** (review P1) |
| Negative suite complete; secrets never in logs | `tests/test_auth_negative_suite.py` (evidence `auth-negative-suite.json`), `test_audit_log_records_decisions_without_bearer_material`, `test_no_bearer_material_ever_reaches_the_logs`, ai-svc `test_bearer_material_never_reaches_the_logs` |
| Replay refused inside the clock-skew grace (review P1) | `test_single_use_token_cannot_be_replayed_inside_the_clock_skew_grace` (unit + HTTP), `test_replay_cache_is_bounded_and_fails_closed`, `test_registry_store_keeps_a_jti_until_the_skew_deadline_then_prunes` (PostgreSQL) |
| Single-use assertions consumed on EVERY replica (review P1) | `test_consumed_jti_is_refused_on_every_replica`, `test_http_single_use_token_consumed_by_the_app_is_refused_on_another_replica`, `test_unprovisioned_store_refuses_single_use_operations_and_is_reported`, `test_unavailable_store_refuses_single_use_operations` (PostgreSQL); `test_process_local_replay_store_is_disclosed`; validator `PROD-AUTH-SHARED-STATE` |
| Kill switch stops EVERY replica, never claims what it cannot deliver (review P1) | `test_kill_switch_engaged_on_one_replica_stops_inference_on_every_replica`, `test_http_kill_switch_over_the_registry_reaches_a_second_replica`, `test_kill_switch_store_failure_is_disclosed_never_claimed`, `test_last_known_kill_switch_state_is_served_only_within_the_staleness_bound`, `test_unprovisioned_kill_switch_store_keeps_the_env_lever_and_is_reported` (PostgreSQL); `test_health_and_kill_switch_disclose_process_local_state` |
| Anonymous reads end with the static window; trust errors not disclosed (review P2) | `test_dual_mode_anonymous_reads_end_with_the_static_window` (unit + HTTP), `test_trust_document_problems_are_not_disclosed_to_the_caller` (unit + HTTP) |

## 8. Residual risks and follow-ups (honest)

- **Cluster cutover not performed** (`BLOCKED_REAL_ENV`): no cluster, no
  issuer, no projected tokens exist in this environment. Every command in §6
  is the operator's to run; nothing was simulated as PASS.
- **The release pipeline** still sends the static token (its workflow is
  outside this mission); it is covered by the `dual` window and must be cut
  over before Phase 3. The **platform-admin proxy** now presents workload
  identity (§3.7); a pod without the projected mount shows up in the gateway's
  `auth_decision` log as `audience-foreign` rejections (dual/identity) rather
  than working silently.
- **Kubernetes `jti`**: projected tokens carry `jti` on ≥ 1.30
  (`ServiceAccountTokenJTI`); on older clusters single-use scopes must use CI
  OIDC tokens or `kubectl create token --audience … --duration 10m` (which
  mints a fresh `jti` per invocation).
- **Migration `0258_model_serving_shared_state` is filed by the orchestrator**
  (CC-05 holds no pre-assigned number; the rendered files and the journal
  entry are in the mission report's `orchestratorActions`). Until it is
  applied, a production gateway on `identity`/`dual` refuses single-use
  operations (503 `replay-store-unprovisioned`) and reports the runtime kill
  switch as `unprovisioned` (env lever unaffected) — HOLD, visible, never
  silent.
- **Kill-switch convergence** is bounded by the 2 s read cache, and a
  registry outage longer than 60 s makes invoke fail closed
  (`kill-switch-state-unavailable`). Both bounds are constants in
  `kill_switch.py`; invoke cannot serve without the registry anyway (bindings
  are read per call), so the fail-closed window adds no new outage mode.
- **Replay for reusable scopes** (`invoke`, `read`, `campaign.run`,
  `program.govern`) is bounded by ttl (600 s projected tokens recommended),
  not by single use — by construction of projected tokens. A per-request
  proof-of-possession (DPoP-style) would need caller-side keys and is a
  separate design.
- **`internal_context.py`** (HMAC call-context: tenant boundary, learner
  scope, task) remains unwired; it answers "on whose behalf", this module
  answers "which workload". Wiring the call-context assertion into the
  invoke route is CC-10's request-controls work.
- The gateway's own signature verification is pure Python (see
  `jws_verify.py` for why); ES256 costs ≈ 3.6 ms and RS256 ≈ 0.2 ms per
  verification on this CPU, and a bounded verified-claims cache makes
  steady-state cost negligible. Swapping in `cryptography` when the toolchain
  fixes its Rust binding is a one-function change with the OpenSSL
  known-answer tests as the guard.

## 9. Human delegation, capability allowlist and worker credentials (C02: implemented)

### 9.1 The finding

CC-05 bound every governance call to a **workload** identity — which proves
the calling *service* — while the routes kept trusting `body.actorId` for the
*human*, and the two-person rules compared those body values. The
platform-admin BFF forwarded any body with the console's `program.govern`
token, so any platform session that could reach the BFF could name any uuid
as the approver, qualifier or revoker. C02 closes that on both sides and adds
an identity exchange for standalone (RunPod) training workers, which have no
projected token.

### 9.2 Human delegation assertion (BFF → gateway)

For every allowlisted governance mutation the BFF (`apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts`)
mints a **60-second RS256 JWS** from the *validated session* with the same
`JWT_PRIVATE_KEY` as the access-token re-mint (`lib/auth/mint.ts`
`mintHumanDelegation`) and sends it as `x-aivo-human-delegation`:

| claim | value | bound to |
|---|---|---|
| `iss` | `aivo:platform-admin` | a trust-document issuer entry (its JWKS) |
| `sub` | session `userId` (uuid) | the row actor; the two-person comparand |
| `aud` | `model-serving:human-delegation` | never a workload scope |
| `act` | operation id (e.g. `model_program.manifest.decide`) | the route's own operation |
| `htm` / `htu` | `POST` / upstream path without query | `request.method`, `request.url.path` |
| `bh` | `sha256:<hex>` of the **exact body bytes forwarded** | raw bytes the gateway received |
| `role`, `sid` | session role, login-session id | capability matrix; step-up session binding |
| `sut` | `sha256:<hex of x-step-up-token>` (step-up operations) | the forwarded grant |
| `jti`, `iat`, `exp` | single use, ≤ 60 s (verifier ceiling 120 s) | the shared replay store |

The gateway (`services/model-serving-svc/src/model_serving_svc/human_delegation.py`)
verifies: signature via the same JWKS/rotation/revocation machinery as
workload tokens → audience → time window with bounded skew and ttl ceiling →
`sub` is a uuid → `act` equals the operation the **route** declares →
`htm`/`htu` → `bh` recomputed over the raw request body → `jti` single use
(registry `model_serving_consumed_jti` on every replica; 503 when the store is
unusable) → role holds the capability → for step-up operations `sut` matches
the presented `x-step-up-token` **and** identity-svc
`/api/auth/step-up/verify-internal` accepts it (scope `config:update`,
subject, role context, `sid`, single-use jti — the fleet's one step-up
authority). A body `actorId` that disagrees with `sub` is refused
(`actor-substitution`); plain `x-aivo-user` / `x-aivo-active-role` headers are
recorded for diagnostics and never authorize.

**Why the raw body bytes.** The BFF forwards the canonical JSON it hashed
(sorted keys, compact separators) and the gateway hashes the bytes as
received. Re-serialising the parsed dict in Python would re-open
cross-language differences (`1e-7` vs `1e-07`, astral key order) — so it is
deliberately not done. `MODEL_SERVING_SVC_URL` must therefore be the
gateway's mounted base including `/api/model-serving`, exactly as the
Kubernetes Job's `AIVO_MODEL_PROGRAM_URL` is, so `htu` equals the gateway's
`request.url.path`.

Modes — `MODEL_SERVING_HUMAN_DELEGATION_MODE`: `required` (default in `dual`
and `identity`) or `optional` (default in `static`; body `actorId` accepted
and recorded as `user-unverified:<id>`; **local/test only** — refused per
request in `dual`/`identity` and at boot in production, validator condition
14 `PROD-HUMAN-DELEGATION-OPTIONAL`). Condition 15
`PROD-STEP-UP-VERIFIER-UNCONFIGURED` refuses a production boot whose trust
document trusts `aivo:platform-admin` without `IDENTITY_SVC_URL` +
`INTERNAL_SERVICE_KEY`.

### 9.3 Capabilities, roles and the BFF allowlist

`@aivo/security` gained `model_program.read | author | approve | qualify |
operate | revoke` (permissions `model_program:*`; read rides `ai:read`) and
HIGH_RISK_OPERATIONS entries for approve / qualify / revoke (scope
`config:update`). Baseline matrix (pinned by
`packages/security/tests/platform-capabilities.test.ts` and mirrored in
`human_delegation.CAPABILITY_ROLES`, pinned against the TypeScript sources by
`tests/test_bff_governance_separation.py`):

| capability | roles |
|---|---|
| `model_program.read` | PLATFORM_ADMIN, DEVOPS, ENGINEERING, SECURITY, MARKETING |
| `model_program.author` | PLATFORM_ADMIN, DEVOPS |
| `model_program.operate` | PLATFORM_ADMIN, DEVOPS |
| `model_program.approve` (step-up) | PLATFORM_ADMIN |
| `model_program.qualify` (step-up) | PLATFORM_ADMIN |
| `model_program.revoke` (step-up) | PLATFORM_ADMIN, SECURITY |

SALES, SUPPORT, MARKETING, CUSTOMER_CARE and FINANCE hold **no** mutation;
ENGINEERING stays read-only (the existing "manages nothing by default"
policy; granting it author/operate is a separate decision that would edit the
pinned matrix). The BFF proxies **only** the allowlist in
`lib/platform-api/model-program-operations.ts` (GET on `model-program/**`,
`deployments`, `readiness`, `capability-registry`; the POST table in that
file; campaign transitions by `toStatus`: approved → approve, qualified /
rejected → qualify, queued / cancelled / staging / canary → operate). Every
other model-serving path or verb — deployment registration/promotion,
rollback, kill switch, the runner protocol, invoke, PUT/PATCH/DELETE — is
`404 OPERATION_NOT_ALLOWED` and never forwarded; the console token is never
broadened to `promote` / `binding.register` / `kill-switch`. A step-up
operation without a presented grant answers the fleet marker
`401 { error: "step_up_required", scope: "config:update", operation }`.

### 9.4 Direct automation

A workload may carry `automationOperations: [...]` + `automationActorId:
<users.id>` on its trust-document grant (requires `program.govern`). It then
acts as `service:<subject>` for exactly those operations; the parser refuses
human-only decisions structurally (manifest / base-model / source-card /
release decisions, draft → approved, evaluating → qualified / rejected, the
ladder promotions) and `transition_campaign` refuses any
`HUMAN_ONLY_TRANSITIONS` edge for an automation principal even when the
target state is grantable (e.g. `staging` for the SLO-halt demotion).

```json
{ "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:production",
  "scopes": ["program.govern", "binding.register", "promote", "rollback"],
  "automationOperations": ["model_program.dataset_release.seed",
                           "model_program.campaign.transition.queued",
                           "model_program.campaign.transition.staging"],
  "automationActorId": "<uuid of the pipeline's users row>" }
```

### 9.5 Worker credentials for standalone (RunPod) workers

`POST /internal/model-program/campaigns/claim` (scope `campaign.run`) now also
returns `workerCredential: { token, expiresAt, audience:
"model-serving:campaign.run", campaignId, attempt, runnerId }` — an
HMAC-SHA256 token keyed by `MODEL_SERVING_WORKER_CREDENTIAL_KEY` (control
plane only; ≥ 16 bytes; absent ⇒ `workerCredential: null` with
`workerCredentialReason`, Kubernetes callers unaffected), bound to campaign
id, attempt, runner id, jti and `exp = min(lease × 4, 6 h)`. heartbeat /
suspend / complete / fail accept EITHER the `campaign.run` workload token OR
`Authorization: AivoWorker <token>` for **that** campaign and attempt;
heartbeat rotates the credential with overlap; complete / fail retire the
presented jti (`worker-credential-consumed`); `claim` presented with a worker
credential is a targeted re-claim of the bound campaign (restart / resume)
that bumps the attempt and reissues. A credential can never reach a
governance or read route (the scheme is not a bearer).

Bootstrap (RunPod Secure Cloud; the Pod holds neither the RunPod API key nor
`AIVO_TRAINING_RUNNER_TOKEN`):

1. From the control plane, with a `campaign.run` identity (e.g. `kubectl create
   token training-campaign-runner -n aivo-ml --audience model-serving:campaign.run
   --duration 10m`), call `claim` with the Pod's intended `runnerId`; keep the
   `workerCredential` document (never print it).
2. Store it as a RunPod secret; reference it in the Pod template as
   `AIVO_WORKER_CREDENTIAL={{ RUNPOD_SECRET_<name> }}` and set
   `AIVO_WORKER_CREDENTIAL_FILE=/run/aivo/worker-credential.json`
   (`ml/src/aivo_ml/campaign.py` seeds the file from the variable once,
   presents the credential, and writes every rotation back atomically).
3. On the Pod, `python -m aivo_ml.campaign --once …` performs the targeted
   re-claim and runs; a restart resumes with the newest credential on disk.

### 9.6 Operator inputs (names only)

| where | input |
|---|---|
| trust ConfigMap `model-serving-workload-trust` | issuer entry `{"issuer": "aivo:platform-admin", "jwksFile": "/var/run/aivo/workload-trust/platform-admin-jwks.json", "algorithms": ["RS256"], "maxTokenTtlSeconds": 120}`; `platform-admin-jwks.json` built from the platform-admin `JWT_PUBLIC_KEY` with `kid` = RFC 7638 thumbprint (or the value of `PLATFORM_ADMIN_DELEGATION_KID`) — e.g. `node --input-type=module -e "import * as jose from 'jose'; const k = await jose.importSPKI(process.env.JWT_PUBLIC_KEY, 'RS256', { extractable: true }); const jwk = await jose.exportJWK(k); jwk.kid = process.env.PLATFORM_ADMIN_DELEGATION_KID || await jose.calculateJwkThumbprint(jwk); jwk.use = 'sig'; jwk.alg = 'RS256'; console.log(JSON.stringify({ keys: [jwk] }));"` run where `jose` is installed (apps/platform-admin); optional `automationOperations` / `automationActorId` on the release pipeline's grant |
| model-serving-svc Deployment | `IDENTITY_SVC_URL`, `INTERNAL_SERVICE_KEY` (identity-svc verify-internal), `MODEL_SERVING_WORKER_CREDENTIAL_KEY`; leave `MODEL_SERVING_HUMAN_DELEGATION_MODE` unset (required) |
| platform-admin Deployment | `JWT_PRIVATE_KEY` (already required), `MODEL_SERVING_SVC_URL` ending in `/api/model-serving`, optional `PLATFORM_ADMIN_DELEGATION_KID` |
| registry | a `users` row per automation actor id named in a grant |
| RunPod | the worker-credential secret per Pod (§9.5) |

Preflight: `python -m model_serving_svc.workload_identity --trust-check`
reports `humanDelegationIssuer: configured`; `python -m
model_serving_svc.config_validator` covers conditions 14–15.

### 9.7 Compatibility and rollback

No schema change: governance rows keep their uuid actor columns (the
delegation `sub`, or the automation actor id); `training_campaign_events.actor`
becomes `user:<sub>` / `user-unverified:<id>` / `service:<subject>` and
`details` gains `requestingHuman`, `requestingHumanVerification`,
`executingService`, `operation`, `delegationJtiDigest`, `stepUpTokenDigest`
(runner events gain `executingRunner`, `runnerCredential`, `attempt`).
Existing approvals are untouched. Rolling back is redeploying the previous
images; removing the `aivo:platform-admin` issuer entry alone makes every
console mutation fail closed (`503 delegation-issuer-untrusted`) rather than
reopening the body-actor path. In `static` auth mode (local/test) the legacy
body `actorId` keeps working unchanged (optional mode is the default there).

### 9.8 Acceptance mapping

| criterion | proof |
|---|---|
| SALES/SUPPORT/read-only users denied at the BFF and the service | `bff-model-serving-allowlist.test.ts` role matrix; `test_bff_governance_separation.py::test_non_governance_roles_are_refused_for_every_mutation` (6 roles × 6 mutations) |
| actor / body / header substitution cannot satisfy separation | `test_two_person_rules_compare_the_verified_subject_not_the_body`, `test_body_actor_that_disagrees_with_the_delegation_is_actor_substitution`, `test_verified_delegation_passes_the_gate_and_is_audited` (header disagrees → diagnostics only) |
| expired / replayed / wrong-audience / wrong-path / wrong-body delegation fails | `test_verify_delegation_refuses_each_broken_binding` (12 cases), `test_broken_delegations_are_refused_over_http`, `test_delegation_is_single_use` |
| legitimate distinct reviewers succeed | `test_two_person_rules_compare_the_verified_subject_not_the_body` (author A / approver B), `test_qualifier_must_differ_from_author_and_approver_by_verified_identity` (qualifier C), `test_manifest_decision_two_person_rule_uses_the_verified_subject` |
| stolen worker token cannot govern / touch another campaign | `test_a_stolen_worker_credential_cannot_touch_another_campaign`, `test_worker_credential_cannot_reach_governance_or_reads`, `test_stale_attempt_wrong_runner_expired_and_foreign_credentials_are_refused`, `test_fail_retires_the_presented_credential` |
| automation cannot invent a human or take a human-only decision | `test_automation_grant_acts_as_the_service_and_never_decides`, `test_automation_cannot_take_a_human_only_transition_edge`, `test_trust_document_refuses_malformed_automation_grants` |
| audit distinguishes requesting human, executing service and evidence; no secrets logged | event `details` assertions above; `test_no_delegation_or_step_up_material_reaches_the_logs`; `test_claim_issues_a_worker_credential_bound_to_the_attempt` (token never logged) |
| console token never broadened | `model-program-operations.test.ts` / `bff-model-serving-allowlist.test.ts` denied lists (deployments, rollback, kill switch, runner protocol, invoke, non-POST) |

### 9.9 Follow-ups (honest)

- The console's licence decide / revoke island (`LicensesCardsClient.tsx`)
  does not yet drive `useStepUp`; in `required` mode those two actions answer
  `step_up_required` until it adopts operation keys `model_program.approve` /
  `model_program.revoke` (the BFF and bffMutate already speak the marker).
- `bff-model-serving-identity.test.ts` and
  `test_auth_negative_suite.py::test_campaign_runner_identity_is_narrow` pin
  the pre-C02 contract (console workload token alone passes; decide without a
  grant succeeds) and must be updated to the delegation contract.
- Live cutover remains `BLOCKED_REAL_ENV`: no cluster, identity-svc or RunPod
  Pod exists in this environment; nothing here was simulated as PASS.
