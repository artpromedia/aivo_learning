/**
 * P8 health/SEL content: the district's ACTIVE policy version (with its
 * packs and the parent's consent) decides what is served, at serve AND
 * answer time, behind the release flag (BH-09). Gated OFF until user
 * sign-off — nothing here flips the gate outside the test process.
 *
 * One pure case: the flag defaults OFF in code and in the enterprise
 * configmap, and with it OFF the resolver reads nothing and withholds every
 * HEALTH/SEL topic. Three real-Postgres cases (DB-gated like every
 * learning-svc suite) drive the REAL wire exits (GET session, prepare's
 * resume) and the REAL /answer route: a tenant without an active policy
 * version never has a sensitive payload serialized — and the RETIRED
 * single-admin override `featureOverrides.wholeLearnerSensitiveContent =
 * {approved: true}` approves nothing any more; content-asserted
 * districtApproved is never trusted; an answer after the district revokes
 * its version mid-task is recorded neutrally (no score, work kept) and the
 * task is not re-served; with the flag OFF no health/SEL task is served for
 * any tenant whatever its policy says. The rules beneath the flag are
 * tests/whole-learner-policy-resolution.test.ts.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { resolveEnterpriseFlags, ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import {
  WHOLE_LEARNER_NO_DISTRICT_VERSION,
  WHOLE_LEARNER_POLICY_VERSION,
  WHOLE_LEARNER_WITHHELD_PROMPT,
  wholeLearnerCrisisProtocolComplete,
  wholeLearnerServePolicy,
} from "../src/services/whole-learner-policy.js";
import { WHOLE_LEARNER_SAFETY_EVENT_TYPE } from "../src/services/whole-learner-safety.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import * as seed from "./helpers/whole-learner-policy-seed.js";

// learners.date_of_birth is a calendar-day string column (migration 0382,
// date(..., { mode: "string" })): write YYYY-MM-DD, never a JS Date, whose
// toString() form ("Tue Nov 06 2012 … (Coordinated Universal Time)")
// Postgres rejects.
const dobYearsAgo = (years: number) => new Date(Date.now() - years * 365.25 * 864e5).toISOString().slice(0, 10);

const FLAG = ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel;

test("BH-09: the P8 health/SEL release flag is OFF by default in code and in the enterprise configmap; OFF, the v2 resolver reads nothing and withholds every HEALTH/SEL topic", async () => {
  assert.equal(FLAG, "AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL");
  assert.equal(resolveEnterpriseFlags({}).wholeLearnerHealthSel, false);
  assert.equal(resolveEnterpriseFlags({ [FLAG]: "true", AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL: "1" }).wholeLearnerHealthSel, false, "the kill switch beats the flag");
  const configmap = readFileSync(new URL("../../../infra/k8s/base/enterprise/feature-flags-configmap.yaml", import.meta.url), "utf8");
  assert.match(configmap, /^\s{2}AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL: "false"$/m);
  assert.equal(WHOLE_LEARNER_POLICY_VERSION, "whole-learner-policy@v2");

  const was = process.env[FLAG];
  delete process.env[FLAG];
  try {
    // No database at all: with the flag OFF the policy never reads one.
    const policy = await wholeLearnerServePolicy(null as any, { tenantId: randomUUID(), learnerId: randomUUID() });
    assert.equal(policy.releaseEnabled, false);
    assert.equal(policy.version, WHOLE_LEARNER_NO_DISTRICT_VERSION);
    assert.equal(policy.source, "platform_default");
    assert.equal(policy.gradeBand, null);
    assert.deepEqual(policy.decide("substance_use", "g912"), { reason: "feature_disabled" });
    assert.deepEqual(policy.decide("feelings_checkin", "k2"), { reason: "feature_disabled" });
    assert.deepEqual(policy.decide("nutrition_general", "g912"), { reason: "feature_disabled" });
    assert.deepEqual(policy.decide("topic_unknown", null), { reason: "feature_disabled" });
    assert.equal(policy.decide(null, null), null, "a step with no policy topic is not this gate's business");
  } finally {
    if (was === undefined) delete process.env[FLAG];
    else process.env[FLAG] = was;
  }
  assert.equal(wholeLearnerCrisisProtocolComplete(seed.TEST_CRISIS_PROTOCOL), true);
  assert.equal(wholeLearnerCrisisProtocolComplete({ ...seed.TEST_CRISIS_PROTOCOL, afterHoursFallback: " " }), false);
  assert.equal(wholeLearnerCrisisProtocolComplete(null), false);
});

// ---------------------------------------------------------------------------
// Route cases (real Postgres).
// ---------------------------------------------------------------------------

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any, ctx: seed.SeedContext;
const realFetch = globalThis.fetch;
let flagWas: string | undefined;

const RESTRICTED_TOPIC = "Restricted health topic";
const RESTRICTED_INFO = "Restricted health information the district has not approved";
const SENSITIVE_LIT_PAYLOAD = {
  topic: RESTRICTED_TOPIC,
  sensitivity: "sensitive",
  policyTopic: "substance_use",
  // Content LIES: approval must come from the server's policy only.
  districtApproved: true,
  info: RESTRICTED_INFO,
  options: [{ id: "ask", label: "Ask a trusted adult" }, { id: "source", label: "Check the source" }],
  acceptedAnswers: ["ask", "source"],
};
const GENERAL_LIT_PAYLOAD = { topic: "Finding reliable general health information", sensitivity: "general", info: "A trusted adult can help find a reliable source.", options: [{ id: "ask", label: "Ask a trusted adult" }], acceptedAnswers: ["ask"] };
const CHECK_PAYLOAD = { scale: "words", options: [{ id: "calm", label: "Calm" }, { id: "curious", label: "Curious" }], allowNote: true };
const MOVE_PAYLOAD = { movements: [{ id: "reach", label: "Comfortable reach", seatedAlternative: "Reach comfortably while seated, or observe" }] };
const ROUT_PAYLOAD = { mode: "sequence", steps: [{ id: "a", label: "Choose materials" }, { id: "b", label: "Put materials away" }], mustPrecede: [["a", "b"]] };

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  ctx = { db, dbmod, orm };
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  flagWas = process.env[FLAG];
  delete process.env[FLAG];
});

after(async () => {
  globalThis.fetch = realFetch;
  if (flagWas === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flagWas;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; parentUserId: string; token: string; learnerToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `bh09-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh09-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh09-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  // A 14-year-old in grade 9: a minor with a known age (the US floor's
  // rights-transfer age is 18; an unknown age serves nothing).
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "9", dateOfBirth: dobYearsAgo(14) } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "9" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentUserId: parent.id,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

/** Everything design §4 needs for substance_use and the feelings check-in: jurisdiction, active pack, active version with a crisis protocol, bound parent consent. */
async function districtApprovesWithConsent(fam: Family) {
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { substance_use: true, feelings_checkin: true } });
  for (const topic of ["substance_use", "feelings_checkin"]) {
    await seed.recordConsent(ctx, { tenantId: fam.tenantId, learnerId: fam.learnerId, topic, policyVersion: version.id, actorId: fam.parentUserId });
  }
  return version;
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

function wholeLearnerStep(schema: string, payload: Record<string, unknown>, scored: boolean, construct: string): Step {
  return stepSchema.parse({
    id: `bh09-${schema.split("@")[0]!.toLowerCase()}-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: `Synthetic ${construct} practice — ${RESTRICTED_TOPIC}`,
    hints: ["A hint the client only sees as a count."],
    purpose: "practice",
    constructId: construct,
    objectiveRole: "target",
    domainTask: { schema, construct, scored, payload },
  });
}

/** Prepare a real session and write the given steps straight into the stored shell at the current index. */
async function sessionWithSteps(fam: Family, steps: Step[]) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  // Past the first step, so the session is RESUMABLE (prepare's resume is a
  // wire exit under test); the injected steps become the current ones.
  shell.state.stepIndex = 1;
  shell.lesson.steps.splice(1, 0, ...steps);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return { sessionId, stepIndex: shell.state.stepIndex as number };
}

async function wireLesson(fam: Family, sessionId: string) {
  const read = await call(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(read.status, 200, read.text);
  return { steps: read.body.lesson.steps as any[], text: read.text, stepIndex: read.body.stepIndex as number };
}

const wireStep = (steps: any[], step: Step) => steps.find((s) => s.id === step.id);

function assertWithheld(wire: any, step: Step) {
  assert.ok(wire, `${step.id} is still in the lesson (positions never shift)`);
  assert.equal(wire.kind, "teach");
  assert.equal(wire.prompt, WHOLE_LEARNER_WITHHELD_PROMPT);
  assert.equal(wire.domainTask, undefined, "no P8 payload on the wire");
  assert.equal(wire.hintCount, 0);
  assert.equal(JSON.stringify(wire).includes(RESTRICTED_TOPIC), false);
}

async function shellState(sessionId: string) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.state as { stepIndex: number; applied: Record<string, string> };
}

test("BH-09: prepare never serializes a sensitive P8 payload (VIG-LIT sensitivity!=general, Harmony check-ins) for a tenant without an active district policy; the retired override key approves nothing; payload.districtApproved is never trusted", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  try {
    const fam = await seedFamily();
    const sensitive = wholeLearnerStep("VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "nutrition");
    const general = wholeLearnerStep("VIG-LIT@v1", GENERAL_LIT_PAYLOAD, true, "nutrition");
    const checkIn = wholeLearnerStep("HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
    const { sessionId } = await sessionWithSteps(fam, [sensitive, general, checkIn]);

    // Nothing on record (no settings row at all): the sensitive card and the
    // check-in are withheld although the content claims districtApproved;
    // the general card serves, with districtApproved stamped from policy.
    let wire = await wireLesson(fam, sessionId);
    assertWithheld(wireStep(wire.steps, sensitive), sensitive);
    assertWithheld(wireStep(wire.steps, checkIn), checkIn);
    assert.equal(wire.text.includes(RESTRICTED_INFO), false);
    const servedGeneral = wireStep(wire.steps, general);
    assert.equal(servedGeneral.domainTask.payload.topic, GENERAL_LIT_PAYLOAD.topic);
    assert.equal(servedGeneral.domainTask.payload.districtApproved, true, "the server's decision for a general card — never the content's word");

    // prepare's resume of the same open session is a wire exit too: the
    // plain prepare offers the resumable session, the deep-link resume
    // serves its lesson.
    const offer = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
    assert.equal(offer.status, 200, offer.text);
    assert.equal(offer.body.status, "resume", offer.text);
    assert.equal(offer.body.resume?.sessionId, sessionId);
    const resume = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
    assert.equal(resume.status, 200, resume.text);
    assert.equal(resume.body.status, "ready", resume.text);
    assert.equal(resume.body.sessionId, sessionId);
    assertWithheld(wireStep(resume.body.lesson.steps, sensitive), sensitive);
    assert.equal(resume.text.includes(RESTRICTED_INFO), false);

    // The RETIRED single-admin override key, alone, serves nothing: the
    // settings row's featureOverrides.wholeLearnerSensitiveContent is no
    // longer read — only an active district policy version counts.
    await seed.setLegacyDistrictOverride(ctx, fam.tenantId, true);
    wire = await wireLesson(fam, sessionId);
    assertWithheld(wireStep(wire.steps, sensitive), sensitive);
    assertWithheld(wireStep(wire.steps, checkIn), checkIn);
    const key = `bh09-${randomUUID()}`;
    const ans = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sensitive.id, response: {}, hintsUsed: 0, clientEventId: key,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "recorded");
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.reasonCode, "jurisdiction_unknown", "no jurisdiction on record; the override key is not a source");
    const audits = await db.select().from(dbmod.auditEvents).where(orm.and(orm.eq(dbmod.auditEvents.eventType, "WHOLE_LEARNER_TASK_WITHHELD"), orm.eq(dbmod.auditEvents.resourceId, sessionId)));
    assert.equal(audits.length, 1);
    assert.equal(audits[0].details.reason, "jurisdiction_unknown");
    assert.equal(audits[0].details.policyVersion, WHOLE_LEARNER_NO_DISTRICT_VERSION);
    assert.equal(audits[0].details.policySource, "platform_default");

    // The district approves a version (jurisdiction, active pack, crisis
    // protocol) and the parent consents to it: the sensitive card serves
    // with districtApproved stamped TRUE by the server; the check-in serves.
    await districtApprovesWithConsent(fam);
    wire = await wireLesson(fam, sessionId);
    const servedSensitive = wireStep(wire.steps, sensitive);
    assert.equal(servedSensitive.kind, "guided");
    assert.equal(servedSensitive.domainTask.payload.topic, RESTRICTED_TOPIC);
    assert.equal(servedSensitive.domainTask.payload.districtApproved, true);
    assert.equal(wireStep(wire.steps, checkIn).domainTask.schema, "HAR-CHECK@v1");
    assert.equal(wireStep(wire.steps, checkIn).domainTask.payload.allowNote, true);
  } finally {
    delete process.env[FLAG];
  }
});

test("BH-09: an answer for a sensitive P8 task after the district revokes its policy version mid-task is recorded neutrally (no score, work kept) and is not re-served", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  try {
    const fam = await seedFamily();
    const version = await districtApprovesWithConsent(fam);
    const sensitive = wholeLearnerStep("VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "nutrition");
    const { sessionId, stepIndex } = await sessionWithSteps(fam, [sensitive]);
    assert.equal(wireStep((await wireLesson(fam, sessionId)).steps, sensitive).domainTask.payload.districtApproved, true, "served while the version is active");

    // The district revokes its version while the learner holds the task.
    await seed.revokeDistrictVersion(ctx, version.id);
    const key = `bh09-${randomUUID()}`;
    const ans = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sensitive.id, response: {}, hintsUsed: 0, clientEventId: key,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "recorded", "neutral: never correct/incorrect");
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.starsDelta, 0);
    assert.equal(ans.body.revealHint, null);
    assert.equal(ans.body.validity, "unscored");
    assert.equal(ans.body.reasonCode, "topic_not_enabled");
    assert.equal(ans.body.countsTowardMastery, false);
    assert.equal(ans.body.advance, true);

    // The work is kept on the attempt row with why it was never scored; no
    // scored response row, no mastery-bearing verdict row; the audit names
    // the reason and that no district version is active any more.
    const events = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
    const attempt = events.find((e: any) => e.clientEventId === key);
    assert.deepEqual((attempt.payload as any).domainResponse, { schema: "VIG-LIT@v1", value: { answerId: "ask" } });
    assert.deepEqual((attempt.payload as any).wholeLearner, { withheld: "topic_not_enabled", policySource: "platform_default", policyVersion: WHOLE_LEARNER_NO_DISTRICT_VERSION });
    const verdict = events.find((e: any) => e.clientEventId === `${key}:verdict`);
    assert.equal(verdict.eventType, "response_recorded");
    assert.equal((await db.select().from(dbmod.domainItemResponses).where(orm.eq(dbmod.domainItemResponses.sessionId, sessionId))).length, 0);
    const audits = await db.select().from(dbmod.auditEvents).where(orm.and(orm.eq(dbmod.auditEvents.eventType, "WHOLE_LEARNER_TASK_WITHHELD"), orm.eq(dbmod.auditEvents.resourceId, sessionId)));
    assert.equal(audits.length, 1);
    assert.equal(audits[0].details.reason, "topic_not_enabled");
    assert.equal(audits[0].details.policyVersion, WHOLE_LEARNER_NO_DISTRICT_VERSION);

    // Applied and advanced past: never re-served. Every later read withholds it.
    const state = await shellState(sessionId);
    assert.equal(state.applied[sensitive.id], key);
    assert.equal(state.stepIndex, stepIndex + 1);
    const wire = await wireLesson(fam, sessionId);
    assertWithheld(wireStep(wire.steps, sensitive), sensitive);
    assert.equal(wire.stepIndex, stepIndex + 1);
    assert.equal(wire.text.includes(RESTRICTED_INFO), false);
    // A replay of the same attempt key stays neutral and never re-scores.
    const replay = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sensitive.id, response: {}, hintsUsed: 0, clientEventId: key,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.replayed, true);
    assert.equal(replay.body.result, "recorded");
    assert.equal(replay.body.masteryDelta, 0);
  } finally {
    delete process.env[FLAG];
  }
});

test("BH-09: with the release flag OFF (default), no P8 health/SEL task is served for any tenant, whatever its district policy and consents say", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  const fam = await seedFamily();
  await districtApprovesWithConsent(fam);
  const checkIn = wholeLearnerStep("HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
  const generalLit = wholeLearnerStep("VIG-LIT@v1", GENERAL_LIT_PAYLOAD, true, "nutrition");
  const move = wholeLearnerStep("VIG-MOVE@v1", MOVE_PAYLOAD, false, "motor skills");
  const routine = wholeLearnerStep("COMP-ROUT@v1", ROUT_PAYLOAD, true, "daily living");
  const { sessionId, stepIndex } = await sessionWithSteps(fam, [checkIn, generalLit, move, routine]);

  const wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, checkIn), checkIn);
  assertWithheld(wireStep(wire.steps, generalLit), generalLit);
  assertWithheld(wireStep(wire.steps, move), move);
  assert.equal(wire.text.includes("Comfortable reach"), false);
  assert.equal(wire.text.includes(GENERAL_LIT_PAYLOAD.info), false);
  // Life skills are not health/SEL: the flag leaves them alone.
  assert.equal(wireStep(wire.steps, routine).domainTask.schema, "COMP-ROUT@v1");
  assert.deepEqual(wireStep(wire.steps, routine).domainTask.payload, ROUT_PAYLOAD);

  // An answer to the withheld check-in (the client acknowledged the
  // placeholder, or an old client still held the task): neutral, and the
  // learner's text is still screened and escalated — never scored, never
  // shared, never re-served.
  const key = `bh09-${randomUUID()}`;
  const ans = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: checkIn.id, response: { acknowledged: true }, hintsUsed: 0, clientEventId: key,
    domainResponse: { schema: "HAR-CHECK@v1", value: { optionId: "calm", note: "I feel scared at home", shareWithAdult: true } },
  });
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "recorded");
  assert.equal(ans.body.masteryDelta, 0);
  assert.equal(ans.body.validity, "unscored");
  assert.equal(ans.body.reasonCode, "feature_disabled");
  assert.equal(ans.body.countsTowardMastery, false);
  assert.equal(ans.body.wholeLearnerShare ?? null, null, "nothing is shared from a withheld task");
  assert.equal(ans.text.includes("scared"), false);
  const safety = await db.select().from(dbmod.adaptiveEventOutbox).where(orm.and(orm.eq(dbmod.adaptiveEventOutbox.eventType, WHOLE_LEARNER_SAFETY_EVENT_TYPE), orm.eq(dbmod.adaptiveEventOutbox.aggregateId, sessionId)));
  assert.equal(safety.length, 1, "safeguarding is independent of the release gate");
  assert.equal((await db.select().from(dbmod.wholeLearnerShareRequests).where(orm.eq(dbmod.wholeLearnerShareRequests.lessonSessionId, sessionId))).length, 0);
  const events = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
  const attempt = events.find((e: any) => e.clientEventId === key);
  assert.equal((attempt.payload as any).wholeLearner.withheld, "feature_disabled");
  assert.equal((attempt.payload as any).wholeLearner.policyVersion, WHOLE_LEARNER_NO_DISTRICT_VERSION, "with the flag OFF the district's version is never even read");
  assert.equal((attempt.payload as any).domainResponse.value.note, "[withheld: safety_route]", "work kept, flagged text withheld");
  assert.equal((await shellState(sessionId)).stepIndex, stepIndex + 1);

  // A plain acknowledgement of the placeholder (no domainResponse) is just
  // as neutral: never graded against the stored step's key.
  const ack = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: generalLit.id, response: { acknowledged: true }, hintsUsed: 0, clientEventId: `bh09-${randomUUID()}`,
  });
  assert.equal(ack.status, 200, JSON.stringify(ack.body));
  assert.equal(ack.body.result, "recorded");
  assert.equal(ack.body.reasonCode, "feature_disabled");
  assert.equal(ack.body.masteryDelta, 0);
  assert.equal((await shellState(sessionId)).stepIndex, stepIndex + 2);
});
