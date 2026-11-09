# 08. Web implementation plan

## Routes added or updated

```
apps/web/src/app
├── caregiver/
│   ├── layout.tsx              # wraps the area in CaregiverScopeProvider
│   ├── page.tsx                # home (unchanged)
│   ├── learners/page.tsx       # NEW — multi-learner switcher
│   ├── progress/page.tsx       # (updated to use shared view)
│   ├── assignments/page.tsx    # NEW
│   ├── goals/page.tsx          # NEW
│   ├── sessions/page.tsx       # NEW
│   ├── reports/page.tsx        # NEW
│   ├── notifications/page.tsx  # NEW
│   ├── messages/...            # unchanged
│   ├── calendar/...            # unchanged
│   ├── resources/...           # unchanged
│   ├── access/page.tsx         # NEW — view own invitations + grants
│   └── settings/...            # unchanged
├── therapist/
│   ├── layout.tsx              # wraps in TherapistScopeProvider
│   ├── caseload/page.tsx       # NEW
│   ├── notes/page.tsx          # NEW — gated by therapist.notes.write
│   ├── access/page.tsx         # NEW — own invitations + grants
│   └── ...
└── parent/
    └── team/page.tsx           # NEW — manage caregivers / therapists
```

## Component additions

```
apps/web/src/components
├── caregiver/
│   ├── CaregiverScope.tsx          # context provider + permission gate hook
│   ├── CaregiverAccessBanner.tsx
│   ├── LearnerSwitcher.tsx
│   ├── PermissionGuarded.tsx
│   └── CaregiverViews.tsx          # parity surfaces (progress, assignments, ...)
├── therapist/
│   ├── TherapistScope.tsx
│   └── TherapistContextSwitcher.tsx
└── parent/views/
    └── TeamView.tsx                # invite, manage, audit
```

## Reuse strategy

- Caregiver views consume the same `api.*` mock/wire layer as the parent
  views. They never duplicate parent fetch logic — they import the same
  helpers and pass the active learner id from `CaregiverScopeProvider`.
- Permission gating uses `useCaregiverGate(key)` from `CaregiverScope`, so
  every page renders one of: loading → permission denied panel → content.
  The denied panel is a single component (`PermissionGuarded`) so the
  states stay consistent.
- The therapist app uses an explicit context switcher to handle dual-
  context users. Switching context never widens permissions — the
  resolver is the source of truth.
- The parent team UI calls `getCatalogue()` once and caches it. Preset
  toggles seed the permission grid; "Customize permissions" reveals the
  per-key checkbox list.

## Accessibility

- Every banner has `role="alert"`/`role="status"`.
- Permission-denied panels have `role="status"` and the lock icon is
  hidden via `aria-hidden`.
- Context switcher buttons use `aria-pressed`.
- Modal dialogs trap focus and close on Esc (handled by the
  primitives/Modal pattern in the design system).

## States covered

For each page:
- loading (skeleton)
- empty
- error (with retry)
- expired-invitation
- revoked-access (banner + locked content)
- permission-denied (per-section)
- responsive (mobile breakpoints already handled by RoleAppShell)
