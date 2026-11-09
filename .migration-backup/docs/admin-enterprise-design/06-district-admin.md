# 06 — District / Sponsor Organization Admin Specs

Terminology per `orgKind` (02). Every console: org scope chip visible; learner-relationship + tenant scope server-enforced (existing admin-svc gates); AdminDataGrid for lists; receipts for mutations; localized copy.

## Consoles (existing → upgrades; ★ new)

- **Overview** — REBUILT (redesign; the old `DistrictOverview.tsx` component is deleted): the shared customer-admin dashboard shell renders the district composition from a server-built view model. See §Dashboard below and `docs/customer-admin-dashboard.md`.
- **Schools/Programs** (grid 9.8KB + detail + import): create school = flow #21 (name, kind, grades, admin invite; step-up `org.structure`; receipt); assign principal = #22; assign SPED lead = #23 (both from detail's Staff tab w/ role-change diff + notification note).
- **Learners** (+detail 11KB +provision): server-cursor grid (district scale: tens of thousands — D20 fix); detail keeps profile/enrollment; export via ExportWizard (`district learners` policy).
- **Staff** (+detail) / **School admins & SPED leads** (`DistrictSchoolAdmins` 15.6KB): access reviews surface (last active, MFA state, dormant flag) feeding compliance control `staff access reviews`.
- **Families** / **Classrooms** / **Invitations** / **Provisioning** (+batches): keep flows; batch detail gains job lifecycle states + partial-success table (12).
- **Usage & seats** (11.9KB): seat meters w/ freshness; over-allocation warning → seat request to platform (documented backend requirement if absent).
- **Learning analytics** (7.7KB): charts per §J w/ tabular toggle; comparisons RTL-safe.
- **IEP & compliance** (9.6KB + `IepLifecycleOps`): adopts the **district compliance model** (§G below).
- **Interventions** (6.6KB) / **Trust & safety** (`SafetyReviewQueue`) / **Device fleet** (`DistrictDeviceConsole` 36KB — keep, add receipts to policy pushes) / **Data residency** (`ResidencyConsole`) / **Transition compliance**: keep, align states.
- **Curriculum policy** (`DistrictCurriculumConsole`): keep; policy changes get diff + receipt.
- **★Reports & exports**: ExportWizard entry per dataset (learners, staff, compliance, audit) + job history grid (10).
- **★SSO** / **★SCIM**: full consoles per 09.
- **★Integrations**: SIS connection status (integration-svc), sync history, mapping health; links roster status (07).
- **Activity & audit**: org-scoped audit grid (admin actions, exports, SSO/SCIM changes) w/ receipt links.
- **★Notifications**: org-level notification/comms policy (channels, quiet hours, locale default).
- **★Branding**: white-label (logo, support link — `getTenantBranding` exists) w/ preview + receipt.
- **Settings** (24KB — split): org profile, orgKind + terminology preview, retention configuration, policy exceptions register (approve/resolve = flow #28: exception, scope, expiry, justification, step-up `org.policy`, receipt).

## §Dashboard — district composition (as built)

The `/admin` landing is the shared dashboard shell
(`apps/web/src/components/admin/dashboard/AdminDashboardShell.tsx`) fed by the
district builder (`apps/web/src/lib/admin-dashboard/district-builders.ts`):

- **Needs Attention first**: overdue IEP reviews (critical) · schools not
  rostered (warning) · seat utilization ≥90% (warning) · reviews due ≤30d
  (notice) · one warning row per unreadable source.
- **KPIs (≤6)**: Enrolled learners · Active schools/programs (orgKind term) ·
  Seat utilization (derived, methodology, warn ≥90%) · IEP reviews due
  (danger when overdue) · Roster/SIS health · Compliance evidence
  (`not_configured`, value always null — §G).
- **Panels**: participation trend (90d, gaps not zeros) · learners by school
  (bars) · SPED reviews by school (bars, next 120d). **Queue**: SPED roll-up
  by school (top 5). **Activity**: district audited activity. **Signals**:
  pilots, admin invites, interventions, observed trend days. **Quick
  actions**: Invite admin, Reports & exports.

**Source-state honesty**: every widget renders from a per-source
`AdminSourceResult` envelope (8 states); a failed read renders its state
word, never 0; `permission_limited` data stays null; derived figures inherit
the weakest input state and carry methodology; `readAt` (request clock) is
never conflated with `sourceAsOf` (backend data time). Sponsor orgKinds
change terminology keys only, never the composition. Contract detail:
`docs/customer-admin-dashboard.md` §2/§4.

## §G District compliance model (never the platform score)

Score = weighted tenant-scoped controls, each w/ evidence. Controls: DPA status · FERPA agreement · COPPA consent posture · staff access reviews · SSO enforcement · MFA adoption · dormant accounts · data residency · data exports hygiene · IEP review timeliness · required notices · staff training · open policy exceptions · retention configured · roster accuracy · consent coverage.

**MethodologyDrawer** (14) on every score/status: included controls + weights, excluded controls + why, evidence rows (artifact, date, owner), missing evidence, remediation action (deep link), last calculation time, calculation version. A control with failed/missing evidence shows `partial` — never silently green. District score never displays platform SOC2 posture; a small "Platform compliance is managed by AIVO" note links to the trust center instead.

**As-built status**: the 16-control model above is codified in `packages/admin-contracts/src/compliance.ts` (`DISTRICT_CONTROLS`, `computeScore` — null when no evidence, never 0). Until the tenant-scoped evidence model ships, the district overview reports `state: "not_configured"` with a NULL score, `calculationVersion: "district-evidence-v1"`, and all 16 controls under `missingEvidence` (`services/admin-svc/src/routes/district-overview.ts`); the dashboard's `AdminMethodologyDrawer` renders that truthful record. The score is provably independent of the platform SOC-2 `security_controls` register (`services/admin-svc/tests/overview-honesty.test.ts`).

## High-risk flow specs #21–#28 (shared 14-field template per brief; deltas only)

| # | Flow | Scope | Step-up | Reason | Ticket | Notable states |
|---|---|---|---|---|---|---|
| 21 | Create school/program | org.structure | yes | yes | no | name-collision conflict; admin-invite bounce follow-up |
| 22 | Assign principal | org.structure | yes | yes | no | replaces-existing diff; notify both parties |
| 23 | Assign SPED lead | org.structure | yes | yes | no | multi-school assignment list |
| 24 | Import roster | org.roster | commit only | yes | no | validate → preview diff (adds/updates/suspends) → commit; job states; partial-success table |
| 25 | Resolve roster conflict | org.roster | no | yes | no | per-row resolution (keep ours/theirs/merge); receipt per batch |
| 26 | Review district compliance issue | — | no | n/a | n/a | evidence attach; status change receipt |
| 27 | Review school IEP deadline | — | no | n/a | n/a | escalate → notification; SPED handoff |
| 28 | Approve/resolve policy exception | org.policy | yes | yes | exception id | expiry mandatory; auto-reopen on expiry |

Each ships with: permission, validation copy, confirm copy (scope + impact + recovery), server response contract, audit event name (`org.school.create` etc.), error/retry/rollback, notification fan-out, keyboard + SR behavior (11).
