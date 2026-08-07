# 07 — School / Program Admin Specs

Scope: one school (server-pinned). Org + school chips in topbar; "managed by your district" read-only states where policy retains control (integrations, curriculum, devices).

- **Overview** — REBUILT (redesign; the old `SchoolOverview.tsx` component is deleted): the shared customer-admin dashboard shell renders the school composition from a server-built view model. See §Dashboard below and `docs/customer-admin-dashboard.md`.
- **Classes** (+detail `SchoolClassroomDetail`): roster per class, teacher assignment (receipted), unassigned-learner queue feeding compliance control.
- **Learners** (+provision): school-scoped grid; provision wizard = existing `ProvisionLearnerWizard` pattern w/ receipt.
- **Staff** (`SchoolStaff` 13KB): add teacher (invite), role badges; principal-only actions absent for SPED leads (03).
- **Learner import** (`LearnerImport` 11.4KB + `CsvBulkImport`): flow #24 — upload → validation report (row errors grid, downloadable) → preview diff → step-up commit → job progress → partial-success table → receipt. Conflict rows → flow #25 resolution UI.
- **★Roster & SIS status**: import/sync history (job cards), SIS connection state (read-only if district-managed), per-sync counts (created/updated/suspended/failed), error drill-down.
- **Reports** (`SchoolReports` 9.3KB): report cards + export (school policy datasets); every chart per §J.
- **Notifications** (`SchoolNotifications`): school comms config; quiet hours; locale-aware scheduling.
- **SPED oversight** (principal view of `SchoolSpedWorkspace`): read-mostly; deadline + caseload summaries; deep links into SPED lead consoles render read-only for principals.
- **IEP reviews**: school compliance model (below); flow #27 review w/ escalate.
- **★Audit activity**: school-scoped actions (imports, staff changes, exports) w/ receipts.
- **★Settings**: school profile, grading calendar, term dates; district-locked fields shown w/ lock + "managed by {org}" note.
- **Integrations**: visible only when district policy delegates; otherwise documented read-only state.

## §Dashboard — school composition (as built)

The `/admin` landing renders the school composition of the shared dashboard
shell (`apps/web/src/lib/admin-dashboard/school-builders.ts`):

- **Needs Attention first**: overdue IEP reviews (critical) · unassigned
  learners (warning; escalates to critical at ≥25% of the roster) · failed
  import / import row errors (warning/notice) · reviews due ≤7d (notice) ·
  one warning row per unreadable source.
- **KPIs (≤6)**: Active learners · Staff · Classes · Lesson completion
  (**empty-gated**: a 30-day window with no sessions renders the `empty`
  state, never 0%) · Learners not in a class · IEP reviews due (danger when
  overdue).
- **Panels**: completion trend (30d, gaps not zeros) · class health (bars) ·
  roster health (donut). **Queue**: dated IEP obligations + teacherless +
  needs-support classes, top 5 with "showing N of M". **Activity**: absent
  (null) — no school-scoped audited feed exists in this read model; absent,
  not fabricated. **Quick actions**: Import roster, Manage classes.

**Source-state honesty**: per-source `AdminSourceResult` envelopes (8
states); IEP KPIs derive from unbounded window COUNTs
(`iepWindows` in `services/admin-svc/src/routes/school-overview.ts`), never
from the capped preview list; a failed read renders its state word, never 0.
Contract detail: `docs/customer-admin-dashboard.md` §2/§4.

## School compliance model (§G school tier)

Controls: IEP reviews on time · required meetings held · parent participation · consent & acknowledgements · caseload exceptions · intervention timeliness · staff access hygiene · unassigned learners · import/roster errors. Same MethodologyDrawer contract; evidence = meeting records, consent receipts, import logs. School score never aggregates other schools; district roll-up happens in the district console only.
