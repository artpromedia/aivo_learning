# Gateway first install — `model-serving-svc` and its Secret

Scope: installing `model-serving-svc` (the governed self-hosted inference
gateway) through the canonical deploy, with its credentials materialised
**before** any pod starts. This runbook never asks for, prints or stores a
secret value: every command below reads names, counts and conditions only.

It does not open traffic. The production values keep every routed model in
`AIVO_MODEL_KILL_SWITCH`; a restored install is **gateway-ready**, not
model-ready and not app-ready (see "What a green install does and does not
prove").

## What failed

Deploy — Production run `42948332090` (job `130288679256`), workflow head
`8907560b900ba286ffe6763bd353af018011b16c`, promoted candidate
`d4ccdd8a14e80aa609f10451285289a4461236a1`:

- the kubelet reported `secret "model-serving-svc-external" not found` for the
  whole Helm timeout;
- it was a first install, so the failure cleanup removed the release — and
  with it the `ExternalSecret` whose status held the reason;
- backend smoke was skipped.

The chart renders the release's `ExternalSecret` and the Deployment that
requires its target Secret (non-optional `envFrom`) in one
`helm upgrade --install`. Nothing ordered them, and the fleet-wide secret
preflight does not look at per-release targets.

**Not established from the repository:** *why* External Secrets Operator did
not produce the Secret (a missing Vault property, denied provider access, a
store that was not Ready). That needs the read-only evidence in
"Before the deploy" from an authorised operator.

## What changed in the repository

| Change | Where |
| --- | --- |
| The deploy applies the release's rendered `ExternalSecret`, waits for ESO to report it Ready **for that spec** and for the Secret to carry every declared key, and only then lets the upgrade create pods. A failure stops that one component before any pod starts and prints ESO's own reason and the store's conditions. | `scripts/deploy/deploy-from-manifest.sh` (`reconcile_external_secret`) |
| The gateway declares the keys it cannot run without. A required key that an environment does not project, that is absent, or that is empty refuses the component. | `ci/components.json` → `requiredSecretKeys` |
| Production now projects the two per-pool hop tokens (staging already did). | `infra/helm/aivo-service/values-production-model-serving-svc.yaml` → `externalSecrets.extraData` |
| The gateway's Secret is narrowed from every fleet credential (57 in production) to the three it reads, plus the two hop tokens. Fewer credentials in the pod, and fewer remote references whose absence can block the sync. | same file and the staging twin → `externalSecrets.excludeKeys` |

Lifecycle ownership stays with Helm: the pre-applied object carries Helm's
ownership label and release annotations, so the upgrade adopts it. Applying it
again on every deploy is a no-op once the release owns it.

### Credential separation

| Credential | Held by | Source |
| --- | --- | --- |
| Caller → gateway workload identity | callers (projected service-account tokens, audience `model-serving:invoke`) | cluster issuer; trust document in `model-serving-workload-trust` |
| Gateway → pool balancer hop token, one per pool | gateway only (`AIVO_MODEL_RUNTIME_AIVO_TUTOR_TOKEN`, `AIVO_MODEL_RUNTIME_AIVO_REASONER_TOKEN`) | `<env>/model-plane` → `AIVO_BALANCER_INBOUND_TOKEN_TUTOR` / `_REASONER` — the same properties the balancers read |
| Balancer → replica (upstream) tokens | balancers only | `<env>/model-plane` → `AIVO_BALANCER_UPSTREAM_TOKEN_*` |
| Balancer admin (drain) tokens | balancers and the drain caller only | `<env>/model-plane` → `AIVO_BALANCER_ADMIN_TOKEN_*` |

The gateway never receives a replica or admin token, and never one token for
both pools. `scripts/ci/__tests__/model-serving-production-install.test.mjs`
pins this for both environments.

## Before the deploy (operator, read-only)

Replace `<ns>` with `aivo-staging` or `aivo-prod`.

1. The declared prerequisite exists (the deploy holds the component otherwise):

   ```bash
   kubectl -n <ns> get configmap model-serving-workload-trust -o jsonpath='{.metadata.name}{"\n"}'
   ```

2. The secret store is Ready:

   ```bash
   kubectl get clustersecretstore k8s-secret-store -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.reason}{"\n"}{end}'
   ```

3. The model-plane document carries both hop-token properties. Property
   **names** only — this lists keys and never prints a value:

   ```bash
   vault kv get -format=json secret/<ns>/model-plane | jq -r '.data.data | keys[]' | grep -E '^AIVO_BALANCER_INBOUND_TOKEN_(TUTOR|REASONER)$'
   ```

   Both names must be printed. If one is missing, provision it with the
   balancers' own procedure (`infra/runpod/balancer/k8s-dual-model.yaml`
   header) before deploying; the deploy will otherwise stop at the
   `ExternalSecret` with ESO naming the missing property.

4. If a previous attempt left an `ExternalSecret` behind, read why it failed:

   ```bash
   kubectl -n <ns> get externalsecret model-serving-svc -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.reason}: {.message}{"\n"}{end}'
   ```

Nothing here needs to be cleaned up by hand. A leftover `ExternalSecret` is
re-applied and adopted by the next deploy.

## Deploy

Use the canonical path only — the reviewer-gated, digest-pinned release
manifest through `deploy-staging` / `deploy-production`
(`reusable-helm-deploy.yml` → `scripts/deploy/deploy-from-manifest.sh`). Do
not install the gateway with a hand-run `helm` or `kubectl` command; a CI
test refuses any workflow that does.

Staging first. Production only after the staging run shows the lines in
"Reading the result" and its smoke passes.

Tunables (environment of the deploy step; defaults are usually right):

| Variable | Default | Meaning |
| --- | --- | --- |
| `EXTERNAL_SECRET_TIMEOUT` | `180` | seconds to wait for the Secret to be complete |
| `EXTERNAL_SECRET_POLL_SECONDS` | `5` | poll interval |

## Reading the result

Success, before any pod of the release exists:

```text
reconciling externalsecret/model-serving-svc -> secret/model-serving-svc-external (5 keys) before starting pods
externalsecret/model-serving-svc Ready for the applied spec; secret/model-serving-svc-external carries every declared key
```

Five keys: `DATABASE_URL`, `INTERNAL_SERVICE_TOKEN`, `INTERNAL_SERVICE_KEY`
and the two hop tokens.

Failure — the component is listed under failures, `helm upgrade` is not run
for it, and the other components still deploy:

| Log line | Meaning | Action |
| --- | --- | --- |
| `required secret key(s) not projected by this environment's ExternalSecret: …` | A values defect: the environment's values file does not project a key the gateway requires. | Fix `values-<env>-model-serving-svc.yaml`. Waiting will not help. |
| `Ready=False reason=SecretSyncedError` + `message: …` | ESO could not read a remote reference. The message names the document and property. | Provision the named property, or fix provider access for the store. |
| `store ClusterSecretStore/k8s-secret-store conditions:` not `Ready=True` | The store itself is not usable. | Repair the store (`scripts/deploy/install-secrets-infra.sh`, Vault auth). |
| `secret/… exists; keys absent, or required and empty (names only): …` | ESO reports Ready but the Secret lacks a declared key or a required key is empty. One refresh was already forced. | Check the named property's value exists in the store. |
| `::warning title=Empty secret keys …` | A key that is **not** declared required is empty. Not blocking. | Confirm it is intentionally unset. |

A stale Ready (from an earlier spec) is not accepted: readiness is checked
against the generation of the object that was just applied.

## Rollback

- **First install failed at the Secret step:** nothing was installed; nothing
  to roll back. Fix the cause and re-run the deploy.
- **First install failed after pods started:** the deploy uninstalls the
  release (same end state as `helm install --atomic`). The Secret is retained
  (`deletionPolicy: Retain`); the next deploy re-applies the `ExternalSecret`.
- **An upgrade failed:** the deploy rolls the release back to its previous
  revision. Re-deploying the previous release manifest re-applies that
  manifest's `ExternalSecret` spec before its pods start.
- **Credential rotation:** rotate in the store; ESO refreshes on
  `refreshInterval` and the Deployment restarts on the Secret change
  (reloader annotation). During a hop-token rotation the balancer accepts
  `current,next`; rotate the balancer side first.
- **Abandoning the narrowed scope:** revert the `excludeKeys` block in the
  gateway values file. The service does not read the excluded keys, so this
  should never be needed for function.

## What a green install does and does not prove

| State | Evidence | Proven by this runbook |
| --- | --- | --- |
| Gateway installed, dependencies ready | the deploy lines above, pods Ready on `/readyz`, backend smoke | yes |
| Authenticated synthetic inference per pool | a bounded invocation with the scoped synthetic principal returning the expected model, binding and runtime digest | no — separate qualification |
| Approved application traffic | a model removed from `AIVO_MODEL_KILL_SWITCH` with a committed serving-gate GO and signed stage decision | no — separate reviewed change |

A dependency-ready gateway can have zero admitted inference routes. Do not
report a model as connected from this install.

## Operator evidence: what closes this, in order

Each row is a proof only someone with cluster or pool access can produce. None
is produced by this repository, a CI run, or a mocked job. Record each in the
release evidence for the candidate; a row is closed by its evidence, not by a
statement that it was done. Every command reads names, counts, conditions or
digests — never a secret value, a kubeconfig or learner data.

| # | Proof | How | Closed when |
| --- | --- | --- | --- |
| 1 | The chart renders with the changed gateway values | `ci.yml` (pull request, or `workflow_dispatch` on the branch) → "Kubernetes deploy-target render + kubeconform" | that step is green on the commit being deployed |
| 2 | Why ESO did not produce the Secret in run `42948332090` | "Before the deploy" steps 2–4 above, in `aivo-prod` | the `ExternalSecret` / store condition and its message are recorded, or the object is confirmed gone and the cause recorded as unrecoverable |
| 3 | Both hop-token properties exist in each environment | "Before the deploy" step 3 (names only), in `aivo-staging` then `aivo-prod` | both names are listed for each |
| 4 | Pristine first install | the canonical deploy to a disposable or staging namespace with no prior release | the two "Reading the result" lines, 5 keys, pods Ready, smoke green, and `helm history` showing revision 1 |
| 5 | Upgrade and rollback | deploy the next manifest, then re-deploy the previous one | each run shows the reconcile lines before any pod of that revision starts |
| 6 | Staging canary with traffic held | staging deploy with every routed model still in `AIVO_MODEL_KILL_SWITCH` | `/readyz` green and zero admitted inference routes |
| 7 | Per-hop authentication | one bounded invocation per pool with the scoped synthetic principal (`INFERENCE_SECURITY_RUNBOOK.md` §3, §10a) | each returns the expected model, binding and runtime digest; a call with the other pool's token, and one with no token, are refused |
| 8 | Pool capacity qualification | `CAPACITY_QUALIFICATION.md` §6–§8 on the real GPU profile | the matrix has measured cells; today every cell is `BLOCKED_REAL_ENV` |
| 9 | IEP agent admission profile | the IEP agent's prompt scaffold (about 9.1 KB) exceeds the gateway's default 8,192-byte input bound, so the IEP advisory route is refused at admission until a qualified profile raises it (`AIVO_GATEWAY_*` and the ai-svc twins `AI_IEP_AGENT_PROMPT_BUDGET_BYTES` / `AI_IEP_AGENT_MAX_OUTPUT_TOKENS`, changed together) | the bound is raised from a qualification result in row 8, and an IEP advisory turn is admitted in staging |
| 10 | Application traffic | a model removed from `AIVO_MODEL_KILL_SWITCH` with a committed serving-gate GO and signed stage decision | a separate reviewed change — not part of an install |

Rows 4–10 depend on the rows above them. Until row 7 is closed for a pool, do
not describe that pool's model as connected; until row 10, do not describe it
as serving application traffic.

## Not verified by the change that added this runbook

- No cluster was available: the reconciliation is covered by shim tests
  (`scripts/deploy/__tests__/deploy-from-manifest.test.mjs`) and the values
  contract by static tests. A pristine install in a disposable cluster and a
  staging canary with traffic held are still to be run.
- The chart render of the changed values files was not executed locally
  (no `helm` binary in the authoring environment). The CI render gate is the
  first real render (row 1 above); `ci.yml` accepts `workflow_dispatch` on any
  branch, so it does not need to wait for a pull request.
- The cause of the original ESO failure is unconfirmed (see "What failed").
