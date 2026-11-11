/**
 * Amendments keep implementation and evidence continuity (real Postgres;
 * skips cleanly when `AIVO_TEST_DATABASE_URL` is unset).
 *
 * The amendment saga activates through the same `commitVersionActivation`
 * as the gate. These cases prove what that buys:
 *   - unchanged duties survive the amendment (acknowledgement kept, pointing
 *     back at the row that holds it); a changed subject is re-delivered to
 *     the same person for a fresh acknowledgement; the old version's duties
 *     close; pointer, duties and events commit together;
 *   - a measurement plan scoped to an objective follows the objective to
 *     its copy;
 *   - a goal whose measurement was not changed keeps its comparable
 *     history across the amendment;
 *   - an amendment that introduces an item with no implementer does NOT
 *     take effect until one is assigned — the plan in force stays in force;
 *   - a newer draft plan head never hides the duties of the plan in force.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import {
  spedAccommodations,
  spedApplySagas,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedObjectives,
  spedTasks,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { setupTestStack, type TestStack } from "./helpers.js";
import { applyMinorAmendment, auth, insertObservation, isoAt, learnerScopeOf, outboxPayloads, seedActivePlan, type ActivatablePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

async function dutiesOf(s: TestStack, versionId: string) {
  return s.db.select().from(spedImplementationResponsibilities).where(eq(spedImplementationResponsibilities.versionId, versionId));
}

async function acknowledgeAll(s: TestStack, f: ActivatablePlan) {
  for (const d of await dutiesOf(s, f.versionId)) {
    const token = d.personId === f.identity.teacher.id ? f.identity.teacher.token : f.identity.provider.token;
    const res = await s.app.inject({ method: "POST", url: `/api/iep/responsibilities/${d.id}/acknowledge`, headers: auth(token), payload: { note: "Received." } });
    expect(res.statusCode, res.body).toBe(200);
  }
}

const targetPatch = (f: ActivatablePlan) => ({ kind: "update_goal_target", goalId: f.goalId, from: { targetStatement: "90 wcpm on grade-level passages." }, to: { targetStatement: "100 wcpm on grade-level passages." } });

describe("an amendment keeps duties and evidence continuous", () => {
  it("unchanged duties are carried with their acknowledgement, a changed subject is re-delivered, the old version's duties close, and pointer + events commit together", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    await acknowledgeAll(s, f);
    const before = await dutiesOf(s, f.versionId);
    expect(before.map((d) => d.state)).toEqual(["acknowledged", "acknowledged", "acknowledged"]);

    const { decision } = await applyMinorAmendment(s, f, f.versionId, [targetPatch(f)]);
    expect(decision.saga?.state, JSON.stringify(decision.saga)).toBe("completed");
    const amendedVersionId = decision.saga!.resultingVersionId!;

    const [plan] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId, lifecycleState: spedIepPlans.lifecycleState }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
    expect(plan).toEqual({ activeVersionId: amendedVersionId, lifecycleState: "active" });
    const versions = await s.db.select({ id: spedIepVersions.id, state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.planId, f.planId));
    expect(versions.filter((v) => v.state === "active").map((v) => v.id)).toEqual([amendedVersionId]);
    expect(versions.find((v) => v.id === f.versionId)!.state).toBe("superseded");

    // Old version: every duty closed, none erased.
    const old = await dutiesOf(s, f.versionId);
    expect(old).toHaveLength(3);
    expect(old.every((d) => d.state === "superseded" && d.supersededAt)).toBe(true);

    // New version: the same three people/subjects, each pointing at the row it continues.
    const carried = await dutiesOf(s, amendedVersionId);
    expect(carried).toHaveLength(3);
    const byKind = Object.fromEntries(carried.map((d) => [d.subjectKind, d]));
    const oldByKind = Object.fromEntries(before.map((d) => [d.subjectKind, d]));
    for (const kind of ["accommodation", "service_prescription", "goal_measure"]) {
      expect(byKind[kind].personId, kind).toBe(oldByKind[kind].personId);
      expect(byKind[kind].sourceId, kind).toBe(oldByKind[kind].id);
      expect(byKind[kind].subjectId, kind).not.toBe(oldByKind[kind].subjectId);
    }
    // Unchanged content keeps the acknowledgement that was given for it…
    expect(byKind.accommodation.state).toBe("acknowledged");
    expect(byKind.accommodation.acknowledgedAt?.getTime()).toBe(oldByKind.accommodation.acknowledgedAt?.getTime());
    expect(byKind.service_prescription.state).toBe("acknowledged");
    // …the goal whose target changed must be acknowledged afresh.
    expect(byKind.goal_measure.state).toBe("pending_ack");
    expect(byKind.goal_measure.acknowledgedAt).toBeNull();

    // Every carried duty points at a subject that is ON the amended version.
    const [newAccommodation] = await s.db.select({ id: spedAccommodations.id }).from(spedAccommodations).where(eq(spedAccommodations.versionId, amendedVersionId));
    expect(byKind.accommodation.subjectId).toBe(newAccommodation!.id);

    const activated = await outboxPayloads(s, EVENTS.IEP_VERSION_ACTIVATED, f.planId);
    expect(activated.find((p) => p.versionId === amendedVersionId)).toMatchObject({ priorActiveVersionId: f.versionId, responsibilitiesDelivered: 3, responsibilitiesCarriedForward: 3 });
    const superseded = await outboxPayloads(s, EVENTS.IEP_VERSION_SUPERSEDED, f.planId);
    expect(superseded).toContainEqual({ versionId: f.versionId, planId: f.planId, supersededByVersionId: amendedVersionId });

    // The classroom teacher's projection shows the duties of the version now in force.
    const projection = await s.app.inject({ method: "GET", url: "/api/iep/teachers/me/implementation", headers: auth(f.identity.teacher.token) });
    expect(projection.statusCode, projection.body).toBe(200);
    const row = (projection.json().learners ?? projection.json()).find((l: { learnerId: string }) => l.learnerId === f.identity.learnerId);
    expect(row.activeVersion.id).toBe(amendedVersionId);
    expect(row.responsibilities.map((r: { subjectKind: string }) => r.subjectKind).sort()).toEqual(["accommodation", "goal_measure"]);
    expect(row.pendingAcknowledgmentCount).toBe(1);
  }, 120_000);

  it("a measurement plan scoped to an objective follows the objective to its copy, and an unchanged measurement keeps its history across the amendment", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    // Two independent probes at criterion on the ORIGINAL goal => mastered.
    const obsIds = [await insertObservation(s, f, { raw: 92, observedAt: isoAt(-10) }), await insertObservation(s, f, { raw: 95, observedAt: isoAt(-3) })];
    const beforeAmendment = await s.app.inject({ method: "GET", url: `/api/iep/goals/${f.goalId}/progress`, headers: auth(f.identity.caseManager.token) });
    expect(beforeAmendment.statusCode, beforeAmendment.body).toBe(200);
    expect(beforeAmendment.json()).toMatchObject({ status: "mastered", observationCount: 2 });

    const { decision } = await applyMinorAmendment(s, f, f.versionId, [targetPatch(f)]);
    expect(decision.saga?.state, JSON.stringify(decision.saga)).toBe("completed");
    const amendedVersionId = decision.saga!.resultingVersionId!;

    const [newGoal] = await s.db.select().from(spedGoals).where(eq(spedGoals.versionId, amendedVersionId));
    const [newObjective] = await s.db.select().from(spedObjectives).where(eq(spedObjectives.versionId, amendedVersionId));
    const [newMeasurement] = await s.db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.versionId, amendedVersionId));
    expect(newGoal!.id).not.toBe(f.goalId);
    expect(newObjective!.goalId).toBe(newGoal!.id);
    // The copied plan measures the objective ON ITS OWN VERSION — not the base version's row.
    expect(newMeasurement!.objectiveId).toBe(newObjective!.id);
    expect(newMeasurement!.objectiveId).not.toBe(f.objectiveId);
    expect(newMeasurement!.goalId).toBe(newGoal!.id);
    // Explicit lineage on every copy.
    expect({ goal: newGoal!.sourceId, objective: newObjective!.sourceId, measurement: newMeasurement!.sourceId }).toEqual({ goal: f.goalId, objective: f.objectiveId, measurement: f.measurementPlanId });

    // Same measurement definition => the amended goal continues the series.
    const afterAmendment = await s.app.inject({ method: "GET", url: `/api/iep/goals/${newGoal!.id}/progress`, headers: auth(f.identity.caseManager.token) });
    expect(afterAmendment.statusCode, afterAmendment.body).toBe(200);
    expect(afterAmendment.json().observationCount).toBe(2);
    expect([...afterAmendment.json().includedObservationIds].sort()).toEqual([...obsIds].sort());
    expect(["mastered", "maintaining"]).toContain(afterAmendment.json().status);

    // A measurement whose definition differs is a NEW series: its ancestor's observations are not merged in.
    await s.db.update(spedMeasurementPlans).set({ instrument: "A different instrument" }).where(eq(spedMeasurementPlans.id, newMeasurement!.id));
    const newSeries = await s.app.inject({ method: "GET", url: `/api/iep/goals/${newGoal!.id}/progress`, headers: auth(f.identity.caseManager.token) });
    expect(newSeries.json()).toMatchObject({ status: "insufficient_data", observationCount: 0 });
  }, 120_000);

  it("an amendment that adds an item with no implementer does not take effect until one is assigned: the plan in force stays in force, then the assignment completes it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const { recommendationId, decision } = await applyMinorAmendment(s, f, f.versionId, [
      { kind: "add_accommodation", accommodation: { name: "Preferential seating", description: "Seat near the front of the room.", context: ["instruction"], settings: ["general education classroom"], evidence: [] } },
    ]);
    expect(decision.saga?.state, JSON.stringify(decision.saga)).toBe("waiting_signatures");
    const draftId = decision.saga!.resultingVersionId!;

    // Nothing moved: the base is still the legal version and its duties are still live.
    const [plan] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
    expect(plan!.activeVersionId).toBe(f.versionId);
    const states = await s.db.select({ id: spedIepVersions.id, state: spedIepVersions.state }).from(spedIepVersions).where(inArray(spedIepVersions.id, [f.versionId, draftId]));
    expect(Object.fromEntries(states.map((v) => [v.id, v.state]))).toEqual({ [f.versionId]: "active", [draftId]: "draft" });
    expect((await dutiesOf(s, f.versionId)).every((d) => d.state !== "superseded")).toBe(true);
    // The refusal wrote nothing onto the draft either (no half-carried duties).
    expect(await dutiesOf(s, draftId)).toHaveLength(0);
    expect(await outboxPayloads(s, EVENTS.IEP_VERSION_ACTIVATED, f.planId)).toHaveLength(1);

    // The case manager is told what is missing.
    const tasks = await s.db.select().from(spedTasks).where(and(eq(spedTasks.planId, f.planId), eq(spedTasks.kind, "amendment_responsibility_required")));
    expect(tasks).toHaveLength(1);
    expect(tasks[0]!.assigneeId).toBe(f.identity.caseManager.id);

    const [added] = await s.db.select({ id: spedAccommodations.id, contexts: spedAccommodations.contexts }).from(spedAccommodations).where(and(eq(spedAccommodations.versionId, draftId), eq(spedAccommodations.name, "Preferential seating")));
    // The patch's `context` is stored (it used to be dropped on the way to the `contexts` column).
    expect(added!.contexts).toEqual(["instruction"]);
    const assign = await s.app.inject({
      method: "POST",
      url: `/api/iep/versions/${draftId}/responsibilities`,
      headers: auth(f.identity.caseManager.token),
      payload: { personId: f.identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: added!.id },
    });
    expect(assign.statusCode, assign.body).toBe(201);

    const [saga] = await s.db.select({ state: spedApplySagas.state }).from(spedApplySagas).where(eq(spedApplySagas.recommendationId, recommendationId));
    expect(saga!.state).toBe("completed");
    const [after] = await s.db.select({ activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.id, f.planId));
    expect(after!.activeVersionId).toBe(draftId);
    // 3 carried + the newly assigned accommodation.
    expect((await dutiesOf(s, draftId)).filter((d) => d.state !== "superseded")).toHaveLength(4);
  }, 120_000);

  it("a newer plan head that is still a draft does not hide the duties of the plan in force", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    await s.db.insert(spedIepPlans).values({ ...learnerScopeOf(f.identity), lifecycleState: "draft", createdAt: new Date(Date.now() + 60_000) });

    const projection = await s.app.inject({ method: "GET", url: "/api/iep/teachers/me/implementation", headers: auth(f.identity.teacher.token) });
    expect(projection.statusCode, projection.body).toBe(200);
    const row = (projection.json().learners ?? projection.json()).find((l: { learnerId: string }) => l.learnerId === f.identity.learnerId);
    expect(row, "the learner's active plan must still be projected").toBeTruthy();
    expect(row.planId).toBe(f.planId);
    expect(row.activeVersion.id).toBe(f.versionId);
    expect(row.responsibilities).toHaveLength(2);
  }, 60_000);
});
