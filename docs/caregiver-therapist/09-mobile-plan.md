# 09. Mobile implementation plan

The mobile app shares the web data layer at `@/lib/api/...`, so the new
access-grant endpoints are reachable today via `apps/mobile/src/access.ts`,
which re-exports the wire client.

## Screens added or updated

```
apps/mobile/src/screens
├── AcceptInvite.tsx     # to be updated to call acceptInvitation()/declineInvitation()
├── AccessHub.tsx        # NEW — invitations + grants list (parity with /caregiver/access and /therapist/access)
├── CaregiverHome.tsx    # uses real learners list and effective permissions
└── ...
```

## Permission-aware navigation (mobile)

Mobile navigation reads `getEffectivePermissions(learnerId)` once per
learner switch and stores the result on `AppContext`. The bottom-tab nav
removes the "Messages" and "Reports" tabs when the caregiver's grant
doesn't include the respective permission key.

## Auth

The web app's BFF accepts a Bearer token from cookieless clients (see
`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:43`). The mobile shell
already installs the token via `setAuthHeaderProvider`, so the access
endpoints reach the backend without any new wiring.

## States covered

- loading
- empty
- error (with retry)
- offline (cached snapshot from the previous successful fetch)
- expired-invitation
- revoked-access (full-screen banner on the area's root screen)
- permission-denied per surface
