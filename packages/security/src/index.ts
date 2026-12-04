import { assertWorkforceTokenFamily } from "./workforce-token-family.js";
import { verifySupportRead, type SupportReadRequest } from "./support-read.js";
import * as jose from "jose";
import * as fs from "fs";
import * as path from "path";

export interface JWTPayload {
  sub: string;
  tenantId: string;
  role: string;
  /**
   * Explicit token family (ninth red-team round). Access tokens carry
   * "access"; step-up grants carry "step_up". `verifyJWT` refuses any
   * token whose `token_use` is present but not "access" unless the caller
   * explicitly opts into exchange-token verification, so a StepUpJWT (or
   * any other purpose-carrying artifact) can never be presented as an
   * Authorization bearer. Absent only on pre-rollout access tokens and
   * BFF re-mints from sessions established before the rollout.
   */
  token_use?: "access" | "step_up";
  /**
   * Stable login-session id (ninth red-team round): the sessions row id
   * (or `clerk:<clerk session id>` for Clerk-backed sessions). Survives
   * access-token refresh and BFF re-mints within the same login session;
   * a different login session always carries a different sid. Step-up
   * challenges and grants bind to it.
   */
  sid?: string;
  /** Authentication method references established at login (RFC 8176-style). */
  amr?: string[];
  /** Assurance level established at login ("aal1"/"aal2"). */
  acr?: string;
  /** Epoch seconds when the primary authentication completed. */
  auth_time?: number;
  permissions?: string[];
  /**
   * Every role the user may act as (ADR 0020 — single shell, multi-role):
   * `role` plus any `user_roles` rows. When present, `checkActiveRole`
   * validates the active-role header against this set; absent ⇒ `[role]`.
   */
  availableRoles?: string[];
  /**
   * Every school this user is actively assigned to via the
   * `school_admin_assignments` table (ADMIN-SCOPE-001 / sections 5 + 7 of
   * the admin-review plan). The legacy `schoolId` claim remains the
   * "primary" school for wire-compat; `availableSchoolIds` carries the
   * FULL set so a multi-school SCHOOL_ADMIN / SPED_LEAD can switch
   * scope. Absent / empty for users with no school assignments.
   */
  availableSchoolIds?: string[];
  /**
   * The primary SCHOOL RECORD id (`schools.id`, minted from
   * `users.school_id`) for school-scoped roles. This is a CAMPUS identity,
   * never the tenant: `tenantId` names the customer organization and the
   * two must never be assumed equal (school-scope canonicalization —
   * docs/school-scope-canonicalization.md). Consumers that act on a school
   * id still re-verify against the durable assignments server-side.
   */
  schoolId?: string;
  email?: string;
  name?: string;
  /**
   * LEARNER tokens only: the learners-ROW id this session acts for.
   * pin-login mints `sub` as the learner's users.id while relationship
   * tables (learner_teachers, quiz_submissions, homework_assignments…)
   * key on learners.id — consumers must accept either identity.
   */
  learnerId?: string;
  impersonatedBy?: string;
  /**
   * Impersonation claims (Sprint 9 — Secure "View As"). When `imp === true`
   * this is an impersonation token: `sub` is the impersonated user, `act` is
   * the acting admin's user id, and authorization for reads uses the
   * impersonated user's roles. Writes are blocked unless `imp_writes_ok` is
   * true AND the target route is on the service's write allowlist. `imp_exp`
   * is the impersonation hard expiry (epoch seconds, ≤ token exp, capped at
   * 30 min). These travel inside the signed JWT, so they cannot be forged.
   */
  act?: string;
  imp?: boolean;
  imp_exp?: number;
  imp_writes_ok?: boolean;
  imp_reason?: string;
  /** Impersonation session id (FK to impersonation_sessions). */
  imp_sid?: string;
}

/**
 * Which authentication surface issued a challenge (red-team round 3).
 * Completion doors enforce it: the public customer doors refuse "platform"
 * challenges, and the internal-key-gated platform door accepts ONLY them —
 * a challenge minted on one plane can never be completed on the other.
 */
export type AuthSurface = "customer-public" | "customer-enterprise" | "platform";

/** Short-lived MFA challenge token claims. */
export interface MfaChallengeJWT {
  sub: string;
  tenantId: string;
  role: string;
  email?: string;
  purpose: "mfa";
  mfaMethod: "email" | "totp" | "webauthn";
  /** Surface that issued this challenge; absent only on pre-rollout tokens. */
  authSurface?: AuthSurface;
  /**
   * How the PRIMARY authentication that opened this challenge was performed
   * (ninth red-team round): "password" for a password login, "google" for a
   * Google-federated login, etc. The completion door stamps the session's
   * amr/provider from this instead of hard-assuming a password — a
   * Google-then-MFA session must not claim "pwd". Absent ⇒ "password".
   */
  provider?: string;
  /**
   * One-time challenge id (seventh red-team round): the completion doors
   * consume it atomically with the mint, so one challenge can never mint
   * two sessions. Optional only for pre-rollout tokens, which die within
   * the 15-minute TTL — completion fails closed on a missing jti.
   */
  jti?: string;
}

/** WebAuthn challenge token claims (registration or assertion). */
export interface WebauthnChallengeJWT {
  sub: string;
  tenantId: string;
  role: string;
  email?: string;
  purpose: `webauthn-${"register" | "login" | "step-up"}`;
  challenge: string;
  /** Carried over from the MFA challenge that opened the ceremony. */
  authSurface?: AuthSurface;
  /**
   * One-time ceremony id (sixth red-team round): the login verify door
   * durably consumes it inside the mint transaction, so the same signed
   * assertion can never mint twice — the counter CAS alone cannot stop
   * replays from authenticators that always report counter 0.
   */
  jti?: string;
  /**
   * The jti of the challenge that OPENED this ceremony (seventh red-team
   * round): an MfaChallengeJWT jti for login ceremonies, a
   * StepUpChallengeJWT jti for step-up ceremonies. The verify doors
   * require it and consume the parent atomically with the completion, so
   * one parent challenge yields at most one ceremony completion.
   */
  parentChallengeJti?: string;
  /**
   * For step-up ceremonies only: the exact scope the ceremony was
   * initiated for. The step-up verify door refuses a ceremony paired
   * with a different scope's challenge (proof-to-scope binding).
   */
  scope?: string;
  /**
   * Primary-auth provider carried from the MFA challenge that opened this
   * login ceremony (ninth red-team round), so the completed session's amr
   * is honest ("oidc" for a Google login, never "pwd"). Absent ⇒
   * "password". Unused for step-up/register ceremonies.
   */
  provider?: string;
}

/**
 * Sensitive-operation scopes that require step-up re-authentication
 * before the operation is allowed (Sprint 3).
 */
export type StepUpScope =
  | "tenant:delete"
  | "tenant:suspend"
  | "user:delete"
  | "user:impersonate"
  | "role:change"
  | "brain:reset"
  | "data:export"
  | "config:update"
  | "district:create"
  | "district:admin-mgmt"
  | "pilot:create"
  | "account:link"
  // Customer-side org identity administration (admin enterprise design 03/09,
  // packets A7/A8): SSO enforcement/rollback and SCIM token issue/rotate/
  // revoke are high-risk org operations with their own scopes, so a grant
  // minted to enforce SSO cannot be replayed to mint a SCIM token.
  | "org:sso"
  | "org:scim"
  // AIVO Focus platform ops (Phase 19): cross-tenant remote release and
  // device quarantine act on a child's protected session from the control
  // plane — their own scope so no other grant can be replayed into them.
  | "focus:release"
  // DSAR right-to-erasure fulfillment (round 10): irreversibly destroys a
  // subject's data across every service. Its own scope so a data:export
  // grant (reversible, read-only) can never be replayed into an erasure —
  // and vice versa.
  | "data:erase"
  // P6 (D05): publishing a content pack makes it servable to learners
  // platform-wide. Its own scope so no other grant (dsar.erase, compliance
  // export, config) can be replayed into a publication — and vice versa.
  | "content:publish"
  // WS4 (redesign addendum C3/C7): a district or school admin ending a
  // staff member's access (deactivate). Its own scope so a grant minted to
  // revoke access cannot be replayed into user deletion, a role change or
  // district-admin management — and vice versa.
  | "access:revoke"
  // Round-2 S2: publishing or revoking a price campaign changes what
  // customers are charged. Its own scope so a grant minted for a billing
  // config change (config:update) cannot be replayed into a pricing change,
  // and vice versa.
  | "pricing:publish"
  // RT-08 sales workflow: issuing a priced quote to a customer and
  // commercially authorizing an order (payment confirmed / net terms
  // approved) are the two commitments a deal makes. Each has its own scope
  // so a grant minted for one can never be replayed into the other, nor
  // into config, billing or access operations.
  | "quote:issue"
  | "order:authorize"
  // RT-08: suspending or resuming a customer's order suspends or restores
  // its enterprise contract (access to contract-governed entitlements). Its
  // own scope, shared only by the suspend/resume pair.
  | "order:suspend"
  // Signing an IEP (or consenting through a signature) is a legal act by a
  // named person. Its own scope so the grant proves a fresh factor for THIS
  // act: no administrative grant can be replayed into a signature, and a
  // signing grant authorizes nothing else. Any signed-in signer — guardian,
  // eligible student, team member — may complete it for themselves.
  | "iep:sign";

export * from "./audit-chain.js";
export * from "./ip-allowlist.js";
export * from "./password-policy.js";
export * from "./flags.js";
export * from "./roles.js";
export * from "./permissions.js";
export * from "./learner-permissions.js";
export * from "./learner-pin-policy.js";
export * from "./brain-lens.js";
export * from "./platform.js";
export * from "./platform-capabilities.js";
export * from "./staff-policy.js";
export * from "./workforce-context.js";
export * from "./operator-provisioning.js";
export * from "./internal-service-token.js";
export * from "./timing-safe.js";
export * from "./api-docs.js";
export * from "./metrics-scrape.js";
export * from "./service-client.js";
export * from "./pseudonym.js";
export * from "./receipt-signing.js";

export const STEP_UP_SCOPES: readonly StepUpScope[] = [
  "tenant:delete",
  "tenant:suspend",
  "user:delete",
  "user:impersonate",
  "role:change",
  "brain:reset",
  "data:export",
  "config:update",
  "district:create",
  "district:admin-mgmt",
  "pilot:create",
  "account:link",
  "org:sso",
  "org:scim",
  "focus:release",
  "data:erase",
  "content:publish",
  "access:revoke",
  "pricing:publish",
  "quote:issue",
  "order:authorize",
  "order:suspend",
  "iep:sign",
] as const;

/**
 * Short-lived challenge issued by `/api/auth/step-up/initiate`. The client
 * presents proof of the requested factor and exchanges it for a `StepUpJWT`.
 */
export interface StepUpChallengeJWT {
  sub: string;
  /**
   * Acting tenant of the DB-derived context, or null for tenant-less
   * platform operators (ninth red-team round: an absent platform tenant
   * is null end-to-end — never coerced to "").
   */
  tenantId?: string | null;
  role: string;
  purpose: "step-up-challenge";
  scope: StepUpScope;
  factor: "webauthn" | "totp" | "email";
  /** Random nonce; for WebAuthn it is also the assertion challenge. */
  nonce: string;
  /** Surface of the caller when the challenge was issued (red-team round 3). */
  authSurface?: AuthSurface;
  /**
   * One-time challenge id (seventh red-team round): consumed atomically
   * when the proof succeeds — one challenge yields at most one step-up
   * token. Optional only for pre-rollout tokens (5-minute TTL);
   * verification fails closed on a missing jti.
   */
  jti?: string;
  /**
   * Stable login-session binding (ninth red-team round, replacing the
   * raw-bearer sha256 of round 8, which broke on legitimate token
   * refresh): the `sid` of the access token that initiated the
   * challenge. Verification requires the completing bearer to carry the
   * SAME sid — a different login session can never complete it, while a
   * refreshed/re-minted token of the same session can.
   */
  sid?: string;
}

/**
 * Token that proves the caller completed a step-up challenge for a given
 * scope within the last 5 minutes. Presented via `x-step-up-token` header.
 */
export interface StepUpJWT {
  sub: string;
  purpose: "step-up";
  /**
   * Explicit token family (ninth red-team round). Always "step_up" on
   * newly issued grants; validators REQUIRE it, and `verifyJWT`'s default
   * access policy refuses the token as an Authorization bearer.
   */
  token_use?: "step_up";
  scope: StepUpScope;
  /** The factor that ACTUALLY completed the challenge — "recovery" when a
   *  recovery code was used as the fallback (seventh red-team round: the
   *  token must never claim a stronger factor than the one presented). */
  factor: "webauthn" | "totp" | "email" | "recovery";
  /**
   * NAMESPACED authorization context (ninth red-team round): the DB-derived
   * tenant/role the step-up was completed in. Deliberately NOT the
   * canonical access-token `tenantId`/`role` claim names, so a validator
   * that reads those claims off a bearer finds nothing here — the token is
   * structurally useless as an access token. `tenantId` is null for
   * tenant-less platform operators.
   */
  stepUpCtx?: { tenantId: string | null; role: string };
  /** Unique token id used by `requireStepUp` to enforce single-use replay protection. */
  jti?: string;
  /**
   * Stable login-session binding (ninth red-team round, replacing the
   * raw-bearer sha256 of round 8): the `sid` of the session that completed
   * the challenge. Consumers compare it against the sid of the CURRENT
   * verified access token, so the grant survives a legitimate token
   * refresh but never transfers to a different login session.
   */
  sid?: string;
  /** Method references proven by THIS exchange (e.g. ["pop","mfa"]). */
  amr?: string[];
  /** Assurance level proven by this exchange ("aal2"). */
  acr?: string;
}

let privateKey: jose.CryptoKey | Uint8Array;
let publicKey: jose.CryptoKey | Uint8Array;

/**
 * Current-state authority check for ACCESS tokens (owner-approved R7).
 *
 * A valid signature proves only what was true when the token was minted. A
 * service that owns the identity store installs a check at boot
 * (`installPlatformAuthority(db)` in `@aivo/db`); `verifyJWT` then awaits it
 * for every access-token verification, after the signature, issuer,
 * impersonation and token-family checks. The check may throw (the token is
 * refused: every bearer validator maps a verifyJWT throw to 401) and may
 * narrow mutable claims in place (it filters `availableRoles`). Exchange
 * verifications (`tokenUse: "exchange"`) never consult it.
 *
 * Process-global by design: every validator in a service (fastify-auth,
 * capability guards, route-local `verifyJWT` calls) goes through this one
 * chokepoint. Services that install nothing keep signature-only behavior.
 */
export type AccessTokenAuthorityCheck = (payload: Record<string, unknown>) => Promise<void>;
let accessTokenAuthority: AccessTokenAuthorityCheck | undefined;

/**
 * Install (or, with `undefined`, remove) the access-token authority check.
 * Returns a function that restores the previously installed check, so a test
 * can scope an installation to itself.
 */
export function installAccessTokenAuthority(
  check: AccessTokenAuthorityCheck | undefined,
): () => void {
  const previous = accessTokenAuthority;
  accessTokenAuthority = check;
  return () => {
    accessTokenAuthority = previous;
  };
}

/** True when a service has installed an access-token authority check. */
export function accessTokenAuthorityInstalled(): boolean {
  return accessTokenAuthority !== undefined;
}

export async function initKeys() {
  const privPem = process.env.JWT_PRIVATE_KEY;
  const pubPem = process.env.JWT_PUBLIC_KEY;

  if (privPem && pubPem) {
    privateKey = await jose.importPKCS8(privPem, "RS256");
    publicKey = await jose.importSPKI(pubPem, "RS256");
    return;
  }

  const keyDir =
    process.env.JWT_KEY_DIR || path.resolve(process.cwd(), "..", "..", ".local", "jwt-keys");
  const privPath = path.join(keyDir, "private.pem");
  const pubPath = path.join(keyDir, "public.pem");

  try {
    if (fs.existsSync(privPath) && fs.existsSync(pubPath)) {
      const privFile = fs.readFileSync(privPath, "utf8");
      const pubFile = fs.readFileSync(pubPath, "utf8");
      privateKey = await jose.importPKCS8(privFile, "RS256");
      publicKey = await jose.importSPKI(pubFile, "RS256");
      return;
    }
  } catch {
    /* ignore — fall through to regenerate keys */
  }

  // Reaching here means no keys were provided via env or key-dir. Generating an
  // ephemeral in-memory keypair is fine for dev/test, but in production it would
  // silently mint tokens with a throwaway key that dies on restart (invalidating
  // every session on each deploy) and differs per replica (tokens rejected by
  // any service holding the real public key). Fail closed instead.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "@aivo/security initKeys: JWT signing keys are not configured. Set JWT_PRIVATE_KEY + " +
        "JWT_PUBLIC_KEY (or provide private.pem/public.pem in JWT_KEY_DIR). Refusing to " +
        "auto-generate an ephemeral keypair in production.",
    );
  }
  console.warn(
    "[@aivo/security] No JWT keys configured — generating an ephemeral RS256 keypair for this " +
      "process (non-production only). Tokens will not survive a restart or work across replicas.",
  );

  const { privateKey: priv, publicKey: pub } = await jose.generateKeyPair("RS256", {
    extractable: true,
  });
  privateKey = priv;
  publicKey = pub;

  try {
    fs.mkdirSync(keyDir, { recursive: true });
    const privPemOut = await jose.exportPKCS8(priv as jose.CryptoKey);
    const pubPemOut = await jose.exportSPKI(pub as jose.CryptoKey);
    fs.writeFileSync(privPath, privPemOut, { mode: 0o600 });
    fs.writeFileSync(pubPath, pubPemOut, { mode: 0o644 });
  } catch {
    /* ignore — best-effort key persistence */
  }
}

export async function signJWT<T extends object = JWTPayload>(
  payload: T,
  expiresIn = "15m",
): Promise<string> {
  if (!privateKey) await initKeys();
  return new jose.SignJWT(payload as unknown as jose.JWTPayload)
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .setIssuer("aivo:identity-svc")
    .sign(privateKey);
}

export interface VerifyJWTOpts {
  /**
   * Which token family the caller expects (ninth red-team round).
   *
   * - `"access"` (the DEFAULT): the caller is an Authorization-bearer
   *   validator. Tokens that carry ANY `purpose` claim (step-up grants,
   *   MFA/step-up challenges, WebAuthn ceremonies, enroll tokens, OIDC
   *   transaction tokens) or a `token_use` other than "access" are
   *   REFUSED — a StepUpJWT presented as a bearer fails everywhere,
   *   at the one chokepoint every service already goes through.
   *   Tokens with neither claim (pre-rollout access tokens and BFF
   *   re-mints from pre-rollout sessions) still verify; new access
   *   tokens carry `token_use: "access"` explicitly.
   * - `"exchange"`: the caller verifies a purpose-carrying exchange
   *   artifact and checks `purpose`/`token_use` itself — the family
   *   policy is skipped (signature/issuer checks still apply).
   */
  tokenUse?: "access" | "exchange";
  impersonationRequest?: SupportReadRequest;
  /** Only a workforce owning route that independently rechecks live session and object authority may opt in. */
  acceptWorkforceAccess?: boolean;
}

export async function verifyJWT<T = JWTPayload>(
  token: string,
  opts: VerifyJWTOpts = {},
): Promise<T> {
  if (!publicKey) await initKeys();
  const { payload } = await jose.jwtVerify(token, publicKey, {
    issuer: "aivo:identity-svc",
  });
  assertWorkforceTokenFamily(payload, opts.acceptWorkforceAccess === true && opts.tokenUse !== "exchange");
  if ((opts.tokenUse ?? "access") === "access") {
    const p = payload as Record<string, unknown>;
    // Production support reads require explicit request context and a live,
    // durable identity decision. Unintegrated callers remain denied.
    if (p.imp === true && [process.env.NODE_ENV, process.env.ENV].some(v => v === "production" || v === "staging")) {
      await verifySupportRead(token, opts.impersonationRequest);
    }
    if (p.imp === true && (typeof p.imp_exp !== "number" || p.imp_exp <= Date.now() / 1000 || typeof p.act !== "string" || typeof p.imp_sid !== "string")) {
      throw new Error("Impersonation session expired or incomplete");
    }
    if (p.purpose !== undefined) {
      throw new Error(
        `verifyJWT: token with purpose "${String(p.purpose)}" is not an access token`,
      );
    }
    if (p.token_use !== undefined && p.token_use !== "access") {
      throw new Error(
        `verifyJWT: token_use "${String(p.token_use)}" is not an access token`,
      );
    }
    // Current-state authority (R7): installed by services that own the
    // identity store. A throw refuses the token; a store outage throws too,
    // so user tokens fail closed.
    if (accessTokenAuthority) await accessTokenAuthority(p);
  }
  return payload as unknown as T;
}

export function getPublicKey() {
  return publicKey;
}

export async function getPublicKeyPEM(): Promise<string | null> {
  if (!publicKey) await initKeys();
  if (!publicKey) return null;
  const spki = await jose.exportSPKI(publicKey as jose.CryptoKey);
  return spki;
}

export { initKeys as initJWTKeys };

export {
  ADMIN_ENTERPRISE,
  loadAdminEnterpriseFlags,
  logAdminEnterpriseFlags,
  parseBoolFlag,
  parseIntFlag,
  type AdminEnterpriseFlags,
} from "./flags.js";

export {
  encryptSecret,
  decryptSecret,
  hashOtpCode,
  timingSafeEqualHex,
  generateRecoveryCodes,
  canonicalizeRecoveryCode,
  looksLikeRecoveryCode,
  _resetMfaKeyCache,
  assertMfaKeyConfigured,
  type RecoveryHasher,
  type RecoveryVerifier,
} from "./mfa-crypto.js";

export {
  SURFACE_COOKIE_NAME,
  getSurfaceSecret,
  signSurfaceCookieValue,
  verifySurfaceCookieValue,
  b64urlEncode,
  type SurfaceCookieClaims,
} from "./surface-cookie.js";

export { getSecretsClient, _resetSecretsClient, type SecretsClient } from "./secrets-client.js";

export {
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
  checkActiveRole,
  registerActiveRoleHook,
  type ActiveRoleResult,
} from "./active-role.js";

// CORS: cors-origins.js is the canonical resolver (deny-all when
// unconfigured in prod/staging; wildcard/localhost/non-TLS/path entries are
// hard errors). http-hardening.js keeps the production env-contract report;
// its looser CORS resolver is intentionally NOT exported.
export {
  resolveCorsOrigins,
  corsPluginOptions,
  isProductionLike,
  CorsConfigError,
  type CorsOriginPolicy,
  type ResolveCorsOptions,
} from "./cors-origins.js";

export {
  assertServiceProductionEnv,
  type EnvVarSpec,
  type ProductionEnvReport,
} from "./http-hardening.js";

export {
  assertBootEnv,
  BootEnvError,
  type BootEnvContract,
  type BootEnvVar,
  type BootEnvKind,
  type AssertBootEnvOptions,
} from "./boot-env.js";

// X19 (SEC-3): log-safe email reference; scripts/ci/check-log-pii.mjs
// refuses raw email values in log calls.
export { emailLogHash } from "./log-redaction.js";

export { supportReadRequestAllowed, SupportReadUnavailable } from "./support-read.js";
export type { SupportReadRequest } from "./support-read.js";

// B10: the versioned assessed-code receipt tutor-svc issues and learning-svc
// scores from (digest, binding and the one output-comparison rule).
export * from "./assessed-code-receipt.js";
