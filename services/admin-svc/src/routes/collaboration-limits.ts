/**
 * Platform-admin provisioning of per-learner care-team collaboration limits on
 * an Enterprise contract.
 *
 * Enterprise limits are NEVER silently unlimited (spec §16): the resolver fails
 * safe to "denied" until a contract is explicitly provisioned. This route is
 * how a platform admin sets them. Every per-learner field must be supplied
 * explicitly as an integer (a hard cap) or `null` (unlimited for that role on
 * this contract) — omitting a field is a 400, so "unlimited" is always a
 * deliberate choice, never a default.
 */
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { enterpriseContracts, adminAuditLog, appendAudit } from "@aivo/db";
import { verifyJWT } from "@aivo/security";

type Db = ReturnType<typeof import("@aivo/db").createDb>;

const ROLE_FIELDS = [
  "parentsPerLearner",
  "caregiversPerLearner",
  "parentInvitedTherapistsPerLearner",
  "parentInvitedTeachersPerLearner",
] as const;

const ALLOW_FIELDS = [
  "allowParentInvitations",
  "allowCaregiverInvitations",
  "allowTeacherInvitations",
  "allowTherapistInvitations",
] as const;

async function requirePlatformAdmin(req: any, reply: any): Promise<boolean> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return false;
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (payload.role !== "PLATFORM_ADMIN") {
      reply.status(403).send({ error: "Platform admin access required" });
      return false;
    }
    req.user = payload;
    return true;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return false;
  }
}

/** A per-learner cap must be an explicit non-negative integer or explicit null. */
function parseLimit(v: unknown): { ok: true; value: number | null } | { ok: false } {
  if (v === null) return { ok: true, value: null };
  if (typeof v === "number" && Number.isInteger(v) && v >= 0) return { ok: true, value: v };
  return { ok: false };
}

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;
const passthrough = { type: "object", additionalProperties: true } as const;
const contractParams = {
  type: "object",
  required: ["contractId"],
  additionalProperties: true,
  properties: { contractId: { type: "string" } },
} as const;

export function registerCollaborationLimitRoutes(app: FastifyInstance, db: Db) {
  // Read the current provisioned limits.
  app.get(
    "/api/admin-svc/enterprise-contracts/:contractId/collaboration-limits",
    {
      schema: {
        tags: ["AdminCollaborationLimits"],
        summary: "Get an enterprise contract's per-learner collaboration limits",
        params: contractParams,
        response: { 200: passthrough, 401: errorResponse, 403: errorResponse, 404: errorResponse },
      },
    },
    async (req, reply) => {
      if (!(await requirePlatformAdmin(req, reply))) return;
      const { contractId } = req.params as { contractId: string };
      const [c] = await db
        .select()
        .from(enterpriseContracts)
        .where(eq(enterpriseContracts.id, contractId))
        .limit(1);
      if (!c) return reply.code(404).send({ error: "Contract not found" });
      return {
        contractId: c.id,
        organizationName: c.organizationName,
        collaborationLimitsProvisioned: c.collaborationLimitsProvisioned,
        contractVersion: c.contractVersion,
        limits: {
          parentsPerLearner: c.parentsPerLearner,
          caregiversPerLearner: c.caregiversPerLearner,
          parentInvitedTherapistsPerLearner: c.parentInvitedTherapistsPerLearner,
          parentInvitedTeachersPerLearner: c.parentInvitedTeachersPerLearner,
          districtAssignedTeachers: c.districtAssignedTeachers,
          districtAssignedTherapists: c.districtAssignedTherapists,
        },
        allow: {
          allowParentInvitations: c.allowParentInvitations,
          allowCaregiverInvitations: c.allowCaregiverInvitations,
          allowTeacherInvitations: c.allowTeacherInvitations,
          allowTherapistInvitations: c.allowTherapistInvitations,
        },
      };
    },
  );

  // Provision (set) the limits. Requires every per-learner field explicitly.
  app.put(
    "/api/admin-svc/enterprise-contracts/:contractId/collaboration-limits",
    {
      schema: {
        tags: ["AdminCollaborationLimits"],
        summary: "Provision an enterprise contract's per-learner collaboration limits",
        params: contractParams,
        body: passthrough,
        response: {
          200: passthrough,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (req, reply) => {
      if (!(await requirePlatformAdmin(req, reply))) return;
      const { contractId } = req.params as { contractId: string };
      const body = (req.body ?? {}) as Record<string, unknown>;

      const [contract] = await db
        .select({ id: enterpriseContracts.id })
        .from(enterpriseContracts)
        .where(eq(enterpriseContracts.id, contractId))
        .limit(1);
      if (!contract) return reply.code(404).send({ error: "Contract not found" });

      // Every per-learner cap must be EXPLICITLY supplied (integer or null).
      // A missing field is rejected so "unlimited" is never a silent default.
      const limits = (body.limits ?? {}) as Record<string, unknown>;
      const parsed: Record<string, number | null> = {};
      for (const field of ROLE_FIELDS) {
        if (!(field in limits)) {
          return reply.code(400).send({
            error: `Missing required limit "${field}". Supply an integer cap or null (unlimited) explicitly — Enterprise limits are never defaulted.`,
          });
        }
        const r = parseLimit(limits[field]);
        if (!r.ok) {
          return reply
            .code(400)
            .send({ error: `Invalid value for "${field}": expected a non-negative integer or null.` });
        }
        parsed[field] = r.value;
      }

      // Allow-flags default to true when omitted (a provisioned cap implies the
      // role may be invited); a caller can disable a role by sending false.
      const allow = (body.allow ?? {}) as Record<string, unknown>;
      const allowValues: Record<string, boolean> = {};
      for (const field of ALLOW_FIELDS) {
        allowValues[field] = field in allow ? allow[field] === true : true;
      }

      const districtTeachers = parseLimit(limits.districtAssignedTeachers ?? null);
      const districtTherapists = parseLimit(limits.districtAssignedTherapists ?? null);

      const [updated] = await db
        .update(enterpriseContracts)
        .set({
          collaborationLimitsProvisioned: true,
          contractVersion:
            typeof body.contractVersion === "string" ? body.contractVersion : undefined,
          parentsPerLearner: parsed.parentsPerLearner,
          caregiversPerLearner: parsed.caregiversPerLearner,
          parentInvitedTherapistsPerLearner: parsed.parentInvitedTherapistsPerLearner,
          parentInvitedTeachersPerLearner: parsed.parentInvitedTeachersPerLearner,
          districtAssignedTeachers: districtTeachers.ok ? districtTeachers.value : null,
          districtAssignedTherapists: districtTherapists.ok ? districtTherapists.value : null,
          allowParentInvitations: allowValues.allowParentInvitations,
          allowCaregiverInvitations: allowValues.allowCaregiverInvitations,
          allowTeacherInvitations: allowValues.allowTeacherInvitations,
          allowTherapistInvitations: allowValues.allowTherapistInvitations,
          updatedAt: new Date(),
        } as any)
        .where(eq(enterpriseContracts.id, contractId))
        .returning();

      // Audit the limit change (before/after-style detail). Best-effort so an
      // audit-subsystem failure never masks a committed provisioning write.
      const actor = (req as any).user ?? {};
      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          action: "collaboration_limits.provisioned",
          actorId: actor.impersonatedBy || actor.sub || "",
          actorEmail: actor.email || "",
          actorRole: actor.role || "",
          onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
          resourceType: "enterprise_contract",
          resourceId: updated.id,
          details: {
            limits: {
              parentsPerLearner: updated.parentsPerLearner,
              caregiversPerLearner: updated.caregiversPerLearner,
              parentInvitedTherapistsPerLearner: updated.parentInvitedTherapistsPerLearner,
              parentInvitedTeachersPerLearner: updated.parentInvitedTeachersPerLearner,
              districtAssignedTeachers: updated.districtAssignedTeachers,
              districtAssignedTherapists: updated.districtAssignedTherapists,
            },
            allow: allowValues,
            contractVersion: updated.contractVersion ?? null,
          },
          ipAddress: null,
          userAgent: null,
          tenantId: actor.tenantId ?? null,
        });
      } catch (err) {
        (req as any).log?.error?.(
          { err: String(err), contractId },
          "collaboration-limits audit write failed",
        );
      }

      return {
        status: "provisioned",
        contractId: updated.id,
        collaborationLimitsProvisioned: updated.collaborationLimitsProvisioned,
        limits: {
          parentsPerLearner: updated.parentsPerLearner,
          caregiversPerLearner: updated.caregiversPerLearner,
          parentInvitedTherapistsPerLearner: updated.parentInvitedTherapistsPerLearner,
          parentInvitedTeachersPerLearner: updated.parentInvitedTeachersPerLearner,
          districtAssignedTeachers: updated.districtAssignedTeachers,
          districtAssignedTherapists: updated.districtAssignedTherapists,
        },
        allow: {
          allowParentInvitations: updated.allowParentInvitations,
          allowCaregiverInvitations: updated.allowCaregiverInvitations,
          allowTeacherInvitations: updated.allowTeacherInvitations,
          allowTherapistInvitations: updated.allowTherapistInvitations,
        },
      };
    },
  );
}
