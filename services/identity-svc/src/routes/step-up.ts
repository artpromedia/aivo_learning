/**
 * Step-up authentication routes (Sprint 3).
 *
 * Two endpoints:
 *   POST /api/auth/step-up/initiate  → returns { factor, challengeToken, ... }
 *   POST /api/auth/step-up/verify    → returns { stepUpToken }
 *
 * Plus the `requireStepUp(scope)` Fastify preHandler factory used by routes
 * that perform destructive or sensitive operations.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import { eq, and, or, like } from "drizzle-orm";
import crypto from "crypto";
import {
  signJWT,
  verifyJWT,
  hashOtpCode,
  ADMIN_ENTERPRISE,
  loadAdminEnterpriseFlags,
  STEP_UP_SCOPES,
  type StepUpScope,
  type StepUpJWT,
  type JWTPayload,
  type WebauthnChallengeJWT,
  matchesLegacyInternalSecret,
} from "@aivo/security";
import { users, mfaCodes, webauthnCredentials, auditEvents, appendAudit, consumedStepUpJtis } from "@aivo/db";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import {
  selectFactor,
  issueStepUpChallenge,
  verifyStepUpChallengeToken,
  issueStepUpToken,
  verifyTotpForUser,
  matchTotpForUser,
  verifyEmailOtpForUser,
  verifyRecoveryCodeForUser,
  findMatchingEmailOtp,
  consumeEmailOtpRow,
  checkAndConsumeJti,
  stepUpSurfaceForRole,
  deriveStepUpContext,
  totpFactorVersion,
} from "../services/step-up.js";
import {
  findRedeemableRecoveryCode,
  consumeRecoveryCode,
} from "../services/mfa-recovery.js";
import { isMfaLocked, recordMfaFailure, clearMfaFailures } from "../services/mfa-lockout.js";
import {
  getRpId,
  getExpectedOrigin,
  signWebauthnChallenge,
  verifyWebauthnChallengeToken,
} from "../services/mfa-webauthn.js";
import { authStepUpVerifyInternalSchema } from "./schemas.js";
import { identityRouteLog } from "../lib/route-log.js";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`identity-svc: ${name} must be set in production`);
  return devDefault;
}
const COMMS_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3010");
const INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY");

function isValidScope(s: unknown): s is StepUpScope {
  return typeof s === "string" && (STEP_UP_SCOPES as readonly string[]).includes(s);
}

async function requireUserFromBearer(req: any, reply: any): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    // Default access policy (round 9): a purpose-carrying token — a
    // StepUpJWT included — is refused here, so no exchange artifact can
    // open or complete a challenge as if it were a session bearer.
    return await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

/**
 * TEST-ONLY finalization hooks (ninth red-team round), consulted only under
 * the same predicate as the other test-only surfaces (IDENTITY_TEST_MODE=1
 * outside production) — inert everywhere else.
 *
 *   - `afterProofVerified` runs between proof verification (phase 1) and
 *     the finalization transaction (phase 2): the DB-backed suite revokes
 *     the membership / suspends the tenant here, deterministically
 *     reproducing the races the locked reauthorization refuses.
 *   - `beforeSign` runs INSIDE the finalization transaction, after every
 *     proof consumption and immediately before the StepUpJWT is signed:
 *     the suite throws here to prove a signing failure rolls back every
 *     consumed proof (challenge jti, ceremony/CAS, TOTP timestep,
 *     recovery/OTP row) and the MFA-failure clear.
 */
export const stepUpFinalizeTestHook: {
  afterProofVerified:
    | null
    | ((info: { userId: string; scope: string }) => void | Promise<void>);
  beforeSign: null | ((info: { userId: string; scope: string }) => void | Promise<void>);
} = { afterProofVerified: null, beforeSign: null };

function finalizeHooksArmed(): boolean {
  return process.env.IDENTITY_TEST_MODE === "1" && process.env.NODE_ENV !== "production";
}

/**
 * Build a step-up preHandler. Routes wired via `{ preHandler: requireStepUp("user:delete") }`
 * receive a 403 with `{ error, code: "STEP_UP_REQUIRED", scope }` when the
 * `x-step-up-token` header is missing/invalid/expired/wrong-scope, so the
 * web client can intercept and run the challenge UI.
 *
 * When `ADMIN_ENTERPRISE.STEP_UP_AUTH` is `false` the preHandler is a no-op
 * — this keeps the rollout gated and lets us land enforcement code ahead
 * of the flag flip.
 */
export function requireStepUp(scope: StepUpScope) {
  return async function stepUpPreHandler(req: any, reply: any) {
    // Resolve the flag dynamically so operators can flip ADMIN_ENTERPRISE_STEP_UP_AUTH
    // without restarting the process (and so tests can enable the gate per-case).
    if (!loadAdminEnterpriseFlags().STEP_UP_AUTH) return; // flag-gated rollout

    const callerSub: string | undefined = req.user?.sub;
    if (!callerSub) {
      // Defensive: requireAdmin / requirePlatformAdmin must run first and
      // populate req.user. If we get here without it, fail closed.
      return reply.status(401).send({ error: "Unauthenticated", code: "STEP_UP_REQUIRED", scope });
    }

    const token = (req.headers["x-step-up-token"] || "") as string;
    if (!token) {
      return reply.status(403).send({ error: "Step-up required", code: "STEP_UP_REQUIRED", scope });
    }

    let claims: StepUpJWT;
    try {
      claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
    } catch {
      return reply
        .status(403)
        .send({ error: "Step-up token invalid or expired", code: "STEP_UP_REQUIRED", scope });
    }
    // Explicit token family (round 9): both discriminators are required —
    // purpose for pre-rollout consumers, token_use as the typed family
    // marker. A token missing either is not a step-up grant.
    if (claims.purpose !== "step-up" || claims.token_use !== "step_up") {
      return reply
        .status(403)
        .send({ error: "Wrong token purpose", code: "STEP_UP_REQUIRED", scope });
    }
    if (claims.sub !== callerSub) {
      return reply
        .status(403)
        .send({ error: "Step-up token subject mismatch", code: "STEP_UP_REQUIRED", scope });
    }
    if (claims.scope !== scope) {
      return reply
        .status(403)
        .send({ error: "Step-up token scope mismatch", code: "STEP_UP_REQUIRED", scope });
    }
    // Exact authorization context (rounds 8–9): the step-up proof
    // authorizes ONLY the namespaced tenant/role context it was completed
    // in. Fail closed on a token without stepUpCtx; compare tenants with
    // `?? null` so a tenant-less platform context (null) never aliases ""
    // or undefined.
    if (
      !claims.stepUpCtx ||
      (claims.stepUpCtx.tenantId ?? null) !== (req.user?.tenantId ?? null) ||
      claims.stepUpCtx.role !== req.user?.role
    ) {
      return reply
        .status(403)
        .send({ error: "Step-up token context mismatch", code: "STEP_UP_REQUIRED", scope });
    }
    // Stable session binding (round 9): the grant is valid only for the
    // LOGIN SESSION that completed it — compared via the sid claim of the
    // caller's CURRENT verified access token, so a legitimate token
    // refresh keeps the grant while a different login session never
    // inherits it. Fail closed when either side lacks a sid.
    if (!claims.sid || !req.user?.sid || claims.sid !== req.user.sid) {
      return reply
        .status(403)
        .send({ error: "Step-up token session mismatch", code: "STEP_UP_REQUIRED", scope });
    }
    // Single-use replay protection. Tokens issued before the jti rollout (no
    // jti claim) are rejected outright once flagged on, forcing a fresh
    // challenge — an acceptable one-time UX cost for the security gain.
    if (!claims.jti) {
      return reply
        .status(403)
        .send({ error: "Step-up token missing jti", code: "STEP_UP_REQUIRED", scope });
    }
    if (await checkAndConsumeJti(claims.jti, claims.sub)) {
      return reply
        .status(403)
        .send({ error: "Step-up token already used", code: "STEP_UP_REQUIRED", scope });
    }
    (req as any).stepUp = claims;
  };
}

/**
 * `verifyStepUp` dependency for the impersonation routes (registerImpersonationRoutes). Performs the
 * SAME checks as the {@link requireStepUp} preHandler — verify signature, `purpose === "step-up"`,
 * subject match (against the caller's own bearer), exact `scope`, and single-use `jti` — but adapted
 * to the `(req) => reason | null` contract the impersonation route expects. Returns `null` when the
 * step-up is satisfied, or `"STEP_UP_REQUIRED"` otherwise.
 *
 * Flag-gated exactly like requireStepUp: while `ADMIN_ENTERPRISE.STEP_UP_AUTH` is off it preserves
 * the prior header-presence behaviour so enforcement can roll out behind the flag.
 */
export function impersonationStepUpVerifier(scope: StepUpScope = "user:impersonate", requireEnforced = false) {
  return async function verifyImpersonationStepUp(req: {
    headers?: Record<string, unknown>;
  }): Promise<string | null> {
    if (!requireEnforced && !loadAdminEnterpriseFlags().STEP_UP_AUTH) {
      const t = req.headers?.["x-step-up-token"];
      return typeof t === "string" && t.length > 0 ? null : "STEP_UP_REQUIRED";
    }
    const token = (req.headers?.["x-step-up-token"] || "") as string;
    if (!token) return "STEP_UP_REQUIRED";

    // The step-up token must belong to the caller's own verified identity (no using someone else's
    // step-up). Derive the caller's sub from their bearer rather than trusting any client-sent id.
    const auth = req.headers?.["authorization"];
    let bearerClaims: JWTPayload | undefined;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      try {
        // The platform start path only admits a workforce bearer (and the
        // durable store rechecks its live workforce case session), so the
        // proof is bound to that bearer's sub/sid/role/tenant. Every other
        // bearer verifies exactly as before.
        bearerClaims = await verifyJWT<JWTPayload>(auth.slice(7), { acceptWorkforceAccess: true });
      } catch {
        /* unverifiable bearer → fall through to fail closed */
      }
    }
    if (!bearerClaims?.sub) return "STEP_UP_REQUIRED";

    let claims: StepUpJWT;
    try {
      claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
    } catch {
      return "STEP_UP_REQUIRED";
    }
    if (claims.purpose !== "step-up" || claims.token_use !== "step_up") {
      return "STEP_UP_REQUIRED";
    }
    if (claims.sub !== bearerClaims.sub) return "STEP_UP_REQUIRED";
    if (claims.scope !== scope) return "STEP_UP_REQUIRED";
    // Exact namespaced authorization context (rounds 8–9), tenant compared
    // with `?? null` so a tenant-less platform context never aliases "".
    if (
      !claims.stepUpCtx ||
      (claims.stepUpCtx.tenantId ?? null) !== (bearerClaims.tenantId ?? null) ||
      claims.stepUpCtx.role !== bearerClaims.role
    ) {
      return "STEP_UP_REQUIRED";
    }
    // Stable session binding (round 9): same login session as the bearer.
    if (!claims.sid || !bearerClaims.sid || claims.sid !== bearerClaims.sid) {
      return "STEP_UP_REQUIRED";
    }
    if (!claims.jti) return "STEP_UP_REQUIRED";
    // Single-use replay protection — consume the jti so one token can't start two sessions.
    if (await checkAndConsumeJti(claims.jti, claims.sub)) return "STEP_UP_REQUIRED";
    return null;
  };
}

function maskEmail(e: string | undefined | null): string {
  if (!e) return "";
  const [local, domain] = e.split("@");
  if (!domain) return e;
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}${"*".repeat(Math.max(1, local.length - head.length))}@${domain}`;
}

/**
 * Purpose discriminator BOUND to one step-up challenge (round 7): the
 * challenge jti's 96-bit prefix rides in the purpose column (varchar 20),
 * so a code sent for one step-up request can never satisfy another — and
 * step-up codes still never share rows with login codes.
 */
function stepUpOtpPurpose(challengeJti: string): string {
  return `su:${challengeJti.slice(0, 16)}`;
}

async function sendStepUpEmailOtp(
  db: any,
  userId: string,
  email: string,
  name: string | null,
  challengeJti: string,
): Promise<void> {
  // Invalidate any prior step-up codes (bound or legacy-unbound rows).
  await db
    .delete(mfaCodes)
    .where(
      and(
        eq(mfaCodes.userId, userId),
        or(eq(mfaCodes.purpose, "step-up"), like(mfaCodes.purpose, "su:%")),
      ),
    );
  const code = crypto.randomInt(100000, 999999).toString();
  await db.insert(mfaCodes).values({
    userId,
    codeHash: hashOtpCode(code),
    purpose: stepUpOtpPurpose(challengeJti),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  const r = await fetch(`${COMMS_URL}/api/comms/internal/mfa-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-internal-key": INTERNAL_KEY },
    body: JSON.stringify({ to: email, code, name: name ?? "" }),
  }).catch(() => null);
  if (!r || !r.ok) {
    throw new Error("Failed to send step-up email code");
  }
}

export async function registerStepUpRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.post(
    "/api/auth/step-up/initiate",
    {
      schema: {
        tags: ["Step-up"],
        body: {
          type: "object",
          required: ["scope"],
          properties: {
            scope: { type: "string" },
            workforceActionHash: { type: "string", pattern: "^[a-f0-9]{64}$" },
            factor: { type: "string", enum: ["webauthn", "totp", "email"] },
          },
        },
      },
    },
    async (req, reply) => {
      const caller = await requireUserFromBearer(req, reply);
      if (!caller) return;
      // Stable login-session binding (round 9): the challenge binds to the
      // bearer's sid — the sessions-row identity that survives token
      // refresh and BFF re-mints. Fail closed on a sid-less bearer
      // (pre-rollout session): re-authenticating once is the acceptable
      // cost of never re-introducing the raw-bearer hash this replaced.
      const sessionId = typeof caller.sid === "string" && caller.sid ? caller.sid : null;
      if (!sessionId) {
        return reply
          .status(403)
          .send({ error: "Step-up context invalid", reason: "session-unbound" });
      }
      const { scope, factor: requested } = req.body as {
        scope: string;
        factor?: "webauthn" | "totp" | "email";
      };
      if (!isValidScope(scope)) return reply.status(400).send({ error: "Unknown scope" });

      if (await isMfaLocked(db, caller.sub)) {
        return reply.status(429).send({ error: "Account temporarily locked" });
      }

      // Authorization context derived from the DATABASE (round 8):
      // deactivated accounts, non-active tenants, and revoked memberships
      // never open a challenge, and the challenge is stamped with the
      // SERVER-derived tenant/role — never raw bearer claims.
      const derived = await deriveStepUpContext(db, caller);
      if (!derived.ok) {
        return reply
          .status(403)
          .send({ error: "Step-up context invalid", reason: derived.reason });
      }
      const ctx = derived.ctx;
      const u = { email: ctx.user.email, name: ctx.user.name, totp: ctx.user.totpSecretEncrypted };

      const strongest = await selectFactor(db, caller.sub);
      if (!strongest) return reply.status(400).send({ error: "No factor available" });

      // Caller may downgrade (e.g. choose TOTP when both passkey+TOTP exist) but
      // cannot upgrade past what they actually enrolled.
      let factor: "webauthn" | "totp" | "email" = strongest;
      if (requested === "webauthn" && strongest === "webauthn") factor = "webauthn";
      else if (requested === "totp" && (strongest === "webauthn" || strongest === "totp") && u.totp)
        factor = "totp";
      else if (requested === "email" && u.email) factor = "email";

      const {
        challengeToken,
        nonce,
        jti: challengeJti,
      } = await issueStepUpChallenge(
        // Tenant-less platform context stays null verbatim (round 9).
        { sub: caller.sub, tenantId: ctx.tenantId ?? null, role: ctx.role, email: ctx.user.email },
        scope,
        factor,
        sessionId,
        (req.body as { workforceActionHash?: string }).workforceActionHash,
      );

      if (factor === "webauthn") {
        const creds = await db
          .select({
            credentialId: webauthnCredentials.credentialId,
            transports: webauthnCredentials.transports,
          })
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.userId, caller.sub));
        const options = await generateAuthenticationOptions({
          rpID: getRpId(req as any),
          timeout: 60_000,
          userVerification: "preferred",
          allowCredentials: creds.map((c: any) => ({
            id: c.credentialId,
            transports: c.transports ? c.transports.split(",") : undefined,
          })),
          challenge: Buffer.from(nonce, "base64url"),
        });
        // Re-use the existing webauthn challenge envelope so we can call
        // verifyAuthenticationResponse with the same expectedChallenge format
        // already battle-tested in the login flow — but with the step-up's
        // OWN purpose (round-6 adversarial review): a "login"-purpose token
        // minted here could be redeemed at the LOGIN verify door for a full
        // session, converting a scoped possession proof into sign-in. The
        // purposes now split the doors: the login door refuses step-up
        // ceremonies and this door refuses login ceremonies.
        const webauthnChallengeToken = await signWebauthnChallenge({
          userId: caller.sub,
          challenge: options.challenge,
          purpose: "step-up",
          // Proof-to-scope binding (round 7): the ceremony names the exact
          // challenge and scope it was initiated for; verify refuses any
          // other pairing.
          parentChallengeJti: challengeJti,
          scope,
          authSurface: stepUpSurfaceForRole(ctx.role),
        });
        return { factor, challengeToken, webauthn: { options, webauthnChallengeToken } };
      }

      if (factor === "totp") {
        return { factor, challengeToken };
      }

      // email factor — the OTP row is BOUND to this exact challenge (round
      // 7): its purpose embeds the challenge jti, so a code sent for one
      // step-up request can never satisfy another.
      try {
        await sendStepUpEmailOtp(db, caller.sub, u.email, u.name, challengeJti);
      } catch {
        return reply.status(502).send({ error: "Failed to send step-up code" });
      }
      return { factor, challengeToken, email: { sentTo: maskEmail(u.email) } };
    },
  );

  app.post(
    "/api/auth/step-up/verify",
    {
      schema: {
        tags: ["Step-up"],
        body: {
          type: "object",
          required: ["challengeToken"],
          properties: {
            challengeToken: { type: "string" },
            totpCode: { type: "string" },
            emailCode: { type: "string" },
            recoveryCode: { type: "string" },
            webauthnResponse: { type: "object" },
            webauthnChallengeToken: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const caller = await requireUserFromBearer(req, reply);
      if (!caller) return;
      const body = req.body as any;
      const { challengeToken } = body;

      if (await isMfaLocked(db, caller.sub)) {
        return reply.status(429).send({ error: "Account temporarily locked" });
      }

      let claims;
      try {
        claims = await verifyJWT(challengeToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }
      const challenge = claims as any;
      if (challenge.purpose !== "step-up-challenge") {
        return reply.status(400).send({ error: "Wrong challenge purpose" });
      }
      if (challenge.sub !== caller.sub) {
        return reply.status(400).send({ error: "Challenge subject mismatch" });
      }
      if (!isValidScope(challenge.scope)) {
        return reply.status(400).send({ error: "Unknown scope" });
      }
      // Surface binding (red-team round 3): the challenge completes only on
      // the plane it was issued for — re-derived from the caller's CURRENT
      // verified role, so a role change between initiate and verify (or a
      // cross-plane replay) fails closed. Pre-rollout challenges (no stamp)
      // expire within their 5-minute TTL.
      if (challenge.authSurface && challenge.authSurface !== stepUpSurfaceForRole(caller.role)) {
        return reply.status(400).send({ error: "Challenge surface mismatch" });
      }

      // One-time challenge (round 7) + stable session binding (round 9):
      // fail closed on a challenge without a jti or sid — only
      // pre-rollout tokens lack them (5-minute TTL).
      if (!challenge.jti || !challenge.sid) {
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }
      // Stable login-session binding (round 9): only the SAME login
      // session that initiated the challenge may complete it — compared
      // via the sid of the caller's CURRENT verified access token, so a
      // refreshed or re-minted bearer of the same session completes fine
      // while a different login session fails closed.
      const verifySessionId = typeof caller.sid === "string" && caller.sid ? caller.sid : null;
      if (!verifySessionId || challenge.sid !== verifySessionId) {
        return reply
          .status(403)
          .send({ error: "Step-up context changed. Re-authenticate." });
      }

      // Authorization context derived from the DATABASE (round 8): the
      // challenge completes only while the account is active, the acting
      // tenant is active, the membership grant stands, and the derived
      // role and surface still match what the challenge was stamped with.
      // Refused BEFORE any factor or challenge consumption.
      const derivedCtx = await deriveStepUpContext(db, caller);
      if (!derivedCtx.ok) {
        return reply
          .status(403)
          .send({ error: "Step-up context changed. Re-authenticate.", reason: derivedCtx.reason });
      }
      const ctx = derivedCtx.ctx;
      // Tenant comparison via `?? null` (round 9): a tenant-less platform
      // context is null on both sides — "" never appears.
      if (
        (challenge.tenantId ?? null) !== (ctx.tenantId ?? null) ||
        challenge.role !== ctx.role ||
        (challenge.authSurface && challenge.authSurface !== ctx.surface)
      ) {
        return reply
          .status(403)
          .send({ error: "Step-up context changed. Re-authenticate." });
      }

      // ── Phase 1 (round 8): verify the proof WITHOUT consuming anything ──
      let ok = false;
      let usedFactor: "webauthn" | "totp" | "email" | "recovery" = challenge.factor;
      let totpStep: number | null = null;
      let recoveryCodeId: string | null = null;
      let emailOtpRowId: string | null = null;
      let webauthnConsume: null | {
        ceremonyJti: string;
        credId: string;
        expectedCounter: number;
        newCounter: number;
      } = null;

      if (challenge.factor === "webauthn") {
        const { webauthnResponse, webauthnChallengeToken } = body;
        if (!webauthnResponse || !webauthnChallengeToken) {
          return reply.status(400).send({ error: "Missing webauthn response" });
        }
        let wac;
        try {
          wac = await verifyWebauthnChallengeToken(webauthnChallengeToken, "step-up");
        } catch {
          return reply.status(400).send({ error: "WebAuthn challenge expired" });
        }
        if (wac.userId !== caller.sub) {
          return reply.status(400).send({ error: "WebAuthn challenge subject mismatch" });
        }
        // Fail closed on a ceremony token without a one-time id (round 6).
        if (!wac.jti) {
          return reply.status(400).send({ error: "WebAuthn challenge expired" });
        }
        // Proof-to-scope binding (round 7): the ceremony must belong to
        // EXACTLY this step-up challenge — same assertion challenge as the
        // step-up nonce, same parent challenge jti, same scope, same
        // surface. A passkey gesture obtained for a lower-risk scope can
        // never be paired with a destructive scope's challenge.
        if (
          !wac.parentChallengeJti ||
          wac.parentChallengeJti !== challenge.jti ||
          wac.challenge !== challenge.nonce ||
          wac.scope !== challenge.scope ||
          (challenge.authSurface && wac.authSurface !== challenge.authSurface)
        ) {
          return reply
            .status(400)
            .send({ error: "WebAuthn challenge does not belong to this step-up request" });
        }
        const responseId =
          webauthnResponse?.id ||
          (webauthnResponse?.rawId &&
            Buffer.from(webauthnResponse.rawId, "base64url").toString("base64url"));
        if (!responseId) return reply.status(400).send({ error: "Malformed response" });
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(
            and(
              eq(webauthnCredentials.userId, caller.sub),
              eq(webauthnCredentials.credentialId, responseId),
            ),
          )
          .limit(1);
        if (!cred) return reply.status(400).send({ error: "Unknown credential" });
        try {
          const verification = await verifyAuthenticationResponse({
            response: webauthnResponse,
            expectedChallenge: wac.challenge,
            expectedOrigin: getExpectedOrigin(req as any),
            expectedRPID: getRpId(req as any),
            credential: {
              id: cred.credentialId,
              publicKey: Buffer.from(cred.publicKey, "base64"),
              counter: Number(cred.counter || 0),
              transports: cred.transports ? cred.transports.split(",") : undefined,
            } as any,
            requireUserVerification: false,
          });
          ok = !!verification.verified;
          if (ok) {
            // Round 8: NOTHING is consumed here. The ceremony jti and the
            // credential counter CAS both move into the final transaction,
            // AFTER the locked context reauthorization.
            webauthnConsume = {
              ceremonyJti: wac.jti,
              credId: cred.id,
              expectedCounter: Number(cred.counter || 0),
              newCounter: verification.authenticationInfo.newCounter,
            };
          }
        } catch (err: any) {
          identityRouteLog.logger.warn({ err: err.message }, "step-up webauthn verify failed");
          ok = false;
        }
      } else if (challenge.factor === "totp") {
        const code = body.totpCode || body.recoveryCode;
        if (body.recoveryCode) {
          // Round 8: find only — the code burns inside the final tx.
          recoveryCodeId = await findRedeemableRecoveryCode(db, caller.sub, body.recoveryCode);
          ok = recoveryCodeId !== null;
          if (ok) usedFactor = "recovery";
        } else {
          // Matched timestep only — consumed inside the final tx via the
          // GLOBAL replay key (round 8).
          totpStep = await matchTotpForUser(db, caller.sub, code);
          ok = totpStep !== null;
        }
      } else if (challenge.factor === "email") {
        const code = body.emailCode || body.recoveryCode;
        if (body.recoveryCode) {
          recoveryCodeId = await findRedeemableRecoveryCode(db, caller.sub, body.recoveryCode);
          ok = recoveryCodeId !== null;
          if (ok) usedFactor = "recovery";
        } else {
          // Bound purpose (round 7): only the OTP row issued for THIS
          // challenge satisfies it. Find only — consumed in the final tx.
          emailOtpRowId = await findMatchingEmailOtp(
            db,
            caller.sub,
            code,
            stepUpOtpPurpose(challenge.jti),
          );
          ok = emailOtpRowId !== null;
        }
      }

      if (!ok) {
        const fail = await recordMfaFailure(db, caller.sub);
        // Audit every failed step-up so brute-force attempts against destructive
        // scopes are visible in the SIEM.
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: caller.tenantId || null,
            userId: caller.sub,
            eventType: "STEP_UP_FAILED",
            resourceType: "step-up",
            resourceId: challenge.scope,
            details: { scope: challenge.scope, factor: usedFactor, locked: fail.locked },
            ipAddress: (req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
              req.ip ||
              null) as any,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        } catch (err: any) {
          identityRouteLog.logger.warn({ err: err.message }, "step-up audit insert failed");
        }
        return reply.status(400).send({
          error: fail.locked ? "Account temporarily locked" : "Verification failed",
          locked: fail.locked,
        });
      }
      // Deterministic race hook (round 9): the DB-backed suite revokes the
      // membership / suspends the tenant HERE — after proof verification,
      // before the locked finalization — to prove the transaction refuses
      // on locked state with zero proofs consumed.
      if (stepUpFinalizeTestHook.afterProofVerified && finalizeHooksArmed()) {
        await stepUpFinalizeTestHook.afterProofVerified({
          userId: caller.sub,
          scope: challenge.scope,
        });
      }

      // ── Phase 2: finalizeVerifiedStepUp (rounds 8–9) — ONE transaction ──
      // Lock the user row, the acting tenant row, and the applicable
      // membership row (deriveStepUpContext with lock: true); re-run the
      // lifecycle + context authorization on LOCKED state; consume the
      // challenge jti and the factor proof (ceremony jti + credential CAS,
      // global TOTP timestep, recovery code, email OTP row); clear the MFA
      // failure counter; and SIGN the StepUpJWT — all inside the same
      // transaction, so a signing failure (or any post-verification DB
      // failure) throws and rolls every consumption back. Context refusals
      // return BEFORE any write; arbiter-race refusals (guarded inserts
      // matching zero rows / conflicts) are exactly the double-spends that
      // must lose, and their earlier in-tx consumes deliberately stand.
      let outcome: any;
      try {
        outcome = await db.transaction(async (tx: any) => {
        const [fresh] = await tx
          .select()
          .from(users)
          .where(eq(users.id, caller.sub))
          .limit(1)
          .for("update");
        if (!fresh || fresh.deactivatedAt) return { refused: "context" };
        // Lockout recheck on the LOCKED row (round 9 verification fold-back):
        // a lockout landing between the pre-consumption check at the top of
        // verify and this finalization must refuse — otherwise clearMfaFailures
        // below would erase an in-flight lockout the same way the login mint
        // boundary guards against.
        if (await isMfaLocked(tx, fresh.id)) return { refused: "locked" };
        const lockedCtx = await deriveStepUpContext(tx, caller, { lock: true });
        if (!lockedCtx.ok) return { refused: "context" };
        if (
          (challenge.tenantId ?? null) !== (lockedCtx.ctx.tenantId ?? null) ||
          challenge.role !== lockedCtx.ctx.role
        ) {
          return { refused: "context" };
        }
        // TOTP factor freshness on the locked row (mirrors the login mint
        // boundary): a rotation or disable between match and consume refuses.
        if (usedFactor === "totp") {
          if (
            !fresh.mfaEnabled ||
            !fresh.totpSecretEncrypted ||
            fresh.totpSecretEncrypted !== ctx.user.totpSecretEncrypted
          ) {
            return { refused: "context" };
          }
        }

        // One-time step-up challenge — the concurrency arbiter for
        // duplicate submissions across every factor.
        const consumedChallenge = await tx
          .insert(consumedStepUpJtis)
          .values({
            jti: `step-up-challenge:${challenge.jti}`,
            userId: fresh.id,
            expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          })
          .onConflictDoNothing()
          .returning({ jti: consumedStepUpJtis.jti });
        if (consumedChallenge.length === 0) return { refused: "challenge-used" };

        if (webauthnConsume) {
          const consumedCeremony = await tx
            .insert(consumedStepUpJtis)
            .values({
              jti: `webauthn-step-up:${webauthnConsume.ceremonyJti}`,
              userId: fresh.id,
              expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            })
            .onConflictDoNothing()
            .returning({ jti: consumedStepUpJtis.jti });
          if (consumedCeremony.length === 0) return { refused: "ceremony-used" };
          const cas = await tx
            .update(webauthnCredentials)
            .set({ counter: webauthnConsume.newCounter, lastUsedAt: new Date() })
            .where(
              and(
                eq(webauthnCredentials.id, webauthnConsume.credId),
                eq(webauthnCredentials.userId, fresh.id),
                eq(webauthnCredentials.counter, webauthnConsume.expectedCounter),
              ),
            )
            .returning({ id: webauthnCredentials.id });
          if (cas.length !== 1) return { refused: "ceremony-used" };
        }

        if (usedFactor === "totp" && totpStep !== null) {
          // GLOBAL replay key (round 8): one accept per code across ALL
          // flows — login, step-up, enrollment confirm. Rotation opens a
          // fresh space via the factor-version segment.
          const consumedStep = await tx
            .insert(consumedStepUpJtis)
            .values({
              jti: `totp:${fresh.id}:${totpFactorVersion(fresh.totpSecretEncrypted)}:${totpStep}`,
              userId: fresh.id,
              expiresAt: new Date(Date.now() + 5 * 60 * 1000),
            })
            .onConflictDoNothing()
            .returning({ jti: consumedStepUpJtis.jti });
          if (consumedStep.length === 0) return { refused: "totp-replay" };
        }

        if (recoveryCodeId) {
          const burned = await consumeRecoveryCode(tx, recoveryCodeId);
          if (!burned) return { refused: "factor-race" };
        }
        if (emailOtpRowId) {
          const burned = await consumeEmailOtpRow(tx, emailOtpRowId);
          if (!burned) return { refused: "factor-race" };
        }

        // Every proof is consumed — clear the failure counter and SIGN
        // inside the same transaction (round 9). An injected signing
        // failure below throws, and drizzle rolls back every consumption
        // above: the challenge, ceremony/CAS, timestep, recovery/OTP row
        // and this clear all revert together.
        await clearMfaFailures(tx, caller.sub);
        if (stepUpFinalizeTestHook.beforeSign && finalizeHooksArmed()) {
          await stepUpFinalizeTestHook.beforeSign({
            userId: caller.sub,
            scope: challenge.scope,
          });
        }
        // Truthful assurance (rounds 7–9): the token carries the factor
        // that ACTUALLY completed, the LOCKED DB-derived tenant/role
        // context (namespaced), and the stable sid of the session that
        // completed it.
        const stepUpToken = await issueStepUpToken(
          {
            sub: caller.sub,
            tenantId: lockedCtx.ctx.tenantId ?? null,
            role: lockedCtx.ctx.role,
            email: lockedCtx.ctx.user.email,
          },
          challenge.scope,
          usedFactor,
          verifySessionId,
          challenge.workforceActionHash,
        );
        return { minted: true, stepUpToken };
      });
      } catch (err: any) {
        // A throw inside the transaction (signing failure, post-
        // verification DB failure) rolled back EVERY proof consumption —
        // the challenge stays live and the caller may retry it.
        identityRouteLog.logger.error({ err: err?.message }, "step-up finalization failed; consumption rolled back");
        return reply.status(500).send({ error: "Step-up finalization failed" });
      }

      if (!outcome.minted) {
        if (outcome.refused === "context") {
          return reply
            .status(403)
            .send({ error: "Step-up context changed. Re-authenticate." });
        }
        if (outcome.refused === "locked") {
          return reply.status(429).send({ error: "Account temporarily locked" });
        }
        if (outcome.refused === "totp-replay" || outcome.refused === "factor-race") {
          return reply.status(400).send({ error: "Verification failed" });
        }
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }

      const stepUpToken: string = outcome.stepUpToken;

      // Best-effort audit: consumption committed above; a failed audit
      // append must not strand a burned challenge without its token.
      try {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: ctx.tenantId || null,
          userId: caller.sub,
          eventType: "STEP_UP_VERIFIED",
          resourceType: "step-up",
          resourceId: challenge.scope,
          details: { scope: challenge.scope, factor: usedFactor },
          ipAddress: (req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
            req.ip ||
            null) as any,
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      } catch (err: any) {
        identityRouteLog.logger.warn({ err: err.message }, "step-up audit insert failed");
      }

      return { stepUpToken, scope: challenge.scope, factor: usedFactor, expiresIn: 300 };
    },
  );

  /**
   * Sprint 11 — internal endpoint so other services (admin-svc) can
   * delegate step-up verification here. Centralizing keeps the in-memory
   * single-use jti store authoritative across the platform.
   *
   * Caller supplies `{ token, scope, callerSub }`; we reuse the same
   * `requireStepUp` checks (purpose, sub match, scope match, jti single-
   * use). Authenticated with the shared `x-internal-key`.
   */
  app.post(
    "/api/auth/step-up/verify-internal",
    { schema: authStepUpVerifyInternalSchema },
    async (req: any, reply) => {
      const internalKey = req.headers["x-internal-key"];
      const ipAddress =
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
      const userAgent = (req.headers["user-agent"] as string) || null;
      const db = (app as any).db;

      const emitVerifyInternal = async (
        outcome: "success" | "failure",
        userId: string | null,
        details: Record<string, unknown>,
      ) => {
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: null,
            userId,
            eventType: "STEP_UP_VERIFY_INTERNAL",
            resourceType: "step_up_token",
            resourceId: (details.jti as string) || null,
            details: { outcome, ...details },
            ipAddress,
            userAgent,
          });
        } catch {
          // best-effort audit
        }
      };

      if (!matchesLegacyInternalSecret(internalKey, INTERNAL_KEY)) {
        await emitVerifyInternal("failure", null, { reason: "internal-key-mismatch" });
        return reply.status(401).send({ valid: false, reason: "internal-key-mismatch" });
      }
      if (!ADMIN_ENTERPRISE.STEP_UP_AUTH) {
        // Step-up flag off → consider every call valid; keeps behavior
        // identical to the in-process `requireStepUp` no-op branch.
        return { valid: true, skipped: true };
      }
      const { token, scope, callerSub, callerTenantId, callerRole, callerSid } =
        (req.body || {}) as {
          token?: string;
          scope?: string;
          callerSub?: string;
          callerTenantId?: string | null;
          callerRole?: string;
          callerSid?: string;
        };
      if (!token || !scope || !callerSub) {
        await emitVerifyInternal("failure", callerSub ?? null, {
          reason: "missing-fields",
          scope: scope ?? null,
        });
        return reply.status(400).send({ valid: false, reason: "missing-fields" });
      }
      let claims: StepUpJWT;
      try {
        claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
      } catch {
        await emitVerifyInternal("failure", callerSub, { reason: "invalid-or-expired", scope });
        return reply.status(403).send({ valid: false, reason: "invalid-or-expired" });
      }
      if (claims.purpose !== "step-up" || claims.token_use !== "step_up") {
        await emitVerifyInternal("failure", callerSub, { reason: "wrong-purpose", scope });
        return reply.status(403).send({ valid: false, reason: "wrong-purpose" });
      }
      if (claims.sub !== callerSub) {
        await emitVerifyInternal("failure", callerSub, { reason: "sub-mismatch", scope });
        return reply.status(403).send({ valid: false, reason: "sub-mismatch" });
      }
      if (claims.scope !== scope) {
        await emitVerifyInternal("failure", callerSub, {
          reason: "scope-mismatch",
          scope,
          claimScope: claims.scope,
        });
        return reply.status(403).send({ valid: false, reason: "scope-mismatch" });
      }
      // Exact namespaced authorization context + stable session binding
      // (rounds 8–9): the token is valid only for the tenant/role context
      // it was completed in and only for the LOGIN SESSION that completed
      // it. Callers supply their verified bearer's tenantId/role/sid;
      // tenants compare via `?? null` so a tenant-less platform context
      // (null) never aliases "" or undefined.
      if (
        !claims.stepUpCtx ||
        (claims.stepUpCtx.tenantId ?? null) !== (callerTenantId ?? null) ||
        claims.stepUpCtx.role !== callerRole
      ) {
        await emitVerifyInternal("failure", callerSub, { reason: "context-mismatch", scope });
        return reply.status(403).send({ valid: false, reason: "context-mismatch" });
      }
      if (!claims.sid || !callerSid || claims.sid !== callerSid) {
        await emitVerifyInternal("failure", callerSub, { reason: "session-mismatch", scope });
        return reply.status(403).send({ valid: false, reason: "session-mismatch" });
      }
      if (!claims.jti) {
        await emitVerifyInternal("failure", callerSub, { reason: "missing-jti", scope });
        return reply.status(403).send({ valid: false, reason: "missing-jti" });
      }
      if (await checkAndConsumeJti(claims.jti, claims.sub)) {
        await emitVerifyInternal("failure", callerSub, {
          reason: "already-used",
          scope,
          jti: claims.jti,
        });
        return reply.status(403).send({ valid: false, reason: "already-used" });
      }
      await emitVerifyInternal("success", callerSub, { scope, jti: claims.jti });
      return { valid: true, jti: claims.jti, scope: claims.scope };
    },
  );
}

// Avoid unused-import warnings for verifyStepUpChallengeToken (exported for tests).
export { verifyStepUpChallengeToken };
