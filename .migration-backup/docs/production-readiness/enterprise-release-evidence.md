# Enterprise release evidence — 552bfa2d10c6

> GENERATED — do not hand-edit. Regenerate with
> `node scripts/ci/generate-enterprise-release-evidence.mjs` after the
> certification lanes (`pnpm e2e:fullstack`, a11y, `pnpm e2e:plane`,
> visual matrix) and release-gate auditors have run.

## Release decision: **GO**

Scope: secure platform / district / school / SPED administration on the exact deployable build booted by the certification topology (real Postgres + release migration journal + real identity/admin/billing/comms/data-governance services + the production `next build` of apps/web). Every required lane ran, nothing skipped, zero P0/P1 gate findings; the exceptions below are the reviewed, explicit limits of this certification.

## Build identity

| Field | Value |
| --- | --- |
| Commit SHA | `552bfa2d10c65676ead05bdb302132951e336d88` |
| Branch | `claude/canonicalize-tenant-school-scope-qy2cxi` |
| Working tree | **dirty** (uncommitted changes present at generation time) |
| apps/web BUILD_ID | `kj8QrNgJq4aSuRhZB19ME` (sha256/16 `05cf9e52e79600ad`) |
| apps/platform-admin BUILD_ID | `TaLuMrosJcLrNFCtuAe0X` (sha256/16 `619f3bc2e64c16f6`) |

### Container / image digests

Image digests are produced by the CI release manifest (`scripts/ci/build-release-manifest.mjs` over `ci/components.json`, verified fail-closed by `verify-release-manifest.mjs`), which pins every component by `sha-<commit>` tag AND `@sha256:<digest>`. This certification environment runs the same code as separate processes rather than container images, so the digest column is supplied by the CI pipeline for this commit; the deployable-build fingerprints above bind THIS run's artifacts to the SHA.

## Migration version

- Journal head: `0237_user_role_security` (idx 235)
- Journal entries: 238
- Applied to the certification topology by `packages/db/src/migrate.ts` at stack boot.

## Test identity matrix

Fixed ids (`ce57…`) from `packages/db/src/release-certification-fixture.ts`; every school id is distinct from its tenant id; credentials are minted per run and never recorded.

| Principal | Role | Tenant | Primary campus |
| --- | --- | --- | --- |
| platformAdmin (cert-platform-admin@aivo.dev) | PLATFORM_ADMIN | `f00000000001` | — |
| support (cert-support@aivo.dev) | SUPPORT | `f00000000001` | — |
| finance (cert-finance@aivo.dev) | FINANCE | `f00000000001` | — |
| security (cert-security@aivo.dev) | SECURITY | `f00000000001` | — |
| engineering (cert-engineering@aivo.dev) | ENGINEERING | `f00000000001` | — |
| customerCare (cert-care@aivo.dev) | CUSTOMER_CARE | `f00000000001` | — |
| districtAdminA (cert-district-a@aivo.dev) | DISTRICT_ADMIN | `a00000000001` | — |
| schoolAdminMulti (cert-principal-multi@aivo.dev) | SCHOOL_ADMIN | `a00000000001` | `a00000000011` |
| schoolAdminNorth (cert-principal-north@aivo.dev) | SCHOOL_ADMIN | `a00000000001` | `a00000000011` |
| spedLead (cert-sped-lead@aivo.dev) | SPED_LEAD | `a00000000001` | `a00000000011` |
| revokedAdmin (cert-revoked-admin@aivo.dev) | SCHOOL_ADMIN | `a00000000001` | `a00000000012` |
| teacherNorth (cert-teacher-north@aivo.dev) | TEACHER | `a00000000001` | `a00000000011` |
| teacherSouth (cert-teacher-south@aivo.dev) | TEACHER | `a00000000001` | `a00000000012` |
| guardianA (cert-guardian-a@aivo.dev) | PARENT | `a00000000001` | — |
| districtAdminB (cert-district-b@aivo.dev) | DISTRICT_ADMIN | `b00000000001` | — |
| schoolAdminBoreal (cert-principal-boreal@aivo.dev) | SCHOOL_ADMIN | `b00000000001` | `b00000000011` |
| teacherBoreal (cert-teacher-boreal@aivo.dev) | TEACHER | `b00000000001` | `b00000000011` |
| guardianB (cert-guardian-b@aivo.dev) | PARENT | `b00000000001` | — |
| sponsorAdmin (cert-sponsor-admin@aivo.dev) | NONPROFIT_ADMIN | `c00000000001` | — |

## Full-stack journeys (positive + negative)

| Result | Journey | Duration |
| --- | --- | --- |
| ✅ | cross-tenant school access: district B admin is refused district A's campus | 90 ms |
| ✅ | unassigned campus access: a single-campus principal is refused the sibling campus | 41 ms |
| ✅ | unauthorized mutation: a teacher is walled out of admin routes; read-only engineering cannot mutate | 32 ms |
| ✅ | stale/revoked role: a revoked campus assignment denies even though the legacy pin remains | 32 ms |
| ✅ | invalid impersonation: customer care lacks the capability; an impersonated token cannot chain | 67 ms |
| ✅ | receipt access outside scope: another tenant's receipt is indistinguishable from a missing one | 87 ms |
| ✅ | platform tenant management: list and rename under real capability gates | 47 ms |
| ✅ | security operations: SECURITY operator reads controls and issues/revokes an API key | 114 ms |
| ✅ | billing administration: FINANCE lists, creates and disables a coupon through the live proxy | 111 ms |
| ✅ | support impersonation: SUPPORT borrows a principal's scope, acts inside it, and ends the session | 64 ms |
| ✅ | district administration: schools and learners over the deployed BFF | 1884 ms |
| ✅ | school administration: paged learner directory and staff over the deployed BFF | 1478 ms |
| ✅ | multi-campus switching: one administrator, two campuses, distinct rosters | 1226 ms |
| ✅ | SPED lead: caseload console renders authorized for the SPED role | 781 ms |
| ✅ | bulk import: dry-run review catches row errors; the corrected run completes with tracked progress | 582 ms |
| ✅ | invitation delivery: a real comms outage dead-letters the email; resend after recovery delivers | 931 ms |
| ✅ | SSO/SCIM: district admin issues and revokes a provisioning token | 41 ms |
| ✅ | compliance export: org.staff export job created, listed and cancelled through the deployed BFF | 106 ms |
| ✅ | operation receipts + rollback: create → receipt → idempotent replay → compensating delete | 736 ms |

### Audit receipt ids recorded by the journeys

- `1c18a892-794a-4140-a06f-cce77bb5e61b`
- `bd2ab046-8c58-4d7a-af66-e9c2cf4c7421`
- `41c5bd19-b1f7-4c9f-8125-fdfa567f9889`
- `d9ad62f4-5316-4a87-93d0-9cca8b4c7dbd`
- `bb9d4f4b-415f-4f07-881e-3edfc1321f1d`
- `bcd73887-ca93-4089-a43d-bb0c0ae5bbba`
- `935a7a76-c6eb-4b1b-bbf2-9085a125b9ad`
- `1e1c0541-a153-48ee-b6ea-649114e4a076`
- `dff64797-2558-4ada-9903-b93f331ac324`
- `1ce2413c-0d96-453e-b077-d17c5f7002a6`
- `fb31855d-e0a0-456a-9376-ecd9f3caf40e`
- `04a8db1d-53b4-4b36-9c80-1de2740220fc`
- `f07b5fc5-df84-40a7-9a67-f075dea9c953`
- `a0c7349c-7b7d-4185-93e6-348bf18f6e70`
- `fdc4e5d8-b178-4914-9843-63c32565618d`
- `beb6b1b7-2be1-4d04-9efd-33ebb5d8edfe`
- `b94221cb-f32a-4f88-973a-0cb4bb4a86de`
- `cd11fa04-b9cb-482a-b1c8-fa4d91d17920`
- `4e2ddff7-c785-467d-a404-d100bc7285db`
- `44010d71-3190-4239-a66f-b9e45fa41ef3`
- `458d89e7-0441-4576-95e3-d4f098c16c4d`
- `68e8eb8f-9c95-4c40-99f2-45e9045140fa`
- `0bf3d623-cad6-4ffd-ac29-2a92aefc9217`
- `d807de01-2c3c-4940-82a1-726d56efa4f4`

### Screenshots

- `e2e/.fullstack/evidence/district-learners.png` (284 KiB)
- `e2e/.fullstack/evidence/district-schools.png` (118 KiB)
- `e2e/.fullstack/evidence/multi-campus-south.png` (190 KiB)
- `e2e/.fullstack/evidence/operation-receipt.png` (98 KiB)
- `e2e/.fullstack/evidence/school-learners.png` (338 KiB)
- `e2e/.fullstack/evidence/school-staff.png` (240 KiB)
- `e2e/.fullstack/evidence/sped-caseload.png` (113 KiB)

## Tenant-isolation results

| Journey | Typed refusal |
| --- | --- |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |
| cross-tenant | `school_not_in_tenant` |
| unassigned-campus | `school_not_assigned` |
| unauthorized-mutation | `enterprise_namespace_forbidden + missing_permission` |
| revoked-role | `assignment_revoked` |
| invalid-impersonation | `not_platform_role` |
| receipt-scope | `receipt_not_found` |

## Accessibility results (WCAG 2.2 AA matrix)

| Result | Journey | Duration |
| --- | --- | --- |
| ✅ | phone More sheet: trapped, inert background, Escape restores the trigger | 9699 ms |
| ✅ | saved-views dialog: opens from the directory, traps focus, Escape restores | 5338 ms |
| ✅ | keyboard-only: the saved-views dialog is reachable and operable without a pointer | 2856 ms |
| ✅ | 200% zoom (640×512 CSS px): no horizontal scroll, navigation reachable | 1751 ms |
| ✅ | prefers-reduced-motion: the same functional UI, overlays still work | 2041 ms |
| ✅ | staff directory on a phone: renders, no horizontal scroll, search present | 3789 ms |
| ✅ | axe: /admin/school/staff has no serious violations (desktop 1440px) | 3151 ms |
| ✅ | axe: /admin/school/staff has no serious violations (phone 390px) | 2683 ms |
| ✅ | axe: /admin/school/import has no serious violations (desktop 1440px) | 3824 ms |
| ✅ | axe: /admin/school/import has no serious violations (phone 390px) | 2418 ms |
| ✅ | axe: the saved-views dialog itself has no serious violations | 2829 ms |

## Platform-admin visual/interaction matrix

| Result | Journey | Duration |
| --- | --- | --- |
| ✅ | Platform Super Admin: exception-first, ≤6 KPIs, corrected labels, provenance | 7569 ms |
| ✅ | Finance: revenue composition, no ops/security content in the DOM | 1836 ms |
| ✅ | DevOps: diagnostics-first with job queue; no billing anywhere | 1633 ms |
| ✅ | Security: incident-led composition with audited activity; no revenue | 1582 ms |
| ✅ | Customer Care: queue-first, and the word Impersonation appears NOWHERE | 1288 ms |
| ✅ | super sees the evidence panel: fixture bundles, generate + audited downloads | 3299 ms |
| ✅ | Security & Trust manages compliance per doc-03 — the panel renders with the same controls | 2089 ms |
| ✅ | a compliance READER (finance) gets no evidence panel — manage-only surface, nothing renders that would 403 | 1527 ms |
| ✅ | clicking the first attention item lands on its console | 3038 ms |
| ✅ | ⌘K opens the palette; typing filters; Enter navigates; no record-search copy | 2412 ms |
| ✅ | keyboard-only: tab reaches the trigger, Escape closes the palette | 2219 ms |
| ✅ | no horizontal overflow at 1100px (icon rail) | 1677 ms |
| ✅ | no horizontal overflow at 800px (drawer) | 1727 ms |
| ✅ | no horizontal overflow at 720px (200% zoom equivalent) | 1758 ms |
| ✅ | overview golden — PLATFORM_ADMIN @ 1440 | 3119 ms |
| ✅ | overview golden — PLATFORM_ADMIN @ 1100 | 2729 ms |
| ✅ | overview golden — PLATFORM_ADMIN @ 800 | 2674 ms |
| ✅ | overview golden — FINANCE @ 1440 | 1646 ms |
| ✅ | overview golden — FINANCE @ 1100 | 1535 ms |
| ✅ | overview golden — FINANCE @ 800 | 2344 ms |
| ✅ | operator @ 1440px gets sidebar navigation; banner + env chip never collapse | 1706 ms |
| ✅ | operator @ 1100px gets rail navigation; banner + env chip never collapse | 1708 ms |
| ✅ | operator @ 800px gets drawer navigation; banner + env chip never collapse | 1913 ms |
| ✅ | Customer Care never receives the Impersonation console | 1253 ms |
| ✅ | Engineering reads the ops consoles and holds no billing/tenancy nav | 1530 ms |
| ✅ | SECURITY signs in as itself and reaches its own console set | 1444 ms |
| ✅ | plane shell @ 1440 | 1682 ms |
| ✅ | plane shell @ 1100 | 1610 ms |
| ✅ | plane shell @ 800 | 1992 ms |
| ✅ | super overview: every KPI is Unavailable, snapshot is Unavailable, attention lists the dead sources | 7245 ms |
| ✅ | jobs console strip: Unavailable cells with provenance, not four zeros | 2978 ms |

## Unmasked customer visual matrix

| Result | Journey | Duration |
| --- | --- | --- |
| ✅ | shell:district @ 1280 | 7238 ms |
| ✅ | shell:district @ 820 | 4292 ms |
| ✅ | shell:district @ 390 | 1719 ms |
| ✅ | shell:school @ 1280 | 1829 ms |
| ✅ | shell:school @ 820 | 1790 ms |
| ✅ | shell:school @ 390 | 1682 ms |
| ✅ | shell:sped @ 1280 | 1941 ms |
| ✅ | shell:sped @ 820 | 1785 ms |
| ✅ | shell:sped @ 390 | 1786 ms |

## Release-gate findings

| Gate | Generated | P0 | P1 | P2 | P3 |
| --- | --- | --- | --- | --- | --- |
| destination audit | 2026-08-26T13:59:43.985Z | 0 | 0 | 0 | 0 |
| admin separation | 2026-08-26T13:59:44.908Z | 0 | 0 | 0 | 0 |
| rbac audit | — | 0 | 0 | 0 | 0 |

## Known exceptions

- **EX-IMAGE-DIGESTS** — Container/image digests are produced and verified by the CI release-manifest pipeline (build-release-manifest.mjs + verify-release-manifest.mjs) for this commit; the certification environment runs the same code as processes, bound to the SHA by the deployable-build fingerprints instead. _(owner: devops; review: each release)_
- **EX-STEP-UP-ENV** — Step-up authorization (x-step-up-token) is flag-gated to production (ADMIN_ENTERPRISE_STEP_UP_AUTH defaults on only when NODE_ENV=production), so the tenant-rename and impersonation journeys ran without a step-up challenge in the certification topology. The step-up verifier itself is covered by identity-svc unit/integration suites. _(owner: security; review: each release)_
- **EX-COMMS-PROVIDER** — comms-svc accepted invite emails in dev mode (no external email provider configured); the certified boundary is identity→comms durable delivery with real outage, dead-letter and resend recovery. Provider-side delivery is certified by the comms provider webhooks suites and staging. _(owner: platform; review: each release)_
- **EX-DEPLOYED-ENV** — Staging/production deployed evidence (exact-SHA health, real-login write path, host routing) is produced by deploy-staging.yml's journey-evidence + certify jobs on deployment; this certification proves the same build/topology locally with the full positive/negative journey matrix. _(owner: devops; review: each release)_
- **EX-PLANE-DEV-SERVER** — The platform-admin visual/interaction matrix runs against `next dev` servers with the app's fixture mode, per its harness design (playwright.plane.config.ts) — platform-plane API truth is certified separately by the full-stack journeys hitting identity/admin/billing production HTTP surfaces. _(owner: platform; review: each release)_

_Generated 2026-08-26T14:50:04.810Z by scripts/ci/generate-enterprise-release-evidence.mjs_
