import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  LEAD_HANDOFF_KEY_PREFIX,
  LEAD_HANDOFF_STATUSES,
  adaptiveEventOutbox,
  adminAuditLog,
  appendAudit,
  leadSubmissions,
  requeueLeadHandoff,
  type LeadHandoffStatus,
} from "@aivo/db";
import { and, count, desc, eq, getTableColumns, ilike, isNull, or, sql } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import { emailLogHash, verifyJWT } from "@aivo/security";
import { adminSvcLeadsSchema, adminSvcNewsletterSchema } from "./schemas.js";
import { logAuditEvent } from "./audit.js";
import { type NormalizedLead, deliverLeadToCrm } from "../lib/crm-webhook.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

const logger = createLogger("admin-svc:leads");

const IS_PROD = process.env.NODE_ENV === "production";

/** Lead lifecycle. */
export const LEAD_STATUSES = ["new", "contacted", "qualified", "pilot", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/**
 * Lead types. `discovery` / `partner` are the explicit classifications of the
 * public enquiry intake (C12: comms-svc `recordIntakeLead` mints them from
 * demo_request / partner_enquiry receipts); the rest come from the direct
 * receiver below and the newsletter form.
 */
export const LEAD_TYPES = ["discovery", "partner", "contact", "demo", "waitlist", "newsletter"] as const;
export type LeadType = (typeof LEAD_TYPES)[number];

/**
 * The handoff state the operator should see. `lead_submissions.handoff_status`
 * is a MIRROR the delivery handler writes; a row the drain failed or
 * dead-lettered without ever calling the handler (an admin-svc build that did
 * not know the event type, a handler that threw before it could write) leaves
 * the mirror on `pending` while nothing is scheduled. Reading through to the
 * outbox row for exactly that case makes the failed / dead-letter views and
 * the summary honest at once, before `reconcileLeadHandoffMirrors` (drain
 * cycle) heals the column itself. Every other state comes from the lead.
 */
const handoffOutboxRow = (column: "status" | "last_error") =>
  sql`(SELECT o.${sql.raw(column)} FROM ${adaptiveEventOutbox} o WHERE o.idempotency_key = ${LEAD_HANDOFF_KEY_PREFIX} || ${leadSubmissions.id}::text AND o.status IN ('failed', 'dead_letter') LIMIT 1)`;
const effectiveHandoffStatus = sql<string>`CASE WHEN ${leadSubmissions.handoffStatus} = 'pending' THEN COALESCE(${handoffOutboxRow("status")}, 'pending') ELSE ${leadSubmissions.handoffStatus} END`;
const effectiveHandoffLastError = sql<string | null>`CASE WHEN ${leadSubmissions.handoffStatus} = 'pending' THEN COALESCE(${leadSubmissions.handoffLastError}, ${handoffOutboxRow("last_error")}) ELSE ${leadSubmissions.handoffLastError} END`;
/** Every lead column, with the handoff state / error read through to the outbox row (see above). */
const leadColumns = {
  ...getTableColumns(leadSubmissions),
  handoffStatus: effectiveHandoffStatus,
  handoffLastError: effectiveHandoffLastError,
};

/** Visitor references are "AIVO-" + 8 hex chars; matched case-insensitively. */
const REFERENCE_RE = /^AIVO-[0-9A-F]{8}$/i;

/** Allowed forward transitions. won/lost are terminal. */
export const LEAD_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  new: ["contacted", "lost"],
  contacted: ["qualified", "lost"],
  qualified: ["pilot", "won", "lost"],
  pilot: ["won", "lost"],
  won: [],
  lost: [],
};

const LEAD_ACCESS_ROLES = ["PLATFORM_ADMIN", "SALES"];

interface LeadJwt {
  sub: string;
  role: string;
  email?: string;
}

/** Guard: only PLATFORM_ADMIN / SALES may read or mutate leads. */
async function requireLeadAccess(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<LeadJwt | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim())) as LeadJwt;
    if (!LEAD_ACCESS_ROLES.includes(payload.role)) {
      // `code` is the typed denial the redesign contracts name (additive).
      reply.code(403).send({ error: "forbidden", code: "lead_access_forbidden", required_role: "PLATFORM_ADMIN or SALES" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

function resolveCommsSvcUrl(): string {
  const v = process.env.COMMS_SVC_URL;
  if (v) return v;
  if (IS_PROD) throw new Error("admin-svc: COMMS_SVC_URL must be set in production");
  return "http://localhost:3010";
}

async function sendNewsletterConfirmation(email: string): Promise<void> {
  const commsSvcUrl = resolveCommsSvcUrl();
  const internalKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
  try {
    await fetch(`${commsSvcUrl}/api/comms/internal/newsletter-confirm`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({ to: email }),
    });
  } catch (err) {
    // Fail-soft: subscription is already stored; email failure is non-fatal.
    logger.warn({ err: String(err), emailHash: emailLogHash(email) }, "Newsletter confirmation email failed");
  }
}

export interface LeadListQuery {
  page: number;
  pageSize: number;
  status?: LeadStatus;
  search?: string;
  /** C12 filters — present only when supplied (and valid). */
  type?: LeadType;
  /** "me" (resolved against the caller), "unassigned", or an owner id. */
  owner?: string;
  handoff?: LeadHandoffStatus;
  /** Exact visitor reference ("AIVO-XXXXXXXX", any case). */
  reference?: string;
}

/** Parse + clamp lead list query params (pure; unit-tested). */
export function parseLeadListQuery(query: {
  status?: string;
  page?: string;
  pageSize?: string;
  search?: string;
  type?: string;
  owner?: string;
  handoff?: string;
  reference?: string;
}): LeadListQuery {
  const rawPage = Number.parseInt(query.page ?? "", 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
  const rawSize = Number.parseInt(query.pageSize ?? "", 10);
  const pageSize = Number.isFinite(rawSize) ? Math.min(Math.max(1, rawSize), 200) : 50;
  const status =
    query.status && (LEAD_STATUSES as readonly string[]).includes(query.status)
      ? (query.status as LeadStatus)
      : undefined;
  const search = query.search?.trim() ? query.search.trim() : undefined;
  const type =
    query.type && (LEAD_TYPES as readonly string[]).includes(query.type)
      ? (query.type as LeadType)
      : undefined;
  const owner = query.owner?.trim() && query.owner.trim().length <= 255 ? query.owner.trim() : undefined;
  const handoff =
    query.handoff && (LEAD_HANDOFF_STATUSES as readonly string[]).includes(query.handoff)
      ? (query.handoff as LeadHandoffStatus)
      : undefined;
  const reference =
    query.reference && REFERENCE_RE.test(query.reference.trim())
      ? query.reference.trim().toUpperCase()
      : undefined;
  return {
    page,
    pageSize,
    status,
    search,
    ...(type ? { type } : {}),
    ...(owner ? { owner } : {}),
    ...(handoff ? { handoff } : {}),
    ...(reference ? { reference } : {}),
  };
}

/** Shared filter for list + export. `me` resolves `owner=me` to the caller. */
function leadWhere(q: LeadListQuery, me?: { sub: string }) {
  const conditions = [];
  if (q.status) conditions.push(eq(leadSubmissions.status, q.status));
  if (q.type) conditions.push(eq(leadSubmissions.type, q.type));
  if (q.handoff) conditions.push(sql`${effectiveHandoffStatus} = ${q.handoff}`);
  if (q.reference) conditions.push(eq(leadSubmissions.reference, q.reference));
  if (q.owner === "unassigned") conditions.push(isNull(leadSubmissions.ownerId));
  else if (q.owner === "me") conditions.push(eq(leadSubmissions.ownerId, me?.sub ?? ""));
  else if (q.owner) conditions.push(eq(leadSubmissions.ownerId, q.owner));
  if (q.search) {
    const term = `%${q.search}%`;
    conditions.push(
      or(
        ilike(leadSubmissions.name, term),
        ilike(leadSubmissions.email, term),
        ilike(leadSubmissions.company, term),
        ilike(leadSubmissions.reference, term),
      ),
    );
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/** RFC 4180-style CSV field escaping (pure; unit-tested). */
export function csvEscape(v: unknown): string {
  const str = v == null ? "" : String(v);
  return /[",\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str;
}

function normalizeLead(row: Record<string, unknown>): NormalizedLead {
  const s = (v: unknown): string | null => (v == null ? null : String(v));
  return {
    id: String(row.id),
    type: String(row.type),
    name: String(row.name),
    email: String(row.email),
    company: s(row.company),
    role: s(row.role),
    message: s(row.message),
    source: String(row.source ?? "website"),
    status: String(row.status ?? "new"),
    utmSource: s(row.utmSource),
    utmMedium: s(row.utmMedium),
    utmCampaign: s(row.utmCampaign),
    couponCode: s(row.couponCode),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt ?? new Date().toISOString()),
  };
}

/** Owners listed in `byOwner` (largest first); the rest are folded into `otherOwners`. */
const LEAD_BY_OWNER_CAP = 50;

/**
 * Queue-wide lead totals (addendum C6): independent of page and filters.
 * `assignedToMe` is the caller's own owner id from the verified token.
 */
export async function readLeadTotals(db: any, actorId: string) {
  const [agg] = await db
    .select({
      all: count(),
      assignedToMe: sql<number>`count(*) filter (where ${leadSubmissions.ownerId} = ${actorId})`,
      unassigned: sql<number>`count(*) filter (where ${leadSubmissions.ownerId} is null)`,
    })
    .from(leadSubmissions);
  const statusRows = await db
    .select({ status: leadSubmissions.status, n: count() })
    .from(leadSubmissions)
    .groupBy(leadSubmissions.status);
  const ownerRows = await db
    .select({ ownerId: leadSubmissions.ownerId, ownerEmail: sql<string | null>`max(${leadSubmissions.ownerEmail})`, n: count() })
    .from(leadSubmissions)
    .where(sql`${leadSubmissions.ownerId} is not null`)
    .groupBy(leadSubmissions.ownerId)
    .orderBy(sql`count(*) desc`, leadSubmissions.ownerId);
  const byStatus: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((st) => [st, 0]));
  for (const r of statusRows as Array<{ status: string; n: number }>) byStatus[r.status] = Number(r.n);
  const owners = (ownerRows as Array<{ ownerId: string; ownerEmail: string | null; n: number }>).map((r) => ({
    ownerId: r.ownerId,
    ownerEmail: r.ownerEmail ?? null,
    count: Number(r.n),
  }));
  return {
    all: Number(agg?.all ?? 0),
    assignedToMe: Number(agg?.assignedToMe ?? 0),
    unassigned: Number(agg?.unassigned ?? 0),
    byStatus,
    byOwner: owners.slice(0, LEAD_BY_OWNER_CAP),
    otherOwners: owners.slice(LEAD_BY_OWNER_CAP).reduce((n, o) => n + o.count, 0),
    scope: "queue" as const,
  };
}

export function registerLeadRoutes(app: FastifyInstance, db: any) {
  // Defense-in-depth: ensure the attribution/lifecycle columns exist even on a
  // dev DB that hasn't run the 0065 migration (mirrors billing-svc coupons).
  void Promise.all([
    db.execute(sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS grade_band varchar(50)`),
    db.execute(
      sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS interest_area varchar(100)`,
    ),
    db.execute(sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS utm_source varchar(120)`),
    db.execute(sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS utm_medium varchar(120)`),
    db.execute(
      sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS utm_campaign varchar(120)`,
    ),
    db.execute(sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS coupon_code varchar(64)`),
    db.execute(
      sql`ALTER TABLE lead_submissions ADD COLUMN IF NOT EXISTS updated_at timestamp DEFAULT now() NOT NULL`,
    ),
  ]).catch(() => {});

  app.post("/api/admin-svc/leads", { schema: adminSvcLeadsSchema, preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const body = request.body as {
      type?: string;
      name?: string;
      email?: string;
      company?: string;
      role?: string;
      message?: string;
      schoolSize?: string;
      gradeBand?: string;
      interestArea?: string;
      source?: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      couponCode?: string;
    };

    if (!body.name || !body.email) {
      return reply.status(400).send({ error: "Name and email are required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(body.email)) {
      return reply.status(400).send({ error: "Invalid email address" });
    }

    const validTypes = ["contact", "demo", "waitlist", "newsletter"];
    const type = validTypes.includes(body.type || "") ? body.type! : "contact";

    const [submission] = await db
      .insert(leadSubmissions)
      .values({
        type,
        name: body.name,
        email: body.email,
        company: body.company || null,
        role: body.role || null,
        message: body.message || null,
        schoolSize: body.schoolSize || null,
        gradeBand: body.gradeBand || null,
        interestArea: body.interestArea || null,
        source: body.source || "website",
        utmSource: body.utmSource || null,
        utmMedium: body.utmMedium || null,
        utmCampaign: body.utmCampaign || null,
        couponCode: body.couponCode || null,
      })
      .returning();

    // Optional CRM handoff: fail-soft, never blocks the response.
    const outcome = await deliverLeadToCrm(normalizeLead(submission), logger);
    logger.info({ leadId: submission.id, type, crm: outcome }, "lead captured");

    return { success: true, id: submission.id };
  });

  // ── Lead management (PLATFORM_ADMIN / SALES) ───────────────────────────────

  app.get("/api/admin-svc/leads", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    const q = parseLeadListQuery((request.query ?? {}) as Record<string, string | undefined>);
    const { page, pageSize } = q;
    const offset = (page - 1) * pageSize;
    const where = leadWhere(q, me);

    // Addendum C6 (additive): `totals` — queue-wide counts independent of
    // the page AND the filters (all, assignedToMe, unassigned, byStatus,
    // byOwner); `total` keeps counting the current filter, so "assigned to
    // me within this view" is `owner=me` + `total`. Store failure → 503.
    try {
      const [totalRow] = await db.select({ count: count() }).from(leadSubmissions).where(where);
      const rows = await db
        .select(leadColumns)
        .from(leadSubmissions)
        .where(where)
        .orderBy(desc(leadSubmissions.createdAt))
        .limit(pageSize)
        .offset(offset);
      const totals = await readLeadTotals(db, me.sub);
      return {
        leads: rows,
        total: Number(totalRow.count),
        page,
        pageSize,
        totals,
        readAt: new Date().toISOString(),
      };
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "lead list read failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
  });

  // Addendum C6 — the same queue-wide totals without a page, for KPI tiles.
  app.get("/api/admin-svc/leads/totals", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    try {
      return { ...(await readLeadTotals(db, me.sub)), readAt: new Date().toISOString() };
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "lead totals read failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
  });

  // Sprint 11 — audited CSV export with the same filters as the list endpoint
  // (status/search, and C12's type/owner/handoff/reference — the audit row
  // names every one of them, so a filtered export is never audited as an
  // export of the whole queue). Streams up to 10k rows newest-first.
  app.get("/api/admin-svc/leads/export.csv", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    const q = parseLeadListQuery((request.query ?? {}) as Record<string, string | undefined>);
    const { status, search } = q;
    const where = leadWhere(q, me);

    // Canonical 11-key writer profile (all keys, nulls explicit) so the
    // chain verifier can recompute this row — mirrors exportIdentityCollection.
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "admin.data.exported",
      actorId: me.sub,
      actorEmail: me.email ?? null,
      actorRole: String(me.role ?? "UNKNOWN"),
      onBehalfOfId: null,
      resourceType: "leads",
      resourceId: null,
      tenantId: null,
      details: {
        filters: {
          status: status ?? null,
          search: search ?? null,
          type: q.type ?? null,
          owner: q.owner ?? null,
          handoff: q.handoff ?? null,
          reference: q.reference ?? null,
        },
      },
      ipAddress: (request.headers["x-forwarded-for"] as string) || request.ip || null,
      userAgent: (request.headers["user-agent"] as string) || null,
    });

    const rows = await db
      .select(leadColumns)
      .from(leadSubmissions)
      .where(where)
      .orderBy(desc(leadSubmissions.createdAt))
      .limit(10_000);

    const header = [
      "id",
      "type",
      "name",
      "email",
      "company",
      "source",
      "status",
      "createdAt",
      "reference",
      "ownerEmail",
      "handoffStatus",
    ];
    const csv = [
      header.join(","),
      ...rows.map((r: (typeof rows)[number]) =>
        [
          r.id,
          r.type,
          r.name,
          r.email,
          r.company,
          r.source,
          r.status,
          r.createdAt?.toISOString?.() ?? r.createdAt,
          r.reference,
          r.ownerEmail,
          r.handoffStatus,
        ]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");

    reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="leads.csv"')
      .send(csv);
  });

  // C12 operator view: how many leads sit in each handoff state (per type),
  // so a failed or dead-lettered CRM handoff is visible in the queue instead
  // of only in worker logs. Works with the CRM disabled (everything "skipped").
  // Counts the EFFECTIVE state (outbox row read through for a stale `pending`
  // mirror), so a handoff that failed without a handler outcome is counted.
  app.get("/api/admin-svc/leads/handoff/summary", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    if (!(await requireLeadAccess(request, reply))) return;
    const effective = db
      .select({ type: leadSubmissions.type, handoffStatus: effectiveHandoffStatus.as("handoff_status") })
      .from(leadSubmissions)
      .as("effective");
    const rows: Array<{ type: string; handoffStatus: string; count: number | string }> = await db
      .select({
        type: effective.type,
        handoffStatus: effective.handoffStatus,
        count: count(),
      })
      .from(effective)
      .groupBy(effective.type, effective.handoffStatus);
    const byStatus: Record<string, number> = Object.fromEntries(
      LEAD_HANDOFF_STATUSES.map((st) => [st, 0]),
    );
    const byType: Record<string, Record<string, number>> = {};
    for (const r of rows) {
      const n = Number(r.count);
      byStatus[r.handoffStatus] = (byStatus[r.handoffStatus] ?? 0) + n;
      byType[r.type] ??= {};
      byType[r.type][r.handoffStatus] = (byType[r.type][r.handoffStatus] ?? 0) + n;
    }
    return {
      crmConfigured: Boolean(process.env.CRM_WEBHOOK_URL && process.env.CRM_WEBHOOK_SECRET),
      needsAttention: (byStatus.failed ?? 0) + (byStatus.dead_letter ?? 0),
      byStatus,
      byType,
    };
  });

  app.get("/api/admin-svc/leads/:id", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    if (!(await requireLeadAccess(request, reply))) return;
    const { id } = request.params as { id: string };
    const [lead] = await db
      .select(leadColumns)
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);
    if (!lead) return reply.status(404).send({ error: "not_found" });
    return { lead };
  });

  // C12: assign / unassign the working owner. `ownerId: "me"` resolves to the
  // caller; `null` clears. Audited like every other lead mutation.
  app.patch("/api/admin-svc/leads/:id/owner", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { ownerId?: unknown; ownerEmail?: unknown };
    let ownerId: string | null;
    let ownerEmail: string | null;
    if (body.ownerId === null) {
      ownerId = null;
      ownerEmail = null;
    } else if (body.ownerId === "me") {
      ownerId = me.sub;
      ownerEmail = me.email ?? null;
    } else if (typeof body.ownerId === "string" && body.ownerId.trim() && body.ownerId.trim().length <= 255) {
      ownerId = body.ownerId.trim();
      ownerEmail =
        typeof body.ownerEmail === "string" && body.ownerEmail.trim().length <= 255
          ? body.ownerEmail.trim() || null
          : null;
    } else {
      return reply.status(400).send({ error: "invalid_owner", hint: 'ownerId: "me" | <id> | null' });
    }

    const [lead] = await db
      .select({ id: leadSubmissions.id, ownerId: leadSubmissions.ownerId })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);
    if (!lead) return reply.status(404).send({ error: "not_found" });

    const now = new Date();
    await db
      .update(leadSubmissions)
      .set({ ownerId, ownerEmail, assignedAt: ownerId ? now : null, updatedAt: now })
      .where(eq(leadSubmissions.id, id));

    await logAuditEvent(db, {
      action: ownerId ? "lead.assigned" : "lead.unassigned",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "lead",
      resourceId: id,
      details: { from: lead.ownerId ?? null, to: ownerId },
    });

    return { success: true, id, ownerId, ownerEmail };
  });

  // C12: operator replay of a CRM handoff that failed, dead-lettered, was
  // skipped (CRM unconfigured at the time) or was never requested (backfill).
  // `requeueLeadHandoff` decides in ONE transaction against the locked OUTBOX
  // ROW (the lead column is only its mirror, and a row that failed without a
  // handler outcome leaves that mirror on `pending`): a pending row is
  // refused as already queued, a delivered handoff as final, and a row a
  // worker holds right now (delivering, lease unexpired) is left untouched —
  // 409 in_flight — so the next drain cannot claim it while the first CRM
  // POST is still out.
  app.post("/api/admin-svc/leads/:id/handoff/retry", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    const { id } = request.params as { id: string };
    const outcome = await requeueLeadHandoff(db, id);
    if (outcome.result === "not_found") return reply.status(404).send({ error: "not_found" });
    if (outcome.result === "not_retryable") {
      return reply.status(409).send({
        error: outcome.reason,
        handoffStatus: outcome.handoffStatus,
        outboxStatus: outcome.outboxStatus,
        hint:
          outcome.reason === "already_pending"
            ? "the handoff is queued; the outbox drain delivers it on its next cycle"
            : "the CRM already acknowledged this lead; nothing to resend",
      });
    }
    if (outcome.result === "in_flight") {
      return reply.status(409).send({
        error: "in_flight",
        handoffStatus: outcome.handoffStatus,
        outboxStatus: outcome.outboxStatus,
        leaseExpiresAt: outcome.leaseExpiresAt.toISOString(),
        hint: "a worker is delivering this handoff now; retry after the lease expires if it still reads failed",
      });
    }

    await logAuditEvent(db, {
      action: "lead.handoff_retried",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "lead",
      resourceId: id,
      details: {
        from: outcome.from,
        outboxFrom: outcome.outboxFrom,
        to: "pending",
        outbox: outcome.result,
        outboxId: outcome.outboxId ?? null,
      },
    });

    return { success: true, id, handoffStatus: "pending", outbox: outcome.result };
  });

  app.patch("/api/admin-svc/leads/:id/status", { preHandler: requirePlatformPermissionPolicy }, async (request, reply) => {
    const me = await requireLeadAccess(request, reply);
    if (!me) return;
    const { id } = request.params as { id: string };
    const next = String((request.body as { status?: string })?.status ?? "");
    if (!(LEAD_STATUSES as readonly string[]).includes(next)) {
      return reply.status(400).send({ error: "invalid_status", allowed: LEAD_STATUSES });
    }

    const [lead] = await db
      .select()
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);
    if (!lead) return reply.status(404).send({ error: "not_found" });

    const from = lead.status as LeadStatus;
    if (from !== next) {
      const allowed = LEAD_TRANSITIONS[from] ?? [];
      if (!allowed.includes(next as LeadStatus)) {
        return reply.status(422).send({ error: "invalid_transition", from, to: next, allowed });
      }
    }

    await db
      .update(leadSubmissions)
      .set({ status: next, updatedAt: new Date() })
      .where(eq(leadSubmissions.id, id));

    await logAuditEvent(db, {
      action: "lead.status_changed",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "lead",
      resourceId: id,
      details: { from, to: next },
    });

    return { success: true, id, status: next };
  });

  app.post(
    "/api/admin-svc/newsletter",
    { schema: adminSvcNewsletterSchema, preHandler: requirePlatformPermissionPolicy },
    async (request, reply) => {
      const body = request.body as { email?: string };

      if (!body.email) {
        return reply.status(400).send({ error: "Email is required" });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(body.email)) {
        return reply.status(400).send({ error: "Invalid email address" });
      }

      const existing = await db
        .select({ id: leadSubmissions.id })
        .from(leadSubmissions)
        .where(eq(leadSubmissions.email, body.email))
        .limit(1);

      if (existing.length > 0) {
        return { success: true, message: "Already subscribed" };
      }

      const [submission] = await db
        .insert(leadSubmissions)
        .values({
          type: "newsletter",
          name: body.email.split("@")[0],
          email: body.email,
          source: "website",
        })
        .returning({ id: leadSubmissions.id });

      // Fire confirmation email via comms-svc (fail-soft).
      await sendNewsletterConfirmation(body.email);

      return { success: true, id: submission.id };
    },
  );
}
