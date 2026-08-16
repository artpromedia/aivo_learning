# Clerk & enterprise SSO/SCIM — transition posture

**Domain:** ADR 0022 §Authority boundaries, §Explicitly retained AIVO
capabilities; cutover step 11.
**Audience:** identity platform, enterprise onboarding, SRE.

## 1. Current state is the committed state: AIVO SAML/OIDC/SCIM stays authoritative

For enterprise tenants (districts, schools, sponsor orgs):

- **SAML and OIDC SSO** remain on the existing `@aivo/sso` implementation in
  identity-svc. IdP-initiated and SP-initiated flows, org-SSO enforcement
  states, and break-glass behavior are unchanged by the Clerk migration.
- **SCIM 2.0 provisioning** remains on the existing identity-svc/tenant-svc
  implementation (matrix ID-016). Create/update/deactivate from the
  district's IdP keeps flowing exactly as before.
- The exchange treats an SSO-minted AIVO token as what it is — legacy-door
  traffic (`legacy_auth_usage_total{surface="sso"}` — expected to stay
  nonzero indefinitely; the cutover alert deliberately excludes it).

Clerk's own Enterprise SSO / SAML product is **not enabled** for any tenant.
Do not connect a district IdP to the Clerk dashboard, even for testing, even
in staging — two SSO planes for one tenant is the exact split-brain this
document exists to prevent.

## 2. Per-tenant policy: `legacy → dual → clerk`

`tenants.auth_provider` is the per-tenant routing policy the exchange and the
legacy login both enforce:

| Value | Meaning for the tenant's adults |
|---|---|
| `legacy` (default) | Password/SSO only; Clerk exchange refuses with `tenant_legacy_only` |
| `dual` | Both doors valid; whichever flow completes last owns the browser session |
| `clerk` | Clerk only; legacy password login refuses 403 `clerk_required` (platform staff exempt — §5) |

Rules for enterprise tenants:

- SSO-enforced tenants (org-SSO "required") stay `legacy` indefinitely —
  their adults never see the Clerk door, and SSO enforcement continues to
  override password login as before. Flipping an SSO-enforced tenant to
  `clerk` is a configuration error: the exchange would refuse their adults
  (no links) while SSO keeps working — confusing but fail-safe. The cutover
  runbook's step 11 entry criteria exclude them.
- Password-auth enterprise tenants migrate individually per cutover step 11
  (migrate → dual soak → clerk), one tenant per change window.
- No global flip ever changes a tenant's policy; `AUTH_PROVIDER` (global) and
  `tenants.auth_provider` (per-tenant) must **both** open a door for it to be
  usable.

## 3. Future: Clerk Directory Sync (design constraints, not a plan of record)

If Clerk's SSO/Directory Sync is ever adopted for a tenant, the migration
must reconcile four identifier planes without breaking the canonical-UUID
contract:

```
AIVO UUID (users.id — canonical, sub of every AIVO JWT)
   │   identity_links (provider='clerk', issuer, external_id)  ← Clerk plane
   │   clerk user.external_id = AIVO UUID                       (back-pointer)
   │
   │   scim_external_id / IdP subject (existing SCIM tables)   ← IdP plane
   │
   └── tenant/role/school membership + deactivation state       ← AIVO plane (authoritative)
```

Reconciliation contract for any future Directory Sync design:

1. **AIVO UUID stays canonical.** A Clerk-Directory-synced user must resolve
   to an existing AIVO user via the SCIM externalId ↔ AIVO UUID mapping we
   already own; Clerk's user id remains confined to `identity_links`.
2. **Role/tenant/school never come from the directory through Clerk.**
   Directory group → role mapping continues to run through AIVO's SCIM
   implementation (or its successor) writing AIVO tables; the exchange keeps
   deriving claims from the AIVO DB only.
3. **Deactivation must converge from either direction**: IdP deactivation →
   SCIM → AIVO deactivation → (existing `reconcileClerkDeactivations` cron)
   → Clerk sessions revoked + account locked. A Clerk-side deletion still
   only marks the link `unlinked` and routes through AIVO governance.
4. **Migration of a tenant to Directory Sync is a per-tenant cutover** with
   its own dry-run ledger, mirroring the `clerk_migration_ledger` pattern —
   never a big-bang.

## 4. The one-SCIM-writer-per-tenant rule

At any moment, **exactly one system may write provisioning state for a
tenant**: today that is AIVO's SCIM endpoint (the IdP pushes to us). If a
tenant ever moves to Clerk Directory Sync, the cutover must:

1. Freeze the AIVO SCIM token for that tenant (revoke the bearer) — the old
   writer is disabled *before* the new one is enabled.
2. Run a full reconciliation diff (IdP directory vs AIVO users) and resolve
   every mismatch before the first synced write.
3. Only then enable the new writer for that tenant.

Two concurrent writers (IdP→AIVO SCIM and IdP→Clerk→AIVO) would race on
create/deactivate and can resurrect deactivated staff accounts — this rule is
absolute, per tenant, no grace period.

## 5. Break-glass preservation

- Platform staff (PLATFORM_* roles) are **exempt from `clerk_required`**
  refusals on legacy login (`routes/auth.ts`) — mirroring the existing
  org-SSO break-glass parity. This guarantees an admin path into the
  platform that has zero dependency on Clerk's availability.
- Break-glass accounts for district emergencies (documented in the enterprise
  onboarding runbooks) remain on legacy credentials and are excluded from
  migration (privileged roles are never in the CLI's permitted set).
- Any future Clerk-Directory design must retain a Clerk-independent and
  IdP-independent access path with MFA — no design that makes Clerk or a
  district IdP a single point of admin lockout will pass review.
