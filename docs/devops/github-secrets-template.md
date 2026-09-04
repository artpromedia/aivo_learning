# GitHub Secrets Template (copy-paste, redacted)

> Exact names + `gh` commands to provision CI/CD credentials. Replace `REDACTED`
> with real values **in your shell only** — never commit them. See
> [`github-secrets-provisioning.md`](./github-secrets-provisioning.md) for placement rules.

```bash
REPO=artpromedia/aivo-learning-enterprise-ready

# --- Repo-level secrets -------------------------------------------------------
gh secret set GITLEAKS_LICENSE            --repo "$REPO" --body "REDACTED"
gh secret set EXPO_TOKEN                  --repo "$REPO" --body "REDACTED"
gh secret set ANTHROPIC_API_KEY           --repo "$REPO" --body "sk-ant-REDACTED"
gh secret set CROWDIN_PROJECT_ID          --repo "$REPO" --body "REDACTED"
gh secret set CROWDIN_PERSONAL_TOKEN      --repo "$REPO" --body "REDACTED"
gh secret set CLOUDFLARE_API_TOKEN        --repo "$REPO" --body "REDACTED"   # plan (read-only)
gh secret set TF_API_TOKEN                --repo "$REPO" --body "REDACTED"   # plan
gh secret set SLACK_WEBHOOK_URL           --repo "$REPO" --body "REDACTED"

# --- Repo-level variables (non-secret) ---------------------------------------
gh variable set CLOUDFLARE_ACCOUNT_ID     --repo "$REPO" --body "REDACTED"
gh variable set EXPO_PUBLIC_API_URL       --repo "$REPO" --body "https://app.aivolearning.com"
# Store LISTING URLs for the web App Store / Google Play actions — PUBLIC values,
# set ONLY once each listing is live (empty = that action stays absent, fail closed).
# The deploy job rejects any value that is not the real store host/shape.
gh variable set AIVO_APP_STORE_URL        --repo "$REPO" --body "https://apps.apple.com/us/app/aivo-learning/idREDACTED"
gh variable set AIVO_PLAY_STORE_URL       --repo "$REPO" --body "https://play.google.com/store/apps/details?id=com.aivo.mobile"

# --- staging Environment ------------------------------------------------------
gh secret   set STAGING_KUBE_CONFIG   --repo "$REPO" --env staging --body "$(base64 -w0 ~/.kube/aivo-staging.yaml)"
gh secret   set STAGING_DATABASE_URL  --repo "$REPO" --env staging --body "postgres://REDACTED@STAGING_DB:5432/aivo_staging?sslmode=require"
gh secret   set STRIPE_SECRET_KEY     --repo "$REPO" --env staging --body "sk_test_REDACTED"
gh secret   set ANTHROPIC_API_KEY     --repo "$REPO" --env staging --body "sk-ant-REDACTED"   # low-quota
gh variable set NEXT_PUBLIC_API_URL   --repo "$REPO" --env staging --body "https://staging-app.aivolearning.com"
gh variable set NEXT_PUBLIC_SITE_URL  --repo "$REPO" --env staging --body "https://staging-help.aivolearning.com"

# --- production Environment (add required reviewers in the UI first) ----------
gh secret   set PRODUCTION_KUBE_CONFIG  --repo "$REPO" --env production --body "$(base64 -w0 ~/.kube/aivo-prod.yaml)"
gh secret   set PRODUCTION_DATABASE_URL --repo "$REPO" --env production --body "postgres://REDACTED@10.0.0.1:5432/aivo_prod?sslmode=require"
gh secret   set CLOUDFLARE_API_TOKEN    --repo "$REPO" --env production --body "REDACTED"   # apply scope
gh secret   set TF_API_TOKEN            --repo "$REPO" --env production --body "REDACTED"
gh secret   set ANTHROPIC_API_KEY       --repo "$REPO" --env production --body "sk-ant-REDACTED"
gh variable set NEXT_PUBLIC_API_URL     --repo "$REPO" --env production --body "https://app.aivolearning.com"
gh variable set NEXT_PUBLIC_SITE_URL    --repo "$REPO" --env production --body "https://help.aivolearning.com"

# --- mobile Environments ------------------------------------------------------
gh secret set EXPO_TOKEN --repo "$REPO" --env mobile-internal   --body "REDACTED"
gh secret set EXPO_TOKEN --repo "$REPO" --env mobile-production --body "REDACTED"  # reviewer-gated
```

**Verify (no values printed):**
```bash
gh secret list --repo "$REPO"
gh secret list --repo "$REPO" --env production
gh variable list --repo "$REPO"
# then: Actions -> "Secret Preflight" -> run for staging and production
```

> Notes: `GITHUB_TOKEN` is auto-injected — do not create it. Kubeconfigs are stored
> **base64-encoded**. Do not place production values on the `staging` Environment.
