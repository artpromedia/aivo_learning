/**
 * Decision concurrency + typed conflict states against REAL Postgres,
 * through the real Fastify app (auth hook dev headers + canonical
 * learner-access resolver + Drizzle store).
 *
 * Pinned guarantees:
 *   - two concurrent accepts → exactly ONE durable effect; the loser gets a
 *     typed 409 already_decided (or an idempotent 200 alreadyDecided when it
 *     IS the same decision by the same actor);
 *   - a stale base profile version answers 409 stale_recommendation and
 *     leaves the row PENDING with decision fields cleared — re-decidable;
 *   - a "not_now" decline stamps cooldownUntil ≈ +NOT_NOW_SUPPRESSION_DAYS
 *     (the service-side write behind the client's two-week promise);
 *   - engagement acknowledge is idempotent per (rec, actor);
 *   - caregiver reads get caregiverSummary (never teacher/therapist
 *     narratives) but cannot decide non-approvable types; therapists read
 *     their projection but never decide; learner-scoped reads are 403;
 *   - school_governed rows: parent decide → typed 403; teacher decide
 *     allowed for delegable types under the district policy;
 *   - caregiver/therapist INFORM audiences produce notification_tasks rows.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  brainStates,
  createDb,
  adaptiveEventOutbox,
  districtSettings,
  learnerAdaptiveProfiles,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  recommendationEngagements,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { notifyCareTeamOfPending } from "../services/recommendation-notifier.js";
import {
  NOT_NOW_SUPPRESSION_DAYS,
  defaultRequiredRecipients,
  type ProfileRecommendation,
} from "../services/types.js";
import { actorHeaders } from "./test-auth-headers.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const DAY_MS = 24 * 60 * 60 * 1000;

describeDb("decision concurrency + audience projections (Postgres)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let app: FastifyInstance;
  let tenantId: string;
  let parentId: string;
  let coParentId: string;
  let teacherId: string;
  let caregiverId: string;
  let therapistId: string;
  let learnerUserId: string;
  let learnerId: string;

  function baseRec(
    type: ProfileRecommendation["type"],
    proposedValue: unknown,
    overrides: Partial<ProfileRecommendation> = {},
  ): ProfileRecommendation {
    const now = new Date().toISOString();
    return {
      id: randomUUID(),
      learnerId,
      tenantId,
      type,
      title: "Concurrency test recommendation",
      parentSummary: "Parent summary",
      teacherSummary: "Teacher summary",
      therapistSummary: "Therapist summary",
      caregiverSummary: "Caregiver summary",
      learnerSummary: "Learner summary",
      currentValue: null,
      proposedValue,
      confidence: 0.8,
      evidenceSufficiency: "adequate",
      severity: "notice",
      evidence: [{ source: "lesson", summary: "observed in lessons" }],
      safety: {
        requiresParentApproval: true,
        affectsIEP: false,
        affectsInstructionalAccess: true,
        reversible: true,
      },
      status: "PENDING",
      requiredRecipients: [{ role: "parent" }],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    tenantId = randomUUID();
    parentId = randomUUID();
    coParentId = randomUUID();
    teacherId = randomUUID();
    caregiverId = randomUUID();
    therapistId = randomUUID();
    learnerUserId = randomUUID();
    learnerId = randomUUID();

    await db.insert(tenants).values({ id: tenantId, name: "concurrency-test", type: "B2C_FAMILY" });
    await db.insert(users).values([
      { id: parentId, tenantId, name: "Parent One", role: "PARENT", email: `p1-${tenantId}@t.local` },
      { id: coParentId, tenantId, name: "Parent Two", role: "PARENT", email: `p2-${tenantId}@t.local` },
      { id: teacherId, tenantId, name: "Teacher", role: "TEACHER", email: `t-${tenantId}@t.local` },
      { id: caregiverId, tenantId, name: "Caregiver", role: "CAREGIVER", email: `c-${tenantId}@t.local` },
      { id: therapistId, tenantId, name: "Therapist", role: "THERAPIST", email: `th-${tenantId}@t.local` },
      { id: learnerUserId, tenantId, name: "Learner", role: "LEARNER", email: `l-${tenantId}@t.local` },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: learnerUserId,
      parentId,
      name: "Concurrency Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: [],
      functioningLevelProfile: { deliveryLevel: "2" },
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
      masteryLevels: { math: 0.5 },
    });
    // ACCEPTED care-team relationships for every audience role.
    await db.insert(learnerParents).values({
      tenantId,
      learnerId,
      userId: coParentId,
      parentEmail: `p2-${tenantId}@t.local`,
      status: "ACCEPTED",
    });
    await db.insert(learnerTeachers).values({
      tenantId,
      learnerId,
      teacherEmail: `t-${tenantId}@t.local`,
      teacherUserId: teacherId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId,
      caregiverEmail: `c-${tenantId}@t.local`,
      caregiverUserId: caregiverId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    await db.insert(learnerTherapists).values({
      tenantId,
      learnerId,
      therapistEmail: `th-${tenantId}@t.local`,
      therapistUserId: therapistId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
    // District delegation so the type-list (not the flag) decides caregiver/
    // teacher outcomes.
    await db.insert(districtSettings).values({
      tenantId,
      approvalPolicy: { teacherApproval: true, caregiverApproval: true },
    });

    app = await buildApp({ skipJobs: true });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await db
      .delete(recommendationEngagements)
      .where(eq(recommendationEngagements.learnerId, learnerId));
    await db.delete(notificationTasks).where(eq(notificationTasks.learnerId, learnerId));
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db
      .delete(profileRecommendationSnapshots)
      .where(eq(profileRecommendationSnapshots.learnerId, learnerId));
    await db
      .delete(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId));
    await db
      .delete(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learnerParents).where(eq(learnerParents.learnerId, learnerId));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.learnerId, learnerId));
    await db.delete(learnerCaregivers).where(eq(learnerCaregivers.learnerId, learnerId));
    await db.delete(learnerTherapists).where(eq(learnerTherapists.learnerId, learnerId));
    await db.delete(districtSettings).where(eq(districtSettings.tenantId, tenantId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("two concurrent accepts produce exactly one effect and one typed conflict", async () => {
    const rec = await store.create(baseRec("accommodation_add", "read_aloud"));
    const revisionsBefore = (
      await db
        .select({ id: learnerAdaptiveProfiles.id })
        .from(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
    ).length;

    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: `/api/recommendations/${rec.id}/accept`,
        headers: actorHeaders("parent", parentId, tenantId),
        payload: {},
      }),
      app.inject({
        method: "POST",
        url: `/api/recommendations/${rec.id}/accept`,
        headers: actorHeaders("parent", coParentId, tenantId),
        payload: {},
      }),
    ]);
    const statuses = [r1.statusCode, r2.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = r1.statusCode === 200 ? r1 : r2;
    const loser = r1.statusCode === 409 ? r1 : r2;
    expect((winner.json() as { recommendation: { status: string } }).recommendation.status).toBe(
      "APPLYING",
    );
    const conflict = loser.json() as { error: string; status: string; decidedBy?: string };
    expect(conflict.error).toBe("already_decided");
    expect(["APPLYING", "APPLIED"]).toContain(conflict.status);

    // Exactly ONE governed revision was appended for the two requests.
    const revisionsAfter = (
      await db
        .select({ id: learnerAdaptiveProfiles.id })
        .from(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
    ).length;
    expect(revisionsAfter).toBe(revisionsBefore + 1);

    const row = await store.get(rec.id);
    expect(row?.status).toBe("APPLYING");
    expect(row?.appliedReceipt).toBeTruthy();
  });

  it("refuses to claim a legacy progression row after the deadline passed since the read", async () => {
    const rec = await store.create(baseRec("delivery_level_change", { subjectKey: "math", to: "5" }, {
      policyVersion: "candidate-policy-v2",
      expiresAt: null,
    }));
    expect((await store.get(rec.id))?.status).toBe("PENDING");
    await db.update(profileRecommendationsV2).set({ createdAt: new Date(Date.now() - 14 * 86_400_000) })
      .where(eq(profileRecommendationsV2.id, rec.id));
    await expect(store.update(rec.id, { status: "APPLYING" }, {
      expectStatusIn: ["PENDING"], requireBeforeDeadline: true,
    })).resolves.toBeNull();
    expect((await store.get(rec.id))?.status).toBe("PENDING");
  });

  it("a replay of the SAME decision by the same actor is idempotent (200 alreadyDecided)", async () => {
    const rec = await store.create(baseRec("accommodation_add", "extra_breaks"));
    const first = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(first.statusCode).toBe(200);
    const replay = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(replay.statusCode).toBe(200);
    const body = replay.json() as { alreadyDecided?: boolean; recommendation: { status: string } };
    expect(body.alreadyDecided).toBe(true);
    expect(body.recommendation.status).toBe("APPLYING");
  });

  it("stale base profile version answers 409 stale_recommendation and leaves the row PENDING", async () => {
    // A successful accept guarantees a current governed revision…
    const fresh = await store.create(baseRec("accommodation_add", "quiet_room"));
    const applied = await app.inject({
      method: "POST",
      url: `/api/recommendations/${fresh.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(applied.statusCode).toBe(200);
    const [latest] = await db
      .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(latest.profileVersion).toBeGreaterThanOrEqual(1);

    // …and a proposal computed against the PREVIOUS version conflicts.
    const stale = await store.create(
      baseRec("accommodation_add", "fidget_tools", {
        baseProfileVersion: latest.profileVersion - 1,
      }),
    );
    const res = await app.inject({
      method: "POST",
      url: `/api/recommendations/${stale.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({
      error: "stale_recommendation",
      baseProfileVersion: latest.profileVersion - 1,
      currentProfileVersion: latest.profileVersion,
    });

    // Nothing irreversible: row PENDING again, decision fields cleared.
    const row = await store.get(stale.id);
    expect(row?.status).toBe("PENDING");
    expect(row?.decidedBy).toBeNull();
    expect(row?.decidedAt).toBeNull();
    expect(row?.declineReason).toBeUndefined();
  });

  it("stale checks compare against the GOVERNING revision, never a newer pending synthesis", async () => {
    const [governing] = await db
      .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
      .from(learnerAdaptiveProfiles)
      .where(
        and(
          eq(learnerAdaptiveProfiles.learnerId, learnerId),
          eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
        ),
      )
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    // A synthesis above the governing head, still awaiting SPED review.
    const pendingVersion = governing.profileVersion + 1;
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: pendingVersion,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    });

    // Computed against the pending version: stale, and the 409 reports the
    // governing version as current — not the pending one.
    const againstPending = await store.create(
      baseRec("accommodation_add", "visual_schedule", { baseProfileVersion: pendingVersion }),
    );
    const stale = await app.inject({
      method: "POST",
      url: `/api/recommendations/${againstPending.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({
      error: "stale_recommendation",
      baseProfileVersion: pendingVersion,
      currentProfileVersion: governing.profileVersion,
    });

    // Computed against the governing version: current, despite the newer
    // pending row — it applies, landing ABOVE the pending version.
    const againstGoverning = await store.create(
      baseRec("accommodation_add", "visual_timer", { baseProfileVersion: governing.profileVersion }),
    );
    const applied = await app.inject({
      method: "POST",
      url: `/api/recommendations/${againstGoverning.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(applied.statusCode).toBe(200);
    expect((await store.get(againstGoverning.id))?.appliedReceipt?.profileVersionCreated).toBe(
      pendingVersion + 1,
    );
  });

  it("a not_now decline stamps cooldownUntil ≈ +14d on the row", async () => {
    const rec = await store.create(baseRec("tutor_strategy_change", { strategy: "gentler" }));
    const before = Date.now();
    const res = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/decline`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: { reason: "not_now · no re-suggest before test window" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { recommendation: { status: string; cooldownUntil: string | null } };
    expect(body.recommendation.status).toBe("DECLINED");
    const until = Date.parse(body.recommendation.cooldownUntil ?? "");
    expect(Number.isFinite(until)).toBe(true);
    const days = (until - before) / DAY_MS;
    expect(days).toBeGreaterThan(NOT_NOW_SUPPRESSION_DAYS - 0.01);
    expect(days).toBeLessThan(NOT_NOW_SUPPRESSION_DAYS + 0.01);
    // Persisted, not just echoed.
    const row = await store.get(rec.id);
    expect(Date.parse(row?.cooldownUntil ?? "")).toBe(until);
  });

  it("engagement acknowledge is idempotent per actor; body actorRole rejected", async () => {
    const rec = await store.create(baseRec("self_regulation_support_add", "breathing_breaks"));
    const forged = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/engagements`,
      headers: actorHeaders("caregiver", caregiverId, tenantId),
      payload: { kind: "acknowledged", actorRole: "parent" },
    });
    expect(forged.statusCode).toBe(400);

    const first = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/engagements`,
      headers: actorHeaders("caregiver", caregiverId, tenantId),
      payload: { kind: "acknowledged" },
    });
    expect(first.statusCode).toBe(201);
    const firstBody = first.json() as { engagement: { id: string; actorRole: string } };
    expect(firstBody.engagement.actorRole).toBe("caregiver");

    const replay = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/engagements`,
      headers: actorHeaders("caregiver", caregiverId, tenantId),
      payload: { kind: "acknowledged" },
    });
    expect(replay.statusCode).toBe(200);
    const replayBody = replay.json() as {
      engagement: { id: string };
      alreadyRecorded: boolean;
    };
    expect(replayBody.alreadyRecorded).toBe(true);
    expect(replayBody.engagement.id).toBe(firstBody.engagement.id);

    const rows = await db
      .select()
      .from(recommendationEngagements)
      .where(
        and(
          eq(recommendationEngagements.recommendationId, rec.id),
          eq(recommendationEngagements.kind, "acknowledged"),
        ),
      );
    expect(rows).toHaveLength(1);

    // The engagement list is readable under the same scope.
    const list = await app.inject({
      method: "GET",
      url: `/api/recommendations/${rec.id}/engagements`,
      headers: actorHeaders("therapist", therapistId, tenantId),
    });
    expect(list.statusCode).toBe(200);
    expect((list.json() as { engagements: unknown[] }).engagements).toHaveLength(1);
  });

  it("caregiver reads its projection and decides a family learner's delivery level under D3", async () => {
    const rec = await store.create(
      baseRec("delivery_level_change", { to: "3" }),
    );
    const read = await app.inject({
      method: "GET",
      url: `/api/recommendations/${rec.id}`,
      headers: actorHeaders("caregiver", caregiverId, tenantId),
    });
    expect(read.statusCode).toBe(200);
    const view = read.json() as ProfileRecommendation;
    expect(view.caregiverSummary).toBe("Caregiver summary");
    expect(view.teacherSummary).toBeNull();
    expect(view.therapistSummary).toBeNull();
    expect(view.learnerSummary).toBeNull();
    expect(view.evidence).toEqual([]);
    expect(view.title).toBe("Concurrency test recommendation");

    // WS1.6 (D3): on a family (B2C_FAMILY) tenant a designated caregiver may
    // approve a delivery-level change; the server wires the enrollment lookup.
    const decide = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("caregiver", caregiverId, tenantId),
      payload: {},
    });
    expect(decide.statusCode, decide.body).toBe(200);
  });

  it("therapist reads its projection; decisions stay forbidden", async () => {
    const rec = await store.create(baseRec("sensory_setting_change", { reducedMotion: true }));
    const read = await app.inject({
      method: "GET",
      url: `/api/recommendations/learner/${learnerId}`,
      headers: actorHeaders("therapist", therapistId, tenantId),
    });
    expect(read.statusCode).toBe(200);
    const listed = (read.json() as { recommendations: ProfileRecommendation[] }).recommendations;
    const view = listed.find((r) => r.id === rec.id);
    expect(view?.therapistSummary).toBe("Therapist summary");
    expect(view?.caregiverSummary).toBeNull();
    expect(view?.learnerSummary).toBeNull();

    const decide = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("therapist", therapistId, tenantId),
      payload: {},
    });
    expect(decide.statusCode).toBe(403);
  });

  it("learner-scoped reads are refused outright", async () => {
    const list = await app.inject({
      method: "GET",
      url: `/api/recommendations/learner/${learnerId}`,
      headers: actorHeaders("learner", learnerUserId, tenantId),
    });
    expect(list.statusCode).toBe(403);
    expect((list.json() as { error: string }).error).toBe("learner_scope_forbidden");
  });

  it("school_governed: parent decide 403 typed; teacher decide allowed for a delegable type", async () => {
    const rec = await store.create(
      baseRec("tutor_strategy_change", { strategy: "worked_examples" }, {
        decisionScope: "school_governed",
      }),
    );
    const parent = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("parent", parentId, tenantId),
      payload: {},
    });
    expect(parent.statusCode).toBe(403);
    expect((parent.json() as { error: string }).error).toBe("school_governed_decision");

    const teacher = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: actorHeaders("teacher", teacherId, tenantId),
      payload: {},
    });
    expect(teacher.statusCode).toBe(200);
    expect((teacher.json() as { recommendation: { status: string } }).recommendation.status).toBe(
      "APPLYING",
    );
  });

  it("caregiver + therapist INFORM audiences get durable notification_tasks rows", async () => {
    const rec = baseRec("self_regulation_support_add", "calming_corner", {
      requiredRecipients: defaultRequiredRecipients("self_regulation_support_add"),
    });
    expect(rec.requiredRecipients).toEqual([
      { role: "parent" },
      { role: "caregiver" },
      { role: "therapist" },
    ]);
    const log = { info: vi.fn(), warn: vi.fn() };
    await notifyCareTeamOfPending(db, log, { learnerId, recommendations: [rec] });
    const tasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, rec.id));
    const byRole = new Map(tasks.map((t) => [t.audienceRole, t]));
    expect(byRole.get("caregiver")?.audienceUserId).toBe(caregiverId);
    expect(byRole.get("therapist")?.audienceUserId).toBe(therapistId);
    expect(byRole.has("parent")).toBe(true);
    // Not named in requiredRecipients → the teacher is NOT notified.
    expect(byRole.has("teacher")).toBe(false);
  });
});
