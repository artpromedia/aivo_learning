---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Model plane in staging and production — root cause, fix, and run package (P02)

**Status (2026-09-23): code-complete in this change; NOT deployed, NOT measured, NOT
stage-authorized.** Every live step below is `BLOCKED_REAL_ENV` from the environment that
produced this note (no cluster, secret, registry or GitHub-dispatch access). Nothing here is a
production GO, a traffic decision, or a lifted serving ceiling.

Sanitized: no credentials, connection strings, database hosts, SQL text or raw server output
appear below — exception classes, SQLSTATEs, run/job IDs, image digests, repository paths and the
in-cluster service names already committed in the Helm values only.

## 1. What was observed

| Evidence | Observation |
| --- | --- |
| Model Production Readiness Audit **35845416553** (staging, job 107130278107, head `125545ab`) | Deployment 2/2 Ready, generation 127, image `ghcr.io/artpromedia/aivo-model-serving-svc@sha256:c9469b576e10b3d76719656e3f08d57164a7f06bc2649aef2c476c72ccc7bc91`. `health` 200 (`registryConfigured: true`, `authMode: dual`, `replicaLocalState: false`); operator readiness **500**; binding readiness **500**; dataset-release list `UNAVAILABLE` with **no HTTP status**. Whole observation step 4.6 s, so no read reached the collector's 10 s timeout. |
| Model Production Readiness Audit **35845313162** (production, job 107129939427) | `cluster-read-not-found:deployment` for `model-serving-svc` in `aivo-prod`. |
| Deploy — Staging **35807434495** (head `966512ff`, build run 35805408074), deploy-backend job 107012062387 | `helm deploy model-serving-svc (ghcr.io/artpromedia/aivo-model-serving-svc@sha256:c9469b57…)`, release revision 125, rolled out; summary `deployed: … model-serving-svc …`, `held: <none>`. |
| Deploy — Production **35136952736** (head `4b35f09a`, 2026-09-16), deploy-backend job 104932656931 | Summary: `held: model-serving-svc (missing configmap/model-serving-workload-trust)`. This is the most recent production deploy run (#103); none has run since. |
| Deploy — Staging **35769424638** (head `653ebd6e`) | Import-time `IndexError: 5` crash loop (guardrails/policy.py `parents[5]`), fixed in `bb496d41`. Superseded, but the same defect class recurs below. |

### Image ↔ source mapping (as far as the repository proves it)

- The staging digest `sha256:c9469b57…` is the one Deploy — Staging 35807434495 installed from
  the release manifest of build run 35805408074 for commit `966512ff`; the audit observed the
  same digest.
- `git diff 966512ff 125545ab -- services/model-serving-svc ml docker packages/skill-graphs/data infra/helm packages/db`
  is **empty**: the deployed gateway's source, Dockerfile, chart values and migrations are
  byte-identical to current main at `125545ab`. Reproducing current main therefore reproduces
  the deployed image's code.
- Not proven here: the manifest artifact and image attestation of build 35805408074 were not
  downloaded or verified from this environment.

## 2. How it was reproduced

- **Database**: a disposable PostgreSQL 16 database migrated with the real chain
  (`pnpm --filter @aivo/db run db:migrate`): 296 journal entries applied through
  `0295_campaign_job_kind_progress`; every relation the four audited reads touch is present —
  `model_scorecards` (0176), `model_deployment_bindings` (0201), `training_campaigns` (0214),
  `dataset_releases` + children (0256), `model_serving_kill_switch` / `model_serving_consumed_jti`
  (0258). The non-bypassing `app_runtime` role holds SELECT on all of them through 0106's default
  privileges.
- **Image layout**: the gateway was run from a tree staged exactly as
  `docker/Dockerfile.python-service` lays out `/app` (only `src/`, the coverage matrix and the
  skill catalogue), bind-mounted in a private mount namespace at a root-level directory so every
  module sits at the image's path depth (`/…/src/model_serving_svc/operator_status.py` has four
  ancestors, as `/app/src/…` does). `aivo_ml` was installed non-editable into site-packages, as
  in the image (CI installs it editable, which hides depth defects).
- **Environment shape**: `values-staging.yaml` + `values-staging-model-serving-svc.yaml`
  non-secret keys (`NODE_ENV=staging`, `MODEL_SERVING_AUTH_MODE=dual` with no sunset,
  `MODEL_SERVING_GUARDRAILS=strict`, coverage matrix path, runtime URLs, trust-file path).
- **Reads**: the real collector (`scripts/ci/model-production-readiness.mjs` `collectAudit`)
  with only the cluster reads and tunnel stubbed — the same four GETs, anonymous, dual-mode,
  `redirect: "error"`, 10 s timeout.

### Results (before → after this change)

| Registry posture | Operator readiness | Binding readiness | Dataset releases | Health |
| --- | --- | --- | --- | --- |
| Healthy, migrated | **500 `IndexError: 4`** → 200, four results HOLD/BLOCKED | 200 → 200 (+ explicit ceiling HOLD) | 200 → 200 | 200 |
| Tables absent (database never migrated) | 500 → 200 BLOCKED_REAL_ENV `registry-schema-missing` + correlation id | **500** (`UndefinedTable`, traceback with SQL text) → 503 `registry-schema-missing` + id | **500** → 503 `registry-schema-missing` + id | 200 (store `unprovisioned`) |
| Connection refused | 500 → 200 BLOCKED `registry-database-unreachable` | 500 → 503 typed | 500 → 503 typed | 200 (store `unavailable`) |
| Role without grants / wrong password / missing database | 500 → BLOCKED under `registry-permission-denied` / `-auth-failed` / `-database-missing` | 500 → 503 typed | 500 → 503 typed | 200 |
| Registry address that blackholes packets | health, binding and dataset reads **status-less** (each hit the audit's 10 s timeout; 30 s total) → every read answers within the 3 s connect bound (12.4 s for all four), typed `registry-database-unreachable` | | | |
| Registry relations locked by a migration | reads **hang indefinitely** → 503 `registry-query-timeout` within the lock/statement bound | | | |
| Committed **production** env, production mode (operator inputs synthetic) | lifespan `assert_production_safe`: **6 × `HOSTED-ENDPOINT` → boot refused** → 0 violations, boots | | | |

Review of the first fix found three more gaps, fixed in this change (the "before" column here is
the first fix, not the deployed image):

| Registry posture | Operator readiness | Binding readiness | Dataset releases | Health |
| --- | --- | --- | --- | --- |
| Partial migration: every relation except `training_campaigns` | **200 "registry ok", `campaigns {0, 0, 0}`, no log line** → 200 BLOCKED_REAL_ENV `registry-schema-missing` + id, null counts | 200 | 200 | 200 |
| Role missing SELECT on `training_campaigns` only | **200 "registry ok", zero campaigns** → BLOCKED `registry-permission-denied` + id | 200 | 200 | 200 |
| Role missing SELECT on `model_scorecards` only | 200 `ledgerState: scorecard-ledger-unavailable` (no code, no id) → BLOCKED `registry-permission-denied` | 200 ledger-unavailable → **503 `registry-permission-denied`** + id | 200 | 200 |
| Role without CONNECT on the database (`REVOKE CONNECT … FROM PUBLIC`) | typed but **mislabelled `registry-database-unreachable`** → `registry-permission-denied` (log `failureClass: connect-privilege-denied`) | same | same | 200 |
| `DATABASE_URL` without a password | mislabelled `-unreachable` → `registry-database-auth-failed` (`password-missing`) | same | same | 200 |
| Warm pool, then the registry path goes **silent** (a relay stops forwarding but keeps both sockets open) | **every read blocked > 30 s, status-less** (libpq has no read timeout) → 200 BLOCKED `registry-database-unreachable` (`client-deadline-*`) | → 503 typed | → 503 typed | → 200, store `unavailable` |

The last row was also measured end to end: the real collector against the image-shaped gateway
(image path depth, staging env shape) whose `DATABASE_URL` pointed through a local relay frozen
after one warm audit. Health 200 (store `unavailable`), operator readiness 200 BLOCKED, binding
and dataset reads 503 `registry-database-unreachable`; each correlation id matched exactly one
sanitized log line (`failureClass: client-deadline-connect`, no traceback, no SQL); 15.3 s for
the whole audit, every read inside the collector's 10 s per-request deadline.

After each unhandled 500 the server closed the client connection (observed: the next request
arrived on a new connection); after a typed 503 the connection is reused.

## 3. Root causes

1. **Operator readiness 500 — proven.** `operator_status.evidence_root()` appended
   `Path(__file__).resolve().parents[4]`, the repository root in a checkout but one level past
   `/` in the image (`/app/src/model_serving_svc/operator_status.py` has four ancestors). Every
   `GET /api/model-serving/model-program/status/readiness` raised `IndexError: 4` before touching
   the database — deterministic on the deployed image, independent of registry state. Same defect
   class as the superseded `IndexError: 5`.
2. **Committed evidence not packaged — proven.** The operator read model reads seven committed
   evidence files; the image shipped only the coverage matrix, so even without (1) every result
   would read `truth-record-unavailable`.
3. **Registry failures escaped as 500 — proven mechanism; the exact staging class is not
   observable from here.** The binding-readiness and dataset routes let every database error
   escape unhandled (500, a traceback carrying SQL text into the pod log, then a dropped
   connection). The operator readiness route did the same after (1). The audit could not say
   which failure staging hits: it did not project the health store status and the 500 carried no
   code. What the evidence does constrain: the registry does not *hang* in staging (probes and the
   rollout succeeded, the audit finished in 4.6 s), so it is a fast failure — schema/relation
   missing, permission, authentication, missing database, refused/unresolvable host — or a
   data-dependent exception. The pods read `DATABASE_URL` from `aivo-common-env` (Vault
   `aivo-staging/platform` via ESO); the migration gate verifies the database named by the GitHub
   environment secret `DATABASE_URL`. The repository cannot prove those two name the same
   database — see the fingerprint step in §6.
4. **Status-less dataset read — cause inferred, not proven.** No server path returns without a
   status inside the observed window; the previous collector also discarded a status that had
   arrived whenever the body read failed. The observed order (two unhandled 500s, each followed by
   a server-side connection close, then a status-less read through `kubectl port-forward`) is
   consistent with the tunnel being lost; it cannot be verified without the cluster. A second
   mechanism that yields status-less reads exists — a registry path that goes silent under an
   established pooled connection blocks the read with no deadline (reproduced locally, §2) — but
   staging's whole observation took 4.6 s, well under the collector's 10 s timeout, so it is not
   what staging hit; it is closed anyway.
5. **Production NotFound — proven.** Not a naming or namespace error: `ci/components.json` names
   Deployment `model-serving-svc` in `aivo-prod`, and the audit read exactly that. The canonical
   installer (`deploy-production.yml` → `reusable-helm-deploy.yml` → `deploy-from-manifest.sh`,
   `only: node-service,python-service,ops-image`) HELD the release because the declared operator
   prerequisite `configmap/model-serving-workload-trust` did not exist in `aivo-prod`. No
   production deploy has run since, so the gateway was never installed there.
6. **The first production install would have crash-looped — proven by rehearsal.** Running
   `config_validator` in production mode over the committed `values-production.yaml` +
   `values-production-model-serving-svc.yaml` env (operator inputs synthetic) returned six
   `HOSTED-ENDPOINT` violations: the runtime URLs name the in-namespace balancers
   `aivo-runtime-balancer{,-tutor,-reasoner}.aivo-prod.svc.cluster.local:9090`, but
   `AIVO_MODEL_EGRESS_ALLOWLIST` listed only the inference replicas, and an explicit allowlist
   admits only its own hosts (the values comments claiming an in-cluster default were wrong). With
   `NODE_ENV=production` the lifespan raises on any violation, so even after the ConfigMap is
   published the install would have ended in CrashLoopBackOff, an atomic Helm rollback and the
   same NotFound. Staging never showed it: outside production the validator only warns. (Staging's
   balancer URLs are refused by both the code-half allowlist and the NetworkPolicy — invocations
   there fail closed; that is a staging-serving gap for the qualification work, not a boot
   blocker.)

## 4. What this change does

- `evidence_root()` walks ancestors (no fixed depth); a structural test bans `.parents[N]` in the
  service sources; container-depth tests reproduce the `IndexError: 4` without the fix.
- The python-service image packages the seven committed evidence files at their repository
  paths under `/app` (`.dockerignore` re-includes the one under `infra/`); a test fails if any
  `EVIDENCE_FILES` entry is not copied or is excluded from the build context.
- Registry access is **bounded**: libpq `connect_timeout` 3 s, `statement_timeout` 8 s,
  `lock_timeout` 5 s (session `SET`, never a startup option a pooler could refuse), pool checkout
  5 s — and, because libpq has no read timeout, a **client-side deadline on every wait on a
  registry socket** (psycopg2 wait callback, registry connections only): connect and pool
  pre-ping waits 3 s, statement waits the I/O bound `MODEL_SERVING_DB_IO_TIMEOUT_SECONDS`
  (default 9 s, never below `statement_timeout` + 1 s, so a slow statement still gets the
  server's typed cancel first). A read on a path that went silent answers within pre-ping +
  replacement connection = 6 s, or 9 s if the path froze mid-statement. TCP keepalives,
  `tcp_user_timeout` (= the I/O bound) and a 1800 s pool recycle
  (`MODEL_SERVING_DB_POOL_RECYCLE_SECONDS`) back this up at the socket layer; an explicit value
  in `DATABASE_URL` wins. All overridable by `MODEL_SERVING_DB_*` env with clamping.
  **Per request (hardening h1):** those bounds are per wait and per statement, so a
  slow-but-alive registry (each statement just under `statement_timeout`) still kept operator
  readiness running 52 s. The five audited reads (health, operator readiness, binding readiness,
  dataset releases, serving gate) now share ONE registry budget per request
  (`MODEL_SERVING_DB_REQUEST_BUDGET_SECONDS`, default 8 s): every registry wait is capped by what
  is left of it, and running out answers `registry-query-timeout` with `failureClass`
  `client-deadline-request`.
  **Scope of the session bounds:** `statement_timeout` / `lock_timeout` are set on EVERY pooled
  registry connection (one shared engine), not only on the audited reads. Write paths that take
  `FOR UPDATE` row locks (deployment registration/promotion/rollback, campaign and dataset-release
  transitions, source cards) therefore give up after 5 s of lock contention and answer the typed
  503 `registry-query-timeout` (app-level handler) where they previously waited without limit —
  the intended fail-closed behaviour; a caller retries, and a lock held that long is itself the
  incident to investigate. The per-request budget applies to the audited GETs only.
- Schema tolerance is **by SQLSTATE only**: operator status retries the pre-C07 campaign columns
  only on `undefined_column` (42703), and both readiness reads treat the scorecard ledger as
  `scorecard-ledger-unavailable` only when the schema lacks it (42P01/42703). A missing grant,
  a missing `training_campaigns`, a timeout or a lost connection is never absorbed into an
  empty-but-healthy answer.
- Registry failures are **typed**: a closed vocabulary (`registry-database-unconfigured`,
  `-unreachable`, `-auth-failed`, `-database-missing`, `registry-schema-missing`,
  `registry-permission-denied`, `registry-query-timeout`, `registry-pool-exhausted`,
  `registry-query-failed`). Binding readiness and dataset reads answer the service's existing 503
  `unavailable` envelope with that code and a server-minted `correlationId`; operator readiness
  answers its truthful document with the registry-derived results BLOCKED_REAL_ENV under the code
  (as it already did for an unconfigured registry), `registry: "unavailable"`, `registryError`,
  and null — never zero — campaign counts. One server log line per failure carries the same id
  with exception class, driver class, SQLSTATE and a closed `failureClass` only (which remedy
  applies when libpq gave no SQLSTATE — see §5). An app-level handler gives every other
  route the same typed 503 for availability failures and leaves integrity/data errors as errors.
  **Non-database failures (hardening h1):** the handlers above type database-class failures only.
  Any other exception on an audited read (a data shape, serialization or `aivo_ml` failure) now
  answers `500 {"detail":{"error":"internal-error","correlationId":"msreg-…"}}` — still a 500 and
  an audit blocker — and logs ONE line `audited_read_failed` under that id with the exception
  class and this service's own frames (`file:line:function`), never the message, locals or a
  traceback. The collector keeps the id as `endpoints.<route>.internalError.correlationId`.
- Pools outside any certified learner-traffic scope are explicit: binding-readiness rows for
  `aivo-tutor` (`internal_eval`) and `aivo-reasoner` (`adaptation_only`) carry the signed
  `ceiling` and `serving-ceiling-active`. Today **no pool is in a certified traffic scope**; a
  servable binding, a running pod or a successful dataset read does not change that.
- Dataset-release reads never substitute an empty list or invented counts for an unreadable
  registry; signed releases are untouched.
- The audit collector projects the typed code + correlation id of a 503, the health store status,
  the operator registry state, each pool's ceiling, and names status-less failures (`timeout`,
  `transport`, `redirect-refused`, `body-unreadable`, keeping a status that did arrive). It
  derives namespace/Deployment/prerequisites from `ci/components.json` and adds a read-only
  **inventory**: API-server fingerprint (an unsalted `sha256` prefix, never the URL — a
  correlation aid, NOT a secret: the committed server inventory names the single k3s control
  plane, so it is recomputable, and it is identical for staging and production when both use
  that API server; the namespace is the environment discriminator), presence of the
  Deployment and each prerequisite (`-o name` only), and `canonicalInstall`
  (`installed` / `held-missing-prerequisite` / `not-installed` / `unknown`), plus a
  `deploy-held:<kind>/<name>` blocker mirroring `deploy-from-manifest.sh`.
- **Production first install boots, with traffic held**: `values-production-model-serving-svc.yaml`
  lists the three in-namespace balancer hosts in `AIVO_MODEL_EGRESS_ALLOWLIST` (the code half of
  the NetworkPolicy's existing `app.aivo.dev/role: model-runtime` peer), and
  `tests/test_production_values_boot.py` runs the lifespan's own `assert_production_safe` over the
  committed production env on every CI run. The same file engages the durable env kill switch
  for every runtime-routed model (`aivo-educore`, `aivo-tutor`, `aivo-reasoner`): ai-svc already
  routes `aivo-educore` to the gateway in production and the production registry has never been
  observed, so installing the gateway must not be able to start learner traffic. Lifting a model
  is a separate reviewed change.
- CI: the real-Postgres suite runs in `model-program-integration` with `AIVO_REQUIRE_REAL_DB=1`
  (a missing or unmigrated database fails, never skips), together with the collector and
  install-path contract tests; `model-program-integration` is now a leg of the required `verify`
  fan-in.

## 5. Remediation by reason code (after the fixed image is deployed)

Find the one log line for an audit's `correlationId` — it is written only by the replica that
served the request, so read **every** replica (`kubectl logs deploy/…` reads ONE pod and misses
the line about half the time with 2 replicas):
`kubectl -n <ns> logs -l app.kubernetes.io/instance=model-serving-svc --prefix --since=2h --max-log-requests=10 | grep <correlationId>`
(the chart's selector labels; the line holds exception class, SQLSTATE and `failureClass` only —
or, for an `audited_read_failed` 500, exception class and frames only).

| Code (`failureClass`) | Operator action (read-only first) |
| --- | --- |
| `registry-schema-missing` | The gateway's database lacks registry relations: compare the DB fingerprint (§6 step 3) with the migration gate's database; if they differ, fix the ESO-sourced `DATABASE_URL`; if equal, run the canonical migration job. |
| `registry-permission-denied` (SQLSTATE 42501) | The pod's role lacks a grant on a registry relation (the Terraform-provisioned role owns the schema; a different role needs `app_runtime`-style grants via a reviewed migration). |
| `registry-permission-denied` (`connect-privilege-denied`) | The role authenticates but has no CONNECT on the database: a reviewed `GRANT CONNECT`, not a secret or network change. |
| `registry-database-auth-failed` (`password-missing` / `password-rejected` / `hba-rejected` / `role-missing` / `role-login-disabled`) | Repair the `aivo-common-env` secret via Vault + ESO (`password-missing`: the URL carries no password); `hba-rejected`: the server's access rules, not the secret. |
| `registry-database-missing` | `DATABASE_URL` names a database that does not exist on that server: fix the secret. |
| `registry-database-unreachable` (`connection-refused` / `host-unresolvable` / `connect-timeout` / `tls-failure` / `connection-limit` / `connection-lost`) | Network or server side: NetworkPolicy egress peer (`cnpg.io/cluster=<env>-pg`), DNS, TLS settings, the server's connection limit, a failover. |
| `registry-database-unreachable` (`client-deadline-connect` / `-ping` / `-io`) | The path accepted the connection but went silent (proxy, partition, lost node): check the database pods, the pooler and the NetworkPolicy; never raise the bounds to hide it. |
| `registry-query-timeout` | A lock holder (migration, long transaction); inspect `pg_stat_activity`, never raise the bounds to hide it. |
| `registry-query-timeout` (`client-deadline-request`) | The registry answers, but one audited read's round trips together exceeded its 8 s budget: a slow path (latency, a proxy) or a loaded database; check database load and the path, never raise the budget to hide it. |
| `registry-pool-exhausted` (`pool-checkout-timeout`) | Connection leak or saturation; inspect replica count and pool use. |
| HTTP 500 `internal-error` (log event `audited_read_failed`) | Not a database-class failure: the line names the exception class and the service frames. Fix the code path it names (data shape, serialization, packaged evidence); it is never a registry or grant change. |

## 6. Run package — `BLOCKED_REAL_ENV`

Nothing below was executed. Each step names its workflow, inputs and the evidence that closes it.

1. **Build** — merge this change; `Build & Publish Artifacts` for the merge SHA must publish a
   new `aivo-model-serving-svc` digest in `release-manifest`. Evidence: build run ID, digest.
2. **Staging rollout (canonical)** — `Deploy — Staging` (triggered by the build) must log
   `helm deploy model-serving-svc (…@sha256:<digest from step 1>)` and `held: <none>`.
3. **Registry identity (sanitized)** — from the staging gateway pod, print only a fingerprint of
   host/port/database/user of the runtime `DATABASE_URL`:
   `kubectl -n aivo-staging exec deploy/model-serving-svc -- python -c "import os,hashlib;from sqlalchemy.engine import make_url as m;u=m(os.environ['DATABASE_URL']);print(hashlib.sha256(f'{u.host}:{u.port}/{u.database}/{u.username}'.encode()).hexdigest()[:16])"`
   and compare with the same fingerprint of the GitHub `staging` environment `DATABASE_URL` used
   by `reusable-db-migrate.yml`. **That workflow step does not exist yet**: emitting the sanitized
   fingerprint from `reusable-db-migrate.yml` (never echoing the URL) is an open follow-up owned by
   the migration workflow, outside this change. Until it lands, an operator with access to the
   environment secret computes it locally with the same one-liner and records only the 16 hex
   digits. Equal ⇒ migrations reached the gateway's database.
4. **Staging audit** — dispatch `Model Production Readiness Audit` with `environment=staging`
   (P03 adds the required `candidate_sha`, `release_scope` and `required_pools` inputs and the
   authenticated read identity: `docs/ops/model-readiness-audit.md` §5–6).
   Expected: `inventory.canonicalInstall = installed`, a `clusterFingerprint`, the new image
   digest; `health.registryStoreStatus = ok`; operator readiness 200 with
   `registry = model-serving-svc.model_deployment_bindings` (or `unavailable` + `registryError`);
   binding readiness and dataset reads 200 (or a typed 503 with `unavailable.reasonCodes` +
   `correlationId`); no `httpStatus: null` without a `failure` class; pools
   `serving-ceiling-active`; exit code 2 (HOLD) — a green exit is not expected and is not the goal.
   Any typed 503: remediate per §5 and re-run. An `endpoint-http-error:<route>:500` means the
   failure was NOT a database-class one: take `endpoints.<route>.internalError.correlationId`
   from the report and read the `audited_read_failed` line across all replicas (§5 command) for
   the exception class and frames. If a 500 carries no `internalError` id, the gateway is not
   running this change's image — confirm the digest first. The binding-readiness 500 observed in
   staging is typed this way only if the fixed image is deployed; its class is still unknown.
5. **Production prerequisites** (operator, `aivo-prod`):
   `docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md` §6.0–6.2 — migrations current
   (the production `verify-migrations-current` gate), `aivo-common-env` `DATABASE_URL` present,
   and the `model-serving-workload-trust` ConfigMap published from the production cluster's JWKS
   with `aivo-prod` ServiceAccount subjects. Before it exists, a production audit must report
   `inventory.canonicalInstall = held-missing-prerequisite` with
   `deploy-held:configmap/model-serving-workload-trust`; after, `not-installed`.
   The committed dual-mode sunset is `2026-10-14T00:00:00Z`: an install after it boots (the
   validator only refuses a missing or >30-day sunset) but anonymous reads then answer 401, so the
   audit reports `AUTH_REQUIRED` until the identity-mode read path (P03) is in place; extending the
   sunset needs a new reviewed date, never an edit to pass the audit.
6. **Production install (canonical, reviewer-gated)** — dispatch `Deploy — Production` with
   `git_sha=<staging-certified SHA from steps 1–4>`; its `deploy-backend` job must log
   `helm deploy model-serving-svc (…@sha256:<same digest>)` and not list it under `held:`. The
   gateway boots with `AIVO_MODEL_KILL_SWITCH=aivo-educore,aivo-tutor,aivo-reasoner`: no learner
   traffic.
7. **Production audit** — dispatch the audit with `environment=production`. Expected:
   `inventory.canonicalInstall = installed` and `inventory.namespace = aivo-prod` — the namespace is
   the environment discriminator; the `clusterFingerprint` is only a correlation aid and is the
   SAME as staging's whenever both kubeconfigs name the one k3s API server listed in
   `docs/devops/server-inventory.md` — typed reads as in
   step 4, `productionAuthorized` HOLD, pools `serving-ceiling-active`, and `health.killSwitch`
   listing the three held models (read from the service directly; the collector does not project
   it yet).
8. **Traffic activation — out of scope for P02.** Removing a model from the production lever
   requires its own reviewed change citing the step-7 audit, the model's signed stage decision
   within its serving ceiling, and the P01 promotion verdict. Required-pool servability,
   measured runtime identity and canary evidence belong to P03/P10.

### Sanitized cluster-identity inventory (manual, read-only)

```
kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | sha256sum | cut -c1-16
kubectl -n aivo-prod get deployment,service model-serving-svc -o name
kubectl -n aivo-prod get configmap model-serving-workload-trust -o name
helm -n aivo-prod history model-serving-svc --max 5 -o json | jq -r '.[] | "\(.revision) \(.status)"'
```

The first line prints the same 16 hex digits the audit reports as
`inventory.clusterFingerprint` (after `sha256:`). It is not secret (an unsalted hash of a URL whose
host is committed) and it does not tell staging from production on a shared API server — record
it as a correlation aid next to the namespace. Record the fingerprint, names and statuses only —
never the server URL, object contents or kubeconfig.

## 7. States

| State | Value |
| --- | --- |
| code-complete | yes — this change, with the tests listed in §4, plus the hardening-h1 residuals (per-request registry budget, sanitized 500 for non-database failures on audited reads, registry deadlines kept under a foreign psycopg2 wait callback, runtime-role and slow-registry real-DB regressions) |
| integrated | hardening integration branch only — not merged to `main` |
| deployed | no — staging still runs `sha256:c9469b57…`; production has no gateway |
| measured | no — no audit has observed the fixed image |
| stage-authorized | no — no model stage, traffic or ceiling decision is made or implied |
