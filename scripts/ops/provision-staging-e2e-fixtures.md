# Staging journey-evidence credentials — provisioning runbook

The `journey-evidence` job in **Deploy — Staging** runs authenticated
write-path Playwright journeys against the live staging deployment and fails
closed (`E2E_REQUIRE_STAGING_CREDS=1`): a red gate withholds the
`staging-certified-<sha>` marker that production promotion requires. It never
blocks the staging deploy itself — deploys and smoke run before it.

## Symptom this runbook fixes

Journeys fail with the browser stuck on
`/signin?error=login_failed&role=parent`. That query param is a catch-all
(`apps/web/src/lib/auth/actions.ts`) for *every* identity-svc rejection —
no-such-user, wrong password, deactivated account, rate limit, backend error
are black-box indistinguishable. The usual cause: **nothing in the staging
deploy ever seeds user accounts** (demo seeding is hard-disabled in deployed
pods), so unless the fixture parent was provisioned out-of-band, the account
named by the secrets simply does not exist.

## The four repo Actions secrets

| Secret | Meaning |
| --- | --- |
| `E2E_STAGING_PARENT_EMAIL` | fixture parent's sign-in email |
| `E2E_STAGING_PARENT_PASSWORD` | its password (exact bytes — watch for trailing newlines) |
| `E2E_STAGING_LEARNER_ID` | canonical `learners.id` whose parent is that account |
| `E2E_STAGING_FOREIGN_LEARNER_ID` | a real learner in a **different** tenant (cross-tenant fail-closed journey) |

## Fastest path: the dispatch workflow (uses the secrets you already stored)

Actions → **Provision — Staging E2E fixtures** → Run workflow. It provisions
against the *stored* `E2E_STAGING_PARENT_EMAIL/_PASSWORD` values (the same
ones journey-evidence reads), so the account is guaranteed to match; it's
idempotent (existing accounts verified; existing learners reused only after a
canonical-visibility screen against family-svc, so a stale web-local roster row
— which assessment-svc would 404 as "Learner not found" — is never reused or
printed as a secret value); and the
job summary tells you whether the two learner-ID secrets already match or
prints the values to paste. The `import_bank` input (default on) also imports
the approved v1 assessment bank into the staging platform DB via
`STAGING_DATABASE_URL` — the prerequisite the journeys hit right after login.

`STAGING_DATABASE_URL` is the canonical in-cluster URL, verbatim:

```sh
kubectl -n aivo-staging get secret aivo-common-env \
  -o jsonpath='{.data.DATABASE_URL}' | base64 -d
```

Paste that value as the repo secret unchanged. The staging database has no
public endpoint (it is a VM on the cluster's private network, not a
Kubernetes Service), so the import job (and the Database Migrations
workflow) reach it via `scripts/ops/db-cluster-tunnel.sh`: a throwaway socat
relay pod inside the cluster forwards to the host:port the secret names,
the runner port-forwards to the relay using `STAGING_KUBE_CONFIG`, and the
URL's host is rewritten to the tunnel at run time — no runner-reachable
hostname is asked of the operator.

If the workflow's provision step fails with a 401 explanation, the stored
password doesn't match an existing account of that email — pick a fresh
email or fix the password secret, then re-run.

## Provision from a laptop instead (no DB access needed)

The same script drives the product's staging API — register, login (verifying
the exact credential pair), create learner — and prints the values to paste:

```bash
node --experimental-strip-types scripts/ops/provision-staging-e2e-fixtures.mts \
  --base https://staging.aivolearning.com \
  --parent-email  e2e-parent@<your-domain>  --parent-password  '<strong pw>' \
  --foreign-email e2e-foreign@<your-domain> --foreign-password '<strong pw>'
```

(The script has zero dependencies — plain Node ≥22.6; `tsx` works too.)

Notes:

- Accounts are usable immediately (login does not gate on the verification
  email). Re-running is safe: an existing email 409s and the script verifies
  the password instead.
- The learner is created at **Grade 4** deliberately: it is measurable by
  BOTH banks, so the fixture works before and after the v2 rollout. (History:
  under v1-only serving, the ±3-grade adequacy gate limited baselines to
  grades 1–5 and every other band got `503 bank_insufficient` at start. The
  K-12 v2 bank — review-approved 2026-08-14 — lifts that once the Provision
  workflow's import step, now v1 + v2, has run against the environment.)
- The fixture parent must have **MFA disabled** (fresh parent accounts do);
  an MFA challenge keeps the journey on `/signin` until timeout.

Then set the secrets (from stdin — avoids file trailing-newline surprises):

```bash
printf '%s' 'e2e-parent@<your-domain>' | gh secret set E2E_STAGING_PARENT_EMAIL
printf '%s' '<strong pw>'              | gh secret set E2E_STAGING_PARENT_PASSWORD
printf '%s' '<learner id>'             | gh secret set E2E_STAGING_LEARNER_ID
printf '%s' '<foreign learner id>'     | gh secret set E2E_STAGING_FOREIGN_LEARNER_ID
```

Re-run the `journey-evidence` job (re-run from the failed run is fine — it
tests the deployed sha, not the workflow ref).

## Diagnosing a red login without changing anything

```bash
node --experimental-strip-types scripts/ops/provision-staging-e2e-fixtures.mts \
  --base https://staging.aivolearning.com --verify-only \
  --parent-email '<secret value>' --parent-password '<secret value>'
```

The JSON login route surfaces the true status the browser flow hides:

- `401` — account missing or password mismatch (the login_failed case)
- `429` — BFF rate limit (per IP+email, default 10 attempts / 5 min)
- `5xx` — identity-svc errored (an unmigrated staging DB makes the users
  query throw while `/health`'s `SELECT 1` stays green) or unreachable;
  check identity-svc pod logs. The web pod logs nothing on this path.

## Prerequisites the journeys hit AFTER login works

1. **Approved assessment bank in the staging platform DB.** Staging fails
   closed without a frozen, review-**approved** bank
   (`services/assessment-svc/src/services/assessment-bank-db.ts`). v1 is the
   approved bank; v2 stays `pending_human_review` until curriculum sign-off.
   Import with `pnpm assessment:bank:import` against `STAGING_DATABASE_URL`.
2. **Staging platform DB migrated** — migrations are operator-dispatched
   (`migrations.yml` → `migrate-staging`), not automatic.
3. `ASSESSMENT_SVC_URL` reachable from the web pod, JWT key parity between
   web (`JWT_PRIVATE_KEY`) and assessment-svc (`JWT_PUBLIC_KEY`).
4. Do **not** finalize the fixture learner's baseline by hand: the
   respond-and-resume journey needs an open run. Each certification run
   consumes one item of the snapshot; when the run eventually completes,
   reset the fixture learner (or re-create it) so resume has a fresh run.

These credentials are real staging accounts while they exist — rotate or
deactivate them per security policy when no longer needed.
