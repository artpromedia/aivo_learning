import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyInstance } from "fastify";
import crypto from "crypto";
import argon2 from "argon2";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { adminAuditLog, appendAudit, sessions, users } from "@aivo/db";
import {
  OPERATOR_ROLE_PROVISIONING,
  PLATFORM_ADMIN_ROLES,
  PROVISIONABLE_OPERATOR_ROLES,
  Permission,
  assignableOperatorRoles,
  emailLogHash,
  isProvisionableOperatorRole,
  verifyJWT,
} from "@aivo/security";
import { delegatedAdminRbacV2Enabled, requestHasPermission } from "../lib/permissions.js";
import { platformAdminLoginUrl } from "../lib/platform-links.js";
import { requireStepUp } from "./step-up.js";
import { sendStaffDirectoryV1 } from "./staff-v1.js";
import { identityRouteLog } from "../lib/route-log.js";

// The operator role sets are the SERVER-AUTHORITATIVE contract in
// @aivo/security (operator-provisioning.ts, B07/BR08): the directory covers
// every platform operating role; provisioning covers exactly the
// credential_invite roles (all nine minus the privileged PLATFORM_ADMIN
// seat). The access console reads the same contract from
// GET /api/admin/staff/assignable-roles, so form and backend cannot drift.
const INTERNAL_STAFF_ROLES = PLATFORM_ADMIN_ROLES as readonly string[];
const DIRECTORY_ROLES = PLATFORM_ADMIN_ROLES as readonly string[];
const MANAGED_PLATFORM_STAFF_ROLES = PROVISIONABLE_OPERATOR_ROLES as readonly string[];

const IS_PROD = process.env.NODE_ENV === "production";

function requireUrl(name: string, devDefault: string): string {
  const value = process.env[name];
  if (value) return value;
  if (IS_PROD) throw new Error(`identity-svc: ${name} must be set in production`);
  return devDefault;
}

const COMMS_SVC_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3003");
const LOGIN_URL = platformAdminLoginUrl();

function isManagedPlatformStaffRole(role: string): boolean {
  return isProvisionableOperatorRole(role);
}

export function hasRoutePermission(
  payload: { role?: string | null; permissions?: readonly string[] | null },
  permission: Permission,
  fallbackRoles: readonly string[],
): boolean {
  if (!payload.role || (permission === Permission.StaffProvision && payload.role !== "PLATFORM_ADMIN")) return false;
  if (!delegatedAdminRbacV2Enabled()) {
    return fallbackRoles.includes(payload.role);
  }
  return requestHasPermission(payload, permission);
}

export async function requirePlatformStaffActor(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization" });
    return null;
  }
  let payload: any;
  try {
    payload = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
  if (payload.imp || payload.act || payload.impersonatedBy || !(INTERNAL_STAFF_ROLES as readonly string[]).includes(payload.role)) {
    reply.status(403).send({ error: "Platform staff access required" });
    return null;
  }
  // Reconciliation correction 4 — durable revocation: a signature-valid JWT
  // is not authority by itself on the staff plane. Every staff read/write
  // consults the CURRENT account row (a suspended account or a changed role
  // dies now, not at token expiry) and, when the token is session-bound
  // (sid), the live session row — suspend / revoke_sessions / role_change
  // delete those rows, so a captured access token is refused on its next
  // request. A read failure refuses (fail closed), never waves through.
  const db = (req.server as any)?.db;
  if (db) {
    try {
      const [account] = await db
        .select({ role: users.role, deactivatedAt: users.deactivatedAt })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);
      if (!account || account.deactivatedAt || account.role !== payload.role) {
        reply.status(401).send({ error: "This session is no longer valid. Sign in again.", code: "AUTHORITY_REVOKED" });
        return null;
      }
      const sid = typeof payload.sid === "string" && payload.sid ? payload.sid : null;
      if (sid) {
        const [live] = await db
          .select({ id: sessions.id })
          .from(sessions)
          .where(and(eq(sessions.id, sid), eq(sessions.userId, payload.sub), gt(sessions.expiresAt, new Date())))
          .limit(1);
        if (!live) {
          reply.status(401).send({ error: "This session is no longer valid. Sign in again.", code: "AUTHORITY_REVOKED" });
          return null;
        }
      } else {
        // Production staff tokens are always session-bound; one without a
        // sid was not minted by the login path.
        reply.status(401).send({ error: "This session is no longer valid. Sign in again.", code: "AUTHORITY_REVOKED" });
        return null;
      }
    } catch (err) {
      identityRouteLog.logger.warn({ err: String(err) }, "staff authority re-check failed — refusing (fail closed)");
      reply.status(503).send({ error: "Authority could not be verified. Try again shortly." });
      return null;
    }
  } else {
    reply.status(503).send({ error: "Authority could not be verified. Try again shortly." });
    return null;
  }
  req.user = payload;
  return payload;
}

export function ensurePermission(
  reply: any,
  payload: { role?: string | null; permissions?: readonly string[] | null },
  permission: Permission,
  fallbackRoles: readonly string[],
): boolean {
  if (hasRoutePermission(payload, permission, fallbackRoles)) return true;
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

/**
 * Credential-email delivery truth (B07/BR08). "The comms call returned" is
 * not delivery: a non-2xx from comms-svc, a timeout and a transport error
 * are all FAILED dispatches that the caller must surface, never report as
 * credentialDelivery="email". 5xx/429/timeout are retryable (the operator
 * re-sends via reset-password); a 4xx is not. The temp credential itself is
 * never logged and never appears in a failure reason.
 */
type CredentialDispatch =
  | { state: "email_queued" }
  | { state: "email_failed"; reason: string; retryable: boolean };

async function sendPlatformStaffCredentials(opts: {
  to: string;
  name: string;
  roleLabel: string;
  tempPassword: string;
}): Promise<CredentialDispatch> {
  const internalKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
  let res: Response;
  try {
    res = await fetch(`${COMMS_SVC_URL}/api/comms/internal/staff-credentials`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": internalKey,
      },
      body: JSON.stringify({
        to: opts.to,
        name: opts.name,
        roleLabel: opts.roleLabel,
        schoolName: "AIVO platform",
        tempPassword: opts.tempPassword,
        loginUrl: LOGIN_URL,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    return {
      state: "email_failed",
      reason: err instanceof Error && err.name === "TimeoutError" ? "comms_timeout" : "comms_unreachable",
      retryable: true,
    };
  }
  if (res.ok) return { state: "email_queued" };
  return {
    state: "email_failed",
    reason: `comms_http_${res.status}`,
    retryable: res.status >= 500 || res.status === 429,
  };
}

async function appendPlatformStaffAudit(
  db: any,
  req: any,
  action: string,
  resourceId: string,
  details: Record<string, unknown>,
) {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: req.user.tenantId,
    action,
    actorId: req.user.sub,
    actorEmail: req.user.email || "",
    actorRole: req.user.role,
    onBehalfOfId: null,
    resourceType: "platform_staff",
    resourceId,
    details,
    ipAddress: req.ip ?? null,
    userAgent: (req.headers["user-agent"] as string) || null,
  });
}

export async function registerStaffRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  const roleChangeStepUp = requireStepUp("role:change");

  // The assignable-role contract the access console renders. Server-owned:
  // the form offers exactly these, with the privileged PLATFORM_ADMIN seat
  // visible but marked non-provisionable (its policy names the reason).
  app.get("/api/admin/staff/assignable-roles", async (req: any, reply: any) => {
    const actor = await requirePlatformStaffActor(req, reply);
    if (!actor) return;
    if (!ensurePermission(reply, actor, Permission.UserRead, ["PLATFORM_ADMIN"])) return;
    return { roles: assignableOperatorRoles() };
  });

  // Operator directory: EVERY platform operating role (BR08 — the old list
  // silently dropped CUSTOMER_CARE, FINANCE and the PLATFORM_ADMIN seats).
  // `manageable` says whether the lifecycle operations below may target the
  // row; visibility and mutation authority are different things.
  app.get("/api/admin/staff", async (req: any, reply: any) => {
    const actor = await requirePlatformStaffActor(req, reply);
    if (!actor) return;
    if (!ensurePermission(reply, actor, Permission.UserRead, ["PLATFORM_ADMIN"])) return;

    // P5 (D04): the v1 directory — action grants, invitation states, grid
    // query — is OPT-IN via ?contract=v1; the legacy shape below stays
    // byte-identical for existing consumers (the StatStrip reads it).
    if ((req.query as { contract?: string } | undefined)?.contract === "v1") {
      return sendStaffDirectoryV1(db, req, reply);
    }

    const rows = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        name: users.name,
        role: users.role,
        mustChangePassword: users.mustChangePassword,
        deactivatedAt: users.deactivatedAt,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(inArray(users.role as any, [...DIRECTORY_ROLES] as readonly string[]));

    return {
      staff: rows.map((row: any) => ({
        ...row,
        active: !row.deactivatedAt,
        manageable: isProvisionableOperatorRole(row.role),
      })),
    };
  });

  app.post(
    "/api/admin/staff",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;

      const { email, name, role } = (req.body || {}) as {
        email?: string;
        name?: string;
        role?: string;
      };
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const displayName = String(name || "").trim();
      const normalizedRole = String(role || "").trim().toUpperCase();

      if (!normalizedEmail || !displayName || !normalizedRole) {
        return reply.status(400).send({ error: "email, name, and role are required" });
      }
      if (!isManagedPlatformStaffRole(normalizedRole)) {
        // A privileged seat is refused by POLICY, not treated as a typo —
        // the error says why so the console never renders it as a broken
        // option. Anything else is simply not an operator role.
        const privileged = OPERATOR_ROLE_PROVISIONING[normalizedRole]?.policy === "privileged_seat";
        return reply.status(privileged ? 403 : 400).send({
          error: privileged
            ? "PLATFORM_ADMIN is a privileged seat and is not provisionable through staff provisioning"
            : `role must be one of ${MANAGED_PLATFORM_STAFF_ROLES.join(", ")}`,
        });
      }

      const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
      if (existing) {
        return reply.status(409).send({ error: "Email already in use" });
      }

      const tempPassword = crypto.randomBytes(15).toString("base64url");
      const passwordHash = await argon2.hash(tempPassword, { type: argon2.argon2id });

      // Account row + audit row commit together (B07.8): an account that
      // exists without its audit trail, or an audit claim without the
      // account, are both states retries cannot repair. The duplicate-email
      // race lands on the unique index and reports the same 409 as the
      // pre-check, never a second user.
      let user: any;
      try {
        user = await db.transaction(async (tx: any) => {
          const [created] = await tx
            .insert(users)
            .values({
              tenantId: req.user.tenantId,
              email: normalizedEmail,
              name: displayName,
              role: normalizedRole,
              passwordHash,
              mustChangePassword: true,
              passwordChangedAt: new Date(),
            } as any)
            .returning();
          await appendPlatformStaffAudit(tx, req, "platform_staff.created", created.id, {
            email: normalizedEmail,
            role: normalizedRole,
          });
          return created;
        });
      } catch (err: any) {
        if (err?.code === "23505" || err?.cause?.code === "23505") {
          return reply.status(409).send({ error: "Email already in use" });
        }
        throw err;
      }

      // Remote delivery is asynchronous and separately observable — it runs
      // AFTER the commit and its outcome is reported honestly, never as
      // proof of delivery (BR08: a comms 500 previously still claimed
      // credentialDelivery="email").
      const dispatch = await sendPlatformStaffCredentials({
        to: normalizedEmail,
        name: displayName,
        roleLabel: normalizedRole.toLowerCase().replace(/_/g, " "),
        tempPassword,
      });
      if (dispatch.state === "email_failed") {
        identityRouteLog.logger.warn(
          { reason: dispatch.reason, emailHash: emailLogHash(normalizedEmail) },
          "platform staff credential dispatch failed",
        );
      }

      return reply.status(201).send({
        user: {
          id: user.id,
          tenantId: user.tenantId,
          email: user.email,
          name: user.name,
          role: user.role,
          mustChangePassword: true,
        },
        credentialDelivery: dispatch.state,
        ...(dispatch.state === "email_failed"
          ? {
              credentialDeliveryReason: dispatch.reason,
              credentialDeliveryRetryable: dispatch.retryable,
              credentialDeliveryRetryAction: "reset-password",
            }
          : {}),
        ...(IS_PROD ? {} : { tempPassword }),
      });
    },
  );

  app.post(
    "/api/admin/staff/:id/reset-password",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;
      const { id } = req.params as { id: string };
      const [target] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, id), inArray(users.role as any, [...MANAGED_PLATFORM_STAFF_ROLES] as readonly string[])))
        .limit(1);
      if (!target) return reply.status(404).send({ error: "Platform staff account not found" });

      const tempPassword = crypto.randomBytes(15).toString("base64url");
      const passwordHash = await argon2.hash(tempPassword, { type: argon2.argon2id });
      await db.transaction(async (tx: any) => {
        await tx
          .update(users)
          .set({
            passwordHash,
            mustChangePassword: true,
            passwordChangedAt: new Date(),
            updatedAt: new Date(),
          } as any)
          .where(eq(users.id, id));
        await appendPlatformStaffAudit(tx, req, "platform_staff.password_reset", id, {
          email: target.email,
          role: target.role,
        });
      });

      const dispatch = await sendPlatformStaffCredentials({
        to: target.email,
        name: target.name,
        roleLabel: target.role.toLowerCase().replace(/_/g, " "),
        tempPassword,
      });
      if (dispatch.state === "email_failed") {
        identityRouteLog.logger.warn(
          { reason: dispatch.reason, userId: target.id, emailHash: emailLogHash(target.email) },
          "platform staff reset credential dispatch failed",
        );
      }

      return {
        success: true,
        credentialDelivery: dispatch.state,
        ...(dispatch.state === "email_failed"
          ? {
              credentialDeliveryReason: dispatch.reason,
              credentialDeliveryRetryable: dispatch.retryable,
              credentialDeliveryRetryAction: "reset-password",
            }
          : {}),
        ...(IS_PROD ? {} : { tempPassword }),
      };
    },
  );

  app.post(
    "/api/admin/staff/:id/deactivate",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;
      const { id } = req.params as { id: string };
      const [target] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, id), inArray(users.role as any, [...MANAGED_PLATFORM_STAFF_ROLES] as readonly string[])))
        .limit(1);
      if (!target) return reply.status(404).send({ error: "Platform staff account not found" });
      if (target.deactivatedAt) return reply.status(400).send({ error: "Account already deactivated" });
      // Self-lockout guard (B07.2): an operator never deactivates their own
      // session's account through this route.
      if (target.id === req.user.sub) {
        return reply.status(409).send({ error: "You cannot deactivate your own account" });
      }

      let sessionsRevoked = 0;
      await db.transaction(async (tx: any) => {
        await tx
          .update(users)
          .set({ deactivatedAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, id));
        // D18 T10 (OPS-5): legacy deactivate revokes all live sessions just like staff-v1 suspend.
        const revoked = await tx
          .delete(sessions)
          .where(eq(sessions.userId, id))
          .returning({ id: sessions.id });
        sessionsRevoked = revoked.length;
        await appendPlatformStaffAudit(tx, req, "platform_staff.deactivated", id, {
          email: target.email,
          role: target.role,
          sessionsRevoked,
        });
      });
      return { success: true, sessionsRevoked };
    },
  );

  app.post(
    "/api/admin/staff/:id/reactivate",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;
      const { id } = req.params as { id: string };
      const [target] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, id), inArray(users.role as any, [...MANAGED_PLATFORM_STAFF_ROLES] as readonly string[])))
        .limit(1);
      if (!target) return reply.status(404).send({ error: "Platform staff account not found" });
      if (!target.deactivatedAt) return reply.status(400).send({ error: "Account is already active" });

      await db.transaction(async (tx: any) => {
        await tx
          .update(users)
          .set({ deactivatedAt: null, updatedAt: new Date() })
          .where(eq(users.id, id));
        await appendPlatformStaffAudit(tx, req, "platform_staff.reactivated", id, {
          email: target.email,
          role: target.role,
        });
      });
      return { success: true };
    },
  );
}
