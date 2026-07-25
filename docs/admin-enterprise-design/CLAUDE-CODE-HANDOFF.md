# CLAUDE CODE — ADMIN REMEDIATION MASTER PROMPT
Point Claude Code at `docs/admin-enterprise-design/` and this file. Repo: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` @ `main` (grounded 2026-07-24, tree `38659c1b1b53`; re-pin with `git rev-parse HEAD` at start).

## Assignment
Implement the enterprise remediation of the five admin surfaces (Platform Admin control plane, District/Sponsor Admin, School Admin, SPED Lead) per docs 00–16 and the `designs/AdminEnterprise.dc.html` boards, in packet order A1–A10.

## Ground rules (binding)
1. **Boundary is sacred**: platform-admin and apps/web stay separate apps/hosts/sessions/token audiences/cookies/pipelines/nav registries. Never merge; never ship platform data or routes to customer browsers. Remove `platform_admin` ordinary access from customer admin layouts (A2) — operator inspection is the audited impersonation workflow only.
2. **Preserve what's strong**: middleware fail-closed chain, server-side nav filtering, `evaluateHighRisk` + StepUpDialog, `buildHighRiskAuditEvent`, requireConsole gates, district deployment-flag gate. Extend, don't rewrite.
3. Design leads: boards are pixel truth; docs are behavior truth. `.dc.html` files are reference source — read the markup/values, never ship it.
4. No fake success (success only on server confirm), no inert controls (every button = real op or disabled-with-reason), no zeros for failed reads (data.unavailable), no demo/seeded data patterns in production builds, no browser-only pagination of full datasets.
5. Net-new backend only from the packet lists (org SSO/SCIM mgmt, export jobs, audit ack/receipt store, compliance evidence registry, cursor endpoints where missing) — flag anything else before building.

## Read order
`00-executive-summary` → `01-current-state-inventory` (defects D1–D20) → `15-developer-handoff` (packets, file mapping, deprecations) → `03-role-permission-matrix` → `02-information-architecture` → per-packet: 04 tokens · 05–08 console specs · 09 SSO/SCIM · 10 receipts/exports/step-up · 11 responsive/a11y/l10n · 12 states · 13 journeys · 14 component contracts · 16 acceptance-test map. Boards: `designs/AdminEnterprise.dc.html` — 1a plane shell · 1b customer/sponsor shells · 1c permission states · 1d export wizard · 1e SSO enforcement · 1f SCIM one-time token · 1g receipt + audit truth · 1h compliance methodology · 2a AdminDataGrid · 2b config change · 2c destructive confirm · 2d impersonation + banner · 2e ChartCard.

## Execution
Waves A1→A10 per 15, each behind its own PR(s) with the packet's tests + acceptance gate; A2/A3 may parallel A1 consumers-last. PR description maps files-changed ↔ packet items. Do not start A(n+1) until A(n)'s gate passes.

## Definition of done
16-acceptance-test-map rows all green: route-inventory diff clean; boundary tests (SRE-05/SUP-05 + layout units); 9-role rbac matrix; step-up on every flow in the matrix; receipt after all 28 high-risk flows; AAUD-01 audit pending→confirmed; export policy + short-lived audited downloads; SSO lockout gates unbypassable; SCIM plaintext-once API test; compliance never renders platform score to customers; ANAV-01 all widths + 200% both apps; axe suites; no-inert-control lint; i18n audit for `admin.*` (customer); visual fixture matrix generating.

## Sample data note
Boards use placeholder people (Priya Nair, Jordan Feld, Dr. Angela Torres, M. Ruiz) and orgs (Lakeview USD, Bright Futures Foundation) — mock stand-ins for authenticated identity and real tenants; never hardcode.
