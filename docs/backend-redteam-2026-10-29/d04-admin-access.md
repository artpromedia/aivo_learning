# D04 — Admin access and operator workflows (frontend)

Base: `aae80ede113e3b68f5d6745e60b23bdcbab154b9`. Findings: BR07, BR08. Backend deps: B06, B07.
Frontend only (`apps/platform-admin`). No services/db/infra/contract edits. No new routes.

## Implemented

| Pack requirement | Status | Notes |
|---|---|---|
| 1 Authoritative assignable roles | Fail-closed | Local `ROLE_OPTIONS` deleted. `parseAssignableRoles` reads `assignableRoles` from `GET /api/admin/staff` only if present; absent today → "Create operator account" disabled with explanation. |
| 2 Honest onboarding wording | Done | Copy says a temporary password is emailed; "not an SSO invitation". Name is required (no longer derived from email). |
| 3 Directory | Partial | Shared `adaptOperator`; guessed `invited` status removed → `active`/`suspended` + `credentialPending` (`mustChangePassword`). Stat strip uses `readAccessDirectorySource` (provenance, no false zeros). Tabs removed (backend ignores them). Notice that the directory is incomplete and has no server search/filter/paging. |
| 4 Operator actions | Partial | Suspend / Reactivate / Reset credential with a required reason, step-up `role.change` (scope `role:change`) forwarded as `x-step-up-token`. No actions on own row. |
| 5 Delivery states | Partial | Success shows "Account saved" and "Credential email requested — delivery not confirmed". The words "sent" and "SSO invite" are not used. `tempPassword` is never shown. |
| 6 Uncertain outcome + recovery | Done (directory-based) | NETWORK/5xx → `uncertain`. Submit is blocked; "Check directory" looks up the email in the staff list (found → confirmed; not found → explicit "Submit again" with the same body). The record is kept in `sessionStorage` (`aivo.access.uncertainInvite`) and only restored for the same actor. No automatic retry. No idempotency header sent (the backend doesn't accept one). |
| 7 Capabilities follow session | Done | `canProvision` = `mayManage(access)` && `staff:provision`. A 403 or 401 on any read or mutation hides all mutation controls and shows a denied or signed-out banner. Pages render on the server for each request. |
| 8 Customer Care support workflow | Frontend done, backend-blocked | Assign to me / Unassign. Explicit Resolve and Close buttons that need a note and send `{status,resolution}` in one PATCH. Resolved/closed cases can be reopened. Uncertain comments keep their text and lock Comment until the activity reloads. Detail errors split into not-found, refused, signed-out and unavailable (with retry). No impersonation entry. admin-svc still returns 403 to CUSTOMER_CARE → shown as "refused", not as an outage. |
| 9 Security/Finance compliance reads | Backend-blocked | `readComplianceSource` already maps 403→`permission_limited` and other failures→`unavailable`. admin-svc `compliance.ts` still admits only PLATFORM_ADMIN/DISTRICT_ADMIN. Compliance pages are out of D04 scope. |
| 10 Step-up UX | Done (existing `useStepUp`/`StepUpDialog`) | Cancelling shows "nothing was changed" and Retry uses the same body. The retry reuses the exact closure. |

## Blocked — exact missing contracts

- **B07 identity-svc**: an assignable-role contract (proposed: `assignableRoles: string[]` on `GET /api/admin/staff` or a dedicated route). Covering every seat, including PLATFORM_ADMIN/FINANCE/CUSTOMER_CARE, which `MANAGED_PLATFORM_STAFF_ROLES` rejects or filters today. Server pagination, search and filtering. A canonical invitation/credential state (queued, provider accepted, delivery failed, expired, revoked, accepted). Today `sendPlatformStaffCredentials` failures are swallowed and still return 201. An idempotency key and receipt endpoint for `POST /api/admin/staff`. Expected-version on lifecycle routes. A staff role-change endpoint. Admin revocation of another operator's sessions. Resend/revoke invitation. Server-confirmed last-admin/self-lockout errors.
- **B06 admin-svc**: the support guard (`SUPPORT_ROLES = PLATFORM_ADMIN, SUPPORT`) must use effective permissions (`support:*`). It must admit CUSTOMER_CARE and refuse a narrowed or empty bag. The compliance guard must admit SECURITY (manage) and FINANCE (read).

## Routes / fields consumed

- `GET identity/api/admin/staff` → `staff[].{id,email,name,role,mustChangePassword,deactivatedAt,lastLoginAt}`, optional `assignableRoles`.
- `POST identity/api/admin/staff` `{email,name,role}` → `user.{id,email,role}`, `credentialDelivery` (`email`|`response`). `tempPassword` is ignored.
- `POST identity/api/admin/staff/:id/{deactivate,reactivate,reset-password}` `{reason}` + `x-step-up-token`.
- `GET/POST admin/api/admin-svc/support/tickets`, `GET/PATCH …/:id` `{status,priority,assigneeId,resolution}`, `POST …/:id/comments` `{body}`.
- `bffMutate` errors now carry `httpStatus`. `classifyMutation` → confirmed / step_up_required / session_expired / denied / rejected / uncertain.

## Changed screens

`/platform/access` (AccessClient, page) and `/platform/support` (SupportClient, page).

## Tests

- `lib/platform-api/__tests__/operator-access.test.ts`
- `app/platform/access/__tests__/access-workflows.test.tsx`
- `app/platform/support/__tests__/support-workflows.test.tsx`
- `lib/rbac/__tests__/operator-workflows-roles.test.ts` (all nine roles)
- `lib/__tests__/bff-step-up-marker.test.ts` (updated)

Run: `cd apps/platform-admin && pnpm run lint && pnpm run typecheck && pnpm run test`.
