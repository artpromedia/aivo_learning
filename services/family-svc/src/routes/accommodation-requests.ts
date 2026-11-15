/**
 * Accommodation change requests (design handoff D4).
 *
 * `learner_settings.accommodations` is the adult-set floor: the learner can
 * add supports for themselves freely, but they cannot silently remove one an
 * adult turned on. This file is the honest middle path between "the learner
 * is stuck" and "the learner can undo their plan":
 *
 *   POST /api/family/accommodation-change-request
 *        { learnerId, kind, field, detailKey? } -> 201 { id, status, requestedAt }
 *   GET  /api/family/accommodation-change-requests/:learnerId
 *        -> { requests: [...] }
 *   POST /api/family/accommodation-change-requests/:learnerId/:id/cancel
 *   POST /api/family/accommodation-change-requests/:learnerId/:id/respond
 *        { action: "approve" | "decline" }
 *
 * Filing a request changes nothing. Only a parent approval of a
 * `remove_support` request writes through to the stored accommodation, and it
 * writes through to `learner_settings.accommodations` alone: the IEP record
 * (sped_accommodations) and the brain-state accommodation list keep their own
 * approval paths and are deliberately untouched here.
 *
 * NO FREE TEXT. `field` and `detailKey` are closed enums exported from this
 * file. A learner never types a reason, so nothing a child wrote about
 * themselves can land in an adult inbox or an audit row.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  accommodationChangeRequests,
  learnerSettings,
  learners,
  parentNotifications,
  users,
} from "@aivo/db";
import {
  authenticateRequest,
  isUuid,
  resolveLearnerRowId,
  verifyLearnerAccess,
  verifyParentOwnership,
  type AuthUser,
} from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { ACCOMMODATION_REQUESTS_READ, sendLearnerReadDenied, type LearnerReadDecision } from "../lib/learner-read-access.js";
import {
  accommodationChangeRequestSchema,
  cancelAccommodationChangeRequestByIdSchema,
  getAccommodationChangeRequestsByLearnerIdSchema,
  respondAccommodationChangeRequestByIdSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

/** What the learner is asking for. Closed set. */
export const ACCOMMODATION_REQUEST_KINDS = ["remove_support", "change_method", "other"] as const;
export type AccommodationRequestKind = (typeof ACCOMMODATION_REQUEST_KINDS)[number];

/**
 * Request field -> the `learner_settings.accommodations` key an approval
 * flips. The left-hand names are the accessibility-contract names the learner
 * surface uses; the right-hand names are the storage keys the parent
 * dashboard has always written (see parent-dashboard.ts). Only fields in this
 * map can be the subject of a `remove_support` request, because only these
 * have somewhere for an approval to land.
 */
export const SETTINGS_KEY_BY_REQUEST_FIELD = {
  readAloud: "readAloud",
  visualSupports: "visualSupports",
  breakReminders: "breakReminders",
  reducedMotion: "reducedAnimations",
  highContrast: "highContrast",
  simplifiedUI: "simplifiedUI",
  extendedTime: "extendedTime",
} as const satisfies Record<string, string>;

/**
 * Fields that describe HOW the learner answers rather than a stored
 * accommodation flag. A `change_method` request names one of these; approving
 * it records the adult's decision, and the method itself is changed by the
 * surface that owns it. Nothing is silently flipped in learner_settings.
 */
export const METHOD_REQUEST_FIELDS = ["responseMethod", "aacEnabled"] as const;

export const ACCOMMODATION_REQUEST_FIELDS = [
  ...(Object.keys(SETTINGS_KEY_BY_REQUEST_FIELD) as (keyof typeof SETTINGS_KEY_BY_REQUEST_FIELD)[]),
  ...METHOD_REQUEST_FIELDS,
] as const;
export type AccommodationRequestField = (typeof ACCOMMODATION_REQUEST_FIELDS)[number];

/**
 * The reason, as a key. Every entry is something a learner can pick from a
 * board of choices; none of them is a sentence a learner wrote. Omitting the
 * key entirely is allowed and stores NULL, because "no reason given" is a
 * real answer and inventing one would be a lie to the adult reading it.
 */
export const ACCOMMODATION_DETAIL_KEYS = [
  "not_needed_now",
  "want_to_try_without",
  "hard_to_use",
  "too_loud",
  "too_distracting",
  "gets_in_the_way",
  "prefer_typing",
  "prefer_speaking",
  "prefer_tapping",
  "prefer_aac",
  "prefer_partner",
] as const;
export type AccommodationDetailKey = (typeof ACCOMMODATION_DETAIL_KEYS)[number];

export const ACCOMMODATION_REQUEST_STATUSES = [
  "pending",
  "approved",
  "declined",
  "cancelled",
] as const;

/**
 * The accommodation defaults the parent dashboard serves when a learner has
 * no `learner_settings` row yet (parent-dashboard.ts is the source of truth).
 * An approval that has to CREATE the row seeds it from these first, so
 * approving "stop reading it out loud" cannot also silently drop the
 * break-reminder default the learner had until that moment.
 */
const DEFAULT_ACCOMMODATIONS: Record<string, unknown> = {
  readAloud: true,
  simplifiedUI: false,
  extendedTime: false,
  breakReminders: true,
  visualSupports: false,
  reducedAnimations: false,
  highContrast: false,
  fontSize: "normal",
};

function isSettingsField(field: string): field is keyof typeof SETTINGS_KEY_BY_REQUEST_FIELD {
  return Object.prototype.hasOwnProperty.call(SETTINGS_KEY_BY_REQUEST_FIELD, field);
}

/**
 * Read gate for the request list. verifyLearnerAccess is the shared read
 * union and stays the first authority, but it recognises the learner
 * themself only by `sub === learnerId` or the signed learnerId claim. A token
 * minted with `sub` = the learner's users.id and no claim is the same learner
 * and is not covered, so the row id is resolved as a second pass. That widens
 * the union for nobody: it only ever admits the learner whose own row the
 * token resolves to.
 */
async function canReadRequests(db: any, claims: AuthUser, learnerId: string): Promise<LearnerReadDecision> {
  // C01: accommodation requests are support metadata — clinical-category
  // grants, teacher links, caseloads, owner/self. Not an ordinary academic read.
  const decision = await verifyLearnerAccess(db, claims, learnerId, ACCOMMODATION_REQUESTS_READ);
  if (decision.allow || claims.role !== "LEARNER") return decision;
  const self = await resolveLearnerRowId(db, claims);
  return self && self === learnerId ? { allow: true, via: "self" } : decision;
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return null;
}

interface RequestRow {
  id: string;
  tenantId: string;
  learnerId: string;
  requestedBy: string | null;
  kind: string;
  field: string;
  detailKey: string | null;
  status: string;
  requestedAt: Date | string | null;
  resolvedAt: Date | string | null;
  resolvedBy: string | null;
}

const REQUEST_COLUMNS = {
  id: accommodationChangeRequests.id,
  tenantId: accommodationChangeRequests.tenantId,
  learnerId: accommodationChangeRequests.learnerId,
  requestedBy: accommodationChangeRequests.requestedBy,
  kind: accommodationChangeRequests.kind,
  field: accommodationChangeRequests.field,
  detailKey: accommodationChangeRequests.detailKey,
  status: accommodationChangeRequests.status,
  requestedAt: accommodationChangeRequests.requestedAt,
  resolvedAt: accommodationChangeRequests.resolvedAt,
  resolvedBy: accommodationChangeRequests.resolvedBy,
};

export async function registerAccommodationRequestRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * File a request. Accepted from the learner acting on themself, or from the
   * owning parent (a parent filing on the learner's behalf is a normal
   * support-desk flow and keeps one ledger instead of two).
   */
  app.post(
    "/api/family/accommodation-change-request",
    { schema: accommodationChangeRequestSchema },
    async (request: any, reply: any) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const body = (request.body ?? {}) as {
        learnerId?: string;
        kind?: string;
        field?: string;
        detailKey?: string | null;
      };
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
      if (!isUuid(learnerId)) {
        return reply.code(400).send({ error: "learnerId is required" });
      }

      // Explicit gate. verifyLearnerAccess is a READ union and would let a
      // teacher or caregiver file against a learner's plan, so the write path
      // names its two callers itself: the learner themself, or the owner.
      let authorized = false;
      if (claims.role === "LEARNER") {
        const self = await resolveLearnerRowId(db, claims);
        authorized = !!self && self === learnerId;
      } else {
        authorized = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      }
      if (!authorized) {
        return reply.code(403).send({ error: "Access denied" });
      }

      const kind = String(body.kind ?? "");
      if (!(ACCOMMODATION_REQUEST_KINDS as readonly string[]).includes(kind)) {
        return reply.code(400).send({ error: "Invalid kind" });
      }
      const field = String(body.field ?? "");
      if (!(ACCOMMODATION_REQUEST_FIELDS as readonly string[]).includes(field)) {
        return reply.code(400).send({ error: "Invalid field" });
      }
      // A removal has to be applicable: refuse one aimed at a field no
      // approval could ever flip rather than accepting a request that would
      // silently do nothing when the adult says yes.
      if (kind === "remove_support" && !isSettingsField(field)) {
        return reply.code(400).send({ error: "Invalid field for kind" });
      }
      if (kind === "change_method" && !(METHOD_REQUEST_FIELDS as readonly string[]).includes(field)) {
        return reply.code(400).send({ error: "Invalid field for kind" });
      }
      let detailKey: string | null = null;
      if (body.detailKey !== undefined && body.detailKey !== null) {
        const candidate = String(body.detailKey);
        if (!(ACCOMMODATION_DETAIL_KEYS as readonly string[]).includes(candidate)) {
          return reply.code(400).send({ error: "Invalid detailKey" });
        }
        detailKey = candidate;
      }

      const [learnerRow] = await db
        .select({ tenantId: learners.tenantId, parentId: learners.parentId, name: learners.name })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow?.tenantId) {
        return reply.code(404).send({ error: "Learner not found" });
      }

      const [row] = await db
        .insert(accommodationChangeRequests)
        .values({
          tenantId: learnerRow.tenantId,
          learnerId,
          requestedBy: claims.sub,
          kind,
          field,
          detailKey,
          status: "pending",
        })
        .returning();

      // Put it in the adult's inbox. Best-effort, the same posture the
      // pin-gate help request and the team invites use: a notification that
      // fails to insert must not lose the request itself.
      await notifyParentOfChangeRequest(db, app, {
        parentId: learnerRow.parentId,
        learnerId,
        learnerName: learnerRow.name,
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCOMMODATION_CHANGE_REQUESTED",
        tenantId: learnerRow.tenantId,
        learnerId,
        resourceId: row.id,
        actor: { userId: claims.sub, role: claims.role },
        details: { kind, field, detailKey },
      });

      return reply.code(201).send({
        id: row.id,
        status: row.status,
        requestedAt: toIso(row.requestedAt),
      });
    },
  );

  /**
   * The learner's own "waiting on an adult" list, and the same list the
   * parent reads. A read, so the shared read union applies.
   */
  app.get(
    "/api/family/accommodation-change-requests/:learnerId",
    { schema: getAccommodationChangeRequestsByLearnerIdSchema },
    async (request: any, reply: any) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };
      const readDecision = await canReadRequests(db, claims, learnerId);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const rows: RequestRow[] = await db
        .select(REQUEST_COLUMNS)
        .from(accommodationChangeRequests)
        .where(eq(accommodationChangeRequests.learnerId, learnerId))
        .orderBy(desc(accommodationChangeRequests.requestedAt))
        .limit(100);

      // The adult a pending request is waiting on is the owning parent; a
      // resolved one names whoever actually decided. Unknown stays null: the
      // surface renders nothing rather than a placeholder name.
      const [learnerRow] = await db
        .select({ parentId: learners.parentId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      const nameByUserId = await loadUserNames(db, [
        learnerRow?.parentId ?? null,
        ...rows.map((r) => r.resolvedBy),
      ]);

      return {
        requests: rows.map((r) => {
          const approverId = r.resolvedBy ?? learnerRow?.parentId ?? null;
          return {
            id: r.id,
            kind: r.kind,
            field: r.field,
            detailKey: r.detailKey,
            status: r.status,
            requestedAt: toIso(r.requestedAt),
            resolvedAt: toIso(r.resolvedAt),
            approverName: (approverId && nameByUserId.get(approverId)) || null,
          };
        }),
      };
    },
  );

  /** The learner takes their own request back. Learner-self only. */
  app.post(
    "/api/family/accommodation-change-requests/:learnerId/:id/cancel",
    { schema: cancelAccommodationChangeRequestByIdSchema },
    async (request: any, reply: any) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId, id } = request.params as { learnerId: string; id: string };
      if (claims.role !== "LEARNER") {
        return reply.code(403).send({ error: "Learner access required" });
      }
      const self = await resolveLearnerRowId(db, claims);
      if (!self || self !== learnerId) {
        return reply.code(403).send({ error: "Learner access required" });
      }

      const [row] = await db
        .select(REQUEST_COLUMNS)
        .from(accommodationChangeRequests)
        .where(
          and(
            eq(accommodationChangeRequests.id, id),
            eq(accommodationChangeRequests.learnerId, learnerId),
          ),
        )
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Request not found" });
      if (row.status !== "pending") {
        return reply.code(409).send({ error: "already_resolved", status: row.status });
      }

      const resolvedAt = new Date();
      await db
        .update(accommodationChangeRequests)
        .set({ status: "cancelled", resolvedAt, resolvedBy: claims.sub })
        .where(eq(accommodationChangeRequests.id, id));

      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCOMMODATION_CHANGE_CANCELLED",
        tenantId: row.tenantId,
        learnerId,
        resourceId: id,
        actor: { userId: claims.sub, role: claims.role },
        details: { kind: row.kind, field: row.field },
      });

      return { id, status: "cancelled", resolvedAt: resolvedAt.toISOString() };
    },
  );

  /** The parent decides. Owner only, and only while the request is pending. */
  app.post(
    "/api/family/accommodation-change-requests/:learnerId/:id/respond",
    { schema: respondAccommodationChangeRequestByIdSchema },
    async (request: any, reply: any) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId, id } = request.params as { learnerId: string; id: string };
      if (!(await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))) {
        return reply.code(403).send({ error: "Only the parent may respond to this request" });
      }
      const action = String((request.body ?? {}).action ?? "");
      if (action !== "approve" && action !== "decline") {
        return reply.code(400).send({ error: "Invalid action" });
      }

      const [row] = await db
        .select(REQUEST_COLUMNS)
        .from(accommodationChangeRequests)
        .where(
          and(
            eq(accommodationChangeRequests.id, id),
            eq(accommodationChangeRequests.learnerId, learnerId),
          ),
        )
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Request not found" });
      if (row.status !== "pending") {
        return reply.code(409).send({ error: "already_resolved", status: row.status });
      }

      const resolvedAt = new Date();
      const status = action === "approve" ? "approved" : "declined";
      let applied = false;

      if (action === "approve" && row.kind === "remove_support" && isSettingsField(row.field)) {
        applied = await applyRemoveSupport(db, learnerId, row.field, claims.sub);
      }

      await db
        .update(accommodationChangeRequests)
        .set({ status, resolvedAt, resolvedBy: claims.sub })
        .where(eq(accommodationChangeRequests.id, id));

      await emitFamilyAudit({
        db,
        request,
        eventType:
          action === "approve" ? "ACCOMMODATION_CHANGE_APPROVED" : "ACCOMMODATION_CHANGE_DECLINED",
        tenantId: row.tenantId,
        learnerId,
        resourceId: id,
        actor: { userId: claims.sub, role: claims.role },
        details: { kind: row.kind, field: row.field, detailKey: row.detailKey, applied },
      });

      return {
        id,
        status,
        resolvedAt: resolvedAt.toISOString(),
        field: row.field,
        // Honest: an approved change_method request records the decision and
        // flips nothing here, so the client must not claim a support changed.
        applied,
      };
    },
  );
}

/**
 * Flip one accommodation off in `learner_settings`. Returns whether the write
 * landed, so the caller can report honestly instead of assuming.
 */
async function applyRemoveSupport(
  db: any,
  learnerId: string,
  field: keyof typeof SETTINGS_KEY_BY_REQUEST_FIELD,
  updatedBy: string,
): Promise<boolean> {
  const key = SETTINGS_KEY_BY_REQUEST_FIELD[field];
  const [existing] = await db
    .select({ id: learnerSettings.id, accommodations: learnerSettings.accommodations })
    .from(learnerSettings)
    .where(eq(learnerSettings.learnerId, learnerId))
    .limit(1);

  const base =
    existing && existing.accommodations && typeof existing.accommodations === "object"
      ? (existing.accommodations as Record<string, unknown>)
      : DEFAULT_ACCOMMODATIONS;
  const next = { ...base, [key]: false };

  if (existing) {
    await db
      .update(learnerSettings)
      .set({ accommodations: next, updatedAt: new Date(), updatedBy })
      .where(eq(learnerSettings.learnerId, learnerId));
  } else {
    await db.insert(learnerSettings).values({
      learnerId,
      accommodations: next,
      learningGoals: {},
      notifications: {},
      tutorPreferences: {},
      updatedBy,
    });
  }
  return true;
}

/** Names for a set of user ids, skipping anything unresolvable. */
async function loadUserNames(
  db: any,
  ids: Array<string | null>,
): Promise<Map<string, string | null>> {
  const unique = [...new Set(ids.filter((v): v is string => !!v && isUuid(v)))];
  const out = new Map<string, string | null>();
  if (unique.length === 0) return out;
  try {
    const rows = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, unique));
    for (const r of rows as Array<{ id: string; name: string | null }>) {
      out.set(r.id, r.name ?? null);
    }
  } catch {
    /* best-effort: an unknown approver renders as nothing, never as a guess */
  }
  return out;
}

/**
 * Parent inbox row for a filed request. Same spine (parent_notifications) the
 * pin-gate help request and the team invites write to, so it shows up in the
 * existing merged inbox read with no new plumbing.
 */
async function notifyParentOfChangeRequest(
  db: any,
  app: FastifyInstance,
  args: { parentId: string | null; learnerId: string; learnerName: string | null },
): Promise<void> {
  if (!args.parentId || !isUuid(args.parentId)) return;
  const who = args.learnerName && args.learnerName.length > 0 ? args.learnerName : "Your learner";
  try {
    await db.insert(parentNotifications).values({
      parentId: args.parentId,
      learnerId: args.learnerId,
      type: "accommodation_change_request",
      title: `${who} asked about a learning support`,
      actionUrl: `/parent/learners/${args.learnerId}`,
      urgency: "normal",
    });
  } catch (err: any) {
    familyRouteLog.logger.warn({ err: err?.message }, "accommodation change request notification failed");
  }
}
