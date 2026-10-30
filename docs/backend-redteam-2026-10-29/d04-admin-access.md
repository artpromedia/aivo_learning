# D04 — Admin access and operator workflows

Frontend: `apps/platform-admin`. The integrated identity and admin-service contracts are consumed as provided; this change does not add backend routes.

## Implemented

- The access page reads `GET identity/api/admin/staff/assignable-roles`. It validates the shared `{roles:[{role,policy,provisionable,description}]}` contract, offers only provisionable `credential_invite` roles, and explains privileged seats separately. Missing, malformed, denied, or unavailable role data fails closed; there are no role fixtures.
- The staff directory lists the identity service's returned platform accounts and consumes each row's `manageable` flag. Missing `manageable` fails closed. Server search, filters, and paging are not supported.
- Account creation requires name, email, and a server-listed role. `email_queued` is not represented as delivery confirmation; `email_failed` is shown as an alert with the server's reason and, when permitted by its response, a step-up-protected reset-password retry. Temporary passwords are never retained or displayed.
- NETWORK/5xx create outcomes remain uncertain: the submit is blocked until the operator checks the directory, and any resubmission reuses the saved body. The record is actor-bound in `sessionStorage`; the backend has no idempotency key or receipt.
- Suspend, Reactivate, and Reset credential require a reason and forward the step-up token. Row actions require `manageable`; self-actions remain unavailable. 401/403 outcomes hide mutation controls and update the authority banner.
- Support assignment, resolution-note gating, uncertain-comment handling, and error states are implemented. B06 is now resolved: the canonical `support.read` / `support.manage` permissions admit CUSTOMER_CARE and SUPPORT, and `compliance.read` grants SECURITY/FINANCE their appropriate compliance access.

## Remaining backend blockers

- Directory paging, search, and filtering.
- Provider-accepted/delivered and credential expired/revoked/accepted states; `email_queued` does not mean delivered.
- A hashed-token invitation flow.
- Idempotency key and durable operation receipt.
- Expected-version lifecycle mutations.
- Operator role-change endpoint.
- Session revocation on suspension and administrator-driven session revocation.

## Routes and fields consumed

- `GET identity/api/admin/staff` → `staff[].{id,tenantId,email,name,role,mustChangePassword,deactivatedAt,lastLoginAt,createdAt,active,manageable}`.
- `GET identity/api/admin/staff/assignable-roles` → `{roles:[{role,policy,provisionable,description}]}`.
- `POST identity/api/admin/staff` `{email,name,role}` → `user.{id,email,name,role}`, `credentialDelivery` (`email_queued` | `email_failed`) and failure metadata (`credentialDeliveryReason`, `credentialDeliveryRetryable`, `credentialDeliveryRetryAction`). Non-production `tempPassword` is ignored.
- Staff deactivate/reactivate/reset-password use `{reason}` and `x-step-up-token`; reset-password delivery metadata uses the same `email_queued` / `email_failed` shape.
- Support ticket list/create/detail/patch/comment routes use the existing admin-svc contract; resolved/closed updates include `{status,resolution}`.

## Tests

- `lib/platform-api/__tests__/operator-access.test.ts`
- `lib/platform-api/__tests__/operator-access-server.test.ts`
- `app/platform/access/__tests__/access-workflows.test.tsx`
- `lib/rbac/__tests__/operator-workflows-roles.test.ts`
- Support workflow and BFF step-up marker tests

Run: `cd apps/platform-admin && pnpm run lint && pnpm run typecheck && pnpm run test`.
