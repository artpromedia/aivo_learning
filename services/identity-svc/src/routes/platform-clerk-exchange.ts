/**
 * Dedicated Clerk exchange for the PLATFORM CONTROL PLANE (red-team WS-R2).
 *
 * POST /api/auth/platform/clerk-exchange
 *   Authorization: Bearer <Clerk session token from the CONTROL-PLANE Clerk
 *   instance>. Called server-to-server by the platform-admin BFF
 *   (admin.aivolearning.com) — never by the customer app, never by a browser
 *   directly.
 *
 * This is deliberately NOT the public customer exchange
 * (routes/clerk-exchange.ts). The two share no trust hierarchy:
 *
 *   - Separate instance pinning: the token must verify against
 *     CLERK_PLATFORM_JWT_KEY, carry CLERK_PLATFORM_ISSUER, and carry an azp
 *     from CLERK_PLATFORM_AUTHORIZED_PARTIES. The control plane is
 *     browser-only, so a token with NO azp is refused here (stricter than
 *     the customer exchange's native allowance) — a customer-instance token
 *     can never pass, whatever it claims.
 *   - Pre-existing privileged link ONLY: the subject must already hold an
 *     ACTIVE identity_links row scoped to the platform issuer. There is no
 *     email/phone adoption, no ledger bootstrap, no invitation, and no
 *     Backend API profile fetch on this path — operators are linked through
 *     the sanctioned CLI (--privileged-evidence) or SCIM, never at sign-in.
 *   - Platform role only: the linked user must be in PLATFORM_ADMIN_ROLES;
 *     everything else is refused without confirming what the account is.
 *   - MFA/assurance parity with /api/auth/admin-login: mfaRequiredFor forces
 *     every platform role through the identity-svc MFA challenge
 *     (mfaPending → the BFF's existing /api/auth/verify-mfa rail → aal2
 *     host-only aivo_platform_session). Clerk-side MFA does not waive it.
 *   - No refresh token and no cookies: like the customer Clerk mode, the
 *     Clerk session is the durable credential; the BFF session (30 min,
 *     host-only, audience-pinned) re-exchanges to renew.
 *
 * DARK BY DEFAULT: until PLATFORM_CLERK_ENABLED=true AND the three
 * CLERK_PLATFORM_* variables are configured, the route answers a
 * non-disclosing 404 (§4 posture — the platform surface is never revealed
 * by the customer-facing deployment this service also serves).
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { verifyToken } from "@clerk/backend";
import { users, identityLinks, auditEvents, appendAudit } from "@aivo/db";
import { and, eq } from "drizzle-orm";
import { isPlatformRole } from "@aivo/security";
import { aivoTokenTtlSeconds } from "../lib/clerk/verify.js";
import { mintAccessToken, mfaRequiredFor, startMfaForLogin } from "./auth.js";
import { recordAdminLogin } from "../services/admin-session.js";

const CLOCK_SKEW_MS = 5_000;
const MIN_REMAINING_SECONDS = 5;

export interface PlatformClerkConfig {
  ready: boolean;
  issuer: string;
  jwtKey: string;
  authorizedParties: string[];
}

/** Read the platform-instance pinning fresh on every call (no cache — the
 *  flag flip must not require more than a pod restart, and tests re-env). */
export function platformClerkConfig(): PlatformClerkConfig {
  const enabled = process.env.PLATFORM_CLERK_ENABLED === "true";
  const issuer = (process.env.CLERK_PLATFORM_ISSUER ?? "").replace(/\/+$/, "");
  const jwtKey = process.env.CLERK_PLATFORM_JWT_KEY ?? "";
  const authorizedParties = (process.env.CLERK_PLATFORM_AUTHORIZED_PARTIES ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    ready: enabled && !!issuer && !!jwtKey && authorizedParties.length > 0,
    issuer,
    jwtKey,
    authorizedParties,
  };
}

const UNAUTHORIZED = { error: "unauthorized" };
const NOT_FOUND = { error: "Not found" };

function bearerFrom(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h || Array.isArray(h)) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1]! : null;
}

function clientIpFrom(req: FastifyRequest): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

export async function registerPlatformClerkExchangeRoutes(app: FastifyInstance) {
  app.post(
    "/api/auth/platform/clerk-exchange",
    {
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
      schema: { tags: ["Auth"] },
    },
    async (req, reply) => {
      const cfg = platformClerkConfig();
      // §4: an unprovisioned/disabled control-plane door does not exist.
      if (!cfg.ready) return reply.status(404).send(NOT_FOUND);

      const raw = bearerFrom(req);
      if (!raw) return reply.status(401).send(UNAUTHORIZED);

      // Networkless verification against the PLATFORM instance key only —
      // this path never holds or uses a Clerk secret key.
      let payload: Record<string, unknown>;
      try {
        payload = (await verifyToken(raw, {
          jwtKey: cfg.jwtKey,
          clockSkewInMs: CLOCK_SKEW_MS,
        })) as unknown as Record<string, unknown>;
      } catch {
        return reply.status(401).send(UNAUTHORIZED);
      }

      const iss = typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
      if (!iss || iss !== cfg.issuer) return reply.status(401).send(UNAUTHORIZED);

      // Control plane is browser-only: azp is REQUIRED and must be pinned to
      // the admin host (stricter than the customer exchange, which accepts
      // azp-less native tokens).
      const azp = typeof payload.azp === "string" ? payload.azp : "";
      if (!azp || !cfg.authorizedParties.includes(azp)) {
        return reply.status(401).send(UNAUTHORIZED);
      }

      const sub = typeof payload.sub === "string" ? payload.sub : "";
      const sid = typeof payload.sid === "string" ? payload.sid : "";
      if (!sub.startsWith("user_") || !sid) return reply.status(401).send(UNAUTHORIZED);

      const exp = typeof payload.exp === "number" ? payload.exp : 0;
      const remaining = Math.floor(exp - Date.now() / 1000);
      if (remaining < MIN_REMAINING_SECONDS) return reply.status(401).send(UNAUTHORIZED);

      const db = (app as any).db;

      // Pre-existing privileged link ONLY — the single lane onto this plane.
      const [link] = await db
        .select()
        .from(identityLinks)
        .where(
          and(
            eq(identityLinks.provider, "clerk"),
            eq(identityLinks.issuer, cfg.issuer),
            eq(identityLinks.externalId, sub),
            eq(identityLinks.status, "active"),
          ),
        )
        .limit(1);
      if (!link) {
        // Disclosed only to a Clerk-verified control-plane caller: the
        // account exists Clerk-side but has no sanctioned platform link.
        return reply.status(403).send({ error: "platform_link_required" });
      }

      const [user] = await db.select().from(users).where(eq(users.id, link.userId)).limit(1);
      if (!user || user.deactivatedAt) return reply.status(401).send(UNAUTHORIZED);
      if (!isPlatformRole(user.role)) {
        // A platform-issuer link pointing at a non-platform account is a
        // provisioning defect — refuse loudly enough for ops to see, without
        // confirming what the account is instead.
        return reply.status(403).send({ error: "ROLE_NOT_AUTHORIZED" });
      }

      // Assurance parity with admin-login: every platform role is MFA-forced
      // (MFA_FORCED_ROLES), so the Clerk credential alone never mints the
      // session — the BFF completes /api/auth/verify-mfa and only then
      // writes the aal2 host-only cookie.
      if (await mfaRequiredFor(db, user)) {
        if (!user.mfaEnabled) {
          await db
            .update(users)
            .set({ mfaEnabled: true, mfaMethod: "email" })
            .where(eq(users.id, user.id));
        }
        try {
          const challenge = await startMfaForLogin(db, {
            id: user.id,
            email: user.email!,
            name: user.name,
            mfaMethod: user.mfaMethod,
          });
          return {
            mfaPending: true,
            mfaToken: challenge.mfaToken,
            mfaMethod: challenge.mfaMethod,
            // The VERIFIED control-plane Clerk identity, returned so the BFF
            // can carry it across the MFA hop and anchor the eventual
            // aivo_platform_session to it (red-team P1-3). Server-to-server
            // response only — never rendered to a browser.
            clerk: { issuer: cfg.issuer, subject: sub, sessionId: sid },
          };
        } catch (err) {
          req.log.error({ err }, "platform-clerk-exchange: failed to start MFA challenge");
          return reply
            .status(502)
            .send({ error: "Failed to send verification code. Please try again." });
        }
      }

      const clientIp = clientIpFrom(req);
      await db
        .update(users)
        .set({ lastLoginAt: new Date(), lastLoginIp: clientIp })
        .where(eq(users.id, user.id));
      await db
        .update(identityLinks)
        .set({ lastUsedAt: new Date() })
        .where(eq(identityLinks.id, link.id));

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "PLATFORM_CLERK_LOGIN",
        resourceType: "user",
        resourceId: user.id,
        details: { via: "platform-clerk-exchange" },
        ipAddress: clientIp,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      try {
        await recordAdminLogin(db, user.id, `clerk:${sub}`, req.headers, clientIp);
      } catch (err) {
        req.log.warn({ err }, "platform-clerk-exchange: failed to record admin login");
      }

      const ttlSeconds = aivoTokenTtlSeconds();
      const accessToken = await mintAccessToken(db, user, `${ttlSeconds}s`);
      // Same success shape as admin-login/admin-sso-exchange so the BFF's
      // existing session writer consumes it unchanged; no refresh token, no
      // cookies — renewal is a re-exchange against the live Clerk session.
      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
        },
        accessToken,
        expiresIn: ttlSeconds,
      };
    },
  );
}
