/**
 * DB-08: the child's words from a safety disclosure are read one excerpt at a
 * time, only by a named designated reporter of the tenant or a platform safety
 * moderator, through `aivo_read_safety_disclosure_excerpt`, which logs every
 * read. Listing returns metadata only, never the words.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { emitCommsAudit } from "../lib/audit.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function caller(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return void reply.status(401).send({ error: "Missing authorization header" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return void reply.status(401).send({ error: "Invalid token" });
  }
}

/** The tenant and reader role the caller reads as, or null after replying. */
async function readerScope(db: any, req: any, reply: any, requestedTenant?: string) {
  const user = req.user as { sub: string; role: string; tenantId?: string };
  if (user.role === "PLATFORM_ADMIN") {
    if (!requestedTenant || !UUID_RE.test(requestedTenant)) {
      reply.status(400).send({ error: "tenantId is required", code: "tenant_required" });
      return null;
    }
    return { tenantId: requestedTenant, role: "safety_moderator" as const };
  }
  if (!user.tenantId || !UUID_RE.test(user.tenantId)) {
    reply.status(403).send({ error: "Forbidden", code: "not_designated_reporter" });
    return null;
  }
  const { schoolSafeguardingContacts, withTenantContext } = await import("@aivo/db");
  const named: unknown[] = await withTenantContext(db, user.tenantId, (tx: any) =>
    tx
      .select({ id: schoolSafeguardingContacts.id })
      .from(schoolSafeguardingContacts)
      .where(
        and(
          eq(schoolSafeguardingContacts.userId, user.sub),
          eq(schoolSafeguardingContacts.role, "designated_reporter"),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      )
      .limit(1),
  );
  if (named.length === 0) {
    reply.status(403).send({ error: "Only a named designated reporter can read disclosures", code: "not_designated_reporter" });
    return null;
  }
  return { tenantId: user.tenantId, role: "designated_reporter" as const };
}

export function registerSafetyExcerptRoutes(app: FastifyInstance, db: any) {
  app.get("/api/comms/safety-excerpts", { preHandler: caller }, async (req: any, reply) => {
    const q = (req.query ?? {}) as { learnerId?: string; tenantId?: string };
    if (!q.learnerId || !UUID_RE.test(q.learnerId)) return reply.status(400).send({ error: "learnerId is required" });
    const scope = await readerScope(db, req, reply, q.tenantId);
    if (!scope) return;
    const { safetyDisclosureExcerpts, withTenantContext } = await import("@aivo/db");
    const rows = await withTenantContext(db, scope.tenantId, (tx: any) =>
      tx
        .select({
          id: safetyDisclosureExcerpts.id,
          alertId: safetyDisclosureExcerpts.alertId,
          safetyCategory: safetyDisclosureExcerpts.safetyCategory,
          sourceSurface: safetyDisclosureExcerpts.sourceSurface,
          capturedAt: safetyDisclosureExcerpts.capturedAt,
        })
        .from(safetyDisclosureExcerpts)
        .where(eq(safetyDisclosureExcerpts.learnerId, q.learnerId!))
        .orderBy(desc(safetyDisclosureExcerpts.capturedAt))
        .limit(100),
    );
    reply.header("cache-control", "no-store");
    return { excerpts: rows };
  });

  app.post("/api/comms/safety-excerpts/:excerptId/read", { preHandler: caller }, async (req: any, reply) => {
    const { excerptId } = req.params as { excerptId: string };
    if (!UUID_RE.test(excerptId)) return reply.status(404).send({ error: "Not found" });
    const scope = await readerScope(db, req, reply, (req.body as any)?.tenantId);
    if (!scope) return;
    const { withTenantContext } = await import("@aivo/db");
    try {
      const result: any = await withTenantContext(db, scope.tenantId, (tx: any) =>
        tx.execute(sql`select public.aivo_read_safety_disclosure_excerpt(${excerptId}::uuid, ${req.user.sub}::uuid, ${scope.role}) as excerpt`),
      );
      const row = (result.rows ?? result)[0];
      await emitCommsAudit({ db, request: req, eventType: "SAFETY_EXCERPT_READ", tenantId: scope.tenantId, userId: req.user.sub, resourceId: excerptId, details: { readAs: scope.role } });
      reply.header("cache-control", "no-store");
      return { id: excerptId, excerpt: row?.excerpt ?? null, readAs: scope.role };
    } catch (err: any) {
      const code = err?.code ?? err?.cause?.code;
      if (code === "P0002") return reply.status(404).send({ error: "Not found" });
      if (code === "42501") return reply.status(403).send({ error: "Forbidden", code: "not_designated_reporter" });
      throw err;
    }
  });
}
