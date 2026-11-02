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
import { emailOutbox, webhooks, webhookDeliveries, adminAuditLog, appendAudit } from "@aivo/db";
import { requireCapability } from "../lib/auth.js";
import { keysetEnvelope } from "./platform.js";
import { rowsOf, sendInvalid, sendUnavailable } from "../lib/console-reads.js";

const TEMPLATE_ALIAS_RE = /^[A-Za-z0-9_.:-]{1,100}$/;

/** `template` query: undefined (no filter), "none" (raw sends), an alias, or null (malformed → 422). */
function parseTemplateFilter(raw: string | undefined): string | undefined | null {
  if (raw === undefined || raw === "") return undefined;
  return TEMPLATE_ALIAS_RE.test(raw) ? raw : null;
}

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

function mapEmail(r: any) {
  return {
    id: r.id,
    toEmail: r.toEmail,
    subject: r.subject ?? null,
    sendKind: r.sendKind,
    templateAlias: r.templateAlias ?? null,
    tag: r.tag ?? null,
    status: r.status,
    attempt: num(r.attempt),
    maxAttempts: num(r.maxAttempts),
    lastError: r.lastError ?? null,
    providerMessageId: r.providerMessageId ?? null,
    tenantId: r.tenantId ?? null,
    createdAt: iso(r.createdAt),
    sentAt: iso(r.sentAt),
    failedAt: iso(r.failedAt),
    nextRetryAt: iso(r.nextRetryAt),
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
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "platform.read"))) return;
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
            toEmail: emailOutbox.toEmail,
            status: emailOutbox.status,
            attempt: emailOutbox.attempt,
            templateAlias: emailOutbox.templateAlias,
          },
          idColumn: emailOutbox.id,
          searchColumn: emailOutbox.toEmail,
          coalesce: { templateAlias: "" },
        },
        { ...q, sort: q.sort || "createdAt:desc" },
      );
      const rows = (env.rows as any[]).map(mapEmail);
      return {
        ...env,
        rows,
        emails: rows,
        counts: countsFrom(countRows),
        filters: { template: template ?? null },
        readAt: new Date().toISOString(),
      };
      } catch (err) {
        req.log?.error({ err: (err as Error)?.message }, "email outbox grid read failed");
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
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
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
        req.log?.error({ err: (err as Error)?.message }, "email daily aggregate failed");
        return sendUnavailable(reply);
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/admin-svc/settings/emails/:id/retry",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "settings.manage"))) return;
      const [existing] = await db
        .select()
        .from(emailOutbox)
        .where(eq(emailOutbox.id, req.params.id))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "email_not_found" });
      if (existing.status !== "failed") {
        return reply.code(400).send({ error: "only failed emails can be retried" });
      }
      const [updated] = await db
        .update(emailOutbox)
        .set({ status: "pending", nextRetryAt: new Date(), lastError: null, updatedAt: new Date() })
        .where(eq(emailOutbox.id, req.params.id))
        .returning();
      await audit(db, "email_retried", (req as any).user, updated, { toEmail: updated.toEmail });
      return { email: mapEmail(updated) };
    },
  );

  // ── Webhooks ───────────────────────────────────────────────────────────
  app.get(
    "/api/admin-svc/settings/webhooks",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "platform.read"))) return;
      const hooks = await db.select().from(webhooks).orderBy(desc(webhooks.createdAt)).limit(200);
      const deliveries = await db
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
      return {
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
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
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
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] } },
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
