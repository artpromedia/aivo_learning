/**
 * PR2: District Learner Instant Login (Clever, ClassLink, Google) & Revocable
 * QR/Badge Login Routes.
 *
 * - POST /api/sso/instant/:provider/login (provider = clever | classlink | google)
 *     CLOSED: refuses every request with 403 provider_assertion_required, before
 *     the body is parsed, until a provider sign-in that verifies the provider's
 *     token exists (D20 N1, IN-1).
 * - POST /api/auth/learner-badge/issue
 *     Teacher / school-admin / district-admin issues a signed revocable QR badge.
 * - POST /api/auth/learner-badge/revoke
 *     Immediately revokes a badgeId or all badges for a learner in the tenant.
 * - POST /api/auth/learner-badge/login
 *     Shared-device learner sign-in via QR/badge code (never elevates role).
 */
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { appendAudit, auditEvents, learners, sessions, users } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import QRCode from "qrcode";
import { signAccessToken } from "../lib/jwt.js";
import { refreshTtlMs } from "../services/admin-session.js";
import { setSurfaceCookie } from "../lib/surface-cookie.js";
import {
  issueLearnerBadgeToken,
  revokeLearnerBadge,
  verifyLearnerBadgeToken,
} from "../services/learner-sso.js";

const BADGE_ISSUER_ROLES = new Set([
  "TEACHER",
  "SCHOOL_ADMIN",
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
  "SPED_LEAD",
]);

function hashRefreshToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

async function resolveStaffActor(req: any): Promise<{ sub: string; role: string; tenantId: string } | null> {
  if (req.auth?.sub && req.auth?.role && req.auth?.tenantId) {
    return {
      sub: String(req.auth.sub),
      role: String(req.auth.role).toUpperCase(),
      tenantId: String(req.auth.tenantId),
    };
  }
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) return null;
  try {
    const claims: any = await verifyJWT(authHeader.slice(7).trim());
    if (!claims?.sub || !claims?.role || !claims?.tenantId) return null;
    return {
      sub: String(claims.sub),
      role: String(claims.role).toUpperCase(),
      tenantId: String(claims.tenantId),
    };
  } catch {
    return null;
  }
}

async function mintLearnerSession(
  db: any,
  req: any,
  reply: any,
  user: any,
  learner: any,
  provider: string,
  amr: string[],
) {
  const sessionId = crypto.randomUUID();
  const authTime = new Date();
  const accessToken = await signAccessToken(
    {
      sub: user.id,
      learnerId: learner.id,
      tenantId: user.tenantId,
      role: "LEARNER",
      email: user.email ?? undefined,
      name: user.name,
      sid: sessionId,
      auth_time: Math.floor(authTime.getTime() / 1000),
    },
    { amr },
  );

  const rawRefreshToken = crypto.randomUUID();
  const ttlMs = refreshTtlMs("LEARNER");
  const hashedRT = hashRefreshToken(rawRefreshToken);

  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    refreshToken: hashedRT,
    expiresAt: new Date(Date.now() + ttlMs),
    provider,
    amr: JSON.stringify(amr),
    acr: "aal1",
    authenticatedAt: authTime,
  });

  reply.setCookie("refreshToken", rawRefreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ttlMs / 1000),
  });
  await setSurfaceCookie(reply, "LEARNER");

  return {
    accessToken,
    sessionId,
    learner: {
      id: learner.id,
      userId: user.id,
      name: learner.name ?? user.name,
      tenantId: user.tenantId,
      role: "LEARNER" as const,
      gradeLevel: learner.gradeLevel ?? null,
    },
  };
}

export async function registerLearnerSsoRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * District learner instant login (Clever, ClassLink, Google Workspace for Education).
   *
   * CLOSED (D20 N1, finding IN-1). This route used to mint a learner session
   * from a tenantId plus an email or externalId taken from the request body,
   * without verifying any assertion from the identity provider, and the web
   * BFF forwarded it without a session. Anyone who knew a district tenant id
   * and a rostered learner's email or external id could sign in as that
   * child. It now refuses every request and reads neither the body nor the
   * database. The refusal is sent from an onRequest hook, which Fastify runs
   * before it parses the body, so a malformed, oversized or unsupported body
   * gets the same 403 as any other request and not a parser error. The
   * handler repeats the refusal so the route stays closed if the hook is ever
   * removed. It reopens only as a provider sign-in that verifies the
   * provider's token server-side (D20 proposal 1); a body field is never
   * proof of who someone is. Learners keep the teacher-issued badge login
   * below, and the OIDC and SAML sign-ins, which verify their assertions.
   */
  const refuseInstantLogin = (reply: any) =>
    reply
      .header("cache-control", "no-store")
      .status(403)
      .send({
        error: "provider_assertion_required",
        message:
          "This school sign-in is not available. Sign in with your school's sign-in button, or ask your teacher for your sign-in badge.",
      });

  app.post("/api/sso/instant/:provider/login", {
    onRequest: async (_req: any, reply: any) => refuseInstantLogin(reply),
  }, async (_req: any, reply: any) => refuseInstantLogin(reply));

  /**
   * Issue a revocable QR / badge login token for a rostered learner.
   * Teacher / school admin / district admin only, strictly tenant-scoped.
   */
  app.post("/api/auth/learner-badge/issue", async (req: any, reply) => {
    const actor = await resolveStaffActor(req);
    if (!actor || !BADGE_ISSUER_ROLES.has(actor.role)) {
      return reply.status(403).send({
        error: "forbidden",
        message: "Only an authenticated teacher or school administrator can issue student login badges.",
      });
    }

    const body = (req.body || {}) as { learnerId?: string; ttlHours?: number };
    const learnerId = String(body.learnerId ?? "").trim();
    if (!learnerId) {
      return reply.status(400).send({ error: "learner_id_required", message: "learnerId is required." });
    }

    const [learner] = await db
      .select()
      .from(learners)
      .where(
        and(
          eq(learners.id, learnerId),
          eq(learners.tenantId, actor.tenantId),
          isNull(learners.districtReleasedAt),
        ),
      )
      .limit(1);

    if (!learner) {
      return reply.status(404).send({
        error: "learner_not_found",
        message: "No active rostered learner was found in your school for that ID.",
      });
    }

    const issued = issueLearnerBadgeToken({
      tenantId: actor.tenantId,
      learnerId: learner.id,
      learnerUserId: learner.userId,
      issuedBy: actor.sub,
      ttlHours: body.ttlHours,
    });

    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(issued.qrPayload, { width: 256, margin: 1 });
    } catch {
      qrDataUrl = null;
    }

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: actor.tenantId,
      userId: actor.sub,
      eventType: "LEARNER_BADGE_ISSUED",
      resourceType: "learner",
      resourceId: learner.id,
      details: { badgeId: issued.badgeId, expiresAt: issued.expiresAt },
      ipAddress: clientIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    return reply.status(201).send({
      ...issued,
      qrDataUrl,
    });
  });

  /**
   * Immediately revoke a specific badgeId or all badges for a learner in the tenant.
   */
  app.post("/api/auth/learner-badge/revoke", async (req: any, reply) => {
    const actor = await resolveStaffActor(req);
    if (!actor || !BADGE_ISSUER_ROLES.has(actor.role)) {
      return reply.status(403).send({
        error: "forbidden",
        message: "Only an authenticated teacher or school administrator can revoke student login badges.",
      });
    }

    const body = (req.body || {}) as { badgeId?: string; learnerId?: string };
    const badgeId = body.badgeId ? String(body.badgeId).trim() : undefined;
    const learnerId = body.learnerId ? String(body.learnerId).trim() : undefined;
    if (!badgeId && !learnerId) {
      return reply.status(400).send({
        error: "badge_or_learner_required",
        message: "Specify badgeId or learnerId to revoke.",
      });
    }

    const result = revokeLearnerBadge({
      tenantId: actor.tenantId,
      badgeId,
      learnerId,
      revokedBy: actor.sub,
    });

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: actor.tenantId,
      userId: actor.sub,
      eventType: "LEARNER_BADGE_REVOKED",
      resourceType: "learner",
      resourceId: learnerId || badgeId || actor.sub,
      details: { badgeId: badgeId ?? null, learnerId: learnerId ?? null },
      ipAddress: clientIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    return reply.status(200).send({ ok: result.revoked, badgeId: badgeId ?? null, learnerId: learnerId ?? null });
  });

  /**
   * Shared-device learner sign-in using a teacher-issued QR / badge token.
   */
  app.post("/api/auth/learner-badge/login", async (req: any, reply) => {
    const body = (req.body || {}) as { badgeToken?: string; qrPayload?: string };
    const raw = String(body.badgeToken ?? body.qrPayload ?? "").trim();
    const verified = verifyLearnerBadgeToken(raw);
    if (!verified.valid) {
      return reply.status(401).send({
        error: verified.code,
        message: verified.message,
      });
    }

    const { payload } = verified;
    const [learner] = await db
      .select()
      .from(learners)
      .where(
        and(
          eq(learners.id, payload.learnerId),
          eq(learners.tenantId, payload.tenantId),
          eq(learners.userId, payload.learnerUserId),
          isNull(learners.districtReleasedAt),
        ),
      )
      .limit(1);

    if (!learner) {
      return reply.status(403).send({
        error: "learner_not_rostered",
        message: "This student badge no longer matches an active rostered learner.",
      });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.id, payload.learnerUserId),
          eq(users.tenantId, payload.tenantId),
          eq(users.role, "LEARNER"),
        ),
      )
      .limit(1);

    if (!user || user.isActive === false || user.deactivatedAt) {
      return reply.status(403).send({
        error: "learner_deactivated",
        message: "This student account is inactive. Ask your teacher for help.",
      });
    }

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: user.tenantId,
      userId: user.id,
      eventType: "LEARNER_BADGE_LOGIN",
      resourceType: "learner",
      resourceId: learner.id,
      details: { badgeId: payload.badgeId },
      ipAddress: clientIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    const minted = await mintLearnerSession(db, req, reply, user, learner, "badge", ["badge"]);
    return reply.status(200).send({
      ok: true,
      badgeId: payload.badgeId,
      ...minted,
    });
  });
}
