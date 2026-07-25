/**
 * Sprint 6: SCIM bearer token administration (per-tenant).
 *
 * Used by the district SSO settings page to issue, list, and revoke the
 * tokens that IdPs use to call /scim/v2/*.
 *
 * Auth: caller must be DISTRICT_ADMIN (for the same tenantId) or
 * PLATFORM_ADMIN. Tokens are stored sha256-hashed; the plaintext is
 * shown exactly once at creation.
 */

import { FastifyInstance } from "fastify";
import crypto from "crypto";
import { eq, and, desc, isNull, lt, sql, count } from "drizzle-orm";
import { scimTokens, scimUnmappedGroups, adminAuditLog, appendAudit } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { encodeCursor, decodeCursor } from "./audit.js";
import {
  getAdminSvcScimTokensSchema,
  adminSvcScimTokensSchema,
  adminSvcScimTokensByIdRotateSchema,
  adminSvcScimTokensByIdRevokeSchema,
  getAdminSvcScimUnmappedGroupsSchema,
  adminSvcScimUnmappedGroupsByIdResolveSchema,
  getAdminSvcScimActivitySchema,
  getAdminSvcScimActivityRowsSchema,
} from "./schemas.js";

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

// ── Token lifecycle (admin design doc 09; packet A8) ──────────────────────
const DAY_MS = 24 * 60 * 60 * 1000;
const SCIM_SCOPES = new Set(["users", "groups", "both"]);
export const SCIM_EXPIRY_DEFAULT_DAYS = 90;
export const SCIM_EXPIRY_MAX_DAYS = 365;
export const SCIM_ROTATE_OVERLAP_DEFAULT_DAYS = 7;
export const SCIM_ROTATE_OVERLAP_MAX_DAYS = 30;

/** Display identity alongside prefix — never reversible to the secret. */
export function fingerprintOf(plain: string): string {
  return `sha256:${crypto.createHash("sha256").update(plain).digest("hex").slice(0, 16)}`;
}

/** Server-derived status: revocation wins over expiry; expiry over active. */
export function deriveTokenStatus(
  row: { revokedAt: Date | null; expiresAt: Date | null },
  now: Date = new Date(),
): "active" | "revoked" | "expired" {
  if (row.revokedAt) return "revoked";
  if (row.expiresAt && new Date(row.expiresAt).getTime() < now.getTime()) return "expired";
  return "active";
}

/** Audit action → sync-activity kind (packet A8 activity table). */
export function scimActivityKind(action: string): "provision" | "update" | "suspend" {
  if (action === "SCIM_USER_CREATED") return "provision";
  if (action.endsWith("_DEACTIVATED")) return "suspend";
  // REPLACED / PATCHED / group actions / token lifecycle → update.
  return "update";
}

/** Subject line from audit details — best identifying field, never invented. */
export function scimActivitySubject(details: unknown): string {
  const d = (details ?? {}) as Record<string, unknown>;
  for (const key of ["email", "displayName", "prefix"]) {
    if (typeof d[key] === "string" && d[key]) return d[key] as string;
  }
  return "—";
}

const SCIM_TOKEN_PLAINTEXT_WARNING =
  "This token will only be shown once. Store it in your IdP immediately.";

function newTokenSecret(): { plain: string; tokenHash: string; prefix: string } {
  const plain = `aivo-scim_${crypto.randomBytes(32).toString("base64url")}`;
  return {
    plain,
    tokenHash: crypto.createHash("sha256").update(plain).digest("hex"),
    prefix: plain.slice(0, 16),
  };
}

async function requireTenantAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer "))
    return reply.status(401).send({ error: "Missing authorization" });
  try {
    const payload = await verifyJWT<any>(auth.slice(7));
    if (payload.role !== "PLATFORM_ADMIN" && payload.role !== "DISTRICT_ADMIN") {
      return reply.status(403).send({ error: "District or platform admin required" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

function ensureTenantScope(req: any, tenantId: string): boolean {
  return req.user.role === "PLATFORM_ADMIN" || req.user.tenantId === tenantId;
}

export function registerScimTokenRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/admin-svc/scim-tokens",
    { schema: getAdminSvcScimTokensSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const tenantId =
        req.user.role === "PLATFORM_ADMIN"
          ? (req.query?.tenantId as string) || req.user.tenantId
          : req.user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId required" });

      // Lazy rotation sweep: a rotation leaves the old token alive for the
      // overlap window (scheduled_revoke_at); the next list read closes any
      // lapsed windows so no cron is required for the pair to converge.
      const lapsed = await db
        .select()
        .from(scimTokens)
        .where(
          and(
            eq(scimTokens.tenantId, tenantId),
            isNull(scimTokens.revokedAt),
            lt(scimTokens.scheduledRevokeAt, new Date()),
          ),
        );
      for (const old of lapsed) {
        await db.update(scimTokens).set({ revokedAt: new Date() }).where(eq(scimTokens.id, old.id));
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          action: "SCIM_TOKEN_ROTATION_COMPLETED",
          actorId: req.user.impersonatedBy || req.user.sub,
          actorEmail: req.user.email || "",
          actorRole: req.user.role,
          onBehalfOfId: req.user.impersonatedBy ? req.user.sub : null,
          resourceType: "scim_token",
          resourceId: old.id,
          details: { name: old.name, supersededBy: old.supersededBy },
          ipAddress: clientIp(req),
          userAgent: (req.headers["user-agent"] as string) || null,
          tenantId,
        });
      }

      const rows = await db
        .select({
          id: scimTokens.id,
          name: scimTokens.name,
          prefix: scimTokens.prefix,
          scope: scimTokens.scope,
          fingerprint: scimTokens.fingerprint,
          createdAt: scimTokens.createdAt,
          expiresAt: scimTokens.expiresAt,
          lastUsedAt: scimTokens.lastUsedAt,
          lastSourceIp: scimTokens.lastSourceIp,
          revokedAt: scimTokens.revokedAt,
        })
        .from(scimTokens)
        .where(eq(scimTokens.tenantId, tenantId))
        .orderBy(desc(scimTokens.createdAt));
      return { tokens: rows.map((r: any) => ({ ...r, status: deriveTokenStatus(r) })) };
    },
  );

  app.post(
    "/api/admin-svc/scim-tokens",
    { schema: adminSvcScimTokensSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const { name, tenantId: bodyTenant, scope: bodyScope, expiryDays: bodyExpiry } = (req.body ||
        {}) as {
        name?: string;
        tenantId?: string;
        scope?: string;
        expiryDays?: number;
      };
      if (!name) return reply.status(400).send({ error: "name required" });
      if (bodyScope !== undefined && !SCIM_SCOPES.has(bodyScope)) {
        return reply.status(400).send({ error: "scope must be users|groups|both" });
      }
      if (
        bodyExpiry !== undefined &&
        (!Number.isInteger(bodyExpiry) || bodyExpiry < 1 || bodyExpiry > SCIM_EXPIRY_MAX_DAYS)
      ) {
        return reply
          .status(400)
          .send({ error: `expiryDays must be an integer 1..${SCIM_EXPIRY_MAX_DAYS}` });
      }
      const tenantId = bodyTenant || req.user.tenantId;
      if (!ensureTenantScope(req, tenantId)) {
        return reply.status(403).send({ error: "Cannot issue token for another tenant" });
      }

      const scope = bodyScope ?? "both";
      const expiryDays = bodyExpiry ?? SCIM_EXPIRY_DEFAULT_DAYS;
      const { plain, tokenHash, prefix } = newTokenSecret();

      const [created] = await db
        .insert(scimTokens)
        .values({
          tenantId,
          tokenHash,
          prefix,
          name,
          createdBy: req.user.sub,
          scope,
          expiresAt: new Date(Date.now() + expiryDays * DAY_MS),
          fingerprint: fingerprintOf(plain),
        })
        .returning();

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "SCIM_TOKEN_ISSUED",
        actorId: req.user.impersonatedBy || req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role,
        onBehalfOfId: req.user.impersonatedBy ? req.user.sub : null,
        resourceType: "scim_token",
        resourceId: created.id,
        details: { name, prefix, scope, expiryDays },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId,
      });

      return reply.status(201).send({
        token: { ...created, tokenHash: undefined },
        plaintext: plain,
        warning: SCIM_TOKEN_PLAINTEXT_WARNING,
      });
    },
  );

  // Rotate: issue a successor, keep the old token alive for the overlap
  // window so the IdP can be updated without a provisioning gap. The lazy
  // sweep in GET list closes the window; overlapDays 0 revokes immediately.
  app.post(
    "/api/admin-svc/scim-tokens/:id/rotate",
    { schema: adminSvcScimTokensByIdRotateSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const { overlapDays: bodyOverlap } = (req.body || {}) as { overlapDays?: number };
      if (
        bodyOverlap !== undefined &&
        (!Number.isInteger(bodyOverlap) || bodyOverlap < 0 || bodyOverlap > SCIM_ROTATE_OVERLAP_MAX_DAYS)
      ) {
        return reply
          .status(400)
          .send({ error: `overlapDays must be an integer 0..${SCIM_ROTATE_OVERLAP_MAX_DAYS}` });
      }
      const overlapDays = bodyOverlap ?? SCIM_ROTATE_OVERLAP_DEFAULT_DAYS;

      const [existing] = await db.select().from(scimTokens).where(eq(scimTokens.id, id)).limit(1);
      if (!existing) return reply.status(404).send({ error: "Token not found" });
      if (!ensureTenantScope(req, existing.tenantId)) {
        return reply.status(403).send({ error: "Cannot rotate another tenant's token" });
      }
      if (existing.revokedAt) {
        return reply.status(400).send({ error: "Cannot rotate a revoked token" });
      }

      const { plain, tokenHash, prefix } = newTokenSecret();
      const [successor] = await db
        .insert(scimTokens)
        .values({
          tenantId: existing.tenantId,
          tokenHash,
          prefix,
          name: `${existing.name} (rotated)`,
          createdBy: req.user.sub,
          scope: existing.scope,
          expiresAt: new Date(Date.now() + SCIM_EXPIRY_DEFAULT_DAYS * DAY_MS),
          fingerprint: fingerprintOf(plain),
        })
        .returning();

      const now = new Date();
      await db
        .update(scimTokens)
        .set(
          overlapDays === 0
            ? { supersededBy: successor.id, scheduledRevokeAt: now, revokedAt: now }
            : { supersededBy: successor.id, scheduledRevokeAt: new Date(now.getTime() + overlapDays * DAY_MS) },
        )
        .where(eq(scimTokens.id, existing.id));

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "SCIM_TOKEN_ROTATED",
        actorId: req.user.impersonatedBy || req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role,
        onBehalfOfId: req.user.impersonatedBy ? req.user.sub : null,
        resourceType: "scim_token",
        resourceId: existing.id,
        details: { name: existing.name, successorId: successor.id, prefix: successor.prefix, overlapDays },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: existing.tenantId,
      });

      // Same shape as create: the ONLY responses that ever carry plaintext.
      return reply.status(201).send({
        token: { ...successor, tokenHash: undefined },
        plaintext: plain,
        warning: SCIM_TOKEN_PLAINTEXT_WARNING,
      });
    },
  );

  app.post(
    "/api/admin-svc/scim-tokens/:id/revoke",
    { schema: adminSvcScimTokensByIdRevokeSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const { reason, emergency } = (req.body || {}) as { reason?: unknown; emergency?: unknown };
      if (reason !== undefined && typeof reason !== "string") {
        return reply.status(400).send({ error: "reason must be a string" });
      }
      const [existing] = await db.select().from(scimTokens).where(eq(scimTokens.id, id)).limit(1);
      if (!existing) return reply.status(404).send({ error: "Token not found" });
      if (!ensureTenantScope(req, existing.tenantId)) {
        return reply.status(403).send({ error: "Cannot revoke another tenant's token" });
      }
      if (existing.revokedAt) return { ok: true, alreadyRevoked: true };
      const isEmergency = emergency === true;
      const revokeReason = reason?.trim().slice(0, 1000) || null;
      await db
        .update(scimTokens)
        .set({ revokedAt: new Date(), revokeReason, revokeEmergency: isEmergency })
        .where(eq(scimTokens.id, id));
      const auditRow = {
        actorId: req.user.impersonatedBy || req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role,
        onBehalfOfId: req.user.impersonatedBy ? req.user.sub : null,
        resourceType: "scim_token",
        resourceId: existing.id,
        details: { name: existing.name, reason: revokeReason, emergency: isEmergency },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: existing.tenantId,
      };
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "SCIM_TOKEN_REVOKED",
        ...auditRow,
      });
      if (isEmergency) {
        // Emergency kills get their own action so the security console can
        // alert on them without parsing details.
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          action: "SCIM_TOKEN_EMERGENCY_REVOKED",
          ...auditRow,
        });
      }
      return { ok: true };
    },
  );

  // ── Sprint B5 — unmapped-group review + sync activity ─────────────────
  // IdP group pushes that didn't match the class convention are recorded
  // by identity-svc; the district SIS page lists them here so nothing the
  // IdP sent is silently dropped.

  app.get(
    "/api/admin-svc/scim-unmapped-groups",
    { schema: getAdminSvcScimUnmappedGroupsSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const tenantId =
        req.user.role === "PLATFORM_ADMIN"
          ? (req.query?.tenantId as string) || req.user.tenantId
          : req.user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId required" });
      const includeResolved = req.query?.includeResolved === "1";
      const where = includeResolved
        ? eq(scimUnmappedGroups.tenantId, tenantId)
        : and(eq(scimUnmappedGroups.tenantId, tenantId), isNull(scimUnmappedGroups.resolvedAt));
      const rows = await db
        .select()
        .from(scimUnmappedGroups)
        .where(where)
        .orderBy(desc(scimUnmappedGroups.lastSeenAt))
        .limit(200);
      return { groups: rows };
    },
  );

  app.post(
    "/api/admin-svc/scim-unmapped-groups/:id/resolve",
    { schema: adminSvcScimUnmappedGroupsByIdResolveSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const [existing] = await db
        .select()
        .from(scimUnmappedGroups)
        .where(eq(scimUnmappedGroups.id, id))
        .limit(1);
      if (!existing) return reply.status(404).send({ error: "Not found" });
      if (!ensureTenantScope(req, existing.tenantId)) {
        return reply.status(403).send({ error: "Cannot resolve another tenant's record" });
      }
      await db
        .update(scimUnmappedGroups)
        .set({ resolvedAt: new Date(), resolvedBy: req.user.sub })
        .where(eq(scimUnmappedGroups.id, id));
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "SCIM_UNMAPPED_GROUP_RESOLVED",
        actorId: req.user.impersonatedBy || req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role,
        onBehalfOfId: req.user.impersonatedBy ? req.user.sub : null,
        resourceType: "scim_unmapped_group",
        resourceId: existing.id,
        details: { displayName: existing.displayName, reason: existing.reason },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: existing.tenantId,
      });
      return { ok: true };
    },
  );

  // Per-resource sync counters for the SIS page — real numbers from the
  // hash-chained audit trail (SCIM_* actions recorded by identity-svc).
  app.get(
    "/api/admin-svc/scim-activity",
    { schema: getAdminSvcScimActivitySchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const tenantId =
        req.user.role === "PLATFORM_ADMIN"
          ? (req.query?.tenantId as string) || req.user.tenantId
          : req.user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId required" });
      const rows = await db
        .select({ action: adminAuditLog.action, n: count() })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.tenantId, tenantId),
            sql`${adminAuditLog.action} LIKE 'SCIM_%'`,
          ),
        )
        .groupBy(adminAuditLog.action);
      const counters: Record<string, number> = {};
      for (const row of rows) counters[row.action] = Number(row.n);
      const [lastUsed] = await db
        .select({ lastUsedAt: scimTokens.lastUsedAt })
        .from(scimTokens)
        .where(and(eq(scimTokens.tenantId, tenantId), isNull(scimTokens.revokedAt)))
        .orderBy(desc(scimTokens.lastUsedAt))
        .limit(1);
      return { counters, lastSyncAt: lastUsed?.lastUsedAt ?? null };
    },
  );

  // Row-level sync activity for the SIS page — the same hash-chained SCIM_*
  // trail as the counters above, keyset-paginated on seq (newest first).
  app.get(
    "/api/admin-svc/scim-activity/rows",
    { schema: getAdminSvcScimActivityRowsSchema, preHandler: requireTenantAdmin },
    async (req: any, reply) => {
      const tenantId =
        req.user.role === "PLATFORM_ADMIN"
          ? (req.query?.tenantId as string) || req.user.tenantId
          : req.user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId required" });

      const limit = 50;
      const conds: any[] = [
        eq(adminAuditLog.tenantId, tenantId),
        sql`${adminAuditLog.action} LIKE 'SCIM_%'`,
      ];
      const cur = decodeCursor<{ seq?: number }>(req.query?.cursor);
      if (cur && Number.isFinite(Number(cur.seq))) {
        conds.push(lt(adminAuditLog.seq, Number(cur.seq)));
      }
      const entries = await db
        .select({
          id: adminAuditLog.id,
          seq: adminAuditLog.seq,
          action: adminAuditLog.action,
          details: adminAuditLog.details,
          createdAt: adminAuditLog.createdAt,
        })
        .from(adminAuditLog)
        .where(and(...conds))
        .orderBy(desc(adminAuditLog.seq))
        .limit(limit);

      const rows = entries.map((e: any) => ({
        id: e.id,
        at: e.createdAt?.toISOString?.() ?? e.createdAt,
        kind: scimActivityKind(String(e.action)),
        subject: scimActivitySubject(e.details),
        // Failures are not recorded on this trail today — identity-svc only
        // audits completed SCIM writes — so outcome is honestly always "ok";
        // no failure rows are invented. errorClass/skippedWhy stay null until
        // a failure trail exists.
        outcome: "ok" as const,
        errorClass: null,
        skippedWhy: null,
      }));
      return {
        rows,
        nextCursor:
          entries.length === limit
            ? encodeCursor({ seq: entries[entries.length - 1].seq })
            : null,
      };
    },
  );
}
