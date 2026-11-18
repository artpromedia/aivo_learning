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
import {
  wholeLearnerContentDigest,
  wholeLearnerPackDigestFor,
  wholeLearnerRubricDigest,
} from "../src/services/whole-learner-approval.js";
import { stableDigest } from "../src/lib/learning-experience.js";
import { invalidateLearningTenantFlags } from "../src/lib/tenant-flags.js";
import { learningData } from "../src/services/learning-data-lifecycle.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import * as seed from "./helpers/whole-learner-policy-seed.js";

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
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "9", dateOfBirth: new Date(Date.now() - 14 * 365.25 * 864e5).toISOString().slice(0, 10) } as any).returning();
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

const SCENARIO_PAYLOAD = {
  start: "s1",
  nodes: [
    {
      id: "s1",
      text: "A classmate looks left out at lunch.",
      choices: [{ id: "c1", label: "Invite them to join", next: "end1" }],
    },
    { id: "end1", text: "They smile and sit down.", choices: [] },
  ],
  endNodes: ["end1"],
};

async function setTenantWholeLearnerOverride(tenantId: string, enabled: boolean | null) {
  const featureOverrides = enabled === null ? {} : { wholeLearnerHealthSel: enabled };
  const [existing] = await db
    .select({ id: dbmod.districtSettings.id })
    .from(dbmod.districtSettings)
    .where(orm.eq(dbmod.districtSettings.tenantId, tenantId));
  if (existing) {
    await db
      .update(dbmod.districtSettings)
      .set({ featureOverrides, updatedAt: new Date() })
      .where(orm.eq(dbmod.districtSettings.id, existing.id));
  } else {
    await db.insert(dbmod.districtSettings).values({ tenantId, featureOverrides } as any);
  }
  invalidateLearningTenantFlags(tenantId);
}

test("Whole-Learner E2E: tenant-scoped district_settings.feature_overrides rollout serves approved tenant while global flag stays OFF, blocks unapproved tenant, and honors AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL immediately", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  delete process.env.AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL;
  const approvedFam = await seedFamily();
  const blockedFam = await seedFamily();
  try {
    await districtApprovesWithConsent(approvedFam);
    await districtApprovesWithConsent(blockedFam);
    await setTenantWholeLearnerOverride(approvedFam.tenantId, true);
    await setTenantWholeLearnerOverride(blockedFam.tenantId, false);

    const stepApproved = wholeLearnerStep("VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "nutrition");
    const stepBlocked = wholeLearnerStep("VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "nutrition");
    const { sessionId: approvedSession } = await sessionWithSteps(approvedFam, [stepApproved]);
    const { sessionId: blockedSession } = await sessionWithSteps(blockedFam, [stepBlocked]);

    // Global env flag is OFF, yet approvedFam serves via tenant cohort while blockedFam is withheld.
    const wireApproved = await wireLesson(approvedFam, approvedSession);
    assert.equal(wireStep(wireApproved.steps, stepApproved).domainTask.payload.districtApproved, true);

    const wireBlocked = await wireLesson(blockedFam, blockedSession);
    assertWithheld(wireStep(wireBlocked.steps, stepBlocked), stepBlocked);
    const blockedEv = await call(
      blockedFam.learnerToken,
      "GET",
      `/api/learning/learners/${blockedFam.learnerId}/whole-learner/evidence?purpose=learner_self_review`,
    );
    assert.equal(blockedEv.status, 403);
    assert.equal(blockedEv.body.error, "whole_learner_feature_disabled");

    // Kill switch immediately overrides tenant cohort at wire exit, /answer, and /whole-learner/evidence.
    process.env.AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL = "1";
    invalidateLearningTenantFlags();
    const wireKilled = await wireLesson(approvedFam, approvedSession);
    assertWithheld(wireStep(wireKilled.steps, stepApproved), stepApproved);

    const killedAns = await call(approvedFam.token, "POST", `/api/learning/lesson-shell/${approvedSession}/answer`, {
      stepId: stepApproved.id,
      response: {},
      hintsUsed: 0,
      clientEventId: `wl-kill-${randomUUID()}`,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(killedAns.status, 200);
    assert.equal(killedAns.body.result, "recorded");
    assert.equal(killedAns.body.reasonCode, "feature_disabled");
    assert.equal(killedAns.body.masteryDelta, 0);

    const killedEv = await call(
      approvedFam.learnerToken,
      "GET",
      `/api/learning/learners/${approvedFam.learnerId}/whole-learner/evidence?purpose=learner_self_review`,
    );
    assert.equal(killedEv.status, 403);
    assert.equal(killedEv.body.error, "whole_learner_feature_disabled");
  } finally {
    delete process.env.AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL;
    delete process.env[FLAG];
    invalidateLearningTenantFlags();
  }
});

test("Whole-Learner E2E: digest- & scope-bound Harmony/Vigor banked items enforce dual sign-off, classify self-report vs skill-practice vs adult-observation, withhold on content/rubric/pack/scope/policy drift, enforce purpose+role read boundaries, and export+erase cleanly under DSAR", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  delete process.env.AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL;
  const fam = await seedFamily();
  const createdItemIds: string[] = [];
  let activePackId: string | null = null;
  let originalLegalReview: unknown = undefined;

  try {
    const districtPolicy = await districtApprovesWithConsent(fam);
    await setTenantWholeLearnerOverride(fam.tenantId, true);

    const authorId = `author-${randomUUID()}`;
    const approverId = `approver-${randomUUID()}`;
    const eduReviewerId = `edu-reviewer-${randomUUID()}`;
    const safetyReviewerId = `safety-reviewer-${randomUUID()}`;
    const authorToken = await signJWT({ sub: authorId, tenantId: fam.tenantId, role: "PLATFORM_ADMIN" });
    const approverToken = await signJWT({ sub: approverId, tenantId: fam.tenantId, role: "PLATFORM_ADMIN" });

    // Linked teacher + unlinked teacher in the same tenant for role/purpose boundary checks.
    const [linkedTeacherUser] = await db
      .insert(dbmod.users)
      .values({ tenantId: fam.tenantId, name: "Linked T", email: `wl-lt-${randomUUID().slice(0, 8)}@t.local`, role: "TEACHER" } as any)
      .returning();
    await db.insert(dbmod.learnerTeachers).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      teacherEmail: linkedTeacherUser.email,
      teacherUserId: linkedTeacherUser.id,
      invitedBy: fam.parentUserId,
      status: "ACCEPTED",
    } as any);
    const linkedTeacherToken = await signJWT({ sub: linkedTeacherUser.id, tenantId: fam.tenantId, role: "TEACHER" });

    const [unlinkedTeacherUser] = await db
      .insert(dbmod.users)
      .values({ tenantId: fam.tenantId, name: "Unlinked T", email: `wl-ut-${randomUUID().slice(0, 8)}@t.local`, role: "TEACHER" } as any)
      .returning();
    const unlinkedTeacherToken = await signJWT({ sub: unlinkedTeacherUser.id, tenantId: fam.tenantId, role: "TEACHER" });

    // 1. Self-report schemas CANNOT be created with adult_review scoringMode.
    const badSelfReport = await call(authorToken, "POST", "/api/learning/domain-items", {
      itemKey: `test.wl.bad-check.${randomUUID().slice(0, 8)}`,
      version: 1,
      schema: "HAR-CHECK@v1",
      construct: "self-awareness",
      payload: CHECK_PAYLOAD,
      answerKey: { payload: CHECK_PAYLOAD },
      scoringMode: "adult_review",
    });
    assert.equal(badSelfReport.status, 400, badSelfReport.text);
    assert.equal(badSelfReport.body.error, "self_report_not_gradable");

    const packId = "sel-k2-fall-2026";
    const expectedPackDigest = wholeLearnerPackDigestFor(packId);
    assert.ok(expectedPackDigest, "seeded SEL pack digest must resolve");

    async function createSubmitAndApprove(spec: {
      schema: string;
      construct: string;
      payload: Record<string, unknown>;
      answerKey: Record<string, unknown>;
      scoringMode: "unscored" | "auto" | "adult_review";
      rubric?: Record<string, unknown> | null;
      topic: string;
    }) {
      const itemKey = `test.wl.${spec.schema.split("@")[0]!.toLowerCase()}.${randomUUID().slice(0, 8)}`;
      const created = await call(authorToken, "POST", "/api/learning/domain-items", {
        itemKey,
        version: 1,
        schema: spec.schema,
        construct: spec.construct,
        payload: spec.payload,
        answerKey: spec.answerKey,
        scoringMode: spec.scoringMode,
        ...(spec.rubric ? { rubric: spec.rubric } : {}),
      });
      assert.equal(created.status, 200, created.text);
      const id = created.body.itemId as string;
      assert.ok(id, "created domain item must return itemId");
      createdItemIds.push(id);

      const submitted = await call(authorToken, "POST", `/api/learning/domain-items/${id}/submit`, {});
      assert.equal(submitted.status, 200, submitted.text);

      const contentDigest = wholeLearnerContentDigest({
        schema: spec.schema,
        construct: spec.construct,
        scoringMode: spec.scoringMode,
        payload: spec.payload,
        answerKey: spec.answerKey,
      });
      const rubricDigest = wholeLearnerRubricDigest(spec.rubric ?? null);

      // Mismatched expectedContentDigest is rejected with 409 approval_digest_mismatch.
      const wrongDigest = await call(approverToken, "POST", `/api/learning/domain-items/${id}/approve`, {
        expectedContentDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
      });
      assert.equal(wrongDigest.status, 409, wrongDigest.text);
      assert.equal(wrongDigest.body.error, "approval_digest_mismatch");

      // Same reviewer for both education + safety is rejected with 400.
      const sameDual = await call(approverToken, "POST", `/api/learning/domain-items/${id}/approve`, {
        expectedContentDigest: contentDigest,
        expectedRubricDigest: rubricDigest,
        educationApproval: { reviewerId: eduReviewerId, reviewerRole: "SEL_SPECIALIST" },
        contentSafetyApproval: { reviewerId: eduReviewerId, reviewerRole: "CHILD_SAFETY" },
      });
      assert.equal(sameDual.status, 400, sameDual.text);

      const approved = await call(approverToken, "POST", `/api/learning/domain-items/${id}/approve`, {
        expectedContentDigest: contentDigest,
        expectedRubricDigest: rubricDigest,
        packId,
        expectedPackDigest,
        scope: {
          gradeBands: ["g912"],
          topic: spec.topic,
          curriculum: "ccss",
          representations: ["tap", "type"],
          locales: ["en"],
        },
        educationApproval: { reviewerId: eduReviewerId, reviewerRole: "SEL_SPECIALIST" },
        contentSafetyApproval: { reviewerId: safetyReviewerId, reviewerRole: "CHILD_SAFETY" },
      });
      assert.equal(approved.status, 200, approved.text);
      assert.equal(approved.body.approvalBinding.contentDigest, contentDigest);
      assert.equal(approved.body.approvalBinding.packDigest, expectedPackDigest);
      return { id, itemKey, version: 1, contentDigest, rubricDigest };
    }

    const harCheckItem = await createSubmitAndApprove({
      schema: "HAR-CHECK@v1",
      construct: "self-awareness",
      payload: CHECK_PAYLOAD,
      answerKey: { payload: CHECK_PAYLOAD },
      scoringMode: "unscored",
      topic: "feelings_checkin",
    });
    const vigMoveItem = await createSubmitAndApprove({
      schema: "VIG-MOVE@v1",
      construct: "motor-skills",
      payload: MOVE_PAYLOAD,
      answerKey: { payload: MOVE_PAYLOAD },
      scoringMode: "unscored",
      topic: "movement_reflection",
    });
    const vigLitItem = await createSubmitAndApprove({
      schema: "VIG-LIT@v1",
      construct: "health-literacy",
      payload: SENSITIVE_LIT_PAYLOAD,
      answerKey: { payload: SENSITIVE_LIT_PAYLOAD, serverOnlySecretMarker: "SERVER_ONLY_ANSWER_KEY_NEVER_EXPORTED" },
      scoringMode: "auto",
      topic: "substance_use",
    });
    const harScenRubric = {
      version: "har-scen-obs@v1",
      criteria: [{ id: "perspective_taking", description: "Recognizes peer perspective" }],
    };
    const harScenItem = await createSubmitAndApprove({
      schema: "HAR-SCEN@v1",
      construct: "social-awareness",
      payload: SCENARIO_PAYLOAD,
      answerKey: { payload: SCENARIO_PAYLOAD },
      scoringMode: "adult_review",
      rubric: harScenRubric,
      topic: "peer_inclusion",
    });

    function bankedStep(item: { itemKey: string; version: number }, schema: string, payload: Record<string, unknown>, scored: boolean, construct: string): Step {
      return stepSchema.parse({
        id: `wl-banked-${schema.split("@")[0]!.toLowerCase()}-${randomUUID().slice(0, 8)}`,
        stage: "practice",
        kind: "guided",
        prompt: `Reviewed ${construct} task`,
        hints: ["Take your time."],
        purpose: "practice",
        constructId: construct,
        objectiveRole: "target",
        domainTask: {
          schema,
          construct,
          scored,
          payload,
          itemRef: { itemKey: item.itemKey, version: item.version },
        },
      });
    }

    const sCheck = bankedStep(harCheckItem, "HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
    const sMove = bankedStep(vigMoveItem, "VIG-MOVE@v1", MOVE_PAYLOAD, false, "motor-skills");
    const sLit = bankedStep(vigLitItem, "VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "health-literacy");
    const sScen = bankedStep(harScenItem, "HAR-SCEN@v1", SCENARIO_PAYLOAD, false, "social-awareness");
    const sRepReject = bankedStep(vigLitItem, "VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "health-literacy");

    const { sessionId } = await sessionWithSteps(fam, [sCheck, sMove, sLit, sScen, sRepReject]);

    // 2. Wire exit serves all approved in-scope items with answer_key never serialized.
    const wire = await wireLesson(fam, sessionId);
    assert.equal(wire.text.includes("SERVER_ONLY_ANSWER_KEY_NEVER_EXPORTED"), false);
    assert.equal(wireStep(wire.steps, sLit).domainTask.payload.districtApproved, true);
    assert.equal(wireStep(wire.steps, sCheck).domainTask.schema, "HAR-CHECK@v1");

    // 3a. Answer HAR-CHECK@v1 (shared self-report) + duplicate submit idempotency.
    const checkKey = `wl-check-${randomUUID()}`;
    const checkAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sCheck.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: checkKey,
      domainResponse: {
        schema: "HAR-CHECK@v1",
        value: { optionId: "curious", note: "Excited to build my project", shareWithAdult: true },
      },
    });
    assert.equal(checkAns.status, 200, checkAns.text);
    assert.equal(checkAns.body.result, "recorded");
    assert.equal(checkAns.body.masteryDelta, 0);
    assert.equal(checkAns.body.countsTowardMastery, false);
    assert.equal(checkAns.body.evidenceClassification, "learner_self_report");
    assert.deepEqual(checkAns.body.wholeLearnerEvidence, {
      evidenceClassification: "learner_self_report",
      practiceOnly: true,
      countsTowardMastery: false,
      approvalDigest: harCheckItem.contentDigest,
    });
    assert.equal(checkAns.body.wholeLearnerShare?.state, "pending");

    const checkReplay = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sCheck.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: checkKey,
      domainResponse: {
        schema: "HAR-CHECK@v1",
        value: { optionId: "curious", note: "Excited to build my project", shareWithAdult: true },
      },
    });
    assert.equal(checkReplay.status, 200, checkReplay.text);
    assert.equal(checkReplay.body.replayed, true);
    assert.equal(checkReplay.body.evidenceClassification, "learner_self_report");
    assert.equal(checkReplay.body.countsTowardMastery, false);

    // 3b. Answer VIG-MOVE@v1 (PRIVATE unshared self-report).
    const moveAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sMove.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `wl-move-${randomUUID()}`,
      domainResponse: {
        schema: "VIG-MOVE@v1",
        value: { movementId: "reach", variant: "seated", reps: 3, stoppedForPain: false },
      },
    });
    assert.equal(moveAns.status, 200, moveAns.text);
    assert.equal(moveAns.body.evidenceClassification, "learner_self_report");
    assert.equal(moveAns.body.countsTowardMastery, false);

    // 3c. Answer VIG-LIT@v1 (objective skill practice) + duplicate submit idempotency.
    const litKey = `wl-lit-${randomUUID()}`;
    const litAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sLit.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: litKey,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(litAns.status, 200, litAns.text);
    assert.equal(litAns.body.result, "correct");
    assert.equal(litAns.body.countsTowardMastery, true);
    assert.equal(litAns.body.evidenceClassification, "skill_practice");
    assert.deepEqual(litAns.body.wholeLearnerEvidence, {
      evidenceClassification: "skill_practice",
      practiceOnly: false,
      countsTowardMastery: true,
      approvalDigest: vigLitItem.contentDigest,
    });
    const masteryAfterFirstLit = litAns.body.masteryEst;

    const litReplay = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sLit.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: litKey,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(litReplay.status, 200, litReplay.text);
    assert.equal(litReplay.body.replayed, true);
    assert.equal(litReplay.body.masteryEst, masteryAfterFirstLit, "duplicate submit never double-credits mastery");
    assert.equal(litReplay.body.evidenceClassification, "skill_practice");

    // 3d. Answer HAR-SCEN@v1 (adult_observation) -> pending adult review, never self-report.
    const scenAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sScen.id,
      response: {},
      hintsUsed: 0,
      inputMode: "type",
      clientEventId: `wl-scen-${randomUUID()}`,
      domainResponse: {
        schema: "HAR-SCEN@v1",
        value: { path: ["s1", "end1"], reflection: "Invited them to sit together." },
      },
    });
    assert.equal(scenAns.status, 200, scenAns.text);
    assert.equal(scenAns.body.result, "recorded");
    assert.equal(scenAns.body.reasonCode, "adult_review_pending");
    assert.equal(scenAns.body.evidenceClassification, "adult_observation");
    assert.equal(scenAns.body.wholeLearnerEvidence.practiceOnly, true);

    // Verify self-report NEVER entered domainResponseReviews while HAR-SCEN@v1 did.
    const reviewQueue = await call(linkedTeacherToken, "GET", "/api/learning/domain-reviews");
    assert.equal(reviewQueue.status, 200, reviewQueue.text);
    const learnerReviews = (reviewQueue.body.reviews as any[]).filter((r) => r.learnerId === fam.learnerId);
    assert.equal(learnerReviews.length, 1, "only adult_observation item enters review queue; self-report never does");
    assert.equal(learnerReviews[0].evidenceClassification, "adult_observation");
    const scenResponseId = learnerReviews[0].responseId as string;

    // 4. Unsupported representation (`partner` when scope only approved `["tap", "type"]`) -> scope_not_approved.
    const repAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: sRepReject.id,
      response: {},
      hintsUsed: 0,
      inputMode: "partner",
      clientEventId: `wl-rep-${randomUUID()}`,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(repAns.status, 200, repAns.text);
    assert.equal(repAns.body.result, "recorded");
    assert.equal(repAns.body.reasonCode, "scope_not_approved");
    assert.equal(repAns.body.masteryDelta, 0);

    // 5. Unsupported locale (`fr` when scope only approved `["en"]`) -> withheld at GET and scope_not_approved at /answer.
    const sFrStep = bankedStep(vigLitItem, "VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "health-literacy");
    const { sessionId: frSessionId } = await sessionWithSteps(fam, [sFrStep]);
    const [frRow] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, frSessionId));
    const frData = frRow.sessionData as any;
    frData.lessonShell.lesson.languages = { instructionLanguage: "fr", responseLanguage: "fr" };
    await db.update(dbmod.lessonSessions).set({ sessionData: frData }).where(orm.eq(dbmod.lessonSessions.id, frSessionId));

    const frWire = await wireLesson(fam, frSessionId);
    assertWithheld(wireStep(frWire.steps, sFrStep), sFrStep);
    const frAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${frSessionId}/answer`, {
      stepId: sFrStep.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `wl-fr-${randomUUID()}`,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(frAns.body.reasonCode, "scope_not_approved");

    // 6. Unsupported grade band (`g35` learner when item scope only approved `["g912"]`) -> withheld & scope_not_approved.
    const [youngChild] = await db
      .insert(dbmod.users)
      .values({ tenantId: fam.tenantId, name: "G4", email: `wl-g4-${randomUUID().slice(0, 8)}@t.local`, role: "LEARNER" } as any)
      .returning();
    const [youngLearner] = await db
      .insert(dbmod.learners)
      .values({
        tenantId: fam.tenantId,
        userId: youngChild.id,
        parentId: fam.parentUserId,
        name: "G4",
        gradeLevel: "4",
        dateOfBirth: new Date(Date.now() - 9 * 365.25 * 864e5).toISOString().slice(0, 10),
      } as any)
      .returning();
    await db.insert(dbmod.brainStates).values({
      tenantId: fam.tenantId,
      learnerId: youngLearner.id,
      masteryLevels: { math: 0.5, ela: 0.5 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: "4" },
      approvalStatus: "approved",
      version: 1,
    } as any);
    await db.insert(dbmod.learnerProfiles).values({ learnerId: youngLearner.id, tenantId: fam.tenantId, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
    for (const topic of ["substance_use", "feelings_checkin"]) {
      await seed.recordConsent(ctx, { tenantId: fam.tenantId, learnerId: youngLearner.id, topic, policyVersion: districtPolicy.id, actorId: fam.parentUserId });
    }
    const youngFam: Family = {
      ...fam,
      learnerId: youngLearner.id,
      learnerToken: await signJWT({ sub: youngChild.id, tenantId: fam.tenantId, role: "LEARNER", learnerId: youngLearner.id }),
    };
    const sYoungCheck = bankedStep(harCheckItem, "HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
    const { sessionId: youngSessionId } = await sessionWithSteps(youngFam, [sYoungCheck]);
    const youngWire = await wireLesson(youngFam, youngSessionId);
    assertWithheld(wireStep(youngWire.steps, sYoungCheck), sYoungCheck);
    const youngAns = await call(youngFam.learnerToken, "POST", `/api/learning/lesson-shell/${youngSessionId}/answer`, {
      stepId: sYoungCheck.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `wl-young-${randomUUID()}`,
      domainResponse: { schema: "HAR-CHECK@v1", value: { optionId: "calm" } },
    });
    assert.equal(youngAns.body.reasonCode, "scope_not_approved");

    // 7. Purpose + role read boundaries on GET /api/learning/learners/:learnerId/whole-learner/evidence.
    const badPurpose = await call(
      fam.learnerToken,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=analytics`,
    );
    assert.equal(badPurpose.status, 403);
    assert.equal(badPurpose.body.error, "purpose_not_approved");

    const unlinkedRead = await call(
      unlinkedTeacherToken,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=instructional_support`,
    );
    assert.equal(unlinkedRead.status, 403);

    const teacherWrongPurpose = await call(
      linkedTeacherToken,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=learner_self_review`,
    );
    assert.equal(teacherWrongPurpose.status, 403);
    assert.equal(teacherWrongPurpose.body.error, "role_not_permitted_for_purpose");

    // Linked teacher with instructional_support sees skill_practice + adult_observation, NEVER learner_self_report!
    const teacherEv = await call(
      linkedTeacherToken,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=instructional_support`,
    );
    assert.equal(teacherEv.status, 200, teacherEv.text);
    const teacherClassifications = (teacherEv.body.items as any[]).map((i) => i.evidenceClassification).sort();
    assert.deepEqual(teacherClassifications, ["adult_observation", "skill_practice"]);
    assert.equal(teacherEv.text.includes("Excited to build my project"), false, "teacher never receives learner self-report");

    // Guardian with learner_sharing sees ONLY the shared HAR-CHECK@v1 reflection (not unshared VIG-MOVE@v1).
    const guardianSharing = await call(
      fam.token,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=learner_sharing`,
    );
    assert.equal(guardianSharing.status, 200, guardianSharing.text);
    assert.equal(guardianSharing.body.items.length, 1);
    assert.equal(guardianSharing.body.items[0].schema, "HAR-CHECK@v1");
    assert.equal(guardianSharing.body.items[0].evidenceClassification, "learner_self_report");

    // Guardian with instructional_support does NOT see unshared VIG-MOVE@v1 self-report.
    const guardianSupport = await call(
      fam.token,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=instructional_support`,
    );
    assert.equal(guardianSupport.status, 200, guardianSupport.text);
    assert.equal(
      (guardianSupport.body.items as any[]).some((i) => i.schema === "VIG-MOVE@v1"),
      false,
      "unshared self-report is excluded from guardian instructional_support",
    );

    // Learner self with learner_self_review sees all 4 of their own Whole-Learner responses (including unshared VIG-MOVE@v1).
    const selfEv = await call(
      fam.learnerToken,
      "GET",
      `/api/learning/learners/${fam.learnerId}/whole-learner/evidence?purpose=learner_self_review`,
    );
    assert.equal(selfEv.status, 200, selfEv.text);
    assert.equal(selfEv.body.items.length, 4);

    // 8. Older approval invalidated on content / rubric mutation + pack rulesDigest drift + mid-review policy revocation.
    // 8a. Mutate HAR-SCEN@v1 rubric criteria without re-approval -> decide refuses with 409 approval_digest_mismatch.
    const [origScenRow] = await db.select().from(dbmod.domainItems).where(orm.eq(dbmod.domainItems.id, harScenItem.id));
    await db
      .update(dbmod.domainItems)
      .set({
        rubric: {
          ...(origScenRow.rubric as Record<string, unknown>),
          criteria: [{ id: "tampered_criterion", description: "Unreviewed rubric change" }],
        },
      })
      .where(orm.eq(dbmod.domainItems.id, harScenItem.id));

    const driftedReviewDecide = await call(
      linkedTeacherToken,
      "POST",
      `/api/learning/domain-reviews/${scenResponseId}/decide`,
      { decision: "confirmed", score: { correct: true } },
    );
    assert.equal(driftedReviewDecide.status, 409, driftedReviewDecide.text);
    assert.equal(driftedReviewDecide.body.error, "approval_digest_mismatch");

    // Restore original rubric so item binding matches again.
    await db
      .update(dbmod.domainItems)
      .set({ rubric: origScenRow.rubric })
      .where(orm.eq(dbmod.domainItems.id, harScenItem.id));

    // 8b. Mutate VIG-LIT@v1 payload after approval -> withheld at GET, 404 on /domain-items/serve, and approval_digest_mismatch at /answer.
    const [origLitRow] = await db.select().from(dbmod.domainItems).where(orm.eq(dbmod.domainItems.id, vigLitItem.id));
    await db
      .update(dbmod.domainItems)
      .set({ payload: { ...(origLitRow.payload as Record<string, unknown>), info: "Unreviewed edited health text" } })
      .where(orm.eq(dbmod.domainItems.id, vigLitItem.id));

    const serveDrifted = await call(
      fam.learnerToken,
      "GET",
      `/api/learning/domain-items/serve?itemKey=${encodeURIComponent(vigLitItem.itemKey)}&version=1&learnerId=${fam.learnerId}`,
    );
    assert.equal(serveDrifted.status, 404, serveDrifted.text);

    const sDrifted = bankedStep(vigLitItem, "VIG-LIT@v1", SENSITIVE_LIT_PAYLOAD, true, "health-literacy");
    const { sessionId: driftSessionId } = await sessionWithSteps(fam, [sDrifted]);
    const driftWire = await wireLesson(fam, driftSessionId);
    assertWithheld(wireStep(driftWire.steps, sDrifted), sDrifted);
    assert.equal(driftWire.text.includes("Unreviewed edited health text"), false);

    const driftAns = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${driftSessionId}/answer`, {
      stepId: sDrifted.id,
      response: {},
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `wl-drift-${randomUUID()}`,
      domainResponse: { schema: "VIG-LIT@v1", value: { answerId: "ask" } },
    });
    assert.equal(driftAns.status, 200, driftAns.text);
    assert.equal(driftAns.body.result, "recorded");
    assert.equal(driftAns.body.reasonCode, "approval_digest_mismatch");
    assert.equal(driftAns.body.masteryDelta, 0);

    await db
      .update(dbmod.domainItems)
      .set({ payload: origLitRow.payload })
      .where(orm.eq(dbmod.domainItems.id, vigLitItem.id));

    // 8c. Policy pack legalReview.rulesDigest drift -> pack_not_active fail-closed.
    const [activePack] = await db
      .select()
      .from(dbmod.wholeLearnerPolicyPacks)
      .where(orm.and(orm.eq(dbmod.wholeLearnerPolicyPacks.jurisdiction, "US"), orm.eq(dbmod.wholeLearnerPolicyPacks.state, "active")))
      .limit(1);
    activePackId = activePack.id;
    originalLegalReview = activePack.legalReview;
    const realRulesDigest = stableDigest(activePack.rules);
    await db
      .update(dbmod.wholeLearnerPolicyPacks)
      .set({ legalReview: { ...(activePack.legalReview as Record<string, unknown>), rulesDigest: `${realRulesDigest}-tampered` } })
      .where(orm.eq(dbmod.wholeLearnerPolicyPacks.id, activePack.id));
    const tamperedPolicy = await wholeLearnerServePolicy(db, { tenantId: fam.tenantId, learnerId: fam.learnerId });
    assert.deepEqual(tamperedPolicy.decide("substance_use", "g912"), { reason: "pack_not_active" });
    await db
      .update(dbmod.wholeLearnerPolicyPacks)
      .set({ legalReview: { ...(activePack.legalReview as Record<string, unknown>), rulesDigest: realRulesDigest } })
      .where(orm.eq(dbmod.wholeLearnerPolicyPacks.id, activePack.id));
    const validDigestPolicy = await wholeLearnerServePolicy(db, { tenantId: fam.tenantId, learnerId: fam.learnerId });
    assert.equal(validDigestPolicy.decide("substance_use", "g912"), null);

    // 8d. Revoke tenant rollout mid-review -> pending HAR-SCEN@v1 review disappears from queue and decide refuses 403 whole_learner_policy_withheld.
    await setTenantWholeLearnerOverride(fam.tenantId, false);
    const queueWhenDisabled = await call(linkedTeacherToken, "GET", "/api/learning/domain-reviews");
    assert.equal(
      (queueWhenDisabled.body.reviews as any[]).some((r) => r.responseId === scenResponseId),
      false,
      "withheld Whole-Learner item is hidden from review queue",
    );
    const decideWhenDisabled = await call(
      linkedTeacherToken,
      "POST",
      `/api/learning/domain-reviews/${scenResponseId}/decide`,
      { decision: "confirmed", score: { correct: true } },
    );
    assert.equal(decideWhenDisabled.status, 403);
    assert.equal(decideWhenDisabled.body.error, "whole_learner_policy_withheld");
    await setTenantWholeLearnerOverride(fam.tenantId, true);

    // 9. DSAR export + erase via learningData: clear upstream-owner tables (billing/brain/identity) first as the DSAR coordinator does, then verify learning-svc exports Whole-Learner responses + share requests (no answerKey) and erases all cleanly.
    for (const upstreamTable of [
      dbmod.learningUsageEvents,
      dbmod.learningUsageSessions,
      dbmod.learnerWeeklyUsage,
      dbmod.usageReservations,
      dbmod.adaptiveEventOutbox,
      dbmod.brainStates,
      dbmod.learnerProfiles,
      dbmod.learnerTeachers,
    ] as any[]) {
      if (upstreamTable?.learnerId) {
        await db.delete(upstreamTable).where(orm.eq(upstreamTable.learnerId, fam.learnerId));
      }
    }
    const exported = await learningData(
      db,
      { subjectId: fam.learnerId, tenantId: fam.tenantId },
      false,
    );
    assert.ok((exported.counts.domain_item_responses ?? 0) >= 4);
    assert.equal(exported.counts.whole_learner_share_requests, 1);
    assert.equal(JSON.stringify(exported).includes("SERVER_ONLY_ANSWER_KEY_NEVER_EXPORTED"), false, "no server answerKey in DSAR export");
    assert.equal(JSON.stringify(exported.bundle.domain_item_responses).includes("acceptedAnswers"), false);
    assert.equal(
      ((exported.bundle.domain_item_responses ?? []) as any[]).some(
        (r) => r.evidence?.evidenceClassification === "learner_self_report",
      ),
      true,
    );

    const erased = await learningData(
      db,
      { subjectId: fam.learnerId, tenantId: fam.tenantId },
      true,
    );
    assert.ok(Object.values(erased.counts).reduce((sum, n) => sum + n, 0) > 0);
    const afterErase = await learningData(
      db,
      { subjectId: fam.learnerId, tenantId: fam.tenantId },
      false,
    );
    assert.equal(
      Object.values(afterErase.counts).reduce((sum, n) => sum + n, 0),
      0,
      "DSAR erase removes all Whole-Learner responses, shares, and sessions",
    );
  } finally {
    if (activePackId && originalLegalReview !== undefined) {
      await db
        .update(dbmod.wholeLearnerPolicyPacks)
        .set({ legalReview: originalLegalReview })
        .where(orm.eq(dbmod.wholeLearnerPolicyPacks.id, activePackId));
    }
    if (createdItemIds.length > 0) {
      await db.delete(dbmod.domainItems).where(orm.inArray(dbmod.domainItems.id, createdItemIds));
    }
    delete process.env[FLAG];
    delete process.env.AIVO_KILL_WHOLE_LEARNER_HEALTH_SEL;
    invalidateLearningTenantFlags();
  }
});

