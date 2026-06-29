# Enterprise admin, provisioning & tenancy

Operator and engineer documentation for the enterprise SaaS surface: tenancy,
RBAC, provisioning, subscriptions, invitations, curriculum-by-location, email,
and seat enforcement.

## Contents

- **[Tenancy & RBAC](./tenancy-and-rbac.md)** — the tenancy model, roles, and
  permissions, and how learner isolation is enforced.
- **[Admin guide](./admin-guide.md)** — platform / district / school / teacher
  consoles: provisioning wizard, subscriptions, seats, curriculum mappings,
  CSV import, emails, audit.
- **[Staff & collaborator invitations](./staff-invites.md)** — who invites whom,
  the two invite systems (password-based identity vs family-svc collaboration),
  acceptance, and the invitation lifecycle.
- **[Flows](./flows.md)** — parent subscription onboarding, learner PIN login,
  bidirectional invitations, school/NGO learner provisioning + guardian
  onboarding, curriculum auto-assignment + override.
- **[Operations](./operations.md)** — environment variables, email setup,
  seed data, QA checklist, deployment notes, and a troubleshooting runbook.

Architecture decisions: [ADR 0001 — learners as federated units](../adr/0001-learners-as-federated-units.md),
[ADR 0002 — invitation & provisioning model](../adr/0002-invitation-and-provisioning-model.md).
Caregiver/therapist RBAC + authorization detail: [`docs/caregiver-therapist/`](../caregiver-therapist/00-overview.md).

> Section markers (§N) throughout these docs reference the external enterprise
> product specification (the numbered requirements doc), not a file in this repo.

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
