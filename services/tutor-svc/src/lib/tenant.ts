import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners, users } from "@aivo/db";
import {
  verifyJWT,
  JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
  matchesLegacyInternalSecret,
  isAuthorizedMetricsScrape,
  metricsScrapeToken,
} from "@aivo/security";
import { testHelpersEnabled } from "../routes/test-helpers.js";
import { isServedTutorApiDocsUrl } from "./api-docs.js";
import { tutorRouteLog } from "./route-log.js";

const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (process.env.NODE_ENV === "production" && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_SERVICE_TOKEN must be set in production (shared secret for inter-service calls).",
  );
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: JWTPayload | { sub: string; role: "service"; tenantId: string; serviceName?: string };
  }
}

/**
 * Global authentication for tutor-svc. See learning-svc/lib/tenant.ts
 * for the full policy. Same Bearer/cookie/x-service-token rules apply,
 * including the Prometheus scrape credential that opens GET /metrics only.
 */
export function registerAuthHook(app: FastifyInstance): void {
  const expectedServiceToken = INTERNAL_SERVICE_TOKEN || internalSenderSecret("INTERNAL_SERVICE_TOKEN");
  const expectedScrapeToken = metricsScrapeToken();

  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const url = req.url || "";
    // Exact paths only (query ignored): a /health prefix match also let any
    // route merely starting with /health through without a credential, the
    // same class as the old /docs bypass (X11).
    const path = url.split("?", 1)[0];
    if (
      req.method === "OPTIONS" ||
      path === "/" ||
      path === "/health" ||
      path === "/api/tutors/version"
    ) {
      return;
    }

    // API docs (lib/api-docs.ts): exempt only while they are actually served
    // (development/test, or staging with the explicit opt-in) and only for
    // /docs and paths under it. In production nothing is registered there and
    // the old "/docs" / "/json" prefix bypass is gone, so a future route that
    // happens to start with either prefix can never skip authentication.
    if (isServedTutorApiDocsUrl(url)) {
      return;
    }

    // Test-only fixture helpers (routes/test-helpers.ts) authenticate with
    // the x-fixture-auth shared secret checked inside each handler, not a
    // JWT. The exemption exists only while the gated module is registered
    // (TUTOR_TEST_MODE=1 outside production with FIXTURE_AUTH_TOKEN set);
    // otherwise /api/__test__/* stays behind the normal auth wall.
    if (url.startsWith("/api/__test__/") && testHelpersEnabled()) {
      return;
    }

    if (isAuthorizedMetricsScrape(req.method, url, req.headers.authorization, expectedScrapeToken)) {
      return;
    }

    const auth = await extractAuth(req);
    if (auth?.sub) {
      // ADR 0020 — x-aivo-active-role is a hint, never a grant. Reject (and
      // audit) a header naming a role the token does not grant.
      const activeRole = checkActiveRole(auth.role, req.headers[ACTIVE_ROLE_HEADER], {
        availableRoles: (auth as { availableRoles?: string[] }).availableRoles,
      });
      if (!activeRole.ok) {
        tutorRouteLog.logger.warn(
          {
            event: ACTIVE_ROLE_SPOOFING_EVENT,
            userId: auth.sub,
            tenantId: auth.tenantId,
            requested: activeRole.requested,
            granted: activeRole.granted,
          },
          "rejected x-aivo-active-role header (token does not grant the requested role)",
        );
        reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
        return;
      }
      req.auth = auth;
      return;
    }

    const serviceToken = req.headers["x-service-token"];
    // Constant-time compare; an unset token never matches (SEC-2).
    if (matchesLegacyInternalSecret(serviceToken, expectedServiceToken)) {
      // The shared secret authenticates the transport only. Delegation
      // context rides the canonical service-call headers (@aivo/security
      // service-client): the caller names itself (x-internal-service) and
      // the tenant scope it acts in (x-tenant-id). Learner-scoped gates
      // (lib/scope.ts checkServiceDelegation) enforce both — a bare service
      // token is not authority over any child.
      const nameHeader = req.headers["x-internal-service"];
      const tenantHeader = req.headers["x-tenant-id"];
      req.auth = {
        sub: "service",
        role: "service",
        tenantId: typeof tenantHeader === "string" ? tenantHeader.trim() : "",
        serviceName:
          typeof nameHeader === "string" && nameHeader.trim() ? nameHeader.trim() : undefined,
      };
      return;
    }

    reply.code(401).send({ error: "Authentication required" });
  });
}

export async function extractAuth(request: FastifyRequest): Promise<JWTPayload | null> {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      return await verifyJWT(authHeader.slice(7));
    } catch {
      return null;
    }
  }
  const cookieHeader = request.headers.cookie || "";
  const match = cookieHeader.match(/access_token=([^;]+)/);
  if (match) {
    try {
      return await verifyJWT(match[1]);
    } catch {
      return null;
    }
  }
  return null;
}

export async function resolveTenantIdForLearner(
  request: FastifyRequest,
  db: any,
  learnerId?: string | null,
): Promise<string | null> {
  const auth = await extractAuth(request);
  if (auth?.tenantId) return auth.tenantId;

  if (learnerId) {
    try {
      const [row] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      if (row?.tenantId) return row.tenantId;
    } catch {}
  }
  return null;
}

export async function resolveTenantIdForUser(
  request: FastifyRequest,
  db: any,
  userId?: string | null,
  _bodyTenantIdIgnored?: string | null,
): Promise<string | null> {
  const auth = await extractAuth(request);
  if (auth?.tenantId) return auth.tenantId;

  if (userId) {
    try {
      const [row] = await db
        .select({ tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, userId));
      if (row?.tenantId) return row.tenantId;
    } catch {}
  }
  return null;
}
