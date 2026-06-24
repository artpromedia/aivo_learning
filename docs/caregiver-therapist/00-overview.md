# Caregiver and Therapist Applications — Architecture and Delivery

This folder is the authoritative plan and reference for the caregiver and therapist
experiences in AIVO-LEARNING-ENTERPRISE-READY. It collects:

1. The current-state architecture assessment.
2. Legacy feature findings.
3. Parent-to-caregiver and teacher-to-therapist parity matrices.
4. The role and permission matrix.
5. The learner-relationship authorization model.
6. The database schema and migration plan.
7. The API and BFF contract changes.
8. Web and mobile implementation plans.
9. The shared-component reuse strategy.
10. Invitation and consent workflow diagrams.
11. Security and data-isolation review.
12. The end-to-end test plan.
13. The prioritized implementation backlog with acceptance criteria.
14. A list of mocks, placeholders, and incomplete wiring that must be removed.

Each document is intentionally short and scannable; deeper details live alongside the
code in JSDoc/Drizzle schemas, route comments, and test files.

## Guiding principles

- **No global role check.** Every read or write is evaluated against
  `(user, role, tenant/district, school, learner-relationship, invitation source,
   permission grant, resource sensitivity, status, consent, time)`.
- **Server-side enforcement.** Frontend permission checks improve the
  experience but never serve as security controls.
- **Deny by default.** Any permission not explicitly granted is denied.
- **Multi-role identities.** A user may be a district therapist for some
  learners and a parent-invited therapist for another. Permissions resolve
  per learner and organizational context, not per role label.
- **Reuse before duplication.** Caregiver and therapist surfaces extend
  the parent and teacher surfaces via shared components, hooks and BFF
  endpoints. They never copy a screen wholesale.

## Reading order

Start at [`01-current-state.md`](./01-current-state.md), then walk the matrices
[`02-parent-caregiver-parity.md`](./02-parent-caregiver-parity.md) and
[`03-teacher-therapist-parity.md`](./03-teacher-therapist-parity.md) before the
permission and authorization model in
[`04-permissions-and-policy.md`](./04-permissions-and-policy.md) and
[`05-authorization-model.md`](./05-authorization-model.md). Database, API,
web/mobile, security, test, and backlog docs follow.
