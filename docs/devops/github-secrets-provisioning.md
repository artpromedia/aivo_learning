# GitHub Secrets & Variables — Provisioning Checklist

> Where every CI/CD credential lives in GitHub. Repo: `artpromedia/aivo-learning-enterprise-ready`.
> Rule: **production secrets are GitHub _Environment_ secrets (reviewer-gated), never
> repo secrets.** PR-triggered jobs never bind to an Environment, so they cannot read
> them. Template: [`github-secrets-template.md`](./github-secrets-template.md).
> Validate at deploy time with `.github/workflows/secret-preflight.yml`.

## Settings → Secrets and variables → Actions

### Repo-level **secrets** (available to all branches/jobs)
| Secret | Purpose | Required? | Owner |
|---|---|---|---|
| `GITHUB_TOKEN` | GHCR push/pull, deployment records (auto-injected) | auto | Platform/DevOps |
| `GITLEAKS_LICENSE` | gitleaks org features | optional | Security |
| `EXPO_TOKEN` | EAS build/submit (also set per mobile Environment) | for mobile | Mobile |
| `ANTHROPIC_API_KEY` | i18n machine-translation workflow | optional (inert if unset) | AI Platform |
| `CROWDIN_PROJECT_ID`, `CROWDIN_PERSONAL_TOKEN` | translation sync | optional | Localization |
| `CLOUDFLARE_API_TOKEN` | Terraform **plan** (read-only) | required for infra | Platform/DevOps |
| `TF_API_TOKEN` | Terraform Cloud state (plan) | required for infra | Platform/DevOps |
| `SLACK_WEBHOOK_URL` | deploy/security notifications | optional | Platform/DevOps |

### Repo-level **variables** (non-secret)
| Variable | Purpose |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Terraform account target |
| `EXPO_PUBLIC_API_URL` | mobile bundle API base (baked at build) |
| `NEXT_PUBLIC_APPLE_TEAM_ID`, `ANDROID_SIGNING_FINGERPRINTS` | app-links identity (public; materialized into ConfigMap `aivo-app-links-env` by `reusable-deploy.yml`) |
| `AIVO_APP_STORE_URL`, `AIVO_PLAY_STORE_URL` | verified LIVE store listing URLs for the web App Store / Google Play actions (public; same ConfigMap; set only once the listing is live — empty keeps the action absent). May also be set per `staging` / `production` Environment when the listings differ. |

### Environment: **staging** (no approval)
| Secret / Variable | Type | Purpose |
|---|---|---|
| `STAGING_KUBE_CONFIG` | secret | base64 kubeconfig scoped to `aivo-staging` (the dedicated staging cluster once provisioned) |
| `STAGING_DATABASE_URL` | secret | staging Postgres DSN (separate DB) |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` | variable | staging public URLs (baked into staging image) |
| `STRIPE_SECRET_KEY` (`sk_test_…`) | secret | only if CI exercises billing; **TEST mode** |
| `ANTHROPIC_API_KEY` (low-quota) | secret | staging runtime AI key |

### Environment: **production** (required reviewer)
| Secret / Variable | Type | Purpose |
|---|---|---|
| `PRODUCTION_KUBE_CONFIG` | secret | base64 kubeconfig scoped to `aivo-prod` |
| `PRODUCTION_DATABASE_URL` | secret | production Postgres DSN |
| `CLOUDFLARE_API_TOKEN` | secret | Terraform **apply** for `infra/cloudflare` (Zone edit; Access edit only for a one-off apply that destroys stale Access resources still in state; the Access application is dashboard-managed) |
| `TF_API_TOKEN` | secret | Terraform Cloud apply |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` | variable | production public URLs (baked into prod image) |
| `ANTHROPIC_API_KEY` | secret | production runtime AI key |

### Environments: **mobile-internal** / **mobile-production**
| Secret | Purpose |
|---|---|
| `EXPO_TOKEN` | EAS internal channel / store submission (production = reviewer-gated) |

## Provisioning steps

1. **Create the environments** (Settings → Environments): `staging`, `production`,
   `mobile-internal`, `mobile-production`. On `production` and `mobile-production`,
   add **required reviewers** and restrict to the `main` branch.
2. **Add repo secrets/variables** from the tables above (CLI examples in the template).
3. **Add Environment secrets** — kubeconfigs base64-encoded:
   `base64 -w0 ~/.kube/aivo-staging.yaml` (the value, never committed).
4. **Verify** with the preflight (no values printed):
   - Actions → **Secret Preflight** → run for `staging`, then `production`.
   - Locally (CI shape, not GitHub): `pnpm secrets:check:github`.
5. **Confirm least privilege:** each workflow sets a minimal `permissions:` block;
   apply tokens (`CLOUDFLARE_API_TOKEN`, `TF_API_TOKEN`) exist on `production` only.

## Validation matrix (what good looks like)

| Check | Pass condition |
|---|---|
| PR cannot read prod secrets | PR jobs bind to no Environment |
| Prod deploy gated | `deploy-production.yml` job has `environment: production` |
| kubeconfig present + base64 | `secret-preflight.sh` prints `FOUND (base64 ok)` |
| Stripe mode matches env | preflight prints `sk_test_…` (staging) / `sk_live_…` (prod) |
| Optional secret absent ≠ skipped gate | CodeQL/Trivy/gitleaks still run without `SNYK/SLACK/CROWDIN` |
