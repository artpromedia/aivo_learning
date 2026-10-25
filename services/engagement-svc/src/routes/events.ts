import { FastifyInstance } from "fastify";
import { eq, sql, desc } from "drizzle-orm";
import { xpEvents, streaks, badges, virtualCurrency } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitEngagementAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/learner-access.js";

/**
 * Sprint 6.1 (Gap #8) — canonical event ingestion + learner-state read.
 *
 * The pre-Sprint-6 surface area (xp.ts / shop.ts / quests.ts) is wide,
 * with one POST per ledger. The web + mobile clients only need two
 * things to render the home-page hero (XP/level/streak/badges):
 *
 *   POST /api/engagement/events
 *     Body: { learnerId, type, payload }
 *       - type: streak_day is the client-reportable ping (moves the
 *         timezone-aware streak, mints no XP). lesson_completed /
 *         quest_finished / badge_earned are server-awarded families and are
 *         refused here (BX04 adversarial review) — their XP comes from the
 *         internal lesson-completed intake and the quest/badge routes.
 *       - payload may carry a skillCode for the audit trail. payload.xp is
 *         refused outright: the client never chooses an award.
 *
 *   GET /api/engagement/learners/:id/state
 *     Returns: { streakDays, xp, level, badges[], achievements[],
 *                lastActiveAt }
 *
 * The route emits a `engagement.events` topic to NATS via the
 * `ENGAGEMENT_EVENTS_TOPIC` env var when set. Topic publication is
 * fire-and-forget — failures are logged but do not roll back the
 * write.
 *
 * Streak math is timezone-aware: the learner's IANA TZ is read from
 * `learnerProfiles.timeZone`; day boundaries are computed in that TZ
 * before the consecutive-day check. Falls back to UTC when no TZ is
 * stored.
 */

type EngagementEventType = "lesson_completed" | "streak_day" | "quest_finished" | "badge_earned";

interface EventBody {
  learnerId: string;
  type: EngagementEventType;
  payload?: {
    xp?: number;
    skillCode?: string;
    questId?: string;
    badgeId?: string;
    [k: string]: unknown;
  };
}

function calculateLevel(totalXp: number): number {
  let level = 1;
  let remaining = totalXp;
  while (remaining >= level * level * 100) {
    remaining -= level * level * 100;
    level++;
  }
  return level;
}

function getStreakTier(streak: number): string {
  if (streak >= 30) return "gold";
  if (streak >= 14) return "purple";
  if (streak >= 7) return "orange";
  return "grey";
}

/**
 * Compute the calendar day (YYYY-MM-DD) for a Date in a given IANA
 * timezone. Used so a learner in Pacific time who studies at 11pm
 * doesn't lose their streak because UTC has already rolled over.
 */
function dayKeyInTimezone(date: Date, timeZone: string | null): string {
  try {
    const tz = timeZone || "UTC";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function daysBetweenKeys(prev: string, today: string): number {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${prev}T00:00:00Z`)) / 86_400_000,
  );
}

async function publishEvent(topic: string, payload: Record<string, unknown>): Promise<void> {
  // Lazy require so engagement-svc doesn't hard-depend on NATS in tests
  // or in development environments without a broker. `nats` is loaded
  // via a runtime require to avoid pulling its types into the build.
  // Fire-and-forget analytics: never rolls back the write — but in
  // production a broken/unset broker must be visible in the logs, not
  // silently swallowed.
  const production = process.env.NODE_ENV === "production";
  try {
    const url = process.env.NATS_URL;
    if (!url) {
      if (production) console.error(`[engagement-events] dropping "${topic}" event: NATS_URL is not set`);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nats: any = await import(/* @vite-ignore */ "nats" as string).catch(() => null);
    if (!nats?.connect) {
      if (production) console.error(`[engagement-events] dropping "${topic}" event: nats module unavailable`);
      return;
    }
    const nc = await nats.connect({ servers: url });
    nc.publish(topic, new TextEncoder().encode(JSON.stringify(payload)));
    await nc.drain();
  } catch (err) {
    if (production) {
      console.error(
        `[engagement-events] dropping "${topic}" event: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

export function registerEventRoutes(
  app: FastifyInstance,
  db: ReturnType<typeof import("@aivo/db").createDb>,
) {
  app.post("/api/engagement/events", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const body = request.body as EventBody | undefined;
    if (!body?.learnerId || !body?.type) {
      return reply.status(400).send({ error: "learnerId and type required" });
    }

    const allowedTypes: EngagementEventType[] = [
      "lesson_completed",
      "streak_day",
      "quest_finished",
      "badge_earned",
    ];
    if (!allowedTypes.includes(body.type)) {
      return reply.status(400).send({ error: `Invalid type. Allowed: ${allowedTypes.join(", ")}` });
    }

    // Event writes: the learner, or a teacher with a live relationship —
    // resolved FIRST so every denial stays the indistinguishable 404 (B02),
    // before any body-shape verdict can leak that the learner exists.
    const ownership = await requireLearnerAccess(db, reply, claims, body.learnerId, {
      action: "write",
      relationships: ["self", "teacher"],
    });
    if (!ownership) return;
    const learnerId = ownership.learnerId;
    const tenantId = ownership.tenantId;

    // BX04 adversarial review: this route carries WHAT happened, never what
    // it is worth. The pre-BX04 contract honoured payload.xp — the exact
    // client-chosen award BX04 removed from /xp/award — so a body naming xp
    // is refused loudly (same contract as /xp/award), and the server-awarded
    // families are not ingestable from a client at all: lesson/quest
    // completions and badge grants earn their XP on the internal
    // lesson-completed intake and the quest/badge routes. streak_day is the
    // one genuinely client-reportable ping here; it moves only the
    // timezone-aware streak (idempotent within a day) and mints no XP. XP
    // with evidence + caps belongs on /xp/award.
    if (body.payload?.xp !== undefined) {
      return reply.status(400).send({
        error: "client_xp_not_allowed",
        message:
          "payload.xp is not accepted; awards are server-computed from the XP policy on the awarding routes",
      });
    }
    const SERVER_AWARDED_TYPES: EngagementEventType[] = [
      "lesson_completed",
      "quest_finished",
      "badge_earned",
    ];
    if (SERVER_AWARDED_TYPES.includes(body.type)) {
      return reply.status(400).send({
        error: "server_awarded_event",
        message: `${body.type} is recorded from the server-side completion/grant, not from this endpoint`,
      });
    }
    const xpAmount = 0; // this route never mints XP

    // Timezone-aware streak update for daily events. The learner's TZ
    // would normally live on `learnerProfiles`, but the column hasn't
    // been added yet — see services/engagement-svc/docs/xp-model.md
    // for the planned migration. Until then we honour an inline
    // payload.timeZone hint and fall back to UTC.
    if (body.type === "streak_day") {
      const tz =
        (body.payload as { timeZone?: string } | undefined)?.timeZone ??
        process.env.DEFAULT_LEARNER_TIMEZONE ??
        null;
      const now = new Date();
      const todayKey = dayKeyInTimezone(now, tz);

      const [existing] = await db
        .select()
        .from(streaks)
        .where(eq(streaks.learnerId, learnerId));

      if (!existing) {
        await db.insert(streaks).values({
          learnerId,
          currentStreak: 1,
          longestStreak: 1,
          lastActivityDate: now,
          streakTier: "grey",
        });
      } else {
        const lastKey = existing.lastActivityDate
          ? dayKeyInTimezone(new Date(existing.lastActivityDate), tz)
          : null;
        if (lastKey !== todayKey) {
          const gap = lastKey ? daysBetweenKeys(lastKey, todayKey) : 99;
          const newStreak = gap === 1 ? (existing.currentStreak || 0) + 1 : 1;
          const newLongest = Math.max(newStreak, existing.longestStreak || 0);
          await db
            .update(streaks)
            .set({
              currentStreak: newStreak,
              longestStreak: newLongest,
              lastActivityDate: now,
              streakTier: getStreakTier(newStreak),
              updatedAt: now,
            })
            .where(eq(streaks.learnerId, learnerId));
        }
      }
    }

    const topic = process.env.ENGAGEMENT_EVENTS_TOPIC || "engagement.events";
    publishEvent(topic, {
      learnerId,
      type: body.type,
      xpAmount,
      payload: body.payload ?? {},
      ts: new Date().toISOString(),
    });

    await emitEngagementAudit({
      db,
      request,
      eventType: "ENGAGEMENT_EVENT_INGESTED",
      tenantId,
      learnerId,
      resourceType: "engagement_event",
      details: { type: body.type, xpAmount, skillCode: body.payload?.skillCode ?? null },
    });

    return { ok: true, xpAwarded: xpAmount };
  });

  app.get("/api/engagement/learners/:learnerId/state", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId: rawLearnerId } = request.params as { learnerId: string };
    const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
      action: "read",
    });
    if (!ownership) return;
    const learnerId = ownership.learnerId;

    const [totalResult] = await db
      .select({ total: sql<number>`COALESCE(SUM(${xpEvents.xpAmount}), 0)` })
      .from(xpEvents)
      .where(eq(xpEvents.learnerId, learnerId));
    const totalXp = Number(totalResult.total);
    const level = calculateLevel(totalXp);

    const [streak] = await db.select().from(streaks).where(eq(streaks.learnerId, learnerId));
    const learnerBadges = await db
      .select()
      .from(badges)
      .where(eq(badges.learnerId, learnerId))
      .orderBy(desc(badges.earnedAt));

    const recent = await db
      .select()
      .from(xpEvents)
      .where(eq(xpEvents.learnerId, learnerId))
      .orderBy(desc(xpEvents.createdAt))
      .limit(1);
    const lastActiveAt = recent[0]?.createdAt ? new Date(recent[0].createdAt).toISOString() : null;

    const [currency] = await db
      .select()
      .from(virtualCurrency)
      .where(eq(virtualCurrency.learnerId, learnerId));

    return {
      streakDays: streak?.currentStreak ?? 0,
      xp: totalXp,
      level,
      badges: learnerBadges.map((b) => ({
        id: b.id,
        type: b.badgeType,
        name: b.name,
        rarity: b.rarity,
        earnedAt: b.earnedAt,
      })),
      achievements: learnerBadges.filter((b) => b.rarity === "epic" || b.rarity === "legendary"),
      lastActiveAt,
      currency: currency ? { coins: currency.coins, gems: currency.gems } : { coins: 0, gems: 0 },
    };
  });
}
