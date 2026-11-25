/**
 * Content-studio + platform-settings glue for the web admin console.
 *
 * Backs six web data-layer calls that previously returned in-memory stubs:
 *
 *   POST /api/admin-svc/standards                    addStandard
 *   POST /api/admin-svc/settings/admin-mfa-required  setAdminMfaRequired
 *   POST /api/admin-svc/settings/audit-logging       setAuditLogging
 *   POST /api/admin-svc/settings/scheduled-exports   setScheduledExports
 *   POST /api/admin-svc/invites                       inviteRole
 *   POST /api/admin-svc/lessons/:lessonId/steps       addActivityStep
 *   GET  /api/admin-svc/services                       listServices
 *
 * REUSES EXISTING tables only (no schema changes):
 *   - web_standards / web_standards_frameworks  (curriculum standards, JSONB)
 *   - web_tenant_settings                        (per-tenant settings JSONB)
 *   - web_lesson_objective_templates             (web content-authoring, JSONB)
 *   - email_outbox                               (transactional invite email)
 *   - admin_audit_log                            (hash-chained audit trail)
 *
 * Auth/claims/db pattern matches the existing admin-svc routes: a Bearer JWT is
 * verified with @aivo/security and authorized per route through the canonical
 * platform capability policy, and `db`
 * is the drizzle handle passed in from buildApp(). Writes are recorded via the
 * shared logAuditEvent() helper (audit.ts) which hash-chains into
 * admin_audit_log.
 */
import type { FastifyInstance } from "fastify";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import {
  webStandards,
  webStandardsFrameworks,
  webTenantSettings,
  webLessonObjectiveTemplates,
  emailOutbox,
} from "@aivo/db";
import { logAuditEvent } from "./audit.js";
import { requireCapability } from "../lib/auth.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

// ---------------------------------------------------------------------------
// Auth — canonical platform capabilities, assigned PER ROUTE below (this
// legacy console mixes domains: platform settings, security toggles,
// compliance export scheduling, operator invites, content authoring).
// ---------------------------------------------------------------------------
type AdminActor = {
  sub: string;
  role: string;
  email?: string;
  tenantId?: string | null;
  impersonatedBy?: string | null;
};


// tenantId on email_outbox is a UUID column; only set it when the claim is one.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const asUuid = (v: unknown): string | null =>
  typeof v === "string" && UUID_RE.test(v) ? v : null;

// web_tenant_settings is keyed by a TEXT tenant_id; fall back to a platform
// sentinel when the admin token carries no tenant (platform-global settings).
const PLATFORM_TENANT = "__platform__";
const settingsKey = (actor: AdminActor): string => actor.tenantId || PLATFORM_TENANT;

/**
 * Merge a single key into the web_tenant_settings JSONB blob for a tenant,
 * upserting the row. Returns the merged settings object.
 */
async function mergeTenantSetting(
  db: any,
  tenantId: string,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const [existing] = await db
    .select()
    .from(webTenantSettings)
    .where(eq(webTenantSettings.tenantId, tenantId))
    .limit(1);

  const prev = (existing?.data as Record<string, unknown> | undefined) ?? {};
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };

  if (existing) {
    await db
      .update(webTenantSettings)
      .set({ data: next })
      .where(eq(webTenantSettings.tenantId, tenantId));
  } else {
    await db.insert(webTenantSettings).values({ tenantId, data: next });
  }
  return next;
}

function adminSettingsFrom(data: Record<string, unknown> | undefined) {
  return {
    adminMfaRequired: data?.adminMfaRequired !== false,
    auditLogging: data?.auditLogging !== false,
    scheduledExports: data?.scheduledExports === true,
  };
}

// ---------------------------------------------------------------------------
// Static platform service-status catalog (listServices). No live ops source is
// wired into admin-svc today, so this returns a sensible static list shaped for
// the web AdminService[] consumer: { name, detail, status, tone }.
// ---------------------------------------------------------------------------
const PLATFORM_SERVICES: ReadonlyArray<{
  name: string;
  detail: string;
  status: string;
  tone: "ok" | "warn" | "down";
}> = [
  { name: "API gateway", detail: "us-east, us-west", status: "Operational", tone: "ok" },
  { name: "Tutoring service", detail: "tutor-svc", status: "Operational", tone: "ok" },
  { name: "AI synthesis", detail: "ai-svc", status: "Operational", tone: "ok" },
  { name: "Assessment service", detail: "assessment-svc", status: "Operational", tone: "ok" },
  { name: "Roster sync (Clever)", detail: "rostering", status: "Operational", tone: "ok" },
  { name: "Email delivery", detail: "transactional", status: "Operational", tone: "ok" },
];

export function registerContentPlatformRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/admin-svc/settings/platform",
    { schema: { tags: ["settings"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "platform.read");
      if (!actor) return;

      const tenantId = settingsKey(actor);
      const [existing] = await db
        .select()
        .from(webTenantSettings)
        .where(eq(webTenantSettings.tenantId, tenantId))
        .limit(1);

      return adminSettingsFrom(existing?.data as Record<string, unknown> | undefined);
    },
  );

  // ── 1) addStandard ──────────────────────────────────────────────────────
  // POST /api/admin-svc/standards  { code, frameworkId?, title?, gradeBand? }
  app.post<{
    Body: { code?: string; frameworkId?: string; title?: string; gradeBand?: string };
  }>(
    "/api/admin-svc/standards",
    {
      schema: {
        tags: ["content"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["code"],
          properties: {
            code: { type: "string" },
            frameworkId: { type: "string" },
            title: { type: "string" },
            gradeBand: { type: "string" },
          },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;

      const code = (req.body?.code ?? "").trim();
      if (!code) return reply.status(400).send({ error: "code is required" });

      // Validate the framework if one was supplied (web_standards_frameworks).
      const frameworkId = req.body?.frameworkId?.trim() || null;
      if (frameworkId) {
        const [fw] = await db
          .select({ id: webStandardsFrameworks.id })
          .from(webStandardsFrameworks)
          .where(eq(webStandardsFrameworks.id, frameworkId))
          .limit(1);
        if (!fw) return reply.status(404).send({ error: "framework_not_found" });
      }

      const id = crypto.randomUUID();
      const data = {
        code,
        frameworkId,
        title: req.body?.title?.trim() || code,
        gradeBand: req.body?.gradeBand?.trim() || null,
        createdAt: new Date().toISOString(),
        createdBy: actor.sub,
      };
      await db.insert(webStandards).values({ id, data });

      void logAuditEvent(db, {
        action: "standard_added",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "web_standard",
        resourceId: id,
        details: { code, frameworkId },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return reply.status(201).send({ added: true, code });
    },
  );

  // ── 2) setAuditLogging ──────────────────────────────────────────────────
  // POST /api/admin-svc/settings/audit-logging  { enabled }
  app.post<{ Body: { enabled?: boolean } }>(
    "/api/admin-svc/settings/audit-logging",
    {
      schema: {
        tags: ["settings"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["enabled"],
          properties: { enabled: { type: "boolean" } },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "security.manage");
      if (!actor) return;

      const enabled = Boolean(req.body?.enabled);
      const tenantId = settingsKey(actor);
      await mergeTenantSetting(db, tenantId, { auditLogging: enabled });

      void logAuditEvent(db, {
        action: "audit_logging_setting_updated",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "tenant_settings",
        resourceId: tenantId,
        details: { auditLogging: enabled },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return { enabled };
    },
  );

  app.post<{ Body: { enabled?: boolean } }>(
    "/api/admin-svc/settings/admin-mfa-required",
    {
      schema: {
        tags: ["settings"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["enabled"],
          properties: { enabled: { type: "boolean" } },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "security.manage");
      if (!actor) return;

      const enabled = Boolean(req.body?.enabled);
      const tenantId = settingsKey(actor);
      await mergeTenantSetting(db, tenantId, { adminMfaRequired: enabled });

      void logAuditEvent(db, {
        action: "admin_mfa_required_setting_updated",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "tenant_settings",
        resourceId: tenantId,
        details: { adminMfaRequired: enabled },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return { enabled };
    },
  );

  // ── 3) setScheduledExports ──────────────────────────────────────────────
  // POST /api/admin-svc/settings/scheduled-exports  { enabled }
  app.post<{ Body: { enabled?: boolean } }>(
    "/api/admin-svc/settings/scheduled-exports",
    {
      schema: {
        tags: ["settings"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["enabled"],
          properties: { enabled: { type: "boolean" } },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "compliance.manage");
      if (!actor) return;

      const enabled = Boolean(req.body?.enabled);
      const tenantId = settingsKey(actor);
      await mergeTenantSetting(db, tenantId, { scheduledExports: enabled });

      void logAuditEvent(db, {
        action: "scheduled_exports_setting_updated",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "tenant_settings",
        resourceId: tenantId,
        details: { scheduledExports: enabled },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return { enabled };
    },
  );

  // ── 4) inviteRole ───────────────────────────────────────────────────────
  // POST /api/admin-svc/invites  { role, email? }
  // When an email is supplied we enqueue a real invite email on email_outbox;
  // either way the invite intent is hash-chained into admin_audit_log.
  app.post<{ Body: { role?: string; email?: string } }>(
    "/api/admin-svc/invites",
    {
      schema: {
        tags: ["settings"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["role"],
          properties: { role: { type: "string" }, email: { type: "string" } },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "users.manage");
      if (!actor) return;

      const role = (req.body?.role ?? "").trim();
      if (!role) return reply.status(400).send({ error: "role is required" });
      const email = req.body?.email?.trim() || null;

      let emailId: string | null = null;
      if (email) {
        emailId = crypto.randomUUID();
        await db.insert(emailOutbox).values({
          id: emailId,
          sendKind: "raw",
          toEmail: email,
          subject: "You have been invited to AIVO",
          textBody: `You have been invited to join AIVO with the ${role} role.`,
          tag: "role-invite",
          metadata: { kind: "role_invite", role, invitedBy: actor.sub },
          status: "pending",
          tenantId: asUuid(actor.tenantId),
        });
      }

      void logAuditEvent(db, {
        action: "role_invite_sent",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "role_invite",
        resourceId: emailId ?? role,
        details: { role, email },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return reply.status(201).send({ sent: true, role });
    },
  );

  // ── 5) addActivityStep ──────────────────────────────────────────────────
  // POST /api/admin-svc/lessons/:lessonId/steps
  // Persists one content-authoring activity step keyed off the lesson into
  // web_lesson_objective_templates (web content-authoring JSONB table) and
  // returns its id. The web layer renders the step row from this id.
  app.post<{ Params: { lessonId: string }; Body: { kind?: string; text?: string } }>(
    "/api/admin-svc/lessons/:lessonId/steps",
    {
      schema: {
        tags: ["content"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["lessonId"],
          properties: { lessonId: { type: "string" } },
        },
        body: {
          type: "object",
          properties: { kind: { type: "string" }, text: { type: "string" } },
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;

      const lessonId = req.params.lessonId;
      if (!lessonId) return reply.status(400).send({ error: "lessonId is required" });

      // Order the new step after any existing steps for this lesson.
      const siblings = await db
        .select({ id: webLessonObjectiveTemplates.id })
        .from(webLessonObjectiveTemplates);
      const n =
        siblings.filter(
          (r: any) => (r?.data?.lessonId ?? null) === lessonId,
        ).length + 1;

      const id = crypto.randomUUID();
      const data = {
        kind: "activity_step",
        lessonId,
        stepKind: req.body?.kind ?? null,
        text: req.body?.text ?? null,
        n,
        createdAt: new Date().toISOString(),
        createdBy: actor.sub,
      };
      await db.insert(webLessonObjectiveTemplates).values({ id, data });

      void logAuditEvent(db, {
        action: "activity_step_added",
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "lesson_activity_step",
        resourceId: id,
        details: { lessonId, n },
        tenantId: asUuid(actor.tenantId) ?? undefined,
      }).catch(() => {});

      return reply.status(201).send({ id });
    },
  );

  // ── 6) listServices ─────────────────────────────────────────────────────
  // GET /api/admin-svc/services  → AdminService[] { name, detail, status, tone }
  app.get(
    "/api/admin-svc/services",
    { schema: { tags: ["platform"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "platform.read");
      if (!actor) return;
      return PLATFORM_SERVICES;
    },
  );
}
