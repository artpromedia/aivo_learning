# Model readiness: probes, the serving gate and the authenticated audit (P03)

Release review 2026-09-23, prompt P03 / finding F3. Builds on P02
(`docs/ops/model-plane-p02-root-cause.md`). This note is the operator reference for
what each readiness signal proves, what blocks GO, the identity the audit uses, and the
run package that must be executed in the real environment.

| State | Value |
| --- | --- |
| code-complete | yes — `wf/p03` plus the hardening-h1 review residuals (`wf/h1`; tests and mutation results in §7–§8) |
| integrated | hardening integration branch only — not merged to `main` |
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
check running longer than 3 s answers not-ready. A caller that arrives while a check is running
gets the cached document only while it is inside its 2 s TTL, or when it is not-ready; an
EXPIRED "ready" is never replayed — it waits for the running check or its overdue answer.

The audit trusts a `ready` document only when it is self-consistent: a 200 `ready` that lists
reasons, or whose `checks` are not all `ok` (e.g. `registry: registry-database-unreachable`,
`sharedState: unprovisioned`, `not-checked`), is `summary-contradiction:dependencies:*`.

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

The CLI uses the **standard library only**, so it needs no `pip install`. Run it as
`PYTHONPATH=services/model-serving-svc/src python3 -S -P -m model_serving_svc.serving_gate …`
from the repository root: no site-packages and no working directory on the path. Its client is
urllib, not httpx. It sends an assertion only to the `--gateway-url` it was given (http(s), no
credentials, query or fragment; anything else is `gateway-url-invalid`). It ignores
`HTTP(S)_PROXY`, never follows a redirect (a 3xx is recorded as the answer), and reads at most
1 MiB per answer. A gateway that gives no HTTP answer is `gateway-unreachable:<error class>`.

**The audit is not the canary.** The audit reads only the gate's read half and consumes no
serving-gate evidence document (`aivo.model-serving.serving-gate-evidence/1`). Its report says so
literally: `endpoints.servingGate.canaryTransaction = {observedByThisAudit: false,
gateReportedObservedHere: <the gateway's own boolean>, requiredEvidence:
"aivo.model-serving.serving-gate-evidence/1"}`, `verdict.servingReadHalf` (not "serving") and
`verdict.canaryTransaction = "NOT_OBSERVED"`. An audit GO is a read-only readiness observation;
traffic activation additionally requires the full gate's evidence. (Until hardening h1 the report
hard-coded `"proven-by-post-rollout-serving-gate"` although no canary had run.)

## 4. The audit (`.github/workflows/model-production-readiness.yml`)

Inputs: `environment`, `candidate_sha` (40 hex), `release_scope`
(`committed` — the default since g2 — | `approved-stock` | `aivo-derivative`; `unspecified`
blocks), `required_pools` (`committed` — the default — or comma-separated model ids; empty blocks)
and `run_serving_gate` (boolean, default false; §9). `committed` resolves the reviewed
`scripts/ci/production-release-scope.json` `model` block; a typed scope that differs from it is
`release-scope-not-committed:release-kind|required-pools` (a diagnostic audit, never release
evidence), and a missing/invalid committed block is `release-scope-committed-unavailable`.

Exit 0 only when `evaluateAudit` finds **no** blocker. `summary.md` lists every blocker with its
explanation. Families:

| Blocker | Meaning | Typical remedy |
| --- | --- | --- |
| `cluster-*`, `deploy-held:*` | Deployment/Service unreadable, absent, or HELD on a prerequisite | P02 run package |
| `replicas-absent`, `replicas-not-ready:<ready>/<desired>`, `replicas-unavailable`, `rollout-incomplete`, `rollout-generation-stale/unknown` | Not every desired replica is ready/available/updated, the controller counts unavailable replicas, or it has not observed the current generation | finish or fix the rollout |
| `rollout-old-replicas-pending:<n>`, `rollout-updated-unavailable`, `rollout-replica-surplus:<total>/<desired>`, `rollout-progress-deadline-exceeded`, `rollout-replica-failure`, `rollout-status-inconsistent`, `rollout-replicas-unknown`, `rollout-conditions-unknown` | Not a finished rollout in `kubectl rollout status` terms: pods of an older ReplicaSet still exist (with the chart's maxUnavailable 0 / maxSurge 25% they still serve), an updated pod is not available, the Deployment is still scaling, the progress deadline passed, pods cannot be created, or the status is contradictory or incomplete. Missing or malformed `status.conditions`, or no Progressing condition with a reason, is `rollout-conditions-unknown` — unknown, never "did not fail" | wait for or fix the rollout (`kubectl rollout status deploy/model-serving-svc`), then re-run |
| `expected-image-digest-missing*`, `source-mapping-*`, `expected-identity-invalid:*` | No verified candidate SHA → release-manifest → digest mapping. The manifest is taken from the build run `Deploy — Production` would promote (the newest successful Build & Publish run for the SHA whose unexpired artifacts include both `release-manifest` and `agent-certification-scorecard`); a missing one names why: `:build-lookup-failed` (the GitHub API failed — NOT "no build"), `:no-deployable-build`, `:manifest-download-failed`, `:candidate-sha-invalid` | dispatch with the candidate SHA of a certified Build & Publish run; for `build-lookup-failed` re-run |
| `image-unexpected`, `image-not-digest-pinned`, `image-unrecognized` | The gateway container is not the candidate's digest-pinned image | canonical deploy of the candidate |
| `release-scope-undefined`, `release-scope-invalid:required-pools` | No explicit scope | set `release_scope` and `required_pools` |
| `release-scope-contradiction:<pool>:<kind>`, `release-scope-contradiction:aivo-derivative:no-derivative-pool`, `release-scope-unverified:<pool>` | The declared scope does not match the identity kind the serving gate reports for a required pool's traffic binding, or that kind is unknown (no binding, gate not observed) | dispatch with the scope the served bindings actually have; never relabel a binding to fit a scope |
| `audit-identity-*` | Read identity unconfigured, acquisition failed, unsafe (audience, lifetime, issuer, expiry), expired mid-run, or not bound to this workflow/environment | §5 |
| `gateway-auth-mode:*` | The gateway does not run `dual` or `identity` | fix the gateway env |
| `endpoint-auth-refused:<route>:<status>:<reason>`, `endpoint-auth-unavailable:<route>:<reason>` | The gateway refused the read; `<reason>` is its closed `workload_identity` code (`static-token-sunset`, `scope-not-granted`, `subject-not-granted`, …) | fix the grant / identity |
| `endpoint-unavailable:<route>:<code>`, `endpoint-unreachable:<route>:<class>`, `endpoint-http-error:<route>:<status>`, `endpoint-schema-invalid:<route>:<status>`, `endpoint-missing:<route>`, `endpoint-not-attempted:<route>:<why>` | A read failed — a bare 500 is always a named blocker; a 500 from the fixed gateway's audited reads carries `internalError.correlationId` naming one sanitized `audited_read_failed` log line | per code (P02 §5; read the logs of ALL replicas) |
| `service-not-ready:<code>` | `/readyz` not ready | §2 codes |
| `registry-unconfigured`, `registry-configuration-unknown`, `shared-state-replica-local/unknown`, `registry-store:<status>`, `registry-state:<state>`, `registry-error:<code>` | Registry or cross-replica state not usable | DATABASE_URL / migrations / grants |
| `dimension-not-pass:<result>:<status>` | A governance result the scope requires is not PASS | the model program's own gates |
| `summary-contradiction:*` | A PASS the gateway did not derive, the committed record does not carry, that lists reasons, has no registry behind it, authorizes production without a servable required pool, or a gate row contradicting the binding read | investigate; never "fix" by editing records |
| `summary-contradiction:dependencies:ready-with-reasons` / `:ready-with-failing-checks` | `/readyz` said 200 `ready` while listing reasons or a check that is not `ok` | treat as not ready; investigate the gateway |
| `summary-contradiction:serving-gate:<pool>:<why>` (`reasons-on-pass`, `not-servable`, `kill-switch`, `no-binding`, `no-traffic-stage`, `runtime-digest-differs`), `summary-contradiction:serving-gate:canary-claimed` | A required pool's gate row says PASS without the facts a PASS is made of (a traffic binding with deployment id, digest and canary/production stage; an accepted runtime identity that reported exactly the binding's digest), or the read route claims to have observed a canary | investigate the gate; never GO on it |
| `evidence-stale/missing/synthetic/unknown:*` | Required evidence or an observation is stale (5 min skew; 30-day evidence) or not measured | re-measure |
| `evidence-future-dated:<result>` | The result's `evidenceAsOf`, or one of its evidence items, is dated more than 5 min after the observation — contradictory or tampered with, never fresh (the gateway itself now marks such an item `stale`) | investigate the record; never re-date it |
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
the results that were actually required. `report.scope` keeps the operator's claim as
`declaredRequiredDimensions` / `declaredNotRequired` and, after evaluation, what the verdict applied:
`requiredDimensions`, `waiversApplied` (a declared waiver the served kinds honoured) and
`waiversRefused` (one they voided) — the report never states a waiver the audit rejected.

**Exact authorization evidence.** Each of the four results keeps its evidence counts by state AND
its evidence items (at most 64, the rest counted in `evidenceItemsOmitted`): allowlisted `name`
(`committed-record`, `pod-qualification`, `serving-scorecard:<key>`, …), `state`, `asOf`, and a
`provenance` kept only in a closed shape — a `sha256:` digest (a signed receipt), a repo-relative
committed evidence path (`docs/…`, `infra/…`, `ml/…`, …, no `..`) or a committed scorecard id
(`sc-…`); anything else (notes, URLs, absolute paths) projects to null. A GO can therefore be traced
to the exact committed record behind `productionAuthorized`.

The report never carries the token, raw server or kubectl output, dataset content or the
kubeconfig; it carries allowlisted projections, the identity's issuer/subject/lifetime, the
expected image mapping (manifest sha256, build run id) and the cluster fingerprint. The
fingerprint is an unsalted hash prefix of the API-server URL — a correlation aid, not a secret,
and identical for staging and production when both use the one k3s API server; the namespace is
the environment discriminator.

## 5. Identity: operator prerequisites

The audit requests the job's GitHub OIDC token for audience `model-serving:read`
(PRODUCTION_AUTH_MIGRATION.md §6.3: CI OIDC tokens per scope). The job holds `id-token: write`
and `actions: read` only; nothing is minted, no secret is added, no sunset or anonymous window
changes.

1. **Bind OIDC subjects to the workflow** (repository setting, once):
   `gh api -X PUT repos/artpromedia/aivo_learning/actions/oidc/customization/sub -F use_default=false -f 'include_claim_keys[]=repo' -f 'include_claim_keys[]=context' -f 'include_claim_keys[]=job_workflow_ref'`.
   The repository was renamed (formerly `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`), so GitHub
   issues **immutable** subjects whose repo segment carries the owner and repository ids; the
   `job_workflow_ref` segment keeps plain names. Subjects then read
   `repo:artpromedia@50024149/aivo_learning@1274550560:environment:<env>:job_workflow_ref:artpromedia/aivo_learning/.github/workflows/model-production-readiness.yml@refs/heads/main`.
   Copy the exact subject from a run's `access.subject` rather than composing it by hand: a grant
   for the pre-rename subject never matches again and is refused as `subject-not-granted`.
   Until this is done the audit reports `audit-identity-subject-not-workflow-bound` (never GO).
2. **Grant only `read`** to that subject in each environment's `model-serving-workload-trust`
   `trust.json` (issuer `https://token.actions.githubusercontent.com`, mirrored `github-jwks.json`,
   `maxTokenTtlSeconds` 900).
3. **No bare environment subject may hold a mutation scope.** A grant for
   `repo:…:environment:production` matches EVERY job of that environment — this audit job included
   — so the example release-pipeline grant in PRODUCTION_AUTH_MIGRATION.md §3.4 must be re-bound to
   the release workflow's own `job_workflow_ref` subject before it is ever deployed. (The release
   pipeline still uses the static token inside the dual window, so no live consumer depends on the
   bare form.) **This is not enforced by the gateway yet.** Its trust-document validator already
   fails closed at load and COULD refuse a `https://token.actions.githubusercontent.com` grant of
   any scope beyond `read` to a subject without `:job_workflow_ref:`, but that rule is not
   implemented: it must land together with re-binding the PRODUCTION_AUTH_MIGRATION.md §3.4 example
   and the committed example ConfigMap (otherwise the documented configuration would be refused) —
   an open follow-up owned by the workload-identity/auth documentation. Until then it is an
   operator check: `--trust-check` must show no bare-subject GitHub grant with a mutation scope.
   Every action in the audit job is pinned to a commit SHA, so no step resolves a mutable tag while
   the job holds `id-token: write`.
4. Verify on the first run that the live GitHub token lifetime (`access.lifetimeSeconds` in the
   report) is ≤ 900 s; a longer one is refused by both the audit and the gateway.

Post-sunset dual mode (`MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC` passed) and identity mode both
work with this identity; anonymous reads then answer `401 static-token-sunset`, which the audit
reports as `endpoint-auth-refused:<route>:401:static-token-sunset` plus
`audit-identity-unconfigured`.

What the collector SENDS per identity outcome (never GO without a usable, workflow-bound identity):
**unconfigured** → `audit-identity-unconfigured` and the four authenticated reads are sent
anonymously as diagnostics only; **acquisition failed / unsafe assertion** → `access.mode =
withheld`, the authenticated reads are not sent (`endpoint-not-attempted:<route>:identity-unusable`),
never downgraded to anonymous; **workflow-unbound / other environment** → the read-only assertion
is presented and the `audit-identity-*` blocker keeps the audit from GO.

Kubeconfig: one private path `$RUNNER_TEMP/model-readiness-kube/config` (0700 dir), exported as
`KUBECONFIG` before any credential exists, written there by `write-kubeconfig.sh`, removed exactly
there by `remove-kubeconfig.sh` under `if: always()` (success, failure, cancellation), never inside
the uploaded observation directory. The cleanup decides containment on the REAL path (`realpath
-m` of the path and of `RUNNER_TEMP`) and refuses `.`/`..` segments, symlinks and directories, so a
mis-set `KUBECONFIG` such as `$RUNNER_TEMP/../x` can never make it delete something else.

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
   `rollout-*`, `image-*`, `audit-identity-*` or `endpoint-*` blockers,
   `verdict.canaryTransaction = NOT_OBSERVED`, and `report.scope.waiversApplied` naming only
   waivers the served kinds support; while traffic is held the decision is HOLD with the
   serving/governance blockers named. Record: run id, artifact `model-readiness-staging-<run id>`,
   and `productionAuthorized.evidenceItems` (the exact committed records behind the result).
5. **Staging serving gate** — from an operator workstation with the staging kubeconfig
   (`umask 077`; `D=$(mktemp -d)`):
   `kubectl -n aivo-staging create token model-readiness-auditor --audience model-serving:read --duration 10m > "$D/read"`,
   `kubectl -n aivo-staging create token canary-verifier --audience model-serving:invoke --duration 10m > "$D/invoke"`
   (ServiceAccounts granted only `read` / `invoke` in `trust.json`),
   `kubectl -n aivo-staging port-forward service/model-serving-svc :3000`, then
   `PYTHONPATH=services/model-serving-svc/src python3 -S -P -m model_serving_svc.serving_gate --gateway-url http://127.0.0.1:<port> --pools <pools> --read-token-file "$D/read" --canary-token-file "$D/invoke" --out serving-gate-evidence.json`
   (from the repository root; standard library only, nothing to install)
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
  vocabulary parity with the gateway, and a complete GO end to end. The implementer's mutation
  counts ("18/18", then "18/18" for the post-review guards) covered only the guards the
  implementer chose; the reviewers then found six collector guards and five gateway guards that
  no test killed (§8). Those counts are superseded by §8.
- `scripts/ci/__tests__/model-readiness-kubeconfig.test.mjs` — the workflow's own steps executed
  with a synthetic canary kubeconfig and a failing fake kubectl (cleanup after a failed, cancelled
  and rejected run; no credential in any report); the pre-P03 shape leaves the credential behind;
  the expected-image lookup by deploy-production's selection rule with every outcome named; every
  action SHA-pinned.
- `scripts/ci/__tests__/write-kubeconfig.test.mjs` — `remove-kubeconfig.sh` removal and refusals,
  including real-path containment (`..` escape, symlinked directory, symlink to a neighbour).
- `services/model-serving-svc/tests/test_dependency_readiness.py`,
  `test_dependency_readiness_realdb.py`, `test_serving_gate.py`, `test_probe_contract.py` — probes,
  bounded readiness on real migrated Postgres, the serving gate's GO/HOLD path, the Helm probe
  contract, the single-flight waiter never replaying an expired "ready", and /readyz + gate read
  as a role holding only the migrations' `app_runtime` grants.

Residual, outside this change: the kill-switch store's first read on a cold replica is not safe to
race (two concurrent first reads can answer `kill-switch-state-unavailable`, fail-closed and
transient); the serving gate reads the levers sequentially for that reason.

## 8. Hardening h1 — review residuals and mutation results (repository-local)

Every guard below was removed one at a time (a scratch harness rewrote the source, ran the
suites, restored it); every mutant was killed.

- **Collector** (`model-production-readiness.test.mjs`, 28 mutants): the reviewers' survivors —
  `evidence-unknown`, image repository at the same digest, unrecognized sidecar image, `nbf`
  screen, `ready > total` half of `rollout-status-inconsistent`, `Object.hasOwn` scope lookup
  (both in `resolveScope` and `evaluateAudit`), manifest tag and repository checks — and each new
  guard: `/readyz` ready-with-reasons / ready-with-failing-checks, gate PASS without binding /
  traffic stage / matching runtime digest, canary claimed, future-dated result and item, missing
  and malformed conditions / Progressing / ReplicaFailure unknown, canary verdict and projection,
  closed-shape provenance and its `..` check, applied-scope recording, manifest-lookup naming,
  parsing and projecting a typed 500's correlation id.
- **Workflow / cleanup**: `remove-kubeconfig.sh` lexical containment, any-path containment,
  segment check, final symlink, directory, RUNNER_TEMP rmdir (6 mutants); the previous workflow
  fails the lookup-rule and SHA-pin tests.
- **Gateway**: `/readyz` probes of `model_serving_kill_switch`, `model_serving_consumed_jti` and
  the bindings management columns, each alone; the gate route's `runtime-version-mismatch` and
  `kill-switch-state-unavailable` branches; the single-flight waiter's TTL check; the request
  budget (removed, or skipping any one audited path); a revoked `app_runtime` grant on
  `training_campaigns` or `model_serving_kill_switch`.

## 9. g2 — the committed release scope and the post-rollout serving-gate producer

Final-gap review (group g2). Two gaps the completeness critic verified are closed in source:

**Committed model scope.** The release's model scope is no longer whatever a dispatch typed.
`scripts/ci/production-release-scope.json` carries a reviewed `model` block — today
`{"releaseKind": "approved-stock", "requiredPools": ["aivo-tutor"]}` (the ADR 0024 default pool,
registered `approved_stock` in `ml/model-registry/aivo-tutor.json`; the same pool the P11
certificate's serving gate requires; a drift test pins the three together). The audit defaults to
it (§4); the P01 post-rollout verdict (`candidate-evidence-core.mjs`, content kind
`model-readiness`) refuses an audit whose declared `scope.releaseKind` or `scope.requiredPools`
differ from it — a subset such as only `aivo-educore`, a superset, another kind or no scope at all
is `model-production-readiness:model-scope-mismatch`. Without a committed model block nothing about
model scope can pass (model-scope-mismatch); a malformed one is `scope:scope-invalid`. The verdict
records `scope.model`, and a pre-mutation verdict evaluated under another model scope is
`pre-mutation-verdict-mismatch`.

**Serving-gate producer.** `run_serving_gate=true` adds the job `serving-gate`, which calls
`.github/workflows/reusable-model-serving-gate.yml` only after this run's `audit` succeeded:

1. binds the same Environment (its reviewers approve the gate);
2. resolves the committed pools (`scripts/ci/model-serving-identity.mjs scope`) — never an input;
3. requests two short-lived GitHub OIDC assertions — `model-serving:read` and, separately,
   `model-serving:invoke` — and screens each (exactly its one audience, lifetime ≤ 900 s, not
   expiring, GitHub issuer, subject bound to the reusable file's `job_workflow_ref` and the
   Environment). Any other audience (promote, rollback, kill-switch, binding.register,
   program.govern, campaign.run, internal-eval) is refused before any request. No OIDC grant →
   exit 3 (BLOCKED_REAL_ENV), the job fails, nothing is sent;
4. port-forwards `service/model-serving-svc` (get + port-forward only) and runs
   `PYTHONPATH=services/model-serving-svc/src python -S -P -m model_serving_svc.serving_gate
   --pools <committed> --environment <env> --candidate-sha <sha>`; the evidence records
   `subject: {environment, candidateSha}`. The job installs **no package**: it holds
   `id-token: write`, the kubeconfig and both assertions. Its actions are SHA-pinned, with no cache
   or `pip-install` input. kubectl is checksum-verified. The CLI runs on the standard library
   alone (§3), and a step that runs before any credential exists checks that it loads that way.
   (Round 1 ran `pip install -r services/model-serving-svc/requirements.txt`, with open ranges
   and no hashes, in this job, and the CLI then imported fastapi, sqlalchemy and starlette next to
   the production kubeconfig.);
5. removes the tokens and the kubeconfig under `always()`, and uploads
   `serving-gate-<environment>` (`serving-gate-evidence.json`).

The P01 policy's `model-production-readiness` evidence now requires BOTH jobs (`audit`,
`serving-gate / gate`) and both artifacts of ONE run. The `serving-gate` content check accepts only
a document that is GO with no reasons and a `ready` readiness; for this candidate and `production`
(its subject); for exactly the committed pools; with every pool PASS, runtime identity `accepted`,
kill switch `clear` and a canary/production traffic binding; with one canary per pool whose receipt
is HTTP 200, identity-verified, on the traffic lane, with a guardrail receipt and an output, and
pins exactly the gated deployment, digest (runtime digest included) and stage; and — the binding —
whose gated deployment and artifact digest are exactly what the SAME run's audit observed served
for that pool (`canary-not-bound-to-audit` otherwise, also when the run has no accepted audit or the
gate observed before the audit). A ROLLOUT_VERIFIED post-rollout verdict with model in scope is therefore impossible
without canary proof bound to the audited model; a model-N/A emergency partial remains
ROLLOUT_VERIFIED_PARTIAL at most (and the P11 certificate, the single GO authority, needs the serving-gate condition on top).

The gate never opens traffic: its canary is the committed synthetic input on an EXISTING traffic
binding, so it can only GO after an approved traffic activation; while traffic is held (kill switch
engaged, ceiling below canary) it HOLDs, and so does the post-rollout verdict's model scope.

Operator prerequisite (per Environment, once): grant ONLY `["read", "invoke"]` to
`repo:artpromedia@50024149/aivo_learning@1274550560:environment:<env>:job_workflow_ref:artpromedia/aivo_learning/.github/workflows/reusable-model-serving-gate.yml@refs/heads/main`
in `model-serving-workload-trust`. Because GitHub names the CALLED file in `job_workflow_ref`, this
grant never reaches the audit job, whose subject keeps `read` only (§5).

Run package (BLOCKED_REAL_ENV here — replaces §6 step 5 for the release evidence):

```bash
gh workflow run model-production-readiness.yml --ref main \
  -f environment=production -f candidate_sha=<sha> \
  -f release_scope=committed -f required_pools=committed -f run_serving_gate=true
```

Expected: run title `Model readiness production — <sha> + serving gate`; artifacts
`model-readiness-production-<run id>` (exit 0, `scope.source` committed) and
`serving-gate-production` (decision GO, subject = this candidate + production); then the
post-rollout verdict of the deploy run that installed the candidate can pass model scope, and the
certificate reads `model.serving-gate` from the pointer
`docs/release/certificate-evidence/<sha>/serving-gate.json` = `{"workflowRun":{"id":"<run id>"}}`.
Drill producers for model rollback, alert routing, capacity/cost and game days:
`docs/ops/ops-drills.md`.

Tests: `scripts/ci/__tests__/verify-candidate-evidence.test.mjs` (g2 block: committed-scope GO;
subset/other/superset/other-kind/absent scope HOLD; no or malformed committed scope; pre-mutation
scope mismatch; missing/skipped/failed gate job or artifact; HOLD/BLOCKED gate, other SHA,
staging, subject-less, other pools; unverified/foreign/refused canary; canary not bound to the
audited artifact), `model-production-readiness.test.mjs` (committed keyword, not-committed and
unavailable blockers, collector ↔ P01 validity parity, single-audience workload screening),
`model-serving-gate-workflow.test.mjs` (the producer's structure with 26 killed mutants,
including the round-1 `pip install`, a pip cache, `pip-install`, an unlisted action, a second or
site-packages Python run and a late standard-library check; the workflow's own check executed as
written; the identity helper's fail-closed behaviour and 0600/0700 files),
`production-mutation-graph.test.mjs` (no job of the serving gate or of an ops drill resolves a
package or restores a cache), `services/model-serving-svc/tests/test_serving_gate.py` (the
recorded subject; a malformed subject refused before any request; the CLI loads only the standard
library and runs GO under `python -S -P` against a real local HTTP gateway; environment proxies
ignored; redirects never followed; gateway URL shape; unreachable and oversized answers).
