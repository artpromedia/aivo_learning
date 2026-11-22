/**
 * One synthetic learner through a real amendment, across every consumer of
 * the school plan (acceptance rows IEP-01, IEP-04, IEP-05, IEP-08, IEP-09,
 * DISC-02). Real Postgres, the real iep-svc app (activation gate, amendment
 * saga, acknowledgement routes), and the REAL downstream readers of
 * assessment-svc (Discovery access context) and tutor-svc (goal binding) run
 * against the same database. Skips cleanly without AIVO_TEST_DATABASE_URL.
 *
 * Nothing downstream consumes the IEP version events: every reader pulls the
 * version in force from Postgres (`@aivo/db` selectEffectiveIepVersion). So
 * the event cases prove what that design must guarantee — the readers'
 * answers are identical whether the outbox was never drained (missed
 * events), drained once, replayed (duplicates) or delivered in reverse
 * (out of order) — and that activation itself is idempotent and race-safe.
 *
 * The only fixture shortcut is the passage of time: the clock is moved past
 * V2's start date with a fake `Date` (tokens are re-minted for that clock).
 */
process.env.NODE_ENV = "test";

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import {
  districtSettings,
  learnerAccessGrants,
  readEffectiveCanonicalIepSupports,
  spedAccommodations,
  spedGoals,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedOutbox,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { signJWT } from "@aivo/security";
import { setupTestStack, type TestStack } from "./helpers.js";
import { applyMinorAmendment, auth, isoDay, outboxPayloads, seedActivePlan, type ActivatablePlan } from "./activation-fixture.js";
import { drainSpedOutboxOnce } from "../../lib/outbox.js";
import { _resetInProcessBusForTest, getRealtimeBus } from "../../realtime/bus.js";
// The real downstream readers, from their own services.
import { loadBaselineAccessContext } from "../../../../assessment-svc/src/services/baseline-access-context.js";
import { invalidateIepCutoverCache, registerLegacyIepWriteGate } from "../../../../assessment-svc/src/lib/iep-cutover.js";
import { reconcileHeldIepGoalBinding, resolveApprovedIepGoalObjective } from "../../../../tutor-svc/src/lib/teaching-contract.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";

beforeAll(async () => {
  stack = await setupTestStack();
  if (stack) {
    // assessment-svc reads the tenant's plane from the durable override
    // through the handle its app registers at boot; do the same here.
    registerLegacyIepWriteGate({ addHook() {} } as never, stack.db);
  }
}, 120_000);

afterEach(() => {
  vi.useRealTimers();
});

const approvedLookup = { status: "approved", revision: { id: "rev-synthetic", profileVersion: 1 }, requiredAccommodations: [] } as never;

async function cutOver(db: Database, tenantId: string) {
  await db.insert(districtSettings).values({ tenantId, featureOverrides: { iepCanonicalCutover: true } }).onConflictDoUpdate({ target: districtSettings.tenantId, set: { featureOverrides: { iepCanonicalCutover: true } } });
  invalidateIepCutoverCache(tenantId);
}

async function token(sub: string, tenantId: string, role: string) {
  return signJWT({ sub, tenantId, role }, "30m");
}

async function get(s: TestStack, url: string, bearer: string) {
  const res = await s.app.inject({ method: "GET", url, headers: auth(bearer) });
  return { status: res.statusCode, body: res.statusCode === 200 ? res.json() : res.body };
}

/** Every reader's answer about which version governs, in one comparable object. */
async function readAll(s: TestStack, f: ActivatablePlan, tokens: { guardian: string; teacher: string; provider: string; caseManager: string }) {
  const id = f.identity;
  const [overview, pkg, roster, detail, learnerImpl, provider] = await Promise.all([
    get(s, `/api/iep/family/${id.learnerId}/overview`, tokens.guardian),
    get(s, `/api/iep/learners/${id.learnerId}/export/parent-package`, tokens.guardian),
    get(s, `/api/iep/teachers/me/implementation`, tokens.teacher),
    get(s, `/api/iep/teachers/me/implementation/${id.learnerId}`, tokens.teacher),
    get(s, `/api/iep/learners/${id.learnerId}/implementation`, tokens.caseManager),
    get(s, `/api/iep/providers/me/services`, tokens.provider),
  ]);
  const access = await loadBaselineAccessContext(s.db, id.learnerId, id.tenantId);
  const supports = await readEffectiveCanonicalIepSupports(s.db, { tenantId: id.tenantId, learnerId: id.learnerId });
  const rosterRow = (roster.body as any)?.learners?.find((l: any) => l.learnerId === id.learnerId);
  return {
    family: { version: (overview.body as any).version?.id, scheduled: (overview.body as any).scheduledVersion?.id ?? null },
    download: { version: (pkg.body as any).activeVersion?.id, scheduled: (pkg.body as any).scheduledVersion?.id ?? null },
    teacherRoster: { version: rosterRow?.activeVersion?.id ?? null, scheduled: rosterRow?.scheduledVersion?.id ?? null },
    teacherDetail: {
      version: (detail.body as any).activeVersion?.id ?? null,
      scheduled: (detail.body as any).scheduledVersion?.id ?? null,
      accommodationVersions: [...new Set(((detail.body as any).accommodations ?? []).map((a: any) => a.versionId))],
      dutyVersions: [...new Set(((detail.body as any).responsibilities ?? []).map((r: any) => r.versionId))].sort(),
    },
    caseManagerView: { version: (learnerImpl.body as any).version?.id ?? null, scheduled: (learnerImpl.body as any).scheduledVersion?.id ?? null },
    providerPrescriptionVersions: [...new Set(((provider.body as any).prescriptions ?? []).filter((p: any) => p.learnerId === id.learnerId).map((p: any) => `${p.versionId}:${p.appliesFromScheduledVersion ? "scheduled" : "in_force"}`))].sort(),
    discovery: { version: access.sources.iepSourceVersion?.versionId ?? null, scheduled: access.sources.iepScheduledVersionId ?? null, reducedMotion: access.sensory.reducedMotion },
    tutorSource: supports.source?.versionId ?? null,
  };
}

describe("amendment journey: one version in force for every consumer", () => {
  it("V1 → V2 with a later start: every reader holds V1 until the date, then moves to V2; events never change the answer", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const id = f.identity;
    await cutOver(s.db, id.tenantId);
    const v1 = f.versionId;

    // Teacher and provider acknowledge their V1 duties through the route.
    const v1Duties = await s.db.select().from(spedImplementationResponsibilities).where(eq(spedImplementationResponsibilities.versionId, v1));
    for (const d of v1Duties) {
      const bearer = d.personId === id.teacher.id ? id.teacher.token : id.provider.token;
      const ack = await s.app.inject({ method: "POST", url: `/api/iep/responsibilities/${d.id}/acknowledge`, headers: auth(bearer), payload: { note: "Received." } });
      expect(ack.statusCode, ack.body).toBe(200);
    }

    // The tutor binds an individualized lesson to V1's goal.
    const boundV1 = await resolveApprovedIepGoalObjective(s.db, { tenantId: id.tenantId, learnerId: id.learnerId, iepGoalId: f.goalId, lookup: approvedLookup });
    expect(boundV1.status).toBe("ok");
    const heldBinding = (boundV1 as any).binding;
    expect(heldBinding.iepSourceVersionId).toBe(v1);

    // The team approves an amendment: reduced motion added to the classroom
    // accommodation, taking effect in a week.
    const [accommodation] = await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.id, f.accommodationId));
    const startsOn = isoDay(7);
    const [v1Row] = await s.db.select({ effectiveStart: spedIepVersions.effectiveStart }).from(spedIepVersions).where(eq(spedIepVersions.id, v1));
    const { decision, recommendationId } = await applyMinorAmendment(s, f, v1, [
      {
        kind: "update_accommodation",
        accommodationId: f.accommodationId,
        from: { name: accommodation!.name, description: accommodation!.description },
        to: { name: accommodation!.name, description: "Time and a half on reading tasks. Reduced motion: no animation on screens.", context: ["instruction"], settings: ["general education classroom"], evidence: [] },
      },
      { kind: "set_effective_start", from: { effectiveStart: v1Row!.effectiveStart }, to: { effectiveStart: startsOn } },
    ]);
    expect(decision.saga?.state, JSON.stringify(decision.saga)).toBe("completed");
    const v2 = decision.saga!.resultingVersionId!;
    const [v2Row] = await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.id, v2));
    expect(v2Row!.state).toBe("active");
    expect(v2Row!.effectiveStart).toBe(startsOn);

    const tokensNow = { guardian: id.guardian.token, teacher: id.teacher.token, provider: id.provider.token, caseManager: id.caseManager.token };

    // ---- Before V2's start: V1 in force everywhere, V2 announced. ----------
    const before = await readAll(s, f, tokensNow);
    expect(before).toEqual({
      family: { version: v1, scheduled: v2 },
      download: { version: v1, scheduled: v2 },
      teacherRoster: { version: v1, scheduled: v2 },
      teacherDetail: { version: v1, scheduled: v2, accommodationVersions: [v1], dutyVersions: [v2] },
      caseManagerView: { version: v1, scheduled: v2 },
      providerPrescriptionVersions: [`${v1}:in_force`, `${v2}:scheduled`].sort(),
      discovery: { version: v1, scheduled: v2, reducedMotion: false },
      tutorSource: v1,
    });

    // The changed classroom duty is re-delivered on V2 and can be
    // acknowledged before it applies.
    const changedDuty = (await s.db.select().from(spedImplementationResponsibilities).where(and(eq(spedImplementationResponsibilities.versionId, v2), eq(spedImplementationResponsibilities.subjectKind, "accommodation"))))[0]!;
    expect(changedDuty.state).toBe("pending_ack");
    const ackV2 = await s.app.inject({ method: "POST", url: `/api/iep/responsibilities/${changedDuty.id}/acknowledge`, headers: auth(id.teacher.token), payload: { note: "Will use reduced motion from the start date." } });
    expect(ackV2.statusCode, ackV2.body).toBe(200);

    // The held tutor binding is still V1's goal while V1 governs.
    const supportsBefore = await readEffectiveCanonicalIepSupports(s.db, { tenantId: id.tenantId, learnerId: id.learnerId });
    expect(reconcileHeldIepGoalBinding(heldBinding, supportsBefore)).toEqual({ action: "keep" });

    // A Discovery run started now is bound to V1 (persisted provenance).
    const runUnderV1 = await loadBaselineAccessContext(s.db, id.learnerId, id.tenantId);

    // ---- Event chaos: missed, delivered, duplicated, reversed. ------------
    // Nothing drained yet = every event "missed" by any consumer. The answer
    // above was produced in that state. Now deliver, replay and reverse.
    _resetInProcessBusForTest();
    const bus = await getRealtimeBus();
    const seen: { type: string; payload: any }[] = [];
    const unsub = await bus.subscribe(`aivo.events.${EVENTS.IEP_VERSION_ACTIVATED}`, (env: any) => seen.push({ type: EVENTS.IEP_VERSION_ACTIVATED, payload: env?.payload ?? env }));
    for (let i = 0; i < 20; i++) {
      const stats = await drainSpedOutboxOnce(s.db, { batchSize: 200 });
      if (stats.claimed === 0) break;
    }
    expect(await readAll(s, f, tokensNow)).toEqual(before);
    // Duplicate delivery: publish every activation envelope of this plan again, in REVERSE order.
    const envelopes = (await s.db.select({ envelope: spedOutbox.envelope }).from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_VERSION_ACTIVATED)))
      .map((r) => r.envelope as any)
      .filter((e) => e?.payload?.planId === f.planId);
    for (const env of [...envelopes].reverse()) await bus.publish(`aivo.events.${EVENTS.IEP_VERSION_ACTIVATED}`, env);
    unsub();
    expect(await readAll(s, f, tokensNow)).toEqual(before);
    // The activation events carry a key that orders head changes.
    const activations = await outboxPayloads(s, EVENTS.IEP_VERSION_ACTIVATED, f.planId);
    expect(activations.map((p) => p.versionId)).toEqual(expect.arrayContaining([v1, v2]));
    const byVersion = Object.fromEntries(activations.map((p) => [p.versionId as string, p]));
    expect(Date.parse(byVersion[v2]!.headChangedAt as string)).toBeGreaterThan(Date.parse(byVersion[v1]!.headChangedAt as string));
    expect(byVersion[v2]!.effectiveStart).toBe(startsOn);
    expect(seen.filter((e) => e.payload?.planId === f.planId).length).toBeGreaterThanOrEqual(2);

    // ---- Replaying the decision never mints a second V2. ------------------
    const replay = await s.app.inject({ method: "POST", url: `/api/iep/recommendations/${recommendationId}/decision`, headers: auth(id.caseManager.token), payload: { outcome: "approved", reason: "Again." } });
    expect([404, 409]).toContain(replay.statusCode);
    const activeVersions = await s.db.select({ id: spedIepVersions.id }).from(spedIepVersions).where(and(eq(spedIepVersions.planId, f.planId), eq(spedIepVersions.state, "active")));
    expect(activeVersions.map((v) => v.id)).toEqual([v2]);

    // ---- The start date arrives. ------------------------------------------
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${isoDay(8)}T15:00:00Z`));
    const tokensLater = {
      guardian: await token(id.guardian.id, id.tenantId, "PARENT"),
      teacher: await token(id.teacher.id, id.tenantId, "TEACHER"),
      provider: await token(id.provider.id, id.tenantId, "THERAPIST"),
      caseManager: await token(id.caseManager.id, id.tenantId, "TEACHER"),
    };
    const after = await readAll(s, f, tokensLater);
    expect(after).toEqual({
      family: { version: v2, scheduled: null },
      download: { version: v2, scheduled: null },
      teacherRoster: { version: v2, scheduled: null },
      teacherDetail: { version: v2, scheduled: null, accommodationVersions: [v2], dutyVersions: [v2] },
      caseManagerView: { version: v2, scheduled: null },
      providerPrescriptionVersions: [`${v2}:in_force`],
      discovery: { version: v2, scheduled: null, reducedMotion: true },
      tutorSource: v2,
    });

    // The run started before the date keeps V1 provenance; history is not rewritten.
    expect(runUnderV1.sources.iepSourceVersion?.versionId).toBe(v1);
    expect(runUnderV1.sensory.reducedMotion).toBe(false);

    // The tutor's held V1 goal follows lineage to V2's copy and rebinds.
    const supportsAfter = await readEffectiveCanonicalIepSupports(s.db, { tenantId: id.tenantId, learnerId: id.learnerId });
    const verdict = reconcileHeldIepGoalBinding(heldBinding, supportsAfter);
    expect(verdict.action).toBe("rebind");
    const [v2Goal] = await s.db.select({ id: spedGoals.id }).from(spedGoals).where(eq(spedGoals.versionId, v2));
    expect((verdict as any).goalId).toBe(v2Goal!.id);
    const rebound = await resolveApprovedIepGoalObjective(s.db, { tenantId: id.tenantId, learnerId: id.learnerId, iepGoalId: v2Goal!.id, lookup: approvedLookup });
    expect((rebound as any).binding.iepSourceVersionId).toBe(v2);
    expect((rebound as any).binding.continuesGoalId).toBe(f.goalId);
    // V1's goal no longer binds a NEW lesson.
    const staleBind = await resolveApprovedIepGoalObjective(s.db, { tenantId: id.tenantId, learnerId: id.learnerId, iepGoalId: f.goalId, lookup: approvedLookup });
    expect(staleBind).toMatchObject({ status: "refused", reason: "iep_goal_not_in_version_in_force" });

    // ---- The teacher's assignment ends: access ends on the next read. ----
    await s.db.update(learnerAccessGrants).set({ status: "REVOKED" }).where(and(eq(learnerAccessGrants.learnerId, id.learnerId), eq(learnerAccessGrants.userId, id.teacher.id)));
    const rosterAfterRevoke = await get(s, `/api/iep/teachers/me/implementation`, tokensLater.teacher);
    expect((rosterAfterRevoke.body as any).learners.map((l: any) => l.learnerId)).not.toContain(id.learnerId);
    const detailAfterRevoke = await get(s, `/api/iep/teachers/me/implementation/${id.learnerId}`, tokensLater.teacher);
    expect(detailAfterRevoke.status).toBe(403);
  }, 120_000);

  it("two amendments racing on the same base: exactly one becomes the plan head", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const [accommodation] = await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.id, f.accommodationId));
    const patch = (description: string) => ({
      kind: "update_accommodation",
      accommodationId: f.accommodationId,
      from: { name: accommodation!.name, description: accommodation!.description },
      to: { name: accommodation!.name, description, context: ["instruction"], settings: ["general education classroom"], evidence: [] },
    });
    const results = await Promise.allSettled([
      applyMinorAmendment(s, f, f.versionId, [patch("Race A: reduced motion.")]),
      applyMinorAmendment(s, f, f.versionId, [patch("Race B: quiet audio.")]),
    ]);
    const completed = results.filter((r) => r.status === "fulfilled" && r.value.decision.saga?.state === "completed");
    expect(completed.length).toBe(1);
    const active = await s.db.select({ id: spedIepVersions.id }).from(spedIepVersions).where(and(eq(spedIepVersions.planId, f.planId), eq(spedIepVersions.state, "active")));
    expect(active).toHaveLength(1);
    // The losing amendment never left live duties behind.
    const live = await s.db
      .select({ versionId: spedImplementationResponsibilities.versionId })
      .from(spedImplementationResponsibilities)
      .where(and(eq(spedImplementationResponsibilities.planId, f.planId), inArray(spedImplementationResponsibilities.state, ["pending_ack", "acknowledged", "blocked"])));
    expect([...new Set(live.map((r) => r.versionId))]).toEqual([active[0]!.id]);
  }, 120_000);

  it("set_effective_start cannot make an amendment retroactive or start after the plan ends", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    await s.db.update(spedIepVersions).set({ effectiveStart: isoDay(-30), effectiveEnd: isoDay(300) }).where(eq(spedIepVersions.id, f.versionId));
    for (const bad of [isoDay(-60), isoDay(400)]) {
      const { decision } = await applyMinorAmendment(s, f, f.versionId, [{ kind: "set_effective_start", from: { effectiveStart: isoDay(-30) }, to: { effectiveStart: bad } }]);
      expect(decision.saga?.state, `${bad}: ${JSON.stringify(decision.saga)}`).not.toBe("completed");
    }
    const active = await s.db.select({ id: spedIepVersions.id }).from(spedIepVersions).where(and(eq(spedIepVersions.planId, f.planId), eq(spedIepVersions.state, "active")));
    expect(active.map((v) => v.id)).toEqual([f.versionId]);
  }, 120_000);
});
