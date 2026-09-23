# Model readiness: probes, the serving gate and the authenticated audit (P03)

Release review 2026-09-23, prompt P03 / finding F3. Builds on P02
(`docs/ops/model-plane-p02-root-cause.md`). This note is the operator reference for
what each readiness signal proves, what blocks GO, the identity the audit uses, and the
run package that must be executed in the real environment.

| State | Value |
| --- | --- |
| code-complete | yes — branch `wf/p03` (tests listed in §7) |
| integrated | no — not merged to `main` |
| deployed | no — no image with these changes has been built or rolled out |
| measured | no — no fresh audit, serving-gate or probe evidence from a cluster |
| stage-authorized | no — nothing here authorizes a stage, traffic or training |

## 1. Evidence this answers

| Evidence | Observation | What was wrong |
| --- | --- | --- |
| Model Production Readiness Audit **35845416553** (staging, job 107130278107) | 2/2 replicas Ready, health 200, operator readiness 500, binding readiness 500, dataset read status-less | The readinessProbe was the shallow health route, so a replica that could not read its registry stayed in the Service |
| Model Production Readiness Audit **35845313162** (production, job 107129939427) | `cluster-read-not-found:deployment` | Correctly not GO; the report could not say why (P02 added the inventory) |
| Constructed probe (review §5) | `auditExitCode` returned 0 with zero ready replicas, `registryConfigured=false` and both pools unservable | The GO predicate was "four endpoints observed + four summary PASS values" |
| Audit workflow (review F3; job 107130278107 log) | `kubeconfig written to /home/runner/.kube/config`; the cleanup ran `rm` only `if [[ -n "${KUBECONFIG:-}" … ]]` with `KUBECONFIG` unset; the report carried `"access": "…anonymous-service-reads…"` and `"blockers": []` beside two HTTP 500s | No authenticated observation; the credential was never removed; a 500 left no blocker |

## 2. Three signals, three questions

| Signal | Route / tool | Question it answers | Used by |
| --- | --- | --- | --- |
| Liveness | `GET /livez` | Does the process answer? No I/O at all. | livenessProbe, startupProbe |
| Dependency readiness | `GET /readyz` (also `/api/model-serving/readyz`) | Can this replica serve **and be managed**? Registry answers; the invoke path's join (bindings ⋈ scorecard ledger) and the management columns are readable by this role; cross-replica shared state (migration 0258) is provisioned. | readinessProbe, the audit |
| Serving | `GET /api/model-serving/serving-gate?pools=…` + `python -m model_serving_svc.serving_gate` | Do the release's **required pools** serve from the registered artifact, right now? | the audit (read half), post-rollout gate (full) |

`/readyz` answers 200 `{"status":"ready"}` or 503 `{"status":"not-ready","reasonCodes":[…],"correlationId":…}`.
Reason codes: the registry vocabulary (`registry-database-unreachable`, `-auth-failed`,
`-missing`, `registry-schema-missing`, `registry-permission-denied`, `registry-query-timeout`,
`registry-pool-exhausted`, `registry-query-failed`, `registry-database-unconfigured`) plus
`shared-state-unprovisioned` and `dependency-check-overdue`. The correlation id names ONE
sanitized gateway log line (`registry_unavailable`, route `GET /readyz`), logged once per change,
not once per probe. Statements run under a 2 s bound
(`MODEL_SERVING_READINESS_STATEMENT_TIMEOUT_MS`); results are cached 2 s and single-flight; a
check running longer than 3 s answers not-ready.

Serving readiness is deliberately **not** part of `/readyz`: a gateway with no qualified model is
still a healthy management plane, and registration, rollback, the kill switch and the audit reads
must stay reachable through the Service. "Service-ready, serving HOLD" is the normal state while
traffic is held.

`/api/model-serving/health` is still served (smoke checks, `ci/components.json`), but it is no
longer a probe: its kill-switch refresh is a registry read.

**Rollout consequence.** `deploy-from-manifest.sh` runs `helm upgrade --wait`, which now waits
for dependency readiness. A release whose registry, grants, ledger or shared-state tables
(migration 0258) are not usable in the target namespace no longer "succeeds" with replicas that
answer 500: the model-serving component fails its rollout and is rolled back, and the deploy run
names it. Remediate by reason code (P02 §5) before rolling this image — P02's typed reads on the
currently deployed image already name the class — and treat a red model-serving rollout as the
readiness signal working, never as a reason to point the probe back at `/health`. Startup uses
`/livez`, so a slow registry never kills a booting pod.

## 3. The serving gate

**Read half** — `GET /api/model-serving/serving-gate?pools=<ids>` (`read` scope, no inference, no
mutation). Pools are explicit; missing, unknown or duplicate pools are 422. Per pool: the newest
active canary/production binding and the scorecard authority's verdict (the invoke route's own
query), the signed serving ceiling, both kill-switch levers, and the runtime's own `GET /healthz`
identity claim, which must equal the binding's digest (and version). A pool is `PASS` only when all
are clear.

**Full gate** — `python -m model_serving_svc.serving_gate` (exit 0 GO, 2 HOLD, 3 BLOCKED_REAL_ENV):

1. `/readyz` ready;
2. the read half PASS for every required pool with an **accepted** runtime identity (a refused
   pool is never sent a canary);
3. one synthetic canary transaction per pool through the real invoke route, with the committed
   authorized synthetic input (`ml/runtime/smoke_inputs.json` `tutor_explanation_smoke`,
   `trafficDataClass: synthetic`); the receipt must be identity-verified on the traffic lane and
   name the same deployment, digest and stage as step 2.

It presents a `model-serving:read` assertion for step 2 and a **separate**
`model-serving:invoke` assertion for step 3, each screened before use (exactly one audience,
lifetime ≤ 3600 s, not expiring). The evidence file records ids, digests, statuses and closed
reason codes — never the model output or a token.

## 4. The audit (`.github/workflows/model-production-readiness.yml`)

Inputs: `environment`, `candidate_sha` (40 hex), `release_scope`
(`approved-stock` | `aivo-derivative`; the default `unspecified` blocks) and `required_pools`
(comma-separated model ids; empty blocks).

Exit 0 only when `evaluateAudit` finds **no** blocker. `summary.md` lists every blocker with its
explanation. Families:

| Blocker | Meaning | Typical remedy |
| --- | --- | --- |
| `cluster-*`, `deploy-held:*` | Deployment/Service unreadable, absent, or HELD on a prerequisite | P02 run package |
| `replicas-absent`, `replicas-not-ready:<ready>/<desired>`, `replicas-unavailable`, `rollout-incomplete`, `rollout-generation-stale/unknown` | Not every desired replica is ready/available/updated, the controller counts unavailable replicas, or it has not observed the current generation | finish or fix the rollout |
| `rollout-old-replicas-pending:<n>`, `rollout-updated-unavailable`, `rollout-replica-surplus:<total>/<desired>`, `rollout-progress-deadline-exceeded`, `rollout-replica-failure`, `rollout-status-inconsistent`, `rollout-replicas-unknown`, `rollout-conditions-unknown` | Not a finished rollout in `kubectl rollout status` terms: pods of an older ReplicaSet still exist (with the chart's maxUnavailable 0 / maxSurge 25% they still serve), an updated pod is not available, the Deployment is still scaling, the progress deadline passed, pods cannot be created, or the status is contradictory or incomplete | wait for or fix the rollout (`kubectl rollout status deploy/model-serving-svc`), then re-run |
| `expected-image-digest-missing*`, `source-mapping-*`, `expected-identity-invalid:*` | No verified candidate SHA → release-manifest → digest mapping | dispatch with the candidate SHA of a successful Build & Publish run |
| `image-unexpected`, `image-not-digest-pinned`, `image-unrecognized` | The gateway container is not the candidate's digest-pinned image | canonical deploy of the candidate |
| `release-scope-undefined`, `release-scope-invalid:required-pools` | No explicit scope | set `release_scope` and `required_pools` |
| `release-scope-contradiction:<pool>:<kind>`, `release-scope-contradiction:aivo-derivative:no-derivative-pool`, `release-scope-unverified:<pool>` | The declared scope does not match the identity kind the serving gate reports for a required pool's traffic binding, or that kind is unknown (no binding, gate not observed) | dispatch with the scope the served bindings actually have; never relabel a binding to fit a scope |
| `audit-identity-*` | Read identity unconfigured, acquisition failed, unsafe (audience, lifetime, issuer, expiry), expired mid-run, or not bound to this workflow/environment | §5 |
| `gateway-auth-mode:*` | The gateway does not run `dual` or `identity` | fix the gateway env |
| `endpoint-auth-refused:<route>:<status>:<reason>`, `endpoint-auth-unavailable:<route>:<reason>` | The gateway refused the read; `<reason>` is its closed `workload_identity` code (`static-token-sunset`, `scope-not-granted`, `subject-not-granted`, …) | fix the grant / identity |
| `endpoint-unavailable:<route>:<code>`, `endpoint-unreachable:<route>:<class>`, `endpoint-http-error:<route>:<status>`, `endpoint-schema-invalid:<route>:<status>`, `endpoint-missing:<route>`, `endpoint-not-attempted:<route>:<why>` | A read failed — a bare 500 is always a named blocker | per code (P02 §5) |
| `service-not-ready:<code>` | `/readyz` not ready | §2 codes |
| `registry-unconfigured`, `registry-configuration-unknown`, `shared-state-replica-local/unknown`, `registry-store:<status>`, `registry-state:<state>`, `registry-error:<code>` | Registry or cross-replica state not usable | DATABASE_URL / migrations / grants |
| `dimension-not-pass:<result>:<status>` | A governance result the scope requires is not PASS | the model program's own gates |
| `summary-contradiction:*` | A PASS the gateway did not derive, the committed record does not carry, that lists reasons, has no registry behind it, authorizes production without a servable required pool, or a gate row contradicting the binding read | investigate; never "fix" by editing records |
| `evidence-stale/missing/synthetic/unknown:*` | Required evidence or an observation is stale (5 min skew; 30-day evidence) or not measured | re-measure |
| `required-pool-*`, `serving-gate-hold`, `serving-pool-hold:<id>:<reason>`, `runtime-identity-unaccepted:<id>:<status>` | A required pool is missing, unservable, below a traffic stage, capped by its ceiling, held, or its runtime identity was not accepted | the serving gate's reasons |

Release scope: `approved-stock` requires `sourceComplete`, `servingQualified` and
`productionAuthorized` PASS — an unmodified upstream checkpoint has no derivative-training
receipt, and demanding one would be demanding a fabrication; its qualification is the signed stock
record the scorecard authority checks. `aivo-derivative` requires all four. `realTrainingProven` is
observed and reported in both.

The declared scope is a claim, and the audit checks it against what the gateway serves. The serving
gate reports each required pool's traffic-binding `identityKind` (`aivo_derivative` or
`approved_stock`; the gateway treats a binding without one as `aivo_derivative`).
- `approved-stock` holds only when every required pool is served as `approved_stock`. A derivative
  pool is `release-scope-contradiction:<pool>:aivo_derivative`.
- `aivo-derivative` needs at least one required pool served as `aivo_derivative`. Otherwise it is
  `release-scope-contradiction:aivo-derivative:no-derivative-pool`. A mixed derivative and stock
  release is consistent.
- An unknown kind (no binding, gate not observed, value outside the vocabulary) is
  `release-scope-unverified:<pool>`.

The results that must PASS are the declared scope's plus every served kind's. Unless every required
pool's kind was observed, all four are required. So a stock claim never waives the training receipt
of a derivative or of an unobserved pool. `report.verdict.requiredDimensions` and `summary.md` name
the results that were actually required.

The report never carries the token, raw server or kubectl output, dataset content or the
kubeconfig; it carries allowlisted projections, the identity's issuer/subject/lifetime, the
expected image mapping (manifest sha256, build run id) and the cluster fingerprint.

## 5. Identity: operator prerequisites

The audit requests the job's GitHub OIDC token for audience `model-serving:read`
(PRODUCTION_AUTH_MIGRATION.md §6.3: CI OIDC tokens per scope). The job holds `id-token: write`
and `actions: read` only; nothing is minted, no secret is added, no sunset or anonymous window
changes.

1. **Bind OIDC subjects to the workflow** (repository setting, once):
   `gh api -X PUT repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/oidc/customization/sub -F use_default=false -f 'include_claim_keys[]=repo' -f 'include_claim_keys[]=context' -f 'include_claim_keys[]=job_workflow_ref'`.
   Subjects then read
   `repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:<env>:job_workflow_ref:artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/model-production-readiness.yml@refs/heads/main`.
   Until this is done the audit reports `audit-identity-subject-not-workflow-bound` (never GO).
2. **Grant only `read`** to that subject in each environment's `model-serving-workload-trust`
   `trust.json` (issuer `https://token.actions.githubusercontent.com`, mirrored `github-jwks.json`,
   `maxTokenTtlSeconds` 900).
3. **No bare environment subject may hold a mutation scope.** A grant for
   `repo:…:environment:production` matches EVERY job of that environment — this audit job included
   — so the example release-pipeline grant in PRODUCTION_AUTH_MIGRATION.md §3.4 must be re-bound to
   the release workflow's own `job_workflow_ref` subject before it is ever deployed. (The release
   pipeline still uses the static token inside the dual window, so no live consumer depends on the
   bare form.) The gateway cannot enforce this for you: the trust document is operator-owned.
4. Verify on the first run that the live GitHub token lifetime (`access.lifetimeSeconds` in the
   report) is ≤ 900 s; a longer one is refused by both the audit and the gateway.

Post-sunset dual mode (`MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC` passed) and identity mode both
work with this identity; anonymous reads then answer `401 static-token-sunset`, which the audit
reports as `endpoint-auth-refused:<route>:401:static-token-sunset` plus
`audit-identity-unconfigured`.

Kubeconfig: one private path `$RUNNER_TEMP/model-readiness-kube/config` (0700 dir), exported as
`KUBECONFIG` before any credential exists, written there by `write-kubeconfig.sh`, removed exactly
there by `remove-kubeconfig.sh` under `if: always()` (success, failure, cancellation), never inside
the uploaded observation directory.

## 6. Run package (BLOCKED_REAL_ENV here)

No cluster, GitHub secret, OIDC issuer or registry is reachable from the environment this was
written in. Each step names the exact action and the evidence to record.

1. **Merge and build** — `Build & Publish Artifacts` for the merge SHA publishes a new
   `aivo-model-serving-svc` digest in `release-manifest`. Record: run id, digest.
2. **Identity prerequisites** — §5 steps 1–3 for staging and production (the production trust
   ConfigMap is also P02's install prerequisite). Record: the customization response
   (`use_default: false`, claim keys) and the trust document's `sha256` from
   `python -m model_serving_svc.workload_identity --trust-check` in a gateway pod (digest only).
3. **Staging rollout** — `Deploy — Staging` installs the digest. Verify the probes:
   `kubectl -n aivo-staging get deploy model-serving-svc -o jsonpath='{range .spec.template.spec.containers[0]}{.livenessProbe.httpGet.path} {.readinessProbe.httpGet.path}{"\n"}{end}'`
   → `/livez /readyz`, and `kubectl -n aivo-staging get deploy model-serving-svc -o jsonpath='{.status.readyReplicas}/{.spec.replicas}'`.
   Expected: pods Ready only while the registry and shared state are usable.
4. **Staging audit** — dispatch the audit with `environment=staging`,
   `candidate_sha=<merge SHA>`, `release_scope=<the release's claim>`,
   `required_pools=<its pools>`. Expected: `access.mode = workload-identity`,
   `access.workflowBound = true`, `expected.imageDigest` = the step-1 digest, no `replicas-*`,
   `rollout-*`, `image-*`, `audit-identity-*` or `endpoint-*` blockers; while traffic is held the
   decision is HOLD with the serving/governance blockers named. Record: run id, artifact
   `model-readiness-staging-<run id>`.
5. **Staging serving gate** — from an operator workstation with the staging kubeconfig
   (`umask 077`; `D=$(mktemp -d)`):
   `kubectl -n aivo-staging create token model-readiness-auditor --audience model-serving:read --duration 10m > "$D/read"`,
   `kubectl -n aivo-staging create token canary-verifier --audience model-serving:invoke --duration 10m > "$D/invoke"`
   (ServiceAccounts granted only `read` / `invoke` in `trust.json`),
   `kubectl -n aivo-staging port-forward service/model-serving-svc :3000`, then
   `python -m model_serving_svc.serving_gate --gateway-url http://127.0.0.1:<port> --pools <pools> --read-token-file "$D/read" --canary-token-file "$D/invoke" --out serving-gate-evidence.json`
   and `rm -rf "$D"`. Expected: HOLD while any required pool is kill-switched or ceiling-capped;
   GO only after an approved traffic activation. Record: the evidence file (no tokens in it).
6. **Production** — after P02's reviewer-gated install (traffic held), repeat steps 3–5 in
   `aivo-prod`. Expected: service-ready, serving HOLD (`kill-switch-engaged` for every held model),
   `productionAuthorized` HOLD. Traffic activation remains a separate reviewed change (P01/P10/P11).

## 7. Tests (repository-local; not deployed evidence)

- `scripts/ci/__tests__/model-production-readiness.test.mjs` — the ten original contracts (success
  fixtures updated to the stronger predicates), P02's projections, and P03's adverse cases:
  the constructed probe, zero/absent/unavailable replicas, stale/incomplete rollout,
  a rollout that is unfinished in `kubectl rollout status` terms (old-ReplicaSet pods pending,
  unavailable or surplus pods, progress deadline exceeded, replica failure, inconsistent status),
  malformed/contradictory PASS, missing/unservable pools, unavailable registry and bare 500s,
  auth 401/403 and post-sunset dual mode, failed identity acquisition, expired/elevated/foreign
  assertions and mid-run expiry, workflow-unbound subjects, unexpected image / broken source
  mapping, stale evidence, explicit release scope checked against each pool's served identity kind,
  vocabulary parity with the gateway, and a complete GO end to end. Each P03 guard was reverted
  one at a time: 18/18 mutants killed. The same was done for the 18 guards added after review
  (rollout completeness, scope against served kind): 18/18 killed.
- `scripts/ci/__tests__/model-readiness-kubeconfig.test.mjs` — the workflow's own steps executed
  with a synthetic canary kubeconfig and a failing fake kubectl (cleanup after a failed, cancelled
  and rejected run; no credential in any report); the pre-P03 shape leaves the credential behind.
- `scripts/ci/__tests__/write-kubeconfig.test.mjs` — `remove-kubeconfig.sh` removal and refusals.
- `services/model-serving-svc/tests/test_dependency_readiness.py`,
  `test_dependency_readiness_realdb.py`, `test_serving_gate.py`, `test_probe_contract.py` — probes,
  bounded readiness on real migrated Postgres, the serving gate's GO/HOLD path, the Helm probe
  contract.

Residual, outside this change: the kill-switch store's first read on a cold replica is not safe to
race (two concurrent first reads can answer `kill-switch-state-unavailable`, fail-closed and
transient); the serving gate reads the levers sequentially for that reason.
