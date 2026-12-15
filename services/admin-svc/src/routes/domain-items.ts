/**
 * Platform-admin domain item bank (abc-design §A).
 *
 * learning-svc owns the bank (items, responses, reviews, stats) — admin-svc
 * is the BFF the platform-admin console talks to, so these routes forward
 * governance calls to learning-svc's `/api/learning/domain-items` and record
 * the platform-admin actor on admin_audit_log for the SOC2 trail. The
 * four-eyes rule (author != approver) is enforced upstream by learning-svc;
 * this proxy never opens the item for direct approval.
 *
 *   GET    /api/admin-svc/domain-items                    -> paged list (BK-F4: size, cursor, sort, q, filters)
 *   POST   /api/admin-svc/domain-items                    -> create draft
 *   POST   /api/admin-svc/domain-items/:id/submit          -> submit for review
 *   POST   /api/admin-svc/domain-items/:id/approve         -> approve
 *   POST   /api/admin-svc/domain-items/:id/retire          -> retire (reason)
 *   GET    /api/admin-svc/domain-items/:id/stats           -> calibration stats
 *   GET    /api/admin-svc/domain-items/summary             -> lifecycle counts (C6, direct read)
 *
 * Every route requires the content.manage capability.
 */
import { internalServiceToken } from "@aivo/security/internal-service-token";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireAnyCapability, requireCapability } from "../lib/auth.js";
import { sql } from "drizzle-orm";
import { logAuditEvent } from "./audit.js";
import { rowsOf, sendUnavailable } from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const IS_PROD = process.env.NODE_ENV === "production";

const learningBase = (): string => {
  const v = process.env.LEARNING_SVC_URL;
  if (v) return v;
  if (IS_PROD) throw new Error("admin-svc: LEARNING_SVC_URL must be set in production");
  return "http://localhost:3006";
};
// INTERNAL_SERVICE_TOKEN, then INTERNAL_SERVICE_KEY, then the public dev
// token in local development only (never in production or staging: X9).
const serviceToken = (): string => internalServiceToken();

async function callLearning(path: string, method: "GET" | "POST", body?: unknown) {
  const url = new URL(path, learningBase());
  const headers: Record<string, string> = {
    "X-Service-Token": serviceToken(),
    "X-Internal-Service": "admin-svc",
  };
  if (body !== undefined) headers["content-type"] = "application/json";
  try {
    const res = await fetch(url, {
      method, headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    let json: any = null;
    try { json = await res.json(); } catch { json = null; }
    return { status: res.status, json };
  } catch {
    return { status: 502, json: { error: "upstream_unavailable" } };
  }
}

/**
 * The raw query string of a request ("" when none). The list's grid filters
 * repeat a key (`f=subject:eq:math&f=grade:eq:4`); rebuilding the string from
 * Fastify's parsed object would join a repeated key's values with commas, so
 * the proxy forwards the caller's exact bytes and learning-svc validates them.
 */
export function rawQueryString(url: string | undefined): string {
  const i = (url ?? "").indexOf("?");
  return i >= 0 ? (url as string).slice(i + 1) : "";
}

/** domain_items.status lifecycle (learning-svc owns transitions). */
export const DOMAIN_ITEM_STATUSES = ["draft", "in_review", "approved", "retired"] as const;

export function registerDomainItemRoutes(app: FastifyInstance, db: any): void {
  // Addendum C6 — item-bank lifecycle summary: counts per status overall and
  // per task schema, aggregated in SQL over every domain_items row (all
  // versions). Read directly from the shared Postgres table learning-svc
  // owns (counts only — no payload or answer key is read). content.manage,
  // like every other item-bank route. Store failure → 503.
  const CONTENT_READ = ["content.read", "content.manage"] as const;

  app.get("/api/admin-svc/domain-items/summary", { preHandler: requirePlatformCapabilityPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
    try {
      const rows = rowsOf<{ schema: string; status: string; n: number }>(
        await db.execute(sql`SELECT schema, status, count(*)::int AS n FROM domain_items GROUP BY schema, status`),
      );
      const [meta] = rowsOf<{ source_as_of: string | null }>(
        await db.execute(sql`
          SELECT to_char(greatest(max(created_at), max(approved_at), max(retired_at)) AT TIME ZONE 'UTC',
                         'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS source_as_of
          FROM domain_items
        `),
      );
      const zero = () => Object.fromEntries(DOMAIN_ITEM_STATUSES.map((st) => [st, 0])) as Record<string, number>;
      const totals = zero();
      const bySchema = new Map<string, Record<string, number>>();
      let other = 0;
      for (const r of rows) {
        const n = Number(r.n);
        if (!(DOMAIN_ITEM_STATUSES as readonly string[]).includes(r.status)) {
          other += n;
          continue;
        }
        totals[r.status] += n;
        const m = bySchema.get(r.schema) ?? zero();
        m[r.status] += n;
        bySchema.set(r.schema, m);
      }
      const total = Object.values(totals).reduce((a, b) => a + b, 0) + other;
      return {
        state: total === 0 ? "empty" : "available",
        totals: { ...totals, total, unrecognizedStatus: other },
        bySchema: [...bySchema.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([schema, counts]) => ({ schema, ...counts })),
        basis: "every domain_items row (each item version counts once), grouped by status",
        readAt: new Date().toISOString(),
        sourceAsOf: meta?.source_as_of ?? null,
      };
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "item bank summary failed");
      return sendUnavailable(reply);
    }
  });

  app.get("/api/admin-svc/domain-items", { preHandler: requirePlatformCapabilityPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
    const qs = rawQueryString(req.url);
    const r = await callLearning(`/api/learning/domain-items${qs ? `?${qs}` : ""}`, "GET");
    reply.status(r.status);
    return reply.send(r.json ?? { error: "upstream_error" });
  });

  app.post("/api/admin-svc/domain-items", { preHandler: requirePlatformCapabilityPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
    const me = await requireCapability(req, reply, "content.manage");
    if (!me) return;
    const r = await callLearning("/api/learning/domain-items", "POST", req.body ?? {});
    const ok = r.status >= 200 && r.status < 300;
    if (ok) {
      await logAuditEvent(db, {
        action: "domain_item.created",
        actorId: me.sub, actorEmail: me.email ?? "", actorRole: me.role,
        resourceType: "domain_item",
        resourceId: r.json?.itemId ?? r.json?.id ?? null,
        details: { upstreamStatus: r.status },
      });
    }
    reply.status(r.status);
    return reply.send(r.json ?? { error: "upstream_error" });
  });

  for (const action of ["submit", "approve", "retire"] as const) {
    app.post(`/api/admin-svc/domain-items/:id/${action}`, { preHandler: requirePlatformCapabilityPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
      const me = await requireCapability(req, reply, "content.manage");
      if (!me) return;
      const { id } = req.params as { id: string };
      const r = await callLearning(`/api/learning/domain-items/${encodeURIComponent(id)}/${action}`, "POST", req.body ?? {});
      const ok = r.status >= 200 && r.status < 300;
      if (ok) {
        await logAuditEvent(db, {
          action: `domain_item.${action}`,
          actorId: me.sub, actorEmail: me.email ?? "", actorRole: me.role,
          resourceType: "domain_item", resourceId: id,
          details: { upstreamStatus: r.status },
        });
      }
      reply.status(r.status);
      return reply.send(r.json ?? { error: "upstream_error" });
    });
  }

  app.get("/api/admin-svc/domain-items/:id/stats", { preHandler: requirePlatformCapabilityPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
    const { id } = req.params as { id: string };
    const r = await callLearning(`/api/learning/domain-items/${encodeURIComponent(id)}/stats`, "GET");
    reply.status(r.status);
    return reply.send(r.json ?? { error: "upstream_error" });
  });
}
