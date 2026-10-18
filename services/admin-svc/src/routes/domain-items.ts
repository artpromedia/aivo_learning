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
 *   GET    /api/admin-svc/domain-items                    -> list/filter
 *   POST   /api/admin-svc/domain-items                    -> create draft
 *   POST   /api/admin-svc/domain-items/:id/submit          -> submit for review
 *   POST   /api/admin-svc/domain-items/:id/approve         -> approve
 *   POST   /api/admin-svc/domain-items/:id/retire          -> retire (reason)
 *   GET    /api/admin-svc/domain-items/:id/stats           -> calibration stats
 *
 * Every route requires the content.manage capability.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireCapability } from "../lib/auth.js";
import { logAuditEvent } from "./audit.js";

const IS_PROD = process.env.NODE_ENV === "production";

const learningBase = (): string => {
  const v = process.env.LEARNING_SVC_URL;
  if (v) return v;
  if (IS_PROD) throw new Error("admin-svc: LEARNING_SVC_URL must be set in production");
  return "http://localhost:3006";
};
const serviceToken = (): string =>
  process.env.INTERNAL_SERVICE_TOKEN ||
  process.env.INTERNAL_SERVICE_KEY ||
  (IS_PROD ? "" : "aivo-internal-dev-token");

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

export function registerDomainItemRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/admin-svc/domain-items", async (req: FastifyRequest, reply: FastifyReply) => {
    if (!(await requireCapability(req, reply, "content.manage"))) return;
    const qs = new URLSearchParams(req.query as Record<string, string>).toString();
    const r = await callLearning(`/api/learning/domain-items${qs ? `?${qs}` : ""}`, "GET");
    reply.status(r.status);
    return reply.send(r.json ?? { error: "upstream_error" });
  });

  app.post("/api/admin-svc/domain-items", async (req: FastifyRequest, reply: FastifyReply) => {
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
    app.post(`/api/admin-svc/domain-items/:id/${action}`, async (req: FastifyRequest, reply: FastifyReply) => {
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

  app.get("/api/admin-svc/domain-items/:id/stats", async (req: FastifyRequest, reply: FastifyReply) => {
    if (!(await requireCapability(req, reply, "content.manage"))) return;
    const { id } = req.params as { id: string };
    const r = await callLearning(`/api/learning/domain-items/${encodeURIComponent(id)}/stats`, "GET");
    reply.status(r.status);
    return reply.send(r.json ?? { error: "upstream_error" });
  });
}
