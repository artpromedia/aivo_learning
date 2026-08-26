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
import { logAuditEvent } from "./audit.js";
import { requireSchoolScope } from "../lib/school-scope.js";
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

export type { NotificationMatrix };

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
// console routes. Platform operators enter only through audited impersonation,
// whose token carries the customer role + tenant + impersonatedBy attribution.
const ALLOWED_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;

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
    { schema: getAdminSchoolsNotificationsSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      // The matrix keys on the CANONICAL school id (legacy rows were
      // rewritten by migration 0234).
      const schoolId = ctx.schoolId;
      const matrix = await store.get(schoolId);
      return { schoolId, matrix, eventTypes: Object.keys(matrix), staffRoles: DEFAULT_STAFF_ROLES };
    },
  );

  // ------------------------------------------------------------------
  // PUT /admin/schools/:schoolId/notifications
  // Replaces the entire matrix for the school.
  // ------------------------------------------------------------------
  app.put<{ Params: { schoolId: string }; Body: { matrix: NotificationMatrix } }>(
    "/admin/schools/:schoolId/notifications",
    { schema: putAdminSchoolsNotificationsSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      const actor = ctx.payload;

      const schoolId = ctx.schoolId;
      const { matrix } = req.body ?? {};

      if (!matrix || typeof matrix !== "object") {
        return reply.code(400).send({ error: "matrix is required and must be an object" });
      }

      const before = await store.getRaw(schoolId);
      await store.put(schoolId, matrix, actor.sub);

      void logAuditEvent(db, {
        action: "notification_matrix_updated",
        actorId: actor.sub,
        actorEmail: actor.email ?? "unknown",
        actorRole: actor.role,
        resourceType: "notification_preferences",
        resourceId: schoolId,
        // Stamped with the OWNING TENANT (resolved by the scope guard) so
        // the school-scoped audited activity feed sees the write; the
        // campus travels in details.schoolId.
        tenantId: ctx.tenantId,
        details: {
          schoolId,
          eventTypeCount: Object.keys(matrix).length,
          previousMatrix: before,
          newMatrix: matrix,
        },
      }).catch(() => {});

      return { ok: true, schoolId, matrix };
    },
  );
}
