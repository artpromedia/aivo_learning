/**
 * Holiday-learning domain operations (syllabus-sync WS10/11) — the shared
 * primitives behind the family-svc parent lifecycle routes and any learner
 * surface that marks activities.
 *
 * Both operations run in ONE transaction with row locks so a race becomes a
 * serialized decision, never partial state:
 *
 *   markHolidayPlanItem     item mark (start/complete/skip/move), idempotent
 *                           via the progress-event unique idempotency_key —
 *                           a replay returns the prior state without
 *                           double-marking. Only ACTIVE plans accept marks;
 *                           completed items are immutable.
 *   transitionHolidayPlan   lifecycle move validated by the contract's
 *                           canTransitionHolidayPlan, with optimistic
 *                           concurrency on plan_version, lifecycle timestamp
 *                           stamps, a progress event, and an audit-chain row.
 *
 * Vocabulary mirrors @aivo/aivo-intelligence-contracts `holiday-plan.ts`
 * exactly; the status strings here never diverge from the contract.
 *
 * The family's summer-bridge opt-in (FX08 §5.1) lives here too:
 *
 *   readSummerBridgeOptIn   the TS twin of brain-svc `summer_bridge_opted_in`
 *                           (one SELECT).
 *   writeSummerBridgeOptIn  the two columns brain's resolver reads, each
 *                           written by one atomic UPDATE.
 */
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  canTransitionHolidayPlan,
  type HolidayPlanStatus,
  type HolidayProgressEventType,
} from "@aivo/aivo-intelligence-contracts";
import {
  holidayLearningPlanItems,
  holidayLearningPlans,
  holidayLearningProgressEvents,
} from "./schema/holiday-learning.js";
import { learners } from "./schema/learners.js";
import { learnerPacingPlans } from "./schema/pacing.js";
import { auditEvents } from "./schema/audit.js";
import { appendAudit } from "./audit-append.js";
import { enqueueAdaptiveEvent } from "./adaptive-outbox.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type HolidayItemMarkAction = "start" | "complete" | "skip" | "move";

export interface MarkHolidayPlanItemInput {
  itemId: string;
  planId: string;
  learnerId: string;
  tenantId: string | null;
  action: HolidayItemMarkAction;
  /** Required for action "move": the date the activity lands on. */
  movedToDate?: string | null;
  /** Client-stable replay anchor (offline queues re-send with the same key). */
  idempotencyKey: string;
  actorKind: "learner" | "parent";
}

export type MarkHolidayPlanItemFailureCode =
  | "plan_not_found"
  | "plan_not_active"
  | "item_not_found"
  | "item_already_completed"
  | "moved_to_date_required";

export type MarkHolidayPlanItemOutcome =
  | {
      ok: true;
      itemId: string;
      /** Item status after the mark (or the unchanged prior state on replay). */
      itemStatus: string;
      plannedDate: string | null;
      /** True when the idempotency key had already been consumed. */
      replay: boolean;
    }
  | { ok: false; code: MarkHolidayPlanItemFailureCode; message: string };

const MARK_EVENT_TYPES: Record<HolidayItemMarkAction, HolidayProgressEventType> = {
  start: "item_started",
  complete: "item_completed",
  skip: "item_skipped",
  move: "item_moved",
};

function dateStr(value: unknown): string | null {
  if (value == null) return null;
  const s =
    typeof value === "string"
      ? value
      : value instanceof Date
        ? value.toISOString()
        : String(value);
  return s.slice(0, 10);
}

/**
 * Mark one plan item. Idempotent: the progress-event unique idempotency_key
 * is claimed first (onConflictDoNothing) — a replayed request observes the
 * conflict and returns the item's current state without re-applying the mark.
 * Completed items are immutable: a second "complete" is an idempotent no-op;
 * any other action on a completed item is rejected.
 */
export async function markHolidayPlanItem(
  db: DbLike,
  input: MarkHolidayPlanItemInput,
): Promise<MarkHolidayPlanItemOutcome> {
  if (input.action === "move" && !(input.movedToDate && ISO_DATE.test(input.movedToDate))) {
    return {
      ok: false,
      code: "moved_to_date_required",
      message: "movedToDate (YYYY-MM-DD) is required to move an activity",
    };
  }
  return await db.transaction(async (tx: DbLike): Promise<MarkHolidayPlanItemOutcome> => {
    const [plan] = await tx
      .select()
      .from(holidayLearningPlans)
      .where(eq(holidayLearningPlans.id, input.planId))
      .for("update");
    if (!plan || (input.tenantId !== null && plan.tenantId !== null && plan.tenantId !== input.tenantId)) {
      return { ok: false, code: "plan_not_found", message: "Plan not found" };
    }
    if (plan.status !== "ACTIVE") {
      return {
        ok: false,
        code: "plan_not_active",
        message: `A ${plan.status} plan does not accept activity marks`,
      };
    }
    const [item] = await tx
      .select()
      .from(holidayLearningPlanItems)
      .where(eq(holidayLearningPlanItems.id, input.itemId))
      .for("update");
    if (!item || item.planId !== input.planId) {
      return { ok: false, code: "item_not_found", message: "Activity not found on this plan" };
    }

    if (item.status === "completed") {
      if (input.action === "complete") {
        // Immutable-once-complete: re-completing changes nothing and succeeds.
        return {
          ok: true,
          itemId: item.id,
          itemStatus: "completed",
          plannedDate: dateStr(item.plannedDate),
          replay: true,
        };
      }
      return {
        ok: false,
        code: "item_already_completed",
        message: "A completed activity cannot be changed",
      };
    }

    // Claim the idempotency key BEFORE mutating — a replay conflicts here and
    // returns the prior state with zero side effects.
    const eventRows = await tx
      .insert(holidayLearningProgressEvents)
      .values({
        tenantId: input.tenantId ?? plan.tenantId ?? null,
        planId: plan.id,
        itemId: item.id,
        learnerId: input.learnerId,
        eventType: MARK_EVENT_TYPES[input.action],
        payload: {
          action: input.action,
          actorKind: input.actorKind,
          previousStatus: item.status,
          movedToDate: input.movedToDate ?? null,
        },
        idempotencyKey: input.idempotencyKey,
      })
      .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey })
      .returning({ id: holidayLearningProgressEvents.id });
    if (eventRows.length === 0) {
      return {
        ok: true,
        itemId: item.id,
        itemStatus: item.status,
        plannedDate: dateStr(item.plannedDate),
        replay: true,
      };
    }

    const now = new Date();
    let itemStatus: string = item.status;
    let plannedDate = dateStr(item.plannedDate);
    if (input.action === "complete") {
      itemStatus = "completed";
      await tx
        .update(holidayLearningPlanItems)
        .set({ status: "completed", completedAt: now, updatedAt: now })
        .where(eq(holidayLearningPlanItems.id, item.id));
      // Announce completion on the outbox rail in the SAME tx: the event
      // exists iff the mark committed; the key makes cross-call replays no-op.
      await enqueueAdaptiveEvent(tx, {
        tenantId: input.tenantId ?? plan.tenantId ?? null,
        learnerId: input.learnerId,
        eventType: "holiday.item.completed",
        aggregateType: "holiday_learning_plan_item",
        aggregateId: item.id,
        payload: {
          itemId: item.id,
          planId: plan.id,
          learnerId: input.learnerId,
          subject: item.subject,
          activityType: item.activityType,
          minutes: item.minutes,
          plannedDate,
          actorKind: input.actorKind,
        },
        sourceService: "family-svc",
        audience: "family-svc",
        targetPath: "/api/family/internal/holiday-progress",
        idempotencyKey: `holiday-item-completed|${item.id}`,
      });
    } else if (input.action === "skip") {
      itemStatus = "skipped";
      await tx
        .update(holidayLearningPlanItems)
        .set({ status: "skipped", updatedAt: now })
        .where(eq(holidayLearningPlanItems.id, item.id));
    } else if (input.action === "move") {
      itemStatus = "moved";
      plannedDate = input.movedToDate as string;
      await tx
        .update(holidayLearningPlanItems)
        .set({
          status: "moved",
          movedFromDate: dateStr(item.plannedDate),
          plannedDate: input.movedToDate,
          updatedAt: now,
        })
        .where(eq(holidayLearningPlanItems.id, item.id));
    }
    // "start" records the progress event only — the contract has no persisted
    // in-progress item state, so status stays "planned" until an outcome mark.

    return { ok: true, itemId: item.id, itemStatus, plannedDate, replay: false };
  });
}

export interface TransitionHolidayPlanInput {
  planId: string;
  tenantId: string | null;
  to: HolidayPlanStatus;
  actorId: string;
  actorRole?: string | null;
  /** Optimistic concurrency: reject when the stored plan_version differs. */
  expectedVersion?: number;
  /** Extra audit detail (e.g. reminderPreference on approve). */
  details?: Record<string, unknown>;
  requestContext?: { ip?: string | null; userAgent?: string | null };
}

export type TransitionHolidayPlanFailureCode =
  | "plan_not_found"
  | "invalid_transition"
  | "version_conflict";

export type TransitionHolidayPlanOutcome =
  | {
      ok: true;
      planId: string;
      from: HolidayPlanStatus;
      status: HolidayPlanStatus;
      planVersion: number;
      /** True when the plan was already in the requested status. */
      idempotent: boolean;
    }
  | {
      ok: false;
      code: TransitionHolidayPlanFailureCode;
      message: string;
      from?: HolidayPlanStatus;
      currentVersion?: number;
    };

const TRANSITION_EVENT_TYPES: Partial<
  Record<HolidayPlanStatus, HolidayProgressEventType>
> = {
  APPROVED: "plan_approved",
  PAUSED: "plan_paused",
  ENDED: "plan_ended",
  DRAFT: "plan_edited",
};

const TRANSITION_AUDIT_TYPES: Partial<Record<HolidayPlanStatus, string>> = {
  APPROVED: "HOLIDAY_PLAN_APPROVED",
  PAUSED: "HOLIDAY_PLAN_PAUSED",
  ENDED: "HOLIDAY_PLAN_ARCHIVED",
  DRAFT: "HOLIDAY_PLAN_EDITED",
};

/**
 * Move a plan through the contract lifecycle. Same-status calls are
 * idempotent successes; anything the contract's transition matrix forbids is
 * rejected. Stamps the approval/activated/paused/completed timestamps,
 * writes the matching progress event, and appends an audit-chain row — all
 * inside one transaction with the plan row locked.
 */
export async function transitionHolidayPlan(
  db: DbLike,
  input: TransitionHolidayPlanInput,
): Promise<TransitionHolidayPlanOutcome> {
  return await db.transaction(async (tx: DbLike): Promise<TransitionHolidayPlanOutcome> => {
    const [plan] = await tx
      .select()
      .from(holidayLearningPlans)
      .where(eq(holidayLearningPlans.id, input.planId))
      .for("update");
    if (!plan || (input.tenantId !== null && plan.tenantId !== null && plan.tenantId !== input.tenantId)) {
      return { ok: false, code: "plan_not_found", message: "Plan not found" };
    }
    const from = plan.status as HolidayPlanStatus;
    if (input.expectedVersion !== undefined && plan.planVersion !== input.expectedVersion) {
      return {
        ok: false,
        code: "version_conflict",
        message: "The plan changed since you loaded it — reload and retry",
        from,
        currentVersion: plan.planVersion,
      };
    }
    if (from === input.to) {
      return { ok: true, planId: plan.id, from, status: from, planVersion: plan.planVersion, idempotent: true };
    }
    if (!canTransitionHolidayPlan(from, input.to)) {
      return {
        ok: false,
        code: "invalid_transition",
        message: `A ${from} plan cannot move to ${input.to}`,
        from,
      };
    }

    const now = new Date();
    const patch: Record<string, unknown> = { status: input.to, updatedAt: now };
    if (input.to === "APPROVED") {
      patch.parentApprovedBy = input.actorId;
      patch.parentApprovedAt = now;
    } else if (input.to === "ACTIVE") {
      patch.activatedAt = plan.activatedAt ?? now;
    } else if (input.to === "PAUSED") {
      patch.pausedAt = now;
    } else if (input.to === "ENDED") {
      patch.completedAt = now;
    }
    await tx.update(holidayLearningPlans).set(patch).where(eq(holidayLearningPlans.id, plan.id));

    // ACTIVE is reached both by first activation and by resume — the event
    // name reflects which one actually happened.
    const eventType: HolidayProgressEventType =
      input.to === "ACTIVE"
        ? from === "PAUSED"
          ? "plan_resumed"
          : "plan_activated"
        : (TRANSITION_EVENT_TYPES[input.to] as HolidayProgressEventType);
    await tx.insert(holidayLearningProgressEvents).values({
      tenantId: plan.tenantId ?? null,
      planId: plan.id,
      itemId: null,
      learnerId: plan.learnerId,
      eventType,
      payload: { from, to: input.to, actorId: input.actorId, ...(input.details ?? {}) },
      // Transitions are serialized by the row lock + matrix validation; the
      // key only needs uniqueness, not replay collapse.
      idempotencyKey: `holiday-plan-transition|${plan.id}|${eventType}|${randomUUID()}`,
    });

    const auditEventType =
      input.to === "ACTIVE"
        ? from === "PAUSED"
          ? "HOLIDAY_PLAN_RESUMED"
          : "HOLIDAY_PLAN_ACTIVATED"
        : (TRANSITION_AUDIT_TYPES[input.to] as string);
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: plan.tenantId ?? null,
      userId: input.actorId,
      onBehalfOfId: null,
      eventType: auditEventType,
      resourceType: "holiday_plan",
      resourceId: plan.id,
      details: {
        learnerId: plan.learnerId,
        callerRole: input.actorRole ?? null,
        from,
        to: input.to,
        planVersion: plan.planVersion,
        breakId: plan.breakId ?? null,
        ...(input.details ?? {}),
      },
      ipAddress: input.requestContext?.ip ?? null,
      userAgent: input.requestContext?.userAgent ?? null,
    });

    return { ok: true, planId: plan.id, from, status: input.to, planVersion: plan.planVersion, idempotent: false };
  });
}

// ---------------------------------------------------------------------------
// Summer bridge opt-in (FX08 §5.1)
// ---------------------------------------------------------------------------

/** The learner's summer-bridge opt-in as brain-svc's resolver reads it. */
export interface SummerBridgeOptInState {
  /** Effective opt-in: `explicit === true || anyActivePlan`. */
  on: boolean;
  /**
   * `learners.curriculum_alignment.summer_bridge_opt_in` when it is a JSON
   * boolean; null when the key is absent or holds anything else.
   */
  explicit: boolean | null;
  /** Some `learner_pacing_plans` row with `status = 'active'` has `opt_in_summer_bridge`. */
  anyActivePlan: boolean;
}

/**
 * The summer-bridge opt-in, read by brain-svc's one rule
 * (`curriculum_resolver.summer_bridge_opted_in`, and the
 * `GET …/pacing/summer-bridge` read): on when the learner default
 * `curriculum_alignment.summer_bridge_opt_in` is `true` OR any ACTIVE pacing
 * plan has `opt_in_summer_bridge`. Next-grade work is never inferred: a
 * missing key, a non-boolean value or an unknown learner reads off. One
 * SELECT, so both halves come from the same snapshot.
 */
export async function readSummerBridgeOptIn(db: DbLike, learnerId: string): Promise<SummerBridgeOptInState> {
  // The correlated subquery is written with an explicit alias and a
  // table-qualified outer reference: drizzle renders a single-table select's
  // column interpolations unqualified ("learner_id" = "id"), which inside the
  // subquery would compare the plan row with itself.
  const [row] = await db
    .select({
      explicit: sql<boolean | null>`case when jsonb_typeof(${learners.curriculumAlignment} -> 'summer_bridge_opt_in') = 'boolean'
        then (${learners.curriculumAlignment} ->> 'summer_bridge_opt_in')::boolean end`,
      anyActivePlan: sql<boolean>`exists (
        select 1 from learner_pacing_plans p
        where p.learner_id = learners.id
          and p.status = 'active'
          and p.opt_in_summer_bridge)`,
    })
    .from(learners)
    .where(eq(learners.id, learnerId));
  const explicit = typeof row?.explicit === "boolean" ? row.explicit : null;
  const anyActivePlan = row?.anyActivePlan === true;
  return { on: explicit === true || anyActivePlan, explicit, anyActivePlan };
}

/**
 * Set (`true` / `false`) or clear (`null`) the family's summer-bridge
 * opt-in in the two places brain-svc's resolver reads, mirroring brain
 * `set_summer_bridge_opt_in` (same statement order: plans, then learner):
 *
 *   1. every ACTIVE `learner_pacing_plans` row of the learner gets
 *      `opt_in_summer_bridge = value` (`false` when clearing);
 *   2. `learners.curriculum_alignment` gets `summer_bridge_opt_in = value`
 *      merged in (`||`), or the key removed (`-`) when clearing; the platform
 *      default is then off. Plans generated later inherit this flag.
 *
 * Each write is ONE atomic UPDATE whose new value is computed from the row's
 * current value, never a read-modify-write in TypeScript: assessment-svc
 * merges into `curriculum_alignment` too, and a stale read here would erase
 * its keys. A stored value that is not a JSON object is replaced by
 * `{summer_bridge_opt_in}` on a set (brain's `||` would turn it into an
 * array) and left untouched on a clear. Pass the caller's transaction so the
 * two writes commit with the settings row; archived plans are untouched.
 */
export async function writeSummerBridgeOptIn(
  tx: DbLike,
  learnerId: string,
  value: boolean | null,
): Promise<{ plansUpdated: number }> {
  if (value !== true && value !== false && value !== null) {
    throw new TypeError("writeSummerBridgeOptIn: value must be true, false or null");
  }
  const plans = await tx
    .update(learnerPacingPlans)
    .set({ optInSummerBridge: value === true, updatedAt: sql`now()` })
    .where(and(eq(learnerPacingPlans.learnerId, learnerId), eq(learnerPacingPlans.status, "active")))
    .returning({ id: learnerPacingPlans.id });
  const alignment = learners.curriculumAlignment;
  await tx
    .update(learners)
    .set({
      curriculumAlignment:
        value === null
          ? sql`case when jsonb_typeof(${alignment}) = 'object'
              then ${alignment} - 'summer_bridge_opt_in' else ${alignment} end`
          : sql`(case when jsonb_typeof(${alignment}) = 'object' then ${alignment} else '{}'::jsonb end)
              || jsonb_build_object('summer_bridge_opt_in', ${value}::boolean)`,
      updatedAt: sql`now()`,
    })
    .where(eq(learners.id, learnerId));
  return { plansUpdated: plans.length };
}
