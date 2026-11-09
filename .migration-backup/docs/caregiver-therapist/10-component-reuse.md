# 10. Shared-component reuse strategy

## What is shared between parent and caregiver

| Asset                                | Owner            | Used by                                  |
| ------------------------------------ | ---------------- | ---------------------------------------- |
| `lib/api/*`                          | shared           | parent, caregiver, teacher, therapist    |
| `lib/api/wire/*`                     | shared           | all roles                                |
| `lib/api/wire/access.ts`             | new — shared     | parent (manage), caregiver/therapist     |
| `components/primitives/*`            | design system    | all roles                                |
| `components/states/*`                | design system    | all roles                                |
| `components/shell/RoleAppShell`      | shared           | parent, caregiver, teacher, therapist    |
| `components/parent/views/SessionsView` | parent only    | parent (caregiver gets a thin wrapper)   |
| `components/caregiver/CaregiverViews` | caregiver only | caregiver only — composes shared hooks   |

## What is intentionally NOT shared

- The home page header text + cheers grid is caregiver-specific
  ("send encouragement"), so it lives in `CaregiverHome.tsx`.
- The therapist context switcher has no parent equivalent.

## Avoiding duplication

- Caregiver views import the same `api.getMasteryMap` / `api.listSessions`
  helpers that the parent uses; they do not duplicate fetch logic.
- The invitation flow uses a single backend endpoint set
  (`/api/access/*`); the parent UI and the caregiver/therapist self-service
  Access screen consume the same wire client.
- The permission catalogue is defined ONCE in
  `packages/security/src/learner-permissions.ts`. The frontend reads it
  via `/api/access/catalogue` so the wire never drifts from the server.
