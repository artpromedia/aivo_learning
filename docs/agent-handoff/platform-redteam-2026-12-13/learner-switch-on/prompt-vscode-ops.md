# VS Code (the owner's machine): server checks before #611 deploys

You run on the owner's machine with their Vault, SSH and cluster access. Read only, except where a
step says to write, and never print a secret value: compare values by their sha256 only. Do not
open pull requests, run GitHub Actions, change feature flags on a server, or run migrations by hand.
Report every step's result to the owner, who passes it to the lead.

## Not to do

- **No feature flag by SSH or kubectl.** The next Deploy — Production resets anything set by
  hand from `main` (run 127 did on 16 Dec), and each switch line needs the owner's approval through
  #611 (D21). The new learner design reaches production only through #611.
- No migration, no data change, no restart of a production service, no Clerk or Cloudflare change.
- Do not touch Database Migrations run 472; GitHub Support has it.

## 1. The integration key must be one value in both Vault documents

Production integration-svc reads `INTEGRATION_TOKEN_ENCRYPTION_KEY` from `aivo-prod/integration`
today (through the dataFrom-extract Secrets). After #611 deploys it also gets it from
`aivo-prod/integration-svc` (its new explicit mapping). If the two differ, credentials stored with
one key cannot be read with the other.

```bash
vault kv get -mount=secret -field=INTEGRATION_TOKEN_ENCRYPTION_KEY aivo-prod/integration | sha256sum
```

```bash
vault kv get -mount=secret -field=INTEGRATION_TOKEN_ENCRYPTION_KEY aivo-prod/integration-svc | sha256sum
```

- **Same hash:** report "same" and go on.
- **Different hash, or one is missing:** stop. Report both hashes (not the values) and the
  `created_time` of each field's current version
  (`vault kv metadata get -mount=secret aivo-prod/integration` and the same for
  `aivo-prod/integration-svc`). The lead brings the owner a choice of which value to keep; do not
  copy either way until the owner says which.

## 2. learning-svc's signing document exists with all three fields

```bash
vault kv get -mount=secret -format=json aivo-prod/learning-svc | jq -r '.data.data | keys[]'
```

Report the field names. #611 needs `AIVO_OFFLINE_MANIFEST_SIGNING_KEY`,
`AIVO_OFFLINE_MANIFEST_KEY_ID` and `AIVO_PORTFOLIO_LINK_SIGNING_KEY`; a missing one stops the deploy
at the Secret readiness check. Report a missing one; do not create it.

## 3. Staging: why the fixture parent's sign-in was refused (read only)

On 17 Dec, Mobile E2E run 49981263730 signed in as the PR fixture parent
(`maestro.parent+e2e-pr@aivolearning.com`) at about 06:02 UTC, then got "Invalid credentials" for
the same account at 06:04 and 06:05 UTC. In the staging cluster, read identity-svc's logs from
06:00 to 06:08 UTC for that account (and for the auth-svc or Clerk path if staging runs dual mode):
was it a password change, a lockout, a rate limit, a session or tenant mismatch, or something
else? Read the account's row state if the logs do not say (password changed time, locked or
suspended flags), without changing it. Report what you find; do not reset the password or unlock.

## Report

One message with steps 1 to 3: the hashes or "same", the field names, and the staging finding with
the log lines that show it (no secrets).
