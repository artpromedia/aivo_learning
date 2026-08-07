# 16 — Acceptance-Test Map

Every design acceptance criterion → verifiable test artifact. Journey IDs from 13; packets from 15.

| Acceptance criterion | Test(s) | Packet |
|---|---|---|
| Every current admin route accounted for | Route-inventory diff test vs 01 (CI script compares app router tree to registry) | A2/A10 |
| Platform/customer separation preserved | middleware host/route units (exist — keep green); Playwright: platform URL on customer host 404s; customer layouts reject platform roles (SRE-05, SUP-05 + layout units) | A2 |
| Every role × console access documented + enforced | rbac unit matrix (extend existing rbac.test.ts to 9 roles); nav-filter snapshot per role | A2 |
| Narrowed permissions visible | APERM narrowed-chrome unit + Playwright self-view | A4 |
| High-risk ops step-up gated | step-up unit (evaluateHighRisk — exists) + per-flow Playwright (PSA-03/05, SRE-03, DA-04/05, SA-01) + ASTEP-01 expiry-mid-form | A4–A8 |
| Every significant op returns a receipt | Receipt render matrix unit; Playwright asserts receipt after each of the 28 flows | A5 |
| Audit pending vs confirmed truthful | AAUD-01 (delayed→confirmed); audit-failure blocks next high-risk op | A5 |
| Sensitive export async + controlled | PSA-06/DA-07/SA-06; policy-field-removal unit; download-link expiry + audit check | A6 |
| SSO complete + lockout-proof | DA-04; enforcement-gate units (no verified domain / no green test / no break-glass ⇒ blocked); rollback path | A7 |
| SCIM complete + one-time secret | DA-05; plaintext-never-refetchable API test; rotate-overlap unit; emergency revoke | A8 |
| Compliance tenant-scoped w/ evidence | DA-06; assertion: customer views never fetch platform-compliance endpoints; methodology drawer content test | A9 |
| Navigation at all widths | ANAV-01 sweep (320/375/390/768/820/1024/1280/1440 + 200%) × both apps × RTL (customer) | A10 |
| Tables/charts WCAG 2.2 AA | axe suite per console; aria-sort keyboard unit; chart table-toggle test; contrast token check | A3/A10 |
| No browser-only big-data ops | Grid contract unit (cursor params asserted); lint rule: no `.slice(page…)` pagination in admin consoles | A3 |
| Every state defined | state-contract exhaustiveness test (12 ids all rendered in Storybook fixtures) | A4/A5 |
| Every control maps to real/required backend | Packet API tables reviewed in PR template; "inert control" lint (button w/o handler/href in admin scope) | all |
| Honest data (no fake zeros/demo) | data.unavailable render test on failed reads; CI grep: no seeded org names/fixed expiry constants in prod bundles | A5 |
| Impersonation visually distinct | AIMP-01 both apps (band + receipt acting-for) | A5 |
| Localization (customer) | i18n audit extended to admin.* namespaces; de/ar fixtures | A10 |

## Customer dashboard redesign — shipped test artifacts

The redesigned `/admin` dashboard added these concrete tests (they satisfy the
"Honest data", "Compliance tenant-scoped", "Every control maps to real
backend", and separation rows above for the customer surface):

| Test file | Pins |
|---|---|
| `services/admin-svc/tests/overview-honesty.test.ts` | Read-model data truth vs real Postgres: no-activity → null + `empty` (never 0%); true observed 0% vs null gaps; SPED_LEAD projection narrowing (no class mastery / parent emails / imports / rostering); district compliance `not_configured` + NULL score independent of the platform SOC-2 register (16-control model, `district-evidence-v1`); trend honesty (`hasTrend` false → empty series, all days unobserved; `sourceAsOf` = last snapshot day) |
| `services/admin-svc/tests/district-overview-authz.test.ts` | Tenant-ownership IDOR guard; direct PLATFORM_ADMIN token 403 (P0-4); impersonation token allowed + audited with operator attribution; expired impersonation 401; platform-role-with-impersonatedBy still 403; sponsor-admin admit/refuse matrix |
| `apps/web/src/lib/admin-dashboard/__tests__/registry.test.ts` | Registry intent ∩ verified scope (mismatch → NO sources); SPED vocabulary cannot express principal sources; ≤6 KPIs in the builder; state-word-never-number; `permission_limited` silent + numberless; not_configured compliance; empty-gated completion; attention ordering; SPED truncation truth + readOnly; orgKind = terminology only; `periodAware` only with trend panels |
| `apps/web/src/components/admin/ui/__tests__/admin-button-union.test.tsx` | AdminButton discriminated action union — inert buttons and href-less links are compile errors (the "inert control" acceptance row, enforced by types) |
| `e2e/tests/ui/admin-dashboard.ui.spec.ts` | Playwright journeys: all three role dashboards render honestly with every source unreadable (state words, zero fabricated `0%`); three materially different compositions; principal affordances absent for SPED (content + chrome); skip-link keyboard access |
| `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts` | Unmasked dashboard-content goldens: 3 roles × 4 widths (1440/1100/800/390) + district RTL (ar), masking only nondeterministic timestamps; gated behind `E2E_VISUAL=1` |

## Visual-regression fixture matrix (admin)

Axes: app (platform/customer) × width (320…1440, 200%) × context states (impersonating, step-up active, break-glass, read-only, narrowed) × data (thousands-rows grid, empty, partial, unavailable) × locale (en, de, ar customer-only) × density (dense/comfortable). Named set: platform shell ×{1440, 1024-rail, drawer, break-glass}; customer shells ×{district, school, SPED}×{1280, 820, 390, ar}; AdminDataGrid ×{full, empty, permission-limited, partial, card-mode, RTL}; ExportWizard steps 3/8/10; SSO enforcement gate; SCIM one-time display; OperationReceipt ×{ok, partial, audit.delayed}; MethodologyDrawer; state sheet (12 ids).

## Definition of done (design → build)

All 28 handoff deliverables published (this folder + `AdminEnterprise.dc.html` boards); packets A1–A10 merged with their acceptance rows green; fixture matrix generating in CI; 13's journey set running in Playwright; no open rows in the 00 gap table.
