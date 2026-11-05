/**
 * Account linking (PR3-P1-06) — the real link/unlink backend that replaces
 * the web's ACCOUNT_LINK_NOT_WIRED stubs.
 *
 *   GET    /api/auth/links            → caller's links + provider registry
 *   POST   /api/auth/links/:provider  → verify provider id_token, link
 *   DELETE /api/auth/links/:provider  → unlink
 *
 * Guarantees:
 *   - writes run behind requireStepUp("account:link") (flag-gated rollout;
 *     enforcement flips on with ADMIN_ENTERPRISE.STEP_UP_AUTH);
 *   - the link is written ONLY for a verified ID token (issuer, audience,
 *     signature, expiry — see lib/link-providers);
 *   - takeover protection: (provider, externalId) unique across users →
 *     409 ACCOUNT_LINK_TAKEN, attempt audited as ACCOUNT_LINK_REJECTED;
 *   - one link per provider per user → 409 ALREADY_LINKED;
 *   - lockout protection: unlinking the last sign-in method of a
 *     passwordless account → 409 CANNOT_UNLINK_LAST_CREDENTIAL;
 *   - users.googleId/appleId are backfilled/cleared so the existing social
 *     login flow keeps resolving;
 *   - every outcome is appended to the hash-chained audit trail.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, ne } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { appendAudit, auditEvents, identityLinks, users } from "@aivo/db";
import { requireStepUp } from "./step-up.js";
import {
  LINK_PROVIDERS,
  isLinkProvider,
  providerConfigured,
  verifyLinkIdToken,
  type LinkProvider,
} from "../lib/link-providers.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

interface BearerUser {
  sub: string;
  tenantId?: string;
  role?: string;
  email?: string;
}

async function requireUserFromBearer(req: any, reply: any): Promise<BearerUser | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE })) as BearerUser;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

function clientContext(req: any): { ipAddress: string; userAgent: string } {
  return {
    ipAddress: req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || "",
    userAgent: String(req.headers["user-agent"] ?? ""),
  };
}

export async function registerAccountLinkRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  /** List the caller's links merged with the provider registry. */
  app.get("/api/auth/links", async (req: any, reply: any) => {
    const user = await requireUserFromBearer(req, reply);
    if (!user) return;
    if (!db) return reply.status(503).send({ error: "identity-svc: database is not provisioned" });

    const rows = await db
      .select({
        provider: identityLinks.provider,
        email: identityLinks.email,
        displayName: identityLinks.displayName,
        linkedAt: identityLinks.linkedAt,
      })
      .from(identityLinks)
      .where(eq(identityLinks.userId, user.sub));
    const byProvider = new Map<string, { email: string | null; linkedAt: Date | null }>(
      rows.map((r: any) => [r.provider as string, { email: r.email ?? null, linkedAt: r.linkedAt ?? null }]),
    );

    return reply.send({
      links: rows,
      providers: (Object.keys(LINK_PROVIDERS) as LinkProvider[]).map((p) => ({
        provider: p,
        label: LINK_PROVIDERS[p].label,
        available: providerConfigured(p),
        linked: byProvider.has(p),
        email: byProvider.get(p)?.email ?? null,
        linkedAt: byProvider.get(p)?.linkedAt ?? null,
      })),
    });
  });

  /** Link: verify the provider ID token, enforce collision/takeover rules. */
  app.post<{ Params: { provider: string }; Body: { idToken?: string } }>(
    "/api/auth/links/:provider",
    { preHandler: requireStepUp("account:link") },
    async (req: any, reply: any) => {
      const user = await requireUserFromBearer(req, reply);
      if (!user) return;
      if (!db) return reply.status(503).send({ error: "identity-svc: database is not provisioned" });
      const { provider } = req.params as { provider: string };
      if (!isLinkProvider(provider)) return reply.status(400).send({ error: "Unknown provider" });
      const idToken = (req.body as { idToken?: string } | null)?.idToken;
      if (!idToken) return reply.status(400).send({ error: "idToken is required" });

      const ctx = clientContext(req);
      let verified;
      try {
        verified = await verifyLinkIdToken(provider, idToken);
      } catch (err: any) {
        return reply.status(401).send({ error: `Provider token rejected: ${err?.message ?? "invalid token"}` });
      }

      // Takeover guard: this external identity may not belong to someone else.
      const [taken] = await db
        .select({ id: identityLinks.id, userId: identityLinks.userId })
        .from(identityLinks)
        .where(and(eq(identityLinks.provider, provider), eq(identityLinks.externalId, verified.externalId)));
      if (taken && taken.userId !== user.sub) {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: user.tenantId || null,
          userId: user.sub,
          eventType: "ACCOUNT_LINK_REJECTED",
          resourceType: "identity_link",
          resourceId: verified.externalId,
          details: { provider, reason: "taken" },
          ...ctx,
        });
        return reply.status(409).send({ error: "This external account is already linked to a different AIVO account.", code: "ACCOUNT_LINK_TAKEN" });
      }

      const [mine] = await db
        .select({ id: identityLinks.id })
        .from(identityLinks)
        .where(and(eq(identityLinks.userId, user.sub), eq(identityLinks.provider, provider)));
      if (mine) {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: user.tenantId || null,
          userId: user.sub,
          eventType: "ACCOUNT_LINK_REJECTED",
          resourceType: "identity_link",
          resourceId: mine.id,
          details: { provider, reason: "already_linked" },
          ...ctx,
        });
        return reply.status(409).send({ error: `A ${LINK_PROVIDERS[provider].label} account is already linked. Disconnect it first.`, code: "ALREADY_LINKED" });
      }

      const [link] = await db
        .insert(identityLinks)
        .values({
          userId: user.sub,
          tenantId: user.tenantId || null,
          provider,
          externalId: verified.externalId,
          email: verified.email,
          emailVerified: verified.emailVerified,
          displayName: verified.displayName,
        })
        .returning();

      // Keep the legacy social-login columns resolving.
      if (provider === "google") {
        await db.update(users).set({ googleId: verified.externalId }).where(eq(users.id, user.sub));
      } else if (provider === "apple") {
        await db.update(users).set({ appleId: verified.externalId }).where(eq(users.id, user.sub));
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.sub,
        eventType: "ACCOUNT_LINK_ADDED",
        resourceType: "identity_link",
        resourceId: link?.id ?? verified.externalId,
        details: { provider, externalId: verified.externalId, email: verified.email },
        ...ctx,
      });
      return reply.send({ connected: true, provider });
    },
  );

  /** Unlink — with last-credential lockout protection. */
  app.delete<{ Params: { provider: string } }>(
    "/api/auth/links/:provider",
    { preHandler: requireStepUp("account:link") },
    async (req: any, reply: any) => {
      const user = await requireUserFromBearer(req, reply);
      if (!user) return;
      if (!db) return reply.status(503).send({ error: "identity-svc: database is not provisioned" });
      const { provider } = req.params as { provider: string };
      if (!isLinkProvider(provider)) return reply.status(400).send({ error: "Unknown provider" });

      const [existing] = await db
        .select({ id: identityLinks.id, externalId: identityLinks.externalId })
        .from(identityLinks)
        .where(and(eq(identityLinks.userId, user.sub), eq(identityLinks.provider, provider)));
      if (!existing) return reply.status(404).send({ error: "No linked account for this provider" });

      // Lockout guard: a passwordless account must keep at least one sign-in
      // method (another link or a password).
      const [account] = await db
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, user.sub));
      const others = await db
        .select({ id: identityLinks.id })
        .from(identityLinks)
        .where(and(eq(identityLinks.userId, user.sub), ne(identityLinks.provider, provider)));
      if (!account?.passwordHash && others.length === 0) {
        return reply.status(409).send({
          error: "This is the only way to sign in to this account. Set a password before disconnecting it.",
          code: "CANNOT_UNLINK_LAST_CREDENTIAL",
        });
      }

      await db.delete(identityLinks).where(eq(identityLinks.id, existing.id));
      if (provider === "google") {
        await db.update(users).set({ googleId: null }).where(eq(users.id, user.sub));
      } else if (provider === "apple") {
        await db.update(users).set({ appleId: null }).where(eq(users.id, user.sub));
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.sub,
        eventType: "ACCOUNT_LINK_REMOVED",
        resourceType: "identity_link",
        resourceId: existing.id,
        details: { provider, externalId: existing.externalId },
        ...clientContext(req),
      });
      return reply.send({ disconnected: true, provider });
    },
  );
}
