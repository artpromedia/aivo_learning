# Gate B Proposal 11 — Security Registers, DevOps Writes, Cloudflare Identity, Okta Removal, Live Sessions, and Super Seat Process (D18: OPS-4, OPS-5, OPS-7, OPS-9, OPS-13, OPS-14)

**Status:** Gate B proposal (no product code, no migration applied).
**Phase 0 / adopted-choice baseline already pushed:**
- T10 (`c3465596d`): legacy deactivate revokes live `sessions`.
- T11 (`18884e195`) & Choice 8 (`28241d9ed`): `status-page-svc` accepts incident writes from `DEVOPS` + `PLATFORM_ADMIN`, audited with `actorUserId`.
- OPS-13 (`cbc73c648`): verified `x-aivo-cf-access-email` bound to `PlatformSession` at sign-in, mismatch refused with `403 CF_ACCESS_EMAIL_MISMATCH`, both emails audited.

## 1. Confirmed `/api/staff/v1/**` compatibility with password sessions
Verified in `services/identity-svc/src/routes/workforce.ts:40-65`:
- **0 of the `/api/staff/v1/**` routes work with the password session today.**
- Every route registered via `route(...)` in `workforce.ts`, `workforce-sessions.ts`, `workforce-support.ts`, and `workforce-suspensions.ts` requires:
  1. `verifiedWorkforceBearer(req.headers.authorization)` (`workforce.v1` token minted only by `exchangeWorkforceSso`), rejecting password-session JWTs with `401 workforce_bearer_required`;
  2. `SELECT workforce_context(staffId, sessionId)` requiring a `workforce_sessions` row where `sessions.provider = 'workforce-sso'`.
- **Migration path:** Before retiring `/api/staff/v1/**` or removing `exchangeWorkforceSso`, either (a) accept verified password-session platform JWTs on the kept `/api/staff/v1/support/**` and `/api/staff/v1/reviews/**` routes by resolving staff context from `users` + `sessions` (no `provider = 'workforce-sso'` gate), or (b) expose those operations on `/api/admin/staff/**` / `admin-svc` routes directly. Recommended: **(a) for B10g support-consent routes, and retire the rest once moved to `PlatformShell`**.

## 2. Okta removal & WebAuthn step-up replacement (Choice 2, `one-console-plan.md` §10)
- **Remove:**
  - `apps/platform-admin/src/app/api/auth/sso/start/route.ts` and `callback/route.ts`;
  - `exchangeWorkforceSso` in `apps/platform-admin/src/lib/auth/identity.ts` and `services/identity-svc/src/routes/auth.ts`;
  - `PLATFORM_SSO_*` env/config keys and the "Sign in with SSO" button on `/login`;
  - Okta OIDC action-verification step-up (`workforce-action-oidc.ts`), replaced by the console's own WebAuthn / passkey step-up (`POST /api/auth/step-up` using `identity-svc` WebAuthn verification, requiring passkey/security-key assurance `aal3` for privileged actions per Choice 2).
- **Keep & enforce:** Cloudflare Access outer gate (`middleware.ts`) backed by company directory (OTP email codes off, MFA required, <= 8h session) + OPS-13 email binding.

## 3. BFF live-session check (T10 / OPS-5)
- **Why Gate B:** `identity-svc` has no lightweight internal session-validity endpoint today (`GET /api/auth/sessions` does not check `users.deactivated_at` or `users.role`).
- **Smallest option:** Add `POST /api/auth/internal/staff-session-check` (`x-service-token` authenticated, `{ userId, sid, role }` -> `{ active: boolean, reason?: 'suspended' | 'role_changed' | 'session_revoked' }`) backed by one PK lookup on `users` + `sessions`.
- **BFF bound:** `platform-admin` BFF caches positive verdicts in-memory for **at most 15 seconds** (fail-closed on 5xx/timeout), guaranteeing any suspended or role-changed staff session is refused within **<= 15 seconds**.

## 4. Super Admin seat script & break-glass alert (Choice 3, `super-seat-process.md`)
- **No UI grants a super admin seat.**
- **Script (`scripts/ops/grant-super-seat.mjs` & `revoke-super-seat.mjs`):**
  - Reads an access request record (`super_seat_requests` table) with two distinct `approver_id`s from currently active `PLATFORM_ADMIN` rows, neither equal to `grantee_id`, both approved within **7 days**.
  - Runs in ONE Postgres transaction: verifies both approvals -> updates `users.role = 'PLATFORM_ADMIN'` -> writes both approvers, grantee, reason, and timestamp to `audit_events` + `admin_audit_log`. If the audit write fails, the entire grant rolls back. Prints the audit entry ID.
  - Hermetic tests: 1 approval refused; same approver twice refused; grantee as approver refused; approval > 7 days refused; audit-write failure rolls back role update.
- **Break-glass account alert:** Designated `is_break_glass = true` sealed account triggers an immediate high-priority alert (PagerDuty/Ops webhook + owner & Security email via `comms-svc`) on any sign-in attempt, recorded in `audit_events`.
- **Quarterly review read:** `GET /api/admin/staff/super-seats` (`SECURITY`, `PLATFORM_ADMIN`) returning seat holder, grant date, both approver IDs, and `last_login_at` (highlighting seats unused > 90 days).

## 5. Security register writes & DevOps incident/status writes (OPS-7, OPS-9)
- Wire `POST`/`PATCH` for control, risk, vendor, and vulnerability registers on `admin-svc` (`security.manage` + step-up on control sign-off) with atomic `admin_audit_log` writes.
- Lead adds the `DEVOPS` console/BFF grant for `status-page-svc` incident writes (backend already ready in `28241d9ed`).

## 6. Refusal tests
- Unverified/mismatched `x-aivo-cf-access-email` -> `403`.
- Suspended/role-changed staff token on BFF -> `401 AUTHORITY_REVOKED` within 15s.
- Super seat script with <2 distinct active super approvers or expired approval -> non-zero exit + 0 DB writes.
- Non-`SECURITY` role writing security registers -> `403`.
