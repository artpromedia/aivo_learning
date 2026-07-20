/**
 * Support ticket queue (WS4).
 *
 * Postgres-backed (support_tickets + support_ticket_comments in @aivo/db),
 * replacing the in-memory store the legacy web-v2 admin used. Surfaced in the
 * platform-admin case console.
 *
 *   GET    /api/admin-svc/support/tickets?status=&priority=&tenantId=  — list
 *   POST   /api/admin-svc/support/tickets                              — create
 *   GET    /api/admin-svc/support/tickets/:id                          — detail + timeline
 *   PATCH  /api/admin-svc/support/tickets/:id                          — status/priority/assignee/resolution
 *   POST   /api/admin-svc/support/tickets/:id/comments                 — add a comment
 *
 * Visible to platform admins and the support role. A SUPPORT agent bound to a
 * tenant only sees/creates that tenant's cases; PLATFORM_ADMIN is cross-tenant.
 * Every mutation is hash-chained into admin_audit_log and mirrored as a
 * timeline event so the console renders a unified history.
 *
 * Canonical enums (DB ↔ API ↔ UI agree):
 *   status   ∈ open | in_progress | escalated | resolved | closed
 *   priority ∈ low | normal | high | urgent
 */
import { FastifyInstance } from "fastify";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  supportTickets,
  supportTicketComments,
  adminAuditLog,
  appendAudit,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";

const STATUSES = new Set(["open", "in_progress", "escalated", "resolved", "closed"]);
const PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
/** Terminal states carry a resolution note. */
const RESOLVED_STATES = new Set(["resolved", "closed"]);
const SUPPORT_ROLES = new Set(["PLATFORM_ADMIN", "SUPPORT"]);

async function requireSupportAgent(req: any, reply: any): Promise<boolean> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return false;
  }
  try {
    const payload = await verifyJWT<any>(auth.slice(7));
    if (!SUPPORT_ROLES.has(payload.role as string)) {
      reply.status(403).send({ error: "Support or platform admin access required" });
      return false;
    }
    req.user = payload;
    return true;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return false;
  }
}

/**
 * Tenant visibility: PLATFORM_ADMIN is cross-tenant; a SUPPORT agent that is
 * bound to a tenant (has a tenantId claim) is scoped to it. Returns the tenantId
 * the caller must be constrained to, or null for cross-tenant access.
 */
function tenantScope(actor: any): string | null {
  if (actor.role === "PLATFORM_ADMIN") return null;
  return actor.tenantId ?? null;
}

/** True when `actor` may see/act on a ticket owned by `ticketTenantId`. */
function canAccessTicket(actor: any, ticketTenantId: string | null): boolean {
  const scope = tenantScope(actor);
  if (scope === null) return true; // cross-tenant (platform admin, or unbound support)
  return ticketTenantId === scope;
}

function mapTicket(row: any) {
  return {
    id: row.id,
    tenantId: row.tenantId ?? null,
    userId: row.userId ?? null,
    subject: row.subject,
    body: row.body ?? "",
    status: row.status,
    priority: row.priority ?? "normal",
    resolution: row.resolution ?? null,
    assigneeId: row.assigneeId ?? null,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

function mapComment(row: any) {
  return {
    id: row.id,
    ticketId: row.ticketId,
    authorId: row.authorId ?? null,
    authorEmail: row.authorEmail ?? "",
    authorRole: row.authorRole ?? "",
    body: row.body,
    kind: row.kind ?? "comment",
    createdAt: row.createdAt?.toISOString?.() ?? null,
  };
}

async function audit(db: any, action: string, actor: any, ticket: any, details: Record<string, any>) {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    action,
    actorId: actor.impersonatedBy || actor.sub,
    actorEmail: actor.email || "",
    actorRole: actor.role,
    onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
    resourceType: "support_ticket",
    resourceId: ticket.id,
    details,
    ipAddress: null,
    userAgent: null,
    tenantId: ticket.tenantId ?? actor.tenantId ?? null,
  });
}

/** Append a system timeline event (status change, assignment, resolution). */
async function timelineEvent(db: any, ticketId: string, actor: any, body: string) {
  await db.insert(supportTicketComments).values({
    ticketId,
    authorId: actor.impersonatedBy || actor.sub || null,
    authorEmail: actor.email || "",
    authorRole: actor.role || "",
    body,
    kind: "event",
  });
}

export function registerSupportRoutes(app: FastifyInstance, db: any): void {
  // ── List ──────────────────────────────────────────────────────────────────
  app.get<{ Querystring: { status?: string; priority?: string; tenantId?: string } }>(
    "/api/admin-svc/support/tickets",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireSupportAgent(req, reply))) return;
      const actor = (req as any).user;
      const scope = tenantScope(actor);
      const conds: any[] = [];
      if (req.query.status && STATUSES.has(req.query.status)) {
        conds.push(eq(supportTickets.status, req.query.status));
      }
      if (req.query.priority && PRIORITIES.has(req.query.priority)) {
        conds.push(eq(supportTickets.priority, req.query.priority));
      }
      // A tenant-bound agent is force-scoped; a platform admin may filter by one.
      const wantTenant = scope ?? (req.query.tenantId || null);
      if (wantTenant) conds.push(eq(supportTickets.tenantId, wantTenant));

      const rows = await db
        .select()
        .from(supportTickets)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(supportTickets.createdAt));
      return { tickets: rows.map(mapTicket) };
    },
  );

  // ── Create ────────────────────────────────────────────────────────────────
  app.post<{
    Body: {
      subject?: string;
      body?: string;
      tenantId?: string | null;
      userId?: string | null;
      priority?: string;
      assigneeId?: string | null;
    };
  }>(
    "/api/admin-svc/support/tickets",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireSupportAgent(req, reply))) return;
      const actor = (req as any).user;
      const body = req.body ?? {};
      const subject = String(body.subject ?? "").trim();
      if (!subject) return reply.code(400).send({ error: "subject is required" });

      const priority = body.priority ? String(body.priority) : "normal";
      if (!PRIORITIES.has(priority)) {
        return reply.code(400).send({ error: "priority must be low|normal|high|urgent" });
      }

      // A tenant-bound agent can only file against its own tenant; a platform
      // admin may target any (or a platform-level ticket via null).
      const scope = tenantScope(actor);
      const requestedTenant = body.tenantId ? String(body.tenantId) : null;
      if (scope !== null && requestedTenant !== null && requestedTenant !== scope) {
        return reply.code(403).send({ error: "cannot create a case for another tenant" });
      }
      const tenantId = scope !== null ? scope : requestedTenant;

      const [created] = await db
        .insert(supportTickets)
        .values({
          subject,
          body: String(body.body ?? ""),
          tenantId,
          userId: body.userId ? String(body.userId) : null,
          priority,
          assigneeId: body.assigneeId ? String(body.assigneeId) : null,
          status: "open",
        })
        .returning();
      await audit(db, "support_ticket_created", actor, created, { subject, priority });
      await timelineEvent(db, created.id, actor, `Case opened (${priority} priority).`);
      return reply.code(201).send({ ticket: mapTicket(created) });
    },
  );

  // ── Detail + timeline ───────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    "/api/admin-svc/support/tickets/:id",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireSupportAgent(req, reply))) return;
      const actor = (req as any).user;
      const [row] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, req.params.id))
        .limit(1);
      // 404 (not 403) on a cross-tenant miss so tenant existence isn't leaked.
      if (!row || !canAccessTicket(actor, row.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found" });
      }
      const comments = await db
        .select()
        .from(supportTicketComments)
        .where(eq(supportTicketComments.ticketId, row.id))
        .orderBy(asc(supportTicketComments.createdAt));
      return { ticket: mapTicket(row), comments: comments.map(mapComment) };
    },
  );

  // ── Update: status / priority / assignee / resolution ───────────────────────
  app.patch<{
    Params: { id: string };
    Body: { status?: string; priority?: string; assigneeId?: string | null; resolution?: string };
  }>(
    "/api/admin-svc/support/tickets/:id",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireSupportAgent(req, reply))) return;
      const actor = (req as any).user;
      const { id } = req.params;
      const body = req.body ?? {};

      const [current] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!current || !canAccessTicket(actor, current.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found" });
      }

      const patch: Record<string, unknown> = { updatedAt: new Date() };
      const events: string[] = [];

      if (body.status !== undefined) {
        const status = String(body.status);
        if (!STATUSES.has(status)) {
          return reply.code(400).send({ error: "status must be open|in_progress|escalated|resolved|closed" });
        }
        // A terminal transition requires a resolution note (from the body or an
        // already-present one) so "resolved" is never an empty claim.
        if (RESOLVED_STATES.has(status)) {
          const note = body.resolution !== undefined ? String(body.resolution).trim() : (current.resolution ?? "").trim();
          if (!note) {
            return reply.code(400).send({ error: "a resolution note is required to resolve or close a case" });
          }
          patch.resolution = note;
        }
        patch.status = status;
        if (status !== current.status) events.push(`Status → ${status}.`);
      }

      if (body.priority !== undefined) {
        const priority = String(body.priority);
        if (!PRIORITIES.has(priority)) {
          return reply.code(400).send({ error: "priority must be low|normal|high|urgent" });
        }
        patch.priority = priority;
        if (priority !== current.priority) events.push(`Priority → ${priority}.`);
      }

      if (body.assigneeId !== undefined) {
        patch.assigneeId = body.assigneeId ? String(body.assigneeId) : null;
        events.push(patch.assigneeId ? `Assigned to ${patch.assigneeId}.` : "Unassigned.");
      }

      if (body.resolution !== undefined && patch.resolution === undefined) {
        patch.resolution = String(body.resolution).trim() || null;
      }

      const [updated] = await db
        .update(supportTickets)
        .set(patch)
        .where(eq(supportTickets.id, id))
        .returning();
      if (!updated) return reply.code(404).send({ error: "ticket_not_found" });

      await audit(db, "support_ticket_updated", actor, updated, {
        status: updated.status,
        priority: updated.priority,
        ...(patch.assigneeId !== undefined ? { assigneeId: updated.assigneeId } : {}),
      });
      for (const e of events) await timelineEvent(db, id, actor, e);
      return { ticket: mapTicket(updated) };
    },
  );

  // ── Add a comment ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { body?: string } }>(
    "/api/admin-svc/support/tickets/:id/comments",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireSupportAgent(req, reply))) return;
      const actor = (req as any).user;
      const { id } = req.params;
      const text = String(req.body?.body ?? "").trim();
      if (!text) return reply.code(400).send({ error: "comment body is required" });

      const [ticket] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found" });
      }

      const [created] = await db
        .insert(supportTicketComments)
        .values({
          ticketId: id,
          authorId: actor.impersonatedBy || actor.sub || null,
          authorEmail: actor.email || "",
          authorRole: actor.role || "",
          body: text,
          kind: "comment",
        })
        .returning();
      // Bump updatedAt so the queue reflects fresh activity.
      await db.update(supportTickets).set({ updatedAt: new Date() }).where(eq(supportTickets.id, id));
      await audit(db, "support_ticket_commented", actor, ticket, { commentId: created.id });
      return reply.code(201).send({ comment: mapComment(created) });
    },
  );
}
