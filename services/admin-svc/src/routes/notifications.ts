/**
 * Sprint 6 — School notification-preference matrix (admin-svc).
 *
 * Stores a per-school matrix of event type × staff role → email on/off.
 * Persistence is delegated to a NotificationStore (Postgres in production,
 * in-memory for tests / local dev) following the dpa-store precedent in
 * data-governance-svc. The matrix survives restart and is auditable.
 *
 * RBAC + scope (school-scope canonicalization): allowed for DISTRICT_ADMIN
 * and SCHOOL_ADMIN (customer roles only — platform operators use audited
 * impersonation, redesign P0-4). The shared `requireSchoolScope` guard
 * authorizes the ORGANIZATION and the SCHOOL independently — the requested
 * `:schoolId` must be a school of the caller's tenant (and, for
 * SCHOOL_ADMIN, an assigned one); the former `payload.tenantId === schoolId`
 * equality is gone. The matrix keys on the CANONICAL school id.
 */
import type { FastifyInstance } from "fastify";
import { runAdminOperation, resolvePrincipalDisplayNames, toOperationReceiptWire } from "@aivo/db";
import { requireSchoolScope } from "../lib/school-scope.js";
import {
  ADMIN_SVC_SOURCE,
  idempotencyKeyFrom,
  operationActors,
  withReplayFlag,
} from "../lib/operations.js";
import {
  type NotificationMatrix,
  type NotificationStore,
  DEFAULT_STAFF_ROLES,
  InMemoryNotificationStore,
  selectNotificationStore,
} from "../stores/notification-store.js";
import {
  getAdminSchoolsNotificationsSchema,
  putAdminSchoolsNotificationsSchema,
} from "./schemas.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requireSchoolAdminPolicy } from "../lib/owner-route-policy.js";

export type { NotificationMatrix };

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
// console routes. Platform operators enter only through audited impersonation,
// whose token carries the customer role + tenant + impersonatedBy attribution.
const ALLOWED_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;

/**
 * True only when a service delivers email according to this matrix. No
 * service reads admin_notification_prefs today (the event types are audit
 * actions, not email triggers), so this is false by fact, not by config.
 */
export const SCHOOL_NOTIFICATION_EMAIL_DISPATCHER = false;

// Test-only handle to the in-memory store, set when registerNotificationRoutes
// selects it (non-production, no DATABASE_URL).
let testStore: InMemoryNotificationStore | null = null;
export function clearNotificationStoreForTest(): void {
  testStore?.clear();
}

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------
export function registerNotificationRoutes(
  app: FastifyInstance,
  db: any,
  store: NotificationStore = selectNotificationStore(db),
): void {
  if (store instanceof InMemoryNotificationStore) testStore = store;

  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/notifications
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string } }>(
    "/admin/schools/:schoolId/notifications",
    { schema: getAdminSchoolsNotificationsSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      // The matrix keys on the CANONICAL school id (legacy rows were
      // rewritten by migration 0234).
      const schoolId = ctx.schoolId;
      const readAt = new Date().toISOString();
      let matrix: NotificationMatrix;
      try {
        matrix = await store.get(schoolId);
      } catch (err) {
        adminRouteLog.logger.warn({ err: String(err) }, "school notification matrix read failed");
        return reply
          .code(503)
          .send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      return {
        schoolId,
        matrix,
        eventTypes: Object.keys(matrix),
        staffRoles: DEFAULT_STAFF_ROLES,
        // C1 (G3, additive): whether an email channel actually delivers
        // these preferences. Today NOTHING reads this matrix to send email
        // (no dispatcher consumes admin_notification_prefs), so the honest
        // answer is false, with the reason. It flips to true only when a
        // dispatcher that honours the matrix ships.
        channelConfigured: SCHOOL_NOTIFICATION_EMAIL_DISPATCHER,
        channel: {
          kind: "email",
          configured: SCHOOL_NOTIFICATION_EMAIL_DISPATCHER,
          ...(SCHOOL_NOTIFICATION_EMAIL_DISPATCHER ? {} : { reason: "no_dispatcher_reads_matrix" }),
        },
        readAt,
      };
    },
  );

  // ------------------------------------------------------------------
  // PUT /admin/schools/:schoolId/notifications
  // Replaces the entire matrix for the school.
  // ------------------------------------------------------------------
  app.put<{ Params: { schoolId: string }; Body: { matrix: NotificationMatrix } }>(
    "/admin/schools/:schoolId/notifications",
    { schema: putAdminSchoolsNotificationsSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      const actor = ctx.payload;

      const schoolId = ctx.schoolId;
      const { matrix } = req.body ?? {};

      if (!matrix || typeof matrix !== "object") {
        return reply.code(400).send({ error: "matrix is required and must be an object" });
      }

      // Durable-operation lifecycle: the matrix write and its audit row
      // (stamped with the OWNING TENANT; campus in details.schoolId) commit
      // together — an audit failure rolls the write back.
      const names = await resolvePrincipalDisplayNames(db, [actor.sub, actor.impersonatedBy]);
      const out = await runAdminOperation<{ before: NotificationMatrix | null }>(db, {
        ...operationActors(actor),
        tenantId: ctx.tenantId,
        schoolId: ctx.schoolId,
        capability: "school.notifications.update",
        resourceType: "notification_preferences",
        resourceId: schoolId,
        sourceService: ADMIN_SVC_SOURCE,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          const txStore = store.withDb(tx);
          const before = await txStore.getRaw(schoolId);
          await txStore.put(schoolId, matrix, actor.sub);
          return { before };
        },
        audit: ({ before }) => ({
          action: "notification_matrix_updated",
          details: {
            eventTypeCount: Object.keys(matrix).length,
            previousMatrix: before,
            newMatrix: matrix,
          },
        }),
        receipt: () => ({ actionLabel: "Update notification matrix" }),
        idempotency: {
          route: "admin.notifications.put",
          key: idempotencyKeyFrom(req),
          // C2: the receipt rides the snapshot so a replay returns it too.
          response: (_r, operation, receipt) => ({
            status: 200,
            body: { ok: true, schoolId, matrix, operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      });
      if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
      return {
        ok: true,
        schoolId,
        matrix,
        operation: out.operation,
        receipt: toOperationReceiptWire(out.receipt, names),
      };
    },
  );
}
