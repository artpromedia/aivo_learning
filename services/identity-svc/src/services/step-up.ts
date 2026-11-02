/**
 * Step-up authentication core (Sprint 3).
 *
 * Issues a per-scope challenge bound to the calling user, then exchanges
 * proof-of-factor (passkey assertion / TOTP code / email OTP) for a
 * short-lived `stepUpToken` JWT carrying the matching scope. Routes that
 * need step-up enforce it via the `requireStepUp(scope)` Fastify
 * preHandler factory.
 */
import crypto from "crypto";
import { eq, and, lt } from "drizzle-orm";
import {
  signJWT,
  verifyJWT,
  decryptSecret,
  hashOtpCode,
  timingSafeEqualHex,
  canonicalizeRecoveryCode,
  looksLikeRecoveryCode,
  isPlatformRole,
  type AuthSurface,
  type StepUpScope,
  type StepUpChallengeJWT,
  type StepUpJWT,
} from "@aivo/security";
import {
  users,
  mfaCodes,
  webauthnCredentials,
  consumedStepUpJtis,
  tenants,
  tenantMemberships,
} from "@aivo/db";
import { matchTotpCode } from "./mfa-totp.js";
import { releasedFamilyExemption } from "../lib/released-family.js";
import { isMfaLocked, recordMfaFailure, clearMfaFailures } from "./mfa-lockout.js";

export const STEP_UP_CHALLENGE_TTL = "5m";
export const STEP_UP_TOKEN_TTL = "5m";

export type StepUpFactor = "webauthn" | "totp" | "email";

export interface StepUpUserCtx {
  sub: string;
  /** Acting tenant, or null for tenant-less platform operators (ninth
   *  red-team round: an absent platform tenant stays null end-to-end —
   *  never coerced to ""). */
  tenantId: string | null;
  role: string;
  email?: string;
}

/**
 * Pick the strongest factor the user has enrolled. Order: WebAuthn > TOTP >
 * email OTP. Returns `null` only if the user has no email on file (which
 * would indicate a misconfigured account).
 */
export async function selectFactor(db: any, userId: string): Promise<StepUpFactor | null> {
  const [u] = await db
    .select({
      mfaMethod: users.mfaMethod,
      totpSecret: users.totpSecretEncrypted,
      email: users.email,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!u) return null;

  const [cred] = await db
    .select({ id: webauthnCredentials.id })
    .from(webauthnCredentials)
    .where(eq(webauthnCredentials.userId, userId))
    .limit(1);
  if (cred) return "webauthn";

  if (u.totpSecret) return "totp";
  if (u.email) return "email";
  return null;
}

/**
 * Surface of a step-up caller, derived from the ROLE inside their verified
 * bearer (red-team round 3). Stamped into the challenge and re-derived at
 * verify so a challenge issued to one plane can't complete on the other.
 */
export function stepUpSurfaceForRole(role: string): AuthSurface {
  if (isPlatformRole(role)) return "platform";
  if (role === "DISTRICT_ADMIN") return "customer-enterprise";
  return "customer-public";
}

export type StepUpContext = {
  /** The freshly loaded user row. */
  user: any;
  /** The tenant the bearer is acting in (validated active). */
  tenantId: string | null;
  /** The role derived SERVER-SIDE for that tenant context. */
  role: string;
  surface: AuthSurface;
};

/**
 * Derive the caller's CURRENT authorization context from the database —
 * never from bearer claims alone (eighth red-team round). Refuses when the
 * account is deactivated, the acting tenant is not active, or a switched
 * tenant context has no ACTIVE membership grant. The role is the home-row
 * role for the home tenant, or the membership row's role for a switched
 * tenant — bearer claims only SELECT the context, the database decides it.
 */
export async function deriveStepUpContext(
  db: any,
  bearer: { sub: string; tenantId?: string | null },
  /**
   * `lock: true` (ninth red-team round) takes FOR UPDATE row locks on the
   * user, the acting tenant, and the applicable membership row — used by
   * the finalization transaction so a concurrent membership revocation or
   * tenant suspension serializes against the consume-and-sign boundary
   * instead of racing past a stale read.
   */
  opts: { lock?: boolean } = {},
): Promise<{ ok: true; ctx: StepUpContext } | { ok: false; reason: string }> {
  const userQuery = db.select().from(users).where(eq(users.id, bearer.sub)).limit(1);
  const [u] = await (opts.lock ? userQuery.for("update") : userQuery);
  if (!u) return { ok: false, reason: "user-missing" };
  if (u.deactivatedAt) return { ok: false, reason: "deactivated" };

  const actingTenantId = bearer.tenantId || u.tenantId || null;
  let role: string = u.role;
  if (actingTenantId) {
    if (u.tenantId && actingTenantId === u.tenantId) {
      role = u.role;
    } else {
      const membershipQuery = db
        .select({ role: tenantMemberships.role, status: tenantMemberships.status })
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.userId, u.id),
            eq(tenantMemberships.tenantId, actingTenantId),
          ),
        )
        .limit(1);
      const [m] = await (opts.lock ? membershipQuery.for("update") : membershipQuery);
      if (!m || m.status !== "active") return { ok: false, reason: "membership-not-active" };
      role = m.role;
    }
    const tenantQuery = db
      .select({ status: tenants.status })
      .from(tenants)
      .where(eq(tenants.id, actingTenantId))
      .limit(1);
    const [t] = await (opts.lock ? tenantQuery.for("update") : tenantQuery);
    if (!t || (t.status && t.status !== "active")) {
      // Round 2 / R: a family the district fully released keeps its own
      // (home-tenant) account through a district suspension.
      const exempt =
        !!t &&
        t.status === "suspended" &&
        actingTenantId === u.tenantId &&
        (await releasedFamilyExemption(db, { id: u.id, role: u.role, tenantId: u.tenantId }));
      if (!exempt) return { ok: false, reason: "tenant-not-active" };
    }
  }
  return {
    ok: true,
    ctx: { user: u, tenantId: actingTenantId, role, surface: stepUpSurfaceForRole(role) },
  };
}

/**
 * Version tag of the enrolled TOTP factor (eighth red-team round): part of
 * the GLOBAL replay key `totp:<userId>:<factorVersion>:<timestep>`, so a
 * secret rotation opens a fresh replay space and one code can never be
 * accepted twice across ANY flow (login, step-up, enrollment confirm).
 */
export function totpFactorVersion(totpSecretEncrypted: string | null | undefined): string {
  return crypto
    .createHash("sha256")
    .update(String(totpSecretEncrypted || ""))
    .digest("hex")
    .slice(0, 8);
}

export async function issueStepUpChallenge(
  user: StepUpUserCtx,
  scope: StepUpScope,
  factor: StepUpFactor,
  /**
   * Stable login-session id (`sid` claim) of the access token that
   * initiated the challenge (ninth red-team round — replaces the round-8
   * raw-bearer sha256, which broke on legitimate token refresh). Only the
   * SAME login session — under any refreshed or re-minted bearer carrying
   * this sid — may complete the challenge.
   */
  sessionId?: string,
): Promise<{ challengeToken: string; nonce: string; jti: string }> {
  const nonce = crypto.randomBytes(32).toString("base64url");
  // One-time challenge id (round 7): consumed atomically on successful
  // verification — one challenge yields at most one step-up token — and
  // used to BIND the proof artifacts (WebAuthn ceremony token, email OTP
  // row) to exactly this challenge and scope.
  const jti = crypto.randomBytes(16).toString("base64url");
  // Callers pass tenantId/role DERIVED FROM THE DATABASE (round 8:
  // deriveStepUpContext), never raw bearer claims. A tenant-less platform
  // context carries tenantId null VERBATIM (round 9) — never "".
  const claims: StepUpChallengeJWT = {
    sub: user.sub,
    tenantId: user.tenantId ?? null,
    role: user.role,
    purpose: "step-up-challenge",
    scope,
    factor,
    nonce,
    authSurface: stepUpSurfaceForRole(user.role),
    jti,
    ...(sessionId ? { sid: sessionId } : {}),
  };
  const challengeToken = await signJWT<StepUpChallengeJWT>(claims, STEP_UP_CHALLENGE_TTL);
  return { challengeToken, nonce, jti };
}

export async function verifyStepUpChallengeToken(
  token: string,
  expected: { sub: string; scope: StepUpScope },
): Promise<StepUpChallengeJWT> {
  const claims = await verifyJWT<StepUpChallengeJWT>(token, { tokenUse: "exchange" });
  if (claims.purpose !== "step-up-challenge") {
    throw new Error("Wrong token purpose");
  }
  if (claims.sub !== expected.sub) {
    throw new Error("Challenge subject mismatch");
  }
  if (claims.scope !== expected.scope) {
    throw new Error("Challenge scope mismatch");
  }
  return claims;
}

export async function issueStepUpToken(
  user: StepUpUserCtx,
  scope: StepUpScope,
  factor: StepUpFactor | "recovery",
  /** Stable login-session id of the session that completed the challenge
   *  (ninth red-team round — replaces the round-8 raw-bearer sha256). */
  sessionId?: string,
): Promise<string> {
  // jti enables single-use replay protection in `requireStepUp`. The token's
  // 5-minute TTL still bounds the worst case if the cache is wiped (process
  // restart) but in steady state every token is consumed at most once.
  const jti = crypto.randomBytes(16).toString("base64url");
  // Honest assurance claims (rounds 7–8): this token attests ONLY what
  // this exchange proved — the factor that ACTUALLY completed the
  // challenge (callers pass the used factor, so a recovery-code fallback
  // is stamped "recovery", never the challenge's nominal factor) plus the
  // fact that a second factor was verified ("mfa"). We never claim "pwd"
  // (the base session may be Clerk social/OTP or enterprise SSO), and we
  // never claim "hwk" for a passkey: registration uses
  // attestationType "none", so nothing proves HARDWARE protection —
  // RFC 8176 "pop" (proof-of-possession of a key) is exactly what a
  // WebAuthn assertion demonstrates. TOTP/email OTP → "otp"; a recovery
  // code has no standard method value, so it contributes only "mfa". The
  // `amr`/`acr` claims let `requireRecentMfa` (and downstream consumers)
  // reason about assurance without re-deriving it. Cast keeps these
  // additive claims local to identity-svc without widening the shared
  // StepUpJWT type.
  const amr =
    factor === "webauthn" ? ["pop", "mfa"] : factor === "recovery" ? ["mfa"] : ["otp", "mfa"];
  // Ninth red-team round: the token declares its family EXPLICITLY
  // (token_use "step_up" — validators require it, and verifyJWT's default
  // access policy refuses it as an Authorization bearer), binds to the
  // stable login session (sid), and carries its authorization context
  // NAMESPACED under stepUpCtx — deliberately not the canonical
  // tenantId/role access-token claim names, so the token is structurally
  // useless to any bearer validator. A tenant-less platform context is
  // null verbatim, never "".
  const claims: StepUpJWT = {
    sub: user.sub,
    purpose: "step-up",
    token_use: "step_up",
    scope,
    factor,
    stepUpCtx: { tenantId: user.tenantId ?? null, role: user.role },
    jti,
    ...(sessionId ? { sid: sessionId } : {}),
    amr,
    acr: "aal2",
  };
  return signJWT<StepUpJWT>(claims, STEP_UP_TOKEN_TTL);
}

/**
 * DURABLE single-use ledger for consumed step-up token jtis.
 *
 * Consumption is an atomic `INSERT ... ON CONFLICT DO NOTHING` into
 * `consumed_step_up_jtis` — a conflict means the token was already used on
 * ANY replica at ANY time within the retention window, so replay is
 * rejected fleet-wide and across restarts. This replaced the process-local
 * Map, which forgave replays on restart and between replicas.
 *
 * Boot wiring: identity-svc calls `configureStepUpReplayStore(db)` before
 * serving traffic. Production and staging FAIL CLOSED — consuming a jti
 * without the durable store configured throws (a 500 on the step-up path
 * is strictly safer than silently accepting replayable tokens). The
 * in-memory fallback exists only for development/tests without a database.
 */
const JTI_RETENTION_MS = 15 * 60 * 1000; // 3× the 5-min token TTL — cross-replica clock-skew margin (round 8)

let replayStoreDb: unknown | null = null;

/** Wire the durable replay store. Called once at service boot with the
 * service's drizzle handle; tests may pass their own. */
export function configureStepUpReplayStore(db: unknown | null): void {
  replayStoreDb = db;
}

// Dev/test-only fallback (never reachable in production/staging).
const devConsumedJtis = new Map<string, number>();

function pruneDevJtiCache(now: number) {
  for (const [k, exp] of devConsumedJtis) {
    if (exp <= now) devConsumedJtis.delete(k);
  }
}

function isProdLike(): boolean {
  const env = process.env.NODE_ENV;
  return env === "production" || env === "staging";
}

/** Returns true if the jti was already consumed (replay — reject). */
export async function checkAndConsumeJti(jti: string, userId?: string): Promise<boolean> {
  const db = replayStoreDb as {
    insert: (t: unknown) => {
      values: (v: Record<string, unknown>) => {
        onConflictDoNothing: () => { returning: (s: Record<string, unknown>) => Promise<unknown[]> };
      };
    };
    delete: (t: unknown) => { where: (c: unknown) => Promise<unknown> };
  } | null;

  if (db) {
    // Opportunistic prune (~1% of consumes) keeps the ledger tiny without a
    // scheduler; the expires index makes the delete cheap.
    if (Math.random() < 0.01) {
      await db.delete(consumedStepUpJtis).where(lt(consumedStepUpJtis.expiresAt, new Date()));
    }
    const inserted = await db
      .insert(consumedStepUpJtis)
      .values({
        jti,
        userId: userId ?? null,
        expiresAt: new Date(Date.now() + JTI_RETENTION_MS),
      })
      .onConflictDoNothing()
      .returning({ jti: consumedStepUpJtis.jti });
    return inserted.length === 0; // conflict → already consumed → replay
  }

  if (isProdLike()) {
    throw new Error(
      "step-up replay store is not configured — refusing to fall back to a " +
        "process-local jti cache in production/staging (call " +
        "configureStepUpReplayStore(db) at boot).",
    );
  }

  const now = Date.now();
  pruneDevJtiCache(now);
  if (devConsumedJtis.has(jti)) return true;
  devConsumedJtis.set(jti, now + JTI_RETENTION_MS);
  return false;
}

/**
 * Verify a stored TOTP code against the user's encrypted secret.
 * Returns false if the user has no enrolled secret.
 */
export async function verifyTotpForUser(db: any, userId: string, code: string): Promise<boolean> {
  return (await matchTotpForUser(db, userId, code)) !== null;
}

/**
 * Like `verifyTotpForUser`, but returns the matched RFC-6238 timestep so
 * the step-up verify door can enforce one-accept-per-timestep (round 7).
 */
export async function matchTotpForUser(
  db: any,
  userId: string,
  code: string,
): Promise<number | null> {
  const [u] = await db
    .select({ totpSecret: users.totpSecretEncrypted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!u?.totpSecret) return null;
  let plain: string;
  try {
    plain = decryptSecret(u.totpSecret);
  } catch {
    return null;
  }
  return matchTotpCode(plain, String(code).trim());
}

/**
 * Verify a hashed email OTP that was previously issued via `issueEmailOtp`.
 * Codes live in `mfa_codes` with a `purpose` discriminator so step-up codes
 * cannot be replayed against the regular login flow.
 */
/**
 * Phase 1 (round 8): find the live OTP row matching `code` WITHOUT
 * consuming it, so the final step-up transaction can consume it AFTER the
 * locked context reauthorization. Returns the row id or null.
 */
export async function findMatchingEmailOtp(
  db: any,
  userId: string,
  code: string,
  purpose = "step-up",
): Promise<string | null> {
  const trimmed = String(code).trim();
  if (!/^\d{6}$/.test(trimmed)) return null;
  const inputHash = hashOtpCode(trimmed);
  const rows = await db
    .select({
      id: mfaCodes.id,
      codeHash: mfaCodes.codeHash,
      expiresAt: mfaCodes.expiresAt,
      purpose: mfaCodes.purpose,
    })
    .from(mfaCodes)
    .where(eq(mfaCodes.userId, userId));
  const now = Date.now();
  for (const row of rows) {
    if (row.purpose !== purpose) continue;
    if (!row.expiresAt || new Date(row.expiresAt).getTime() < now) continue;
    if (timingSafeEqualHex(row.codeHash, inputHash)) return row.id;
  }
  return null;
}

/**
 * Phase 2 (round 8): consume a matched OTP row. The DELETE is the
 * concurrency arbiter — exactly one caller gets the row back.
 */
export async function consumeEmailOtpRow(db: any, rowId: string): Promise<boolean> {
  const consumed = await db
    .delete(mfaCodes)
    .where(eq(mfaCodes.id, rowId))
    .returning({ id: mfaCodes.id });
  return consumed.length === 1;
}

export async function verifyEmailOtpForUser(
  db: any,
  userId: string,
  code: string,
  purpose = "step-up",
): Promise<boolean> {
  const trimmed = String(code).trim();
  if (!/^\d{6}$/.test(trimmed)) return false;
  const inputHash = hashOtpCode(trimmed);
  const rows = await db
    .select({
      id: mfaCodes.id,
      codeHash: mfaCodes.codeHash,
      expiresAt: mfaCodes.expiresAt,
      purpose: mfaCodes.purpose,
    })
    .from(mfaCodes)
    .where(eq(mfaCodes.userId, userId));
  const now = Date.now();
  for (const row of rows) {
    if (row.purpose !== purpose) continue;
    if (!row.expiresAt || new Date(row.expiresAt).getTime() < now) continue;
    if (timingSafeEqualHex(row.codeHash, inputHash)) {
      // Single-use: the DELETE itself is the arbiter (sixth red-team
      // round). Exactly one concurrent verify of the same code gets the
      // row back from RETURNING; every other racer sees zero rows and
      // refuses — the old unchecked delete let both succeed.
      const consumed = await db
        .delete(mfaCodes)
        .where(eq(mfaCodes.id, row.id))
        .returning({ id: mfaCodes.id });
      return consumed.length === 1;
    }
  }
  return false;
}

/**
 * Verify a recovery code as a step-up factor (fallback when neither TOTP
 * nor passkey is available). Delegates to the shared verify-and-consume
 * composition (fifth red-team round): a hand-rolled copy here consumed the
 * code with an UNGUARDED update — two concurrent step-up verifies (or a
 * step-up racing a login redemption) could both succeed on one code. The
 * shared `consumeRecoveryCode` guards on `usedAt IS NULL` and checks the
 * affected row, so exactly one consumer wins. Logging the
 * `MFA_RECOVERY_USED` audit event remains the caller's responsibility.
 */
export async function verifyRecoveryCodeForUser(
  db: any,
  userId: string,
  code: string,
): Promise<boolean> {
  if (!looksLikeRecoveryCode(canonicalizeRecoveryCode(code))) return false;
  const { redeemRecoveryCode } = await import("./mfa-recovery.js");
  return redeemRecoveryCode(db, userId, code);
}

export { isMfaLocked, recordMfaFailure, clearMfaFailures };
