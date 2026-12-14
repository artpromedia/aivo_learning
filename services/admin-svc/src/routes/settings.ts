/**
 * Platform settings: email delivery + webhooks.
 *
 * Reads the real Postgres tables (@aivo/db): `email_outbox` (transactional
 * email delivery) and `webhooks` / `webhook_deliveries`. Replaces the in-memory
 * placeholders the legacy web-v2 admin used. Secrets and message bodies are
 * never returned — only delivery metadata.
 *
 *   GET   /api/admin-svc/settings/emails?status=|tab=&cursor= — counts + one grid page
 *   POST  /api/admin-svc/settings/emails/:id/retry   — requeue a failed email
 *   GET   /api/admin-svc/settings/webhooks           — endpoints + recent deliveries
 *   PATCH /api/admin-svc/settings/webhooks/:id        — toggle active
 *
 * Platform admin only. Writes are hash-chained into admin_audit_log.
 */
import { randomBytes } from "node:crypto";
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  emailOutbox,
  webhooks,
  webhookDeliveries,
  adminAuditLog,
  appendAudit,
  OperationConflictError,
  operationDisplayNames,
  runAdminOperation,
} from "@aivo/db";
import {
  toOperationReceiptWire,
  type AdminOperationSummary,
  type OperationReceipt,
} from "@aivo/admin-contracts";
import { decidePlatformCapability } from "@aivo/security";
import { requireCapability } from "../lib/auth.js";
import {
  ADMIN_SVC_SOURCE,
  idempotencyKeyFrom,
  operationActors,
  platformReceiptPath,
  sendConflict,
  sendTemporarilyUnavailable,
  withReplayFlag,
} from "../lib/operations.js";
import { keysetEnvelope } from "./platform.js";
import { rowsOf, sendInvalid, sendUnavailable } from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const TEMPLATE_ALIAS_RE = /^[A-Za-z0-9_.:-]{1,100}$/;

/** `template` query: undefined (no filter), "none" (raw sends), an alias, or null (malformed → 422). */
function parseTemplateFilter(raw: string | undefined): string | undefined | null {
  if (raw === undefined || raw === "") return undefined;
  return TEMPLATE_ALIAS_RE.test(raw) ? raw : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL_STATUSES = new Set([
  "pending",
  "sending",
  "sent",
  "failed",
  "dead_letter",
  "bounced",
  "complained",
  "superseded",
]);

/** Email grid tab label → outbox statuses (exported for tests). */
export function emailTabStatuses(tab: unknown): string[] | null {
  switch (tab) {
    case "Sent":
      return ["sent"];
    case "Pending":
      return ["pending", "sending"];
    case "Failed":
      return ["failed", "dead_letter", "bounced", "complained"];
    case "Dead letter":
      return ["dead_letter"];
    case "Superseded":
      return ["superseded"];
    default:
      return null;
  }
}


const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const iso = (v: any): string | null => v?.toISOString?.() ?? (v ? String(v) : null);

function countsFrom(rows: Array<{ key: unknown; n: unknown }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) out[String(row.key)] = num(row.n);
  return out;
}

const UNMASKED_OUTBOX_ROLES = new Set([
  "PLATFORM_ADMIN",
  "SUPER_ADMIN",
  "SUPPORT",
  "SUPPORT_AGENT",
]);

/** D18 T2 (MK-2): only super and support roles may read unmasked outbox PII. */
export function canReadUnmaskedOutbox(role: string | null | undefined): boolean {
  return UNMASKED_OUTBOX_ROLES.has(String(role ?? "").trim().toUpperCase());
}

/** Mask an email address on the server so neither local-part nor family domain leaks. */
export function maskOutboxEmail(email: string | null | undefined): string {
  if (!email) return "***";
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local[0]}***@***${tld}`;
}

function mapEmail(r: any, unmasked: boolean) {
  return {
    id: r.id,
    toEmail: unmasked ? r.toEmail : maskOutboxEmail(r.toEmail),
    subject: unmasked ? (r.subject ?? null) : (r.subject != null ? "[redacted]" : null),
    sendKind: r.sendKind,
    templateAlias: r.templateAlias ?? null,
    tag: r.tag ?? null,
    status: r.status,
    attempt: num(r.attempt),
    maxAttempts: num(r.maxAttempts),
    lastError: unmasked ? (r.lastError ?? null) : (r.lastError != null ? "[redacted]" : null),
    providerMessageId: r.providerMessageId ?? null,
    tenantId: r.tenantId ?? null,
    createdAt: iso(r.createdAt),
    sentAt: iso(r.sentAt),
    failedAt: iso(r.failedAt),
    nextRetryAt: iso(r.nextRetryAt),
    // Manual-retry lineage (additive): the row this attempt replaced, and
    // the attempt that replaced this row.
    retryOf: r.retryOf ?? null,
    supersededBy: r.supersededBy ?? null,
  };
}

/** Accept `events` as an array or a comma/space-separated string; never empty. */
function normalizeEvents(input: unknown): string[] {
  const parts = Array.isArray(input)
    ? input.map((s) => String(s))
    : typeof input === "string"
      ? input.split(/[\s,]+/)
      : [];
  return Array.from(new Set(parts.map((s) => s.trim()).filter(Boolean)));
}

function mapWebhook(r: any) {
  return {
    id: r.id,
    url: r.url,
    events: Array.isArray(r.events) ? r.events.map(String) : [],
    active: Boolean(r.active),
    tenantId: r.tenantId ?? null,
    lastDeliveryAt: iso(r.lastDeliveryAt),
    lastDeliveryStatus: r.lastDeliveryStatus ?? null,
    createdAt: iso(r.createdAt),
  };
}

async function audit(db: any, action: string, actor: any, resource: any, details: Record<string, any>) {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    action,
    actorId: actor.impersonatedBy || actor.sub,
    actorEmail: actor.email || "",
    actorRole: actor.role,
    onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
    resourceType: action.startsWith("webhook") ? "webhook" : "email_outbox",
    resourceId: resource.id,
    details,
    ipAddress: null,
    userAgent: null,
    tenantId: actor.tenantId ?? null,
  });
}

export function registerSettingsRoutes(app: FastifyInstance, db: any): void {
  // ── Emails ─────────────────────────────────────────────────────────────
  app.get<{ Querystring: Record<string, string | undefined> }>(
    "/api/admin-svc/settings/emails",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "platform.read");
      if (!actor) return;
      const unmasked = canReadUnmaskedOutbox((actor as any).role);
      const q = req.query ?? {};
      const statuses = q.status && EMAIL_STATUSES.has(q.status) ? [q.status] : emailTabStatuses(q.tab);
      // Addendum C6 (additive): `template` filter (a template alias, or
      // `none` for raw sends) and `templateAlias` as a sort key; `counts`
      // stay over the whole outbox; readAt; store failure → 503.
      const template = parseTemplateFilter(q.template);
      if (template === null) return sendInvalid(reply, "invalid_template");
      const conds: any[] = [];
      if (statuses) conds.push(inArray(emailOutbox.status, statuses));
      if (template === "none") conds.push(isNull(emailOutbox.templateAlias));
      else if (template) conds.push(eq(emailOutbox.templateAlias, template));
      const where = conds.length > 1 ? and(...conds) : conds[0];

      try {
      const countRows = await db
        .select({ key: emailOutbox.status, n: sql<number>`count(*)` })
        .from(emailOutbox)
        .groupBy(emailOutbox.status);

      // AdminDataGrid cursor envelope, newest first unless the grid asks for
      // another sort. `emails` stays for the pre-envelope stat-strip reader.
      const env = await keysetEnvelope(
        db,
        emailOutbox,
        where,
        {
          sortable: {
            createdAt: emailOutbox.createdAt,
            ...(unmasked ? { toEmail: emailOutbox.toEmail } : {}),
            status: emailOutbox.status,
            attempt: emailOutbox.attempt,
            templateAlias: emailOutbox.templateAlias,
          },
          idColumn: emailOutbox.id,
          // D18 T2 (MK-2): masked roles cannot probe recipient emails via ?q=
          searchColumn: unmasked ? emailOutbox.toEmail : emailOutbox.templateAlias,
          coalesce: { templateAlias: "" },
        },
        { ...q, sort: q.sort || "createdAt:desc" },
      );
      const rows = (env.rows as any[]).map((r) => mapEmail(r, unmasked));
      return {
        ...env,
        rows,
        emails: rows,
        counts: countsFrom(countRows),
        filters: { template: template ?? null },
        readAt: new Date().toISOString(),
      };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "email outbox grid read failed");
        return sendUnavailable(reply);
      }
    },
  );

  // Addendum C6 — daily email aggregate: one row per UTC day of
  // created_at in the window (zero-filled), counts per status, computed in
  // SQL over every outbox row in the window. `days` 1–90 (default 14),
  // optional `template` (alias or `none`). Range echoed; sourceAsOf is the
  // newest row in the window.
  app.get<{ Querystring: Record<string, string | undefined> }>(
    "/api/admin-svc/settings/emails/daily",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "platform.read"))) return;
      const q = req.query ?? {};
      let days = 14;
      if (q.days !== undefined && q.days !== "") {
        const n = Number(q.days);
        if (!Number.isInteger(n) || n < 1 || n > 90) return sendInvalid(reply, "invalid_days", { min: 1, max: 90 });
        days = n;
      }
      const template = parseTemplateFilter(q.template);
      if (template === null) return sendInvalid(reply, "invalid_template");
      const now = new Date();
      const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const from = new Date(todayUtc - (days - 1) * 86_400_000);
      const to = new Date(todayUtc + 86_400_000);
      const templateCond =
        template === "none" ? sql`AND template_alias IS NULL` : template ? sql`AND template_alias = ${template}` : sql``;
      try {
        const rows = rowsOf<{ day: string; status: string; n: number }>(
          await db.execute(sql`
            SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, status, count(*)::int AS n
            FROM email_outbox
            WHERE created_at >= ${from.toISOString()}::timestamptz AND created_at < ${to.toISOString()}::timestamptz
            ${templateCond}
            GROUP BY 1, 2
          `),
        );
        const [meta] = rowsOf<{ newest: string | null }>(
          await db.execute(sql`
            SELECT to_char(max(created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS newest
            FROM email_outbox
            WHERE created_at >= ${from.toISOString()}::timestamptz AND created_at < ${to.toISOString()}::timestamptz
            ${templateCond}
          `),
        );
        const byDay = new Map<string, Record<string, number>>();
        for (const r of rows) {
          const m = byDay.get(r.day) ?? {};
          m[r.status] = Number(r.n);
          byDay.set(r.day, m);
        }
        const series = Array.from({ length: days }, (_, i) => {
          const day = new Date(from.getTime() + i * 86_400_000).toISOString().slice(0, 10);
          const byStatus: Record<string, number> = Object.fromEntries([...EMAIL_STATUSES].map((st) => [st, 0]));
          for (const [st, n] of Object.entries(byDay.get(day) ?? {})) byStatus[st] = n;
          const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
          return {
            day,
            total,
            byStatus,
            failed: byStatus.failed + byStatus.dead_letter + byStatus.bounced + byStatus.complained,
          };
        });
        return {
          days: series,
          range: { from: from.toISOString(), to: to.toISOString(), days, bucket: "UTC day of created_at" },
          filters: { template: template ?? null },
          readAt: now.toISOString(),
          sourceAsOf: meta?.newest ?? null,
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "email daily aggregate failed");
        return sendUnavailable(reply);
      }
    },
  );

  /**
   * Manual retry (redesign addendum C2). The failed row is NOT requeued in
   * place — that erased its failure and made the retry indistinguishable
   * from the original. Instead, in ONE transaction (runAdminOperation):
   *   - the failed row becomes `superseded` (superseded_by → new row), and
   *     only if it is STILL failed — a row the drain worker picked up in
   *     the meantime is a 409, never a double send;
   *   - a NEW pending row copies the message (retry_of → old row), with
   *     the operator's optional reason/reference and the operation id;
   *   - the hash-chained audit row and the operation receipt commit with
   *     both, so an audit failure leaves the original failed row untouched.
   * `email` is the new pending attempt (the shape the console already
   * renders); `supersededEmail`, `operation` and `receipt` are additive.
   * Platform-scoped (tenant_id NULL on the receipt): the outbox row's
   * tenant is the RECIPIENT's tenant, not the operator's.
   */
  app.post<{ Params: { id: string }; Body: { reason?: unknown; reference?: unknown } | undefined }>(
    "/api/admin-svc/settings/emails/:id/retry",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "settings.manage"))) return;
      const body = (req.body ?? {}) as { reason?: unknown; reference?: unknown };
      const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : null;
      const reference =
        typeof body.reference === "string" && body.reference.trim() ? body.reference.trim() : null;
      if (body.reason !== undefined && body.reason !== null && typeof body.reason !== "string") {
        return reply.code(400).send({ error: "reason must be a string", code: "invalid_reason" });
      }
      if (reason && reason.length > 1000) {
        return reply.code(400).send({ error: "reason must be at most 1000 characters", code: "invalid_reason" });
      }
      if (body.reference !== undefined && body.reference !== null && typeof body.reference !== "string") {
        return reply.code(400).send({ error: "reference must be a string", code: "invalid_reference" });
      }
      if (reference && reference.length > 128) {
        return reply.code(400).send({ error: "reference must be at most 128 characters", code: "invalid_reference" });
      }
      if (!UUID_RE.test(req.params.id)) {
        return reply.code(404).send({ error: "email_not_found", code: "email_not_found" });
      }

      let existing: any;
      try {
        [existing] = await db
          .select()
          .from(emailOutbox)
          .where(eq(emailOutbox.id, req.params.id))
          .limit(1);
      } catch (err) {
        adminRouteLog.logger.error({ err: String(err) }, "email retry read failed");
        return sendTemporarilyUnavailable(reply);
      }
      if (!existing) return reply.code(404).send({ error: "email_not_found", code: "email_not_found" });
      if (existing.status !== "failed") {
        return reply
          .code(400)
          .send({ error: "only failed emails can be retried", code: "email_not_retryable", status: existing.status });
      }

      const { actor, impersonator } = operationActors((req as any).user);
      const names = await operationDisplayNames(db, actor, impersonator);
      const operationId = crypto.randomUUID();
      const responseOf = (
        r: { attempt: any; superseded: any },
        operation: AdminOperationSummary,
        receipt: OperationReceipt,
      ) => ({
        email: mapEmail(r.attempt, canReadUnmaskedOutbox(actor.role)),
        supersededEmail: mapEmail(r.superseded, canReadUnmaskedOutbox(actor.role)),
        operation,
        receipt: toOperationReceiptWire(receipt, {
          actorDisplayName: names.actor,
          impersonatorDisplayName: names.impersonator,
          receiptPath: operation.receiptPath,
        }),
      });

      let out;
      try {
        out = await runAdminOperation<{ attempt: any; superseded: any }>(db, {
          operationId,
          actor,
          impersonator,
          tenantId: null,
          capability: "platform.email.retry",
          resourceType: "email_outbox",
          resourceId: existing.id,
          sourceService: ADMIN_SVC_SOURCE,
          reason,
          reference,
          receiptPath: platformReceiptPath,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) || null,
          mutate: async (tx: any) => {
            const now = new Date();
            const [attempt] = await tx
              .insert(emailOutbox)
              .values({
                // The dedupe key stays on the original row (unique index);
                // the new attempt is deliberately a second send.
                dedupeKey: null,
                sendKind: existing.sendKind,
                toEmail: existing.toEmail,
                subject: existing.subject,
                htmlBody: existing.htmlBody,
                textBody: existing.textBody,
                templateAlias: existing.templateAlias,
                templateModel: existing.templateModel,
                tag: existing.tag,
                replyTo: existing.replyTo,
                // Provider metadata is copied verbatim (it carries delivery
                // policy such as expiresAt); retry lineage lives in columns,
                // never in metadata, so it is not sent to the provider.
                metadata: existing.metadata,
                maxAttempts: existing.maxAttempts,
                tenantId: existing.tenantId,
                status: "pending",
                attempt: 0,
                nextRetryAt: now,
                retryOf: existing.id,
                retryReason: reason,
                retryReference: reference,
                retryOperationId: operationId,
                retryRequestedBy: actor.id,
                createdAt: now,
                updatedAt: now,
              })
              .returning();
            // Compare-and-set: only a row that is STILL failed is superseded.
            const [superseded] = await tx
              .update(emailOutbox)
              .set({ status: "superseded", supersededBy: attempt.id, updatedAt: now })
              .where(and(eq(emailOutbox.id, existing.id), eq(emailOutbox.status, "failed")))
              .returning();
            if (!superseded) {
              throw new OperationConflictError("The email changed state before the retry committed", {
                code: "email_state_changed",
              });
            }
            return { attempt, superseded };
          },
          audit: ({ attempt }) => ({
            action: "email_retried",
            details: {
              toEmail: existing.toEmail,
              supersededEmailId: existing.id,
              newEmailId: attempt.id,
              previousAttempts: existing.attempt,
              lastError: existing.lastError ?? null,
              reason,
              reference,
            },
          }),
          receipt: ({ attempt }) => ({
            actionLabel: "Retry email",
            resourceName: existing.templateAlias ?? existing.subject ?? existing.id,
            diff: [{ field: "status", before: "failed", after: "superseded" }],
            items: [
              { id: existing.id, label: "Superseded attempt", outcome: "ok" },
              { id: attempt.id, label: "New attempt queued", outcome: "ok" },
            ],
          }),
          idempotency: {
            route: `admin.settings.email-retry:${existing.id}`,
            key: idempotencyKeyFrom(req),
            response: (r, operation, receipt) => ({ status: 200, body: responseOf(r, operation, receipt) }),
          },
        });
      } catch (err) {
        if (err instanceof OperationConflictError) return sendConflict(reply, err);
        adminRouteLog.logger.error({ err: String(err) }, "email retry failed");
        return sendTemporarilyUnavailable(reply, { persisted: false });
      }
      if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
      return responseOf(out.result, out.operation, out.receipt);
    },
  );

  // ── Webhooks ───────────────────────────────────────────────────────────
  app.get(
    "/api/admin-svc/settings/webhooks",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "platform.read");
      if (!actor) return;
      let hooks: any[];
      let deliveries: any[];
      try {
        hooks = await db.select().from(webhooks).orderBy(desc(webhooks.createdAt)).limit(200);
        deliveries = await db
          .select({
            id: webhookDeliveries.id,
            webhookId: webhookDeliveries.webhookId,
            event: webhookDeliveries.event,
            responseStatus: webhookDeliveries.responseStatus,
            deliveredAt: webhookDeliveries.deliveredAt,
          })
          .from(webhookDeliveries)
          .orderBy(desc(webhookDeliveries.deliveredAt))
          .limit(100);
      } catch (err) {
        // Addendum C4: a failed read is 503, never `webhooks: []`.
        adminRouteLog.logger.error({ err: String(err) }, "settings/webhooks read failed");
        return sendTemporarilyUnavailable(reply, { source: "webhooks" });
      }
      return {
        readAt: new Date().toISOString(),
        capabilities: {
          manageWebhooks: decidePlatformCapability(actor, "settings.manage").allowed,
        },
        webhooks: hooks.map(mapWebhook),
        deliveries: deliveries.map((d: any) => ({
          id: d.id,
          webhookId: d.webhookId,
          event: d.event,
          responseStatus: d.responseStatus ?? null,
          deliveredAt: iso(d.deliveredAt),
        })),
      };
    },
  );

  // Create a webhook endpoint. Generates a signing secret returned ONCE (the
  // list route never exposes it). Platform-admin only + hash-chained audit.
  app.post<{ Body: { url?: string; events?: string | string[] } }>(
    "/api/admin-svc/settings/webhooks",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "settings.manage"))) return;
      const url = String(req.body?.url ?? "").trim();
      if (!/^https:\/\/.+/i.test(url)) {
        return reply
          .code(400)
          .send({ error: "invalid_url", detail: "A valid https:// URL is required." });
      }
      const events = normalizeEvents(req.body?.events);
      if (events.length === 0) {
        return reply
          .code(400)
          .send({ error: "events_required", detail: "Provide at least one event (e.g. audit.* )." });
      }
      const secret = `whsec_${randomBytes(24).toString("hex")}`;
      const actor = (req as any).user;
      const [created] = await db
        .insert(webhooks)
        .values({
          url,
          events,
          secret,
          active: true,
          // createdBy/tenantId reference users/tenants; a platform operator may
          // not be a row in either, so keep the FK null rather than risk a
          // constraint violation.
          createdBy: null,
          tenantId: null,
        })
        .returning();
      await audit(db, "webhook_created", actor, created, { url, events });
      // Return the signing secret exactly once so the operator can configure
      // signature verification on their endpoint; it is never returned again.
      return reply.code(201).send({ webhook: mapWebhook(created), secret });
    },
  );

  app.patch<{ Params: { id: string }; Body: { active?: boolean } }>(
    "/api/admin-svc/settings/webhooks/:id",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "settings.manage"))) return;
      const active = Boolean(req.body?.active);
      const [updated] = await db
        .update(webhooks)
        .set({ active })
        .where(eq(webhooks.id, req.params.id))
        .returning();
      if (!updated) return reply.code(404).send({ error: "webhook_not_found" });
      await audit(db, "webhook_updated", (req as any).user, updated, { active });
      return { webhook: mapWebhook(updated) };
    },
  );
}
