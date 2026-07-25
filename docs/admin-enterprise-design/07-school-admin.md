# 07 — School / Program Admin Specs

Scope: one school (server-pinned). Org + school chips in topbar; "managed by your district" read-only states where policy retains control (integrations, curriculum, devices).

- **Overview** (`SchoolOverview` 20KB — keep): school KPIs w/ §B labels (learners, staff, completion, IEPs due, roster errors); pre-filtered links.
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

## School compliance model (§G school tier)

Controls: IEP reviews on time · required meetings held · parent participation · consent & acknowledgements · caseload exceptions · intervention timeliness · staff access hygiene · unassigned learners · import/roster errors. Same MethodologyDrawer contract; evidence = meeting records, consent receipts, import logs. School score never aggregates other schools; district roll-up happens in the district console only.
