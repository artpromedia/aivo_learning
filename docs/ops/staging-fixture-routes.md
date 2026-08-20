# Staging fixture-control routes (`/api/__test__/*`)

Deterministic Mobile E2E needs staging state no product surface can (or
should) create on demand: leased single-use invitation tokens, an
assigned-and-unsubmitted quiz, a READY homework assignment, a not-started
lesson session, and CAREGIVER/THERAPIST seed accounts. Four services expose
fixture-control routes for exactly that, following the repo's established
`/api/__test__` convention (identity-svc/family-svc/admin-svc pioneered it
for the web E2E compose stack):

| Service      | Route                              | Converges                                          |
| ------------ | ---------------------------------- | -------------------------------------------------- |
| identity-svc | `POST /api/__test__/mint-invite`   | fresh identity invitation (raw token in the 201 response ONLY) |
| identity-svc | `POST /api/__test__/seed-account`  | CAREGIVER / THERAPIST accounts (self-serve registration excludes those roles) |
| family-svc   | `POST /api/__test__/quiz-fixture`  | teacher linkage + published quiz + cleared submissions (`quiz.assigned_unsubmitted`) |
| tutor-svc    | `POST /api/__test__/homework-assignment` | READY assignment with deterministic problems, bypassing OCR (`homework.ready`) |
| learning-svc | `POST /api/__test__/lesson-session`| one CONTENT_READY lesson session (`lesson_run.beta_not_started`) |

The staging fixture controller (`scripts/ops/staging-fixture-controller.mts`,
see its runbook) is the only intended caller; it reaches them through the BFF
(`{base}/api/bff/<svc>/api/__test__/...`).

## The triple gate

Every fixture route requires ALL of:

1. **`<SVC>_TEST_MODE=1`** (`IDENTITY_TEST_MODE` / `FAMILY_TEST_MODE` /
   `TUTOR_TEST_MODE` / `LEARNING_TEST_MODE`) — off by default everywhere.
2. **`NODE_ENV !== "production"`** — a hard refusal in code; a mis-set flag
   in production still registers nothing.
3. **`x-fixture-auth` shared secret** — the service env `FIXTURE_AUTH_TOKEN`
   must be set (routes stay dark without it, with one warn log) and every
   request must present the matching header (constant-time comparison;
   mismatch answers the anonymous `404 {"error":"Not found"}` so the routes
   are indistinguishable from absent). Staging is internet-reachable through
   the BFF — the header is what keeps "reachable" from meaning "callable".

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
3. **Mirror the secret to GitHub Actions**: create the repo secret
   `FIXTURE_AUTH_TOKEN` with the same value (Settings → Secrets and
   variables → Actions). This is what `mobile-e2e.yml` hands the controller.

## How CI uses it (`mobile-e2e.yml`)

- **`seed-preflight`** runs the controller (`renew` + `--secrets-out`): fixture
  aliases converge through the routes, the manifest (fingerprints and
  non-secret resolved ids only — never tokens) is uploaded, leased invite
  tokens are masked and adopted job-locally, and the semantic health gate then
  validates exactly the state the flows will use. Resolved quiz/assignment ids
  supersede the static `MAESTRO_*` repo variables.
- **Device jobs** (`android-e2e` / `ios-e2e`) each mint their own invite
  lease right before the flows run (the ~30-min invite TTL from
  `required-state.yaml` must not be spent on the Gradle/Xcode build), via
  `renew --only invite.identity_new_account,invite.collaboration_existing_account`.
  Tokens are masked and never cross job boundaries.
- **Bootstrap mode**: while the GitHub secret `FIXTURE_AUTH_TOKEN` is absent,
  lease steps skip loudly and flows fall back to the static
  `MAESTRO_INVITE_TOKEN` secret; the controller reports the fixture-route
  aliases honestly as `fixture-auth:` failures instead of pretending. Once the
  secret exists, the lease path is authoritative and a lease failure fails the
  job with its real cause.
- **PR runs** never mutate staging (no secrets on forks; the mutating steps
  are gated off `pull_request`) — unchanged.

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
