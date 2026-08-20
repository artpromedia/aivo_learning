# Staging fixture controller — operator runbook

`scripts/ops/staging-fixture-controller.mts` (AIVO-DR-0021-C · Prompt 2) is the
idempotent controller that CONVERGES staging to the canonical required state in
`e2e/fixtures/required-state.yaml` and emits a `JourneyFixtureManifest`
(validated against `e2e/fixtures/schema.ts` / `journey-fixture.schema.json`).
It replaces manual repository-variable maintenance: instead of hand-curating
`MAESTRO_*` values, you run a verb and read the manifest.

```
node --experimental-strip-types scripts/ops/staging-fixture-controller.mts <verb> \
  --base https://staging.aivolearning.com \
  [--namespace <ns>] [--platform shared|android|ios|web] \
  [--manifest-out <path>] [--revision rYYYY-MM-DD.N] [--json] [--audit-log <path>]
```

Credentials come from **env only** (never argv — argv leaks into `ps`):
`E2E_STAGING_PARENT_EMAIL` / `E2E_STAGING_PARENT_PASSWORD` (`MAESTRO_PARENT_*`
fallbacks), `MAESTRO_LEARNER_PIN_D1..D4`, `MAESTRO_TEACHER_*`, etc. In CI, run
it from the **Provision — Staging E2E fixtures** workflow (`workflow_dispatch`
inputs `verb` + `platform`); the manifest uploads as artifact
`journey-fixture-manifest-<run id>` and a no-secrets table lands in the step
summary.

## Verbs

| verb | what it does | exit-code scope |
| --- | --- | --- |
| `provision` | Converge everything convergeable: parent register (409-tolerated) → verified login; learners **alpha + beta** created only when absent (canonical grade bands `g35`/`k2`, screened against the family-svc canonical feed); foreign-tenant family; learner PIN via the guardian PIN route; collaboration invite minted only when no unconsumed one is inside TTL; caregiver-grant restriction; billing/resource reads. | any failed alias fails the run |
| `verify` | Read-only semantic health per the `verify:` blocks — **no mutations** (no registers, no creates). Learner-PIN verification is a **config read** (`POST /api/auth/learner-profiles`, 409 `PIN_REQUIRED` = unset) — **never a sign-in attempt** (identity-svc's brute-force guard counts every attempt). | any failed alias fails the run |
| `reset` | Re-arm mutated content state: unsubmit/replace quiz, reset homework session, reset lesson run, deselect the Pro subject. Where no reset API exists the alias fails with the named reason (below). | content aliases only |
| `renew` | Re-lease per-suite tokens: pending collaboration invitations are revoked and a **fresh** one is minted (token fingerprinted, never stored); the lease window is re-computed from now + `ttlMinutes`. | invite aliases only |
| `cleanup` | Mark the lease complete and remove per-run artifacts (pending invitations this controller created). **Never deletes the durable family accounts or learners.** | artifact-removal errors only |

## Lease model

A run holds a lease `{namespace, platform, createdAt, expiresAt}` recorded in
the manifest. `namespace` defaults to `<platform>-<GITHUB_RUN_ID>-<attempt>`
(locally `<platform>-local-<user>`); TTLs come from `required-state.yaml`
(`leases.ttlMinutes` for the lease, `inviteTtlMinutes` for per-suite tokens).
Separate platform leases preserve fixture isolation; until per-platform staging
identities exist, android→ios serialization in `mobile-e2e.yml` carries the
isolation and both lease from `shared`.

## Production rejection (fail closed, no bypass)

Before any network call, the controller parses
`rejectedEnvironments` from `required-state.yaml` and refuses (exit **3**)
when:

- the `--base` host **equals** a rejected host, or is a subdomain of a rejected
  fully-qualified production host (`app.` / `api.` / `www.aivolearning.com`;
  the apex rejects exact matches so `staging.aivolearning.com` stays legal), or
- the namespace matches any `namespacePatterns` entry (`^aivo-prod`, `^prod`,
  `production`).

This check lives **inside** `runController` in
`staging-fixture-controller-core.mts`, ahead of every API call. There is
deliberately **no flag** that skips it, and a `required-state.yaml` missing the
rejection rules also refuses to run. The unit tests pin both axes.

## What converges via real APIs today (approach 2)

All through the product's own public staging surface (web BFF), same as the
existing provisioner:

| alias | converge / verify APIs |
| --- | --- |
| `parent.primary` | `POST /api/auth/register` (409 tolerated) → `POST /api/auth/login`; verify `POST /api/auth/token` (native) + `GET /api/bff/identity/api/users/me` + roster lists alpha+beta |
| `learner.alpha`, `learner.beta` | `GET/POST /api/parent/learners` + canonical screen via `GET /api/bff/family/api/family/activity-feed/:userId` (web-local ghost rows are never trusted). DOB: the create route carries no DOB, so the manifest records **explicit unknown-age semantics** (legal per the contract — never age 0 as data). Profile completion (`setupComplete`) is **verified but not convergeable** — see the honest list. |
| `learner.foreign` | Same chain as the derived foreign family (`+e2e-foreign`), tenant distinctness asserted |
| `learner.pin` | Converge `POST /api/parent/learners/:id/pin` (trusted guardian transaction); verify `POST /api/auth/learner-profiles` config read — **never** a PIN sign-in |
| `invite.collaboration_existing_account` | `POST /api/bff/family/api/access/learner/:id/invite/caregiver` (raw token is returned only at creation and leaves the controller only as a `sha256:<12>` fingerprint); list/revoke via `/api/access/.../invitations` |
| `caregiver.restricted` (policy half) | `PATCH /api/bff/family/api/access/grants/:id/permissions` + grants read — reachable, but blocked today by `caregiver.primary` (below) |
| `teacher.primary` | `POST /api/auth/register` role `TEACHER` + native token verify |
| `resource.article` | `GET /api/parent/resources` slug resolution (content is code-shipped; read-only contract) |
| `billing.catalog` | `GET /api/bff/billing/api/billing/plans` — asserts plan **ids** `free/pro/premium` (never copy) |
| `billing.pro_upgrade_subject` | `GET /api/billing/learners/:id/subjects`; reset re-arms via `PUT` (deselect) |

## Honest list: aliases that FAIL pending a fixture-control API

These are emitted as verification `failed` with a machine-readable
`unimplemented-api:` detail (never `unverified`, never silently ok), and they
fail the verbs scoped to them. Each names the exact route to expose
(`UNIMPLEMENTED_ROUTES` in `staging-fixture-controller-core.mts` is the source
of truth):

| alias | why it cannot converge today | route that must be exposed |
| --- | --- | --- |
| `quiz.assigned_unsubmitted` | `POST /api/family/teacher/quizzes` needs a TEACHER actor linked to `learner.alpha` (cross-tenant `POST /api/teacher/enroll` has no trusted fixture path) and **no unsubmit route exists** (`services/family-svc/src/routes/teacher-quizzes.ts` has `POST /api/family/quizzes/:id/submit` only) | a staging fixture-control quiz seed + `POST /api/family/quizzes/:id/unsubmit` |
| `homework.ready` | the live path is `POST /api/homework-sessions/:id/upload` + `/extract` (`services/homework-svc/src/routes/uploads.ts`) — content-pipeline-dependent, non-deterministic | a fixture ingestion route returning a READY assignment with ≥1 adapted problem |
| `lesson_run.beta_not_started` | no service seeds lesson runs; `lesson_runs` rows are written only by the live lesson flow (read in `services/family-svc/src/routes/parent-dashboard.ts`) | a learning-svc/family-svc fixture route creating a NOT-STARTED run |
| `invite.identity_new_account` | new-account identity invitations are minted only by DISTRICT_ADMIN actors (`services/identity-svc/src/routes/district-invitations.ts`; previewed via `GET /api/auth/invite/:token`) | a staging fixture-control mint for a fresh, TTL'd new-account invite |
| `caregiver.primary` | self-serve registration excludes CAREGIVER (`apps/web/src/app/api/auth/register/route.ts` `ALLOWED_ROLES`); CAREGIVER accounts exist only via the district invite-accept flow | a fixture-control account mint (or extend the register allowlist for staging) |
| `therapist.primary` | same as above for THERAPIST | same |
| `caregiver.restricted` | blocked **by** `caregiver.primary` — the restriction PATCH itself is reachable | unblocks automatically once `caregiver.primary` converges |
| `learner.alpha`/`beta` **setup completion** | completing the profile needs a submitted parent assessment + completed baseline; finalizing the baseline by hand breaks the resume journey, and identity-svc's seed routes (`services/identity-svc/src/routes/test-helpers.ts`) require `IDENTITY_TEST_MODE=1`, which deployed staging never sets | a trusted, transactional profile-completion fixture route |

The services' existing `/api/__test__/*` helpers are **not** the answer as-is:
they are gated behind `*_TEST_MODE=1` + `NODE_ENV !== "production"` and expose
MFA-code reads — the fixture-control API (approach 1) must be a separate,
narrowly-scoped, authenticated, audit-logged surface.

## Security posture — the safe-architecture ladder

1. **Staging-only fixture-control API (preferred future).** Service-side,
   authenticated, audit-logged converge routes compiled out of production
   images. This CLI is built to migrate onto it: each capability group in
   `ControllerApi` (core module) maps 1:1 onto such an API — when it exists,
   only the deps builder in `staging-fixture-controller.mts` changes; the
   convergence logic, manifest and unit tests carry over unchanged.
2. **This CLI (current).** A trusted operations CLI driving the same public
   staging HTTP APIs the product uses — every mutation stays on the product's
   own audited, scoped write paths. Where no API exists it fails honestly (see
   above), never stubs.
3. **Direct DB access from CI (rejected).** **Never happens in this CLI**: no
   DB connection, no `STAGING_DATABASE_URL`, no kubeconfig, no relay pod.
   (The separate `import-bank` workflow job keeps its tunnel for the frozen
   assessment bank — content import, not fixture mutation.)

Secret hygiene: manifests carry `sha256:<12 hex>` fingerprints only; a
self-check scans the serialized manifest for every secret env value and refuses
to write on a hit (including adversarial API responses that echo a secret
back). Audit: every invocation appends a JSONL line (timestamp, verb,
namespace, aliases touched, outcome) to `--audit-log` (default
`$GITHUB_WORKSPACE/journey-fixture-audit.jsonl`) and best-effort POSTs to the
session-scoped web `/api/audit` ingestion route; there is no unauthenticated
staging audit API, so the local log + the workflow step summary is the audit
record when that POST is refused.

## Tests

`scripts/__tests__/staging-fixture-controller.test.mjs` (node:test, no
network — the HTTP layer is injected): idempotent re-provision creates no
duplicates; missing `learner.beta` is repaired exactly once; a consumed
collaboration invite is rotated on `renew`; a submitted quiz triggers the reset
call (and the named failure without the capability); both production-rejection
axes; manifest validity + planted-secret scan; structural round-trip against
`journey-fixture.schema.json`. Runs under `pnpm release:gate:meta`.
