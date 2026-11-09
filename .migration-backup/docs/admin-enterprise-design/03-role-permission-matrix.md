# 03 — Role & Permission Matrices

## Platform role families (extends `lib/rbac/roles.ts` — 7 → 9)

Existing: super, devops, finance, sales, marketing, security, support. **Add**: `engineering` (Engineering — non-SRE product eng: read system-health/jobs/flags/ai-governance, manage none by default) and `care` (Customer Care — support subset WITHOUT impersonation: manage support cases, read tenants/learners metadata only). Colors: engineering `#0EA5E9`, care `#14B8A6`. `ROLE_ACCESS` additions:

```
engineering: { overview: read, system-health: read, jobs: read, feature-flags: read, ai-governance: read, audit: read }
care:        { overview: read, support: manage, tenants: read, learners: read }
```

## Platform access matrix (navKey × role; blank = no access, R = read-only, M = manage)

| Console | super | devops | finance | sales | marketing | security | support | engineering | care |
|---|---|---|---|---|---|---|---|---|---|
| overview | R | R | R | R | R | R | R | R | R |
| system-health | M | M | | | | | | R | |
| jobs | M | M | | | | | | R | |
| tenants | M | | R | M | R | | R | | R |
| provision | M | | | M | | | | | |
| pilots | M | | | | | | | | |
| learners | M | | | | | R | R | | R |
| billing/subscriptions/coupons/seats/pad | M | | M | R | | | | | |
| collaboration-limits | M | | M | R | | | | | |
| security | M | | | | | M | | | |
| ai-governance | M | R | | | R | M | | R | |
| compliance | M | | R | | | M | | | |
| audit | M | R | | | | M | | R | |
| feature-flags | M | M | | | | | | R | |
| platform-config ★ | M | R | | | | R | | R | |
| impersonation | M | | | | | M | M | | — **never** |
| support | M | | | | | | M | | M |
| content/curriculum | M | | | | M | | | | |
| emails | M | | | | R | | | | |
| access | M | | | | | | | | |
| exports ★ | M | | R(billing) | | | M | R(support) | | |
| integrations ★ | R | R | R | R | R | R | R | R | R |
| settings | M | M | M | M | M | M | M | M | M |

`integrations` ★ (command-center v2): Classroom Sync fleet health gets its own navKey/row — **read for every family, including super** (the console is read-only aggregates by contract, ADR 0044). This is the exact visibility it had while riding the `settings` key, so no role gained or lost access in the split; the role-matrix test pins the row.

Per-role extras (brief's dimensions): **High-risk** = M consoles' step-up ops only (see step-up matrix). **Export** = only roles with exports access, per dataset policy (10). **Impersonation** = super/security/support (audited; care excluded by design). **Data-class access** below. **Environment**: staging open to all 9; production mutations = the role's M set; break-glass = super only, dual-logged. Explicitly narrowed sets (a grant can subtract navKeys per operator) render the narrowed-permission chrome (12).

## Data-class access matrix (platform)

Classes: `ops` (health/jobs/flags) · `tenantMeta` (org names, seats, status) · `learnerPII` (names, profiles) · `financial` (MRR, invoices) · `securityEvents` · `auditTrail` · `contentAssets`.

| Class | Roles with read | Notes |
|---|---|---|
| ops | super devops engineering | |
| tenantMeta | all except marketing? → super devops finance sales marketing security support care | broad, non-PII |
| learnerPII | super security support care | drawer-level reveal is itself audited; finance/sales see counts only |
| financial | super finance sales(R) | |
| securityEvents | super security | |
| auditTrail | super security devops(R) engineering(R) | |
| contentAssets | super marketing | |

## Customer role matrix (consoles per 02; District Admin ≡ Nonprofit Admin ≡ Foundation Admin over the same IA)

| Console | District/Sponsor Admin | School/Program Admin | SPED Lead |
|---|---|---|---|
| Org overview / analytics / usage | M | | |
| Schools·Programs, staff, admins, families, classrooms, invitations, provisioning | M | | |
| Learners | M | M (own school) | R (caseload context) |
| SSO ★ / SCIM ★ / Integrations / Branding / Residency / Settings | M | | |
| Reports & exports ★ | M | M (school datasets) | M (SPED datasets, own school) |
| IEP & compliance | M (district model) | R + school model | M (SPED model, own school) |
| Interventions | M | R | M |
| Trust & safety | M | | |
| Device fleet | M | (per district policy) | |
| School classes/import/roster/notifications/settings ★ | | M | |
| SPED workspace consoles | | R (oversight) | M |
| Audit activity | M (org) | R (school) ★ | R (own actions) |

**Boundary fix — IMPLEMENTED (redesign P0-4)**: PLATFORM_ADMIN is removed from **every customer endpoint**, not just the web layouts. As built:

- admin-svc namespace walls: `requireEnterpriseActor` refuses any non-customer role, PLATFORM_ADMIN included (`services/admin-svc/src/lib/namespace-guards.ts`); `requirePlatformActor` symmetrically refuses customer roles on the platform namespace.
- Customer read models: the district overview admits only DISTRICT_ADMIN / NONPROFIT_ADMIN / FOUNDATION_ADMIN with a `payload.tenantId === :districtId` pin (`services/admin-svc/src/routes/district-overview.ts`); the school overview admits SCHOOL_ADMIN / SPED_LEAD / DISTRICT_ADMIN with the same tenant pin (`services/admin-svc/src/routes/school-overview.ts`).
- identity-svc hooks: `require-district-admin.ts` no longer admits PLATFORM_ADMIN and the former `?tenantId=` **query override is removed** (scope comes exclusively from the verified token); `require-school-admin.ts` likewise dropped PLATFORM_ADMIN and the former `?schoolId=` any-school targeting — school-scoped roles are verified against the durable `school_admin_assignments` table.

Operator inspection = **audited impersonation workflow only**: the impersonation token carries the CUSTOMER role being impersonated + customer tenant + `impersonatedBy` attribution, passes the gates as the customer role, and every sensitive-read audit row attributes the operator (`actorId`) while recording the customer actor (`onBehalfOfId`). Pinned by `services/admin-svc/tests/district-overview-authz.test.ts` (direct PLATFORM_ADMIN token 403 on any tenant; impersonation token 200 + audited attribution; impersonation-shaped token with a platform role still 403).

## Step-up requirement matrix (scope names from `@aivo/security` StepUpScope)

| Operation family | Scope | Roles | Reason req. | Ticket req. |
|---|---|---|---|---|
| Tenant suspend/reactivate/archive/delete | `tenant.lifecycle` | super, sales(suspend only ✗ → no; super only for delete) | yes | yes (delete/archive) |
| Seat limit change, collaboration limits | `billing.limits` | super finance | yes | no |
| Pilot create/convert, org provision | `tenant.provision` | super sales | yes | no |
| Operator invite/role-change/deactivate | `platform.access` | super | yes | yes (deactivate) |
| Impersonation start | `impersonation` | super security support | yes | case ref required |
| Feature flag prod change, platform config apply | `platform.config` | super devops | yes | change ref |
| Job run/retry (destructive) | `platform.jobs` | super devops | yes | no |
| Security incident resolve | `security.incident` | super security | yes | incident id |
| SCIM token issue/rotate/revoke | `org.scim` | district admin (customer-side step-up), super | yes | no |
| SSO enforce/rollback | `org.sso` | district admin, super | yes | no |
| Sensitive export submit | `data.export` | per export policy | yes | dataset-dependent |
| School create, principal/SPED assign | `org.structure` | district admin | yes | no |
| Roster import commit (destructive merge) | `org.roster` | school admin | yes | no |
| Policy exception approve | `org.policy` | district admin | yes | exception id |

Customer-side step-up reuses the platform pattern: fresh passkey/TOTP assertion, 5-min scope-bound grant, visible countdown chip, audited (identity-svc verifies; admin-svc enforces).

## Export policy matrix (summarized; full flow in 10)

| Dataset | Who may export | Fields removed by policy | Extra requirement |
|---|---|---|---|
| Platform users / tenants | super | secrets, tokens | reason |
| Platform learners | super security | PII minimized unless legal ref | legal/case ref |
| District learners | district admin | SSN-class fields never present; health fields per DPA | reason + step-up |
| District staff | district admin | auth secrets | reason |
| School reports | school admin, SPED lead (SPED subset) | other-school rows | reason |
| IEP/SPED data | SPED lead, district admin | non-caseload learners (SPED lead) | reason + step-up + retention notice |
| Audit exports | super security; district admin (org-scoped) | — | reason + ticket |
| Compliance exports | security; district admin (org) | evidence attachments per class | reason |
