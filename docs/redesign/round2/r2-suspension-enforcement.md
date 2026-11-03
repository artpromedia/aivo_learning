# Round 2 — tenant suspension enforced at every session door

Follow-up to `r-learner-release.md` §6 ("A district suspension does not cut off a released family") and product decision 2 in `backend-decisions-2026-11-02.md`.

## 1. The gap

Platform suspend sets `tenants.status = 'suspended'`. Before this change, identity-svc checked it at only four places:

- the Clerk exchange;
- the final mint after an MFA factor;
- step-up context;
- workspace switch.

Password login without MFA, refresh, learner PIN login, Google, SAML, OIDC, invite acceptance, the OIDC provider and impersonation never looked. A suspended tenant's users could keep signing in, and a session issued before the suspension renewed for up to 30 days.

The four doors that did check also answered differently:

| Door | Refusal before |
|---|---|
| Clerk exchange | `{ error: "tenant_suspended", ref }` |
| MFA final mint | `{ error: "Workspace is not active" }` (audit reason `tenant_inactive`) |
| Workspace switch | `{ error: "Workspace is not active" }` |
| Step-up context | internal reason `tenant-not-active` |

## 2. The shared decision

`services/identity-svc/src/lib/released-family.ts:144` `decideTenantSessionAccess(db, subject, { actingTenantId?, lock? })`. It sits beside the existing `releasedFamilyExemption` (`:59`) and uses it. Every door below calls this function and nothing else.

Here `subject` is the account (`id`, `role`, home `tenantId`), and `actingTenantId` is the tenant the session will act in. It defaults to the home tenant.

| Situation | Answer |
|---|---|
| No acting tenant | allowed (`no_tenant`) |
| Platform role acting in its own home tenant | allowed (`platform_staff`) |
| Acting tenant `active`, or a legacy `NULL` status | allowed (`active`) |
| Acting tenant `suspended`, acting in the home tenant, and `releasedFamilyExemption` holds | allowed (`released_family`) |
| Anything else: `suspended`, any other non-active status, a vanished tenant row | refused: 403, `code: "tenant_suspended"`, plus `tenantStatus` (for logs and audit only) |

The exemption is unchanged. It covers exactly two cases, both in the home tenant:

- a parent whose every child there is released;
- a released learner's own account.

It never applies:

- in a membership tenant reached by workspace switch;
- to an account that does not exist yet (`id: null`: SAML/OIDC just-in-time provisioning, a new invitee, an LMS launch).

Platform staff are exempt only in their own home tenant. A platform role acting in a customer tenant is gated like anyone else. This includes switching into the tenant and impersonating one of its users.

### The typed error (unified)

Every door sends **403 `{ "error": "tenant_suspended" }`** (`tenantSessionRefusalBody()`, `:183`). The two door-specific envelopes keep their extra field:

- the Clerk doors add `ref`, through their existing `refuse()` helper;
- `/api/auth/internal/learner-pin-login` keeps `ok: false`.

**Why this code.** The Clerk exchange code was kept because web (`clerk-exchange-client.ts`), mobile (`clerkExchange.ts`) and the e2e traceability matrix already map `tenant_suspended` to the "suspended" lifecycle card. Nothing outside identity-svc read "Workspace is not active".

**Other non-active states.** Legacy enum labels (`provisioning`, `pending_delete`, `deleted`, `cancelled`, from migration 0230) and a vanished tenant row answer the same code. They are not exempt. No code path writes those statuses today.

**Response shapes for active tenants are unchanged.** The tests assert the exact login and refresh body keys.

### One real server-produced denial

`POST /api/auth/login`, correct password, enrolled parent in a suspended district. Captured by `r2-suspension-enforcement.test.ts` with `R2_SUSPENSION_FIXTURE_DIR` set:

```json
{
  "status": 403,
  "contentType": "application/json; charset=utf-8",
  "body": { "error": "tenant_suspended" }
}
```

The internal PIN door returns `{ "ok": false, "error": "tenant_suspended" }`. The Clerk doors return `{ "error": "tenant_suspended", "ref": "…" }`.

## 3. Every door checked

Line numbers are in `services/identity-svc/src/` at the commit that adds this file.

### Gated (the shared decision runs before anything is minted)

**`routes/auth.ts`**

- **`POST /api/auth/login`** (route `:1006`, gate `:1068`).
  - Before: no check. Without MFA a session was minted. With MFA the challenge was sent, and only the final mint refused.
  - After: refused after the password is verified, before any MFA challenge, Clerk hint or session. A wrong password stays a plain 401.
- **`POST /api/auth/district-login`** (`:1510`, gate `:1607`).
  - Before: no check.
  - After: refused before MFA. Audited as `ADMIN_LOGIN_FAILURE` with reason `tenant_suspended`.
- **MFA final mint** (`finalizeVerifiedMfaMint` `:4420`, gate `:4525`). It serves `POST /api/auth/verify-mfa` (`:4967`), `POST /api/auth/admin/verify-mfa` (`:4977`) and both WebAuthn login-verify doors (`:6144` and the admin twin).
  - Before: an inline check that answered "Workspace is not active".
  - After: the shared decision on the locked user row, answering `tenant_suspended`. It still catches a suspension that lands between factor verification and the mint.
- **`POST /api/auth/google`** (`:1724`, gates `:1787` by Google id and `:1810` by email).
  - Before: no check.
  - After: refused before the Google id is linked onto the account. A brand-new Google user gets a fresh active B2C tenant, so it is not gated.
- **`POST /api/auth/pin-login`** (`:1946`, gate `:1977`).
  - Before: no check.
  - After: the learner's tenant is gated. A released learner signs in.
- **`POST /api/auth/internal/learner-pin-login`** (`:2066`, gate `:2104`). The web BFF mints its own session from this answer, so it is a session door.
  - Before: no check.
  - After: 403 `{ ok:false, error:"tenant_suspended" }`.
- **`POST /api/auth/refresh`** (`:2208`, gate `:2264`).
  - Before: no check. A pre-suspension session renewed for 30 days.
  - After: refused, so no token is minted. The `sessions` row is **kept** because suspension is reversible, and the same refresh token works again after reactivation (tested). A learner session is gated on the learner's tenant.
- **`POST /api/auth/accept-invite`** (`:2948`, gate `:3240`).
  - Before: no check. Acceptance auto-signs-in.
  - After: refused before the invite is claimed or the account written. The invite stays redeemable after reactivation. The platform-operator activation and reset branches run earlier and mint no customer session, so they are unchanged.
- **`POST /api/auth/join-organization`** (`:3638`, gate `:3691`).
  - Before: no check.
  - After: refused before the account is re-homed into the inviting tenant.
- **`POST /api/auth/switch-workspace`** (`:4004`, gate `:4077`).
  - Before: any non-active target answered "Workspace is not active".
  - After: `tenant_suspended`. Switching **home** now gets the same answer as every other door, so a released family can switch back home. Before, the released family was refused here and only here.

**`routes/clerk-exchange.ts`**

- **`POST /api/auth/clerk/exchange`** (`:285`, gate `:386`).
  - Before: `tenantGate` blocked `suspended` only, and the exemption was applied by faking the status.
  - After: the shared decision runs first. `tenantGate` keeps only the legacy-only check. Other non-active statuses are now refused too.
- **`POST /api/auth/clerk/accept-invite`** (`:460`, gate `:556`).
  - Before: no check.
  - After: refused, with `ref`, before the invitation is claimed or an account is moved or created. The subject is the linked account if there is one.

**SSO and the OIDC provider**

- **SAML ACS `POST /api/sso/saml/:slug/acs`** (`routes/sso.ts:200`, gate `:286`).
  - Before: no check.
  - After: refused before just-in-time provisioning or a session. The deactivated and platform-role refusals keep precedence.
- **OIDC RP callback `GET /api/sso/oidc/:slug/callback`** (`routes/oidc-rp.ts:153`, gate `:256`).
  - Before: no check.
  - After: same as SAML.
- **OIDC provider `POST /oidc/token`** (`routes/oidc-provider.ts:159`; code grant `:182`, refresh grant `:245`).
  - Before: no check.
  - After: no id, access or refresh token for a suspended tenant's user. A refresh grant issued before the suspension is not renewed (kept, and it works again after reactivation).

**Impersonation**

- **`POST /api/admin/impersonate`** (legacy, `routes/admin.ts:778`, gate `:820`).
  - Before: no check.
  - After: no token that acts as a suspended tenant's user. A released family is still allowed.
- **`POST /api/impersonation/start`** (durable, `routes/impersonation.ts:176`, gate `:275`).
  - Before: no check.
  - After: a new optional dep, `resolveTenantAccess`. The production wiring (`lib/impersonation-wiring.ts:79`) answers with the shared decision and fails closed on a database error. It runs after RBAC and consent, so an unauthorized actor learns nothing about the tenant. The refusal is audited as `auth.impersonation.refused`.

**Service paths**

- **`POST /internal/lms/link-user`** (`routes/internal-lms.ts:338`, gate `:358`). integration-svc mints the LTI launch session only after a successful link. Its JIT client (`integration-svc/src/lti/jit.ts`) relays a 403 machine code, so the launch answers 403 `tenant_suspended`.
  - Before: no check.
  - After: refused before any lookup or write. An unknown tenant keeps its existing 404 `tenant_not_found`.
- **Step-up context** (`services/step-up.ts:110`, gate `:150`). It serves step-up initiate, verify and verify-internal.
  - Before: an inline check plus the exemption.
  - After: the shared decision. The internal reason `tenant-not-active` is unchanged, and so is the `lock` behaviour.

### Checked, not gated (no customer session is minted)

**Platform and self-serve doors**

- `POST /api/auth/register` (`auth.ts:860`) creates a fresh, active tenant.
- `POST /api/auth/admin-login` (`:1187`) and `POST /api/auth/admin-sso-exchange` (`:1377`) admit platform roles only. They are not tenant members, and the decision would answer `platform_staff`.
- `POST /api/admin/impersonate/end` (`admin.ts:900`) returns the platform operator's own token.

**Routes that mint nothing**

- `PUT /api/auth/session/heartbeat` (`:2370`).
- `POST /api/auth/reset-password` (`:2500`), `PUT /api/auth/password` (`:3815`), email verification.
- MFA resend and enrolment routes. The TOTP `enrollToken` is an enrolment token, not a session.
- `/api/auth/clerk/review`.
- `GET /oidc/authorize` (`oidc-provider.ts:111`) issues only a code, and the code is refused at `/oidc/token`.
- `GET /oidc/userinfo` (`:279`) reads an existing opaque token. Those tokens live 1 hour, like any token issued before the suspension.

**Test-only**

- `routes/test-helpers.ts` mints only under `IDENTITY_TEST_MODE`.

## 4. Tests

New file: `services/identity-svc/tests/r2-suspension-enforcement.test.ts`, 14 tests. Each door test covers three cases: suspended is refused with the exact body and nothing minted, the released family is exempt, and an active tenant is unaffected. The door tests are:

- password login, including the unchanged active body keys and a wrong password staying 401;
- district login with TOTP, refused before the challenge and audited;
- refresh of a pre-suspension session: refused, row kept, renews after reactivation; the released family keeps refreshing;
- public PIN, plus the refresh of a pre-suspension learner session;
- internal PIN;
- workspace switch;
- password invite acceptance (not claimed, no account created);
- join-organization (not moved);
- Google (the Google id is not linked);
- OIDC provider, code and refresh grants;
- legacy impersonation;
- durable impersonation through the real database resolvers;
- LMS link-user.

A decision table test covers:

- every non-active status answering one code;
- `NULL` treated as active;
- the shape with no account yet (`id: null`), as used by SAML/OIDC just-in-time provisioning;
- the exemption not following the user into another tenant;
- a platform role refused in a customer tenant;
- platform staff allowed in a suspended home tenant.

Updated:

- `clerk-exchange.test.ts`: a new test for Clerk accept-invite under suspension (403 + `ref`, nothing claimed or created, accepts after reactivation).
- `mfa-mint-boundary.test.ts`: the two assertions now expect `tenant_suspended`. The enrolled family is now refused at the password step with no MFA challenge.
- `r-learner-release.test.ts` (step-up context) passes unchanged.

Results:

- **Full identity-svc suite** (`tsx --test tests/*.test.ts` against a freshly dropped and migrated `aivo_r3_auth`): **857 tests, 857 pass, 0 fail, 0 skipped**.
- **`__tests__/`** (OIDC provider smoke, SCIM): 6 pass, 0 fail.
- **Typecheck:** `tsc --noEmit -p services/identity-svc/tsconfig.json` is clean.

One first-pass failure was caused by this change and fixed. `ix04-lms-link-user`'s unknown tenant briefly answered 403 instead of its 404.

SAML ACS and the OIDC RP callback have **no end-to-end test**: they need a signed SAML assertion or a live JWKS fetch. Both call the same function with the existing-user and no-account (`id: null`) shapes, and the decision test covers both shapes.

## 5. What was left, and why

**Already-issued tokens.**

- Access tokens issued before the suspension stay valid until they expire: 15 minutes for adults, 2 hours for learners, and the Clerk TTL.
- OIDC provider opaque access tokens stay valid for 1 hour.
- No other service checks tenant status per request.

This is unchanged. The fix stops minting and renewal.

**Machine credentials** were documented and left:

- **SCIM bearer tokens** (`routes/scim.ts:237`) keep working for a suspended tenant. They create and modify accounts but mint no session, and any account they create cannot sign in while the tenant is suspended. Blocking SCIM would also block the IdP from **deprovisioning** users during a suspension, which is worse.
- **`api_keys`** (admin-svc CRUD) have no verifier anywhere in the services, so nothing authenticates with them today.
- **Focus device credentials** (`apps/web/src/server/services/devices`) live in the web app, not identity-svc. They were not examined beyond locating them.

**Residual writes before the refusal (no session results):**

- The Clerk exchange's resolution step (invitation, bootstrap) can write before the tenant gate runs. This ordering was already there.
- On an LTI learner launch, tenant-svc `course-link` runs before identity's `link-user` refuses.

**Client follow-ups (not in scope):**

- Web password and district login map a 403 `tenant_suspended` to the generic `login_failed`.
- The web BFF maps the internal PIN refusal to `invalid` (shown as a wrong PIN). No session is minted in either case, but neither shows a suspended card.
- Mobile treats a 403 refresh as terminal and signs out. The server keeps the row, so the user signs in again after reactivation.

**Unrelated findings, not fixed:**

- **`GET /oidc/authorize` authenticates the caller with a plain, client-settable `aivo_user_id` cookie.** It also has no registered-client or `redirect_uri` allowlist. This lets anyone obtain an id_token for any user id. It needs its own fix.
- `POST /api/auth/google` does not check `users.deactivatedAt`.
- The OIDC RP callback has no stored-platform-role refusal, unlike SAML.

No migration was needed.
