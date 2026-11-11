/**
 * Shared fixture for the activation / amendment / progress invariant suites:
 * one synthetic learner whose plan passes EVERY activation-gate check, built
 * on the real app + real Postgres. Not a test file — the suites that import
 * it own the database gate.
 *
 * The draft version carries the content the invariants need to be visible:
 *   - a goal with a mastery-criterion measurement plan (2 consecutive
 *     independent observations at/above 90 => mastered; minimum 2), scoped
 *     to an objective of that goal;
 *   - an accommodation, with the classroom teacher assigned;
 *   - a service prescription that NAMES its provider (materialized at
 *     activation);
 *   - the goal measure assigned to the classroom teacher.
 */
import { expect } from "vitest";
import { eq } from "drizzle-orm";
import {
  spedAccommodations,
  spedAssessmentParticipation,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedObjectives,
  spedOutbox,
  spedPlacements,
  spedPresentLevels,
  spedServicePrescriptions,
  spedSignatures,
} from "@aivo/db";
import { computeVersionContentHash } from "../../lib/version-content.js";
import { createDraftVersion, seedIdentity, type SeededIdentity, type TestStack } from "./helpers.js";

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });

const DAY_MS = 24 * 3600 * 1000;
export const isoDay = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);
export const isoAt = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY_MS).toISOString();

export interface ActivatablePlan {
  identity: SeededIdentity;
  planId: string;
  versionId: string;
  contentHash: string;
  goalId: string;
  objectiveId: string;
  measurementPlanId: string;
  accommodationId: string;
  prescriptionId: string;
  meetingId: string;
  consentId: string;
}

export function learnerScopeOf(identity: SeededIdentity) {
  return { tenantId: identity.tenantId, districtId: identity.tenantId, schoolId: identity.schoolId, learnerId: identity.learnerId, createdBy: identity.caseManager.id, source: "human_entry" as const };
}

export async function seedActivatablePlan(s: TestStack, opts: { sign?: boolean } = {}): Promise<ActivatablePlan> {
  const identity = await seedIdentity(s.db, { app: s.app });
  const planId = identity.planId!;
  const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  const learnerScope = learnerScopeOf(identity);
  const scope = { ...learnerScope, planId, versionId };

  await s.db.insert(spedPresentLevels).values({ ...scope, area: "reading", narrative: "Reads connected text at a third-grade level; decoding demands limit access to grade-level text without support." });
  const [goal] = await s.db
    .insert(spedGoals)
    .values({ ...scope, statement: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baselineStatement: "40 wcpm on grade-level passages.", targetStatement: "90 wcpm on grade-level passages.", objectivesRequired: true })
    .returning({ id: spedGoals.id });
  const [objective] = await s.db
    .insert(spedObjectives)
    .values({ ...scope, goalId: goal!.id, statement: "Read grade-level passages at 65 words correct per minute.", sequence: 1, criterion: "65 wcpm on two consecutive probes" })
    .returning({ id: spedObjectives.id });
  const [measurement] = await s.db
    .insert(spedMeasurementPlans)
    .values({
      ...scope,
      goalId: goal!.id,
      objectiveId: objective!.id,
      instrument: "Curriculum-based oral reading fluency probe",
      metricType: "rate",
      unit: "words correct per minute",
      direction: "increase",
      baselineValue: 40,
      baselineAsOf: isoDay(-60),
      targetValue: 90,
      targetBy: isoDay(180),
      decisionRuleKind: "mastery_criterion",
      decisionRuleParams: { criterionValue: 90, consecutiveAtCriterion: 2 },
      cadencePeriod: "weekly",
      cadencePerPeriod: 1,
      responsibleCollectorRole: "special_education_teacher",
      minimumObservations: 2,
      channels: ["independent"],
      effectiveStart: isoDay(-60),
    })
    .returning({ id: spedMeasurementPlans.id });
  await s.db.update(spedGoals).set({ measurementPlanId: measurement!.id }).where(eq(spedGoals.id, goal!.id));
  const [accommodation] = await s.db
    .insert(spedAccommodations)
    .values({ ...scope, name: "Extended time", description: "Time and a half on reading tasks.", contexts: ["instruction"], settings: ["general education classroom"] })
    .returning({ id: spedAccommodations.id });
  for (const duty of [
    { subjectKind: "goal_measure", subjectId: goal!.id, subjectSummary: "Collect the weekly oral reading fluency probe." },
    { subjectKind: "accommodation", subjectId: accommodation!.id, subjectSummary: "Extended time" },
  ]) {
    await s.db.insert(spedImplementationResponsibilities).values({ ...scope, personId: identity.teacher.id, staffRole: "general_education_teacher", ...duty, state: "pending_ack", assignedBy: identity.caseManager.id, assignedAt: new Date() });
  }
  const [prescription] = await s.db
    .insert(spedServicePrescriptions)
    .values({
      ...scope,
      serviceType: "Specially designed reading instruction",
      category: "special_education",
      providerRole: "special_education_teacher",
      providerId: identity.provider.id,
      frequencyCount: 3,
      frequencyPeriod: "week",
      sessionMinutes: 30,
      location: "resource room",
      groupSize: "small_group",
      startDate: isoDay(0),
      endDate: isoDay(180),
    })
    .returning({ id: spedServicePrescriptions.id });
  await s.db.insert(spedPlacements).values({ ...scope, placementDescription: "General education classroom with resource-room reading instruction.", lreStatement: "Educated with nondisabled peers except during reading instruction.", nonparticipationExplanation: "Removed for 90 minutes per week of specially designed reading instruction." });
  await s.db.insert(spedAssessmentParticipation).values({ ...scope, assessmentProgram: "State ELA assessment", participation: "standard_with_accommodations" });

  const contentHash = await computeVersionContentHash(s.db, versionId);
  await s.db.update(spedIepVersions).set({ contentHash }).where(eq(spedIepVersions.id, versionId));

  const [meeting] = await s.db
    .insert(spedMeetings)
    .values({ ...learnerScope, planId, meetingType: "initial_iep", purpose: "Initial IEP meeting", timezone: "UTC", status: "held", agreedTime: new Date() })
    .returning({ id: spedMeetings.id });
  for (const displayRole of ["parent_guardian", "general_education_teacher", "special_education_teacher", "lea_representative"]) {
    await s.db.insert(spedMeetingParticipants).values({ ...learnerScope, meetingId: meeting!.id, displayRole, required: true, attendance: "attended" });
  }
  if (opts.sign !== false) {
    await insertSignature(s, identity, { planId, versionId, versionHash: contentHash, signerPersonId: identity.caseManager.id, signerRole: "case_manager" });
  }
  await s.db.update(spedIepPlans).set({ lifecycleState: "approved" }).where(eq(spedIepPlans.id, planId));

  const requested = await s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/consents`, headers: auth(identity.caseManager.token), payload: { kind: "initial_services", consentText: "We ask for your consent to begin the services in this IEP.", planId } });
  expect(requested.statusCode, requested.body).toBe(201);
  const consentId = requested.json().id as string;
  const granted = await s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(identity.guardian.token), payload: { decision: "granted" } });
  expect(granted.statusCode, granted.body).toBe(200);

  return { identity, planId, versionId, contentHash, goalId: goal!.id, objectiveId: objective!.id, measurementPlanId: measurement!.id, accommodationId: accommodation!.id, prescriptionId: prescription!.id, meetingId: meeting!.id, consentId };
}

export async function insertSignature(
  s: TestStack,
  identity: SeededIdentity,
  sig: { planId: string; versionId: string; versionHash: string; signerPersonId: string; signerRole: string },
): Promise<string> {
  const [row] = await s.db
    .insert(spedSignatures)
    .values({
      ...learnerScopeOf(identity),
      ...sig,
      authorityBasis: "sped_team_memberships:test",
      intent: "approval",
      consentEstablishing: false,
      signedText: "I approve this IEP as written.",
      signatureKind: "typed",
      typedName: "Test Signer",
      signedAt: new Date(),
      validity: "valid",
    })
    .returning({ id: spedSignatures.id });
  return row!.id;
}

export async function activate(s: TestStack, token: string, planId: string, payload: Record<string, unknown> = {}) {
  return s.app.inject({ method: "POST", url: `/api/iep/plans/${planId}/activate`, headers: auth(token), payload });
}

/** Seed + activate through the real gate; returns the fixture with the plan in force. */
export async function seedActivePlan(s: TestStack): Promise<ActivatablePlan> {
  const f = await seedActivatablePlan(s);
  const res = await activate(s, f.identity.caseManager.token, f.planId, { expectedVersionId: f.versionId, expectedContentHash: f.contentHash });
  expect(res.statusCode, res.body).toBe(200);
  expect(res.json().canActivate, res.body).toBe(true);
  return f;
}

/** One independent observation, exactly linked to the goal's measurement plan. Returns its id. */
export async function insertObservation(s: TestStack, f: ActivatablePlan, opts: { raw: number; observedAt: string; goalId?: string; measurementPlanId?: string; versionId?: string }): Promise<string> {
  const [row] = await s.db
    .insert(spedGoalObservations)
    .values({
      ...learnerScopeOf(f.identity),
      planId: f.planId,
      versionId: opts.versionId ?? f.versionId,
      goalId: opts.goalId ?? f.goalId,
      measurementPlanId: opts.measurementPlanId ?? f.measurementPlanId,
      measurementPlanVersion: 1,
      sourceKind: "teacher_probe",
      instrument: "Curriculum-based oral reading fluency probe",
      observerId: f.identity.caseManager.id,
      observerRole: "special_education_teacher",
      setting: "resource room",
      channel: "independent",
      valueRaw: opts.raw,
      quality: "high",
      observedAt: new Date(opts.observedAt),
      sourceEventId: `fixture:${crypto.randomUUID()}`,
    })
    .returning({ id: spedGoalObservations.id });
  return row!.id;
}

/** Create a MINOR recommendation through the routes, issue its parent notification and approve it. Returns the decision response body. */
export async function applyMinorAmendment(s: TestStack, f: ActivatablePlan, baseVersionId: string, patches: unknown[]) {
  const token = f.identity.caseManager.token;
  const rec = await s.app.inject({
    method: "POST",
    url: `/api/iep/plans/${f.planId}/recommendations`,
    headers: auth(token),
    payload: {
      baseVersionId,
      title: "Amend the plan",
      rationale: "Recent evidence supports the change.",
      sufficiency: "Sufficient evidence per the case manager's review.",
      materiality: "minor",
      patches,
      evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
      impact: "Scoped change; no placement change.",
      idempotencyKey: `fixture-rec-${crypto.randomUUID()}`,
    },
  });
  expect(rec.statusCode, rec.body).toBe(201);
  const recommendationId = rec.json().id as string;
  const notice = await s.app.inject({ method: "POST", url: `/api/iep/learners/${f.identity.learnerId}/notices`, headers: auth(token), payload: { noticeType: "meeting_notice", planId: f.planId, linkedRecommendationId: recommendationId } });
  expect(notice.statusCode, notice.body).toBe(201);
  const issued = await s.app.inject({ method: "POST", url: `/api/iep/notices/${notice.json().id}/issue`, headers: auth(token), payload: {} });
  expect(issued.statusCode, issued.body).toBe(200);
  const decision = await s.app.inject({ method: "POST", url: `/api/iep/recommendations/${recommendationId}/decision`, headers: auth(token), payload: { outcome: "approved", reason: "Team agrees." } });
  expect(decision.statusCode, decision.body).toBe(201);
  return { recommendationId, decision: decision.json() as { saga?: { id: string; state: string; resultingVersionId?: string } } };
}

/** Payloads of every outbox event of `eventType` whose payload names `planId`. */
export async function outboxPayloads(s: TestStack, eventType: string, planId: string): Promise<Record<string, unknown>[]> {
  const rows = await s.db.select({ envelope: spedOutbox.envelope }).from(spedOutbox).where(eq(spedOutbox.eventType, eventType));
  return rows.map((r) => ((r.envelope as { payload?: Record<string, unknown> }).payload ?? {})).filter((p) => p.planId === planId);
}
