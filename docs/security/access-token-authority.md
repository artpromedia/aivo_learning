# Per-request access-token authority (R7)

Access tokens are RS256 JWTs that live for 15 minutes (2 hours for a learner).
A valid signature proves only what was true when the token was minted. Since
R7, identity-svc, admin-svc and billing-svc re-read the identity store on every
access-token verification, so a session deletion, a deactivation, a role
change, a tenant move or a membership revocation refuses the bearer on its
next request in those three services, not at its expiry.

## Mechanism

- `@aivo/security` `verifyJWT` awaits an installed check after the signature,
  issuer, impersonation-shape and token-family checks
  (`installAccessTokenAuthority`). Exchange verifications
  (`tokenUse: "exchange"`: step-up grants, MFA challenges, WebAuthn, OIDC
  transaction tokens) never consult it.
- `@aivo/db` `installPlatformAuthority(db)` installs
  `checkAccessTokenAuthority`. identity-svc (`buildApp`), admin-svc
  (`buildApp`) and billing-svc (`buildApp`) call it at boot.
- A refused token throws `AccessTokenRevoked` (with a machine `reason`);
  every bearer validator already maps a `verifyJWT` throw to 401.
- `GET /api/auth/platform/session` (identity-svc) is a bearer liveness probe
  for platform staff: 200 `{active:true}`, 401 `session_required` /
  `session_revoked`, 403 `platform_role_required`, 503
  `authority_unavailable`. No claims and no refusal reason are returned.

## Token shapes

| Shape | Minted by | Decision |
| --- | --- | --- |
| Native session: `sid` is a `sessions` row id (uuid) | password / MFA login, platform admin-login, SAML / OIDC SSO, OIDC RP, learner PIN login, refresh, platform admin SSO exchange, workspace switch (keeps the login sid), web and platform-admin BFF stand-ins (copy the sid), e2e test helpers | live, unexpired `sessions` row owned by `sub`, plus the account check |
| Clerk session: `sid` is `clerk:<id>` | Clerk exchange and Clerk invite acceptance (customer roles only) | account check; Clerk owns the session's liveness; platform roles refused |
| Session-less user token: uuid `sub`, no `sid` | legacy `/api/admin/impersonate`, pre-round-9 tokens, fixtures | account check; customer roles only. A legacy impersonation token (`impersonatedBy`) also requires the operator to be active and still hold a platform role and, when it carries `impersonatorSid`, that operator login session to be live; malformed attribution is refused |
| Support access / View-As: `imp === true` | `/api/impersonation/start` | pass-through: its own durable validator (`verifySupportRead` in production) and the `imp_exp`/`act`/`imp_sid` shape check; platform roles refused |
| Service token: `sub` is not a uuid | `integration-svc` Ed-Fi export reader (`system:integration-svc:…`, DISTRICT_ADMIN, read by iep-svc) | pass-through (no user session exists); platform roles refused |
| Anything else (platform role without a uuid `sid`, an unknown `sid` format) | none on main | refused |

Account check: the user exists and is not deactivated; for a home-tenant or
platform token `users.role` and `users.tenant_id` equal the claims (a legacy
learner user with a NULL `tenant_id` resolves through the learner row the
token names, or, for a learner token with no `learnerId` claim such as the
web BFF stand-in for a PIN session, through its learner row in the claimed
tenant); for a switched-workspace token an `active`
`tenant_memberships` row for `(sub, tenantId)` carries the claimed role.
`availableRoles` is narrowed in place to the claimed role plus the user's
current `user_roles` rows in the token's tenant on the same plane (staff vs
customer). It never gains a role.

## Cost and failure mode

- One round trip per authenticated request in the three services: a single
  `SELECT` on `users` by primary key with correlated sub-selects on
  `sessions` (primary key), `tenant_memberships`
  (`uq_tenant_memberships_user_tenant`), `user_roles` (`user_roles_user_idx`)
  and, for learner tokens only, `learners` (primary key); for a legacy
  impersonation token only, the operator's `users` row (primary key) and
  `sessions` row (primary key). Sub-selects that a
  token does not need are not issued. Pass-through shapes make no query.
- No cache: the source specifies none, and a cache would reintroduce the
  window this closes.
- Fail closed: if the store cannot answer, user tokens are refused
  (`AccessTokenAuthorityUnavailable`, no query text in the message);
  pass-through shapes are unaffected.

## Coverage limits

- Only identity-svc, admin-svc and billing-svc install the check. Every other
  service still honors a revoked bearer until it expires (up to 15 minutes, 2
  hours for a learner).
- Tenant suspension is not part of this check; suspension stays with the
  session doors and the per-service tenant gates.
- Clerk-side session revocation is not visible here; the AIVO account check
  (deactivation, role, tenant, membership) still applies to Clerk tokens.
- Web BFF stand-in tokens (`apps/web/src/lib/services/auth.ts`) take the
  role claim of the identity-issued token the session holds when it maps to
  the session's web role, else the web role in upper case. A sponsor admin
  (`NONPROFIT_ADMIN` / `FOUNDATION_ADMIN`, `district_admin` in the web
  session) therefore keeps its canonical role and is not refused; a session
  with no stored identity token falls back to `DISTRICT_ADMIN` and is
  refused by the three services until the user signs in again.

Tests: `packages/security/tests/access-token-authority.test.ts`,
`services/identity-svc/tests/access-token-authority.test.ts`,
`services/admin-svc/tests/access-token-authority.test.ts`,
`services/billing-svc/tests/access-token-authority.test.ts`.
