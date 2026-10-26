/**
 * BX08 item 5 — parent notifications for the holiday-plan lifecycle the
 * system drives (proposed 7 days before a break, activated on its first day,
 * ended on the first school day).
 *
 * Two rails, both exactly-once per (plan, kind):
 *   1. an in-app `parent_notifications` row, guarded by a progress-event key
 *      `holiday-notify|<kind>|<planId>` in the SAME transaction (a replayed
 *      tick inserts neither the guard nor a second row);
 *   2. a durable `email_outbox` row (curriculum-notify.ts pattern,
 *      dedupeKey `holiday-plan|<kind>|<planId>`, onConflictDoNothing).
 *      comms-svc has no `holiday_plan_update` template yet (coordinator
 *      follow-up): its outbox worker will try the alias and dead-letter it
 *      visibly until the template lands — the in-app row is today's delivery.
 *
 * Copy is plain adult language: it names the break and dates and says what
 * the parent can do. It never says "the AI" and never makes a claim the
 * server did not decide.
 */
import { eq } from "drizzle-orm";
import { emailOutbox, holidayLearningProgressEvents, parentNotifications, users } from "@aivo/db";

export type HolidayNotifyKind = "proposed" | "activated" | "ended";

export interface HolidayNotifyArgs {
  kind: HolidayNotifyKind;
  planId: string;
  learnerId: string;
  parentId: string | null;
  tenantId: string | null;
  learnerFirstName?: string | null;
  breakName: string | null;
  startDate: string;
  endDate: string;
  /** For "proposed": automatic | ask_me — decides what the copy promises. */
  holidayLearning?: "automatic" | "ask_me" | null;
  /**
   * For "ended": true only when the break came from a school calendar and the
   * learner returns to school terms — the only case where the server decided
   * "school is back". A family learning period or a term-less calendar gets
   * neutral copy.
   */
  schoolBreak?: boolean;
}

export interface HolidayNotifyResult {
  inApp: "created" | "duplicate" | "skipped" | "failed";
  email: "queued" | "duplicate" | "skipped" | "failed";
}

/** Progress-event types the guard rows reuse (the vocabulary is closed). */
const GUARD_EVENT_TYPE: Record<HolidayNotifyKind, string> = {
  proposed: "plan_drafted",
  activated: "plan_activated",
  ended: "plan_ended",
};

function humanDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" }).format(d);
}

/** Adult-facing title + body for one lifecycle notice. Pure (tested). */
export function holidayNotificationCopy(args: HolidayNotifyArgs): { title: string; body: string } {
  const child = (args.learnerFirstName ?? "").trim() || "your child";
  const brk = (args.breakName ?? "").trim() || "the school break";
  const range = `${humanDate(args.startDate)} – ${humanDate(args.endDate)}`;
  if (args.kind === "proposed") {
    const next =
      args.holidayLearning === "automatic"
        ? `It will start on ${humanDate(args.startDate)} unless you decline it. You can review it, change it, or decline it before then.`
        : `It will only start if you approve it. You can review it, change it, approve it, or decline it.`;
    return {
      title: `A ${brk} learning plan is ready for ${child}`,
      body: `We drafted a light learning plan for ${child} for ${brk} (${range}). ${next}`,
    };
  }
  if (args.kind === "activated") {
    return {
      title: `${child}'s ${brk} learning plan has started`,
      body: `The ${brk} plan (${range}) is now active. You can pause it, change it, or end it at any time.`,
    };
  }
  if (args.schoolBreak === true) {
    return {
      title: `${child}'s ${brk} learning plan has ended`,
      body: `School is back, so the ${brk} plan (${range}) has ended and ${child}'s lessons follow the school schedule again.`,
    };
  }
  const period = (args.breakName ?? "").trim() || "learning period";
  return {
    title: `${child}'s ${period} learning plan has ended`,
    body: `The ${period} plan (${range}) has ended.`,
  };
}

export async function notifyHolidayPlan(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  args: HolidayNotifyArgs,
): Promise<HolidayNotifyResult> {
  const result: HolidayNotifyResult = { inApp: "skipped", email: "skipped" };
  if (!args.parentId) return result;
  const copy = holidayNotificationCopy(args);
  const actionUrl = `/parent/learners/${args.learnerId}/holiday`;
  const type = `holiday_plan_${args.kind}`;

  try {
    result.inApp = await db.transaction(async (tx: any) => {
      const claimed = await tx
        .insert(holidayLearningProgressEvents)
        .values({
          tenantId: args.tenantId,
          planId: args.planId,
          itemId: null,
          learnerId: args.learnerId,
          eventType: GUARD_EVENT_TYPE[args.kind],
          payload: { notification: type, actorId: "system" },
          idempotencyKey: `holiday-notify|${args.kind}|${args.planId}`,
        })
        .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey })
        .returning({ id: holidayLearningProgressEvents.id });
      if (claimed.length === 0) return "duplicate" as const;
      await tx.insert(parentNotifications).values({
        parentId: args.parentId,
        learnerId: args.learnerId,
        type,
        title: copy.title.slice(0, 500),
        body: copy.body,
        actionUrl,
        urgency: "normal",
      });
      return "created" as const;
    });
  } catch (err: any) {
    log.warn({ err: err?.message, planId: args.planId, kind: args.kind }, "holiday plan in-app notice failed");
    result.inApp = "failed";
  }

  try {
    const [parent] = await db.select({ email: users.email }).from(users).where(eq(users.id, args.parentId)).limit(1);
    const to = typeof parent?.email === "string" ? parent.email.trim() : "";
    if (!to) return result;
    const rows = await db
      .insert(emailOutbox)
      .values({
        dedupeKey: `holiday-plan|${args.kind}|${args.planId}`,
        sendKind: "template",
        toEmail: to,
        templateAlias: "holiday_plan_update",
        templateModel: {
          kind: args.kind,
          title: copy.title,
          body: copy.body,
          learnerName: (args.learnerFirstName ?? "").trim() || null,
          breakName: args.breakName,
          startDate: args.startDate,
          endDate: args.endDate,
          actionUrl,
        },
        tag: "holiday_plan_update",
        metadata: { learnerId: args.learnerId, planId: args.planId, kind: args.kind },
        tenantId: args.tenantId,
        status: "pending",
      } as any)
      .onConflictDoNothing()
      .returning({ id: emailOutbox.id });
    result.email = rows.length > 0 ? "queued" : "duplicate";
  } catch (err: any) {
    log.warn({ err: err?.message, planId: args.planId, kind: args.kind }, "holiday plan email outbox write failed");
    result.email = "failed";
  }
  return result;
}
