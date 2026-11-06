/**
 * BH-09 — sensitive P8 (health & SEL) serving resolved from the ACTIVE
 * district policy version, the active legal packs and the learner's consent
 * (docs/redesign/whole-learner-district-policy.md §4), at serve AND answer
 * time, through the REAL wire exits (GET session, prepare) and the REAL
 * /answer route on real Postgres (DB-gated like every learning-svc suite).
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL is flipped ON in
 * THIS PROCESS ONLY so the rules beneath it can be exercised; it stays OFF
 * everywhere else and nothing here changes that (the flag-OFF behaviour is
 * tests/whole-learner-district-approval.test.ts).
 *
 * Acceptance cases (design §8): unknown jurisdiction → placeholder at serve
 * and answer (5); an active version with an opt-in topic and no consent →
 * placeholder (4); consent bound to an older version → placeholder; a
 * learner past the rights-transfer age with only a parent row → placeholder,
 * with their own row → served (6); grade band excluded (by the district or
 * by the floor) → placeholder; feelings check-ins enabled without a crisis
 * protocol → placeholder; a sensitive VIG-LIT without a policyTopic →
 * placeholder; nutrition_general served with the flag on and no district
 * version; an open IEP exclusion → placeholder. The item bank's refusal of a
 * sensitive health-literacy item naming no policy topic is
 * tests/whole-learner-item-bank-policy-topic.test.ts.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import { WHOLE_LEARNER_NO_DISTRICT_VERSION, WHOLE_LEARNER_WITHHELD_PROMPT } from "../src/services/whole-learner-policy.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import * as seed from "./helpers/whole-learner-policy-seed.js";

// learners.date_of_birth is a calendar-day string column (migration 0382,
// date(..., { mode: "string" })): write YYYY-MM-DD, never a JS Date, whose
// toString() form ("Tue Nov 06 2012 … (Coordinated Universal Time)")
// Postgres rejects.
const dobYearsAgo = (years: number) => new Date(Date.now() - years * 365.25 * 864e5).toISOString().slice(0, 10);

const FLAG = ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel;
const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any, ctx: seed.SeedContext;
const realFetch = globalThis.fetch;
let flagWas: string | undefined;

const RESTRICTED_TOPIC = "Restricted health topic";
const RESTRICTED_INFO = "Restricted health information the policy has not cleared";
/** A sensitive literacy card; the content LIES about approval — only the server's decision counts. */
const sensitiveLit = (policyTopic?: string) => ({
  topic: RESTRICTED_TOPIC,
  sensitivity: "sensitive",
  districtApproved: true,
  ...(policyTopic ? { policyTopic } : {}),
  info: RESTRICTED_INFO,
  options: [{ id: "ask", label: "Ask a trusted adult" }, { id: "source", label: "Check the source" }],
  acceptedAnswers: ["ask", "source"],
});
const GENERAL_LIT_PAYLOAD = { topic: "Finding reliable general health information", sensitivity: "general", info: "A trusted adult can help find a reliable source.", options: [{ id: "ask", label: "Ask a trusted adult" }], acceptedAnswers: ["ask"] };
const CHECK_PAYLOAD = { scale: "words", options: [{ id: "calm", label: "Calm" }, { id: "curious", label: "Curious" }], allowNote: true };
const LIT_ANSWER = { schema: "VIG-LIT@v1", value: { answerId: "ask" } };
const CHECK_ANSWER = { schema: "HAR-CHECK@v1", value: { optionId: "calm" } };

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
  // In-process only: every case below is about the rules BENEATH the flag.
  process.env[FLAG] = "true";
});

after(async () => {
  globalThis.fetch = realFetch;
  if (flagWas === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flagWas;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; parentUserId: string; learnerUserId: string; token: string; learnerToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `wlp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `wlp-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `wlp-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  // A 14-year-old in grade 9: a minor with a known age (an unknown age with
  // a rights-transfer age on the floor serves nothing — acceptance 6 below).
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
    learnerUserId: child.id,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

/** The learner facts the resolver reads (grade band, age), changed after the session exists so prepare is unaffected. */
async function setLearnerFacts(fam: Family, facts: { gradeLevel?: string | null; dateOfBirth?: string | null }) {
  await db.update(dbmod.learners).set(facts).where(orm.eq(dbmod.learners.id, fam.learnerId));
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

function wholeLearnerStep(schema: string, payload: Record<string, unknown>, scored: boolean, construct: string): Step {
  return stepSchema.parse({
    id: `wlp-${schema.split("@")[0]!.toLowerCase()}-${randomUUID().slice(0, 8)}`,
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

/** Prepare a real session and write the given steps straight into the stored shell at the current index (answered in order). */
async function sessionWithSteps(fam: Family, steps: Step[]) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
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

function assertWithheld(wire: any, step: Step, why: string) {
  assert.ok(wire, `${step.id} is still in the lesson (positions never shift)`);
  assert.equal(wire.kind, "teach", `${step.id} withheld: ${why}`);
  assert.equal(wire.prompt, WHOLE_LEARNER_WITHHELD_PROMPT);
  assert.equal(wire.domainTask, undefined, "no P8 payload on the wire");
  assert.equal(wire.hintCount, 0);
  assert.equal(JSON.stringify(wire).includes(RESTRICTED_TOPIC), false);
  assert.equal(JSON.stringify(wire).includes(RESTRICTED_INFO), false);
}

function assertServed(wire: any, step: Step, why: string) {
  assert.ok(wire, `${step.id} is in the lesson`);
  assert.equal(wire.kind, "guided", `${step.id} served: ${why}`);
  assert.equal(wire.domainTask?.schema, step.domainTask!.schema);
  if (step.domainTask!.schema === "VIG-LIT@v1") {
    assert.equal(wire.domainTask.payload.topic, (step.domainTask!.payload as any).topic);
    assert.equal(wire.domainTask.payload.districtApproved, true, "stamped from the server's decision");
  }
}

/** Withheld at serve → GET shows the placeholder; withheld at answer → recorded neutrally with `reason`, audited with the district version id. */
async function answerWithheld(fam: Family, sessionId: string, step: Step, reason: string, domainResponse: unknown) {
  const key = `wlp-${randomUUID()}`;
  const ans = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id, response: {}, hintsUsed: 0, clientEventId: key, domainResponse,
  });
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "recorded", "neutral: never correct/incorrect");
  assert.equal(ans.body.masteryDelta, 0);
  assert.equal(ans.body.starsDelta, 0);
  assert.equal(ans.body.validity, "unscored");
  assert.equal(ans.body.reasonCode, reason);
  assert.equal(ans.body.countsTowardMastery, false);
  assert.equal(ans.body.advance, true);
  assert.equal(ans.text.includes(RESTRICTED_INFO), false);
  const events = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
  const attempt = events.find((e: any) => e.clientEventId === key);
  assert.equal((attempt.payload as any).wholeLearner.withheld, reason, "the work is kept with why it was never scored");
  assert.deepEqual((attempt.payload as any).domainResponse, domainResponse);
  const audits = await db.select().from(dbmod.auditEvents).where(orm.and(orm.eq(dbmod.auditEvents.eventType, "WHOLE_LEARNER_TASK_WITHHELD"), orm.eq(dbmod.auditEvents.resourceId, sessionId)));
  const audit = audits.find((a: any) => a.details?.stepId === step.id && a.details?.attemptKey === key);
  assert.ok(audit, "WHOLE_LEARNER_TASK_WITHHELD audited");
  assert.equal(audit.details.reason, reason);
  assert.equal((attempt.payload as any).wholeLearner.policyVersion, audit.details.policyVersion);
  assert.equal((await db.select().from(dbmod.domainItemResponses).where(orm.eq(dbmod.domainItemResponses.sessionId, sessionId))).length, 0, "no scored response row");
  return audit.details as { reason: string; policyVersion: string; policySource: string };
}

async function consentAll(fam: Family, topics: readonly string[], policyVersion: string, actorRole: "parent" | "learner" = "parent") {
  for (const topic of topics) {
    await seed.recordConsent(ctx, { tenantId: fam.tenantId, learnerId: fam.learnerId, topic, policyVersion, actorRole, actorId: actorRole === "learner" ? fam.learnerUserId : fam.parentUserId });
  }
}

// ---------------------------------------------------------------------------

test("acceptance 5: an unknown jurisdiction serves the placeholder and records the answer neutrally even with an active version and consent; a missing state pack blocks the same way (D4)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const lit = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const checkIn = wholeLearnerStep("HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
  const { sessionId } = await sessionWithSteps(fam, [lit, checkIn]);

  // No settings row at all: nothing on record → withheld.
  let wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit), lit, "no jurisdiction on record");
  assertWithheld(wireStep(wire.steps, checkIn), checkIn, "no jurisdiction on record");

  // An active version and bound consents exist but the jurisdiction is still unknown: withheld.
  const pack = await seed.activateFederalPack(ctx);
  const version = await seed.activateDistrictVersion(ctx, fam.tenantId, { packId: pack.id, topics: seed.topicChoices({ substance_use: true, feelings_checkin: true }, ctx) });
  await consentAll(fam, ["substance_use", "feelings_checkin"], version.id);
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit), lit, "jurisdiction unknown beats an active version");
  assertWithheld(wireStep(wire.steps, checkIn), checkIn, "jurisdiction unknown beats an active version");
  const audit = await answerWithheld(fam, sessionId, lit, "jurisdiction_unknown", LIT_ANSWER);
  assert.equal(audit.policyVersion, version.id, "the audit names the active district version id");
  assert.equal(audit.policySource, "district_policy");

  // A jurisdiction whose state layer has no active pack (US-ZZ: the federal pack is active, the ZZ pack is missing): withheld.
  await seed.setJurisdiction(ctx, fam.tenantId, { country: "US", subdivision: "ZZ" });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, checkIn), checkIn, "state pack not active");
  await answerWithheld(fam, sessionId, checkIn, "pack_not_active", CHECK_ANSWER);

  // Positive control: the national jurisdiction with its active pack → everything above holds → served.
  await seed.setJurisdiction(ctx, fam.tenantId, { country: "US" });
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, lit), lit, "jurisdiction known, pack active, version enables, consent bound");
  assertServed(wireStep(wire.steps, checkIn), checkIn, "crisis protocol on file");
});

test("acceptance 4: an active version with an opt-in topic serves nothing without consent, nothing on a consent bound to an older version, and nothing once the consent is revoked", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { version: v1 } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { substance_use: true } });
  const lit = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const lit2 = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [lit, lit2]);

  // Opt-in with no consent row: withheld at serve and at answer.
  let wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit), lit, "no consent");
  const audit = await answerWithheld(fam, sessionId, lit, "consent_required", LIT_ANSWER);
  assert.equal(audit.policyVersion, v1.id);

  // The parent consents, bound to v1: served.
  const grant = await seed.recordConsent(ctx, { tenantId: fam.tenantId, learnerId: fam.learnerId, topic: "substance_use", policyVersion: v1.id, actorId: fam.parentUserId, createdAt: new Date(Date.now() - 2_000) });
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, lit2), lit2, "consent bound to the active version");

  // The district approves a new version: the v1-bound consent counts for nothing — parents re-consent per version.
  await seed.revokeDistrictVersion(ctx, v1.id);
  const pack = await seed.activateFederalPack(ctx);
  const v2 = await seed.activateDistrictVersion(ctx, fam.tenantId, { packId: pack.id, topics: seed.topicChoices({ substance_use: true }, ctx) });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit2), lit2, "consent bound to an older version");
  const audit2 = await answerWithheld(fam, sessionId, lit2, "consent_required", LIT_ANSWER);
  assert.equal(audit2.policyVersion, v2.id);

  // A grant bound to v2 serves; revoking it withholds at the next request.
  const grant2 = await seed.recordConsent(ctx, { tenantId: fam.tenantId, learnerId: fam.learnerId, topic: "substance_use", policyVersion: v2.id, actorId: fam.parentUserId });
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, lit2), lit2, "consent bound to v2");
  await seed.revokeConsent(ctx, grant2.id);
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit2), lit2, "consent revoked");
  // The old v1 grant, still unrevoked, never resurrects anything.
  assert.ok(grant.id);
});

test("acceptance 6: past the rights-transfer age only the student's own consent row counts; an unknown date of birth serves nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { substance_use: true } });
  const lit = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [lit]);
  await setLearnerFacts(fam, { gradeLevel: "12", dateOfBirth: dobYearsAgo(21) });

  // Only the parent's row: withheld — the rights transferred to the student (US federal floor: 18).
  await consentAll(fam, ["substance_use"], version.id, "parent");
  let wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit), lit, "rights transferred; parent row does not count");
  await answerWithheld(fam, sessionId, lit, "rights_transferred_consent_required", LIT_ANSWER);

  // The student's own row, bound to the version: served.
  await consentAll(fam, ["substance_use"], version.id, "learner");
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, lit), lit, "student's own consent");

  // Unknown date of birth with a transfer age on the floor: never served, whoever consented.
  await setLearnerFacts(fam, { dateOfBirth: null });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, lit), lit, "age unknown");

  // A minor: the parent's row counts, the student's alone would not.
  await setLearnerFacts(fam, { dateOfBirth: dobYearsAgo(12) });
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, lit), lit, "minor with a parent grant");
});

test("grade band: a band the district excluded, a band the legal floor excludes, and an unknown grade all serve the placeholder", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  // substance_use for g68 only; mental_health_literacy for every band (looser than the federal floor g35+ — the floor still binds at serve time).
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { substance_use: { gradeBands: ["g68"] }, mental_health_literacy: { gradeBands: [...seed.ALL_BANDS] } } });
  await consentAll(fam, ["substance_use", "mental_health_literacy"], version.id);
  const substance = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const mental = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("mental_health_literacy"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [substance, mental]);

  // Grade 9 → g912: excluded by the district's choice.
  let wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, substance), substance, "g912 not in the district's bands");
  assertServed(wireStep(wire.steps, mental), mental, "g912 within district and floor bands");
  await answerWithheld(fam, sessionId, substance, "grade_band_excluded", LIT_ANSWER);

  // Grade 7 → g68: within the district's choice.
  await setLearnerFacts(fam, { gradeLevel: "7" });
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, substance), substance, "g68 in the district's bands");

  // Grade 1 → k2: the district says every band, the federal floor says g35+ — the floor wins.
  await setLearnerFacts(fam, { gradeLevel: "1" });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, mental), mental, "k2 outside the legal floor's bands");
  await answerWithheld(fam, sessionId, mental, "grade_band_excluded", LIT_ANSWER);

  // No grade on record: unknown band, never defaulted.
  await setLearnerFacts(fam, { gradeLevel: null });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, substance), substance, "grade unknown");
  assertWithheld(wireStep(wire.steps, mental), mental, "grade unknown");
});

test("crisis protocol: feelings check-ins (HAR-CHECK, VIG-FEEL) and any topic whose floor requires one serve the placeholder until the active version carries a complete protocol", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { feelings_checkin: true, mental_health_literacy: true, substance_use: true }, crisisProtocol: null });
  await consentAll(fam, ["feelings_checkin", "mental_health_literacy", "substance_use"], version.id);
  const harCheck = wholeLearnerStep("HAR-CHECK@v1", CHECK_PAYLOAD, false, "self-awareness");
  const vigFeel = wholeLearnerStep("VIG-FEEL@v1", CHECK_PAYLOAD, false, "self-awareness");
  const mental = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("mental_health_literacy"), true, "nutrition");
  const substance = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [harCheck, vigFeel, mental, substance]);

  let wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, harCheck), harCheck, "no crisis protocol");
  assertWithheld(wireStep(wire.steps, vigFeel), vigFeel, "no crisis protocol");
  assertWithheld(wireStep(wire.steps, mental), mental, "floor requires a crisis protocol");
  assertServed(wireStep(wire.steps, substance), substance, "no protocol needed for substance_use");
  await answerWithheld(fam, sessionId, harCheck, "crisis_protocol_required", CHECK_ANSWER);

  // An incomplete protocol (blank hours) is no protocol.
  await db.update(dbmod.districtWholeLearnerPolicies).set({ crisisProtocol: { ...seed.TEST_CRISIS_PROTOCOL, hours: "  " } }).where(orm.eq(dbmod.districtWholeLearnerPolicies.id, version.id));
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, vigFeel), vigFeel, "incomplete crisis protocol");

  // A complete protocol on the active version: served.
  await db.update(dbmod.districtWholeLearnerPolicies).set({ crisisProtocol: seed.TEST_CRISIS_PROTOCOL }).where(orm.eq(dbmod.districtWholeLearnerPolicies.id, version.id));
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, vigFeel), vigFeel, "crisis protocol on file");
  assert.equal(wireStep(wire.steps, vigFeel).domainTask.payload.allowNote, true);
  assertServed(wireStep(wire.steps, mental), mental, "crisis protocol on file");
});

test("topic mapping: a sensitive VIG-LIT naming no policyTopic is withheld whatever the district enabled; nutrition_general serves under the flag alone, with no district version at all", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: Object.fromEntries(dbmod.WHOLE_LEARNER_SENSITIVE_TOPICS.map((t: string) => [t, true])) });
  await consentAll(fam, dbmod.WHOLE_LEARNER_SENSITIVE_TOPICS, version.id);
  const unknown = wholeLearnerStep("VIG-LIT@v1", sensitiveLit(), true, "nutrition");
  const mislabelled = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("Restricted health topic"), true, "nutrition");
  const named = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("human_growth_puberty"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [unknown, mislabelled, named]);
  const wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, unknown), unknown, "no policyTopic");
  assertWithheld(wireStep(wire.steps, mislabelled), mislabelled, "policyTopic is not a sensitive topic");
  assertServed(wireStep(wire.steps, named), named, "every condition holds for human_growth_puberty");
  const audit = await answerWithheld(fam, sessionId, unknown, "topic_unknown", LIT_ANSWER);
  assert.equal(audit.policyVersion, version.id);

  // nutrition_general on a tenant with nothing on record: the release flag alone, as before.
  const bare = await seedFamily();
  const general = wholeLearnerStep("VIG-LIT@v1", GENERAL_LIT_PAYLOAD, true, "nutrition");
  const sensitive = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const bareSession = await sessionWithSteps(bare, [sensitive, general]);
  const bareWire = await wireLesson(bare, bareSession.sessionId);
  const servedGeneral = wireStep(bareWire.steps, general);
  assert.equal(servedGeneral.kind, "guided");
  assert.equal(servedGeneral.domainTask.payload.topic, GENERAL_LIT_PAYLOAD.topic);
  assert.equal(servedGeneral.domainTask.payload.districtApproved, true, "stamped by the server's decision, never read from content");
  assertWithheld(wireStep(bareWire.steps, sensitive), sensitive, "nothing on record");
  const bareAudit = await answerWithheld(bare, bareSession.sessionId, sensitive, "jurisdiction_unknown", LIT_ANSWER);
  assert.equal(bareAudit.policyVersion, WHOLE_LEARNER_NO_DISTRICT_VERSION);
  assert.equal(bareAudit.policySource, "platform_default");
});

test("IEP/504: an open exclusion of the topic serves the placeholder; clearing it serves again at the next request", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { version } = await seed.seedServableDistrict(ctx, fam.tenantId, { enabled: { personal_safety_abuse_prevention: true, substance_use: true } });
  await consentAll(fam, ["personal_safety_abuse_prevention", "substance_use"], version.id);
  const safety = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("personal_safety_abuse_prevention"), true, "nutrition");
  const substance = wholeLearnerStep("VIG-LIT@v1", sensitiveLit("substance_use"), true, "nutrition");
  const { sessionId } = await sessionWithSteps(fam, [safety, substance]);
  let wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, safety), safety, "no exclusion");

  const exclusion = await seed.excludeTopic(ctx, { tenantId: fam.tenantId, learnerId: fam.learnerId, topic: "personal_safety_abuse_prevention" });
  wire = await wireLesson(fam, sessionId);
  assertWithheld(wireStep(wire.steps, safety), safety, "IEP team excluded the topic");
  assertServed(wireStep(wire.steps, substance), substance, "the exclusion is per topic");
  await answerWithheld(fam, sessionId, safety, "iep_excluded", LIT_ANSWER);

  await seed.clearExclusion(ctx, exclusion.id);
  wire = await wireLesson(fam, sessionId);
  assertServed(wireStep(wire.steps, safety), safety, "exclusion cleared");
});
