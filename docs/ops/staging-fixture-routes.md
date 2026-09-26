# Staging fixture-control routes (`/api/__test__/*`)

Deterministic Mobile E2E needs staging state no product surface can (or
should) create on demand: leased single-use invitation tokens, an
assigned-and-unsubmitted quiz, a READY homework assignment, a not-started
lesson session, CAREGIVER/THERAPIST seed accounts, genuine learner
setup-completion evidence, and a non-chargeable Pro entitlement. Four
services plus the web app expose fixture-control routes for exactly that,
following the repo's established
`/api/__test__` convention (identity-svc/family-svc/admin-svc pioneered it
for the web E2E compose stack):

| Service      | Route                              | Converges                                          |
| ------------ | ---------------------------------- | -------------------------------------------------- |
| identity-svc | `POST /api/__test__/mint-invite`   | fresh identity invitation (raw token in the 201 response ONLY) |
| identity-svc | `POST /api/__test__/seed-account`  | CAREGIVER / THERAPIST accounts (self-serve registration excludes those roles) |
| family-svc   | `POST /api/__test__/quiz-fixture`  | teacher linkage + published quiz + cleared submissions (`quiz.assigned_unsubmitted`) |
| family-svc   | `POST /api/__test__/pro-entitlement` | CANONICAL live Pro plan assignment for a learner (final delta gap C) — the record billing-svc's subjects routes and the collaboration seat policy read. Non-chargeable by construction: no subscription/gateway reference, sponsorship `consumer`; audited via the hash-chained family audit log (`E2E_FIXTURE_PRO_ENTITLEMENT`). |
| tutor-svc    | `POST /api/__test__/homework-assignment` | READY assignment with deterministic problems, bypassing OCR (`homework.ready`) |
| learning-svc | `POST /api/__test__/lesson-session`| one CONTENT_READY lesson session (`lesson_run.beta_not_started`); pass `tenantId` for a freshly created learner (nothing to infer a tenant from) |
| comms-svc    | `POST /api/__test__/in-app-notification` | one parent in-app notification row `{parentId, learnerId?, title, body, link?}` (`notification.destination_rows`): a linked row (deep link to the completed session) + a legacy row (no link) per run, and — on the MUTATING verbs only — the filler rows that top the parent's inbox up to 12 so the web notification-destinations journey has a real ≥200px departure scroll on a fresh environment. Depth is measured through the parent's ordinary `GET /api/comms/in-app-notifications` read (BFF), so a mature inbox adds nothing; the top-up is bounded by the minimum, never unbounded. |
| web          | `POST /api/__test__/learner-readiness` | the GENUINE setup-completion evidence `resolveSetupState()` reads (final delta gap A): direction `ready` transactionally upserts a SUBMITTED parent `learner_assessments` row (satisfying the product's own completeness trio) + a `learner_baselines` row; direction `setup_needed` removes both. Never a status override — the response's `status` is re-derived server-side, and the controller re-reads the ordinary roster before trusting anything. Audited (`e2e_fixture_learner_readiness`). |
| web          | `POST /api/__test__/brain-state` | the WEB-LOCAL twin of learning-svc's `brain-state`: the web app's own `/api/lesson-shell/prepare` gates on `brain_states` in ITS database (governing reader `newestBrainState` + `isTeachReadyBrain`), which no backend fixture can populate. Idempotent — a teach-ready newest row (approved/amended) is reused (200), otherwise ONE approved row is appended at newest-version+1 (201) with the learner's web-local baseline id as provenance; refuses learners absent from the web mirror (422). The response is re-derived through the same reader the gate uses. Audited (`e2e_fixture_brain_state`). Deploy — Staging #926: without it the browser Focus journeys received a well-formed non-ready payload (HTTP 200, no sessionId). |
| web          | `POST /api/__test__/pro-entitlement` | the WEB-LOCAL twin of the canonical Pro assignment (the web subjects fallback route's `PLAN_NOT_PRO` 409 gate reads it). Audited (`e2e_fixture_pro_entitlement`). |
| family-svc   | `POST /api/__test__/e2e-learner-remove` | NAMESPACE-GUARDED removal of ONE E2E-managed learner, so the roster can be converged to the contract EXACTLY (an unexpected learner, or a duplicate of a canonical alias). **The caller is never trusted:** the marker is pinned SERVER-SIDE (`E2E_LEARNER_NAME_MARKER`, default `E2E`) — a caller that passes a different one gets `409 marker_mismatch` and nothing is deleted, so the caller cannot widen the namespace. Against that pinned marker the route re-derives the learner's stored name and answers `409 not_in_e2e_namespace` unless the name's LAST token matches, plus `409 name_mismatch` when the caller's `expectedName` disagrees with the stored one (a stale roster read). Removal is a bounded transaction — the dependents family-svc's own fixture routes create (plan assignment, teacher link, quiz submissions + responses), then the learner row; anything else still referencing the learner makes it fail, and the route reports `removed:false` with the cause rather than cascading into data it does not own. Idempotent (an absent learner answers `removed:true`), audited (`E2E_FIXTURE_LEARNER_REMOVED`). |
| family-svc   | `POST /api/__test__/fixture-lease` | The single shared authority behind the EXCLUSIVE mutable-identity leases (`e2e_fixture_leases`, migration `0244`). `{"op":"read"}` returns the record + version; `{"op":"cas"}` writes ONLY if the row is still at the version the caller read (including `expectedVersion: null` meaning "I expect the slot to be empty", which loses when a row is present) — `INSERT ... ON CONFLICT DO NOTHING` for a free slot, `UPDATE ... WHERE resource = $1 AND version = $2` for a renewal/takeover, `DELETE ... WHERE version = $2` for a release. One statement, so two lanes racing for the same identity cannot both win. Expiry, stale takeover, re-entrancy and cross-tenant refusal are decided by the caller (`scripts/ops/fixture-lease.mts`, unit-tested against these exact semantics); the route's job is the atomicity and only that. |
| all six      | `GET /api/__test__/status`         | diagnostics only (mobile E2E delta gap G): mutates nothing, answers `200 {ok, service, testMode, fixtureAuth, sha}` on a valid `x-fixture-auth` header and `401 {"error":"fixture-auth"}` on a mismatch — a deliberate, NARROW exception to the 404 indistinguishability below so `scripts/e2e/fixture-route-diagnose.mjs` can tell "release not deployed" / "TEST_MODE off" / "token mismatch" / "available" apart BEFORE convergence. Registered only under the test-mode gate + non-production, same as every other route, so production still answers 404. |

The staging fixture controller (`scripts/ops/staging-fixture-controller.mts`,
see its runbook) is the only intended caller; it reaches the four services
through the BFF (`{base}/api/bff/<svc>/api/__test__/...`) and the web app's
own routes directly (`{base}/api/__test__/...` — the web app IS the BFF).

## The triple gate

Every fixture route requires ALL of:

1. **`<SVC>_TEST_MODE=1`** (`IDENTITY_TEST_MODE` / `FAMILY_TEST_MODE` /
   `TUTOR_TEST_MODE` / `LEARNING_TEST_MODE`; `WEB_TEST_MODE` for the web
   surface, shipped `"0"` in the base web-flags configmap and flipped only
   by the staging kustomize overlay) — off by default everywhere.
2. **Anti-production hard refusal in code** — `NODE_ENV !== "production"`
   for the four services; the web surface gates on
   `AIVO_DEPLOY_ENV !== "production"` instead because the web Dockerfile
   pins `NODE_ENV=production` in every environment (the Next.js runtime
   requires it) — `AIVO_DEPLOY_ENV` ships `"production"` (fail-closed) in
   the base configmap and only the staging overlay sets `"staging"`.
   A mis-set flag in production still registers nothing.
3. **`x-fixture-auth` shared secret** — the service env `FIXTURE_AUTH_TOKEN`
   must be set (routes stay dark without it, with one warn log) and every
   request must present the matching header (constant-time comparison;
   mismatch answers the anonymous `404 {"error":"Not found"}` so the routes
   are indistinguishable from absent). Staging is internet-reachable through
   the BFF — the header is what keeps "reachable" from meaning "callable".
   The web pod already receives the token through `aivo-common-env`
   (`aivo-staging/internal-auth`), the same Vault document the services use.

The controller adds a fourth, structural gate on its side: it refuses
production hosts and namespaces outright (`rejectedEnvironments` in
`e2e/fixtures/required-state.yaml`), before any request is made.

## Enabling in staging (one-time)

1. **Seed Vault first**: `scripts/ops/vault-seed-paths.sh staging` now
   generates `FIXTURE_AUTH_TOKEN` under `aivo-staging/internal-auth`.
   Order matters — `values-staging.yaml` references the property via
   ExternalSecrets, and a missing Vault field fails the whole secret sync
   (fail-closed by design).
2. **Deploy staging**: `infra/helm/aivo-service/values-staging.yaml` already
   sets the four `*_TEST_MODE: "1"` flags and syncs `FIXTURE_AUTH_TOKEN`.
   `values-production.yaml` pins the flags to `"0"` and provisions no token.
   The WEB surface flags ship in the kustomize overlays instead: the base
   web-flags configmap is fail-closed (`WEB_TEST_MODE: "0"`,
   `AIVO_DEPLOY_ENV: "production"`), `infra/k8s/web/overlays/staging` opens
   the gate, and the production overlay re-pins both.
3. **Mirror the secret to GitHub Actions**: create the repo secret
   `FIXTURE_AUTH_TOKEN` with the same value (Settings → Secrets and
   variables → Actions). This is what `mobile-e2e.yml` hands the controller.

## How CI uses it (`mobile-e2e.yml`, mobile E2E delta)

- **`seed-preflight`** (non-PR lanes) first proves the deployed release
  (`scripts/e2e/staging-release-verify.mjs` — strict SHA equality on the
  post-deploy lane) and differentiates dark routes per service
  (`scripts/e2e/fixture-route-diagnose.mjs` via `GET /api/__test__/status`),
  then runs the controller's **`converge`** verb (provision + reset + fresh
  leases) scoped with `--only` to the aliases the selected suite reads.
  Every selected alias must come out `verified` — a failure FAILS the job
  and blocks the device jobs (never advisory). The manifest (fingerprints
  and non-secret resolved ids only — never tokens) is uploaded as the ONE
  canonical fixture authority; the semantic health gate then validates
  exactly the state the flows will use, from that resolved state only.
- **Device jobs** (`android-e2e` / `ios-e2e`) download the manifest artifact
  independently, re-verify every selected alias and adopt its safe
  `resolvedEnv` locally (`scripts/e2e/adopt-fixture-manifest.mts`) — resolved
  ids never travel as job outputs, and there is no static-ID fallback on
  non-PR lanes. Each job then mints its own invite lease right before the
  flows run (the ~30-min invite TTL from `required-state.yaml` must not be
  spent on the Gradle/Xcode build), via `renew --only
  invite.identity_new_account,invite.collaboration_existing_account` —
  `renew` remains invitation-lease-ONLY. Tokens are masked and never cross
  job boundaries.
- **No bootstrap fallback on non-PR lanes**: a missing `FIXTURE_AUTH_TOKEN`
  fails the diagnose gate and the lease steps with the honest cause — flows
  never silently fall back to a rotting static invite token.
- **The PR lane leases its invite too**: identity-svc caps every minted
  invitation at 60 minutes, so a static `MAESTRO_INVITE_TOKEN` secret
  structurally cannot stay valid between runs. Same-repo PR runs mint the
  IDENTITY invite per run (`renew --only invite.identity_new_account` —
  `mint-invite` is additive-only, so it can never race the collab rotation
  reserved for the serialized non-PR lanes); the static secret survives only
  as the bootstrap fallback while `FIXTURE_AUTH_TOKEN` is unprovisioned.
- **PR runs** otherwise never mutate staging (fixture convergence, resets and
  the collab rotation are gated off `pull_request`; forks have no secrets and
  skip the device jobs entirely) and keep their repo-var identifiers — the PR
  lane is a binary check against CURRENT staging, labelled as such.
- **Serialization**: all non-PR mobile lanes and the manual
  `provision-staging-e2e-fixtures.yml` workflow share the repo-scoped
  `staging-fixtures-mutation` concurrency group, so two mutating convergences
  can never interleave.

## Local / compose

`docker-compose.e2e.yml` sets the flags plus a fixed dev token
(`e2e-fixture-auth-dev`) for identity-svc and family-svc, so the routes are
exercisable in the ephemeral CI stack. tutor-svc and learning-svc are not in
the compose stack today.

## Invariants (do not weaken)

- Raw invitation tokens appear ONLY in a mint response and the 0600
  `--secrets-out` file; never in manifests, artifacts, audit logs, or job
  outputs. The manifest schema's secret self-scan enforces this.
- The routes must never be registered in production; new routes copy the
  triple gate verbatim.
- A dark or failing fixture route must surface as an honest per-alias
  failure (`fixture-auth:` / `staging-test-mode:` classes from the
  controller), never as a silent pass or a masked green.
- `e2e-learner-remove` is the ONLY route that deletes anything, and its
  namespace guard is server-side and non-negotiable: the marker comes from the
  deployment (`E2E_LEARNER_NAME_MARKER`), not the request, and the stored name
  is re-derived here. It never removes a learner on the caller's say-so.
  Widening the marker test (a `contains` instead of a last-token match, or
  taking the marker from the body again) would put real family data inside the
  blast radius — do not.
- `fixture-lease` must stay a pure compare-and-set. Any "force" or
  "steal the lease" affordance would defeat the exclusivity two parallel lanes
  depend on; a wedged lease is meant to be recovered by its EXPIRY, which every
  acquisition already honors.
