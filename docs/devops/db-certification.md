# Real-Postgres family + IEP + web + learning + integration + assessment certification (P07)

`verify` — the required status context on `main` — cannot pass unless every
DB-gated `family-svc`, `iep-svc`, `apps/web`, `learning-svc`,
`integration-svc` and `assessment-svc` suite has **executed against a real,
fully migrated Postgres 16 with zero skipped, todo or failed cases**.

Why: green CI run 35805408452 (verify-test job 107004991344) reported 375
family-svc and 159 iep-svc real-Postgres cases as `# SKIP` — the app_runtime
RLS read matrix, all 18 observations-atomic cases, the C06 replay/repair and
C07 consent-binding/race probes — because `verify-test` has no database and
every gate skips there. apps/web's six `*.pg.test.ts` suites skipped the same
way (verify-test runs the web app on PGlite): the C09 safety lease /
abandoned-lease takeover / delivery races, the C10 event-consumer claim races
and legacy offsets ledger, and the P08 two-replica revocation proof. The
existing canonical IEP / family E2E golden journeys stay required; they do
not execute these suites.

learning-svc and integration-svc suites DID run with a database — inside
`billing-integration` (`pnpm --filter @aivo/<svc> test`) — but every one of
them self-skips without `DATABASE_URL` and that job conclusion never showed
which suites executed, so no P11 journey check could rest on them (the
certificate declared producer gaps for the learning-svc concurrency /
completion suites and the integration-svc connector suites). They now have
legs of their own with per-suite attestations; billing-integration keeps
running them as before. Connector disconnect / imported-data delete and the
credential-refresh bounded retry used to run only in integration-svc suites
without a database (fakes and route mocks). They now have real-Postgres suites
too: `src/__tests__/connection-disconnect-data-delete.test.ts` (the real routes)
and `src/__tests__/connection-credential-refresh-retry.test.ts` (the production
queue handler on persisted connection state). The second found two defects,
fixed with it: advisory locks stranded on pooled connections, and sync logs
left `running` after a retry or dead-letter.

assessment-svc's 29 DB suites (the transactional baseline finalize, the family
view's governing revision and guardian acknowledgement, reviewed-bank serving,
baseline readiness and requirement policy, official IEP evidence) never ran
with a database in any CI job: `verify-test` has none, and the service was in
neither billing-integration nor the migration-cycle post-cycle suites. A
regression stayed red there unseen: since c16e1d532 the retired
`/api/iep/parse` stub authenticates before its 410, and
`official-evidence-materializer` still posted to it anonymously (401). Two
bank suites could never both run in one database: the grade-band suite
skipped without the v2 bank, the `bank_insufficient` refusal suite skipped
with it. The leg imports the reviewed v2 bank, the grade-band suite FAILS
under the strict env when that bank cannot serve every onboarding band, and
the refusal suite provisions its own database on the leg's server holding
only its narrow fixture bank, so both execute in one leg.

## Pieces

| Piece | Where |
|---|---|
| Required-suite manifest (must equal source discovery) | `scripts/ci/db-certification-manifest.json` |
| Runner / verifier (Node builtins + `psql`) | `scripts/ci/db-certification.mjs` |
| Process-tree supervisor (timeouts kill the whole suite tree) | `scripts/ci/db-certification-supervisor.mjs` |
| node:test machine reporter (NDJSON) | `scripts/ci/db-certification-node-reporter.mjs` |
| Negative harness (no DB; fixtures shaped from real reporter output, paths normalised and secrets planted, plus a live node:test reporter run) | `scripts/ci/__tests__/db-certification.test.mjs`, `scripts/ci/__fixtures__/db-certification/` |
| Strict in-suite gates (`AIVO_REQUIRE_DB_CERTIFICATION=1`) | `services/family-svc/test/helpers/db-gate.ts`, `services/iep-svc/src/routes/__tests__/{global-setup,helpers}.ts`, `apps/web/src/test/pg-gate.ts`, `services/learning-svc/src/routes/__tests__/helpers/db-gate.ts`, `services/integration-svc/src/__tests__/helpers/db-gate.ts`, `services/assessment-svc/test/helpers/db-gate.ts` (each proven by a `db-certification-gate` suite where the service has one) |
| CI legs + fan-in | `.github/workflows/ci.yml` jobs `db-certification-family`, `db-certification-iep`, `db-certification-web`, `db-certification-learning`, `db-certification-integration`, `db-certification-assessment`, `db-certification` (all `verify` needs) |

## The services

| Manifest id | Suites | Database / journal | Runtime role |
|---|---|---|---|
| `family-svc` | node:test, `test/*.test.ts`, concurrency 3, `OMP_THREAD_LIMIT=1` | `DATABASE_URL`, packages/db journal (`pnpm --filter @aivo/db run db:migrate`) | `app_runtime`, used by the RLS matrix |
| `iep-svc` | vitest, files serialized | `AIVO_TEST_DATABASE_URL`, packages/db journal | `app_runtime`, post-run RLS probe only |
| `web` | vitest over `src/` + `scripts/`, files serialized (the suites lock and migrate shared tables) | `DATABASE_URL` = the web app's **own** database, built from its **own** journal `apps/web/src/server/db/migrations` (`db-certification.mjs migrate --service web`, the drizzle migrator the app runs at boot) — never the packages/db one | none: the web app connects as its database's owner |
| `learning-svc` | node:test over `tests/`, `src/routes/__tests__/`, `evals/__tests__/` (non-recursive, exactly the package `test` globs), concurrency 3 | `DATABASE_URL`, packages/db journal | none: the service connects as the owner and no suite uses `app_runtime` |
| `integration-svc` | vitest over `src/__tests__/` + `__tests__/` (the vitest `include`), files serialized | `DATABASE_URL`, packages/db journal; the strict gate refuses an `AIVO_TEST_DATABASE_URL` naming another database | none |
| `assessment-svc` | node:test over `test/` (non-recursive, exactly the package `test` glob), concurrency 3 | `DATABASE_URL`, packages/db journal, plus the reviewed v2 bank (`pnpm assessment:bank:import:v2`) imported before the run; the strict gate refuses an `AIVO_TEST_DATABASE_URL` naming another database, and a missing or inadequate bank fails the grade-band suite (`prerequisiteSkipOrFail`) | none: the service connects as the owner and no suite uses `app_runtime` |

`src/app/api/marketing/enquiry/__tests__/c12-probe-live-intake.test.ts` is
DB-gated too, but its `DATABASE_URL` is the **platform** (packages/db)
database with comms-svc and admin-svc mounted in-process: a different
database contract. The manifest names it under `otherDbContractSuites`
(so discovery stays exact) and every web attestation records it as
`certifiedByThisLeg: false`. No leg certifies it yet.

## What each leg does

1. `check-manifest` — every test file carrying a DB marker is a required
   suite, every listed suite exists and is DB-gated, any non-DB skip gate
   (the live-clamd cases in family-svc, the live-NATS cases in apps/web, the
   live Google Classroom / SIS vendor sandboxes in integration-svc) is named
   with its reason, a DB-gated file of another database contract is named
   with that contract, and — for a service whose manifest entry pins
   `strictGateMarkers` (family-svc, web, learning-svc, integration-svc,
   assessment-svc) —
   every required suite calls the strict gate (`manifest.ungated-suite`
   otherwise: such a suite would skip, not fail, without a database). Drift
   fails.
2. Migrates the job's own `postgres:16` with the service's **complete**
   journal (packages/db's, or for `web` the app's own via `migrate`).
3. `provision-runtime-role` — only on the job's own loopback service
   container (it refuses any other cluster without `--disposable-cluster`) —
   sets a per-run random password on the
   migration-created `app_runtime` role (NOSUPERUSER, NOBYPASSRLS, expiring),
   masks it with `::add-mask::`, sends only a SCRAM-SHA-256 verifier to the
   server, verifies the login (`current_user=app_runtime`, `rolsuper=false`,
   `rolbypassrls=false`) and exports `AIVO_RLS_RUNTIME_DATABASE_URL` through
   `$GITHUB_ENV`. The value is never echoed.
4. `run` — refuses to start on a missing prerequisite (the service's own DB
   env: `DATABASE_URL` for family, web, learning, integration and assessment,
   `AIVO_TEST_DATABASE_URL` for IEP;
   the runtime URL where the service has a runtime role; a schema that is not
   exactly the service's journal — a web leg pointed at a packages/db
   database is refused; a runtime role that is a superuser, BYPASSRLS, not
   `app_runtime`, the owner of a probed table, or on another database; a tool
   a suite declares). It then runs exactly the manifest suites with
   `AIVO_REQUIRE_DB_CERTIFICATION=1` (and the manifest's `runnerEnv`, e.g.
   `OMP_THREAD_LIMIT=1`) through machine-readable reporters (node:test NDJSON
   / vitest JSON) as their own process group under the supervisor: a
   timeout SIGTERMs then SIGKILLs the whole tree (tsx → node --test →
   per-file workers → OCR tools), and a tree that survives fails the leg.
   It evaluates every case, and probes RLS on the runtime role after the run
   (zero rows without a tenant context, exactly one tenant's rows with it).
   Where the service's `runtimeRole` names `isolation`
   (`packages/db/rls/runtime-role-slices.json`; family-svc and iep-svc), it
   then runs the SEC-3 tenant isolation proof on the runtime login, in one
   transaction it always rolls back. For every slice table it requires the
   following, failing with an `rls-isolation.*` code otherwise. In tenant A's
   context, tenant B's row is invisible. An INSERT, or an UPDATE that moves a
   row to tenant B, carrying B's id is refused by row security
   (`42501`; any other refusal fails). An UPDATE or DELETE of B's row reaches
   no row. With no tenant set, the table reads as empty. The catalog must
   show RLS on, FORCE as the spec pins it, `app_runtime` owning nothing, and
   DML only. The plan and the per-table FORCE schedule are in
   `docs/security/rls-runtime-role-plan.md`. To run the proof alone, with no
   suites:
   `node scripts/ci/db-certification.mjs rls-isolation --service family-svc [--out <file>]`.
   It uses the runtime URL, or SET ROLE from `DATABASE_URL` when no runtime
   login exists.
5. Writes a sanitized attestation (tested SHA, schema revision + journal path
   and digest, manifest digest, runtime-role facts, RLS probe counts, the
   isolation proof's per-table facts and outcomes, every
   case id/name/outcome, the other-contract suites it did NOT certify; no
   connection strings, passwords, tokens, e-mail addresses or test payloads)
   and uploads it as `db-certification-<service id>`. A password that is also
   a public name (CI's `postgres`/`postgres`) is masked where it stands as a
   credential, not as a word, so "runtime connection is postgres" stays
   readable.

The fan-in `db-certification` runs the negative harness, then `combine`s the
attestations (one PASS per manifest service, same SHA, one schema revision
per journal, same manifest) into
the stable artifact **`db-certification-attestation`**
(`db-certification-attestation.json`; `schemaRevision` is the packages/db
revision, `schemaRevisions` lists every journal with the legs that certified
it). A release verifier binds to it with:

```bash
node scripts/ci/db-certification.mjs verify \
  --file db-certification-attestation.json --expect-sha <candidate-sha>
```

## P08: the web's family-svc stand-in is held to the real routes

The web leg's two-replica revocation proofs (`p08-revocation-two-replicas`
`.pg.test.ts`, and the notice-page variant) revoke, suspend and reinstate a
guardian through a stateful stand-in for family-svc on `globalThis.fetch`
(`apps/web/src/server/services/safety/__tests__/helpers/fake-family-svc.ts`).
The family leg certifies `services/family-svc/test/p08-family-stand-in-contract`
`.test.ts` (acceptance group `p08-web-stand-in-matches-real-family-routes`): it
boots the REAL family-svc (`src/index.ts` `buildApp` — every route, the global
rate limiter, real RS256 access-token checks) on the leg's own migrated
database, listening on a real port, seeds the same learner and guardian grants
in both, and sends every request of the P08 scenario — prime, suspend,
reinstate, revoke, revoke an unacknowledged co-parent, every refusal the two
routes answer (`/api/family/internal/learners/:id/guardians` and
`/api/access/grants/:id/{suspend,restore,revoke}`) and an outage — to both,
requiring the same status and JSON body at every step. It exposed four
drifts in the stand-in, now fixed (each fails the contract again when
reintroduced): the 401 bodies (`Authentication required` / `Invalid token`),
a step-up (`purpose`) token accepted as a bearer — the stand-in restored a
grant the real route refuses — a non-v4 grant id answered 404 instead of
400, and authentication checked before the id (401 instead of 400).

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
is the same with `AIVO_TEST_DATABASE_URL` and `--service iep-svc`. The web
leg needs its OWN database and no runtime role:

```bash
createdb web_cert   # never the packages/db database
DATABASE_URL=postgres://postgres:postgres@localhost:5432/web_cert \
  node scripts/ci/db-certification.mjs migrate --service web
DATABASE_URL=… node scripts/ci/db-certification.mjs run --service web --out /tmp/cert
```

The learning-svc and integration-svc legs are the family one without a
runtime role (measured locally: 304 s and 30 s of suites; see the ci.yml
leg comments for the hosted-runner sizing):

```bash
createdb learning_cert
DATABASE_URL=postgres://postgres:postgres@localhost:5432/learning_cert pnpm --filter @aivo/db run db:migrate
DATABASE_URL=… node scripts/ci/db-certification.mjs run --service learning-svc --out /tmp/cert
# integration-svc: the same with --service integration-svc (its own database)
```

The assessment-svc leg is the learning one plus the reviewed bank (measured
locally: 72 s of suites at concurrency 3, 33 s for the import). Its
`bank_insufficient` suite and its gate self-test each create (and drop) a
throwaway database on the same server, so the role needs `CREATEDB` (CI's
`postgres` superuser has it):

```bash
createdb assessment_cert
DATABASE_URL=postgres://postgres:postgres@localhost:5432/assessment_cert pnpm --filter @aivo/db run db:migrate
DATABASE_URL=… pnpm assessment:bank:import:v2
DATABASE_URL=… node scripts/ci/db-certification.mjs run --service assessment-svc --out /tmp/cert
```

Ordinary `pnpm test` runs without a database still skip these suites; only
the certification env turns a skip into a failure. `run` needs a clean
tracked tree (the attestation names the commit that ran).

`run --concurrency <n>` (a positive whole number; CI never passes it) caps the
workers: `--test-concurrency` for node:test, `--maxWorkers` for vitest. Each
vitest service runs its OWN vitest — iep-svc is on vitest 4, apps/web on
vitest 2 — and their flags differ: vitest 2/3 also need `--minWorkers=1`
under a low cap, and vitest 4 rejects `--minWorkers`. `run` reads the version
from the service's installed runner package, picks the flags for it, refuses
to start when that version cannot be read (`prereq.runner-version-unknown`),
and records it in the attestation as `runner.version`.

## Maintaining the manifest

- A new DB-gated suite fails `check-manifest` until it is listed; print the
  discovered set with `node scripts/ci/db-certification.mjs discover`.
- `minCases` is each suite's executed-case floor (measured). Raise it when a
  suite grows; lowering it is a reviewed decision, like removing a suite.
- A suite that needs an external binary lists it in `tools`; the leg installs
  it and a missing binary fails before anything runs. In-suite, the strict
  env turns the same prerequisite into a failure (`prerequisiteSkipOrFail`).
- `runnerEnv` may only set thread limits (today `OMP_THREAD_LIMIT`), never a
  database, role or the strict switch. family-svc pins `OMP_THREAD_LIMIT=1`:
  tesseract's default OpenMP pool spin-waits against the concurrent suites
  (40-71 s per OCR measured on a contended 4-CPU host, ~0.3 s single-threaded),
  which pushed an OCR case past the service's 20 s tool timeout.
- A new learning-svc DB suite gates with `const SKIP = dbSuiteSkip();`
  (`src/routes/__tests__/helpers/db-gate.ts`); a new integration-svc one with
  `describe.skipIf(dbSuiteSkip())` or `const URL = dbSuiteDatabaseUrl() ?? ""`
  (`src/__tests__/helpers/db-gate.ts`); a new assessment-svc one with
  `const SKIP = dbSuiteSkip();` or `const URL = dbSuiteDatabaseUrl() ?? ""`
  (`test/helpers/db-gate.ts`), and a run-time prerequisite (a bank, a role)
  goes through `prerequisiteSkipOrFail`. A suite reading the env itself is
  `manifest.ungated-suite` drift.
- A new apps/web DB suite goes through `apps/web/src/test/pg-gate.ts`
  (`const URL_ = pgSuiteDatabaseUrl()`), is named `*.pg.test.ts`, and is
  listed under `web`. A DB-gated file that needs a different database than
  its leg's belongs in `otherDbContractSuites` with that contract — it is
  then visibly NOT certified, so give it a leg of its own.
- Adding a service adds a leg: a `ci.yml` job uploading
  `db-certification-<service id>`, a `needs` entry in the fan-in and in
  `verify` (the harness pins all three), and the service in the P01 release
  policy's `requiredServices` / `requiredJobs`
  (`scripts/ci/candidate-evidence-policy.json`). `verify` in the release
  verifier already requires every manifest service in the combined record.
