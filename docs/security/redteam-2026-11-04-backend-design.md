# Red team 4 November 2026: backend fixes (SEC-1 to SEC-4)

Branch: `claude/serene-ptolemy-02srkv`, started from `main` at `0ff7b197`
(one commit after `4f4b4785`, the SHA the review was written against; the
extra commit only warms e2e surfaces).

This note is the Gate A design for the four backend prompts. FIX-1 and FIX-2
are Devin's and are not touched here. Each section says what changes, how it
rolls out without breaking current sessions or services, and what is left
for a later slice. Operator steps (secret rotation, Cloudflare Access,
moderator inbox) are written down, never performed.

## SEC-1: sessions, impersonation, admin console

**Impersonation (S1).**
- The BFF never mints a token for a session that carries `impersonator`.
  `mintServiceToken` refuses such a session, and also refuses any session
  whose stored token carries `imp`, so a re-mint can never produce a token
  without the impersonation claims.
- The identity-svc impersonation token already expires at `imp_exp`, so no
  path needs a fresh impersonation token. When it expires, `resolveSession()`
  (behind both `getSession()` and `getActor()`) ends the impersonation:
  it revokes the impersonation session id, restores the admin's own session
  and writes an `impersonate.expired` audit row. The BFF answers the
  in-flight request with `401 IMPERSONATION_EXPIRED`, and `getActor()`
  returns no actor for it, instead of running it as anyone.
- The session cookie written at impersonation start gets `maxAge =
  imp_exp - now`, and the sealed session carries `exp` = `imp_exp`, so the
  cookie cannot outlive the grant even if the restore path never runs.
  The admin's own session waits in a separate restore cookie
  (`aivo_impersonator`) that keeps the admin's session id and absolute
  expiry, so restoring never extends the admin's login.
- Read-only for the whole session: middleware refuses every non-safe
  method while the session is impersonating, except stop and sign-out. This
  covers the BFF, the web's own API routes and server actions in one place.
  `getActor()` also marks the actor as impersonated so route code can check.

**Session lifetime and revocation (S6).**
- The sealed session gains `sid` (random), `iat`, an absolute expiry and
  an idle timeout tracked by a `lst` stamp refreshed at most every 5
  minutes. Staff and admin roles: 12 hours absolute, 2 hours idle. Family
  and learner roles: 7 days absolute (the old cookie lifetime), 3 days idle.
  `AIVO_STAFF_SESSION_*_TTL_SECONDS` and `AIVO_SESSION_*_TTL_SECONDS` can
  only shorten these.
- Revocation: a store keyed by session id and by user (`revoked_before`
  watermark). Redis when `REDIS_URL` is set, memory otherwise, fail closed
  in production when Redis is configured but unreachable. `getSession()`
  checks it on every read.
- identity-svc already revokes its own sessions on deactivation, role
  change and password reset. The web calls the new
  `revokeUserSessions(userId)` from its sign-out path and exposes an
  internal endpoint (`POST /api/internal/sessions/revoke`, internal token)
  that identity-svc calls on those three events.
- Cookies sealed before this change have no `sid`. They are accepted only
  while their own `iat` is within the role's absolute limit and are
  upgraded in place on first use. Family sessions therefore survive the
  deploy; staff sessions older than 12 hours sign in again.
- Clerk sessions keep their own re-verification; they get the same
  `sid`, expiry and revocation checks on top.

**Admin console (S5).**
- Middleware strips `x-aivo-cf-access-email` (and any `x-aivo-cf-*`) from
  every incoming request before anything else, and sets it only from a
  verified Access assertion. Audit code reads only that value.
- `/api/readiness` reports not-ready in production when enforcement is off.
- A CI check fails when the production overlay does not set
  `CF_ACCESS_ENFORCE: "true"`. The production overlay carries the patch.
  Merge precondition for the operator: the Access application exists and
  `CF_ACCESS_AUD` is delivered before the next production deploy, otherwise
  the new pods stay unready and the rollout holds on the old ReplicaSet.

**Open redirect (P1 #2).** One shared `safeNextPath()` in platform-admin
with the same rules as web's `lti/session` route (no `//`, no `\`, no
scheme, no control characters, must resolve to the same origin), used by
SSO start and callback. Test with `/\evil.example`.

**CSRF.** One `checkSameOrigin(req)` helper per app: state-changing methods
need `Sec-Fetch-Site` of `same-origin` (or `none` for top-level user
navigation) or an `Origin` matching the app's own allowed hosts. Requests
with neither header and a Bearer token (native clients) pass, because a
browser cannot attach that header cross-site. Applied in middleware for
`/api/*` and server-action POSTs. The help, shop and district subdomains are
same-site but not same-origin, so they are refused by this check; the note in
`docs/security/csrf-same-site.md` explains why.

**BFF headers (SEC-2 step 4, same file).** The BFF forwards an allowlist
(content type, accept, language, idempotency key, request id, a few
documented `x-aivo-*` hints it sets itself) and drops every client-sent
`x-tenant-id`, `x-internal-service`, `x-service-token`, `x-forwarded-*` and
`x-aivo-*`. It sets `x-forwarded-for` from the edge-attributed client IP.

## SEC-2: secrets, service identity, network

**Secret scoping.** The shared external secret is split. A script reads
every `process.env.X` / `os.environ["X"]` reference per service, and the
shared `values-production.yaml` keeps only secrets that every service reads
(database and Redis URLs, OTEL). Each service's own
`values-production-<svc>.yaml` lists the rest. `JWT_PRIVATE_KEY` goes only to
identity-svc. A CI check (`scripts/ci/check-secret-scoping.mjs`) fails when a
service is given a secret its code never references. Services that do not yet
have their own values file get one generated by the same script.

**Verify-only key mode.** `initKeys()` accepts `JWT_PUBLIC_KEY` alone and
refuses to sign in that mode, so services no longer need the private key to
boot.

**Audience.** User access tokens carry one plane audience: `aivo:customer`
or `aivo:platform`. Each service accepts its own `aivo:<svc>` plus the
customer plane, and the platform plane only if the platform console calls it
(`bearerAudiences()` in `@aivo/security/audience`). Service-to-service tokens
carry `aud: aivo:<callee>`. A first build listed every service audience in
each user token; that added about 830 bytes per token and pushed the sealed
web cookie towards the browser's 4 KB limit, for no gain, since every
customer service accepts the same user token either way. Rollout:
`AIVO_JWT_AUDIENCE_MODE=accept` (default for one release) accepts tokens
without `aud` and refuses tokens whose `aud` is present and wrong; `enforce`
refuses both.

**Service-to-service identity.** New signed service tokens: a short-lived
token signed with the caller's own Ed25519 key (`SERVICE_SIGNING_KEY`, per
service; receivers hold the callers' public keys in the non-secret
`SERVICE_PUBLIC_KEYS_JSON`), carrying `iss` = caller, `aud` = callee,
`tenantId` and `jti`, on the `x-aivo-service-token` header. Asymmetric keys
mean a compromised service can sign only as itself.
`callInternalService` sends it; `resolveServiceIdentity` verifies it and
takes the tenant from the verified claim. The static token stays accepted in
`accept` mode for one release, compared in constant time. The
`x-tenant-id` header is ignored when a verified token is present, and the
tenant helpers in tutor-svc and learning-svc take the tenant only from
verified claims.

**CORS.** admin-svc and reports-svc use `corsPluginOptions()` from
`@aivo/security` (explicit allowlist, deny-all when unconfigured in
production).

**Swagger.** tutor-svc registers `/docs` only outside production.

**Network.** Default-deny NetworkPolicies per service with explicit allow
rules (ingress from the gateway namespace and named callers, egress to DNS,
the database, Redis, NATS and named callees). Enabled in production values
behind a staging-first rollout plan in
`docs/devops/network-policy-rollout.md`.

**Proxy ranges and rate limits.** `IDENTITY_TRUSTED_PROXY_CIDRS` (and the
equivalents) set in values. Shared rate limits use the existing Redis store
keyed by user and IP for auth, consent, safety and AI routes.

**Rotation runbook.** `docs/security/secret-rotation-2026-11.md`, order:
deploy scoping and audience accept mode, rotate internal token (dual
accept), rotate signing key (publish new public key, then switch signer, then
retire old), rotate cookie secret (dual verify), rotate MFA key (re-encrypt).

## SEC-3: data isolation and hygiene

- **RLS first slice:** a migration that keeps `app_runtime` without owner
  rights, grants it DML on eight child-data tables, and adds tenant policies.
  FORCE is not enabled yet: production services still connect as the table
  owner without setting the tenant on every path, so FORCE would empty their
  reads at deploy. Each table gets FORCE in the slice that moves its last
  owner-connection accessor (schedule in the plan). `db-certification.mjs` gains an
  isolation test that connects as `app_runtime`. Services move to the role
  one at a time through `DATABASE_RUNTIME_URL`; the plan is in
  `docs/security/rls-runtime-role-plan.md`.
- **Required settings:** the boot contracts fail in production when
  `SAFETY_MODERATOR_EMAIL`, `OCR_SVC_URL`, `PLATFORM_SESSION_KEY` and the
  other required settings are missing. The `safety@aivo.local` default is
  removed. The environment matrix is corrected against Helm.
- **Fixture gate:** unset `AIVO_DEPLOY_ENV` means production; boot refuses any
  `*_TEST_MODE=1` in production.
- **Error tracking:** Sentry SDKs wired through `packages/observability`
  with the scrubber as `beforeSend`, off unless `SENTRY_DSN` is set. Emails
  removed from admin-svc and identity-svc logs.
- **Guardrails:** learner-facing generation fails closed when the flag is
  unset or responsible-ai-svc is unreachable.
- **Supply chain, seeds, gitleaks, backups, CI:** as listed in the prompt.
  Pinning GitHub Actions by commit needs the upstream SHAs; where this
  container cannot resolve them, the change is prepared for deploy and
  release workflows first and the rest is listed.

## SEC-4: whole-learner backend and district verification

- `wholeLearnerSensitiveContent` joins the platform-governed keys, so the
  generic settings endpoint refuses it.
- Changes go through the proposal routes the web client already calls
  (`POST .../proposals`, `.../proposals/:id/approve|reject`, `.../revoke`),
  with step-up always enforced and a second district admin of the same
  tenant as approver, both in identity-svc, with the value in the audit row.
- learning-svc checks per-topic parent consent before serving a sensitive
  step, and fails closed when the consent source is unavailable.
- identity-svc serves `/api/district/whole-learner/policy`; family-svc
  serves `/api/family/learners/:id/whole-learner/consents`, with tenant
  checks and audit.
- HAR and VIG placeholder text becomes a typed code
  (`placeholderCode`) the apps translate; the English string stays one
  release for old clients.
- Self-registered district and school admins get a tenant with
  `verification_status = pending`. Learner creation and school-consent
  authority refuse a pending tenant. A platform-admin verification route
  (approve, reject, with audit) is added for FIX-2's review queue.

## Rules kept

No merges, deploys, secret reads or rotations, and no change to shared
environments, flags or consoles. Every fix has a test that fails before and
passes after. No check is weakened, skipped or deleted.
