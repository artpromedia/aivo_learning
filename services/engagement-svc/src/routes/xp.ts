import { createHash } from "node:crypto";
import { FastifyInstance } from "fastify";
import { eq, sql, desc, and, gte, isNull } from "drizzle-orm";
import {
  xpEvents,
  streaks,
  badges,
  virtualCurrency,
  currencyTransactions,
  leaderboardEntries,
} from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
import { emitEngagementAudit } from "../lib/audit.js";
import {
  xpAwardSchema,
  getProfileByLearnerIdSchema,
  streakUpdateSchema,
  streakFreezeSchema,
  badgeAwardSchema,
  getLeaderboardByScopeSchema,
  getCurrencyByLearnerIdSchema,
} from "./schemas.js";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`engagement-svc: ${name} must be set in production`);
  return devDefault;
}
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

export const XP_EVENT_TYPES = [
  "lesson_completed",
  "tutor_session_completed",
  "homework_completed",
  "quest_completed",
  "challenge_won",
  "badge_earned",
  "streak_maintained",
  "assessment_completed",
  "sel_checkin",
  "break_activity",
  "first_lesson",
  "perfect_score",
  "daily_login",
  "milestone_achieved",
] as const;

export function calculateLevel(totalXp: number): number {
  let level = 1;
  while (totalXp >= level * level * 100) {
    totalXp -= level * level * 100;
    level++;
  }
  return level;
}

export function xpForNextLevel(level: number): number {
  return level * level * 100;
}

export function getStreakTier(streak: number): string {
  if (streak >= 30) return "gold";
  if (streak >= 14) return "purple";
  if (streak >= 7) return "orange";
  return "grey";
}

/**
 * BX04: the public award body carries WHAT happened (event type + an
 * evidence reference), never what it is worth. A body naming xpAmount /
 * coinReward / gemReward is refused with 400 — the award is computed
 * server-side from the XP policy (xp-policy.ts).
 */
interface AwardXpBody {
  learnerId: string;
  eventType: string;
  /** Evidence reference (e.g. the lesson/assessment session id). */
  evidenceRef?: string;
  metadata?: Record<string, unknown>;
}

/**
 * BX04 adversarial review: the award surface splits by who can truthfully
 * report the event. Everything evidence-derived — the lesson/quest/challenge/
 * assessment/streak/badge/level families — is emitted by the server from its
 * own records (internal lesson-completed intake, quest routes, level events,
 * badge rules), so the public route refuses it exactly like the original
 * three lesson types: a client posting one is minting, not reporting. Only
 * the engagement pings the client alone can observe stay postable, and each
 * needs an evidence reference (idempotent per reference) under a per-day
 * cap, so neither replaying a ref nor inventing fresh ones mints unbounded
 * XP.
 */
export const CLIENT_REPORTABLE_EVENTS = new Set(["sel_checkin", "break_activity", "daily_login"]);

/** Per-(learner, event type) awards allowed per UTC day on the public route. */
export const CLIENT_EVENT_DAILY_CAPS: Record<string, number> = {
  sel_checkin: 5,
  break_activity: 10,
  daily_login: 1,
};

/**
 * Deterministic UUID for a client award's (eventType, evidenceRef), stored
 * as xp_events.source_session_id so the SAME partial unique index that makes
 * lesson awards idempotent per session (migration 0342) dedupes client pings
 * per evidence reference. The fold keeps its own namespace, so it can never
 * collide with a real session id on the internal intake.
 */
export function evidenceSessionKey(eventType: string, evidenceRef: string): string {
  const h = createHash("sha256").update(`client-award:${eventType}:${evidenceRef}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export const BADGE_RULES: {
  type: string;
  name: string;
  rarity: string;
  check: (totalXp: number, level: number, eventType: string, eventCount: number) => boolean;
}[] = [
  {
    type: "first_steps",
    name: "First Steps",
    rarity: "common",
    check: (_xp, _lvl, et) => et === "first_lesson",
  },
  { type: "rising_star", name: "Rising Star", rarity: "common", check: (xp) => xp >= 100 },
  {
    type: "knowledge_seeker",
    name: "Knowledge Seeker",
    rarity: "common",
    check: (xp) => xp >= 500,
  },
  { type: "level_5", name: "Level 5 Explorer", rarity: "rare", check: (_xp, lvl) => lvl >= 5 },
  { type: "level_10", name: "Level 10 Master", rarity: "epic", check: (_xp, lvl) => lvl >= 10 },
  {
    type: "level_20",
    name: "Level 20 Legend",
    rarity: "legendary",
    check: (_xp, lvl) => lvl >= 20,
  },
  { type: "xp_1000", name: "XP Thousandaire", rarity: "rare", check: (xp) => xp >= 1000 },
  { type: "xp_5000", name: "XP Millionaire", rarity: "epic", check: (xp) => xp >= 5000 },
  { type: "xp_10000", name: "XP Legend", rarity: "legendary", check: (xp) => xp >= 10000 },
  {
    type: "perfect_score",
    name: "Perfectionist",
    rarity: "rare",
    check: (_xp, _lvl, et) => et === "perfect_score",
  },
  {
    type: "homework_hero",
    name: "Homework Hero",
    rarity: "common",
    check: (_xp, _lvl, et) => et === "homework_completed",
  },
  {
    type: "quest_master",
    name: "Quest Master",
    rarity: "epic",
    check: (_xp, _lvl, et) => et === "quest_completed",
  },
  {
    type: "streak_7",
    name: "Week Warrior",
    rarity: "rare",
    check: (_xp, _lvl, et) => et === "streak_maintained",
  },
  {
    type: "challenge_champ",
    name: "Challenge Champion",
    rarity: "epic",
    check: (_xp, _lvl, et) => et === "challenge_won",
  },
];

async function notifyBrain(
  learnerId: string,
  engagement: Record<string, unknown>,
  authHeader: string,
) {
  try {
    await fetch(`${BRAIN_SVC_URL}/api/brain/${learnerId}/engagement`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authHeader },
      body: JSON.stringify({ engagement }),
    });
  } catch {
    /* brain notification is best-effort */
  }
}

export function registerXpRoutes(
  app: FastifyInstance,
  db: ReturnType<typeof import("@aivo/db").createDb>,
) {
  app.post("/api/engagement/xp/award", { schema: xpAwardSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const rawBody = request.body as AwardXpBody & {
      xpAmount?: unknown;
      coinReward?: unknown;
      gemReward?: unknown;
    };
    if (!rawBody.learnerId || !rawBody.eventType) {
      return reply.status(400).send({ error: "learnerId and eventType required" });
    }

    // The learner, or a teacher with a live relationship to them — resolved
    // FIRST so every denial stays the indistinguishable 404 (B02), before any
    // body-shape verdict can leak that the learner exists.
    const ownership = await requireLearnerAccess(db, reply, claims, rawBody.learnerId, {
      action: "write",
      relationships: ["self", "teacher"],
    });
    if (!ownership) return;
    const body: AwardXpBody = { ...rawBody, learnerId: ownership.learnerId };

    // BX04: the client never chooses the award. A body that tries is refused
    // outright (not silently ignored) so an old client fails loudly instead
    // of appearing to work with a different number.
    if (
      rawBody.xpAmount !== undefined ||
      rawBody.coinReward !== undefined ||
      rawBody.gemReward !== undefined
    ) {
      return reply.status(400).send({
        error: "client_xp_not_allowed",
        message:
          "xpAmount/coinReward/gemReward are server-computed from the XP policy; post only eventType and an evidence reference",
      });
    }

    if (!XP_EVENT_TYPES.includes(body.eventType as any)) {
      return reply
        .status(400)
        .send({ error: `Invalid eventType. Must be one of: ${XP_EVENT_TYPES.join(", ")}` });
    }
    // Server-awarded families (everything outside the client-reportable
    // pings) are refused outright: their awards come from the server's own
    // records — internal lesson-completed intake, quest routes, level
    // events, badge rules — never from the learner's client.
    if (!CLIENT_REPORTABLE_EVENTS.has(body.eventType)) {
      return reply.status(400).send({
        error: "server_awarded_event",
        message: `${body.eventType} is awarded from the server-side record of the event, not from the client`,
      });
    }
    // A client ping must name WHICH occurrence it reports; the reference is
    // the idempotency anchor below.
    const evidenceRef = typeof body.evidenceRef === "string" ? body.evidenceRef.trim() : "";
    if (!evidenceRef) {
      return reply.status(400).send({
        error: "evidence_ref_required",
        message: `${body.eventType} needs an evidenceRef naming the reported occurrence (awards land once per reference)`,
      });
    }

    const tenantId = ownership.tenantId;
    const { resolveXpPolicy } = await import("../xp-policy.js");
    const policy = await resolveXpPolicy(db, tenantId, body.eventType);
    if (!policy) {
      return reply.status(400).send({ error: "no_xp_policy_for_event", eventType: body.eventType });
    }
    const xpAmount = policy.baseXp;

    const sourceSessionId = evidenceSessionKey(body.eventType, evidenceRef);

    const alreadyAwardedResponse = async () => {
      // Same evidence replayed: the earlier award stands and nothing else
      // moves (no leaderboard write, no badge checks, no audit row). A
      // retried request stays idempotent even once the daily cap is full.
      const [totalResult] = await db
        .select({ total: sql<number>`COALESCE(SUM(${xpEvents.xpAmount}), 0)` })
        .from(xpEvents)
        .where(eq(xpEvents.learnerId, body.learnerId));
      const totalXp = Number(totalResult.total);
      const level = calculateLevel(totalXp);
      return {
        xpAwarded: 0,
        alreadyAwarded: true,
        totalXp,
        level,
        xpForNext: xpForNextLevel(level),
        coinsAwarded: 0,
        gemsAwarded: 0,
        newBadges: [],
      };
    };
    const [recorded] = await db
      .select({ id: xpEvents.id })
      .from(xpEvents)
      .where(
        and(
          eq(xpEvents.learnerId, body.learnerId),
          eq(xpEvents.eventType, body.eventType),
          eq(xpEvents.sourceSessionId, sourceSessionId),
        ),
      )
      .limit(1);
    if (recorded) return alreadyAwardedResponse();

    // Per-day cap: idempotency alone would still let a client mint by
    // inventing fresh references, so each type is bounded per UTC day. The
    // count is a read-then-insert (a concurrent burst can land cap+1), which
    // is acceptable for a bound — the unique index below stays the hard
    // idempotency guarantee.
    const cap = CLIENT_EVENT_DAILY_CAPS[body.eventType] ?? 1;
    const utcDayStart = new Date();
    utcDayStart.setUTCHours(0, 0, 0, 0);
    const [todayCount] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(xpEvents)
      .where(
        and(
          eq(xpEvents.learnerId, body.learnerId),
          eq(xpEvents.eventType, body.eventType),
          gte(xpEvents.createdAt, utcDayStart),
        ),
      );
    if (Number(todayCount.count) >= cap) {
      return reply.status(429).send({ error: "daily_event_cap", eventType: body.eventType, cap });
    }

    // Idempotent per (learner, eventType, evidenceRef) through the same
    // xp_events partial unique index that guards lesson awards.
    const inserted = await db
      .insert(xpEvents)
      .values({
        tenantId,
        learnerId: body.learnerId,
        eventType: body.eventType,
        xpAmount,
        sourceSessionId,
        metadata: {
          ...(body.metadata || {}),
          evidenceRef,
          policySource: "server_policy",
        },
      })
      .onConflictDoNothing()
      .returning({ id: xpEvents.id });
    if (inserted.length === 0) return alreadyAwardedResponse();

    const [totalResult] = await db
      .select({ total: sql<number>`COALESCE(SUM(${xpEvents.xpAmount}), 0)` })
      .from(xpEvents)
      .where(eq(xpEvents.learnerId, body.learnerId));

    const totalXp = Number(totalResult.total);
    const level = calculateLevel(totalXp);

    // Global leaderboard upsert against the partial unique index over
    // (learner_id, scope) WHERE scope_id IS NULL (migration 0344): one row
    // per learner accumulates; weekly_xp adds up per award.
    await db
      .insert(leaderboardEntries)
      .values({
        learnerId: body.learnerId,
        scope: "global",
        totalXp,
        level,
        weeklyXp: xpAmount,
      })
      .onConflictDoUpdate({
        target: [leaderboardEntries.learnerId, leaderboardEntries.scope],
        targetWhere: sql`${leaderboardEntries.scopeId} IS NULL`,
        set: {
          totalXp,
          level,
          weeklyXp: sql`${leaderboardEntries.weeklyXp} + ${xpAmount}`,
          updatedAt: new Date(),
        },
      });

    const existingBadges = await db
      .select()
      .from(badges)
      .where(eq(badges.learnerId, body.learnerId));
    const existingTypes = new Set(existingBadges.map((b) => b.badgeType));

    const [eventCountResult] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(xpEvents)
      .where(eq(xpEvents.learnerId, body.learnerId));
    const eventCount = Number(eventCountResult.count);

    const newBadges: string[] = [];
    for (const rule of BADGE_RULES) {
      if (existingTypes.has(rule.type)) continue;
      if (rule.check(totalXp, level, body.eventType, eventCount)) {
        // The (learner_id, badge_type) unique index settles concurrent
        // awards; the conflict loser does not report the badge as new.
        const won = await db
          .insert(badges)
          .values({
            tenantId,
            learnerId: body.learnerId,
            badgeType: rule.type,
            name: rule.name,
            rarity: rule.rarity,
          })
          .onConflictDoNothing()
          .returning({ id: badges.id });
        if (won.length > 0) newBadges.push(rule.name);
      }
    }

    notifyBrain(
      body.learnerId,
      { totalXp, level, eventType: body.eventType, newBadges, streak: null },
      request.headers.authorization || "",
    );

    await emitEngagementAudit({
      db,
      request,
      eventType: "XP_AWARDED",
      tenantId,
      learnerId: body.learnerId,
      resourceId: body.learnerId,
      resourceType: "xp_award",
      details: {
        eventType: body.eventType,
        xpAmount,
        policySource: "server_policy",
        newBadges,
      },
    });

    return {
      xpAwarded: xpAmount,
      alreadyAwarded: false,
      totalXp,
      level,
      xpForNext: xpForNextLevel(level),
      coinsAwarded: 0,
      gemsAwarded: 0,
      newBadges,
    };
  });

  app.get(
    "/api/engagement/profile/:learnerId",
    { schema: getProfileByLearnerIdSchema },
    async (request, reply) => {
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

      const [currency] = await db
        .select()
        .from(virtualCurrency)
        .where(eq(virtualCurrency.learnerId, learnerId));

      const recentXp = await db
        .select()
        .from(xpEvents)
        .where(eq(xpEvents.learnerId, learnerId))
        .orderBy(desc(xpEvents.createdAt))
        .limit(20);

      return {
        learnerId: rawLearnerId,
        totalXp,
        level,
        xpForNextLevel: xpForNextLevel(level),
        xpProgress:
          totalXp -
          (level > 1
            ? Array.from({ length: level - 1 }, (_, i) => (i + 1) * (i + 1) * 100).reduce(
                (a, b) => a + b,
                0,
              )
            : 0),
        streak: streak
          ? {
              current: streak.currentStreak,
              longest: streak.longestStreak,
              tier: getStreakTier(streak.currentStreak || 0),
              lastActivity: streak.lastActivityDate,
              freezesUsed: streak.freezesUsed,
            }
          : { current: 0, longest: 0, tier: "grey", lastActivity: null, freezesUsed: 0 },
        badges: learnerBadges,
        currency: currency ? { coins: currency.coins, gems: currency.gems } : { coins: 0, gems: 0 },
        recentXp,
        eventTypes: XP_EVENT_TYPES,
      };
    },
  );

  app.post(
    "/api/engagement/streak/update",
    { schema: streakUpdateSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.body as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "write",
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const [existing] = await db.select().from(streaks).where(eq(streaks.learnerId, learnerId));

      if (!existing) {
        await db.insert(streaks).values({
          learnerId,
          currentStreak: 1,
          longestStreak: 1,
          lastActivityDate: new Date(),
          streakTier: "grey",
        });
        await emitEngagementAudit({
          db,
          request,
          eventType: "STREAK_UPDATED",
          tenantId: ownership.tenantId,
          learnerId,
          resourceType: "streak",
          details: { currentStreak: 1, tier: "grey", initial: true },
        });
        return { currentStreak: 1, tier: "grey", frozen: false };
      }

      const lastDate = existing.lastActivityDate ? new Date(existing.lastActivityDate) : null;
      if (lastDate) lastDate.setHours(0, 0, 0, 0);

      const isToday = lastDate && lastDate.getTime() === today.getTime();
      if (isToday) {
        return {
          currentStreak: existing.currentStreak,
          tier: getStreakTier(existing.currentStreak || 0),
          frozen: false,
        };
      }

      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const isConsecutive = lastDate && lastDate.getTime() === yesterday.getTime();

      const newStreak = isConsecutive ? (existing.currentStreak || 0) + 1 : 1;
      const newLongest = Math.max(newStreak, existing.longestStreak || 0);
      const tier = getStreakTier(newStreak);

      await db
        .update(streaks)
        .set({
          currentStreak: newStreak,
          longestStreak: newLongest,
          lastActivityDate: new Date(),
          streakTier: tier,
          updatedAt: new Date(),
        })
        .where(eq(streaks.learnerId, learnerId));

      await emitEngagementAudit({
        db,
        request,
        eventType: "STREAK_UPDATED",
        tenantId: ownership.tenantId,
        learnerId,
        resourceType: "streak",
        details: { currentStreak: newStreak, longest: newLongest, tier },
      });

      return { currentStreak: newStreak, longest: newLongest, tier, frozen: false };
    },
  );

  app.post(
    "/api/engagement/streak/freeze",
    { schema: streakFreezeSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.body as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "write",
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;
      const [existing] = await db.select().from(streaks).where(eq(streaks.learnerId, learnerId));

      if (!existing) return reply.status(404).send({ error: "No streak found" });
      if ((existing.freezesUsed || 0) >= 2) {
        return reply.status(400).send({ error: "Maximum 2 freezes per month" });
      }

      await db
        .update(streaks)
        .set({
          freezesUsed: (existing.freezesUsed || 0) + 1,
          lastActivityDate: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(streaks.learnerId, learnerId));

      await emitEngagementAudit({
        db,
        request,
        eventType: "STREAK_FROZEN",
        tenantId: ownership.tenantId,
        learnerId,
        resourceType: "streak",
        details: { freezesUsed: (existing.freezesUsed || 0) + 1 },
      });

      return { frozen: true, freezesRemaining: 2 - (existing.freezesUsed || 0) - 1 };
    },
  );

  app.post("/api/engagement/badge/award", { schema: badgeAwardSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const rawBody = request.body as {
      learnerId: string;
      badgeType: string;
      name: string;
      description?: string;
      rarity?: string;
    };

    // Same authority as an XP award: the learner, or a related teacher.
    // Access is resolved FIRST so every denial stays the indistinguishable
    // 404 (B02); body-shape verdicts come after.
    const ownership = await requireLearnerAccess(db, reply, claims, rawBody.learnerId, {
      action: "write",
      relationships: ["self", "teacher"],
    });
    if (!ownership) return;
    const body = { ...rawBody, learnerId: ownership.learnerId };
    const tenantId = ownership.tenantId;

    // The level_up:/caught_up: namespace is the idempotency identity of the
    // internal level-event route: a forged row would permanently pre-empt
    // the genuine milestone (badge AND its XP). Internal-only.
    if (/^(level_up|caught_up)(:|$)/.test(body.badgeType ?? "")) {
      return reply.status(400).send({
        error: "reserved_badge_type",
        message: "level_up/caught_up badges are awarded from the internal level event, not from this endpoint",
      });
    }

    const existing = await db.select().from(badges).where(eq(badges.learnerId, body.learnerId));

    const alreadyHas = existing.find((b) => b.badgeType === body.badgeType);
    if (alreadyHas) {
      return { alreadyEarned: true, badge: alreadyHas };
    }

    // The (learner_id, badge_type) unique index settles the race two
    // concurrent awards of the same type would otherwise lose.
    const [badge] = await db
      .insert(badges)
      .values({
        tenantId,
        learnerId: body.learnerId,
        badgeType: body.badgeType,
        name: body.name,
        description: body.description,
        rarity: body.rarity || "common",
      })
      .onConflictDoNothing()
      .returning();
    if (!badge) {
      const [raced] = await db
        .select()
        .from(badges)
        .where(and(eq(badges.learnerId, body.learnerId), eq(badges.badgeType, body.badgeType)));
      return { alreadyEarned: true, badge: raced };
    }

    await emitEngagementAudit({
      db,
      request,
      eventType: "BADGE_AWARDED",
      tenantId,
      learnerId: body.learnerId,
      resourceId: badge.id,
      resourceType: "badge",
      details: { badgeType: body.badgeType, name: body.name, rarity: body.rarity || "common" },
    });

    return { awarded: true, badge };
  });

  // Sprint 10 (#191) — scope-aware leaderboard. The daily rollup writes one
  // row per (classroom, learner) and per (tenant, learner). Without
  // filtering by `scopeId`, a learner asking for the class leaderboard
  // sees entries from every classroom in the database mixed together.
  //
  // Contract:
  //   - "global": no scopeId required; returns the global ranking.
  //   - "class":  scopeId required; entries scoped to that classroom only.
  //   - "tenant": scopeId optional. When omitted, defaults to the caller's
  //     tenantId so a learner cannot accidentally see another tenant's
  //     leaderboard. When supplied, must match the caller's tenantId
  //     unless the caller is an admin.
  app.get(
    "/api/engagement/leaderboard/:scope",
    { schema: getLeaderboardByScopeSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { scope } = request.params as { scope: string };
      const { scopeId: rawScopeId } = (request.query as { scopeId?: string }) ?? {};
      const role = (claims.role || "").toUpperCase();
      const isAdmin = role === "PLATFORM_ADMIN" || role === "DISTRICT_ADMIN" || role === "ADMIN";

      let scopeId: string | null = null;
      if (scope === "class") {
        if (!rawScopeId) {
          return reply
            .status(400)
            .send({ error: "scopeId (classroom id) is required for class scope" });
        }
        scopeId = rawScopeId;
      } else if (scope === "tenant") {
        const callerTenantId = claims.tenantId ?? null;
        if (rawScopeId) {
          if (!isAdmin && rawScopeId !== callerTenantId) {
            return reply
              .status(403)
              .send({ error: "Cannot read leaderboard for a different tenant" });
          }
          scopeId = rawScopeId;
        } else if (callerTenantId) {
          scopeId = callerTenantId;
        } else {
          return reply
            .status(400)
            .send({ error: "scopeId is required for tenant scope when caller has no tenant" });
        }
      } else if (scope === "global") {
        // Global is unscoped; ignore any scopeId the caller passed.
        scopeId = null;
      } else {
        return reply.status(400).send({ error: `Unknown scope: ${scope}` });
      }

      const where =
        scopeId === null
          ? and(eq(leaderboardEntries.scope, scope), isNull(leaderboardEntries.scopeId))
          : and(eq(leaderboardEntries.scope, scope), eq(leaderboardEntries.scopeId, scopeId));

      const entries = await db
        .select()
        .from(leaderboardEntries)
        .where(where)
        .orderBy(desc(leaderboardEntries.totalXp))
        .limit(50);

      return entries;
    },
  );

  app.get(
    "/api/engagement/currency/:learnerId",
    { schema: getCurrencyByLearnerIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.params as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "read",
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const [currency] = await db
        .select()
        .from(virtualCurrency)
        .where(eq(virtualCurrency.learnerId, learnerId));

      const transactions = await db
        .select()
        .from(currencyTransactions)
        .where(eq(currencyTransactions.learnerId, learnerId))
        .orderBy(desc(currencyTransactions.createdAt))
        .limit(50);

      return {
        balance: currency ? { coins: currency.coins, gems: currency.gems } : { coins: 0, gems: 0 },
        transactions,
      };
    },
  );
}
