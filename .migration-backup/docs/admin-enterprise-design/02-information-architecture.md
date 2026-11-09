# 02 — Canonical Admin Information Architecture

One registry per app (platform keeps `platform-admin-nav.ts`; customer admin gets its own registry module — never shared with the platform one). Every console row: navKey, label(key), href, icon, required permission, access levels by role, step-up ops, badge source. ★ = new console this design adds; everything else reconciles an existing route.

## Platform Admin (host: admin.aivolearning.com)

Groups mirror the live registry (command-center v2: six WORKFLOW groups, all
route URLs unchanged, no one-item groups, collapsible with per-role local
persistence + auto-expand of the active group):

- **Command Center**: Overview · System health · Background jobs
- **Customers & Revenue**: Tenants & districts · Provision (wizard) · Pilots · Seat enforcement · Global billing · Subscriptions · Coupons & promotions · AIVO Pad waitlist & deposits · Collaboration limits
- **Learning & Content**: Learners · Global content · Curriculum mappings · Curriculum ops · Baseline & Generation health
- **Platform Operations**: Feature flags · ★Platform configuration (versioned config-change flow, 05 §C — splits out of Settings) · Email delivery · Focus Ops · Integrations health (own `integrations` navKey — ends the `settings` key share)
- **Trust & Governance**: Security ops · AI governance · Compliance (platform-scoped; see 06 §G) · Global audit · Impersonation · ★Exports (job queue + policy view, 10)
- **Administration**: Access & roles · Support cases

Account-scoped **Operator settings & integrations** left the sidebar for the
topbar operator menu (avatar → profile, Settings & integrations, sign-out);
route and permission gate unchanged.

Chrome invariants: red internal-use banner (exists) · environment chip w/ region (exists) · step-up chip (exists) · **★impersonation/acting-for chip** in topbar whenever an impersonation session is active · ONE ⌘K palette trigger labeled "Jump to console or action" (actions stay manage-filtered; no record-search implication) · ★compact-rail + drawer breakpoints (11).

## District / Sponsor organization admin (host: app.aivolearning.com/admin)

`orgKind: "district" | "nonprofit" | "foundation"` on the tenant drives terminology only — same IA, same routes, same permissions. Terminology map (i18n-level, `org.term.*`): district→{Schools, District, Superintendent's office} · nonprofit→{Programs, Organization, Program office} · foundation→{Programs, Foundation, Grants office}. "School Admin" renders as "Program Admin" for sponsor kinds. Never label a nonprofit a school district.

- **Overview** (org-scoped KPIs w/ freshness labels)
- **People & structure**: Schools/Programs (+detail, +import) · Learners (+detail, +provision) · Staff (+detail) · School admins & SPED leads · Families · Classrooms · Invitations · Provisioning (+batches)
- **Learning**: Usage & seats · Learning analytics · Curriculum policy
- **Compliance & safety**: IEP & compliance (district model, 06 §G) · Interventions · Trust & safety · Data residency · Transition compliance
- **Data & integrations**: ★Reports & exports (async workflow, 10) · ★SSO (09) · ★SCIM (09) · ★Integrations (SIS et al — surfaces existing integration-svc adapters) · Device fleet
- **Organization**: Activity & audit · ★Notifications · ★Branding (white-label, from getTenantBranding) · Settings

## School / Program Admin

- Overview · Classes (+detail) · Learners (+provision) · Staff · Learner import · ★Roster & SIS status (import-job history + conflicts; today buried in import) · Reports · Notifications · SPED oversight (principal view) · IEP reviews · ★Audit activity (school-scoped) · ★Settings · Integrations (visible only where district policy delegates; otherwise a documented read-only "managed by your district" state)

## SPED Lead (dedicated workspace, not a borrowed principal console)

Route stays under `/admin/school/*` but the shell renders the SPED workspace label (exists) + **SPED-scoped nav**: SPED overview · IEP reviews (deadline queue) · Caseload · Therapist workload · Interventions · Parent acknowledgements · Missing consent · Team assignments · Upcoming meetings · Review deadlines · Reports · Staff context (read-only) · ★Assigned-school switcher (multi-school SPED leads; ScopeSwitcher contract, 14). Principal-only items (staff management, learner import, notifications config) are **absent from the SPED nav** — not disabled, absent; attempting a principal-only deep link renders `perm.denied` with role explanation (journey SPL-06).

## Implemented grouped navigation (as built — redesign Phase 11)

The customer-admin flat nav is now a **grouped** nav, declared in
`apps/web/src/components/shell/nav-config.tsx` (`ADMIN_GROUP_DEFS` +
`adminNavGroups`). Grouping is a pure **partition** of the role-filtered flat
list: it can only arrange items the role already holds, never add one, and any
authorized item a group map misses lands in the role's last group — nothing
authorized becomes deep-link-only. Group labels localize via
`admin.navGroups.*`; district labels adapt to sponsor `orgKind` through
`org.term.*` (label substitution, no fork).

- **District/Sponsor Admin — 5 groups**: Command Center (`/admin`) · Org &
  people (schools, learners, staff, admins, families, invitations) · Learning
  & support (classrooms, curriculum, baseline policies, IEP & compliance,
  interventions, analytics) · Data & operations (provisioning, usage, devices,
  integrations, exports) · Trust & administration (safety, residency,
  transition compliance, activity, SSO, SCIM, district settings, settings).
- **School Admin — 4 groups**: Command Center · School operations (classes,
  staff, import, integrations, devices) · SPED & support (SPED, reviews,
  caseload, interventions) · Insights & administration (reports,
  notifications, settings).
- **SPED Lead — 3 groups**: Today (`/admin`) · SPED work (SPED, reviews,
  caseload, interventions) · Context & account (classes, reports, settings).

Phone tabs (`ADMIN_PHONE_TABS`, same file): district = Overview / Learners /
Compliance / Reports & exports; school = Overview / Classes / Import /
Reports; **SPED = Today / Reviews / Caseload / Interventions** (the SPED
families/consent console stays one tap away in More — this supersedes the
earlier "Meetings" fourth tab in doc 11). Everything not tabbed stays
reachable through the More sheet (rule 2 below).

The shared `/admin` landing is no longer a role-switched pair of overview
components (`DistrictOverview.tsx` / `SchoolOverview.tsx` are **deleted**): it
is one server-built dashboard shell with three role compositions — see
`docs/customer-admin-dashboard.md`.

## Cross-app IA rules

1. Registry is server-filtered per role before render (platform pattern extends to customer admin).
2. Every authorized console is reachable from chrome at every breakpoint (11) — no deep-link-only consoles.
3. Consoles carry `dataClass` metadata (03) so export/step-up policy derives from the registry, not per-page code.
4. Scope context is always visible: platform = env + region; customer = org name + orgKind chip + (school switcher where multi-school); SPED = assigned school.
5. `/admin` index continues role-switching the overview; sponsor kinds change labels via `org.term.*` only.
