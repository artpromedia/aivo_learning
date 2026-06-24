# 14. End-to-end test plan

The test matrix below is enforced via three layers:

- **Unit** — `packages/security/tests/learner-permissions.test.ts`,
  `services/family-svc/test/policy-resolver.test.ts`.
- **Integration** — `services/family-svc/test/access-grants.int.test.ts`
  (planned; runs against PGlite with RLS enabled).
- **End-to-end** — `e2e/tests/access-grants.spec.ts` (planned; Playwright
  drives the parent invite UI, the caregiver accept flow, and verifies
  back-end isolation).

## Functional matrix

| # | Property                                                                                  | Layer    |
| - | ----------------------------------------------------------------------------------------- | -------- |
| 1 | Caregiver can access an invited learner                                                   | E2E      |
| 2 | Caregiver cannot access a sibling without a separate grant                                | Int+E2E  |
| 3 | Parent can change caregiver permissions; effect is immediate                              | E2E      |
| 4 | Permission removal denies the next API call (no cached bypass)                            | Int      |
| 5 | Revoked caregiver cannot retrieve cached or direct-linked learner data                    | Int+E2E  |
| 6 | District therapist can access caseload-assigned learners                                  | Int      |
| 7 | District therapist cannot access learners outside their caseload                          | Int      |
| 8 | Parent-invited therapist can access only the invited learner                              | Int+E2E  |
| 9 | Parent-invited therapist cannot browse district data                                      | Int      |
| 10 | Dual-context therapist receives correct permissions per learner                          | Unit+Int |
| 11 | A user can hold multiple roles without duplicate accounts                                | Int      |
| 12 | Expired invitations cannot be accepted (410)                                             | Int      |
| 13 | Cancelled invitations cannot be accepted (409 + invalid token)                           | Int      |
| 14 | Reused invitation tokens are rejected (400 `policy.denied_invalid_token`)                | Int      |
| 15 | Unauthorized exports and file downloads return 403                                       | Int      |
| 16 | Backend enforcement remains effective when the frontend guard is bypassed                | Int      |
| 17 | Revocation affects API, mobile, messaging, notifications, files, real-time channels      | Int+E2E  |
| 18 | Tenant and school isolation hold (cross-tenant requests return 403)                      | Int      |
| 19 | The catalogue rejects unknown permission keys                                            | Unit     |
| 20 | Sensitivity gate denies when the grant doesn't carry the matching category               | Unit+Int |
| 21 | District-only permissions cannot be granted to parent-invited therapists                 | Unit     |
| 22 | Caregiver presets never include billing, identity, delegation, or deletion permissions   | Unit     |

## Negative tests

- IDOR on `/api/access/grants/:id/*` (use another tenant's grant id ⇒ 404 via RLS).
- Privilege escalation by replaying an old token after revoke ⇒ 400.
- Cross-tenant access attempt with a forged `x-aivo-context` header ⇒ 403 (the header is a hint; resolver re-checks memberships).
- Grant tampering — manual PATCH with a permission key not valid for the relationship ⇒ 400.
- Stale-authorization cache — a SUSPENDED grant continues to deny after a 30-second cache window expires.
- Unauthorized invitation acceptance by a different account ⇒ 403.

## Running the suites

- Unit/integration: `pnpm --filter @aivo/security test`,
  `pnpm --filter @aivo/family-svc test`.
- Playwright e2e: `pnpm --filter e2e test access-grants.spec.ts`.
