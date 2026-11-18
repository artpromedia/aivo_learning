import { and, eq } from "drizzle-orm";
import { TodayIdSchema } from "@aivo/tutor-surface-protocol";
import type { Db } from "../../db/client";
import type { Actor } from "../../core/rbac";
import { fail, ok } from "../../core/http";
import * as s from "../../db/schema";

export interface PlanOperation {
  planId: string;
  itemId: string;
  clientOpId?: string;
  eventType: "started" | "chosen";
  choiceId?: string;
}

export function validPlanOperation(operation: PlanOperation): boolean {
  return [operation.planId, operation.itemId, operation.clientOpId, operation.choiceId]
    .filter((value) => value !== undefined)
    .every((value) => TodayIdSchema.safeParse(value).success);
}

export function matchesPlanOperation(
  event: {
    learnerId: string;
    planId: string;
    itemId: string;
    eventType: string;
    payload: unknown;
  },
  learnerId: string,
  operation: PlanOperation,
): boolean {
  if (
    event.learnerId !== learnerId ||
    event.planId !== operation.planId ||
    event.itemId !== operation.itemId ||
    event.eventType !== operation.eventType
  ) {
    return false;
  }
  if (!event.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) {
    return false;
  }
  const payload = event.payload as Record<string, unknown>;
  if (operation.eventType === "started") {
    const keys = Object.keys(payload).filter((k) => k !== "occurrenceId");
    return keys.length === 0;
  }
  const keys = Object.keys(payload).filter((k) => k !== "occurrenceId");
  return keys.length === 1 && payload.choiceId === operation.choiceId;
}

export async function replayPlanOperation(db: Db, actor: Actor, operation: PlanOperation) {
  if (!operation.clientOpId) return null;
  const [event] = await db
    .select()
    .from(s.webAdaptivePlanEvents)
    .where(
      and(
        eq(s.webAdaptivePlanEvents.tenantId, actor.tenantId),
        eq(s.webAdaptivePlanEvents.clientOpId, operation.clientOpId),
      ),
    );
  if (!event) return null;
  if (!matchesPlanOperation(event, actor.id, operation)) {
    return fail("CONFLICT", "Operation identity is already bound to another command", 409);
  }
  const payload = (event.payload ?? {}) as { occurrenceId?: string };
  return ok({
    receipt: {
      id: "OP-" + event.id,
      kind: operation.eventType === "started" ? "plan.item.start" : "plan.item.choose",
      actor: "learner",
      at: event.createdAt.toISOString(),
      ...(typeof payload.occurrenceId === "string" ? { occurrenceId: payload.occurrenceId } : {}),
    },
  });
}

export function withinOriginalCivilDay(payload: unknown, now: Date): boolean {
  if (!payload || typeof payload !== "object") return false;
  const { start, end } = payload as { start?: unknown; end?: unknown };
  if (typeof start !== "string" || typeof end !== "string") return false;
  const from = Date.parse(start);
  const until = Date.parse(end);
  return (
    Number.isFinite(from) &&
    Number.isFinite(until) &&
    until > from &&
    now.getTime() >= from &&
    now.getTime() < until
  );
}

export async function planOperationIsCurrent(
  db: Db,
  actor: Actor,
  planId: string,
  now = new Date(),
): Promise<boolean> {
  const [context] = await db
    .select()
    .from(s.webAdaptivePlanEvents)
    .where(
      and(
        eq(s.webAdaptivePlanEvents.tenantId, actor.tenantId),
        eq(s.webAdaptivePlanEvents.learnerId, actor.id),
        eq(s.webAdaptivePlanEvents.planId, planId),
        eq(s.webAdaptivePlanEvents.eventType, "civil_day_context"),
      ),
    );
  return withinOriginalCivilDay(context?.payload, now);
}
