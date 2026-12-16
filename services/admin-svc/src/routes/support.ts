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
 * Authorization is the CANONICAL capability policy (@aivo/security
 * platform-capabilities via lib/auth requireCapability) — never a literal
 * role list: reads require `support.read`, every mutation requires
 * `support.manage`. That grants exactly the roles whose baseline carries the
 * permissions (PLATFORM_ADMIN, SUPPORT, CUSTOMER_CARE today), honors an
 * explicit permission bag — including an EMPTY bag, which is a revocation,
 * not an absence — and refuses impersonation tokens outright. An agent bound
 * to a tenant (tenantId claim) only sees/creates that tenant's cases;
 * PLATFORM_ADMIN is cross-tenant. Every mutation is hash-chained into
 * admin_audit_log and mirrored as a timeline event so the console renders a
 * unified history.
 *
 * Canonical enums (DB ↔ API ↔ UI agree):
 *   status   ∈ open | in_progress | escalated | resolved | closed
 *   priority ∈ low | normal | high | urgent
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, count, desc, eq, getTableColumns, ilike, or, sql } from "drizzle-orm";
import {
  supportTickets,
  supportTicketComments,
  supportCaseHandoffs,
  supportConsentRequests,
  adminAuditLog,
  appendAudit,
  users,
  tenants,
  learners,
  webauthnCredentials,
  mfaRecoveryCodes,
} from "@aivo/db";
import {
  hasPlatformCapability,
  isPlatformRole,
  matchesInternalServiceToken,
  type PlatformCapability,
} from "@aivo/security";
import { requireAnyCapability, requireCapability } from "../lib/auth.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { encodeCursor, decodeCursor } from "./audit.js";
import {
  SupportResolutionError,
  isTerminalSupportStatus,
  resolveSupportResolution,
} from "../lib/support-resolution.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requireInternalServicePolicy, requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const STATUSES = new Set(["open", "in_progress", "escalated", "resolved", "closed"]);

/**
 * Grid tab key → status. Tab keys are the console's display labels
 * ("In progress"), normalised here so ?tab= deep links keep resolving.
 */
export function tabToStatus(tab: unknown): string | null {
  const normalized = String(tab ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  return STATUSES.has(normalized) ? normalized : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM_SERVICE_ACTOR_ID = "00000000-0000-0000-0000-000000000000";
const PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const INTAKE_CHANNELS = new Set(["help_center", "in_product", "console"]);
const ALLOWED_INTAKE_SERVICES = new Set(["help-center", "web", "family-svc"]);
const HANDOFF_TEAMS = new Set(["finance", "security", "devops", "content", "engineering"]);
const HANDOFF_STATUSES = new Set(["open", "acknowledged", "resolved", "declined"]);

const HANDOFF_TEAM_READ_CAPS: Record<string, readonly PlatformCapability[]> = {
  finance: ["billing.read", "billing.manage"],
  security: ["security.read"],
  devops: ["platform.read"],
  content: ["content.read", "content.manage"],
  engineering: ["platform.read"],
};

const HANDOFF_TEAM_RESOLVE_CAPS: Record<string, readonly PlatformCapability[]> = {
  finance: ["billing.manage", "billing.read"],
  security: ["security.read"],
  devops: ["platform.read"],
  content: ["content.manage"],
  engineering: ["platform.read"],
};

function actorCanReadHandoffTeam(actor: any, team: string): boolean {
  if (actor.role === "PLATFORM_ADMIN") return true;
  if (hasPlatformCapability(actor, "support.read")) return true;
  const caps = HANDOFF_TEAM_READ_CAPS[team] ?? [];
  return caps.some((c) => hasPlatformCapability(actor, c));
}

function actorCanResolveHandoffTeam(actor: any, team: string): boolean {
  if (actor.role === "PLATFORM_ADMIN") return true;
  const caps = HANDOFF_TEAM_RESOLVE_CAPS[team] ?? [];
  return caps.some((c) => hasPlatformCapability(actor, c));
}

function mapHandoff(row: any) {
  return {
    id: row.id,
    ticketId: row.ticketId,
    targetTeam: row.targetTeam,
    reason: row.reason,
    linkedRecordType: row.linkedRecordType ?? null,
    linkedRecordId: row.linkedRecordId ?? null,
    status: row.status,
    resolutionNote: row.resolutionNote ?? null,
    createdBy: row.createdBy,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    resolvedBy: row.resolvedBy ?? null,
    resolvedAt: row.resolvedAt?.toISOString?.() ?? null,
  };
}

export async function sendCommsInternal(
  path: string,
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: "queued" | "failed" | "unknown"; outboxId: string | null }> {
  const baseUrl = process.env.COMMS_SVC_URL?.trim();
  if (!baseUrl) return { status: "failed", outboxId: null };
  try {
    const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.INTERNAL_SERVICE_TOKEN
          ? { "x-internal-key": process.env.INTERNAL_SERVICE_TOKEN }
          : {}),
        ...(typeof payload.idempotencyKey === "string" && payload.idempotencyKey
          ? { "idempotency-key": payload.idempotencyKey }
          : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { status: "failed", outboxId: null };
    const json = (await res.json().catch(() => ({}))) as {
      outboxId?: string;
      messageId?: string;
      status?: string;
      deliveryStatus?: string;
      queued?: boolean;
      provider?: string | null;
    };
    // Finding 6: never report "queued" when comms-svc had no mail provider or refused delivery.
    if (
      json.queued === false ||
      json.status === "failed" ||
      json.deliveryStatus === "failed" ||
      json.provider === "none" ||
      json.provider === "unconfigured"
    ) {
      return { status: "failed", outboxId: null };
    }
    const candidate = json.outboxId ?? json.messageId ?? null;
    const outboxId = candidate && UUID_RE.test(candidate) ? candidate : null;
    return { status: "queued", outboxId };
  } catch {
    // Finding 2: timeout/network drop is "unknown" (distinct from "failed"),
    // because the request may have been accepted by comms-svc.
    return { status: "unknown", outboxId: null };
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

/** The capability that lets an operator work a case; an assignee must hold it. */
const ASSIGNEE_CAPABILITY = "support.manage" as const;

/**
 * True when `user` may be made the assignee of a case owned by
 * `ticketTenantId`: an ACTIVE account whose role carries `support.manage`
 * under the canonical capability policy (the same policy that gates this
 * route family, so the list of roles is never restated here), and who could
 * open the case themselves under `canAccessTicket`. A learner, a deactivated
 * operator, or an agent bound to another tenant can therefore never be the
 * person a case is waiting on.
 *
 * The role is `users.role` alone, deliberately, because that is the only
 * role in which the account can work the case (D8). The per-request
 * access-token authority check (@aivo/db platform-authority) refuses a
 * platform-role token whose role or tenant is not `users.role` /
 * `users.tenant_id`, and reads `user_roles` only to NARROW the token's
 * `availableRoles` (same plane, never a gain); `requireCapability` decides on
 * the token's `role`, and the active-role header is a hint, never a grant.
 * So a `user_roles` row naming SUPPORT, on a customer account (a legacy
 * row; identity-svc no longer grants platform roles there) or on platform
 * staff whose own role lacks support.manage, gives no way to open or work a
 * case, and does not make the account assignable. tests/support-patch-rules
 * pins this against real `user_roles` rows.
 */
export function isEligibleAssignee(
  user:
    | { role: string; tenantId: string | null; deactivatedAt: Date | string | null }
    | null
    | undefined,
  ticketTenantId: string | null,
): boolean {
  if (!user || user.deactivatedAt) return false;
  if (!hasPlatformCapability({ role: user.role }, ASSIGNEE_CAPABILITY)) return false;
  return canAccessTicket({ role: user.role, tenantId: user.tenantId }, ticketTenantId);
}

type AssigneeRefusal = "invalid_assignee" | "assignee_not_eligible";

/**
 * Resolve a requested assignee. `null` and `""` mean "unassigned"; anything
 * else must be the UUID of an eligible operator. Returns the id to store, or
 * the refusal code for a 400.
 */
async function resolveAssignee(
  db: any,
  requested: unknown,
  ticketTenantId: string | null,
): Promise<{ assigneeId: string | null } | { refused: AssigneeRefusal }> {
  if (requested === null || requested === "") return { assigneeId: null };
  if (typeof requested !== "string" || !UUID_RE.test(requested)) {
    return { refused: "invalid_assignee" };
  }
  const [candidate] = await db
    .select({
      id: users.id,
      role: users.role,
      tenantId: users.tenantId,
      deactivatedAt: users.deactivatedAt,
    })
    .from(users)
    .where(eq(users.id, requested))
    .limit(1);
  if (!isEligibleAssignee(candidate, ticketTenantId)) return { refused: "assignee_not_eligible" };
  return { assigneeId: candidate.id };
}

const UNAVAILABLE = {
  error: "temporarily_unavailable",
  code: "temporarily_unavailable",
  retryable: true,
} as const;

/**
 * Route-level onSend hook: the shared capability guard (lib/auth) answers
 * 401/403 with `error` only; this adds the typed `code` the redesign
 * contracts name without touching the shared guard. Bodies that already
 * carry a code pass through untouched.
 */
const GENERIC_GUARD_CODES = new Set(["forbidden", "capability_required", "permission_required"]);

export function typedDenials(forbiddenCode: string) {
  return async (_req: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const status = reply.statusCode;
    if ((status !== 401 && status !== 403) || typeof payload !== "string") return payload;
    try {
      const body = JSON.parse(payload);
      if (!body || typeof body !== "object") return payload;
      // The shared guards (lib/auth requireCapability, lib/permissions) now
      // stamp a GENERIC code; this route family's contract names its own,
      // so a generic guard code is replaced and any route-specific one kept.
      if ("code" in body && !GENERIC_GUARD_CODES.has(String(body.code))) return payload;
      body.code = status === 403 ? forbiddenCode : String(body.error ?? "unauthenticated");
      return JSON.stringify(body);
    } catch {
      return payload;
    }
  };
}

/**
 * Every ticket read and write selects these: the table's columns plus
 * `rowVersion`, updated_at exactly as Postgres stores it (microseconds). The
 * Date in `updatedAt` is cut to milliseconds, so it cannot tell apart two
 * writes that land in the same millisecond; `version` (below) is what a
 * client sends back as `expectedVersion` on PATCH.
 */
const TICKET_COLUMNS = {
  ...getTableColumns(supportTickets),
  rowVersion: sql<string>`${supportTickets.updatedAt}::text`,
};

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
    requesterEmail: row.requesterEmail ?? null,
    requesterName: row.requesterName ?? null,
    requesterRole: row.requesterRole ?? null,
    sourceChannel: row.sourceChannel ?? "console",
    sourceRequestId: row.sourceRequestId ?? null,
    topic: row.topic ?? null,
    caseNumber: row.caseNumber ?? null,
    firstResponseAt: row.firstResponseAt?.toISOString?.() ?? null,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
    version: typeof row.rowVersion === "string" ? row.rowVersion : null,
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
    visibility: row.visibility ?? "internal",
    deliveryStatus: row.deliveryStatus ?? null,
    commsOutboxId: row.commsOutboxId ?? null,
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
  // ── Internal Support Intake (D18 Proposal 1 / CS-1, CS-2, CS-3) ───────────
  // Machine-to-machine intake from help-center, web, and family-svc.
  // Authenticates via x-internal-key or x-service-token against
  // INTERNAL_SERVICE_TOKEN (never Authorization: Bearer) plus an allowlisted
  // x-internal-service caller header. Idempotent on (sourceChannel, sourceRequestId).
  app.post<{
    Body: {
      subject?: string;
      body?: string;
      description?: string;
      priority?: string;
      tenantId?: string | null;
      userId?: string | null;
      requesterEmail?: string | null;
      requesterName?: string | null;
      requesterRole?: string | null;
      role?: string | null;
      sourceChannel?: string | null;
      sourceRequestId?: string | null;
      requestId?: string | null;
      topic?: string | null;
    };
  }>(
    "/api/admin-svc/internal/support/intake",
    { schema: { tags: ["support", "internal"] }, preHandler: requireInternalServicePolicy },
    async (req, reply) => {
      const provided =
        (typeof req.headers["x-internal-key"] === "string" && req.headers["x-internal-key"]) ||
        (typeof req.headers["x-service-token"] === "string" && req.headers["x-service-token"]) ||
        "";
      if (!provided || !matchesInternalServiceToken(provided)) {
        return reply
          .code(401)
          .send({ error: "internal_auth_required", code: "internal_auth_required" });
      }
      const callerService =
        typeof req.headers["x-internal-service"] === "string"
          ? req.headers["x-internal-service"].trim().toLowerCase()
          : "";
      if (!ALLOWED_INTAKE_SERVICES.has(callerService)) {
        return reply
          .code(403)
          .send({ error: "untrusted_internal_service", code: "untrusted_internal_service" });
      }

      const body = req.body ?? {};
      const subject = String(body.subject ?? "").trim().slice(0, 256);
      if (!subject) {
        return reply.code(400).send({ error: "subject is required", code: "invalid_input" });
      }
      const priority = body.priority ? String(body.priority).trim() : "normal";
      if (!PRIORITIES.has(priority)) {
        return reply.code(400).send({
          error: "priority must be low|normal|high|urgent",
          code: "invalid_input",
        });
      }

      const rawChannel = body.sourceChannel
        ? String(body.sourceChannel).trim().toLowerCase()
        : callerService === "help-center"
          ? "help_center"
          : "in_product";
      if (!INTAKE_CHANNELS.has(rawChannel)) {
        return reply.code(400).send({
          error: "sourceChannel must be help_center|in_product|console",
          code: "invalid_input",
        });
      }

      // S7: public help-center intake never trusts a caller-supplied tenantId
      // (nor refuses free-text "Account or organization ID" with 400). Carry
      // any visitor-typed reference as text on the case; tenantId stays null.
      const isPublicHelpCenter = rawChannel === "help_center" || callerService === "help-center";
      const rawTenantInput = body.tenantId ? String(body.tenantId).trim() : null;
      let tenantId: string | null = null;
      let visitorAccountRef: string | null = null;
      if (isPublicHelpCenter) {
        tenantId = null;
        if (rawTenantInput) visitorAccountRef = rawTenantInput.slice(0, 200);
      } else {
        tenantId = rawTenantInput;
        if (tenantId && !UUID_RE.test(tenantId)) {
          return reply.code(400).send({ error: "tenantId must be a UUID", code: "invalid_input" });
        }
      }
      const userId = isPublicHelpCenter ? null : (body.userId ? String(body.userId).trim() : null);
      if (userId && !UUID_RE.test(userId)) {
        return reply.code(400).send({ error: "userId must be a UUID", code: "invalid_input" });
      }

      const requesterEmail = body.requesterEmail ? String(body.requesterEmail).trim() : null;
      const requesterName = body.requesterName ? String(body.requesterName).trim() : null;
      const requesterRole =
        (body.requesterRole ?? body.role) ? String(body.requesterRole ?? body.role).trim() : null;
      const sourceRequestId =
        (body.sourceRequestId ?? body.requestId)
          ? String(body.sourceRequestId ?? body.requestId).trim()
          : null;
      const topic = body.topic ? String(body.topic).trim() : null;
      const baseBody = String(body.body ?? body.description ?? "");
      const ticketBody = visitorAccountRef
        ? `${baseBody}\n\n[Visitor-supplied account/organization reference: ${visitorAccountRef}]`.trim()
        : baseBody;

      if (sourceRequestId) {
        const [existing] = await db
          .select(TICKET_COLUMNS)
          .from(supportTickets)
          .where(
            and(
              eq(supportTickets.sourceChannel, rawChannel),
              eq(supportTickets.sourceRequestId, sourceRequestId),
            ),
          )
          .limit(1);
        if (existing) {
          return reply.code(200).send({ ticket: mapTicket(existing), duplicate: true });
        }
      }

      const intakeActor = {
        sub: userId ?? SYSTEM_SERVICE_ACTOR_ID,
        email: requesterEmail ?? `${callerService}@internal.aivo`,
        role: "INTERNAL_SERVICE",
        tenantId,
      };

      try {
        const created = await db.transaction(async (tx: any) => {
          const [row] = await tx
            .insert(supportTickets)
            .values({
              subject,
              body: ticketBody,
              tenantId,
              userId,
              priority,
              status: "open",
              requesterEmail,
              requesterName,
              requesterRole,
              sourceChannel: rawChannel,
              sourceRequestId,
              topic,
            })
            .returning(TICKET_COLUMNS);

          await audit(tx, "support.ticket.intake_created", intakeActor, row, {
            sourceChannel: rawChannel,
            sourceRequestId,
            callerService,
            topic,
            requesterRole,
            priority,
            outcome: "ok",
          });
          await timelineEvent(
            tx,
            row.id,
            {
              sub: userId,
              email: requesterEmail ?? `${callerService}@internal.aivo`,
              role: requesterRole ?? callerService,
            },
            `Case received via ${rawChannel}${topic ? ` (${topic})` : ""}.`,
          );
          return row;
        });

        return reply.code(201).send({ ticket: mapTicket(created), duplicate: false });
      } catch (err: any) {
        const pgCode = err?.code ?? err?.cause?.code;
        if (pgCode === "23505" && sourceRequestId) {
          const [existing] = await db
            .select(TICKET_COLUMNS)
            .from(supportTickets)
            .where(
              and(
                eq(supportTickets.sourceChannel, rawChannel),
                eq(supportTickets.sourceRequestId, sourceRequestId),
              ),
            )
            .limit(1);
          if (existing) {
            return reply.code(200).send({ ticket: mapTicket(existing), duplicate: true });
          }
        }
        adminRouteLog.logger.error({ err, callerService }, "support intake failed");
        return reply.code(503).send(UNAVAILABLE);
      }
    },
  );

  // ── List ──────────────────────────────────────────────────────────────────
  // AdminDataGrid cursor envelope (packet A3): one page + opaque cursors,
  // keyset on (createdAt, id) newest-first. The `tickets` key stays for the
  // pre-envelope readers (stat strip, getSupportCases).
  app.get<{
    Querystring: {
      status?: string;
      priority?: string;
      tenantId?: string;
      cursor?: string;
      size?: string;
      q?: string;
      tab?: string;
    };
  }>(
    "/api/admin-svc/support/tickets",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.read");
      if (!actor) return;
      const scope = tenantScope(actor);
      const conds: any[] = [];
      // Explicit ?status= wins; the grid's ?tab= is the same filter by label.
      const wantStatus =
        req.query.status && STATUSES.has(req.query.status)
          ? req.query.status
          : tabToStatus(req.query.tab);
      if (wantStatus) conds.push(eq(supportTickets.status, wantStatus));
      if (req.query.priority && PRIORITIES.has(req.query.priority)) {
        conds.push(eq(supportTickets.priority, req.query.priority));
      }
      // A tenant-bound agent is force-scoped; a platform admin may filter by one.
      const wantTenant = scope ?? (req.query.tenantId || null);
      if (wantTenant) conds.push(eq(supportTickets.tenantId, wantTenant));
      if (req.query.q) conds.push(ilike(supportTickets.subject, `%${req.query.q}%`));

      const whereOf = (cs: any[]) => (cs.length ? and(...cs) : undefined);
      const size = Math.max(1, Math.min(100, Number(req.query.size ?? 50) || 50));

      const [totalResult] = await db
        .select({ count: count() })
        .from(supportTickets)
        .where(whereOf(conds));
      const total = Number(totalResult.count);

      const cur = decodeCursor<{ createdAt?: string; id?: string; dir?: string }>(
        req.query.cursor,
      );
      const curAt = cur?.createdAt ? new Date(cur.createdAt) : null;
      const curValid =
        curAt !== null && !Number.isNaN(curAt.getTime()) && UUID_RE.test(String(cur?.id));
      const dirPrev = cur?.dir === "prev";
      const keyConds = [...conds];
      if (curValid) {
        // Display order is (createdAt, id) DESC; "next" continues below the
        // cursor tuple, "prev" walks back above it. Timestamp rides as an ISO
        // string + cast (the pg driver refuses a raw Date inside sql``), and
        // the column is truncated to milliseconds to match — JS Dates cannot
        // carry the microseconds Postgres stores, and a sub-ms mismatch makes
        // the tuple boundary drop or double rows.
        const curAtIso = curAt!.toISOString();
        keyConds.push(
          dirPrev
            ? sql`(date_trunc('milliseconds', ${supportTickets.createdAt}), ${supportTickets.id}) > (${curAtIso}::timestamp, ${cur!.id}::uuid)`
            : sql`(date_trunc('milliseconds', ${supportTickets.createdAt}), ${supportTickets.id}) < (${curAtIso}::timestamp, ${cur!.id}::uuid)`,
        );
      }
      let rows = await db
        .select(TICKET_COLUMNS)
        .from(supportTickets)
        .where(whereOf(keyConds))
        .orderBy(
          ...(dirPrev
            ? [asc(supportTickets.createdAt), asc(supportTickets.id)]
            : [desc(supportTickets.createdAt), desc(supportTickets.id)]),
        )
        .limit(size);
      if (dirPrev) rows = [...rows].reverse();

      // 1-based index of the first row in display order (grid "51–100 of …").
      let offset = 1;
      if (rows.length > 0 && curValid) {
        const first = rows[0];
        const firstAtIso = new Date(first.createdAt).toISOString();
        const [beforeResult] = await db
          .select({ count: count() })
          .from(supportTickets)
          .where(
            whereOf([
              ...conds,
              sql`(date_trunc('milliseconds', ${supportTickets.createdAt}), ${supportTickets.id}) > (${firstAtIso}::timestamp, ${first.id}::uuid)`,
            ]),
          );
        offset = Number(beforeResult.count) + 1;
      }

      const mapped = rows.map(mapTicket);
      const hasNext = rows.length > 0 && offset - 1 + rows.length < total;
      const last = rows[rows.length - 1];
      return {
        rows: mapped,
        tickets: mapped,
        nextCursor: hasNext
          ? encodeCursor({ createdAt: last.createdAt?.toISOString?.() ?? last.createdAt, id: last.id, dir: "next" })
          : null,
        prevCursor:
          rows.length > 0 && offset > 1
            ? encodeCursor({
                createdAt: rows[0].createdAt?.toISOString?.() ?? rows[0].createdAt,
                id: rows[0].id,
                dir: "prev",
              })
            : null,
        total,
        offset,
        hiddenColumns: [],
        missingSources: [],
        asOf: new Date().toISOString(),
      };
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
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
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

      // Same assignee rule as PATCH, so the rule cannot be bypassed by
      // opening the case already assigned.
      let assigneeId: string | null = null;
      if (body.assigneeId !== undefined) {
        const assignee = await resolveAssignee(db, body.assigneeId, tenantId);
        if ("refused" in assignee) {
          return reply.code(400).send({ error: assignee.refused, code: assignee.refused });
        }
        assigneeId = assignee.assigneeId;
      }

      const [created] = await db
        .insert(supportTickets)
        .values({
          subject,
          body: String(body.body ?? ""),
          tenantId,
          userId: body.userId ? String(body.userId) : null,
          priority,
          assigneeId,
          status: "open",
        })
        .returning(TICKET_COLUMNS);
      await audit(db, "support_ticket_created", actor, created, { subject, priority });
      await timelineEvent(db, created.id, actor, `Case opened (${priority} priority).`);
      return reply.code(201).send({ ticket: mapTicket(created) });
    },
  );

  // ── Whole-queue Summary (D18 Proposal 3 / CS-11, CS-13) ───────────────────
  // Returns true whole-queue counts by status and priority, oldestOpenAt, and
  // medianFirstResponseSec (zero PII). Fails closed with 503 on DB error —
  // never zero-fills counts.
  app.get(
    "/api/admin-svc/support/tickets/summary",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      onSend: typedDenials("support.forbidden"),
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.read");
      if (!actor) return;
      const scope = tenantScope(actor);
      const whereClause = scope ? eq(supportTickets.tenantId, scope) : undefined;

      try {
        const [statusRows, priorityRows, slaRows] = await Promise.all([
          db
            .select({
              status: supportTickets.status,
              n: count(),
            })
            .from(supportTickets)
            .where(whereClause)
            .groupBy(supportTickets.status),
          db
            .select({
              priority: supportTickets.priority,
              n: count(),
            })
            .from(supportTickets)
            .where(whereClause)
            .groupBy(supportTickets.priority),
          db
            .select({
              oldestOpenAt: sql<Date | string | null>`MIN(CASE WHEN ${supportTickets.status} IN ('open', 'in_progress', 'escalated') THEN ${supportTickets.createdAt} END)`,
              medianFirstResponseSec: sql<number | null>`PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (${supportTickets.firstResponseAt} - ${supportTickets.createdAt}))) FILTER (WHERE ${supportTickets.firstResponseAt} IS NOT NULL)`,
            })
            .from(supportTickets)
            .where(whereClause),
        ]);

        const byStatus: Record<string, number> = {
          open: 0,
          in_progress: 0,
          escalated: 0,
          resolved: 0,
          closed: 0,
        };
        let total = 0;
        for (const r of statusRows) {
          const n = Number(r.n ?? 0);
          total += n;
          if (r.status in byStatus) byStatus[r.status] = n;
        }

        const byPriority: Record<string, number> = {
          low: 0,
          normal: 0,
          high: 0,
          urgent: 0,
        };
        for (const r of priorityRows) {
          const n = Number(r.n ?? 0);
          if (r.priority in byPriority) byPriority[r.priority] = n;
        }

        const sla = slaRows[0];
        const oldestRaw = sla?.oldestOpenAt;
        const oldestOpenAt =
          oldestRaw instanceof Date
            ? oldestRaw.toISOString()
            : typeof oldestRaw === "string"
              ? new Date(oldestRaw).toISOString()
              : null;
        const medianRaw = sla?.medianFirstResponseSec;
        const medianFirstResponseSec =
          medianRaw !== null && medianRaw !== undefined && Number.isFinite(Number(medianRaw))
            ? Math.round(Number(medianRaw))
            : null;

        return {
          total,
          byStatus,
          byPriority,
          oldestOpenAt,
          medianFirstResponseSec,
          asOf: new Date().toISOString(),
        };
      } catch (err) {
        adminRouteLog.logger.error({ event: "support_summary_unavailable", err }, "support summary failed");
        return reply.code(503).send(UNAVAILABLE);
      }
    },
  );

  // ── Detail + timeline ───────────────────────────────────────────────────────
  // C6 (WS3): the authorized case-detail read behind the console's
  // `?record=<caseId>` deep link. Typed outcomes, all additive:
  //   401 { code: missing_bearer_token | invalid_token }
  //   403 { code: "support.forbidden" }          — no support.read
  //   404 { code: "support_case_not_found" }     — unknown, malformed, or
  //       another tenant's case for a tenant-bound agent (404, not 403, so
  //       a deep link cannot probe for tenant existence)
  //   503 { code: "temporarily_unavailable" }    — store or audit failure
  // A cross-tenant operator's read of a tenant case is written to the
  // admin audit chain before the body leaves; `readAt` is added.
  app.get<{ Params: { id: string } }>(
    "/api/admin-svc/support/tickets/:id",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      onSend: typedDenials("support.forbidden"), preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.read");
      if (!actor) return;
      const notFound = () =>
        reply.code(404).send({ error: "ticket_not_found", code: "support_case_not_found" });
      if (!UUID_RE.test(req.params.id)) return notFound();
      let row: any;
      let comments: any[] = [];
      try {
        [row] = await db
          .select(TICKET_COLUMNS)
          .from(supportTickets)
          .where(eq(supportTickets.id, req.params.id))
          .limit(1);
        if (row && canAccessTicket(actor, row.tenantId ?? null)) {
          comments = await db
            .select()
            .from(supportTicketComments)
            .where(eq(supportTicketComments.ticketId, row.id))
            .orderBy(asc(supportTicketComments.createdAt));
        }
      } catch (err) {
        adminRouteLog.logger.error({ event: "support_case_detail_unavailable", err }, "support case read failed");
        return reply.code(503).send(UNAVAILABLE);
      }
      // 404 (not 403) on a cross-tenant miss so tenant existence isn't leaked.
      if (!row || !canAccessTicket(actor, row.tenantId ?? null)) return notFound();
      if (row.tenantId && tenantScope(actor) === null) {
        try {
          await audit(db, "SUPPORT_TICKET_READ", actor, row, { via: "case_detail" });
        } catch {
          return reply.code(503).send({ ...UNAVAILABLE, reason: "audit_unavailable" });
        }
      }
      return {
        ticket: mapTicket(row),
        comments: comments.map(mapComment),
        readAt: new Date().toISOString(),
      };
    },
  );

  // ── Update: status / priority / assignee / resolution ───────────────────────
  // Typed refusals (all leave the ticket, the audit chain and the timeline
  // untouched):
  //   400 { code: "resolution_required" }   — the result would be a resolved
  //       or closed case with no note
  //   400 { code: "invalid_resolution" }    — `resolution` is not a string
  //   400 { code: "invalid_assignee" }      — `assigneeId` is not a UUID
  //   400 { code: "assignee_not_eligible" } — unknown, deactivated, without
  //       support.manage, or bound to another tenant
  //   400 { code: "invalid_version" }      — `expectedVersion` is not a
  //       non-empty string
  //   404 { code: "ticket_not_found" }     — no such case, or one the caller
  //       may not open (same answer, so a case's existence is not disclosed)
  //   409 { code: "ticket_changed", retryable: true } — the case is no longer
  //       the version the caller sent as `expectedVersion` (the one its
  //       operator was looking at), or it changed between this request's
  //       read and its write; re-read and retry
  //
  // `expectedVersion` (optional) is the `version` of the ticket as the caller
  // last read it. Without it the request is checked only against its own
  // read, so an edit made while the operator had the case open would still be
  // overwritten; the console always sends it.
  app.patch<{
    Params: { id: string };
    Body: {
      status?: string;
      priority?: string;
      assigneeId?: string | null;
      resolution?: string;
      expectedVersion?: string;
    };
  }>(
    "/api/admin-svc/support/tickets/:id",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      const body = req.body ?? {};
      // A malformed id names no case. Answered here as the same 404 an
      // unknown id gets: handed to the uuid column it is a driver error, i.e.
      // a 500 whose default body repeats the failed statement.
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const expectedVersion = body.expectedVersion;
      if (
        expectedVersion !== undefined &&
        (typeof expectedVersion !== "string" || !expectedVersion || expectedVersion.length > 64)
      ) {
        return reply.code(400).send({ error: "invalid_version", code: "invalid_version" });
      }
      const changed409 = () =>
        reply.code(409).send({ error: "ticket_changed", code: "ticket_changed", retryable: true });

      const [current] = await db
        .select(TICKET_COLUMNS)
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!current || !canAccessTicket(actor, current.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }
      // The version the operator acted on. When it is not the stored one the
      // PATCH was decided against a case that is no longer there. The write
      // below compares the same value again in its WHERE clause, so a change
      // landing after this line still loses with the same 409.
      const baseVersion: string = expectedVersion ?? current.rowVersion;
      if (baseVersion !== current.rowVersion) return changed409();

      // updated_at is the version the conditional write below compares, so
      // every PATCH moves it to a value the row did not have when it was read.
      const patch: Record<string, unknown> = {
        updatedAt: new Date(Math.max(Date.now(), new Date(current.updatedAt).getTime() + 1)),
      };
      const events: string[] = [];

      let nextStatus: string | undefined;
      if (body.status !== undefined) {
        nextStatus = String(body.status);
        if (!STATUSES.has(nextStatus)) {
          return reply.code(400).send({ error: "status must be open|in_progress|escalated|resolved|closed" });
        }
        patch.status = nextStatus;
        if (nextStatus !== current.status) events.push(`Status → ${nextStatus}.`);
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
        const assignee = await resolveAssignee(db, body.assigneeId, current.tenantId ?? null);
        if ("refused" in assignee) {
          return reply.code(400).send({ error: assignee.refused, code: assignee.refused });
        }
        patch.assigneeId = assignee.assigneeId;
        events.push(patch.assigneeId ? `Assigned to ${patch.assigneeId}.` : "Unassigned.");
      }

      // The resolution note of the RESULTING ticket, decided by the one rule
      // in lib/support-resolution: a terminal case always carries a note
      // (from the body or the one already present), a reopened case carries
      // none, and a note is a string — so "resolved" is never an empty claim.
      try {
        patch.resolution = resolveSupportResolution(
          { status: current.status, resolution: current.resolution ?? null },
          { status: nextStatus, resolution: body.resolution },
        );
      } catch (err) {
        if (err instanceof SupportResolutionError) {
          return reply.code(400).send({ error: err.message, code: err.code });
        }
        throw err;
      }
      // Reopening clears the note from the ticket; the timeline keeps what it
      // said, so the earlier outcome is not lost from the case history.
      const clearedNote =
        isTerminalSupportStatus(current.status) &&
        !isTerminalSupportStatus(nextStatus ?? current.status)
          ? (current.resolution ?? "").trim()
          : "";
      if (clearedNote) {
        events.push(`Resolution note cleared on reopen. Previous note: ${clearedNote}`);
      }

      // The write is conditional on the row still being the one validated
      // above, and it commits together with its audit row and timeline
      // events: a concurrent edit loses with a 409 instead of being
      // overwritten, and a change is never stored without its audit record
      // (or the other way round).
      const updated = await db.transaction(async (tx: any) => {
        const [changed] = await tx
          .update(supportTickets)
          .set(patch)
          .where(
            and(
              eq(supportTickets.id, id),
              sql`${supportTickets.updatedAt} = ${baseVersion}::timestamp`,
            ),
          )
          .returning(TICKET_COLUMNS);
        if (!changed) return null;

        await audit(tx, "support_ticket_updated", actor, changed, {
          status: changed.status,
          priority: changed.priority,
          ...(patch.assigneeId !== undefined ? { assigneeId: changed.assigneeId } : {}),
          ...(clearedNote ? { resolutionCleared: true } : {}),
        });
        for (const e of events) await timelineEvent(tx, id, actor, e);
        return changed;
      });
      if (!updated) return changed409();
      return { ticket: mapTicket(updated) };
    },
  );

  // ── Add a comment ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { body?: string } }>(
    "/api/admin-svc/support/tickets/:id/comments",
    { schema: { tags: ["support"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      const text = String(req.body?.body ?? "").trim();
      if (!text) return reply.code(400).send({ error: "comment body is required" });
      // Same as PATCH: a malformed id is an unknown case, not a driver error.
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const [ticket] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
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
      // Bump updatedAt so the queue reflects fresh activity. It is also the
      // version PATCH compares, so it only ever moves forward: never back to
      // a value a client may still hold as its `expectedVersion`.
      await db
        .update(supportTickets)
        .set({
          updatedAt: sql`greatest(${new Date().toISOString()}::timestamp, ${supportTickets.updatedAt} + interval '1 millisecond')`,
          firstResponseAt: sql`COALESCE(${supportTickets.firstResponseAt}, NOW())`,
        })
        .where(eq(supportTickets.id, id));
      await audit(db, "support_ticket_commented", actor, ticket, { commentId: created.id });
      return reply.code(201).send({ comment: mapComment(created) });
    },
  );

  // ── Customer-visible Reply (D18 Proposal 2 / Choice 10) ──────────────────
  app.post<{ Params: { id: string }; Body: { body?: string } }>(
    "/api/admin-svc/support/tickets/:id/replies",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      const text = String(req.body?.body ?? "").trim();
      if (!text) return reply.code(400).send({ error: "reply body is required", code: "invalid_input" });
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const [ticket] = await db
        .select(TICKET_COLUMNS)
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }

      // Approved recipient rule (proposal-d18-support-reply-handoff.md §4;
      // DECISIONS.md:483): a case without its own requester_email answers 422;
      // never fall back to the linked user's email.
      const recipientEmail = ticket.requesterEmail?.trim() || null;
      if (!recipientEmail) {
        return reply.code(422).send({
          error: "case has no requester_email for outbound reply",
          code: "requester_email_missing",
        });
      }

      // Finding 2: persist the reply row BEFORE sending so an in-flight failure
      // cannot lose the record, and derive a deterministic idempotencyKey from
      // the inserted comment row ID.
      const [pendingRow] = await db
        .insert(supportTicketComments)
        .values({
          ticketId: id,
          authorId: actor.impersonatedBy || actor.sub || null,
          authorEmail: actor.email || "",
          authorRole: actor.role || "",
          body: text,
          kind: "reply",
          visibility: "customer",
          deliveryStatus: "unknown",
          commsOutboxId: null,
        })
        .returning();

      const idempotencyKey = `support-reply:${pendingRow.id}`;
      const delivery = await sendCommsInternal("/api/comms/internal/support-case-reply", {
        to: recipientEmail,
        ticketId: ticket.id,
        caseNumber: ticket.caseNumber ?? ticket.id,
        subject: ticket.subject,
        body: text,
        actorEmail: actor.email ?? "",
        idempotencyKey,
      });

      const created = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .update(supportTicketComments)
          .set({
            deliveryStatus: delivery.status,
            commsOutboxId: delivery.outboxId,
          })
          .where(eq(supportTicketComments.id, pendingRow.id))
          .returning();

        await tx
          .update(supportTickets)
          .set({
            updatedAt: sql`greatest(${new Date().toISOString()}::timestamp, ${supportTickets.updatedAt} + interval '1 millisecond')`,
            firstResponseAt: sql`COALESCE(${supportTickets.firstResponseAt}, NOW())`,
          })
          .where(eq(supportTickets.id, id));

        await audit(tx, "support_ticket_replied", actor, ticket, {
          commentId: row.id,
          deliveryStatus: delivery.status,
          commsOutboxId: delivery.outboxId,
          outcome:
            delivery.status === "queued"
              ? "ok"
              : delivery.status === "unknown"
                ? "delivery_unknown"
                : "delivery_failed",
        });
        return row;
      });

      return reply.code(201).send({
        comment: mapComment(created),
        deliveryStatus: delivery.status,
      });
    },
  );

  // ── Helper: load ticket + target user for API036/API037 support actions ───
  async function resolveCaseActionTarget(
    ticket: any,
    requestedUserId?: string | null,
    requestedEmail?: string | null,
  ): Promise<{ user: any | null; email: string | null } | { refused: number; code: string; error: string }> {
    const targetUserId = requestedUserId ? String(requestedUserId).trim() : ticket.userId ?? null;
    if (targetUserId && !UUID_RE.test(targetUserId)) {
      return { refused: 400, code: "invalid_user_id", error: "userId must be a UUID" };
    }
    let user: any = null;
    if (targetUserId) {
      const [u] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
      user = u ?? null;
    } else {
      const lookupEmail = (requestedEmail ?? ticket.requesterEmail ?? "").trim().toLowerCase();
      if (lookupEmail) {
        // L3: exact case-insensitive match (never unescaped ilike) and strictly
        // tenant-scoped; refuse email lookup on tenantless cases so we never scan platform-wide.
        if (!ticket.tenantId) {
          return {
            refused: 422,
            code: "case_tenant_required",
            error: "case has no tenant; bind a tenant before resolving target account by email",
          };
        }
        const matches = await db
          .select()
          .from(users)
          .where(and(eq(users.tenantId, ticket.tenantId), eq(sql`lower(${users.email})`, lookupEmail)))
          .orderBy(asc(users.id))
          .limit(2);
        if (matches.length > 1) {
          return { refused: 409, code: "ambiguous_target_user", error: "multiple accounts match email in tenant" };
        }
        user = matches[0] ?? null;
      }
    }
    if (user && ticket.tenantId && user.tenantId && user.tenantId !== ticket.tenantId) {
      return {
        refused: 403,
        code: "cross_tenant_target",
        error: "target user belongs to a different tenant than the case",
      };
    }
    const email = (requestedEmail ?? user?.email ?? ticket.requesterEmail ?? "").trim() || null;
    return { user, email };
  }

  // ── API036: Resend invitation on a support case ──────────────────────────
  app.post<{ Params: { id: string }; Body: { userId?: string; email?: string; reason?: string } }>(
    "/api/admin-svc/support/tickets/:id/actions/resend-invite",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const [ticket] = await db.select(TICKET_COLUMNS).from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }

      const resolved = await resolveCaseActionTarget(ticket, req.body?.userId, req.body?.email);
      if ("refused" in resolved) {
        return reply.code(resolved.refused).send({ error: resolved.error, code: resolved.code });
      }
      if (!resolved.email) {
        return reply.code(422).send({ error: "no target email for invitation resend", code: "target_email_missing" });
      }

      const delivery = await sendCommsInternal("/api/comms/internal/team-invite", {
        to: resolved.email,
        ticketId: ticket.id,
        caseNumber: ticket.caseNumber ?? ticket.id,
        tenantId: ticket.tenantId,
      });

      const reason = String(req.body?.reason ?? "Support resent invitation").trim();
      await db.transaction(async (tx: any) => {
        await timelineEvent(
          tx,
          ticket.id,
          actor,
          `Resent invitation to ${resolved.email} (delivery: ${delivery.status}).`,
        );
        await audit(tx, "support_action_resend_invite", actor, ticket, {
          targetUserId: resolved.user?.id ?? null,
          reason,
          deliveryStatus: delivery.status,
          outcome: delivery.status === "queued" ? "ok" : "delivery_failed",
        });
      });

      return reply.code(200).send({
        ok: true,
        action: "resend_invite",
        deliveryStatus: delivery.status,
      });
    },
  );

  // ── API037a: Sign-in recovery on a support case ──────────────────────────
  app.post<{ Params: { id: string }; Body: { userId?: string; email?: string; reason?: string } }>(
    "/api/admin-svc/support/tickets/:id/actions/recover-signin",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const [ticket] = await db.select(TICKET_COLUMNS).from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }

      const resolved = await resolveCaseActionTarget(ticket, req.body?.userId, req.body?.email);
      if ("refused" in resolved) {
        return reply.code(resolved.refused).send({ error: resolved.error, code: resolved.code });
      }
      if (!resolved.user) {
        return reply.code(404).send({ error: "target user not found", code: "target_user_not_found" });
      }
      if (isPlatformRole(resolved.user.role)) {
        return reply.code(403).send({
          error: "support recovery actions cannot target platform staff accounts",
          code: "cannot_target_platform_staff",
        });
      }

      const delivery = await sendCommsInternal("/api/comms/internal/password-reset", {
        to: resolved.user.email,
        userId: resolved.user.id,
        ticketId: ticket.id,
        caseNumber: ticket.caseNumber ?? ticket.id,
      });

      const reason = String(req.body?.reason ?? "Support initiated sign-in recovery").trim();
      await db.transaction(async (tx: any) => {
        await timelineEvent(
          tx,
          ticket.id,
          actor,
          `Triggered sign-in recovery for account ${resolved.user.id} (delivery: ${delivery.status}).`,
        );
        await audit(tx, "support_action_recover_signin", actor, ticket, {
          targetUserId: resolved.user.id,
          reason,
          deliveryStatus: delivery.status,
          outcome: delivery.status === "queued" ? "ok" : "delivery_failed",
        });
      });

      return reply.code(200).send({
        ok: true,
        action: "recover_signin",
        targetUserId: resolved.user.id,
        deliveryStatus: delivery.status,
      });
    },
  );

  // ── API037b: MFA reset on a support case (step-up required; never staff) ─
  app.post<{ Params: { id: string }; Body: { userId?: string; email?: string; reason?: string } }>(
    "/api/admin-svc/support/tickets/:id/actions/reset-mfa",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const stepUpToken = req.headers["x-step-up-token"];
      if (!stepUpToken || !(await verifyStepUpViaIdentity(req, "mfa:reset"))) {
        return reply.code(401).send({
          error: "step_up_required",
          code: "step_up_required",
          scope: "mfa:reset",
        });
      }

      const { id } = req.params;
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const [ticket] = await db.select(TICKET_COLUMNS).from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }

      const resolved = await resolveCaseActionTarget(ticket, req.body?.userId, req.body?.email);
      if ("refused" in resolved) {
        return reply.code(resolved.refused).send({ error: resolved.error, code: resolved.code });
      }
      if (!resolved.user) {
        return reply.code(404).send({ error: "target user not found", code: "target_user_not_found" });
      }
      if (isPlatformRole(resolved.user.role)) {
        return reply.code(403).send({
          error: "support MFA reset cannot target platform staff accounts",
          code: "cannot_target_platform_staff",
        });
      }

      const reason = String(req.body?.reason ?? "Support reset customer MFA").trim();
      // L2: clear mfaMethod, WebAuthn credentials, and MFA recovery codes alongside TOTP secret.
      await db.transaction(async (tx: any) => {
        await tx
          .update(users)
          .set({ mfaEnabled: false, mfaMethod: null, totpSecretEncrypted: null })
          .where(eq(users.id, resolved.user.id));
        await tx.delete(webauthnCredentials).where(eq(webauthnCredentials.userId, resolved.user.id));
        await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, resolved.user.id));

        await timelineEvent(
          tx,
          ticket.id,
          actor,
          `Reset MFA for customer account ${resolved.user.id} (reason: ${reason}).`,
        );
        await audit(tx, "support_action_reset_mfa", actor, ticket, {
          targetUserId: resolved.user.id,
          reason,
          outcome: "ok",
        });
      });

      return reply.code(200).send({
        ok: true,
        action: "reset_mfa",
        targetUserId: resolved.user.id,
      });
    },
  );

  // ── Create a cross-team hand-off linked to a support case ────────────────
  app.post<{
    Params: { id: string };
    Body: {
      targetTeam?: string;
      reason?: string;
      linkedRecordType?: string | null;
      linkedRecordId?: string | null;
    };
  }>(
    "/api/admin-svc/support/tickets/:id/handoffs",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "support.manage");
      if (!actor) return;
      const { id } = req.params;
      if (!UUID_RE.test(id)) return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });

      const targetTeam = String(req.body?.targetTeam ?? "").trim().toLowerCase();
      if (!HANDOFF_TEAMS.has(targetTeam)) {
        return reply.code(400).send({
          error: "targetTeam must be finance|security|devops|content|engineering",
          code: "invalid_target_team",
        });
      }
      const reason = String(req.body?.reason ?? "").trim();
      if (!reason) {
        return reply.code(400).send({ error: "reason is required", code: "invalid_input" });
      }

      const [ticket] = await db.select(TICKET_COLUMNS).from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found", code: "ticket_not_found" });
      }

      const linkedRecordType = req.body?.linkedRecordType ? String(req.body.linkedRecordType).trim() : null;
      const linkedRecordId = req.body?.linkedRecordId ? String(req.body.linkedRecordId).trim() : null;

      const created = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .insert(supportCaseHandoffs)
          .values({
            ticketId: ticket.id,
            targetTeam,
            reason,
            linkedRecordType,
            linkedRecordId,
            status: "open",
            createdBy: actor.impersonatedBy || actor.sub,
          })
          .returning();

        await timelineEvent(
          tx,
          ticket.id,
          actor,
          `Handed off to ${targetTeam}: ${reason}.`,
        );
        await audit(tx, "support_handoff_created", actor, ticket, {
          handoffId: row.id,
          targetTeam,
          linkedRecordType,
          linkedRecordId,
          reason,
          outcome: "ok",
        });
        return row;
      });

      return reply.code(201).send({ handoff: mapHandoff(created) });
    },
  );

  // ── List hand-offs (support or owning team) ──────────────────────────────
  app.get<{ Querystring: { team?: string; status?: string; ticketId?: string } }>(
    "/api/admin-svc/support/handoffs",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, [
        "support.read",
        "billing.read",
        "security.read",
        "platform.read",
        "content.read",
        "content.manage",
      ]);
      if (!actor) return;

      const team = req.query.team ? String(req.query.team).trim().toLowerCase() : null;
      if (team && !HANDOFF_TEAMS.has(team)) {
        return reply.code(400).send({ error: "invalid team filter", code: "invalid_target_team" });
      }
      if (team && !actorCanReadHandoffTeam(actor, team)) {
        return reply.code(403).send({ error: "handoff_team_forbidden", code: "handoff_team_forbidden" });
      }
      if (!team && !hasPlatformCapability(actor, "support.read") && actor.role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({
          error: "specify your team filter to read inbound hand-offs",
          code: "handoff_team_forbidden",
        });
      }

      const conditions: any[] = [];
      // A hand-off carries the case's reason and resolution note, so it is
      // read under the same tenant rule as the case (canAccessTicket): an
      // operator bound to one tenant lists only that tenant's hand-offs.
      const scope = tenantScope(actor);
      if (scope !== null) {
        conditions.push(
          sql`exists (select 1 from ${supportTickets} where ${supportTickets.id} = ${supportCaseHandoffs.ticketId} and ${supportTickets.tenantId} = ${scope})`,
        );
      }
      if (team) conditions.push(eq(supportCaseHandoffs.targetTeam, team));
      if (req.query.status && HANDOFF_STATUSES.has(req.query.status)) {
        conditions.push(eq(supportCaseHandoffs.status, req.query.status));
      }
      if (req.query.ticketId && UUID_RE.test(req.query.ticketId)) {
        conditions.push(eq(supportCaseHandoffs.ticketId, req.query.ticketId));
      }

      const rows = await db
        .select()
        .from(supportCaseHandoffs)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(supportCaseHandoffs.createdAt))
        .limit(100);

      return { handoffs: rows.map(mapHandoff) };
    },
  );

      // ── Resolve / update a hand-off (owning target team or PLATFORM_ADMIN) ───
  app.patch<{
    Params: { handoffId: string };
    Body: {
      status?: string;
      expectedStatus?: string;
      resolutionNote?: string;
      linkedRecordType?: string;
      linkedRecordId?: string;
    };
  }>(
    "/api/admin-svc/support/handoffs/:handoffId",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, [
        "billing.manage",
        "billing.read",
        "security.read",
        "platform.read",
        "content.manage",
      ]);
      if (!actor) return;

      const { handoffId } = req.params;
      if (!UUID_RE.test(handoffId)) {
        return reply.code(404).send({ error: "handoff_not_found", code: "handoff_not_found" });
      }
      const nextStatus = String(req.body?.status ?? "").trim().toLowerCase();
      if (!HANDOFF_STATUSES.has(nextStatus)) {
        return reply.code(400).send({ error: "invalid handoff status", code: "invalid_input" });
      }

      const [existing] = await db
        .select()
        .from(supportCaseHandoffs)
        .where(eq(supportCaseHandoffs.id, handoffId))
        .limit(1);
      if (!existing) {
        return reply.code(404).send({ error: "handoff_not_found", code: "handoff_not_found" });
      }

      const [ticket] = await db
        .select(TICKET_COLUMNS)
        .from(supportTickets)
        .where(eq(supportTickets.id, existing.ticketId))
        .limit(1);
      // Same tenant rule as the case, and the same answer as a missing
      // hand-off, so another tenant's hand-off is not confirmed to exist.
      if (!canAccessTicket(actor, ticket?.tenantId ?? null)) {
        return reply.code(404).send({ error: "handoff_not_found", code: "handoff_not_found" });
      }
      if (!actorCanResolveHandoffTeam(actor, existing.targetTeam)) {
        return reply.code(403).send({
          error: "only the owning target team may resolve this hand-off",
          code: "handoff_team_forbidden",
        });
      }

      // Finding 4: enforce hand-off state preconditions and return 409 on conflict.
      const expectedStatus =
        typeof req.body?.expectedStatus === "string" && req.body.expectedStatus.trim()
          ? req.body.expectedStatus.trim()
          : null;
      if (expectedStatus && existing.status !== expectedStatus) {
        return reply.code(409).send({
          error: "handoff state changed before update",
          code: "handoff_state_conflict",
          currentStatus: existing.status,
        });
      }
      if (existing.status === "resolved" || existing.status === "declined") {
        return reply.code(409).send({
          error: "handoff is already in a terminal state",
          code: "handoff_state_conflict",
          currentStatus: existing.status,
        });
      }

      const isTerminal = nextStatus === "resolved" || nextStatus === "declined";
      const resolutionNote =
        req.body?.resolutionNote !== undefined ? String(req.body.resolutionNote).trim() : existing.resolutionNote;

      const updated = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .update(supportCaseHandoffs)
          .set({
            status: nextStatus,
            resolutionNote,
            linkedRecordType: req.body?.linkedRecordType ?? existing.linkedRecordType,
            linkedRecordId: req.body?.linkedRecordId ?? existing.linkedRecordId,
            resolvedBy: isTerminal ? (actor.impersonatedBy || actor.sub) : existing.resolvedBy,
            resolvedAt: isTerminal ? new Date() : existing.resolvedAt,
          })
          .where(and(eq(supportCaseHandoffs.id, handoffId), eq(supportCaseHandoffs.status, existing.status)))
          .returning();

        if (!row) return null;

        if (ticket) {
          await timelineEvent(
            tx,
            ticket.id,
            actor,
            `Hand-off to ${existing.targetTeam} marked ${nextStatus}${resolutionNote ? `: ${resolutionNote}` : ""}.`,
          );
          await audit(tx, "support_handoff_updated", actor, ticket, {
            handoffId: row.id,
            targetTeam: existing.targetTeam,
            status: nextStatus,
            resolutionNote,
            outcome: "ok",
          });
        }
        return row;
      });

      if (!updated) {
        return reply.code(409).send({
          error: "handoff state changed concurrently",
          code: "handoff_state_conflict",
        });
      }

      return reply.code(200).send({ handoff: mapHandoff(updated) });
    },
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // D18 Gate B Proposal 12 — Account Lookup, Case-Bound Learner Context,
  // and Support View Consent Requests (CS-5, CS-7, CS-8, CS-9).
  // ═══════════════════════════════════════════════════════════════════════════

  function maskEmail(email: string | null | undefined): string | null {
    if (!email) return null;
    const [local, domain] = email.split("@");
    if (!local || !domain) return "***";
    const visible = local.length <= 2 ? local[0] ?? "*" : local.slice(0, 2);
    return `${visible}***@${domain}`;
  }

  function maskName(name: string | null | undefined): string | null {
    if (!name) return null;
    const parts = name.trim().split(/\s+/);
    return parts.map((p) => (p.length <= 1 ? "*" : `${p[0]}***`)).join(" ");
  }

  // ── GET /api/admin-svc/support/lookup?q=&type=account|tenant|learner&caseId= ──
  app.get(
    "/api/admin-svc/support/lookup",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const actor = await requireCapability(req, reply, "support.read");
      if (!actor) return;

      const qs = req.query as { q?: string; type?: string; caseId?: string };
      const q = (qs.q ?? "").trim();
      const type = (qs.type ?? "account").trim().toLowerCase();
      if (!q || q.length < 2) {
        return reply.code(400).send({ error: "query_too_short" });
      }
      if (!["account", "tenant", "learner"].includes(type)) {
        return reply.code(400).send({ error: "invalid_lookup_type" });
      }

      // Gate condition: CUSTOMER_CARE always receives masked results.
      // SUPPORT / PLATFORM_ADMIN only receive unmasked email when bound to an open caseId.
      const isCare = actor.role === "CUSTOMER_CARE";
      let openCaseBound = false;
      const caseIdParam = typeof qs.caseId === "string" && UUID_RE.test(qs.caseId) ? qs.caseId : null;
      if (!isCare && caseIdParam) {
        const [ticket] = await db
          .select()
          .from(supportTickets)
          .where(eq(supportTickets.id, caseIdParam))
          .limit(1);
        // Finding 5: pass ticket.tenantId (not the ticket row object) to canAccessTicket.
        if (ticket && canAccessTicket(actor, ticket.tenantId ?? null) && !isTerminalSupportStatus(ticket.status)) {
          openCaseBound = true;
        }
      }
      const unmasked = !isCare && openCaseBound;
      const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
      const scopeTenant = tenantScope(actor);

      let results: unknown[] = [];
      if (type === "account") {
        const conds = [or(ilike(users.email, pattern), ilike(users.name, pattern))];
        if (scopeTenant) conds.push(eq(users.tenantId, scopeTenant));
        const rows = await db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            role: users.role,
            tenantId: users.tenantId,
            mfaEnabled: users.mfaEnabled,
          })
          .from(users)
          .where(and(...conds))
          .limit(25);
        results = rows.map((r: any) => ({
          id: r.id,
          role: r.role,
          tenantId: r.tenantId ?? null,
          email: unmasked ? r.email : maskEmail(r.email),
          name: unmasked ? r.name : maskName(r.name),
          masked: !unmasked,
          mfaEnabled: Boolean(r.mfaEnabled),
        }));
      } else if (type === "tenant") {
        const conds = [ilike(tenants.name, pattern)];
        if (scopeTenant) conds.push(eq(tenants.id, scopeTenant));
        const rows = await db
          .select({
            id: tenants.id,
            name: tenants.name,
          })
          .from(tenants)
          .where(and(...conds))
          .limit(25);
        // Finding 3: mask tenant name whenever `masked` is true (`!unmasked`).
        results = rows.map((r: any) => ({
          id: r.id,
          name: unmasked ? r.name : maskName(r.name),
          masked: !unmasked,
        }));
      } else {
        const conds = [ilike(learners.name, pattern)];
        if (scopeTenant) conds.push(eq(learners.tenantId, scopeTenant));
        const rows = await db
          .select({
            id: learners.id,
            tenantId: learners.tenantId,
            parentId: learners.parentId,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
          })
          .from(learners)
          .where(and(...conds))
          .limit(25);
        results = rows.map((r: any) => ({
          id: r.id,
          tenantId: r.tenantId,
          parentId: r.parentId,
          name: unmasked ? r.name : maskName(r.name),
          gradeLevel: r.gradeLevel ?? null,
          masked: !unmasked,
        }));
      }

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "support_lookup_read",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email || "",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "support_lookup",
        resourceId: caseIdParam ?? type,
        details: {
          type,
          caseId: caseIdParam,
          resultCount: results.length,
          masked: !unmasked,
          outcome: "ok",
        },
        ipAddress: null,
        userAgent: null,
        tenantId: scopeTenant ?? null,
      });

      reply.header("cache-control", "no-store, private");
      return reply.send({ type, masked: !unmasked, results });
    },
  );

  // ── GET /api/admin-svc/support/cases/:caseId/learner-context ─────────────
  app.get(
    "/api/admin-svc/support/cases/:caseId/learner-context",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const actor = await requireCapability(req, reply, "support.read");
      if (!actor) return;

      const { caseId } = req.params as { caseId: string };
      if (!UUID_RE.test(caseId)) {
        return reply.code(400).send({ error: "invalid_case_id" });
      }

      const rawReason = req.headers["x-support-reason"];
      const reason = typeof rawReason === "string" ? rawReason.trim() : "";
      if (!reason || reason.length < 3) {
        return reply.code(400).send({
          error: "support_reason_required",
          code: "support_reason_required",
        });
      }

      const [ticket] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, caseId))
        .limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found" });
      }
      if (isTerminalSupportStatus(ticket.status)) {
        return reply.code(409).send({
          error: "case_not_open",
          code: "case_not_open",
        });
      }

      const isCare = actor.role === "CUSTOMER_CARE";
      // S8 + O4: a case with no requester account (`!ticket.userId`) returns NO learners.
      // L4: when `ticket.userId` is present and `ticket.tenantId` is set, also constrain
      // `learners.tenantId = ticket.tenantId`.
      const learnerConds = [];
      if (ticket.userId) {
        learnerConds.push(eq(learners.parentId, ticket.userId));
        if (ticket.tenantId) learnerConds.push(eq(learners.tenantId, ticket.tenantId));
      }

      const learnerRows = learnerConds.length
        ? await db
            .select({
              id: learners.id,
              tenantId: learners.tenantId,
              name: learners.name,
              gradeLevel: learners.gradeLevel,
            })
            .from(learners)
            .where(and(...learnerConds))
            .limit(20)
        : [];

      await audit(db, "support_case_learner_context_read", actor, ticket, {
        caseId: ticket.id,
        reason,
        learnerCount: learnerRows.length,
        masked: isCare,
        outcome: "ok",
      });

      reply.header("cache-control", "no-store, private");
      return reply.send({
        caseId: ticket.id,
        caseNumber: ticket.caseNumber ?? null,
        masked: isCare,
        learners: learnerRows.map((l: any) => ({
          id: l.id,
          tenantId: l.tenantId,
          name: isCare ? maskName(l.name) : l.name,
          gradeLevel: l.gradeLevel ?? null,
        })),
      });
    },
  );

  // ── POST /api/admin-svc/support/cases/:caseId/support-view/request ───────
  app.post(
    "/api/admin-svc/support/cases/:caseId/support-view/request",
    {
      schema: { tags: ["support"], security: [{ bearerAuth: [] }] },
      preHandler: requirePlatformCapabilityPolicy,
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const actor = await requireCapability(req, reply, "impersonation.start");
      if (!actor) return;

      // Belt-and-suspenders Choice 7 enforcement: CUSTOMER_CARE never starts Support View.
      if (actor.role === "CUSTOMER_CARE") {
        return reply.code(403).send({
          error: "support_view_forbidden",
          code: "support_view_forbidden",
        });
      }

      // F3: use the registered step-up scope `user:impersonate` (not unregistered `impersonation:start`).
      const stepUpToken = req.headers["x-step-up-token"];
      if (!stepUpToken || !(await verifyStepUpViaIdentity(req, "user:impersonate"))) {
        return reply.code(401).send({
          error: "step_up_required",
          code: "step_up_required",
          scope: "user:impersonate",
        });
      }

      const { caseId } = req.params as { caseId: string };
      if (!UUID_RE.test(caseId)) {
        return reply.code(400).send({ error: "invalid_case_id" });
      }

      const body = (req.body as {
        subjectUserId?: string;
        reason?: string;
        scopeSummary?: string;
        durationMinutes?: number;
      } | undefined) ?? {};

      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!reason || reason.length < 3) {
        return reply.code(400).send({ error: "reason_required" });
      }

      const [ticket] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, caseId))
        .limit(1);
      if (!ticket || !canAccessTicket(actor, ticket.tenantId ?? null)) {
        return reply.code(404).send({ error: "ticket_not_found" });
      }
      if (isTerminalSupportStatus(ticket.status)) {
        return reply.code(409).send({
          error: "case_closed",
          code: "case_closed",
        });
      }

      const subjectUserId =
        typeof body.subjectUserId === "string" && UUID_RE.test(body.subjectUserId)
          ? body.subjectUserId
          : ticket.userId;
      if (!subjectUserId) {
        return reply.code(422).send({ error: "subject_user_required" });
      }

      const [subjectUser] = await db
        .select({ id: users.id, role: users.role, tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, subjectUserId))
        .limit(1);
      if (!subjectUser) {
        return reply.code(404).send({ error: "subject_user_not_found" });
      }
      if (isPlatformRole(subjectUser.role)) {
        return reply.code(403).send({
          error: "cannot_target_platform_staff",
          code: "cannot_target_platform_staff",
        });
      }
      if (ticket.tenantId && subjectUser.tenantId && ticket.tenantId !== subjectUser.tenantId) {
        return reply.code(403).send({
          error: "cross_tenant_target",
          code: "cross_tenant_target",
        });
      }

      const requestedMins =
        typeof body.durationMinutes === "number" && Number.isFinite(body.durationMinutes)
          ? body.durationMinutes
          : 30;
      const boundedMins = Math.min(Math.max(Math.round(requestedMins), 5), 30);
      const expiresAt = new Date(Date.now() + boundedMins * 60_000);
      const scopeSummary =
        typeof body.scopeSummary === "string" && body.scopeSummary.trim()
          ? body.scopeSummary.trim().slice(0, 240)
          : "read_only_support_view";

      const created = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .insert(supportConsentRequests)
          .values({
            caseId: ticket.id,
            tenantId: ticket.tenantId ?? subjectUser.tenantId ?? null,
            subjectUserId: subjectUser.id,
            requestedBy: actor.sub,
            requestedByRole: actor.role,
            reason,
            scopeSummary,
            status: "pending",
            expiresAt,
          })
          .returning();

        await timelineEvent(
          tx,
          ticket.id,
          actor,
          `Requested read-only Support View consent (expires ${expiresAt.toISOString()}): ${reason}`,
        );
        await audit(tx, "support_view_requested", actor, ticket, {
          consentRequestId: row.id,
          caseId: ticket.id,
          subjectUserId: subjectUser.id,
          reason,
          durationMinutes: boundedMins,
          expiresAt: expiresAt.toISOString(),
          outcome: "ok",
        });
        return row;
      });

      reply.header("cache-control", "no-store, private");
      return reply.code(201).send({
        consentRequest: {
          id: created.id,
          caseId: created.caseId,
          tenantId: created.tenantId ?? null,
          subjectUserId: created.subjectUserId,
          status: created.status,
          reason: created.reason,
          scopeSummary: created.scopeSummary,
          expiresAt: created.expiresAt?.toISOString?.() ?? created.expiresAt,
          createdAt: created.createdAt?.toISOString?.() ?? created.createdAt,
        },
      });
    },
  );
}
