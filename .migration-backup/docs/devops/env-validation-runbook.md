# Environment Validation Runbook

> How AIVO validates configuration at three layers so that **no production service
> can boot with development defaults** and **CI fails early when a credential is
> missing**. Existence/format only — never secret values.

## Layers

1. **Matrix-driven inventory & shape check** — `scripts/env/check-env.mjs` reads
   `environment-credential-matrix.json` and verifies the variables required for an
   environment are present and well-formed. Used locally and in CI.
2. **Per-service fail-fast at boot** — each service validates its own env with a
   typed schema and **exits non-zero** if a required value is missing or is a known
   dev default. Reference implementations:
   - Node: [`examples/env.node.ts`](./examples/env.node.ts) (zod)
   - Python: [`examples/settings.py`](./examples/settings.py) (pydantic-settings)
3. **CI secret preflight** — `.github/workflows/secret-preflight.yml` +
   `scripts/ci/secret-preflight.sh` confirm GitHub Environment secrets exist and are
   shaped right (kubeconfig is base64, Stripe key matches env mode) before any
   deploy/migration.

## Commands

```bash
pnpm env:inventory            # print the whole matrix, grouped (no values)
pnpm env:check:dev            # validate the current shell for development
pnpm env:check:staging        # validate for staging (run with staging env loaded)
pnpm env:check:production      # validate for production
pnpm secrets:check:github     # CI-shape preflight (staging) locally
pnpm secrets:check:k8s         # list secret keys present in the target namespace
pnpm infra:server-inventory    # print docs/devops/server-inventory.json
pnpm infra:staging-readiness   # checklist gate for staging isolation
```

Exit codes: `0` = all required present/valid; `1` = at least one MISSING/INVALID.
Optional variables never fail a run.

## Adopting per-service fail-fast (rollout plan)

| Service group | Today | Action |
|---|---|---|
| curriculum-svc | already fails closed at boot | keep; use as the pattern |
| ai-svc, brain-svc, mastery-svc | raw `os.getenv`, weak fallbacks | adopt `examples/settings.py`; **require** `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`, `INTERNAL_SERVICE_TOKEN` in deployed envs |
| identity-svc | partial (AUTH_SECRET fail-closed) | extend schema to `COOKIE_SECRET` (reject dev default), WebAuthn, MFA key |
| billing-svc | infers Stripe mode from prefix | add `superRefine` asserting prefix vs `NODE_ENV` (see `examples/env.node.ts`) |
| comms-svc | boots without provider creds | require provider creds in prod; fail if `SMS_PROVIDER=twilio` but creds empty |
| all other Node services | mixed | import a shared `baseEnvSchema` and `loadEnv()` first in the entrypoint |

**Definition of "no dev default in prod":** in `staging|production`, any secret that
matches `/dev|change-?me|placeholder|do-not-ship|test-secret/i` (or is empty) causes
the service to exit 1 with a value-free message naming the variable.

## What the validators check (and don't)

- They check **presence** and **shape** (URL, base64, key prefixes, min length,
  dev-default markers). They do **not** call providers or read secret contents.
- Connectivity probes (DB connect, Redis ping) are optional extensions and live in
  the migration/deploy preflights, not in `check-env.mjs`.

## Wiring into deploys (recommended)

Add the preflight as a gate ahead of the deploy job:

```yaml
jobs:
  preflight:
    uses: ./.github/workflows/secret-preflight.yml
    with: { environment: production }
  deploy:
    needs: preflight
    # … existing deploy job …
```

This makes a missing/invalid production credential fail in ~30s instead of mid-rollout.
