# 06 — District / Sponsor Organization Admin Specs

Terminology per `orgKind` (02). Every console: org scope chip visible; learner-relationship + tenant scope server-enforced (existing admin-svc gates); AdminDataGrid for lists; receipts for mutations; localized copy.

## Consoles (existing → upgrades; ★ new)

- **Overview** (`DistrictOverview` 17KB — keep structure): KPIs w/ §B labeling (enrolled learners, active staff, seat utilization, IEPs due, open interventions); each links pre-filtered.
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

## §G District compliance model (never the platform score)

Score = weighted tenant-scoped controls, each w/ evidence. Controls: DPA status · FERPA agreement · COPPA consent posture · staff access reviews · SSO enforcement · MFA adoption · dormant accounts · data residency · data exports hygiene · IEP review timeliness · required notices · staff training · open policy exceptions · retention configured · roster accuracy · consent coverage.

**MethodologyDrawer** (14) on every score/status: included controls + weights, excluded controls + why, evidence rows (artifact, date, owner), missing evidence, remediation action (deep link), last calculation time, calculation version. A control with failed/missing evidence shows `partial` — never silently green. District score never displays platform SOC2 posture; a small "Platform compliance is managed by AIVO" note links to the trust center instead.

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
