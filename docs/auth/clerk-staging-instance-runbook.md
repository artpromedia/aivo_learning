# Move staging to a dedicated Clerk instance

Platform/Auth owns the cutover. Get the staging owner's approval before rotating keys. Use fixture aliases for validation and keep credentials in the approved secret stores.

## Prepare the instance and DNS

1. Create a separate `AIVO Learning (staging)` application with a Clerk production-type instance for `staging.aivolearning.com`. Its Frontend API and issuer must be `https://clerk.staging.aivolearning.com`. Configure the authorized staging browser origins, staging OAuth clients, and `https://api.staging.aivolearning.com/api/auth/clerk/webhooks` on the new instance. [Clerk dashboard runbook](clerk-dashboard-configuration.md)
2. In the Cloudflare `aivolearning.com` zone, add the exact DNS-only CNAMEs from the instance's Domains page. Expect a Frontend API record at `clerk.staging.aivolearning.com`, an Account Portal record if Clerk lists one, and the mail and DKIM records it supplies. Verify them in Clerk and deploy its TLS certificates before switching credentials. [Clerk deployment guide](https://clerk.com/docs/guides/development/deployment/production#dns-records)
3. Keep Clerk Test mode disabled. Before cutover, adapt staging browser and device fixtures that depend on fixed OTPs, and replace the `sk_test_`-only seeding workflow for the new instance. Use instance-checked sign-in tokens for tests of authenticated behavior, and controlled test inboxes or numbers for staging flows that must verify codes. Rehearse existing fixture account continuity and rollback because AIVO links a Clerk subject to its issuer and allows one Clerk link per user. [Clerk testing guide](https://clerk.com/docs/guides/development/testing/test-against-production) · [Current fixture seeder](../../.github/workflows/seed-clerk-e2e-user.yml) · [Identity link schema](../../packages/db/src/schema/identity-links.ts)

## Switch and verify

1. Record the current staging Vault version and retain the old Clerk credential bundle in the approved secret store for rollback. Coordinate the change window with staging deploys and the scheduled capability refresh. In GitHub repository **Settings → Environments → staging → Environment secrets**, replace `CLERK_SECRET_KEY`, `CLERK_JWT_KEY` (full public PEM), `CLERK_WEBHOOK_SIGNING_SECRET`, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` together with the new instance's bundle.
2. Run **Seed Clerk secrets to Vault** with `environment=staging`, first in `mode=check`, then in `mode=seed`. Confirm the derived issuer host before seeding. The workflow writes `secret/aivo-staging/identity` and checks capability digest convergence across web replicas. Confirm the `identity-svc` rollout and use the matching `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` for staging device builds. [Vault seeding workflow](../../.github/workflows/seed-clerk-vault.yml)
3. Verify a fresh fixture sign-in exchanges into the expected AIVO account, a signed fixture webhook is processed, and the staging Clerk browser and device journeys pass.

## Roll back

If the issuer, capability digest, exchange, webhook, or staging journeys fail, restore the old GitHub staging secret bundle and rerun `check` and `seed`. Restore the previous staging mobile build or publishable key where switched. Confirm the old issuer, webhook, and fixture sign-in again. Require fresh Clerk sessions and use the rehearsed fixture link restoration for any accounts switched to the new issuer. [Clerk rollback runbook](clerk-rollback-runbook.md)
