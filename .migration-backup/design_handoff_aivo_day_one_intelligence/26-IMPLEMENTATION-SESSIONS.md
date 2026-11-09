# Implementation sessions (parallel-safe)

Central-file integration owner: Session A owns navigation registries + message-catalog roots; all other sessions add leaf namespaces only.

- **A — Foundations** (owns: shared packages, learner nav registry, message roots): adaptive-states, plan-view-models, chip primitives, receipts toast. Gate: typecheck + unit.
- **B — Learner Today + Why-this** (owns apps/web learner/(app)/page + components/learner/today): LEARNER-TODAY-01, WHYTHIS-02, FALLBACK-09. Depends A.
- **C — Retention + Idea** (owns learner review/idea routes): RETENTION-03, IDEA-04. Depends A,B.
- **D — Studios** (owns reading/math routes + media components): ORAL-READING-05, MATH-06. Depends A,B. May not touch Today files.
- **E — Supports/Progress/RTL** (owns supports+progress routes, locale copy): SUPPORTS-07, PROGRESS-08. Depends A.
- **F — Parent** (owns parent/* new routes + digest email template): PARENT-01…06. Depends A.
- **G — Teacher/Care** (owns (staff) new routes + care routes): TEACHER-01…07, CARE-01…03. Depends A; QUEUE-02 consumes C/D contracts as fixtures until backend lands.
- **H — Adaptive Intelligence Ops** (owns platform-admin/platform/intel/*): ADMIN-01…11. Depends A only.
- **I — Mobile parity** (owns apps/mobile screens): MOBILE-PARITY-01 after B/C/D stabilize view models.
- **J — Certification**: axe, visual baselines (1440/1024/768/390), route/permission negatives, i18n parity, release gate.

Rollback boundary = one session's owned directories; no two sessions edit the same registry, namespace, or shared component without Session A sign-off.
