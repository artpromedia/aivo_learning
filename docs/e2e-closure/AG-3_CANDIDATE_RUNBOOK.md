# AG-3 runbook — exact-build staging candidate

Owner: Antigravity (lead). Tools: DV-4. Staging only; every step below
refuses production.

## 1. Build and deploy the candidate

1. Dispatch `build-artifacts.yml` on the candidate commit. Keep the run id and
   download its `release-manifest` artifact (`release/release-manifest.json`).
2. Dispatch `deploy-staging.yml` with that release. Wait for `deploy`,
   `deploy-backend` and `smoke-backend` to finish green.

## 2. Verify every surface serves the candidate

From a runner or pod that can reach the in-cluster service names (the same
place `smoke-all.sh` runs, e.g. a pod in `aivo-staging`):

```bash
RELEASE_MANIFEST=release/release-manifest.json \
EXPECTED_SHA=<candidate 40-hex> MODE=strict ENVIRONMENT=staging \
RELEASE_VERIFY_OUT=served-release.json \
node scripts/e2e/staging-release-verify.mjs
```

- Surfaces come from the manifest's `images`: every app (web, platform-admin,
  help-center, shop) via its staging host and every service via
  `http://<deployment>.aivo-staging.svc.cluster.local:<port><health>`.
  Mobile and ops images are listed as bound by digest.
- Override hosts with `APP_HOSTS` / `SURFACE_URLS` (JSON) or the service URL
  with `SERVICE_URL_TEMPLATE` (`{name} {k8sDeployment} {namespace} {port} {health}`).
- Exit 0 = verified, 1 = a surface is stale/unreachable/has no `sha`, 2 = refused
  (production environment, namespace or host).
- Known gap: help-center and shop `/api/health` do not report `sha` yet, so
  strict mode fails them until they do.

## 3. Seed the audit tenant

With staging DB access and the secrets loaded from the staging secret store:

```bash
DATABASE_URL=<staging> AIVO_PERSONA_SEED_TARGET=staging \
STAGING_PERSONA_PASSWORD=… AIVO_TEST_PASSWORD=… AIVO_TEST_PIN=… \
node scripts/e2e/seed-candidate-audit-tenant.mjs --dry-run   # plan, names missing secrets
node scripts/e2e/seed-candidate-audit-tenant.mjs
```

Steps: release certification → P1–P5 personas → P3 community facilitator →
eight workforce staff. Re-running is the reset. It never touches the shared CI
roster (`scripts/ops/staging-fixture-controller.mts`). Then seed the web app
and persona fixtures per `scripts/ops/seed-staging-personas.mjs`.

## 4. Fill the persona sheet

Copy `CANDIDATE_PERSONA_SHEET_TEMPLATE.md`, fill the commit, run ids and
secret references (never values), and attach it with the release verify
record to the receipt.

## 5. Receipt

A finding closes only on a receipt naming the candidate commit, the
`served-release.json` with `verified: true`, and the journeys run against it.
