import { FastifyInstance } from "fastify";
import { eq, and, desc, isNull, asc, sql, inArray } from "drizzle-orm";
import {
  learners,
  learnerSettings,
  tenants,
  parentNotifications,
  learnerMilestones,
  learnerStreaks,
  learnerBadges,
  users,
  parentInAppNotifications,
  brainStates,
  lessonRuns,
  learnerParents,
  verifiedParentMemberships,
  holidayLearningPlans,
  holidayLearningProgressEvents,
  auditEvents,
  appendAudit,
  readSummerBridgeOptIn,
  writeSummerBridgeOptIn,
  type SummerBridgeOptInState,
} from "@aivo/db";
import { resolveGuardianSeat } from "../lib/policy.js";
import { authenticateRequest, runScoped, verifyLearnerAccess, verifyParentOwnership } from "../auth.js";
import {
  ACCOMMODATION_REQUESTS_READ,
  ACTIVITY_READ,
  LEARNER_DETAIL_READ,
  PROGRESS_READ,
  authorizeLearnerReadTiers,
  sendLearnerReadDenied,
} from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  getLearnerSettingsByLearnerIdSchema,
  updateLearnerSettingsByLearnerIdSchema,
  getInboxByParentIdSchema,
  updateInboxByNotificationIdReadSchema,
  updateInboxByNotificationIdDismissSchema,
  getActivityFeedByParentIdSchema,
  getMilestonesByLearnerIdSchema,
  getStreaksByLearnerIdSchema,
  getSummaryByParentIdSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

/**
 * D10 (owner accepted the recommended default on 2026-11-15): a co-parent
 * seat's own permission profile, as the roster carries it — the delegated
 * capability keys the primary parent switched on, sorted and de-duplicated.
 * `learner_parents.permission_profile` is free-form jsonb; both shapes in
 * use are read: `{ <key>: true }` and `{ permissions: [<key>, …] }`. Any
 * other value (false, a string, a malformed key) grants nothing, and an
 * empty or absent profile is `[]` — a seat that grants nothing.
 */
const PROFILE_KEY = /^[a-z][a-z0-9_.:-]{0,63}$/i;
export function coParentPermissions(profile: unknown): string[] {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return [];
  const keys = new Set<string>();
  for (const [key, value] of Object.entries(profile as Record<string, unknown>)) {
    if (key === "permissions" && Array.isArray(value)) {
      for (const item of value) if (typeof item === "string" && PROFILE_KEY.test(item)) keys.add(item);
      continue;
    }
    if (value === true && PROFILE_KEY.test(key)) keys.add(key);
  }
  return [...keys].sort().slice(0, 32);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

type ParentLearnerRow = Record<string, unknown> & { id: string };

/**
 * BX06 contract G + FAM-HOL (§18) — closed alignment preference keys and values.
 * `teacherAlignment` and `holidayLearning` persist in
 * `learner_settings.alignment_preferences`; `summerBridge` writes to
 * `learners.curriculum_alignment.summer_bridge_opt_in` + active
 * `learner_pacing_plans.opt_in_summer_bridge` (never duplicated into
 * `learner_settings.alignment_preferences`).
 */
export const ALIGNMENT_PREFERENCE_KEYS = ["teacherAlignment", "holidayLearning", "summerBridge"] as const;
export type AlignmentPreferenceKey = (typeof ALIGNMENT_PREFERENCE_KEYS)[number];
export const TEACHER_ALIGNMENT_VALUES = ["on", "off"] as const;
export type TeacherAlignment = (typeof TEACHER_ALIGNMENT_VALUES)[number];
export const PLATFORM_TEACHER_ALIGNMENT_DEFAULT: TeacherAlignment = "on";
/**
 * BX08 item 5 — what happens when a school break is coming:
 *   automatic → the system proposes a plan 7 days ahead and starts it on the
 *               break's first day unless the parent declined it;
 *   ask_me    → the system proposes; the parent approves before it starts;
 *   off       → nothing is proposed.
 * Effective value: learner → tenants.settings.holidayLearningDefault →
 * platform default 'ask_me' (decision D-28).
 */
export const HOLIDAY_LEARNING_VALUES = ["automatic", "ask_me", "off"] as const;
export type HolidayLearning = (typeof HOLIDAY_LEARNING_VALUES)[number];
export const PLATFORM_HOLIDAY_LEARNING_DEFAULT: HolidayLearning = "ask_me";

export const SUMMER_BRIDGE_VALUES = ["on", "off"] as const;
export type SummerBridge = (typeof SUMMER_BRIDGE_VALUES)[number];
export const PLATFORM_SUMMER_BRIDGE_DEFAULT: SummerBridge = "off";

export function validateAlignmentPreferencesPatch(
  raw: unknown,
):
  | { ok: true; set: Partial<Record<AlignmentPreferenceKey, string>>; clear: AlignmentPreferenceKey[] }
  | { ok: false; error: string; field?: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "alignmentPreferences must be an object" };
  }
  const set: Partial<Record<AlignmentPreferenceKey, string>> = {};
  const clear: AlignmentPreferenceKey[] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(ALIGNMENT_PREFERENCE_KEYS as readonly string[]).includes(key)) {
      return { ok: false, error: "unknown alignment preference", field: key };
    }
    const k = key as AlignmentPreferenceKey;
    if (value === null) {
      clear.push(k);
      continue;
    }
    if (k === "teacherAlignment" && !(TEACHER_ALIGNMENT_VALUES as readonly unknown[]).includes(value)) {
      return { ok: false, error: "teacherAlignment must be 'on' or 'off'", field: k };
    }
    if (k === "holidayLearning" && !(HOLIDAY_LEARNING_VALUES as readonly unknown[]).includes(value)) {
      return { ok: false, error: "holidayLearning must be 'automatic', 'ask_me' or 'off'", field: k };
    }
    if (k === "summerBridge" && !(SUMMER_BRIDGE_VALUES as readonly unknown[]).includes(value)) {
      return { ok: false, error: "summerBridge must be 'on' or 'off'", field: k };
    }
    set[k] = value as string;
  }
  return { ok: true, set, clear };
}

/** Effective teacherAlignment: learner setting → tenant default → platform 'on'. */
export function effectiveTeacherAlignment(
  prefs: unknown,
  tenantSettings: unknown,
): { teacherAlignment: TeacherAlignment; source: "learner" | "tenant_default" | "platform_default" } {
  const own = (prefs as Record<string, unknown> | null)?.teacherAlignment;
  if (own === "on" || own === "off") return { teacherAlignment: own, source: "learner" };
  const tenant = (tenantSettings as Record<string, unknown> | null)?.teacherAlignmentDefault;
  if (tenant === "on" || tenant === "off") return { teacherAlignment: tenant, source: "tenant_default" };
  return { teacherAlignment: PLATFORM_TEACHER_ALIGNMENT_DEFAULT, source: "platform_default" };
}

function isHolidayLearning(value: unknown): value is HolidayLearning {
  return (HOLIDAY_LEARNING_VALUES as readonly unknown[]).includes(value);
}

/** Effective holidayLearning: learner setting → tenant default → platform 'ask_me' (D-28). */
export function effectiveHolidayLearning(
  prefs: unknown,
  tenantSettings: unknown,
): { holidayLearning: HolidayLearning; source: "learner" | "tenant_default" | "platform_default" } {
  const own = (prefs as Record<string, unknown> | null)?.holidayLearning;
  if (isHolidayLearning(own)) return { holidayLearning: own, source: "learner" };
  const tenant = (tenantSettings as Record<string, unknown> | null)?.holidayLearningDefault;
  if (isHolidayLearning(tenant)) return { holidayLearning: tenant, source: "tenant_default" };
  return { holidayLearning: PLATFORM_HOLIDAY_LEARNING_DEFAULT, source: "platform_default" };
}

/** Effective summerBridge (§18): explicit learner opt-in OR any active opted-in pacing plan; never inferred from tenant. */
export function effectiveSummerBridge(
  state: SummerBridgeOptInState,
): { summerBridge: SummerBridge; source: "learner" | "platform_default" } {
  const hasLearnerDecision = state.explicit !== null || state.anyActivePlan;
  return {
    summerBridge: state.on ? "on" : PLATFORM_SUMMER_BRIDGE_DEFAULT,
    source: hasLearnerDecision ? "learner" : "platform_default",
  };
}

function projectAlignmentPreferencesWithSummerBridge(
  rawPrefs: unknown,
  summerBridgeEffective: { summerBridge: SummerBridge; source: "learner" | "platform_default" },
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    ...(rawPrefs && typeof rawPrefs === "object" && !Array.isArray(rawPrefs)
      ? (rawPrefs as Record<string, unknown>)
      : {}),
  };
  delete out.summerBridge;
  if (summerBridgeEffective.source === "learner") {
    out.summerBridge = summerBridgeEffective.summerBridge;
  }
  return out;
}

export async function registerParentDashboardRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /** The learner's tenant settings (alignment defaults); {} on any miss. */
  const learnerTenantSettings = async (learnerId: string): Promise<unknown> => {
    try {
      const [row] = await db
        .select({ settings: tenants.settings })
        .from(learners)
        .innerJoin(tenants, eq(learners.tenantId, tenants.id))
        .where(eq(learners.id, learnerId))
        .limit(1);
      return row?.settings ?? {};
    } catch {
      return {};
    }
  };

  const safeReadSummerBridge = async (learnerId: string): Promise<SummerBridgeOptInState> => {
    try {
      return await readSummerBridgeOptIn(db, learnerId);
    } catch {
      return { on: false, explicit: null, anyActivePlan: false };
    }
  };

  app.get(
    "/api/family/learner-settings/:learnerId",
    { schema: getLearnerSettingsByLearnerIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { learnerId } = req.params as { learnerId: string };
      const tiers = await authorizeLearnerReadTiers(db, auth, learnerId, LEARNER_DETAIL_READ, {
        accommodations: ACCOMMODATION_REQUESTS_READ,
      });
      if (!tiers.allow) return sendLearnerReadDenied(reply, tiers.decision);
      const ownerView = tiers.decision.via === "owner" || tiers.decision.via === "platform_admin";
      const project = (body: Record<string, unknown>) => {
        if (ownerView) return body;
        const out: Record<string, unknown> = { ...body };
        delete out.notifications;
        delete out.alignmentPreferences;
        if (!tiers.extras.accommodations) delete out.accommodations;
        return out;
      };

      const [existing] = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learnerId));
      const [tenantSettings, summerBridgeState] = await Promise.all([
        learnerTenantSettings(learnerId),
        safeReadSummerBridge(learnerId),
      ]);
      const alignmentEffective = effectiveTeacherAlignment(existing?.alignmentPreferences ?? {}, tenantSettings);
      const holidayLearningEffective = effectiveHolidayLearning(
        existing?.alignmentPreferences ?? {},
        tenantSettings,
      );
      const summerBridgeEffective = effectiveSummerBridge(summerBridgeState);
      const alignmentPreferences = projectAlignmentPreferencesWithSummerBridge(
        existing?.alignmentPreferences ?? {},
        summerBridgeEffective,
      );
      if (existing) {
        return project({
          ...existing,
          alignmentPreferences,
          alignmentEffective,
          holidayLearningEffective,
          summerBridgeEffective,
        });
      }

      return project({
        learnerId,
        alignmentPreferences,
        alignmentEffective,
        holidayLearningEffective,
        summerBridgeEffective,
        accommodations: {
          readAloud: true,
          simplifiedUI: false,
          extendedTime: false,
          breakReminders: true,
          visualSupports: false,
          reducedAnimations: false,
          highContrast: false,
          fontSize: "normal",
        },
        learningGoals: {
          dailyGoalMinutes: 30,
          weeklySessionTarget: 5,
          preferredSessionTime: "afternoon",
        },
        notifications: {
          milestoneAlerts: true,
          struggleAlerts: true,
          weeklyDigest: true,
          sessionReminders: false,
          iepReminders: true,
        },
        tutorPreferences: {
          preferredTutorKey: null,
          sessionLengthPreference: "medium",
          musicDuringSessions: false,
          celebrationAnimations: true,
        },
      });
    },
  );

  app.put(
    "/api/family/learner-settings/:learnerId",
    { schema: updateLearnerSettingsByLearnerIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { learnerId } = req.params as { learnerId: string };
      const owns = await verifyParentOwnership(db, auth.tenantId, auth.sub, learnerId);
      if (!owns) return reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });

      const body = (req.body ?? {}) as any;
      // BX06 + FAM-HOL (§18): closed-key alignment preferences, validated before any write.
      let alignmentPatch: ReturnType<typeof validateAlignmentPreferencesPatch> | null = null;
      if (body.alignmentPreferences !== undefined) {
        alignmentPatch = validateAlignmentPreferencesPatch(body.alignmentPreferences);
        if (!alignmentPatch.ok) {
          return reply.code(400).send({
            error: alignmentPatch.error,
            code: "invalid_alignment_preferences",
            ...(alignmentPatch.field ? { field: alignmentPatch.field } : {}),
          });
        }
      }

      const [existing] = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learnerId));
      const tenantSettings = await learnerTenantSettings(learnerId);
      const nextAlignment = (() => {
        const base = { ...((existing?.alignmentPreferences as Record<string, unknown> | null) ?? {}) };
        delete base.summerBridge;
        if (!alignmentPatch || !alignmentPatch.ok) return base;
        for (const k of alignmentPatch.clear) {
          if (k !== "summerBridge") delete base[k];
        }
        for (const [k, v] of Object.entries(alignmentPatch.set)) {
          if (k !== "summerBridge") base[k] = v;
        }
        return base;
      })();

      const summerBridgeMutation: boolean | null | undefined =
        alignmentPatch && alignmentPatch.ok
          ? alignmentPatch.clear.includes("summerBridge")
            ? null
            : alignmentPatch.set.summerBridge !== undefined
              ? alignmentPatch.set.summerBridge === "on"
              : undefined
          : undefined;

      const nextHolidayEffective = effectiveHolidayLearning(nextAlignment, tenantSettings);

      const endedPlanIds: string[] = [];
      let summerBridgePlansUpdated = 0;

      await db.transaction(async (tx: any) => {
        if (existing) {
          await tx
            .update(learnerSettings)
            .set({
              accommodations: body.accommodations ?? existing.accommodations,
              learningGoals: body.learningGoals ?? existing.learningGoals,
              notifications: body.notifications ?? existing.notifications,
              tutorPreferences: body.tutorPreferences ?? existing.tutorPreferences,
              alignmentPreferences: nextAlignment,
              updatedAt: new Date(),
              updatedBy: auth.sub,
            })
            .where(eq(learnerSettings.learnerId, learnerId));
        } else {
          await tx.insert(learnerSettings).values({
            learnerId,
            accommodations: body.accommodations ?? {},
            learningGoals: body.learningGoals ?? {},
            notifications: body.notifications ?? {},
            tutorPreferences: body.tutorPreferences ?? {},
            alignmentPreferences: nextAlignment,
            updatedBy: auth.sub,
          });
        }

        if (summerBridgeMutation !== undefined) {
          const sbRes = await writeSummerBridgeOptIn(tx, learnerId, summerBridgeMutation);
          summerBridgePlansUpdated = sbRes.plansUpdated;
        }

        // FAM-HOL (§18): when effective holidayLearning becomes "off", end any
        // unstarted (DRAFT / APPROVED) system-proposed holiday plans atomically;
        // ACTIVE / PAUSED plans stay untouched.
        if (nextHolidayEffective.holidayLearning === "off") {
          const pendingSystemPlans = await tx
            .select()
            .from(holidayLearningPlans)
            .where(
              and(
                eq(holidayLearningPlans.learnerId, learnerId),
                inArray(holidayLearningPlans.status, ["DRAFT", "APPROVED"]),
                sql`${holidayLearningPlans.sourceSnapshot} ->> 'proposedBy' = 'system'`,
              ),
            )
            .for("update");
          const now = new Date();
          for (const plan of pendingSystemPlans) {
            const fromStatus = String(plan.status);
            const prevSnap =
              plan.sourceSnapshot &&
              typeof plan.sourceSnapshot === "object" &&
              !Array.isArray(plan.sourceSnapshot)
                ? (plan.sourceSnapshot as Record<string, unknown>)
                : {};
            const prevLifecycle =
              prevSnap.lifecycle &&
              typeof prevSnap.lifecycle === "object" &&
              !Array.isArray(prevSnap.lifecycle)
                ? (prevSnap.lifecycle as Record<string, unknown>)
                : {};
            await tx
              .update(holidayLearningPlans)
              .set({
                status: "ENDED",
                completedAt: now,
                updatedAt: now,
                sourceSnapshot: {
                  ...prevSnap,
                  endedReason: "preference_disabled",
                  lifecycle: {
                    ...prevLifecycle,
                    endedAt: now.toISOString(),
                    endReason: "declined",
                    endedReason: "preference_disabled",
                  },
                },
              })
              .where(eq(holidayLearningPlans.id, plan.id));
            await tx
              .insert(holidayLearningProgressEvents)
              .values({
                tenantId: plan.tenantId ?? auth.tenantId ?? null,
                planId: plan.id,
                itemId: null,
                learnerId,
                eventType: "plan_ended",
                payload: {
                  from: fromStatus,
                  to: "ENDED",
                  actorId: auth.sub,
                  reason: "declined",
                  endedReason: "preference_disabled",
                  via: "holiday_learning_off",
                },
                idempotencyKey: `holiday-plan-ended|holiday_learning_off|${plan.id}`,
              })
              .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey });
            await appendAudit(tx, "audit_events", auditEvents, {
              tenantId: plan.tenantId ?? auth.tenantId ?? null,
              userId: auth.sub,
              onBehalfOfId: null,
              eventType: "HOLIDAY_PLAN_ARCHIVED",
              resourceType: "holiday_plan",
              resourceId: plan.id,
              details: {
                learnerId,
                callerRole: auth.role ?? "PARENT",
                from: fromStatus,
                to: "ENDED",
                reason: "declined",
                endedReason: "preference_disabled",
                via: "holiday_learning_off",
                planVersion: plan.planVersion,
                breakId: plan.breakId ?? null,
              },
              ipAddress: req.ip ?? null,
              userAgent: (req.headers?.["user-agent"] as string | undefined) ?? null,
            });
            endedPlanIds.push(String(plan.id));
          }
        }
      });

      await emitFamilyAudit({
        db,
        request: req,
        eventType: "PARENT_PREFERENCES_UPDATED",
        tenantId: auth.tenantId || null,
        learnerId,
        details: {
          surface: "learner_settings",
          ...(alignmentPatch && alignmentPatch.ok
            ? { alignment: { set: alignmentPatch.set, cleared: alignmentPatch.clear } }
            : {}),
          ...(summerBridgeMutation !== undefined ? { summerBridgePlansUpdated } : {}),
          ...(endedPlanIds.length > 0 ? { endedSystemHolidayPlanIds: endedPlanIds } : {}),
        },
      });
      const [[updated], summerBridgeState] = await Promise.all([
        db.select().from(learnerSettings).where(eq(learnerSettings.learnerId, learnerId)),
        safeReadSummerBridge(learnerId),
      ]);
      const summerBridgeEffective = effectiveSummerBridge(summerBridgeState);
      return {
        ...updated,
        alignmentPreferences: projectAlignmentPreferencesWithSummerBridge(
          updated?.alignmentPreferences ?? {},
          summerBridgeEffective,
        ),
        alignmentEffective: effectiveTeacherAlignment(updated?.alignmentPreferences ?? {}, tenantSettings),
        holidayLearningEffective: effectiveHolidayLearning(updated?.alignmentPreferences ?? {}, tenantSettings),
        summerBridgeEffective,
      };
    },
  );

  // The parent inbox is a merged feed: legacy `parent_notifications` rows
  // (milestones, progress, recommendations, brain_review etc.) plus the
  // newer `parent_in_app_notifications` rows the IEP Phase D pipeline
  // creates when a parent has `inApp: true` for a category. This way the
  // bell badge in the dashboard header reflects every unread item across
  // every learner, not just the per-learner Updates tab.
  app.get(
    "/api/family/inbox/:parentId",
    { schema: getInboxByParentIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { parentId } = req.params as { parentId: string };
      if (!isUuid(parentId) || !isUuid(auth.sub)) return { items: [], unreadCount: 0 };
      if (auth.sub !== parentId && auth.role !== "PLATFORM_ADMIN")
        return reply.code(403).send({ error: "Forbidden" });

      const { filter, limit: lim } = req.query as { filter?: string; limit?: string };
      const pageSize = Math.min(parseInt(lim || "50"), 100);
      const onlyUnread = filter === "unread";

      try {
        const legacyConds: any[] = [
          eq(parentNotifications.parentId, parentId),
          isNull(parentNotifications.dismissedAt),
        ];
        if (onlyUnread) legacyConds.push(isNull(parentNotifications.readAt));

        const iepConds: any[] = [eq(parentInAppNotifications.parentId, parentId)];
        if (onlyUnread) iepConds.push(isNull(parentInAppNotifications.readAt));

        const [legacyRows, iepRows, legacyUnread, iepUnread] = await Promise.all([
          db
            .select()
            .from(parentNotifications)
            .where(and(...legacyConds))
            .orderBy(desc(parentNotifications.createdAt))
            .limit(pageSize),
          db
            .select()
            .from(parentInAppNotifications)
            .where(and(...iepConds))
            .orderBy(desc(parentInAppNotifications.createdAt))
            .limit(pageSize),
          db
            .select({ count: sql<number>`count(*)` })
            .from(parentNotifications)
            .where(
              and(
                eq(parentNotifications.parentId, parentId),
                isNull(parentNotifications.readAt),
                isNull(parentNotifications.dismissedAt),
              ),
            ),
          db
            .select({ count: sql<number>`count(*)` })
            .from(parentInAppNotifications)
            .where(
              and(
                eq(parentInAppNotifications.parentId, parentId),
                isNull(parentInAppNotifications.readAt),
              ),
            ),
        ]);

        const legacyMapped = legacyRows.map((n: any) => ({
          id: n.id,
          source: "family" as const,
          parentId: n.parentId,
          learnerId: n.learnerId,
          type: n.type,
          title: n.title,
          body: n.body,
          actionUrl: n.actionUrl,
          urgency: n.urgency || "normal",
          readAt: n.readAt,
          dismissedAt: n.dismissedAt,
          createdAt: n.createdAt,
        }));
        const iepMapped = iepRows.map((n: any) => ({
          id: n.id,
          source: "iep" as const,
          parentId: n.parentId,
          learnerId: n.learnerId,
          // The inbox UI keys icons off `type`. Map every IEP category to the
          // existing iep_reminder visual so we don't have to teach the UI new
          // icons; the actual category is preserved on the row for clients
          // that care.
          type: "iep_reminder",
          category: n.category,
          title: n.title,
          body: n.body,
          actionUrl: n.link,
          urgency: "normal" as const,
          readAt: n.readAt,
          dismissedAt: null,
          createdAt: n.createdAt,
        }));

        const items = [...legacyMapped, ...iepMapped]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, pageSize);

        const unreadCount = Number(legacyUnread[0]?.count || 0) + Number(iepUnread[0]?.count || 0);
        return { items, unreadCount };
      } catch (_err) {
        return { items: [], unreadCount: 0 };
      }
    },
  );

  // Mark-read / dismiss accept either source. We look the id up in the
  // legacy table first (the common case — most parent inbox traffic still
  // flows through it), then fall back to the IEP in-app table. UUIDs are
  // globally unique so there's no realistic collision between the two.
  // For IEP rows, dismiss is treated as mark-read since the table has no
  // dismissed_at column — we don't want to block a parent from clearing
  // an item just because it came from the IEP pipeline.
  async function findInboxRow(notificationId: string) {
    if (!isUuid(notificationId)) return null;
    const [legacy] = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.id, notificationId));
    if (legacy) return { source: "family" as const, row: legacy };
    const [iep] = await db
      .select()
      .from(parentInAppNotifications)
      .where(eq(parentInAppNotifications.id, notificationId));
    if (iep) return { source: "iep" as const, row: iep };
    return null;
  }

  // audit-exempt(inbox read flag: per-user notification state flip, no
  // tenant data mutation)
  app.put(
    "/api/family/inbox/:notificationId/read",
    { schema: updateInboxByNotificationIdReadSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { notificationId } = req.params as { notificationId: string };

      const found = await findInboxRow(notificationId);
      if (!found) return reply.code(404).send({ error: "Not found" });
      if (found.row.parentId !== auth.sub && auth.role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({ error: "Forbidden" });
      }

      if (found.source === "family") {
        await db
          .update(parentNotifications)
          .set({ readAt: new Date() })
          .where(eq(parentNotifications.id, notificationId));
      } else {
        await db
          .update(parentInAppNotifications)
          .set({ readAt: new Date() })
          .where(eq(parentInAppNotifications.id, notificationId));
      }
      return { success: true };
    },
  );

  // audit-exempt(inbox dismiss flag: per-user notification state flip, no
  // tenant data mutation)
  app.put(
    "/api/family/inbox/:notificationId/dismiss",
    { schema: updateInboxByNotificationIdDismissSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { notificationId } = req.params as { notificationId: string };

      const found = await findInboxRow(notificationId);
      if (!found) return reply.code(404).send({ error: "Not found" });
      if (found.row.parentId !== auth.sub && auth.role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({ error: "Forbidden" });
      }

      if (found.source === "family") {
        await db
          .update(parentNotifications)
          .set({ dismissedAt: new Date() })
          .where(eq(parentNotifications.id, notificationId));
      } else {
        // IEP rows have no dismissed_at — mark read so they leave the
        // unread-only feed and the bell badge.
        await db
          .update(parentInAppNotifications)
          .set({ readAt: new Date() })
          .where(eq(parentInAppNotifications.id, notificationId));
      }
      return { success: true };
    },
  );

  app.get(
    "/api/family/activity-feed/:parentId",
    { schema: getActivityFeedByParentIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { parentId } = req.params as { parentId: string };
      if (!isUuid(parentId) || !isUuid(auth.sub)) return { activities: [], learners: [] };
      if (auth.sub !== parentId && auth.role !== "PLATFORM_ADMIN")
        return reply.code(403).send({ error: "Forbidden" });

      const { since } = req.query as { since?: string };
      let sinceDate: Date | null = null;
      if (since) {
        const parsed = new Date(since);
        if (!Number.isNaN(parsed.getTime())) {
          sinceDate = parsed;
        }
      }

      let parentLearners: Array<{ id: string; name: string }> = [];
      // D10: the learners this parent holds through a live co-parent seat
      // (not as learners.parent_id), each with that seat's own permission
      // profile. They join the roster marked `relationship: "co_parent"`;
      // owned learners are marked `relationship: "owner"`. A consumer that
      // mirrors guardianship must never treat a co-parent entry as a full
      // guardian (web guardian-scope-sync mirrors it limited to the profile).
      let coParentLearners: Array<{ id: string; name: string; relationship: "co_parent"; permissions: string[] }> = [];
      try {
        const directOwners = await runScoped(db, auth, (tx) =>
          tx
            .select({ id: learners.id, name: learners.name })
            .from(learners)
            .where(eq(learners.parentId, parentId)),
        );
        let verifiedRows: Array<{ id: string; name: string; status: string }> = [];
        try {
          verifiedRows = await runScoped(db, auth, (tx) =>
            tx
              .select({
                id: learners.id,
                name: learners.name,
                status: verifiedParentMemberships.status,
              })
              .from(verifiedParentMemberships)
              .innerJoin(learners, eq(verifiedParentMemberships.learnerId, learners.id))
              .where(eq(verifiedParentMemberships.userId, parentId)),
          );
        } catch (err: any) {
          if (err?.code !== "42P01") throw err;
        }
        const activeVerified = new Map<string, string>();
        const anyVerified = new Set<string>();
        for (const row of verifiedRows) {
          anyVerified.add(row.id);
          if (row.status === "active") activeVerified.set(row.id, row.name);
        }
        const merged = new Map<string, string>();
        for (const row of directOwners) {
          // If explicit verified_parent_memberships records exist for this (parent, learner)
          // and none are active, the ended product membership revokes direct-owner reads
          // even when learners.parent_id or a billing relationship remains.
          if (anyVerified.has(row.id) && !activeVerified.has(row.id)) continue;
          merged.set(row.id, row.name);
        }
        for (const [id, name] of activeVerified) {
          if (!merged.has(id)) merged.set(id, name);
        }
        parentLearners = Array.from(merged, ([id, name]) => ({ id, name }));
        const owned = new Set(parentLearners.map((l) => l.id));
        const seats: Array<{ id: string; name: string; profile: unknown }> = await runScoped(db, auth, (tx) =>
          tx
            .select({ id: learners.id, name: learners.name, profile: learnerParents.permissionProfile })
            .from(learnerParents)
            .innerJoin(learners, eq(learnerParents.learnerId, learners.id))
            .where(
              and(
                eq(learnerParents.userId, parentId),
                inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
                eq(learnerParents.isPrimary, false),
              ),
            ),
        );
        const seen = new Set<string>();
        for (const seat of seats) {
          if (owned.has(seat.id) || seen.has(seat.id)) continue;
          seen.add(seat.id);
          // The canonical seat decision (a revoked, removed, expired or
          // suspended seat or guardian grant for the same pair denies), the
          // same one every guardian-seat route uses.
          const decision = await resolveGuardianSeat(db, { sub: parentId, tenantId: auth.tenantId }, seat.id);
          if (!decision.allow) continue;
          coParentLearners.push({ id: seat.id, name: seat.name, relationship: "co_parent", permissions: coParentPermissions(seat.profile) });
        }
      } catch (err) {
        // D10: a roster read that failed is NOT an empty roster. Answering
        // 200 { learners: [] } made the web BFF (/api/parent/learners), the
        // guardian scope sync and the support inbox treat a database failure
        // as "this parent has no learners". Typed 503 instead, the shape the
        // other family-svc reads use for the same condition.
        familyRouteLog.logger.error({ err, parentId }, "parent roster read failed");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          source: "learner_roster",
          retryable: true,
        });
      }
      const learnerIds = parentLearners.map((l: { id: string; name: string }) => l.id);
      const roster = [
        ...parentLearners.map((l) => ({ ...l, relationship: "owner" as const })),
        ...coParentLearners,
      ];

      // The milestone feed stays the owner's: a co-parent seat's profile
      // decides what it may see, and no profile key grants the feed yet.
      if (learnerIds.length === 0) return { activities: [], learners: roster };

      const milestones: any[] = [];
      try {
        for (const lid of learnerIds) {
          const conditions: any[] = [eq(learnerMilestones.learnerId, lid)];
          if (sinceDate) conditions.push(sql`${learnerMilestones.createdAt} > ${sinceDate}`);
          const m = await db
            .select()
            .from(learnerMilestones)
            .where(and(...conditions))
            .orderBy(desc(learnerMilestones.createdAt))
            .limit(20);
          milestones.push(
            ...m.map((item: any) => ({
              ...item,
              learnerName: parentLearners.find((l: { id: string; name: string }) => l.id === lid)
                ?.name,
            })),
          );
        }
      } catch (err) {
        familyRouteLog.logger.error({ err, parentId }, "Failed to build parent activity feed");
        return { activities: [], learners: roster };
      }

      milestones.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return { activities: milestones.slice(0, 20), learners: roster };
    },
  );

  app.get(
    "/api/family/milestones/:learnerId",
    { schema: getMilestonesByLearnerIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { learnerId } = req.params as { learnerId: string };
      // READ (decision 3, workstream G): milestones, badges and the streak
      // are the learner's activity feed — ACTIVITY_READ.
      const readDecision = await verifyLearnerAccess(db, auth, learnerId, ACTIVITY_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const milestones = await db
        .select()
        .from(learnerMilestones)
        .where(eq(learnerMilestones.learnerId, learnerId))
        .orderBy(desc(learnerMilestones.createdAt));

      const badges = await db
        .select()
        .from(learnerBadges)
        .where(eq(learnerBadges.learnerId, learnerId))
        .orderBy(desc(learnerBadges.earnedAt));

      const [streak] = await db
        .select()
        .from(learnerStreaks)
        .where(eq(learnerStreaks.learnerId, learnerId));

      return { milestones, badges, streak: streak || { currentStreak: 0, longestStreak: 0 } };
    },
  );

  app.get(
    "/api/family/streaks/:learnerId",
    { schema: getStreaksByLearnerIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { learnerId } = req.params as { learnerId: string };
      // READ (decision 3, workstream G): the streak is engagement — PROGRESS_READ.
      const readDecision = await verifyLearnerAccess(db, auth, learnerId, PROGRESS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const [streak] = await db
        .select()
        .from(learnerStreaks)
        .where(eq(learnerStreaks.learnerId, learnerId));
      return streak || { learnerId, currentStreak: 0, longestStreak: 0, lastActiveDate: null };
    },
  );

  app.get(
    "/api/family/summary/:parentId",
    { schema: getSummaryByParentIdSchema },
    async (req: any, reply: any) => {
      const auth = await authenticateRequest(req, reply);
      if (!auth) return;
      const { parentId } = req.params as { parentId: string };
      if (!isUuid(parentId) || !isUuid(auth.sub)) return { parent: null, learners: [] };
      if (auth.sub !== parentId && auth.role !== "PLATFORM_ADMIN")
        return reply.code(403).send({ error: "Forbidden" });

      let parent: { lastDashboardVisit: Date | null; name: string | null } | undefined;
      let parentLearners: ParentLearnerRow[] = [];
      try {
        const scopedRows = await runScoped(db, auth, async (tx) => {
          const [p] = await tx
            .select({ lastDashboardVisit: users.lastDashboardVisit, name: users.name })
            .from(users)
            .where(eq(users.id, parentId));
          const ls = (await tx
            .select()
            .from(learners)
            .where(eq(learners.parentId, parentId))) as ParentLearnerRow[];
          return { p, ls };
        });
        parent = scopedRows.p;
        parentLearners = scopedRows.ls;
      } catch (_err) {
        return { parent: null, learners: [] };
      }

      const learnerIds = parentLearners.map((learner) => learner.id);
      let learnerSummaries: ParentLearnerRow[] = [];
      try {
        learnerSummaries = await Promise.all(
          parentLearners.map(async (l) => {
            const [streak] = await db
              .select()
              .from(learnerStreaks)
              .where(eq(learnerStreaks.learnerId, l.id));
            const [badge_count] = await db
              .select({ count: sql<number>`count(*)` })
              .from(learnerBadges)
              .where(eq(learnerBadges.learnerId, l.id));
            const recentMilestones = await db
              .select()
              .from(learnerMilestones)
              .where(eq(learnerMilestones.learnerId, l.id))
              .orderBy(desc(learnerMilestones.createdAt))
              .limit(3);

            return {
              ...l,
              streak: streak || { currentStreak: 0, longestStreak: 0 },
              badgeCount: Number(badge_count?.count || 0),
              recentMilestones,
            };
          }),
        );
      } catch (err) {
        familyRouteLog.logger.error({ err, parentId }, "Failed to build parent summary");
        learnerSummaries = parentLearners.map((l) => ({
          ...l,
          streak: { currentStreak: 0, longestStreak: 0 },
          badgeCount: 0,
          recentMilestones: [],
        }));
      }

      let activeTutors = 0;
      let sessionsThisWeek = 0;
      if (learnerIds.length > 0) {
        try {
          const states = await db
            .select({ activeTutors: brainStates.activeTutors })
            .from(brainStates)
            .where(inArray(brainStates.learnerId, learnerIds));
          const tutorIds = new Set<string>();
          for (const state of states) {
            const tutors = Array.isArray(state.activeTutors) ? state.activeTutors : [];
            for (const tutor of tutors) {
              if (typeof tutor === "string" && tutor.trim().length > 0) {
                tutorIds.add(tutor);
              }
            }
          }
          activeTutors = tutorIds.size;
        } catch (err) {
          familyRouteLog.logger.error({ err, parentId }, "Failed to build parent active tutors summary");
        }

        try {
          const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
          const [sessionCount] = await db
            .select({ count: sql<number>`count(*)` })
            .from(lessonRuns)
            .where(
              and(
                inArray(lessonRuns.learnerId, learnerIds),
                sql`${lessonRuns.createdAt} >= ${weekStart}`,
              ),
            );
          sessionsThisWeek = Number(sessionCount?.count || 0);
        } catch (err) {
          familyRouteLog.logger.error({ err, parentId }, "Failed to build parent session summary");
        }
      }

      try {
        await runScoped(db, auth, (tx) =>
          tx.update(users).set({ lastDashboardVisit: new Date() }).where(eq(users.id, parentId)),
        );
      } catch (_err) {
        // Ignore non-critical update failures so dashboard data can still be returned.
      }

      return {
        parent: { name: parent?.name, lastDashboardVisit: parent?.lastDashboardVisit },
        learners: learnerSummaries,
        summary: {
          activeTutors,
          sessionsThisWeek,
        },
      };
    },
  );
}
