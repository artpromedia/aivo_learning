# Enterprise admin, provisioning & tenancy

Operator and engineer documentation for the enterprise SaaS surface: tenancy,
RBAC, provisioning, subscriptions, invitations, curriculum-by-location, email,
and seat enforcement.

## Contents

- **[Tenancy & RBAC](./tenancy-and-rbac.md)** — the tenancy model, roles, and
  permissions, and how learner isolation is enforced.
- **[Admin guide](./admin-guide.md)** — platform / district / school admin
  consoles: provisioning wizard, subscriptions, seats, curriculum mappings,
  CSV import, emails, audit.
- **[Flows](./flows.md)** — parent subscription onboarding, learner PIN login,
  bidirectional invitations, curriculum auto-assignment + override.
- **[Operations](./operations.md)** — environment variables, email setup,
  seed data, QA checklist, deployment notes, and a troubleshooting runbook.

## The model in one paragraph

A **tenant** is an organization or family (`B2C_FAMILY`, `B2B_SCHOOL`,
`B2B_DISTRICT`, `B2B_NONPROFIT`, `B2B_FOUNDATION`). **Learners are federated
units** within a tenant — each has its own brain, curriculum, PIN credential,
and per-learner access grants — but are not themselves tenants. See
[ADR 0001](../adr/0001-learners-as-federated-units.md) for why. Users (parents,
teachers, admins) hold roles + memberships and reach learners through scoped
access, enforced server-side by RLS + per-learner grants.

## Surfaces

| Surface | App | Audience |
|---|---|---|
| Control plane | `apps/platform-admin` (`/platform/*`) | Platform operators |
| Customer app | `apps/web` (`/admin/district`, `/admin/school`, `/parent`, `/teacher`, `/learner`) | Org admins, parents, teachers, learners |
| Services | `services/*` (identity, billing, comms, admin, curriculum, family, …) | Backend |
