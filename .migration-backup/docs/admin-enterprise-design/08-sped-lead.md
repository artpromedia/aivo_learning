# 08 — SPED Lead Workspace Specs

A dedicated workspace over school-scoped data (component today: `SchoolSpedWorkspace` 31KB — becomes the workspace's core, re-shelled with SPED nav per 02). Label already distinct in `admin/layout.tsx` (`spedBadge`) — keep.

- **SPED overview** — REBUILT as the SPED composition of the shared `/admin` dashboard (see §Dashboard below): deadline-first priorities with per-source freshness; every tile deep-links into the SPED consoles.
- **IEP reviews**: deadline queue grid (learner, review type, due, days-left w/ non-color urgency glyphs, assigned team); row → review detail (links the Living IEP family from the unified handoff — same component, SPED capabilities); flow #27 escalation.
- **Caseload**: per-provider load grid (therapist, discipline, active learners, weekly minutes vs capacity, exceptions); rebalance action = receipted assignment change.
- **Therapist workload**: schedule density + notes-due (reads TherapistNotes data), service-delivery vs plan variance.
- **Interventions**: tier board (T1/T2/T3 w/ shape+label coding), timeliness flags, review actions.
- **Parent acknowledgements / Missing consent**: outstanding list w/ resend (rate-limited, receipted); consent coverage feeds school compliance.
- **Team assignments**: learner ↔ team matrix; assign = receipted; conflicts (over-capacity) surfaced inline.
- **Upcoming meetings / Review deadlines**: calendar + list views (RTL-mirrored), ics export (non-sensitive).
- **Reports**: SPED dataset exports (policy: SPED lead, own school, caseload-scoped fields; step-up + retention notice per 10).
- **Staff context**: read-only school staff directory (no manage affordances — absent, with ReadOnlyNotice explaining principal ownership).
- **Assigned-school switcher**: multi-school SPED leads switch via ScopeSwitcher (14); switching re-scopes every read; persisted per user; revoked school → access.revoked fallback (same pattern as unified selector spec).

Forbidden-action behavior (journey SPL-06): principal-only deep link (e.g. staff management) renders PermissionDenied with role explanation + "Ask {principal}" — no silent redirect, no data leak.

## §Dashboard — SPED composition (as built)

The `/admin` landing renders a **distinct SPED composition** of the shared
dashboard shell (`apps/web/src/lib/admin-dashboard/sped-builders.ts`) — not
the principal dashboard with buttons hidden:

- **Needs Attention first**: overdue reviews (critical, naming the oldest
  lapse in days) · reviews due ≤7d (warning) · revoked consent (notice).
- **KPIs (≤6)**: Active IEPs · Overdue reviews (danger) · Due ≤7d (warn) ·
  Due ≤30d · Active caseload (therapist count caption) · Active
  interventions.
- **Panels**: review distribution (overdue/≤7d/8–30d/31–120d) · caseload by
  therapist (top 5, truncation named honestly) · interventions by tier.
  **Queue**: review-deadline preview whose "showing N of M" uses the
  **unbounded** obligation count. **Activity**: absent (null) — no
  own-actions audit feed is exposed by this read model. **Quick actions**:
  drill-downs only (Open reviews, Open caseload) — the role is `readOnly` on
  this dashboard.

**Source-state honesty + inexpressible principal data**: the SPED source
vocabulary (`apps/web/src/lib/admin-dashboard/sources/keys.ts`) cannot even
express principal sources (imports, rosterHealth, staff, lessonActivity,
classes); server-side the school overview additionally narrows its
projection for SPED_LEAD tokens — class mastery dropped, classes narrowed to
those with IEP learners, parent emails dropped, roster/import sections
`permission_limited` (`services/admin-svc/src/routes/school-overview.ts`,
P1-2). Every widget renders from a per-source read-state envelope; a failed
read renders its state word, never 0. Detail:
`docs/customer-admin-dashboard.md` §3/§4/§9.

Note (as built): the multi-school **assigned-school switcher** above remains
design intent — `ScopeSwitcher` exists as a contract component but renders
nothing today because the web session carries no multi-school assignment
model; it ships the day the assignment model does.
