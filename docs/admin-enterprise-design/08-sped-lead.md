# 08 — SPED Lead Workspace Specs

A dedicated workspace over school-scoped data (component today: `SchoolSpedWorkspace` 31KB — becomes the workspace's core, re-shelled with SPED nav per 02). Label already distinct in `admin/layout.tsx` (`spedBadge`) — keep.

- **SPED overview**: today's priorities — reviews due (7/30-day buckets), missing consent count, caseload exceptions, upcoming meetings; every tile deep-links; freshness labels.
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
