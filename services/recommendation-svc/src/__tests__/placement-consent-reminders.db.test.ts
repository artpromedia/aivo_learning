/**
 * E2E-11 / LJ-D1 — a placement card no parent has answered.
 *
 * After discovery, lessons keep the delivery-policy/1 level until a parent
 * approves the proposed placement. This suite proves, on real Postgres and
 * through the real recommendation routes:
 *
 *   - the reminder job reminds the parents at 24 h and 72 h, once each, and
 *     tells the other adults on the card at 72 h;
 *   - the card payload states the level in use, that it is provisional, and
 *     where the reminders stand;
 *   - an unanswered card NEVER auto-applies: after both reminders, the
 *     escalation and thirty days of passes, the recommendation is still
 *     PENDING and the learner's served level and policy are unchanged;
 *   - a decided card is not reminded;
 *   - a missed 24 h stage is not sent after 72 h; a failed delivery is tried
 *     again on the same task and never doubles.
 *
 * comms-svc is a stubbed fetch. Fictional families only. Requires
 * DATABASE_URL; the database cases skip without it.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import Fastify from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  createDb,
  learnerTeachers,
  learners,
  notificationTasks,
  profileRecommendationsV2,
  resolveLearnerAccess,
  schools,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { DELIVERY_POLICY_VERSION } from "@aivo/scoring";
import { registerRecommendationRoutes } from "../routes/recommendations.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { notifyRetryBackoffMs, retryFailedNotificationDeliveriesOnce } from "../services/notification-retry.js";
import {
  PLACEMENT_ESCALATION_KIND,
  PLACEMENT_REMINDER_STAGES,
  dueReminderStage,
  placementInUseFor,
  placementReminderStateFor,
  sendPlacementConsentRemindersOnce,
} from "../services/placement-consent-reminders.js";
import { buildPlacementV2ConsentCandidates, CANDIDATE_POLICY_VERSION, dedupeAgainstPending } from "../services/progression-candidates.js";
import { sweepProgressionRecommendations } from "../services/progression-sweep.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const [REMINDER_24H, REMINDER_72H] = PLACEMENT_REMINDER_STAGES.map((s) => s.kind) as [string, string];

describe("reminder schedule and card facts", () => {
  const created = new Date("2026-11-20T10:00:00.000Z");
  const at = (hours: number) => new Date(created.getTime() + hours * HOUR_MS);

  it("LJ-D1: reminds at 24 h and at 72 h, and not before", () => {
    expect(PLACEMENT_REMINDER_STAGES.map((s) => [s.stage, s.afterMs / HOUR_MS])).toEqual([["24h", 24], ["72h", 72]]);
    expect(dueReminderStage(created, at(23.9))).toBeNull();
    expect(dueReminderStage(created, at(24))?.stage).toBe("24h");
    expect(dueReminderStage(created, at(71.9))?.stage).toBe("24h");
    expect(dueReminderStage(created, at(72))?.stage).toBe("72h");
    expect(dueReminderStage(created, at(24 * 30))?.stage).toBe("72h");
  });

  it("reads the level in use from the learner's alignment, by subject, and marks it provisional while pending", () => {
    const rec = {
      status: "PENDING" as const,
      currentValue: "7",
      proposedValue: { subjectKey: "math", beforeBand: "7", afterBand: "5", from: "7", to: "5" },
    };
    expect(
      placementInUseFor(rec, {
        delivery_level: "7",
        delivery_level_policy: DELIVERY_POLICY_VERSION,
        delivery_levels: { math: "6", reading: "7" },
        delivery_levels_policy: DELIVERY_POLICY_VERSION,
      }),
    ).toEqual({ subjectKey: "math", servedBand: "6", servedPolicy: DELIVERY_POLICY_VERSION, proposedBand: "5", provisional: true });
    // No alignment entry: the recommendation's own "before" band, under policy 1.
    expect(placementInUseFor(rec, {})).toMatchObject({ servedBand: "7", servedPolicy: DELIVERY_POLICY_VERSION, provisional: true });
    expect(placementInUseFor({ ...rec, status: "APPLIED" as const }, {}).provisional).toBe(false);
  });

  it("derives reminder state from the tasks of record", () => {
    const rec = { status: "PENDING" as const, createdAt: created.toISOString() };
    expect(placementReminderStateFor(rec, [])).toEqual({
      remindersSent: 0,
      lastReminderAt: null,
      nextReminderAt: at(24).toISOString(),
      escalatedAt: null,
    });
    expect(placementReminderStateFor(rec, [{ kind: REMINDER_24H, createdAt: at(24.2) }])).toMatchObject({
      remindersSent: 1,
      lastReminderAt: at(24.2).toISOString(),
      nextReminderAt: at(72).toISOString(),
    });
    expect(
      placementReminderStateFor(rec, [
        { kind: REMINDER_24H, createdAt: at(24.2) },
        { kind: REMINDER_72H, createdAt: at(72.1) },
        { kind: PLACEMENT_ESCALATION_KIND, createdAt: at(72.1) },
      ]),
    ).toEqual({ remindersSent: 2, lastReminderAt: at(72.1).toISOString(), nextReminderAt: null, escalatedAt: at(72.1).toISOString() });
    // The 24 h stage was missed: after the 72 h reminder nothing more is due.
    expect(placementReminderStateFor(rec, [{ kind: REMINDER_72H, createdAt: at(80) }]).nextReminderAt).toBeNull();
    // An answered card has no next reminder.
    expect(placementReminderStateFor({ ...rec, status: "APPLIED" as const }, []).nextReminderAt).toBeNull();
  });
});

describeDb("placement consent reminders (Postgres, real routes)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  const log = { info: vi.fn(), warn: vi.fn() };
  let commsStatus = 200;
  const commsCalls: Array<{ body: Record<string, any>; headers: Headers }> = [];
  const tenantIds: string[] = [];
  const learnerIds: string[] = [];
  const apps: Array<ReturnType<typeof Fastify>> = [];

  /** A learner held at delivery-policy/1 with a v2 math placement waiting for the parent. */
  const HELD_ALIGNMENT = {
    grade_band: "7",
    delivery_level: "7",
    delivery_level_policy: DELIVERY_POLICY_VERSION,
    delivery_level_shadow: "5",
    delivery_level_shadow_policy: "delivery-policy/2",
    delivery_level_v2_pending_consent: true,
    delivery_levels: { math: "7", reading: "7" },
    delivery_levels_policy: DELIVERY_POLICY_VERSION,
    delivery_levels_shadow: { math: "5", reading: "7" },
    delivery_levels_shadow_policy: "delivery-policy/2",
    delivery_levels_v2_pending_consent: true,
  };

  interface Family {
    tenantId: string;
    parentId: string;
    teacherId: string;
    learnerId: string;
    recId: string;
    proposedBand: string;
    createdAt: Date;
  }

  async function seedFamily(opts: { parentEmail?: string | null; subjects?: Record<string, number> } = {}): Promise<Family> {
    const tenantId = randomUUID();
    const parentId = randomUUID();
    const teacherId = randomUUID();
    const learnerId = randomUUID();
    tenantIds.push(tenantId);
    learnerIds.push(learnerId);
    await db.insert(tenants).values({ id: tenantId, name: `e2e11-${tenantId.slice(0, 8)}`, type: "B2B_DISTRICT" });
    await db.insert(users).values([
      {
        id: parentId,
        tenantId,
        name: "Synthetic Guardian",
        role: "PARENT",
        email: opts.parentEmail === undefined ? `e2e11-p-${parentId}@test.local` : opts.parentEmail,
      },
      { id: teacherId, tenantId, name: "Synthetic Teacher", role: "TEACHER", email: `e2e11-t-${teacherId}@test.local` },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Synthetic Learner",
      gradeLevel: "7",
      curriculumAlignment: HELD_ALIGNMENT,
    });
    await db.insert(learnerTeachers).values({
      tenantId,
      learnerId,
      teacherEmail: `e2e11-t-${teacherId}@test.local`,
      teacherUserId: teacherId,
      invitedBy: parentId,
      status: "ACCEPTED",
      source: "district",
    });
    const candidates = buildPlacementV2ConsentCandidates({
      learnerId,
      tenantId,
      enrolledGrade: "7",
      subjectThetas: opts.subjects ?? { math: -1.2 },
      currentDeliveryLevels: { math: "7", reading: "7" },
      isNewBaseline: true,
    });
    expect(candidates.length).toBeGreaterThan(0);
    let first: { id: string; proposed: string; createdAt: Date } | null = null;
    for (const candidate of candidates) {
      const rec = await store.create(candidate);
      first ??= { id: rec.id, proposed: String((rec.proposedValue as { to: string }).to), createdAt: new Date(rec.createdAt) };
    }
    return { tenantId, parentId, teacherId, learnerId, recId: first!.id, proposedBand: first!.proposed, createdAt: first!.createdAt };
  }

  const at = (fam: Family, hours: number) => new Date(fam.createdAt.getTime() + hours * HOUR_MS);
  const pass = (fam: Family, hours: number) =>
    sendPlacementConsentRemindersOnce(db, log, { tenantId: fam.tenantId, now: at(fam, hours) });
  const tasksOf = (fam: Family) => db.select().from(notificationTasks).where(eq(notificationTasks.learnerId, fam.learnerId));

  async function app(fam: Family) {
    const instance = Fastify({ logger: false });
    instance.addHook("onRequest", async (req) => {
      const actorRole = req.headers["x-actor-role"];
      const actorId = req.headers["x-actor-id"];
      if (typeof actorRole === "string" && typeof actorId === "string") {
        req.enterpriseContext = {
          requestId: "e2e11-placement-reminders",
          actorId,
          actorRole,
          tenant: { tenantId: fam.tenantId, role: actorRole },
        } as never;
      }
    });
    registerRecommendationRoutes(instance, { store, db, resolveAccess: (input) => resolveLearnerAccess(db, input) });
    await instance.ready();
    apps.push(instance);
    return instance;
  }

  /** The placement card as the adult's screen receives it. */
  async function cardFor(fam: Family, role: "parent" | "teacher") {
    const res = await (await app(fam)).inject({
      method: "GET",
      url: `/api/recommendations/learner/${fam.learnerId}?includeDifficultyFollowUps=true`,
      headers: { "x-actor-role": role, "x-actor-id": role === "parent" ? fam.parentId : fam.teacherId },
    });
    expect(res.statusCode, res.body).toBe(200);
    const row = (res.json().recommendations as Array<Record<string, any>>).find((r) => r.id === fam.recId);
    expect(row, "the placement card is on the adult's list").toBeDefined();
    return row!;
  }

  async function expectNothingApplied(fam: Family) {
    const [rec] = await db.select().from(profileRecommendationsV2).where(eq(profileRecommendationsV2.id, fam.recId));
    expect(rec!.status).toBe("PENDING");
    expect(rec!.decidedAt).toBeNull();
    expect(rec!.appliedAt).toBeNull();
    const [learner] = await db.select().from(learners).where(eq(learners.id, fam.learnerId));
    // Byte for byte the alignment discovery left: policy 1 serves, v2 is still held.
    expect(learner!.curriculumAlignment).toEqual(HELD_ALIGNMENT);
    const outbox = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, fam.learnerId));
    expect(outbox).toHaveLength(0);
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string | URL, init?: RequestInit) => {
        commsCalls.push({ body: JSON.parse(String(init?.body ?? "{}")), headers: new Headers(init?.headers) });
        return new Response(
          JSON.stringify(commsStatus === 200 ? { status: "created", id: randomUUID() } : { error: "boom" }),
          { status: commsStatus, headers: { "content-type": "application/json" } },
        );
      }),
    );
  });

  beforeEach(() => {
    commsStatus = 200;
    commsCalls.length = 0;
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await Promise.all(apps.map((instance) => instance.close()));
    if (!db || learnerIds.length === 0) return;
    await db.delete(notificationTasks).where(inArray(notificationTasks.learnerId, learnerIds));
    await db.delete(profileRecommendationsV2).where(inArray(profileRecommendationsV2.learnerId, learnerIds));
    await db.delete(learnerTeachers).where(inArray(learnerTeachers.learnerId, learnerIds));
    await db.delete(learners).where(inArray(learners.id, learnerIds));
    await db.delete(schools).where(inArray(schools.tenantId, tenantIds));
    await db.delete(users).where(inArray(users.tenantId, tenantIds));
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  });

  it("reminds a school learner's parent and teacher on days 3 and 7 and expires only progression on day 14", async () => {
    const fam = await seedFamily();
    const schoolId = randomUUID();
    await db.insert(schools).values({ id: schoolId, tenantId: fam.tenantId, name: "Synthetic School" });
    await db.update(learners).set({ schoolId }).where(eq(learners.id, fam.learnerId));
    const placement = (await store.get(fam.recId))!;
    const rec = await store.create({
      ...placement, id: randomUUID(), policyVersion: CANDIDATE_POLICY_VERSION,
      dedupKey: "delivery_level_change:math",
      proposedValue: { subjectKey: "math", subjectId: "math", from: "7", to: "8" },
      expiresAt: null,
      requiredRecipients: [{ role: "parent" }, { role: "teacher" }],
    });
    const createdAt = new Date("2026-06-01T12:00:00.000Z");
    await db.update(profileRecommendationsV2).set({ createdAt }).where(eq(profileRecommendationsV2.id, rec.id));
    const now = (days: number) => new Date(createdAt.getTime() + days * DAY_MS);
    const sweep = (days: number) => sweepProgressionRecommendations(db, log, { tenantId: fam.tenantId, now: now(days) });
    expect(await sweep(2.99)).toMatchObject({ reminded: 0, expired: 0 });
    expect(await store.get(rec.id)).toMatchObject({ expiresAt: now(14).toISOString() });
    expect(await sweep(3)).toMatchObject({ reminded: 2, expired: 0 });
    expect(await sweep(3)).toMatchObject({ reminded: 0 });
    expect(await sweep(7)).toMatchObject({ reminded: 2, expired: 0 });
    const brokenInsert = new Proxy(db, {
      get(target, key, receiver) {
        if (key !== "transaction") return Reflect.get(target, key, receiver);
        return (fn: (tx: unknown) => unknown) => db.transaction((tx) => fn(new Proxy(tx, {
          get(target, key, receiver) {
            if (key === "insert") return () => { throw new Error("notice insert failed"); };
            return Reflect.get(target, key, receiver);
          },
        })) as Promise<unknown>);
      },
    });
    expect(await sweepProgressionRecommendations(brokenInsert, log, { tenantId: fam.tenantId, now: now(14) }))
      .toMatchObject({ expired: 0, failed: 1 });
    expect(await store.get(rec.id)).toMatchObject({ status: "PENDING" });
    expect(await sweep(14)).toMatchObject({ reminded: 0, expired: 1 });
    expect(await sweep(14)).toMatchObject({ reminded: 0, expired: 0 });
    expect(commsCalls).toHaveLength(4);
    expect(await retryFailedNotificationDeliveriesOnce(db, log, { tenantId: fam.tenantId }))
      .toMatchObject({ delivered: 1 });
    expect(await store.get(fam.recId)).toMatchObject({ status: "PENDING", expiresAt: null });
    const expired = (await store.get(rec.id))!;
    expect(expired.status).toBe("EXPIRED");
    expect(dedupeAgainstPending([rec], [expired], now(28))).toEqual([rec]);
    expect(commsCalls.map(({ body }) => [body.template, body.userId])).toEqual([
      ["recommendation_reminder", fam.parentId], ["recommendation_reminder", fam.teacherId],
      ["recommendation_reminder", fam.parentId], ["recommendation_reminder", fam.teacherId],
      ["recommendation_expired", fam.parentId],
    ]);
    expect(new Set(commsCalls.map(({ body }) => body.eventKey)).size).toBe(5);
  });

  it("before 24 h nothing is sent, and the card already says which level is in use and that it is provisional", async () => {
    const fam = await seedFamily();
    expect(await pass(fam, 23)).toEqual({ due: 0, reminded: 0, escalated: 0, failed: 0 });
    expect(commsCalls).toHaveLength(0);
    expect(await tasksOf(fam)).toHaveLength(0);

    const card = await cardFor(fam, "parent");
    expect(card.placementConsent).toEqual({
      subjectKey: "math",
      servedBand: "7",
      servedPolicy: DELIVERY_POLICY_VERSION,
      proposedBand: fam.proposedBand,
      provisional: true,
      remindersSent: 0,
      lastReminderAt: null,
      nextReminderAt: at(fam, 24).toISOString(),
      escalatedAt: null,
    });
    expect(fam.proposedBand, "the fixture proposes a different level than the one in use").not.toBe("7");
  });

  it("reminds the parent at 24 h and 72 h, escalates to the teacher at 72 h, and never applies the placement", async () => {
    const fam = await seedFamily();

    // 24 h: one reminder to the parent, through comms-svc, naming the level in use.
    expect(await pass(fam, 25)).toEqual({ due: 1, reminded: 1, escalated: 0, failed: 0 });
    expect(commsCalls).toHaveLength(1);
    expect(commsCalls[0]!.body).toMatchObject({
      parentId: fam.parentId,
      learnerId: fam.learnerId,
      count: 1,
      reminder: { stage: "24h", servedLevel: "7" },
    });
    expect(commsCalls[0]!.headers.get("x-idempotency-key")).toBe(`${REMINDER_24H}:${fam.learnerId}:${fam.parentId}`);
    let tasks = await tasksOf(fam);
    expect(tasks.map((t) => [t.kind, t.audienceRole, t.status])).toEqual([[REMINDER_24H, "parent", "delivered"]]);
    expect(tasks[0]!.body).toContain("Lessons keep using grade 7 until you decide.");
    expect(tasks[0]!.body).toContain("Nothing changes until you approve it.");
    expect(tasks[0]!.deepLink).toMatchObject({ recommendationId: fam.recId, path: `/parent/learners/${fam.learnerId}?recommendation=${fam.recId}` });
    expect((await cardFor(fam, "parent")).placementConsent).toMatchObject({
      servedBand: "7",
      provisional: true,
      remindersSent: 1,
      nextReminderAt: at(fam, 72).toISOString(),
      escalatedAt: null,
    });

    // Running again, and after the parent has read the reminder, sends nothing new.
    await db.update(notificationTasks).set({ status: "read", readAt: new Date() }).where(eq(notificationTasks.id, tasks[0]!.id));
    expect(await pass(fam, 26)).toEqual({ due: 1, reminded: 0, escalated: 0, failed: 0 });
    expect(await pass(fam, 60)).toMatchObject({ reminded: 0, escalated: 0 });
    expect(commsCalls).toHaveLength(1);
    expect(await tasksOf(fam)).toHaveLength(1);

    // 72 h: the second reminder, and the teacher is told. The teacher gets no parent notice.
    expect(await pass(fam, 73)).toEqual({ due: 1, reminded: 1, escalated: 1, failed: 0 });
    expect(commsCalls).toHaveLength(2);
    expect(commsCalls[1]!.body).toMatchObject({ parentId: fam.parentId, reminder: { stage: "72h", servedLevel: "7" } });
    tasks = await tasksOf(fam);
    expect(tasks.map((t) => `${t.kind}:${t.audienceRole}`).sort()).toEqual(
      [`${REMINDER_24H}:parent`, `${REMINDER_72H}:parent`, `${PLACEMENT_ESCALATION_KIND}:teacher`].sort(),
    );
    const escalation = tasks.find((t) => t.kind === PLACEMENT_ESCALATION_KIND)!;
    expect(escalation.audienceUserId).toBe(fam.teacherId);
    expect(escalation.priority).toBe("high");
    expect(escalation.body).toContain("Only a parent can approve it");
    expect(escalation.body).toContain("Lessons keep using grade 7 until a parent decides.");
    expect(escalation.deepLink).toMatchObject({ path: `/teacher/students/${fam.learnerId}/adaptive?recommendation=${fam.recId}` });

    const parentCard = (await cardFor(fam, "parent")).placementConsent;
    expect(parentCard).toMatchObject({ remindersSent: 2, nextReminderAt: null, provisional: true, servedBand: "7" });
    expect(parentCard.escalatedAt).not.toBeNull();
    // The teacher sees the same facts on the same card.
    expect((await cardFor(fam, "teacher")).placementConsent).toMatchObject({ remindersSent: 2, servedBand: "7", provisional: true });

    // Thirty days of passes later: no more notices, and nothing was ever applied.
    for (const hours of [74, 96, 24 * 7, 24 * 30]) {
      expect(await pass(fam, hours)).toMatchObject({ reminded: 0, escalated: 0 });
    }
    expect(commsCalls).toHaveLength(2);
    expect(await tasksOf(fam)).toHaveLength(3);
    await expectNothingApplied(fam);
  });

  it("a teacher cannot approve the unanswered placement, even after the escalation", async () => {
    const fam = await seedFamily();
    await pass(fam, 73);
    const res = await (await app(fam)).inject({
      method: "POST",
      url: `/api/recommendations/${fam.recId}/accept`,
      headers: { "x-actor-role": "teacher", "x-actor-id": fam.teacherId },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    await expectNothingApplied(fam);
  });

  it("several subjects fold into one notice per parent and stage, with one task per card", async () => {
    const fam = await seedFamily({ subjects: { math: -1.2, reading: -1.2 } });
    const result = await pass(fam, 25);
    expect(result).toMatchObject({ due: 2, reminded: 2, failed: 0 });
    expect(commsCalls).toHaveLength(1);
    expect(commsCalls[0]!.body).toMatchObject({ count: 2, reminder: { stage: "24h", servedLevel: "7" } });
    expect((await tasksOf(fam)).map((t) => t.kind)).toEqual([REMINDER_24H, REMINDER_24H]);
  });

  it("a card the parent has answered is not reminded", async () => {
    for (const status of ["DECLINED", "APPLIED", "DEFERRED", "WITHDRAWN"] as const) {
      const fam = await seedFamily();
      await db.update(profileRecommendationsV2).set({ status }).where(eq(profileRecommendationsV2.id, fam.recId));
      expect(await pass(fam, 80), status).toEqual({ due: 0, reminded: 0, escalated: 0, failed: 0 });
      expect(await tasksOf(fam)).toHaveLength(0);
    }
    expect(commsCalls).toHaveLength(0);
  });

  it("when the job was down past 72 h, only the 72 h reminder is sent", async () => {
    const fam = await seedFamily();
    expect(await pass(fam, 80)).toEqual({ due: 1, reminded: 1, escalated: 1, failed: 0 });
    expect(commsCalls).toHaveLength(1);
    expect(commsCalls[0]!.body.reminder).toEqual({ stage: "72h", servedLevel: "7" });
    expect((await tasksOf(fam)).map((t) => t.kind).sort()).toEqual([PLACEMENT_ESCALATION_KIND, REMINDER_72H].sort());
    expect((await cardFor(fam, "parent")).placementConsent).toMatchObject({ remindersSent: 1, nextReminderAt: null });
  });

  it("a failed delivery keeps the task, is tried again after its backoff on the same row, and never doubles", async () => {
    const fam = await seedFamily();
    commsStatus = 500;
    expect(await pass(fam, 25)).toEqual({ due: 1, reminded: 1, escalated: 0, failed: 1 });
    let [task] = await tasksOf(fam);
    expect(task!.status).toBe("failed");
    expect(task!.attempts).toBe(1);
    expect(task!.lastError).toBe("http_500");
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "recommendation.placement_reminder_delivery_failed", stage: "24h" }),
      expect.any(String),
    );

    // The retry waits for the notifier's backoff, counted from the failed pass.
    commsStatus = 200;
    expect(task!.deliverAfter!.getTime()).toBe(at(fam, 25).getTime() + notifyRetryBackoffMs(1));
    const early = await sendPlacementConsentRemindersOnce(db, log, {
      tenantId: fam.tenantId,
      now: new Date(task!.deliverAfter!.getTime() - 1000),
    });
    expect(early).toMatchObject({ reminded: 0, failed: 0 });
    expect(commsCalls).toHaveLength(1);

    const retried = await sendPlacementConsentRemindersOnce(db, log, {
      tenantId: fam.tenantId,
      now: new Date(task!.deliverAfter!.getTime() + 1000),
    });
    expect(retried).toEqual({ due: 1, reminded: 0, escalated: 0, failed: 0 });
    expect(commsCalls).toHaveLength(2);
    expect(commsCalls[1]!.headers.get("x-idempotency-key")).toBe(commsCalls[0]!.headers.get("x-idempotency-key"));
    const all = await tasksOf(fam);
    expect(all).toHaveLength(1);
    [task] = all;
    expect(task!.status).toBe("delivered");
    expect(task!.attempts).toBe(2);
    await expectNothingApplied(fam);
  });

  it("with no parent contact on record, the escalation tells the teacher to invite a parent", async () => {
    const fam = await seedFamily({ parentEmail: null });
    expect(await pass(fam, 73)).toMatchObject({ due: 1, escalated: 1 });
    const escalation = (await tasksOf(fam)).find((t) => t.kind === PLACEMENT_ESCALATION_KIND)!;
    expect(escalation.body).toContain("No parent contact is on record for this learner. Invite a parent from the learner's page.");
    expect(escalation.body).toContain("Lessons keep using grade 7 until a parent decides.");
    await expectNothingApplied(fam);
  });
});
