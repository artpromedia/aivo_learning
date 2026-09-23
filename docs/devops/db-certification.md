# Real-Postgres family + IEP certification (P07)

`verify` — the required status context on `main` — cannot pass unless every
DB-gated `family-svc` and `iep-svc` suite has **executed against a real,
fully migrated Postgres 16 with zero skipped, todo or failed cases**.

Why: green CI run 35805408452 (verify-test job 107004991344) reported 375
family-svc and 159 iep-svc real-Postgres cases as `# SKIP` — the app_runtime
RLS read matrix, all 18 observations-atomic cases, the C06 replay/repair and
C07 consent-binding/race probes — because `verify-test` has no database and
every gate skips there. The existing canonical IEP / family E2E golden
journeys stay required; they do not execute these suites.

## Pieces

| Piece | Where |
|---|---|
| Required-suite manifest (must equal source discovery) | `scripts/ci/db-certification-manifest.json` |
| Runner / verifier (Node builtins + `psql`) | `scripts/ci/db-certification.mjs` |
| node:test machine reporter (NDJSON) | `scripts/ci/db-certification-node-reporter.mjs` |
| Negative harness (no DB; fixtures captured from real runs) | `scripts/ci/__tests__/db-certification.test.mjs`, `scripts/ci/__fixtures__/db-certification/` |
| Strict in-suite gates (`AIVO_REQUIRE_DB_CERTIFICATION=1`) | `services/family-svc/test/helpers/db-gate.ts`, `services/iep-svc/src/routes/__tests__/{global-setup,helpers}.ts` |
| CI legs + fan-in | `.github/workflows/ci.yml` jobs `db-certification-family`, `db-certification-iep`, `db-certification` (all `verify` needs) |

## What each leg does

1. `check-manifest` — every test file carrying a DB marker is a required
   suite, every listed suite exists and is DB-gated, and any non-DB skip gate
   (today only the live-clamd cases) is named with its reason. Drift fails.
2. Migrates the job's own `postgres:16` with the **complete** drizzle journal.
3. `provision-runtime-role` — only on the job's own loopback service
   container (it refuses any other cluster without `--disposable-cluster`) —
   sets a per-run random password on the
   migration-created `app_runtime` role (NOSUPERUSER, NOBYPASSRLS, expiring),
   masks it with `::add-mask::`, sends only a SCRAM-SHA-256 verifier to the
   server, verifies the login (`current_user=app_runtime`, `rolsuper=false`,
   `rolbypassrls=false`) and exports `AIVO_RLS_RUNTIME_DATABASE_URL` through
   `$GITHUB_ENV`. The value is never echoed.
4. `run` — refuses to start on a missing prerequisite (the service's own DB
   env: `DATABASE_URL` for family, `AIVO_TEST_DATABASE_URL` for IEP; the
   runtime URL; an incomplete schema; a runtime role that is a superuser,
   BYPASSRLS, not `app_runtime`, the owner of a probed table, or on another
   database; a tool a suite declares). It then runs exactly the manifest suites
   with `AIVO_REQUIRE_DB_CERTIFICATION=1` through machine-readable reporters
   (node:test NDJSON / vitest JSON), evaluates every case, and probes RLS on
   the runtime role after the run (zero rows without a tenant context, exactly
   one tenant's rows with it).
5. Writes a sanitized attestation (tested SHA, schema revision + journal
   digest, manifest digest, runtime-role facts, RLS probe counts, every case
   id/name/outcome; no connection strings, passwords, tokens, e-mail
   addresses or test payloads) and uploads it as `db-certification-<service>`.

The fan-in `db-certification` runs the negative harness, then `combine`s both
attestations (both PASS, same SHA, same schema revision, same manifest) into
the stable artifact **`db-certification-attestation`**
(`db-certification-attestation.json`). A release verifier binds to it with:

```bash
node scripts/ci/db-certification.mjs verify \
  --file db-certification-attestation.json --expect-sha <candidate-sha>
```

## Running it locally

```bash
createdb p07_cert
DATABASE_URL=postgres://postgres:postgres@localhost:5432/p07_cert pnpm --filter @aivo/db run db:migrate
AIVO_RUNTIME_ROLE_PASSWORD=<16+ chars of [A-Za-z0-9_-]> DATABASE_URL=… \
  node scripts/ci/db-certification.mjs provision-runtime-role --service family-svc \
    --disposable-cluster --env-out /tmp/rt.env
. /tmp/rt.env   # exports AIVO_RLS_RUNTIME_DATABASE_URL (file mode 0600)
DATABASE_URL=… node scripts/ci/db-certification.mjs run --service family-svc --out /tmp/cert
```

**`provision-runtime-role` changes a CLUSTER-WIDE role.** Roles are not
per-database: `ALTER ROLE app_runtime … PASSWORD … [VALID UNTIL …]` rotates
(and, with `--valid-for-minutes`, expires) the `app_runtime` login for every
database on that server. The command therefore refuses to run unless the
target is a GitHub Actions job's own service container (`GITHUB_ACTIONS=true`
and a loopback host) or you pass `--disposable-cluster`, declaring the
cluster throwaway. Never pass it for a shared, staging or production
cluster. On a local cluster other people or agents share, reuse the password
they already use (via `AIVO_RUNTIME_ROLE_PASSWORD`) and omit
`--valid-for-minutes`, or better, use a throwaway container.

(`--env-out`, not `--env-file`: node itself claims `--env-file`.) The IEP leg
is the same with `AIVO_TEST_DATABASE_URL` and `--service iep-svc`. Ordinary
`pnpm test` runs without a database still skip these suites; only the
certification env turns a skip into a failure.

## Maintaining the manifest

- A new DB-gated suite fails `check-manifest` until it is listed; print the
  discovered set with `node scripts/ci/db-certification.mjs discover`.
- `minCases` is each suite's executed-case floor (measured). Raise it when a
  suite grows; lowering it is a reviewed decision, like removing a suite.
- A suite that needs an external binary lists it in `tools`; the leg installs
  it and a missing binary fails before anything runs.
