# Adult authentication (Clerk) — operations index

ADR 0022 moved **adult authentication** (credential verification, OTP, social
login, login MFA) to Clerk while AIVO keeps every identity-domain authority:
UUIDs, roles, tenants, schools, learners, invitations, consent, entitlements,
SSO/SCIM, learner PIN. These documents are the operational surface of that
migration.

| Document | What it covers |
|---|---|
| [clerk-dashboard-configuration.md](./clerk-dashboard-configuration.md) | Per-environment Clerk instance setup: factors, social OAuth, MFA, sessions, JWT key, webhooks, CAPTCHA, SMS allowlist, data-boundary rules |
| [clerk-migration-runbook.md](./clerk-migration-runbook.md) | Migrating existing adults with `pnpm auth:migrate:clerk`: dry-run → review → apply → verify → reconcile |
| [clerk-migration-communication-plan.md](./clerk-migration-communication-plan.md) | User-facing comms waves around migration/cutover (the CLI itself never sends anything) |
| [clerk-cutover-runbook.md](./clerk-cutover-runbook.md) | The 12-step staged cutover, entry criteria / verification / abort triggers per step |
| [clerk-rollback-runbook.md](./clerk-rollback-runbook.md) | Getting back to legacy in minutes, per-tenant reverts, what is guaranteed untouched |
| [clerk-exchange-triage.md](./clerk-exchange-triage.md) | Adult verified by Clerk but stopped by AIVO: reading the failure screen back to a cause, the bridge's fault envelopes, the instance-consistency check |
| [clerk-sms-operations.md](./clerk-sms-operations.md) | SMS country allowlist, spend/abuse monitoring, cost estimation |
| [clerk-method-capabilities.md](./clerk-method-capabilities.md) | The "uncertified means absent" capability chain: verifier → manifest → start screens; the pre-deploy gate; why a failed optional method can never render |
| [clerk-adult-auth-closure.md](./clerk-adult-auth-closure.md) | Exact-SHA migration + auth closure artifact: cohort counts, test evidence, collision state, deployed flags, enabled methods, open gates with owners |
| [clerk-enterprise-sso-transition.md](./clerk-enterprise-sso-transition.md) | Why SAML/OIDC/SCIM stay on AIVO, per-tenant policy, the future Directory Sync path |
| [scim-provisioning.md](./scim-provisioning.md) | For IdP administrators: the SCIM user attributes AIVO provisions, what is refused (400 / 403 / 409 with scimType) and how to map Okta / Entra |
| [redteam-remediation-plan.md](./redteam-remediation-plan.md) | Red-team findings triaged against `9a6c1ba` and the remediation workstreams: operator recovery order, `platform_surface_required` containment and wrong-surface handoffs, release-gate corrections (the platform control plane stays on AIVO authentication) |

Fixed references:

- ADR: `docs/adr/0022-clerk-adult-authentication.md`
- Design/UX contract: `docs/design/clerk-auth-ux.md` (19 screens, exact copy)
- Alerts: `infra/prometheus/clerk-auth-alerts.yaml`
- Metrics: `services/identity-svc/src/lib/clerk-observability.ts`
- Deployment values: `infra/helm/aivo-service/values-{staging,production}.yaml`
- Credential matrix rows: `ID-017` … `ID-025` in
  `docs/devops/environment-credential-matrix.json`

Non-negotiables (enforced in code — repeated here because every runbook below
assumes them):

1. The AIVO UUID is the `sub` of every AIVO JWT. Clerk user ids never become
   foreign keys; they live only in `identity_links.external_id` and
   `clerk_migration_ledger`.
2. Role/tenant/school/permission values are never read from client input or
   Clerk metadata.
3. Public self-registration creates PARENT only.
4. Learners never touch Clerk. The PIN flow is byte-identical throughout.
5. No Clerk session token, OAuth token, password, or OTP is ever persisted in
   AIVO — and none of them may appear in logs, metrics, or tickets.
