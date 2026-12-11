# Focus Production Read-Back Runbook

This runbook is for the production operator running `scripts/ops/focus-production-readback.mjs` to verify that AIVO Focus is off in production (`web-learner`, `billing-svc`, and tenant `district_settings.feature_overrides`).

Every operational detail below comes from `scripts/ops/focus-production-readback.mjs` and `scripts/ops/__tests__/focus-production-readback.test.mjs`.

---

## 1. Read-only guarantees

`scripts/ops/focus-production-readback.mjs` enforces read-only access in code:

- **Kubernetes (`assertReadOnlyKubectl`):** Only `kubectl ... get deployment` and `kubectl ... get configmap` are allowed. Any other verb or resource (including `secret`) throws before `kubectl` is spawned.
- **PostgreSQL (`assertReadOnlySql`, `pgEnvFromUrl`):** Runs a single `SELECT` inside `BEGIN TRANSACTION READ ONLY; ... ROLLBACK;` with `PGOPTIONS=-c default_transaction_read_only=on`. Any non-read-only SQL keyword throws before `psql` is spawned.
- **Credentials (`scrub`):** The database URL is read only from an environment variable (never CLI argv), split into `PGHOST`/`PGPORT`/`PGDATABASE`/`PGUSER`/`PGPASSWORD`/`PGSSLMODE` for `psql`, and scrubbed from error output.
- **Tenant privacy:** The database query returns `tenantId`, `tenantType`, and `focusSessions` only — never tenant names.

---

## 2. Pre-flight self-check (offline)

Before running against production, run the unit test suite locally to confirm the script's read-only guards and parsers pass:

```bash
node --test scripts/ops/__tests__/focus-production-readback.test.mjs
```

Confirm all tests pass before proceeding.

---

## 3. Running the read-back

1. Export `FOCUS_READBACK_DATABASE_URL` in your shell directly from your secret store (read-only production PostgreSQL role). **Never pass the database URL on the command line, and never paste it into chat, tickets, or logs.**
2. Run the read-back command:

```bash
node scripts/ops/focus-production-readback.mjs \
  --context <prod-context> \
  --namespace aivo-prod \
  --database-url-env FOCUS_READBACK_DATABASE_URL \
  --json
```

3. Immediately clear the database URL from your shell environment:

```bash
unset FOCUS_READBACK_DATABASE_URL
```

### Defaults and options

- `--namespace` defaults to `aivo-prod`.
- `--web-deployment` defaults to `web-learner`.
- `--billing-deployment` defaults to `billing-svc`.
- `--database-url-env` defaults to `FOCUS_READBACK_DATABASE_URL`.
- `--json` outputs structured JSON; omit `--json` for the human-readable text format.
- There are no skip flags. A section is left out only when its input is missing: without `--context` the web and billing sections are absent, and with the database variable unset or empty the tenant-override section is absent. Both missing is a usage error (exit 2).

### Container selection note (`billing-svc`)

`readDeploymentFlags` selects the container named `app` if present, otherwise falls back to the first container (`containers[0]`).

In this repository, there is no `billing-svc` Deployment manifest under `infra/k8s/`. `ci/components.json` declares `billing-svc` as a Helm deployment using `infra/helm/aivo-service` (`k8sDeployment: "billing-svc"`), `scripts/deploy/deploy-from-manifest.sh` passes `--set serviceName=billing-svc` with `infra/helm/aivo-service/values-production-billing-svc.yaml`, and `infra/helm/aivo-service/templates/deployment.yaml` renders a single container named `{{ .Values.serviceName }}` (`billing-svc`). Because that container is not named `app`, the script falls back to the first container (`containers[0]`). Confirm the `container` field in the JSON output matches the live `billing-svc` container in `aivo-prod`.

---

## 4. Exit codes

| Exit code | Meaning |
|---|---|
| `0` | Every section that ran read cleanly. A section that did not run does not count, so exit `0` with the database variable unset means the tenant check never happened. Exit `0` also does not mean Focus is off: check the values against the pass criteria. |
| `1` | A section that ran returned an error (`kubectl` failure, `psql` failure). The error is printed in that section; no value is guessed. |
| `2` | Usage or input error, with no report printed: an unknown option (there is no `--help`), a missing option value, `--database-url` on the command line, neither `--context` nor a database URL given, or a database URL that is not a valid `postgres://` URL. |

---

## 5. Pass criteria

A production read-back **PASSES** only when all of the following hold:

1. **Exit code is `0` and all three sections are present.** The JSON must contain `kube.web`, `kube.billing` and `tenantOverrides`. If `tenantOverrides` is missing, the database variable was not set in the shell that ran the command: record FAIL and run again.
2. **`web-learner`:** `AIVO_FEATURE_FOCUS_SESSIONS` resolves **off** (`effective: false`) and its source is not a Secret (see §6).
3. **`billing-svc`:** `AIVO_FEATURE_FOCUS_SESSIONS` resolves **off** (`effective: false`) and its source is not a Secret (see §6).
4. **`AIVO_KILL_FOCUS`:** Reported as it stands (effective value, raw value, and source) for both `web-learner` and `billing-svc`.
5. **Tenant overrides:** Zero tenant overrides enable `focusSessions` (`tenantOverrides.enabling` is `[]` in JSON; the text output says `tenant overrides turning focusSessions ON: 0`), unless the owner has explicitly listed an approved tenant ID in advance.
6. **Secret-backed values confirmed (if any):** See §6 below.

If any criterion fails, record **FAIL** with the reason and escalate to the release owner before proceeding.

---

## 6. Values from Kubernetes Secrets

The script **never reads Kubernetes Secrets**. Two output patterns require human confirmation by a person with Kubernetes Secret read access:

- **Direct `secretKeyRef`:** The script reports `value: null`, `effective: false` and `source: "secret <name>, not read"`. **`effective: false` here only means the value was not read.** It is not evidence that Focus is off, so this case can never pass on `effective` alone.
- **`envFrom` Secret refs:** the script lists mounted `envFrom` Secrets under `unresolved` (text output: "could also be set by ... (not read)"). This can appear even when a ConfigMap supplied the value, because a later Secret could override it. For `billing-svc` in production, `infra/helm/aivo-service/values-production.yaml` enables External Secrets, so the chart adds a `secretRef` named `<release>-external` ahead of the entries in `values-production-billing-svc.yaml` (`aivo-common-env`, `billing-svc-secrets` and a ConfigMap).

Whenever `AIVO_FEATURE_FOCUS_SESSIONS` is reported as `secret <name>, not read` or lists unresolved Secret refs, a person with Secret access must inspect those Secrets out of band and confirm `AIVO_FEATURE_FOCUS_SESSIONS` is not set to a truthy value (`1`, `true`, `yes`, `on`) before the read-back can be judged **PASS**. Do not paste Secret contents into the record.

---

## 7. Read-back record template

Store the completed record in the owner-designated location (no database URLs, no Secret values, no tenant names, and no personal names unless the owner explicitly asks for names):

```markdown
# Focus Production Read-Back Record

- **Date (UTC):** YYYY-MM-DD
- **Deployed / candidate commit SHA:** `<commit-sha>`
- **Operator role:** `<operator-role>`
- **Kube context label:** `<prod-context>`
- **Namespace:** `aivo-prod`
- **Exit code:** `<0 | 1 | 2>`

## Web (`web-learner`, container: `<container-name>`)
- `AIVO_FEATURE_FOCUS_SESSIONS`: effective=`<true|false>`, raw=`<value|unset>`, source=`<source>`
- `AIVO_KILL_FOCUS`: effective=`<true|false>`, raw=`<value|unset>`, source=`<source>`
- Unresolved Secret refs (if any): `<none | secret names + out-of-band confirmation status>`

## Billing (`billing-svc`, container: `<container-name>`)
- `AIVO_FEATURE_FOCUS_SESSIONS`: effective=`<true|false>`, raw=`<value|unset>`, source=`<source>`
- `AIVO_KILL_FOCUS`: effective=`<true|false>`, raw=`<value|unset>`, source=`<source>`
- Unresolved Secret refs (if any): `<none | secret names + out-of-band confirmation status>`

## Tenant overrides (`district_settings.feature_overrides->'focusSessions'`)
- **Total rows with `focusSessions` key:** `<count>`
- **Enabling override count:** `<count>`
- **Enabling tenants (IDs and types only — never tenant names):**
  - `<none | tenantId=<id>, tenantType=<type>, focusSessions=<value>>`

## Judgement
- **Result:** `<PASS | FAIL>`
- **Reason:** `<one-line justification against pass criteria>`
```
