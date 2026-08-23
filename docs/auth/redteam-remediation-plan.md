# Red-team remediation plan — Clerk exchange & platform-admin surface

Baseline: `main` = `9a6c1ba3a6ced69af063cdb07891926215c8baee` (2026-08-22).
Every red-team claim below was re-verified against this SHA in-repo before
planning; verdicts and corrections are recorded in §1. Line numbers refer to
this SHA.

Decision (unchanged, red-team concurs): **keep Clerk, keep identity-svc, keep
the isolated platform-admin plane.** The failures are boundary defects, not
architecture defects. Nothing in this plan rebuilds credential flows inside
identity-svc.

Status vocabulary: **operator** (needs live credentials/cluster — cannot be
closed from the repo) · **build** (code change in this repo) · **decision**
(explicit sign-off needed before the build lands) · **done at HEAD** (already
in `9a6c1ba`).

## Current state — definitive (after the tenth red-team round)

These statements describe THIS BRANCH's head and supersede anything below
that reads differently (older sections are execution history):

1. **Clerk authenticates customer-facing adults only.** The platform
   control plane authenticates through **AIVO Auth only**
   (admin-login/admin-sso-exchange + AIVO MFA — code AND WebAuthn rails —
   + the host-only `aivo_platform_session`); the platform-Clerk subsystem
   remains deleted.
2. **Platform staff are never adopted into customer Clerk** — enforced in
   code: the migration planner excludes `PLATFORM_ADMIN_ROLES` at load and
   `planAdoption` refuses them unconditionally (no evidence flag applies).
3. **J20 is an UNLINKED platform operator** (verified email only, no
   customer Clerk link) asserting `403 platform_surface_required` with
   `expectedLinks: 0`; **the Clerk customer matrix contains exactly 21
   journeys** and `MIN_JOURNEYS=21`.
4. Every customer wrong-surface door answers the one typed contract
   `{error: "platform_surface_required", next}`; MFA challenges are bound
   to their `authSurface`, and platform MFA completes only on the
   internal-key-gated admin doors.
5. **A waived Clerk matrix is not production-promotable**: it mints only
   `staging-certified-with-clerk-waiver-<sha>`, which deploy-production
   refuses by default and admits solely via `accept_clerk_waiver=true` +
   incident ticket + unexpired expiry + the `production` Environment
   approval — all recorded.
6. The two fourth-round release blockers are **closed on this branch**:
   `INTERNAL_SERVICE_KEY` reaches `web-platform-admin-secrets`
   declaratively (ExternalSecrets in both envs, `/api/ready` fail-closed,
   CI delivery gate), and the platform WebAuthn MFA rail is complete
   end-to-end (doors, BFF, UI, cryptographic ceremony test).
7. **Every MFA completion mints behind the final mint boundary** (fifth
   round): both cores reload the user row `FOR UPDATE` inside one
   transaction, re-run the door authorization on that locked row, and only
   then consume the factor and write the token/session/admin-session state
   — a role or surface change racing the completion refuses with zero side
   effects (no token, no session rows, no cookies, no factor consumed).
8. **Committed `AUTH_PROVIDER` is `dual` in BOTH environments** (helm
   values + web overlays). No document claims production runs `legacy`;
   the only path to `legacy` is the reviewed flip-back in the rollback
   runbook §2.
9. **The mint boundary also re-runs lifecycle and factor state** (sixth
   round): deactivation, MFA lockout and workspace suspension refuse on
   the locked row before any write; the WebAuthn credential is consumed
   through a CAS (id + owner + expected counter, exactly one RETURNING
   row) plus a durable one-time ceremony jti — two concurrent replays of
   one assertion mint exactly one session; a rotated or disabled TOTP
   factor refuses; the step-up email OTP consume is the guarded DELETE
   itself. The identity test harness no longer force-exits (the leaked
   prune interval is unref'd), so the full suite actually executes —
   force-exit had been silently truncating runs.
10. **Every authentication proof is one-time** (seventh round): MFA and
    step-up challenges carry a consumed-once jti (one challenge, at most
    one session or step-up token — across BOTH the code and passkey
    rails via the ceremony's parent-challenge linkage); TOTP is accepted
    once per RFC-6238 timestep per user (login and step-up ledgers);
    the step-up WebAuthn proof is bound to its EXACT challenge (nonce,
    parent jti, scope, surface — a gesture for one scope never yields a
    token for another); step-up email OTP rows are bound to their
    challenge's jti; and the StepUpJWT tells the truth (factor =
    what actually completed, including "recovery"; amr never claims
    "pwd", only the proven method + "mfa").
11. **Step-up proofs are bound to their exact authorization context**
    (eighth round, session binding upgraded in the ninth): challenge and
    token carry the DATABASE-derived tenant/role (deactivation,
    non-active tenants and revoked memberships refuse at initiate, at
    verify, and inside the final transactional boundary that locks the
    user before any consumption); every consumer — requireStepUp,
    impersonationStepUpVerifier, verify-internal — enforces
    sub + tenant + role + session binding against the authorizing
    bearer. One TOTP code is one-time GLOBALLY
    (`totp:<user>:<factorVersion>:<step>` across login, step-up and
    enrollment confirm, single captured timestamp), passkey completions
    claim `pop` (never `hwk` under attestationType "none"), and
    federated SAML/OIDC sessions claim `saml`/`oidc` — never `pwd`.
12. **Step-up binds to the STABLE login session, tokens declare their
    family, and finalization is truly atomic** (ninth round): every
    access token carries `sid` — the sessions row id (or
    `clerk:<clerk session id>`), identical across `/api/auth/refresh`,
    web/platform BFF re-mints and Clerk re-exchange, different for every
    new login session — and challenges + StepUpJWTs bind to that sid
    (the round-8 raw-bearer sha256, which broke on legitimate token
    refresh, is gone). Access tokens carry `token_use: "access"` and
    StepUpJWTs `token_use: "step_up"` with their context NAMESPACED
    under `stepUpCtx` — the shared `verifyJWT` refuses any
    purpose-carrying token as an Authorization bearer by DEFAULT, and
    every step-up validator requires the explicit `step_up` family. A
    tenant-less platform operator is `null` end-to-end (never `""`),
    compared with `?? null` everywhere. The step-up finalization is ONE
    transaction over LOCKED user + acting-tenant + membership rows that
    consumes the proofs, clears MFA failures and SIGNS the grant — a
    signing failure rolls every consumption back. The platform-admin
    BFF forwards the EXACT identity-issued grant — its parallel local
    step-up minter is deleted (the round-9 session-held forwarding
    fallback was itself removed in the tenth round; see 13). Sessions
    persist provider/amr/acr/authenticated_at/mfa_at, so refresh and
    every BFF re-mint preserve federated (SAML/OIDC) assurance instead
    of silently downgrading it.
13. **The step-up grant travels EXPLICITLY, operations are a typed
    registry, factors are honest, and the last two token/proof gaps are
    closed** (tenth round): apps/web `verifyServiceToken` — the single
    verification chokepoint behind `getActor`, `getServiceSession`, the
    BFF passthrough and the iep-canonical proxy — refuses every token
    carrying a `purpose` claim and every present `token_use` other than
    `"access"` (rollout allowance = BOTH claims absent), so a pre-proof
    step-up challenge (which carries a real top-level role/tenant) can
    never act as a bearer or recover the role-default permission set.
    `HIGH_RISK_OPERATIONS` is `as const satisfies` — the operation
    parameter of `useStepUp`/`StepUpDialog` is the literal key union
    (`operation: HighRiskOperationKey` + display-only `actionLabel`), the
    previously dead call sites pass canonical keys (exports →
    `data.export`, config apply/rollback → the new registered
    `config.write`, generated-lesson rollback → `feature_flags.write`,
    remote impersonation end → the new registered
    `impersonation.remote_end`), and a CI gate
    (`scripts/check-step-up-operations.mjs`) proves every console
    operation literal is registered AND every registry scope matches the
    scope its backend route verifies. False step-up wrappers whose
    backends never demanded a grant (email resend, tenant
    reactivate/rename) are REMOVED rather than left implying protection.
    The grant handoff is explicit end to end: `StepUpDialog` parses
    identity's exact `token`, `onElevated(token)` → the retried mutation
    receives it as an argument and passes it to `bffMutate` — the
    `PlatformSession.stepUpToken` field and the BFF's
    "forward-the-session-grant-to-the-next-request" fallback are GONE
    (a polling GET or concurrent background call could burn the
    single-use grant before the intended mutation ran). Code step-up is
    two-stage and honest: initiation returns the factor identity-svc
    ACTUALLY issued plus the masked email destination, the dialog
    renders per-factor UI (authenticator input, emailed-code input with
    destination + resend, a real recovery-code text input), and
    verification sends `totpCode`/`emailCode`/`recoveryCode` to match
    what the operator actually typed. DSAR right-to-erasure fulfillment
    verifies a fresh grant in the NEW `data:erase` scope through
    identity `verify-internal` (sub + tenant + role + sid binding,
    single-use jti) for EVERY operator — the platform-admin exemption
    and the header-presence-only check are gone, and the registered
    `dsar.erase` operation maps the scope for any console that drives
    fulfillment.

## Execution status (this branch, 2026-08-22)

The build workstreams have been implemented on
`claude/redteam-feedback-plan-0i83xk` with the recommended defaults for
D1–D5:

| Workstream | State | Commit |
|---|---|---|
| WS-R1 containment (`platform_surface_required` gate, bridge/legacy hardening, handoff card + interstitial, roleHome split, i18n ×10, mobile terminal reason) | **shipped here** | `fix(auth): platform_surface_required …` |
| WS-R4 unbound-fetch retirement (4 Node replicas + 8 mobile sites found by the new gate) + `check-unbound-fetch.mjs` CI gate | **shipped here** | `fix(core): retire every stored bare native fetch …` |
| WS-R3 release gates: J20 journey (initially a 20-journey matrix; round 3 reworked J20 to the UNLINKED platform operator and the matrix is now 21 with `MIN_JOURNEYS=21`), `platform_prelink` fixture, refusal `next` relay, identity-svc health `sha`, `check-identity-links-writes.mjs` gate, journey-manifest validator wired, doc-count drift fixed | **shipped here** | `feat(release-gates): J20 …` |
| WS-R2 dedicated platform Clerk rail | **REVERTED (third red-team round)** — the revised verdict confirmed what ADR 0022 and the platform-separation spec already said: the control plane stays on AIVO authentication (admin-login/admin-sso-exchange + AIVO MFA + host-only `aivo_platform_session`). The exchange route, BFF bridge, `@clerk/clerk-react` mount, binding cookies, `PlatformSession` Clerk fields, helm/k8s flags, and the J22 lane were all removed | `revert(auth): remove the platform-Clerk subsystem …` |
| WS-R0 recovery (promote, certify key, comms — the R0.3 admin adoption was WITHDRAWN in the third round) and R3.1 staging secret provisioning | **operator, pending** | — |

### Second red-team round (close-out of the re-review's blocking gaps)

| Gap | State | Commit |
|---|---|---|
| P1-1 — legacy district door minted a customer session for platform roles (`DISTRICT_ROLES` included PLATFORM_ADMIN; generic MFA completion wrote `aivo_session` unconditionally). Closed at identity-svc (district-login typed 403 + SAML carve-out removed + stored-role gate) AND at every apps/web session writer (raw-role keyed, sealed §17 notice → `/platform-handoff`). Browser journey **J21** (matrix now 21) submits valid platform credentials through the real district form | **shipped here** | `fix(auth): no customer session for platform roles on ANY legacy door` |
| P1-2 — customer Clerk sessions now carry `clerk {subject, sessionId}`; `getSession` refuses any cookie whose binding differs from the live Clerk context (account switch → re-exchange as the CURRENT identity; rotation → re-bind; pre-binding cookies upgrade through one re-exchange) | **shipped here** | `fix(auth): bind customer Clerk sessions to the exact minting identity` |
| P1-3 — platform-session Clerk anchoring | **REVERTED with the rail** — with no platform-Clerk authentication, there is no Clerk-origin platform session to anchor; the concern is moot by architecture (the control plane authenticates only through AIVO rails) | removed in the same revert |
| P1-4 — the staging Clerk-matrix guard no longer exits 0: missing prerequisites FAIL journey-evidence (blocking `staging-certified-<SHA>`) unless `STAGING_CLERK_MATRIX_WAIVER` records an explicit reason, published in the job summary | **shipped here** | `fix(release-gates): staging Clerk matrix can no longer be skipped silently` |
| P1-5 — control-plane Clerk UI mount | **REVERTED with the rail** — the "unreachable" finding is resolved by removing the rail, not completing it: no Clerk surface belongs on the admin host | removed in the same revert |
| P2 — unbound-fetch scanner: whole-file scan (multiline), any-member assignment, brace-adjacent shorthand (verified against all five variant shapes); `/platform-handoff` joins the canonical app-host segments | **shipped here** | `fix(hardening): unbound-fetch scanner variants …` |
| Journey numbering note: **J21** = legacy district-door containment (in the 21-journey cert matrix). J22 (control-plane Clerk sign-in) was removed with the platform-Clerk rail | — | — |

### Third red-team round (revised verdict: remove the platform rail, close the remaining customer-door gaps)

| Gap | State | Commit |
|---|---|---|
| Remove the platform-Clerk subsystem in full — control plane back to AIVO authentication only (see §4) | **shipped here** | `revert(auth): remove the platform-Clerk subsystem …` |
| P1 — wrong-surface **resolution** for UNLINKED platform identities on customer Clerk: paths 4/5 and the flag-OFF gate answer `403 platform_surface_required` + `next` for a unique platform holder (never a review entry, never a link); genuine ambiguity stays 409. `PLATFORM_SURFACE_REFUSED` audit on every refusal. J20 reworked to an **unlinked** seed with `expectedLinks: 0` | **shipped here** | `fix(auth): wrong-surface resolution — an unlinked platform identity gets the door …` |
| P1 — every customer wrong-surface door answers the one typed contract `{error: "platform_surface_required", next}`: public legacy login (was prose + `wrongSurface: "admin"`; also the mobile door via the BFF `/api/auth/token`, which now relays `next`), Google sign-in (was an unguarded mint + silent `googleId` link onto platform accounts), invite acceptance (was "sign in instead" on a platform-address collision). District, SAML/OIDC and Clerk doors were already typed (rounds 2–3). MFA completion doors follow with the authSurface binding (next gap) | **shipped here** | `fix(auth): one typed wrong-surface contract on every customer door` |
| P1 — MFA challenges bound to their authentication surface: every login door stamps `authSurface` ("customer-public" \| "customer-enterprise" \| "platform") into the challenge JWT (and the WebAuthn ceremony token, and step-up challenges). The public completion doors (`verify-mfa`, `mfa/resend`, WebAuthn login options+verify) refuse a platform-stamped challenge OR a platform-role holder with the typed contract — unstamped pre-rollout tokens are caught by the role check. Platform MFA completes ONLY on the new internal-key-gated `POST /api/auth/admin/verify-mfa` (+ `/api/auth/admin/mfa/resend`); the platform BFF presents the shared `x-internal-key` it already holds for admin-sso-exchange. Step-up verify re-derives the caller's surface and refuses a cross-plane challenge | **shipped here** | `fix(auth): bind MFA challenges to their authentication surface` |
| P2 — rollback fail-closed: under `AUTH_PROVIDER=legacy` a Clerk-backed `aivo_session` cookie is now INVALID (`verifyClerkBackedSession` returns null instead of serving it unverified until expiry) — matching ADR 0022's rollback contract ("Clerk-mode cookies are self-invalidating"). Plain legacy cookies are untouched; the person signs in again through the legacy door | **shipped here** | `fix(auth): rollback fail-closed …` |
| P2 — exact Clerk binding: the bridge 401s when the runtime cannot name the live Clerk sessionId (subject AND sessionId both required to mint; the `?? ""` partial binding is gone), and `getSession` requires exact non-empty equality on BOTH fields — a runtime without a sessionId serves nothing (no subject-only fallback, no re-bind), a partial/empty binding is never served as-is (one re-exchange makes it exact), a failed re-exchange stays null | **shipped here** | `fix(auth): exact Clerk session binding …` |
| P2 — distinct waiver certification marker: a staging run whose Clerk matrix was waived mints `staging-certified-with-clerk-waiver-<sha>` INSTEAD of the clean marker (journey-evidence exports `clerk_waived`; certify fails loud if the flag is missing). deploy-production promotes the waiver marker ONLY when dispatched with `accept_clerk_waiver=true` + a `clerk_waiver_ticket` (who approved, until when) — both recorded in the job summary alongside every image that promoted under the waiver | **shipped here** | `fix(release-gates): waived staging runs mint a distinct certification marker …` |
| P2 — ADR 0022 reconciled to the shipped (stricter) policy: identifier-based migration is **PARENT only** (rules 4–5 amended 2026-08-22; CAREGIVER/TEACHER/THERAPIST reach Clerk via invitations or the ledger), a unique platform-identity match is documented as the typed 403 hand-off (not a 409 review), and this plan's §8 now carries the 9-step production migration sequence with per-step rollback. The migration CLI also ENFORCES the withdrawn adoption in code: the bulk planner excludes `PLATFORM_ADMIN_ROLES` at load (`platform_role_never_migrated` — no plan entry, ledger row, or Clerk API call), and `planAdoption` refuses them unconditionally (`platform_role_never_adopted` — `--privileged-evidence` does not apply) | **shipped here** | `fix(auth): the migration CLI never migrates or adopts a platform identity; ADR 0022 reconciled …` |

### Fourth red-team round (redirect at `948999c`: no re-implementation, close A–E)

Gaps C (exact binding) and D (distinct waiver marker) were already closed
by `439c94d` and `33e5f4a` — commits AFTER the redirect's review head —
and this round adds only their deltas. The genuinely new work:

| Gap | State | Commit |
|---|---|---|
| P0 — `INTERNAL_SERVICE_KEY` delivered DECLARATIVELY: ExternalSecret rows in staging + production source `aivo-<env>/internal-auth`; `missingRequiredSecrets()` names the key so `/api/ready` fails closed; `scripts/ci/check-eso-secret-delivery.mjs` proves in CI that every required `secretKeyRef` under `infra/k8s/web` is ESO-delivered in both envs (proven against a seeded violation); credential matrix + provisioning runbook updated | **shipped here** | `fix(secrets): deliver INTERNAL_SERVICE_KEY to platform-admin declaratively …` |
| P1 — platform WebAuthn MFA complete: internal-key-gated `POST /api/auth/admin/mfa/webauthn/login/{options,verify}` (timing-safe key check; platform-stamped challenges + platform-role holders only; ceremony token carries `authSurface: platform` across the hop; same success contract as `admin/verify-mfa`); platform BFF routes `/api/auth/mfa/webauthn/{options,verify}` mint ONLY the host-only `aivo_platform_session`; `MfaForm` renders the server-issued factor (passkey ceremony via `@simplewebauthn/browser` `startAuthentication`, OTP for email/TOTP, email-only resend) with a recovery-code fallback in every mode. Proven by a full CRYPTOGRAPHIC software-authenticator ceremony test (P-256/COSE/DER, counter advance asserted) plus BFF cookie-surface and per-mode form render tests | **shipped here** | `feat(auth): complete the platform WebAuthn MFA rail …` |
| P1 — waiver-marker delta: production waiver acceptance now also requires `clerk_waiver_expiry` (valid UTC `YYYY-MM-DD`; an expired date refuses with its own error — a lapsed approval never promotes), recorded in the job summary next to the ticket; and `scripts/ci/check-certification-marker-invariants.mjs` statically proves the marker invariants against the workflow sources (matrix success → clean marker; waiver → distinct marker only, flag exported before `exit 0`, every certify tag uses the one derived marker; missing prereqs without waiver → workflow fails; production refuses a waiver-only build without the input, ticket, and unexpired expiry). Wired into the ci.yml verify job; proven against three seeded regressions | **shipped here** | `fix(release-gates): waiver expiry input + static marker-invariant gate …` |
| P1 — exact-binding delta: a Clerk-backed cookie that FAILS verification (Clerk gone, wrong identity, refused or transport-failed re-exchange, rollback) is now CLEARED wherever cookie mutation is allowed (route handlers/actions; server components stay fail-closed-null and the next mutable context clears it). Tests added for the transport-failure re-exchange and the clearing/immutable-context matrix; the `439c94d` exact-equality + mint-refusal behavior is unchanged | **shipped here** | `fix(auth): clear a Clerk-backed cookie that fails verification …` |

### Fifth red-team round (delta at `ed0af5e`: final authorization race + final records)

The accepted architecture was frozen again (customer-only Clerk, AIVO
control plane, surface-bound MFA, declarative secret delivery, distinct
waiver, exact binding, boundFetch) — this round adds no features, only the
final race fix and record corrections:

| Gap | State | Commit |
|---|---|---|
| P0 — final MFA mint-boundary authorization: `completeMfaLogin` AND `webauthnLoginVerifyCore` now finish through one `finalizeVerifiedMfaMint` boundary — the user row is reloaded `FOR UPDATE` inside a single transaction, the door authorization re-runs on that LOCKED row (platform door: platform challenge AND still `isPlatformRole`; customer door: customer challenge AND still not platform), and only then the factor is consumed (email-OTP `used=false` guard, recovery code via the two-phase find/consume split, WebAuthn counter) and the token/sessions/admin_sessions state is written. Nothing mints from the pre-verification user object; a failed recheck refuses BEFORE any write (typed contract on customer doors, `wrong_surface` on platform doors, `ADMIN_LOGIN_FAILURE` boundary audit); a mid-mint failure rolls the factor back. The deterministic `mfaMintBoundaryTestHook` (test-mode only) flips the role between verification and the locked recheck on all six rails; the suite asserts every refusal absence (token, sessions row, admin_sessions row, cookies, counter, OTP/recovery consumption) and that the SAME factor completes after restore | **shipped here** | `fix(identity): final MFA mint boundary — locked reauthorization + one-transaction side effects` |
| Doc — committed production `AUTH_PROVIDER` is `dual`: the cutover runbook now opens with the committed state (both envs pin `dual`; a dark/`legacy` posture requires the reviewed rollback-runbook §2 flip-back), step 1/5 no longer claim the values files carry `legacy` or that a production flip is pending, §8 preflight verifies tenant policies instead of a false `legacy`-everywhere precondition, and the helm/ESO comments say real Clerk values must exist before rollout (dual fails closed at boot) | **shipped here** | `docs(auth): production migration sequence tells the committed dual truth …` |
| Doc — ADR 0022 decision + authority table now say it outright: Clerk authenticates **customer-facing** adults; platform operators remain on AIVO Auth + AIVO MFA + approved enterprise SSO with sessions only in the host-only `aivo_platform_session` (new authority-table row, decision amended) | **shipped here** | same docs commit |

### Sixth red-team round (delta at `33552cf`: final concurrency + lifecycle races)

| Gap | State | Commit |
|---|---|---|
| P0 — lifecycle reauthorization at the boundary: after locking the fresh row and BEFORE any write, `finalizeVerifiedMfaMint` now refuses `deactivatedAt`, an active MFA lockout (with `retryAfterSeconds`), and a non-active (or vanished) workspace — the same account-status conditions the login doors gate on, re-run at mint time. Deterministic tests deactivate the user on BOTH rails (code and passkey) and suspend the tenant (code rail) after factor verification; each refusal proves the full zero-side-effect set. Documented residual, deliberate: the door-time tenant auth-METHOD policies (`tenantRequiresClerkLogin`, org-SSO password enforcement) are evaluated at the doors, not re-run at the boundary — they gate which door may OPEN, the window is bounded by the 15-minute challenge TTL, and the minted token always carries the locked row's current role/tenant | **shipped here** | `fix(identity): round-6 mint-boundary races …` |
| P0 — WebAuthn CAS + one-time ceremony: the credential is consumed by one guarded UPDATE (id + owner + expected pre-verification counter, exactly one RETURNING row — deletion, reassignment, or a concurrent assertion's counter move refuses), and the ceremony token carries a `jti` durably consumed INSIDE the mint transaction (a refused/rolled-back mint releases it; a committed mint retires it) — the arbiter counter-CAS cannot be for always-zero-counter authenticators. Tokens without a jti fail closed. Tests: deleted credential, reassigned credential, counter moved by another assertion, and two CONCURRENT replays of one counter-0 assertion → exactly one 200, one session, one admin session, plus a sequential replay refusal | **shipped here** | same commit |
| P1 — step-up email OTP single-use: `verifyEmailOtpForUser`'s consume is now the guarded DELETE itself (RETURNING-checked) — two concurrent verifies of one code yield exactly one true, one false, one consumed row (proven by a concurrency test). The recovery-code flow (already guarded, round 5) is untouched | **shipped here** | same commit |
| P1 — TOTP factor freshness: the boundary refuses when the LOCKED row's TOTP enrollment no longer matches the verified factor — method flipped away OR secret rotated — with the full zero-side-effect contract; restore-and-retry proven | **shipped here** | same commit |
| Harness — the identity suite now actually runs in full: the un-unref'd hourly mfa-code prune interval in `registerAuthRoutes` was the leaked handle that forced `--test-force-exit`, and that flag silently TRUNCATED execution (measured: 30–49 of the planner file's 78 tests, exit 0, in both per-file and aggregate CI runs). The interval is `unref()`'d, the flag is removed from the test script (both CI call sites go through it), and the aggregate run exits cleanly with a deterministic full tally | **shipped here** | same commit |
| Adversarial-review closures (13 + 10 independent reviewers over rounds 5–6): step-up WebAuthn ceremonies get their OWN token purpose (`webauthn-step-up`) — a step-up possession proof can no longer be redeemed at the public login door for a full session (and the step-up door refuses login-purpose ceremonies); the step-up door now consumes the ceremony jti after signature verification and applies the same credential CAS as the mint boundary (two concurrent duplicates of one gesture issue exactly one step-up token; a replay under a fresh step-up challenge refuses); TOTP freshness also refuses a generic `mfaEnabled=false` disable; the hourly prune also covers the consumed-jti ledger; the jti-release comment states the real commit/rollback semantics (a CAS refusal deliberately burns the doomed ceremony's jti; boundary refusals still precede the insert and consume nothing) | **shipped here** | `fix(auth): step-up ceremony isolation …` |

### Seventh red-team round (delta at `578b1db`: one-time proofs + truthful claims)

| Gap | State | Commit |
|---|---|---|
| P1 — TOTP/MFA-challenge replay closed: every newly issued MfaChallengeJWT and StepUpChallengeJWT carries a random jti (completion doors fail closed on missing ones AFTER the surface gates, so pre-rollout platform challenges keep the typed wrong-surface contract); the code door consumes `mfa-challenge:<jti>` inside the mint transaction, the WebAuthn rail consumes the SAME parent namespace via the ceremony's new `parentChallengeJti` (one challenge → at most one session across both rails); `matchTotpCode` returns the matched RFC-6238 timestep and the mint/verify paths insert `totp-login:`/`totp-step-up:<userId>:<timestep>` ledger keys — only the insert winner mints, ordered after the challenge consume so a replayed challenge never burns a fresh timestep. Concurrent tests: customer + platform login and TOTP step-up each yield exactly one session/token; sequential challenge replays refuse; a fresh challenge with a later timestep succeeds | **shipped here** | `fix(auth): every authentication proof is one-time …` |
| P1 — step-up proof-to-scope binding: the ceremony token now names its exact parent (`parentChallengeJti` = the step-up challenge's jti), `scope`, and `authSurface`, and verify requires `wac.challenge === challenge.nonce` plus equality on all three — a passkey gesture obtained for scope A paired with scope B's challenge refuses with 400 and consumes NOTHING (regression test proves A's own completion still succeeds afterwards, counter untouched); step-up email OTP rows are bound to the challenge (`purpose = su:<jti-prefix>`), so one challenge's code never satisfies another; the parent challenge jti is consumed only after every linkage check and the factor itself passed | **shipped here** | same commit |
| P2 — truthful assurance claims: StepUpJWT.factor vocabulary gains "recovery" and the token is issued with the factor that ACTUALLY completed (`usedFactor`), never the challenge's nominal factor; the hardcoded `amr: ["pwd","mfa"]` is gone — the token claims only what the exchange proved (passkey → `["hwk","mfa"]`, TOTP/email OTP → `["otp","mfa"]`, recovery → `["mfa"]`), never "pwd" (the base session may be Clerk social/OTP or SSO). JWT-decoding tests cover webauthn, totp, email and recovery completions | **shipped here** | same commit |

### Eighth red-team round (delta at `9d50a2c`: exact authorization context + global one-time TOTP)

| Gap | State | Commit |
|---|---|---|
| P1 — step-up bound to the exact authorization context: initiate and verify derive the caller's context from the DATABASE (`deriveStepUpContext`: deactivated accounts, non-active tenants, and non-active memberships refuse; the role comes from the home row or the ACTIVE membership row for a switched tenant — never bearer claims), the challenge and the issued StepUpJWT carry that derived tenant/role plus `bb` = sha256 of the exact bearer, and verify requires jti + bb + tenant + role + surface equality BEFORE any factor or challenge consumption. All three consumers (`requireStepUp`, `impersonationStepUpVerifier`, `verify-internal` — whose callers in admin-svc/billing-svc now send `callerTenantId`/`callerRole`/`callerBearerSha256`) enforce sub + tenantId + role + session binding against the authorizing bearer. Tests: cross-tenant bearer refusal (untouched proof then completes), same-surface role switch refusal + restore-complete, revoked membership refusal, deactivation-after-verification refusal with a ZERO-row consumption ledger assert | **shipped here** | `fix(auth): round-8 …` |
| P1 — finalizeVerifiedStepUp: the verify route now mirrors the login mint boundary — proofs are verified WITHOUT consumption (find-only recovery/email lookups, matched TOTP timestep, held WebAuthn ceremony/CAS parameters), then ONE transaction locks the user row, re-runs lifecycle + context + TOTP-freshness on locked state, and atomically consumes the challenge jti, ceremony jti + credential CAS, global TOTP timestep, recovery code, or email OTP row; the success audit is best-effort post-commit | **shipped here** | same commit |
| P1 — TOTP one-time ACROSS flows: the per-rail `totp-login:`/`totp-step-up:` keys are replaced by ONE global key `totp:<userId>:<factorVersion>:<timestep>` (factorVersion = hash of the enrolled encrypted secret, so rotation opens a fresh space) consumed by login, step-up AND the enrollment-confirm door (which previously wrote no ledger entry); `matchTotpCode` captures ONE timestamp for both otpauth validation and timestep computation (clock-boundary regression test proves the returned step always equals the generation step); cross-flow tests prove a login-consumed code refuses at step-up and vice versa | **shipped here** | same commit |
| P2 — honest method claims: passkey completions claim `["pop","mfa"]` (RFC 8176 proof-of-possession — registration uses attestationType "none", so `hwk` was unprovable), and the two federated sign-in flows (SAML ACS, OIDC RP) stamp `amr: ["saml"]`/`["oidc"]` instead of inheriting the password default — no AIVO token claims `pwd` without a verified password. The jti-less enable-flow challenge signer now issues a jti consumed at confirm-enable, and the round-7 review's ledger nits are closed (15-minute retention margin, per-table prune try/catch, precise commit-semantics comments) | **shipped here** | same commit |

### Ninth red-team round (delta at `ab045b9`: stable session binding + token families + atomic finalization)

| Gap | State | Commit |
|---|---|---|
| A — platform-admin step-up handoff repaired: the step-up exchange PARSES and RETAINS the exact `stepUpToken` identity-svc returns from `/api/auth/step-up/verify` (old code read only `verifyRes.ok` and DISCARDED it), returns that token to the client, and stamps it ONCE onto the session; the BFF forwards a client-presented grant verbatim, else forwards the session-held grant and CLEARS it on the first forwarding attempt; the parallel local `mintStepUpToken` (no factor/jti/sid — rejected by every round-8+ verifier) is DELETED, and `stepUpUntil` is UI chip state only, never a mint authority. Tests: exact-token retention/storage, refusal without a returned token, forward-once-and-clear, no-grant-no-header | **shipped here** | `fix(auth): round-9 …` |
| B — stable session binding: every access token carries `sid` — the sessions row id for password/PIN/SAML/OIDC logins and refresh, `clerk:<clerk session id>` for Clerk exchanges (stable across re-exchange within one Clerk session), copied verbatim by the web and platform BFF re-mints from the stored identity token — and challenges + StepUpJWTs bind to `sid` instead of the round-8 raw-bearer sha256. Consumers compare the grant's sid against the CURRENT verified access token's sid: a refreshed/re-minted bearer of the same session keeps its grants, a different login session never inherits them. Tests: challenge initiated under the ORIGINAL bearer completes under a re-mint AFTER the original expired; different-sid bearer refuses; sid-less (pre-rollout) bearer cannot open a challenge; sid stability across consecutive refreshes | **shipped here** | same commit |
| C — tenant-less platform context: `StepUpUserCtx.tenantId` is `string \| null`, the challenge/grant carry `null` VERBATIM (the `?? ""` coercions are gone), every comparison uses `?? null`, and a tenant-less PLATFORM_ADMIN E2E test drives initiate → TOTP verify → requireStepUp with `tenantId` null/absent on every leg | **shipped here** | same commit |
| D — truly atomic finalization: `deriveStepUpContext(tx, …, {lock:true})` takes FOR UPDATE locks on the user, the acting tenant AND the applicable membership row inside the ONE finalization transaction, which re-authorizes lifecycle/context on locked state, consumes the challenge + factor proofs, clears MFA failures and SIGNS the StepUpJWT — a signing failure (or any post-verification DB failure) throws and rolls EVERY consumption back. Deterministic tests via `stepUpFinalizeTestHook` (IDENTITY_TEST_MODE-gated): membership revoked after proof verification refuses with zero consumption (restore → same proof completes), tenant suspended after proof verification ditto, injected signing failure → 500, zero ledger rows, same challenge + same TOTP code complete on retry | **shipped here** | same commit |
| E — explicit token families: access tokens carry `token_use: "access"` (identity mints, BFF re-mints, fixtures), StepUpJWTs carry `token_use: "step_up"` with tenant/role NAMESPACED under `stepUpCtx` (the canonical access-token claim names no longer appear in grants); the shared `verifyJWT` is DEFAULT-STRICT — any token carrying a `purpose` claim (or a foreign `token_use`) is refused as an Authorization bearer at the one chokepoint every service's validator already goes through, with an explicit `{tokenUse: "exchange"}` opt-in for the enumerated challenge/grant verifiers; every step-up validator (identity requireStepUp/impersonation/verify-internal/org-sso + admin-svc ×4 + tutor + assessment + data-governance) requires `token_use === "step_up"`. Pre-rollout access tokens (no `purpose`, no `token_use`) still verify during their 15-minute life; the allowance is claim-absence only, so no exchange artifact ever passes | **shipped here** | same commit |
| F — federated assurance persisted with the session: the sessions table gains `provider`/`amr`/`acr`/`authenticated_at`/`mfa_at` (migration 0229/0056, additive + idempotent), every login door records how the session authenticated (password `["pwd"]`, MFA doors `["pwd","otp"\|"pop","mfa"]` + `mfa_at`, PIN `["pin"]`, Google/OIDC/SAML federation markers, Clerk `["clerk"]`), `/api/auth/refresh` threads the stored context + sid into every re-mint, and both BFF re-mints copy sid/amr/acr/auth_time out of the stored identity token — a SAML/OIDC session keeps `amr: ["saml"]/["oidc"]` through refresh and post-expiry BFF mint instead of downgrading to a context-free token. Tests: SAML/OIDC rows through refresh (context + stable sid + original auth_time), password login → refresh sid continuity, pre-rollout row refreshes with sid and NO invented amr, web BFF re-mint claim carry-over | **shipped here** | same commit |

### Ninth-round verification fold-back (adversarial pass at `93193e5`)

A 47-agent adversarial workflow (7 diverse lenses → 2 independent refuters per finding) audited the round-9 diff. Confirmed defects closed in a second commit:

| Finding | Severity | State | Commit |
|---|---|---|---|
| The four admin-svc local `verifyStepUpToken` helpers (platform, platform-config, feature-flags, focus-ops) and data-governance `hasVerifiedStepUp` verified a StepUpJWT on signature + purpose + `token_use` + scope ONLY — no sub, no sid, no `stepUpCtx`, no jti consumption — so a grant for a destructive scope (tenant:suspend, config:update, focus:release, data:export) was replayable for its whole 5-minute TTL and usable across a different operator's session (confused deputy). All five now DELEGATE to identity-svc `verify-internal` (the authoritative single-use-jti + sub + sid + stepUpCtx gate, as `evidence.ts`/billing already did); `enterpriseContext` carries the bearer's `sid` (via enterprise-core) so data-governance can forward `callerSid`. Tests stub identity's verify-internal | **P1** | **shipped here** | `fix(auth): round-9 verification fold-back …` |
| `org:sso` step-up (`orgSsoStepUpSatisfied`, enforce/suspend — which flip every password login in a tenant) checked sub/sid/stepUpCtx but never consumed the jti → replayable within the TTL. Now consumes `checkAndConsumeJti` (fails closed on a jti-less token or a conflict) | **P2** | **shipped here** | same commit |
| The step-up finalization transaction omitted the in-tx `isMfaLocked` recheck the login mint boundary performs, so a lockout landing between the pre-consumption check and finalize would be erased by the in-tx `clearMfaFailures`. Now rechecks on the locked row and refuses (429) before any consumption | **P3** | **shipped here** | same commit |
| Federated Google logins that then completed MFA were finalized with `provider "password"` / amr `["pwd",…]` — a session claiming a password it never verified. The MFA challenge now carries the PRIMARY provider (`MfaChallengeJWT.provider`, forwarded onto the WebAuthn login ceremony); the completion doors stamp `["oidc",…]` for a Google primary, `["pwd",…]` for a password primary | **P2** | **shipped here** | same commit |

Two verification findings were REPORTED as accepted rather than fixed, being outside the round's named gaps: (1) the DSAR erasure fulfillment step-up (`data-governance dsar/index.ts`) is a header-PRESENCE-only check — a genuine gap, but a real fix needs a NEW `data:erase` step-up scope wired into the platform-admin high-risk catalog + client, which is feature work the delta's "do not redesign completed work" scope excludes — **since CLOSED by the tenth round (gap E below)**; (2) the tutor-svc/assessment-svc step-up verifiers omit `sid`/`stepUpCtx` equality — but they DO bind the subject and consume the jti single-use, so cross-user replay and multi-use are already prevented; the residual (a single operator's own single-use grant not re-checking role/tenant/session drift between mint and its one use) is low-value P3 and stays accepted.

### Tenth red-team round (delta at `426ce57`: final integration — explicit grant handoff, honest factors, registry integrity)

| Gap | State | Commit |
|---|---|---|
| A — apps/web token-family enforcement: `verifyServiceToken` (the ONE RS256 verification chokepoint behind `getActor`, `getServiceSession`, the BFF passthrough and the iep-canonical proxy) refuses every token carrying ANY `purpose` claim and every token whose `token_use` is present and not `"access"`; a rollout-era token verifies only when BOTH claims are absent. Regression tests drive the REAL `getActor()`/`authorize()` path with a StepUpChallengeJWT (real role/tenant, no permissions — the strongest role-default-recovery candidate), a WebAuthn step-up ceremony token, a StepUpJWT and an arbitrary signed foreign `token_use`, proving NO actor forms (401, never 403) and no role-default permission recovery; a same-identity control access token authorizes, isolating the family check as the only barrier. 9 of the 15 tests fail without the fix | **shipped here** | `fix(auth): round-10 …` |
| B — typed operation registry + real call-site keys + CI gate: `HIGH_RISK_OPERATIONS` becomes `as const satisfies Record<string, HighRiskOperation>` so `HighRiskOperationKey` is the literal key union; `useStepUp.run(operation, actionLabel, fn)` and `StepUpDialog` separate the REGISTERED operation from the display label. Previously dead call sites now pass canonical keys: exports dialog → `data.export`, config apply/rollback → NEW registered `config.write` (SecurityWrite + config:update, matching admin-svc platform-config), generated-lesson rollback → `feature_flags.write`, remote impersonation end → NEW registered `impersonation.remote_end` (user:impersonate, matching identity's `/sessions/:id/end` verifier); tutor-ops' invented-key fallback (`?? \`tutor_agent.${action}\``) is gone (unregistered actions run un-wrapped, as their backends are role-gated only). `scripts/check-step-up-operations.mjs` (wired into CI verify) proves every console operation literal is a registered key AND pins every registry scope to the scope its backend route verifies. Email resend / tenant reactivate / tenant rename carried step-up wrappers their backends never enforced — the false wrappers are REMOVED (admin-svc gates them with requirePlatformAdmin/TenantWrite only, documented low-risk/reversible) | **shipped here** | same commit |
| C — explicit grant handoff, no session parking: `StepUpDialog` parses the exchange's exact `token` (fail-closed if a 200 carries none) and calls `onElevated(token)`; `useStepUp` retries `fn(stepUpToken)`; every mutation helper threads it to `bffMutate`'s `x-step-up-token`. `PlatformSession.stepUpToken` is DELETED, `finaliseGrant` writes only UI chip state, and the BFF `[svc]` proxy forwards ONLY a client-presented header — the forward-once-and-clear session fallback is gone. Tests: a polling GET between elevation and mutation carries no step-up header (even with live chip state and a stale legacy-cookie grant), a concurrent background request inherits nothing, the intended mutation's grant is forwarded verbatim exactly once, an upstream network failure 502s with the session untouched (the client still holds its token for the retry), and chip state alone mints nothing | **shipped here** | same commit |
| D — honest-factor step-up UX: the exchange's code flow is TWO-STAGE (`method:"code"` stage initiate/verify). Initiate returns the factor identity-svc ACTUALLY issued (identity may downgrade a TOTP request to the strongest enrolled factor — the old single-shot flow hid that and sent the code to the wrong verifier) plus the masked email destination (`email.sentTo`); the dialog renders the REAL factor's input: authenticator code, emailed code showing the masked destination with a working Resend (fresh challenge + code), and a real recovery-code TEXT input (recovery rides a totp challenge, falling back to an email challenge when the account's strongest factor is a passkey); verify forwards `totpCode`/`emailCode`/`recoveryCode` per what the operator typed. The legacy blind one-shot `{method:"totp", code}` contract is removed (400) | **shipped here** | same commit |
| E — DSAR erasure real verification, no operator exemption: NEW `data:erase` step-up scope (`@aivo/security` StepUpScope + STEP_UP_SCOPES; identity-svc accepts it end-to-end) + NEW registered `dsar.erase` operation (ComplianceManage + data:erase). data-governance's dsar fulfill route replaces the header-PRESENCE check (which also EXEMPTED platform admins) with the shared `hasVerifiedStepUp(request, "data:erase")` — the same identity `verify-internal` delegation exports use (extracted to `lib/step-up-internal.ts`): signature + step_up family + exact scope + sub/tenant/role/sid binding + single-use jti consumption, fail-closed when identity-svc is unreachable, required for EVERY operator including platform admins on irreversible erasure. Tests: platform admin without a grant → 403 STEP_UP_REQUIRED; present-but-unverified token → 403; the verified grant fulfils | **shipped here** | same commit |
| CI robustness (fold-in): the verify job's `next build` step sits at Node's default ~2 GB heap ceiling and OOM'd nondeterministically at `426ce57` (identical tree built green at `dcf59d0`); the Build step now runs with `NODE_OPTIONS=--max-old-space-size=4096` (2 slots × 4 GB fits the 16 GB runner) | **shipped here** | same commit |

Secret delivery (rounds 3–4): `INTERNAL_SERVICE_KEY` reaches
`web-platform-admin-secrets` DECLARATIVELY — the staging and production
ExternalSecrets each carry a row sourcing `aivo-<env>/internal-auth`
(the Vault field `vault-seed-paths.sh` already seeds), the platform-admin
pod requires it (`optional:false` + `/api/ready` fails closed), and
`scripts/ci/check-eso-secret-delivery.mjs` proves in CI that every required
`secretKeyRef` under `infra/k8s/web` is ESO-delivered in BOTH environments.
No manual kubectl step exists or is permitted.

Remaining work (nothing here blocks the merge; the fourth-round release
blockers — declarative `INTERNAL_SERVICE_KEY` delivery and the platform
WebAuthn rail — are closed on this branch): WS-R0 recovery
(promote, `mode: check`/reseed), the production customer-migration sequence
(§8), R3.1 staging secret provisioning (or the recorded
`STAGING_CLERK_MATRIX_WAIVER` until then, which mints only the
waiver-marked certification), and D3 (apply the Cloudflare Access
terraform, flip `CF_ACCESS_ENFORCE`). There is deliberately NO platform
Clerk instance to provision — see §4.

Verification totals live ONLY in the **Validation record** at the end of
this document, reported against the exact tested SHA of the final branch
head — interim per-round totals were removed as stale (fourth-round
redirect, gap E).

---

## 1. Findings triage — what we verified at `9a6c1ba` (HISTORICAL BASELINE)

> Every verdict in this table describes the `9a6c1ba` baseline the plan was
> written against — NOT the current branch. The behaviors flagged here
> (409 for an unlinked platform admin, evidence-gated platform adoption,
> prose-only SQL ban, …) have all since been replaced; see "Current state"
> at the top.

| # | Red-team finding | Verdict | Corrections that change the plan |
|---|---|---|---|
| F1 | Unbound native `fetch` → "Illegal invocation" before dispatch, swallowed as network error, retried | **Confirmed; fixed in source at HEAD** (`apps/web/src/lib/auth/clerk-exchange-client.ts:325` arrow-wraps the default; regression test `apps/web/src/lib/auth/__tests__/clerk-exchange-client.test.ts:39–62`). Deployment unproven — see WS-R0.1 | Arithmetic: 1 initial attempt + 3 auto-retries = 4 total attempts (`maxAutoRetries` default 3, client:329). Four latent same-shape replicas remain in Node-only code — see WS-R4 |
| F2 | `roleHome("platform_admin")` → `/admin`, which refuses platform roles → `/signin` loop | **Confirmed, open.** `roles.ts:31–35` maps all four admin roles to `/admin`; `app/admin/page.tsx:35` `if (!isCustomerAdminRole(session.role)) redirect("/signin")`; `signin/page.tsx:31–35` redirects a signed-in user back via `roleHome` → unbounded server redirect cycle (ERR_TOO_MANY_REDIRECTS). `/admin` subroutes render `RoleDenied` whose only CTA is `roleHome(user.role)` = `/admin` again | Two mint paths exist for the looping session: the Clerk exchange (identity-svc has **no platform-role gate**, `clerk-exchange.ts:379` returns the role verbatim for a pre-linked PLATFORM_ADMIN) and the legacy form (`actions.ts:52,67–71,205`). Loop entries besides `/signin`: marketing homepage `(marketing)/page.tsx:60`, `route-guard.ts:24`, ~30 `roleHome` call sites total |
| F3 | Dead production `CLERK_SECRET_KEY` = leading identity-svc cause; boot check advisory; seed workflow check/seed | **Confirmed** (`docs/auth/clerk-exchange-outage-2026-08-21.md:57–59`; linked users bypass the Backend API call, `clerk-account-resolution.ts:336–367`; unlinked hit `fetchProfile` at :402; boot check never gates `/ready`, `index.ts:236–255` + `health.ts:53–77`; `seed-clerk-vault.yml` verifies key-set coherence in both modes) | The incident record marks the dead key "leading cause, unconfirmed from outside" — the `mode: check` run **is** the confirming step, not a formality. At HEAD a key *rejection* is already deterministic: 500 `{error:"exchange_failed", code:"clerk_key_invalid", deterministic:true}` — no 4-attempt loop (`clerk-exchange.ts:88–118,337–346`) |
| F4 | `CLERK_MIGRATION_ENABLED=false` in prod; auto-adoption PARENT-only; unlinked platform admin → 409; CLI adoption with `--privileged-evidence` | **Confirmed** (`values-production.yaml:181`; `IDENTIFIER_MATCH_ROLES = {"PARENT"}` at `clerk-account-resolution.ts:72,567–571,590–602`; gate 6 → `REVIEW_409` :641–671; CLI flags `clerk-migrate-lib.ts:986–1103`; adoption rules :862–948) | In production even PARENT auto-adoption is off (flag gates paths 4/5 too); either posture yields the same 409 for an unlinked platform admin, so the bottom line holds. The identity_links direct-SQL ban is **runbook-only** (`clerk-migration-runbook.md:198–200`) — no code/CI guard exists (WS-R3.5) |
| F5 | platform-admin app doesn't use Clerk; `/api/auth/admin-login` + forced MFA + host-only `aivo_platform_session` | **Confirmed** (zero Clerk code in `apps/platform-admin`; MFA forced for all platform roles, `auth.ts:566–592,1008`; host-only cookie, `session.ts:37–44`; audience/issuer/mfa claims checked every read, `claims.ts:70–89`) | Audience pinning lives in the **sealed BFF cookie**, not the identity-svc JWT (`mintAccessToken` sets no `aud`). Cookie separation is name + host-only + claim-shape + *secret value*; both apps share byte-identical cookie-crypto code, so distinct `COOKIE_SECRET` values are load-bearing (`externalsecrets.yaml:274–275` gives platform-admin its own Vault key). `CF_ACCESS_ENFORCE` is `"false"` — the Cloudflare Access terraform is written but unapplied (`web-platform-admin.yaml:45–53`) |
| F6 | Staging Clerk journey matrix PENDING on `STAGING_FIXTURE_AUTH_TOKEN` + `STAGING_CLERK_TEST_MODE=1`; unit tests always mocked fetch | **Confirmed** (`deploy-staging.yml:544–560`: shell guard emits PENDING and `exit 0`; the matrix "has never executed against a deployed staging SHA", `clerk-exchange-contract-certification.md:50–53`) | Matrix is **19** journeys (closure doc's "18" is stale). Once the two prerequisites land the step turns certification-hard with zero skips — **partial provisioning fails loud**: J1 also needs `E2E_CLERK_MIGRATED_EMAIL/_PASSWORD`, J12 needs `STAGING_CLERK_SMS_JOURNEY→E2E_CLERK_SMS`. The default-fetch path *is* unit-tested at HEAD (added in `9a6c1ba`) |
| F7 | Production promotion is manual, digest-exact, staging-certified; mobile waiver input; SHA via health endpoint | **Confirmed** (`deploy-production.yml:18–34` inputs `git_sha`, `require_mobile`, `mobile_waiver_reason`; digest-vs-`staging-certified-${SHA}` gate :111–149; waiver hard-fails without a reason :279–297) | SHA proof exists **only for apps/web** (`/api/health` and `/api/ready` return `sha` from `GIT_SHA`); identity-svc health endpoints expose no SHA/version — its deployed build is not observable (WS-R3.4) |
| F8 | Flow + error taxonomy (all methods converge on the bridge; `clerk_key_invalid` 500, `identity_temporarily_unavailable` 502, `identity_review` 409, `session_write_failed` 500, `unauthorized` 401) | **Partially confirmed.** Convergence holds for the adult web surface: every method ends in `ExchangeRunner → POST /api/auth/clerk/session → identity-svc /api/auth/clerk/exchange` | `clerk_key_invalid` is the `code` inside 500 `exchange_failed`, not a top-level error. Convergence exceptions: mobile/Expo uses the cookieless passthrough `/api/auth/clerk/exchange` route; legacy mode and learner PIN bypass the bridge; `getSession`'s silent re-exchange calls identity-svc directly. Token freshness floor is 5 s (`MIN_REMAINING_SECONDS`, `verify.ts:58`) |

The red-team's diagnostic table (§"classify the live failure in under two
minutes") is endorsed as-is with one edit: read `clerk_key_invalid` from the
`code` field of a 500 `exchange_failed` envelope (with `deterministic:true`),
not from `error`.

---

## 2. WS-R0 — Operator recovery (run today, in this order)

Nothing in this workstream is closable from the repo. Each step has a
verification that does not trust the previous step.

### R0.1 Promote `9a6c1ba` to production — **operator**

A merge to `main` deploys nothing. Required chain (all gates verified in
`deploy-production.yml` / `deploy-staging.yml`):

1. A successful **Build & Publish Artifacts** run for `9a6c1ba` (release
   manifest + agent-certification scorecard artifacts must exist).
2. **Deploy — Staging** for `9a6c1ba` through its `certify` job, which mints
   the `staging-certified-9a6c1ba…` marker tags at the same digests
   (`deploy-staging.yml:593–614`).
3. Dispatch **Deploy — Production** with `git_sha=9a6c1ba…`. For an emergency
   web-only promotion with no bound mobile release: `require_mobile=false` +
   a non-empty `mobile_waiver_reason` naming the incident — the workflow
   hard-fails on an empty reason and records it in the job summary.
4. Migration 0228 must already be applied (`verify-identity-schema` verifies,
   never applies — dispatch `migrations.yml` first if needed).
5. Production GitHub Environment reviewer approves.

**Verify:** `GET https://<apex>/api/health` returns
`"sha": "9a6c1ba3a6ced69af063cdb07891926215c8baee"`. Then one real login with
DevTools open: `POST /api/auth/clerk/session` must appear in the Network tab
(the pre-fix bundle dispatched nothing).

### R0.2 Certify the production Clerk key — **operator**

Actions → **Seed Clerk secrets to Vault** → `environment: production`,
`mode: check`. The workflow proves publishable key, secret key, issuer, JWT
public key, and webhook secret all describe one live instance
(`clerk_verify_instance.py`, run in both modes before any write).

- Check fails → rerun `mode: seed` with correct production secrets (or
  `scripts/ops/reseed-clerk-key.ps1 -Environment production`), let External
  Secrets refresh, roll identity-svc.
- Do **not** accept `/ready` as proof: readiness gates only db + clerk
  schema (`health.ts:53–77`). Proof is (a) the boot-check metric
  `clerk_secret_key_check_total` outcome=ok on fresh pods, and (b) a fresh
  **unlinked-path** sign-in succeeding (linked users mask a dead key).

### R0.3 Do NOT adopt platform staff into customer Clerk — **policy (third round)**

An earlier revision of this plan directed operators to adopt the platform
administrator's Clerk identity with `--privileged-evidence`. That
instruction is WITHDRAWN: `pnpm auth:migrate:clerk` migrates CUSTOMER-side
adult identities only, and platform-plane operators must never hold a
customer-Clerk `identity_links` row. A platform operator who mistakenly
signs in through customer Clerk gets the wrong-surface resolution instead —
`403 platform_surface_required`, control-plane door, zero links, zero
tokens (third-round gap B). The `--privileged-evidence` rail remains for
genuinely privileged CUSTOMER roles (e.g. district admins pre-linked ahead
of tenant cutover), never for `PLATFORM_ADMIN_ROLES`.

### R0.4 The permanent platform access path — **operator/comms**

Platform administrators use `https://admin.aivolearning.com/login`
(identity-svc `/api/auth/admin-login`, forced MFA, host-only
`aivo_platform_session`) or the approved enterprise IdP via
`admin-sso-exchange`. This is the supported path — permanently, by
architecture (§4). Communicate explicitly that the customer sign-in cannot
and will not establish a control-plane session.

---

## 3. WS-R1 — Emergency containment: `platform_surface_required` — **EXECUTED** (historical instruction record)

Goal: a platform-plane identity can never be handed a customer session or a
customer dashboard route. Close the confused-deputy boundary at the source
(identity-svc), keep defense-in-depth at the BFF, and replace the redirect
loop with a terminal "Continue to the AIVO control plane" state.

**D1 — decision required first.** Middleware §4/§17
(`apps/web/src/middleware.ts:210–214`) says the customer app never *reveals*
the platform surface and never redirects **external** administrators to a
platform login. WS-R1 shows a control-plane pointer only after identity-svc
has verified a PLATFORM_ADMIN identity — disclosure to the staff member
themselves, not to outsiders. Recommended resolution: amend §17 with this
carve-out ("a verified platform-plane identity may be shown the control-plane
handoff; nothing is disclosed on any unauthenticated or customer-role path").
The alternative (generic terminal error, no pointer) is acceptable but
strictly worse for the operator experience; either way the loop dies.

### R1.1 identity-svc: refuse platform roles on the public exchange

- `services/identity-svc/src/routes/clerk-exchange.ts` — insert the gate
  after the deactivation check, before the tenant gate (:355–361), via the
  existing `refuse()` helper (:161):
  `403 { error: "platform_surface_required", next: <WEB_ADMIN_LOGIN_URL> }`,
  deterministic, no token minted. Role test via `isPlatformRole`
  (`packages/security/src/platform.ts`) so all nine platform-plane roles are
  covered, not just PLATFORM_ADMIN. Same gate on the invite-accept exchange
  path for symmetry.
- Reuse the existing external-pointer precedent:
  `WEB_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login"`
  (`services/identity-svc/src/routes/staff.ts:41`) — hoist to shared config
  rather than duplicating the literal.
- `services/identity-svc/src/lib/clerk-observability.ts:55–70` — add
  `"platform_surface_required"` to the `ExchangeFailureReason` union so
  `recordExchangeFailure` can label it.
- Tests (`services/identity-svc/tests/clerk-exchange.test.ts`): extend the
  403-family table (:960–961) with a pre-linked PLATFORM_ADMIN case. No
  existing test asserts a pre-linked PLATFORM_ADMIN exchange *succeeds*
  (the only PLATFORM_ADMIN tests are hostile-body injections, :711, :1096),
  so this refusal breaks nothing in the suite — add the success-refusal pair
  deliberately: platform role → 403, customer roles unaffected.

### R1.2 apps/web bridge: never write a platform session

- `apps/web/src/app/api/auth/clerk/session/route.ts` relays non-ok
  identity-svc envelopes verbatim (:192–202), so R1.1 needs **zero** bridge
  change to propagate. Still add the belt-and-braces check between
  `sessionFromClerkExchange` and `writeSession` (:205–209): if the resolved
  role is platform-plane, return the same 403 envelope and do **not** set
  `aivo_session`, do not expose the access token. This protects against any
  future identity-svc regression and covers `getSession`'s silent
  re-exchange path (`session.ts:141–168`), which bypasses the route.
- Same guard in the legacy path: `apps/web/src/lib/auth/actions.ts` —
  `VALID_ROLES` includes `platform_admin` (:52) and `signInWithRole` writes
  the session then redirects to `roleHome` (:189, :205). Either drop
  `platform_admin` from the customer surface entirely (preferred — the
  admin-login surface belongs to `apps/platform-admin`) or route it to the
  terminal handoff without writing a session. Also :277, :421, :561.

### R1.3 apps/web client: typed terminal card, no retry loop

- `apps/web/src/lib/auth/clerk-exchange-client.ts` — map the new 403 in the
  body switch (:188–200; today an unknown 403 safely degrades to the
  non-retrying `account_unavailable` card, so partial deploys fail safe).
  Extend `ExchangeFailureKind`/`ExchangeFailureReason` (:76–104) with a
  terminal `platform_surface_required` carrying the server-supplied `next`.
- `apps/web/src/components/auth/clerk/ExchangeRunner.tsx` — new terminal
  card in the render switch (:295–490): "Continue to the AIVO control
  plane", CTA = the `next` URL. Note `safeSameSitePath`
  (`signed-return.ts:42`, applied at client:400) strips external URLs from
  `session.next` — the control-plane URL must ride on the *failure* payload,
  which does not pass through `safeSameSitePath`; do not weaken the
  same-site validation for success payloads.
- i18n: new strings in all 10 locale files (`apps/web/messages/*.json`,
  lifecycle block pattern at `en.json:549–583`).
- Certified state matrix: add the row to
  `ExchangeRunner.state-matrix.test.tsx` (403 family at :257–277) **and**
  update the hard-coded test count in
  `docs/auth/clerk-exchange-contract-certification.md:19`.
- Mobile: `apps/mobile/src/clerkExchange.ts:266–278` — unknown 403 already
  maps to a safe non-retrying `forbidden` terminal. Add
  `platform_surface_required` to the known list only for tailored copy
  (mobile must **never** deep-link the control plane; copy directs to
  desktop).

### R1.4 apps/web routing: kill every loop entry at the definition

- `apps/web/src/lib/auth/roles.ts:31` — split `platform_admin` out of the
  `/admin` group. Do **not** return an absolute control-plane URL from
  `roleHome` (≈30 call sites feed it into `redirect()`/`router.replace`, and
  `sanitizeNext`/`safeSameSitePath` consumers assume same-site paths).
  Return a dedicated interstitial route instead, e.g. `/platform-handoff`:
  a minimal page (noindex, no customer chrome) rendering the same "Continue
  to the AIVO control plane" state, plus sign-out. Fixing the definition
  fixes all loop entries at once — `/signin` (:31), the marketing homepage
  (`(marketing)/page.tsx:60`), `route-guard.ts:24`, `signup`, `/context`,
  `RoleDenied` CTA, LTI session route, `ContextChooser`.
- Type the exhaustiveness: with the containment in R1.1/R1.2 a
  `platform_admin` customer session should be impossible; the interstitial
  is for stale cookies during rollout (see blast radius) and as a permanent
  safety net.

### Blast radius (verified)

Existing `platform_admin` `aivo_session` cookies survive up to 15 minutes
(access-token freshness window, `session.ts:145`), then the silent
re-exchange refuses and `getSession` returns `null` → signed out cleanly.
During those ≤15 min the interstitial from R1.4 is what they see instead of
the loop. No customer role is touched: the gate keys on
`isPlatformRole`, which excludes district/school/sped roles by construction
(`CUSTOMER_ADMIN_ROLES` unchanged).

### Rollout order within WS-R1

R1.4 + R1.3 (web-only; kills the loop even before the server gate) → R1.1
(identity-svc gate) → R1.2 (bridge + legacy hardening). Each step is
independently shippable and independently safe; the client's unknown-403
fallback means R1.1 may also land first without stranding users.

---

## 4. WS-R2 — RETIRED: the control plane stays on AIVO authentication

This workstream originally designed (and a later round built, dark) a
dedicated Clerk rail for `apps/platform-admin`. The third red-team round
reversed that direction, and the reversal is correct: ADR 0022 scopes Clerk
to CUSTOMER adult authentication, and the platform-separation specification
defines the control plane as an isolated AIVO-authenticated application —
distinct host, cookie, audience, forced AIVO MFA, Cloudflare Access
boundary. A second authentication authority on the control plane added
ambiguity and accidental-enablement risk (and the platform CSP would have
blocked Clerk's external origins anyway) without adding any capability the
existing rails lack.

The platform-Clerk subsystem was therefore REMOVED in full (exchange route,
BFF bridge, UI mount, binding cookies, session fields, helm/k8s flags, J22
lane). The control plane's two supported flows are, permanently:

```text
AIVO work email/password
    → identity-svc /api/auth/admin-login
    → identity-svc MFA (forced for every platform role)
    → host-only, audience-pinned aivo_platform_session
    → /platform

Approved enterprise IdP
    → platform-admin OIDC BFF validation
    → identity-svc /api/auth/admin-sso-exchange (x-internal-key)
    → platform role enforcement (no JIT provisioning)
    → isolated platform session
```

A platform operator who mistakenly authenticates on ANY customer surface
gets the typed `platform_surface_required` handoff — with no customer
session, no token, and (for customer Clerk) no identity link created
(wrong-surface resolution, third-round gap B).

Cloudflare Access (D3) remains the outstanding hardening for this plane:
apply `infra/cloudflare/platform-admin-access.tf` and flip
`CF_ACCESS_ENFORCE=true` per overlay.

---

## 5. WS-R3 — Release-gate corrections — **EXECUTED** except R3.1 (historical instruction record)

### R3.1 Light the staging Clerk journey lane — **operator**

Provision the repo secret `STAGING_FIXTURE_AUTH_TOKEN` and repo variable
`STAGING_CLERK_TEST_MODE=1`. The step then flips from PENDING to
certification-hard (`E2E_REQUIRE_STAGING_CREDS=1`, `MIN_JOURNEYS=21`, zero
skips). **Provision the whole set at once** or the step fails loud rather
than skipping: J1 needs `E2E_CLERK_MIGRATED_EMAIL`/`_PASSWORD`, J12 needs
`STAGING_CLERK_SMS_JOURNEY→E2E_CLERK_SMS=1` (or descope J12 explicitly
before lighting the lane).

### R3.2 New required journeys — **build**

Extend `e2e/tests/staging/clerk-adult-journeys.spec.ts` and bump
`MIN_JOURNEYS` (`deploy-staging.yml:560`):

- **J20** — an UNLINKED platform operator (verified email only — platform
  staff never hold a customer Clerk link) completes Clerk sign-in on the
  customer app: `403 platform_surface_required` with the control-plane
  handoff card, `expectedLinks: 0`, no `aivo_session` cookie, no customer
  dashboard route reachable. (Shipped; the earlier pre-linked draft was
  reworked in round 3 — a pre-linked seed hid the unlinked-resolution
  defect.)
- **J21** — a platform operator's VALID password credentials through the
  real customer district form: `403 platform_surface_required`, the
  handoff interstitial, and no `aivo_session` (shipped in the second
  round; the earlier draft's J21 platform-Clerk journey was retired with
  the rail).
- The red-team's other required journeys are already present: real-Chromium
  default `fetch` with a server-side dispatch assertion (core lane +
  `9a6c1ba` regression test), linked parent (J1/J17), unlinked legacy parent
  review (J11), deterministic `clerk_key_invalid` (fault rows in
  `exchange-contract-live.spec.ts`), linked-user-no-profile-fetch (J5/J15),
  refresh/sign-out invalidation (J16/J17), exact-SHA promotion proof
  (staging-certified marker + `/api/health` sha).

### R3.3 Update stale certification records — **build**

The closure, certification, workflow, and spec journey counts had drifted
(18/19 at the baseline). Reconciled — everything now says 21.

### R3.4 Make identity-svc's deployed build observable — **build**

Add the build SHA to identity-svc health output (mirror the web pattern:
Dockerfile `ARG GIT_COMMIT → ENV GIT_SHA`, expose via
`composeHealth`/`/healthz`). Today "does production identity-svc serve the
fix" is unanswerable from the outside — that gap is exactly why the F3
incident needed guesswork.

### R3.5 Guard the `identity_links` SQL ban — **build, small**

The ban is prose-only. Add the cheapest durable guard: a CI grep that fails
on `INSERT INTO identity_links` outside the migration/CLI allowlist, or a DB
trigger raising unless a session flag set by the CLI is present. Scope to
one afternoon; do not gold-plate.

### R3.6 Wire the journey-manifest validator — **build, small**

`scripts/ci/check-journey-manifest.mjs` is invoked by no workflow (the hard
gates are `MIN_JOURNEYS` + the specs). Wire it into `e2e.yml` or the
journey-evidence job so the manifest cannot silently drift from the specs.

---

## 6. WS-R4 — Retire the latent unbound-fetch replicas — **EXECUTED** (historical instruction record)

The F1 shape (native `fetch` stored on an object, invoked method-style)
survives in four Node-only sites — safe under undici today, a browser
incident tomorrow:

| Site | Priority |
|---|---|
| `packages/ops-alerts/src/client.ts:65,150` | **High** — shared package, could reach a browser bundle |
| `services/problem-session-svc/src/services/problem-session-client.ts:49,60,77,93` | Low |
| `services/audit-svc/src/services/audit-client.ts:55,73` | Low |
| `services/integration-svc/src/pipeline/load.ts:36` | Low |

Fix: the arrow-wrapper idiom already standard in
`apps/web/src/server/services/integrations/remote.ts:39–42`. Then add an
ESLint guard (e.g. `no-restricted-syntax` for `fetch` as a bare property
value / class-property default) so the pattern cannot return. Bare
local-variable defaults (`const f = opts.fetch ?? fetch; f(url)`) are *not*
hazards (undefined receiver → global) and must not be churned.

---

## 7. Decisions required before/while building

| # | Decision | Recommendation |
|---|---|---|
| D1 | §17 carve-out: may a *verified* platform-plane identity be shown the control-plane handoff on the customer surface? | **Yes** — disclosure is to authenticated staff only; unauthenticated and customer-role paths keep the non-disclosing 404. Without it, WS-R1 ships with a generic terminal card (loop still dies) |
| D2 | Should the boot-time Clerk key check gate readiness? | **No** — keep advisory (an api.clerk.com blip must not evict pods; the design comment is right). Rely on `ClerkSecretKeyRejected` first-occurrence page + the deterministic `clerk_key_invalid` fault + R0.2's certification workflow |
| D3 | Apply the Cloudflare Access terraform and flip `CF_ACCESS_ENFORCE=true`? | **Yes** — the outstanding hardening for the AIVO-authenticated control plane; app-level auth remains the enforced boundary meanwhile |
| D4 | Force-revoke existing platform_admin customer sessions at WS-R1 deploy, or let them age out? | **Age out** — the window is ≤15 min and lands on the interstitial, not the loop. A revocation sweep is not worth the machinery |
| D5 | Mobile copy for `platform_surface_required`? | **Yes, copy-only** — never deep-link the control plane from mobile |

---

## 8. Sequencing and acceptance

```text
Day 0 (operator):  R0.1 promote → R0.2 certify key → R0.4 comms
                   (R0.3 adoption WITHDRAWN, third round — platform staff
                    are never adopted into customer Clerk)
Day 0–2 (build):   WS-R1 (D1 decided; R1.4+R1.3 → R1.1 → R1.2)   [shipped]
Day 2+ (operator): R3.1 light the journey lane (full secret set);
                   INTERNAL_SERVICE_KEY reaches web-platform-admin-secrets
                   declaratively (Vault field + ESO — no manual step)
Week 1 (build):    R3.2 J20/J21, R3.3–R3.6, WS-R4, round-3 gaps A–H [shipped]
Week 2+ :          production migration sequence (§8, 9 steps) → D3 (CF Access)
```

Acceptance, one line each (updated after the third round):

1. **R0** `GET /api/health` on production returns the promoted SHA; a fresh
   unlinked-parent sign-in reaches the parent dashboard; the platform
   admin signs in at `admin.aivolearning.com` with AIVO credentials + MFA
   (completed through the internal-key-gated door — never customer Clerk).
2. **R1/round 3** ANY platform identity — linked or UNLINKED — presenting on
   ANY customer door (Clerk exchange, public login, district login,
   SAML/OIDC, Google, invite acceptance, MFA/WebAuthn completion) receives
   the one typed contract `403 {error: "platform_surface_required", next}`,
   no `aivo_session`, no access token, no link/ledger write, and the audit
   row; district/school/sped customer logins are byte-identical to before.
3. **R3** `deploy-staging` journey-evidence runs all 21 journeys, zero
   skips, as a hard gate for the `staging-certified-<sha>` marker; a waived
   run mints only `staging-certified-with-clerk-waiver-<sha>`, which
   production accepts solely via `accept_clerk_waiver=true` + a recorded
   `clerk_waiver_ticket`.
4. **Rollback** With `AUTH_PROVIDER=legacy`, every Clerk-backed
   `aivo_session` is refused immediately (no un-revocable tail), plain
   legacy sessions keep working, and the bridge answers 503.

### Production customer-migration sequence (operator, 9 steps)

Each step has a stop/rollback: at ANY point, `AUTH_PROVIDER=legacy` +
tenant policies back to `legacy` ends the exposure (Clerk-backed cookies
die immediately — gap E), with nothing deleted.

1. **Preflight** — production `/api/health` `sha` equals the promoted
   `staging-certified-<sha>` digest (no waiver marker). The COMMITTED
   production manifests pin `AUTH_PROVIDER=dual` (fifth red-team round:
   `infra/helm/aivo-service/values-production.yaml` and the web production
   overlay both carry `dual` — production is NOT `legacy`, and this
   sequence must not assume it is; the only path back to `legacy` is the
   reviewed flip-back in `docs/auth/clerk-rollback-runbook.md` §2). Verify
   instead: every `tenants.auth_provider` is still `legacy` (per-tenant
   policy closed), `CLERK_MIGRATION_ENABLED` unset/false,
   `web-platform-admin-secrets` carries `INTERNAL_SERVICE_KEY` (round 3)
   and the platform-admin pod is Ready.
2. **Certify the production Clerk key** (R0.2) — run the key-certification
   workflow against the production instance; record the evidence; the
   deterministic `clerk_key_invalid` fault page stays wired.
3. **Confirm the committed `dual` posture** on identity-svc + web (the
   `dual` flip is already in the committed manifests — see step 1) with
   every `tenants.auth_provider` still `legacy` — legacy logins
   byte-identical, the exchange enforces per-tenant policy (still closed),
   typed wrong-surface contracts spot-checked on the live doors.
4. **Dry-run the migration CLI** (`pnpm auth:migrate:clerk`, dry-run
   default) — review ledger plan counts and confirm the plan contains ZERO
   `PLATFORM_ADMIN_ROLES` identities (customer-side adults only, per the
   amended ADR and the withdrawn R0.3 adoption).
5. **Execute the CLI for the pilot cohort** (B2C family tenants first) —
   argon2id digests imported without plaintext, ledger checkpoints
   verified, `identity_links` spot-checked against the ledger.
6. **Cut over the pilot tenants** (`tenants.auth_provider = 'clerk'`) —
   run the production smoke of the journey matrix's invariants (parent
   sign-in, wrong-surface refusals, J18-style isolation); watch the
   exchange fault metrics and the `PLATFORM_SURFACE_REFUSED` /
   `ADMIN_LOGIN_FAILURE(platform_surface)` audit streams (steady state:
   zero).
7. **Progressive tenant migration** — remaining B2C, then opted-in
   district tenants individually (district staff arrive via invitations or
   the ledger, never identifier match; SSO/SCIM tenants stay on their
   existing rails throughout).
8. **Open public parent bootstrap** (`CLERK_PARENT_SIGNUP_ENABLED=true`)
   once support runbooks are live. `CLERK_MIGRATION_ENABLED` stays FALSE in
   production — resolution remains links/ledger/invitations (+ the
   PARENT-only identifier path only if that flag is ever deliberately
   revisited).
9. **Retirement review** — after the rollback window with zero unexplained
   refusal-audit events: retire legacy password login per migrated tenant
   (hashes retained per ADR), keep `dual` until the final tenant cutover,
   then schedule the legacy-door retirement decision as its own change.

---

## 9. What this plan deliberately does not do

- No Clerk removal, no identity-svc removal, no re-implementation of
  credential flows (red-team decision, endorsed).
- No `roleHome("platform_admin")` → absolute-URL quick fix (breaks ~30
  same-site call-site assumptions and still cannot mint the control-plane
  session).
- No readiness-gating on the Clerk key check (D2), no shared
  `.aivolearning.com` cookie, no customer-session reuse on the control
  plane, no email/phone auto-adoption for privileged roles — each re-checked
  and reaffirmed against the source at `9a6c1ba`.

---

## Validation record (tenth round — final branch head)

Filled by the final validation pass; every total below was produced against
the exact SHA named here, never copied from an earlier round.

**Tested SHA:** `f577767a90696c829156fc9c26c167d5f524e124` — the round-10
code head this record certifies. (This validation record itself lands in
the docs-only commit immediately following it; no source, test, workflow
or manifest file differs between the two.)

**GitHub Actions (push run at the tested SHA):**
<https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/32612728305>
— run #1777, event `push`, conclusion **success**; every job green:
`verify` (typecheck incl. frozen contract schemas, lint, all static gates
— including the NEW step-up operation registry gate — the full monorepo
vitest sweep, unit-coverage floor, i18n parity, the complete `turbo build`
of every app/service at 4 GB heap, and the family-svc OpenAPI coverage
gate), `billing-integration` (the full eight-suite DB-backed chain —
billing, learning, tutor, comms, integration, identity, data-governance,
research — plus curriculum source-sync, the curriculum Postgres store
roundtrip and the ai-svc ledger, completing in ~21 minutes under the
55-minute cap), `migration-cycle` (journal snapshot → up → verify → down →
verify → up across packages/db, apps/web and every service-local chain,
then the billing + identity suites on the cycled DB), `infra-integration`
(real Redis + NATS/JetStream + the blocking web event-chain E2E),
`model-program-integration`, `release-gate` (zero-tolerance auditors +
tutor agent gates), `agent-eval` (live-model scorecard uploaded at this
exact SHA), and every `python-validate` lane + `ml-validate`.

**Clerk customer journey matrix (21 journeys):** the journey manifest gate
(verify) holds the matrix at exactly 21 customer journeys with
`MIN_JOURNEYS=21` and J20 pinned as the UNLINKED platform operator
asserting `403 platform_surface_required`; the certification-marker
invariants gate is green. The staging execution lane runs under the
policy of §5/R3.1: with staging Clerk credentials provisioned it is
non-skippable, and until then only the recorded
`STAGING_CLERK_MATRIX_WAIVER` path exists, which mints the
`staging-certified-with-clerk-waiver-<sha>` marker that production
deployment refuses by default (ticket + expiry + environment approval to
admit). No journey was removed, weakened or waived by this round.

**Local battery at the tested SHA (all green, run before the push):**

| Suite | Result |
|---|---|
| identity-svc full suite (`node --test`, real Postgres, frozen assessment bank imported) | **654 pass / 0 fail** |
| apps/web vitest (unit, contract, e2e, route — incl. the NEW token-family-rejection suite) | **2528 pass / 0 fail** (293 files) |
| apps/platform-admin vitest (incl. rewritten step-up handoff + BFF grant-handling suites) | **271 pass / 0 fail** (32 files); `tsc` clean on BOTH `tsconfig.json` and `tsconfig.tests.json` |
| data-governance-svc vitest (incl. the NEW DSAR erasure verify-internal gate tests) | **90 pass / 2 skipped** |
| admin-svc `node --test` (stubbed identity verify-internal) | **pass / 0 fail** |
| @aivo/security package tests + build | **0 fail** |
| enterprise-core vitest | **67 pass** |
| apps/web lint (next lint + admin-no-mock + api-no-fabricated-success) | clean |
| apps/platform-admin lint | clean |
| step-up operation registry gate (`scripts/check-step-up-operations.mjs`) | **21 console literals verified, 22 registered operations, 18 backend scope pins hold** |
| identity-svc / admin-svc / tutor-svc / billing-svc `tsc --noEmit` | clean |

**What this certifies:** the round-10 state in "Current state" statements
1–13 — Clerk customer-only; the AIVO-authenticated platform control plane;
stable `sid` session binding; explicit `access`/`step_up` token families
enforced at BOTH shared-verifier chokepoints (`@aivo/security verifyJWT`
and apps/web `verifyServiceToken`); namespaced `stepUpCtx`; the atomic
locked step-up finalization; verify-internal delegation for every
peripheral consumer including DSAR `data:erase` erasure with no operator
exemption; the typed high-risk operation registry with its CI gate; the
explicit single-use grant handoff with no session-parked step-up token;
and the honest-factor step-up UX.
