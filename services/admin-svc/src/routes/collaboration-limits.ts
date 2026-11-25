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
 *
 * Redesign addendum C2/C3 (WS1):
 *   - the PUT requires a fresh step-up grant (HIGH_RISK_OPERATIONS
 *     "contract.collaboration_limits.write", scope config:update) on top of
 *     billing.manage;
 *   - it requires a `reason`, accepts an optional `reference` and
 *     `effectiveDate`, and persists all three on the contract (migration
 *     0369) — the GET returns them under `change`;
 *   - the write, the hash-chained audit row and the operation receipt commit
 *     in ONE transaction (runAdminOperation): an audit failure rolls the
 *     limits back and answers 503, instead of a committed change with a
 *     swallowed audit error;
 *   - the response keeps every previous field and adds `operation` and
 *     `receipt`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import {
  enterpriseContracts,
  operationDisplayNames,
  runAdminOperation,
  OperationConflictError,
} from "@aivo/db";
import {
  toOperationReceiptWire,
  type AdminOperationSummary,
  type OperationReceipt,
} from "@aivo/admin-contracts";
import { requireCapability } from "../lib/auth.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import {
  ADMIN_SVC_SOURCE,
  idempotencyKeyFrom,
  operationActors,
  sendConflict,
  sendStepUpRequired,
  sendTemporarilyUnavailable,
  withReplayFlag,
} from "../lib/operations.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

type Db = ReturnType<typeof import("@aivo/db").createDb>;

/** HIGH_RISK_OPERATIONS key + scope the console exchanges for the grant. */
export const COLLABORATION_LIMITS_STEP_UP = {
  operation: "contract.collaboration_limits.write",
  scope: "config:update",
} as const;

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

const MIN_REASON_LEN = 5;
const MAX_REASON_LEN = 1000;
const MAX_REFERENCE_LEN = 128;
/**
 * The effective date records the contractual date the change applies from.
 * There is no scheduled activation — limits apply on commit — so a FUTURE
 * date is refused. The allowance covers "today" in every timezone (UTC+14).
 */
const EFFECTIVE_DATE_FUTURE_ALLOWANCE_MS = 14 * 3_600_000;

/** A per-learner cap must be an explicit non-negative integer or explicit null. */
function parseLimit(v: unknown): { ok: true; value: number | null } | { ok: false } {
  if (v === null) return { ok: true, value: null };
  if (typeof v === "number" && Number.isInteger(v) && v >= 0) return { ok: true, value: v };
  return { ok: false };
}

/** YYYY-MM-DD (UTC midnight) or a full ISO timestamp. */
export function parseEffectiveDate(raw: unknown, now: Date): Date | "invalid" | "future" | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") return "invalid";
  const s = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(s)) return "invalid";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00.000Z` : s);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 2000) return "invalid";
  if (d.getTime() > now.getTime() + EFFECTIVE_DATE_FUTURE_ALLOWANCE_MS) return "future";
  return d;
}

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, code: { type: "string" } },
} as const;
const passthrough = { type: "object", additionalProperties: true } as const;
const contractParams = {
  type: "object",
  required: ["contractId"],
  additionalProperties: true,
  properties: { contractId: { type: "string" } },
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function contractNotFound(reply: FastifyReply) {
  return reply.code(404).send({ error: "Contract not found", code: "contract_not_found" });
}

function badRequest(reply: FastifyReply, code: string, error: string) {
  return reply.code(400).send({ error, code });
}

const iso = (v: unknown): string | null =>
  v instanceof Date ? v.toISOString() : v ? new Date(String(v)).toISOString() : null;

function limitsOf(c: any) {
  return {
    parentsPerLearner: c.parentsPerLearner,
    caregiversPerLearner: c.caregiversPerLearner,
    parentInvitedTherapistsPerLearner: c.parentInvitedTherapistsPerLearner,
    parentInvitedTeachersPerLearner: c.parentInvitedTeachersPerLearner,
    districtAssignedTeachers: c.districtAssignedTeachers,
    districtAssignedTherapists: c.districtAssignedTherapists,
  };
}

function allowOf(c: any) {
  return {
    allowParentInvitations: c.allowParentInvitations,
    allowCaregiverInvitations: c.allowCaregiverInvitations,
    allowTeacherInvitations: c.allowTeacherInvitations,
    allowTherapistInvitations: c.allowTherapistInvitations,
  };
}

/** The current change metadata (migration 0369); all null before the first audited write. */
function changeOf(c: any) {
  return {
    reason: c.collaborationLimitsReason ?? null,
    reference: c.collaborationLimitsReference ?? null,
    effectiveAt: iso(c.collaborationLimitsEffectiveAt),
    updatedBy: c.collaborationLimitsUpdatedBy ?? null,
    updatedAt: iso(c.collaborationLimitsUpdatedAt),
    operationId: c.collaborationLimitsOperationId ?? null,
  };
}

const display = (v: number | boolean | null | undefined): string | null =>
  v === null || v === undefined ? null : String(v);

export function registerCollaborationLimitRoutes(app: FastifyInstance, db: Db) {
  async function loadContract(contractId: string): Promise<any | null> {
    // enterprise_contracts.id is a uuid column; a malformed id is a miss,
    // not a database error.
    if (!UUID_RE.test(contractId)) return null;
    const [c] = await db
      .select()
      .from(enterpriseContracts)
      .where(eq(enterpriseContracts.id, contractId))
      .limit(1);
    return c ?? null;
  }

  // Read the current provisioned limits.
  app.get(
    "/api/admin-svc/enterprise-contracts/:contractId/collaboration-limits",
    {
      schema: {
        tags: ["AdminCollaborationLimits"],
        summary: "Get an enterprise contract's per-learner collaboration limits",
        params: contractParams,
        response: {
          200: passthrough,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          503: errorResponse,
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "billing.read"))) return;
      const { contractId } = req.params as { contractId: string };
      let c: any;
      try {
        c = await loadContract(contractId);
      } catch (err) {
        adminRouteLog.logger.error({ err: String(err), contractId }, "collaboration-limits read failed");
        return sendTemporarilyUnavailable(reply);
      }
      if (!c) return contractNotFound(reply);
      return {
        contractId: c.id,
        organizationName: c.organizationName,
        collaborationLimitsProvisioned: c.collaborationLimitsProvisioned,
        contractVersion: c.contractVersion,
        limits: limitsOf(c),
        allow: allowOf(c),
        change: changeOf(c),
        readAt: new Date().toISOString(),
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
          409: errorResponse,
          503: errorResponse,
        },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      if (!(await requireCapability(req, reply, "billing.manage"))) return;
      const { contractId } = req.params as { contractId: string };
      const body = (req.body ?? {}) as Record<string, unknown>;
      const now = new Date();

      // ── Validation (before step-up, so a typo never burns a grant) ──────
      // Every per-learner cap must be EXPLICITLY supplied (integer or null).
      // A missing field is rejected so "unlimited" is never a silent default.
      const limits = (body.limits ?? {}) as Record<string, unknown>;
      const parsed: Record<string, number | null> = {};
      for (const field of ROLE_FIELDS) {
        if (!(field in limits)) {
          return badRequest(
            reply,
            "limit_required",
            `Missing required limit "${field}". Supply an integer cap or null (unlimited) explicitly — Enterprise limits are never defaulted.`,
          );
        }
        const r = parseLimit(limits[field]);
        if (!r.ok) {
          return badRequest(
            reply,
            "invalid_limit",
            `Invalid value for "${field}": expected a non-negative integer or null.`,
          );
        }
        parsed[field] = r.value;
      }

      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.length < MIN_REASON_LEN || reason.length > MAX_REASON_LEN) {
        return badRequest(
          reply,
          "reason_required",
          `reason is required (${MIN_REASON_LEN}–${MAX_REASON_LEN} characters).`,
        );
      }
      const rawReference = typeof body.reference === "string" ? body.reference.trim() : "";
      if (body.reference !== undefined && body.reference !== null && typeof body.reference !== "string") {
        return badRequest(reply, "invalid_reference", "reference must be a string.");
      }
      if (rawReference.length > MAX_REFERENCE_LEN) {
        return badRequest(reply, "invalid_reference", `reference must be at most ${MAX_REFERENCE_LEN} characters.`);
      }
      const reference = rawReference || null;
      const effective = parseEffectiveDate(body.effectiveDate, now);
      if (effective === "invalid") {
        return badRequest(reply, "invalid_effective_date", "effectiveDate must be YYYY-MM-DD or an ISO timestamp.");
      }
      if (effective === "future") {
        return badRequest(
          reply,
          "effective_date_in_future",
          "effectiveDate cannot be in the future: limits apply when saved; scheduled activation is not supported.",
        );
      }
      const effectiveAt = effective ?? now;

      // Allow-flags default to true when omitted (a provisioned cap implies the
      // role may be invited); a caller can disable a role by sending false.
      const allow = (body.allow ?? {}) as Record<string, unknown>;
      const allowValues: Record<string, boolean> = {};
      for (const field of ALLOW_FIELDS) {
        allowValues[field] = field in allow ? allow[field] === true : true;
      }

      const districtTeachers = parseLimit(limits.districtAssignedTeachers ?? null);
      const districtTherapists = parseLimit(limits.districtAssignedTherapists ?? null);

      let contract: any;
      try {
        contract = await loadContract(contractId);
      } catch (err) {
        adminRouteLog.logger.error({ err: String(err), contractId }, "collaboration-limits contract read failed");
        return sendTemporarilyUnavailable(reply);
      }
      if (!contract) return contractNotFound(reply);

      // ── Server-side step-up (addendum C3) ───────────────────────────────
      if (!(await verifyStepUpViaIdentity(req, COLLABORATION_LIMITS_STEP_UP.scope))) {
        return sendStepUpRequired(
          reply,
          COLLABORATION_LIMITS_STEP_UP.scope,
          COLLABORATION_LIMITS_STEP_UP.operation,
        );
      }

      const user = (req as any).user;
      const { actor, impersonator } = operationActors(user);
      const names = await operationDisplayNames(db, actor, impersonator);
      const responseOf = (
        updated: any,
        operation: AdminOperationSummary,
        receipt: OperationReceipt,
      ) => ({
        status: "provisioned",
        contractId: updated.id,
        collaborationLimitsProvisioned: updated.collaborationLimitsProvisioned,
        limits: limitsOf(updated),
        allow: allowOf(updated),
        change: changeOf(updated),
        operation,
        receipt: toOperationReceiptWire(receipt, {
          actorDisplayName: names.actor,
          impersonatorDisplayName: names.impersonator,
          receiptPath: operation.receiptPath,
        }),
      });

      // Server-issued up front so the contract row can name the operation
      // that set its current limits (collaboration_limits_operation_id).
      const operationId = crypto.randomUUID();
      let out;
      try {
        out = await runAdminOperation<{ before: any; updated: any }>(db, {
          actor,
          impersonator,
          // The CUSTOMER tenant the contract governs: the receipt appears in
          // that district's receipt index, attributed to the operator.
          tenantId: contract.tenantId,
          capability: "contract.collaboration_limits.write",
          resourceType: "enterprise_contract",
          resourceId: contract.id,
          sourceService: ADMIN_SVC_SOURCE,
          reason,
          reference,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) || null,
          mutate: async (tx: any) => {
            const [before] = await tx
              .select()
              .from(enterpriseContracts)
              .where(eq(enterpriseContracts.id, contract.id))
              .for("update")
              .limit(1);
            if (!before) {
              throw new OperationConflictError("Contract no longer exists", { code: "contract_not_found" });
            }
            const [updated] = await tx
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
                collaborationLimitsReason: reason,
                collaborationLimitsReference: reference,
                collaborationLimitsEffectiveAt: effectiveAt,
                collaborationLimitsUpdatedBy: actor.id,
                collaborationLimitsUpdatedAt: now,
                // The id runAdminOperation will record (set via operationId).
                collaborationLimitsOperationId: operationId,
                updatedAt: now,
              } as any)
              .where(eq(enterpriseContracts.id, contract.id))
              .returning();
            return { before, updated };
          },
          operationId,
          audit: ({ before, updated }) => ({
            action: "collaboration_limits.provisioned",
            details: {
              limits: limitsOf(updated),
              allow: allowValues,
              contractVersion: updated.contractVersion ?? null,
              reason,
              reference,
              effectiveAt: effectiveAt.toISOString(),
              previous: {
                provisioned: before.collaborationLimitsProvisioned,
                limits: limitsOf(before),
                allow: allowOf(before),
              },
            },
          }),
          receipt: ({ before, updated }) => ({
            actionLabel: "Provision collaboration limits",
            resourceName: updated.organizationName ?? updated.id,
            diff: [
              ...[...ROLE_FIELDS, "districtAssignedTeachers", "districtAssignedTherapists"].map((f) => ({
                field: f,
                before: display(before[f]),
                after: display(updated[f]),
              })),
              ...ALLOW_FIELDS.map((f) => ({
                field: f,
                before: display(before[f]),
                after: display(updated[f]),
              })),
            ].filter((d) => d.before !== d.after),
          }),
          idempotency: {
            route: `admin.collaboration-limits.put:${contract.id}`,
            key: idempotencyKeyFrom(req),
            // Keyed per operator (the receipt's tenant is the CUSTOMER's).
            scope: `platform:${impersonator?.id ?? actor.id}`,
            response: ({ updated }, operation, receipt) => ({
              status: 200,
              body: responseOf(updated, operation, receipt),
            }),
          },
        });
      } catch (err) {
        if (err instanceof OperationConflictError) return sendConflict(reply, err);
        adminRouteLog.logger.error({ err: String(err), contractId }, "collaboration-limits write failed");
        // The limits, the audit row and the receipt commit together or not
        // at all — nothing changed, the client may retry.
        return sendTemporarilyUnavailable(reply, { persisted: false });
      }
      if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
      return responseOf(out.result.updated, out.operation, out.receipt);
    },
  );
}
