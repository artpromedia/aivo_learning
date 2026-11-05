/**
 * SEC-4 — a sensitive whole-learner step (health & SEL) is served only with
 * the learner's per-topic PARENT consent from family-svc, for the topic's
 * current district policy binding. District approval alone is never enough.
 *
 * Pure cases: the shared vocabulary matches the apps' contract; the consent
 * client fails closed (family-svc 503, network error, an answer about
 * another learner); a consent for an older policy version, a refusal or a
 * rights-transferred learner grants nothing.
 *
 * Real-Postgres cases (DB-gated like every learning-svc suite) drive the
 * REAL wire exit (GET session) and the REAL /answer route with the release
 * flag ON and the district's approval written in the governed shape:
 *   - no parent consent → withheld;
 *   - consent bound to an OLD policy version → withheld;
 *   - family-svc unreachable → withheld;
 *   - a valid consent → served;
 *   - consent revoked mid-task → the answer is recorded neutrally with
 *     reasonCode parent_consent_required.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { WHOLE_LEARNER_SENSITIVE_TOPICS, WHOLE_LEARNER_POLICY_CONSENT_MODES, WHOLE_LEARNER_POLICY_GRADE_BANDS, parseWholeLearnerSetting } from "@aivo/db";
import {
  WHOLE_LEARNER_TOPICS,
  WHOLE_LEARNER_CONSENT_MODES,
  WHOLE_LEARNER_GRADE_BANDS,
  stepSchema,
  type Step,
} from "@aivo/lesson-shell";
import {
  WHOLE_LEARNER_WITHHELD_PROMPT,
  consentedTopicsFrom,
  resolveWholeLearnerDistrictPolicy,
  wholeLearnerStepGate,
  type WholeLearnerServePolicy,
} from "../src/services/whole-learner-policy.js";
import { fetchWholeLearnerConsents } from "../src/services/whole-learner-consent-client.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const FLAG = ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel;
const POLICY_V2 = randomUUID();
const POLICY_V1 = randomUUID();

/** The governed value identity-svc writes after a second admin approves. */
function districtPolicy(binding = POLICY_V2) {
  const topic = { enabled: true, gradeBands: ["g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 14, binding };
  return {
    wholeLearnerSensitiveContent: {
      approved: true,
      version: 2,
      policyId: POLICY_V2,
      crisisProtocolOnFile: true,
      decidedAt: new Date().toISOString(),
      topics: { feelings_checkin: topic, mental_health_literacy: topic },
    },
  };
}

// ── family-svc stub (globalThis.fetch) ──────────────────────────────────────

type FamilyMode = "down" | "network_error" | { consents: Array<{ topic: string; granted: boolean; policyVersion: string | null }>; rightsTransferred?: boolean; learnerId?: string };
const familyAnswers = new Map<string, { tenantId: string; mode: FamilyMode }>();
const familyCalls: string[] = [];
const realFetch = globalThis.fetch;

function familyStub(input: any): Response | Promise<Response> {
  const url = String(input?.url ?? input);
  const m = /\/api\/family\/internal\/learners\/([^/]+)\/whole-learner\/consents/.exec(url);
  if (!m) return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  const learnerId = decodeURIComponent(m[1]!);
  familyCalls.push(learnerId);
  const answer = familyAnswers.get(learnerId);
  if (!answer || answer.mode === "down") return new Response(JSON.stringify({ error: "unavailable" }), { status: 503 });
  if (answer.mode === "network_error") return Promise.reject(new TypeError("fetch failed"));
  return new Response(
    JSON.stringify({
      learnerId: answer.mode.learnerId ?? learnerId,
      tenantId: answer.tenantId,
      rightsTransferred: answer.mode.rightsTransferred ?? false,
      consents: answer.mode.consents.map((c) => ({ ...c, decidedAt: new Date().toISOString(), effectiveUntil: null })),
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

// ── Pure cases ──────────────────────────────────────────────────────────────

test("SEC-4: the server vocabulary (@aivo/db) is exactly the apps' contract (@aivo/lesson-shell)", () => {
  assert.deepEqual([...WHOLE_LEARNER_SENSITIVE_TOPICS], [...WHOLE_LEARNER_TOPICS]);
  assert.deepEqual([...WHOLE_LEARNER_POLICY_CONSENT_MODES], [...WHOLE_LEARNER_CONSENT_MODES]);
  assert.deepEqual([...WHOLE_LEARNER_POLICY_GRADE_BANDS], [...WHOLE_LEARNER_GRADE_BANDS]);
});

test("SEC-4: district approval alone never serves a sensitive step; only a consent for the CURRENT binding does", () => {
  const district = resolveWholeLearnerDistrictPolicy(districtPolicy());
  assert.equal(district.sensitiveApproved, true);
  const checkIn = { domainTask: { schema: "HAR-CHECK@v1", payload: {} } };
  const policy = (consentedTopics: Set<any>): WholeLearnerServePolicy => ({
    ...district,
    releaseEnabled: true,
    gradeBand: "g912",
    consentedTopics,
    consentSource: "family_svc",
  });
  assert.deepEqual(wholeLearnerStepGate(checkIn, policy(new Set())), { reason: "parent_consent_required" });
  assert.equal(wholeLearnerStepGate(checkIn, policy(new Set(["feelings_checkin"]))), null);
  // Another grade band: not offered, whatever the consent says.
  assert.deepEqual(wholeLearnerStepGate(checkIn, { ...policy(new Set(["feelings_checkin"])), gradeBand: "g35" }), { reason: "district_approval_required" });
  // A sensitive card with no consent topic can never be consented to.
  assert.deepEqual(
    wholeLearnerStepGate({ domainTask: { schema: "VIG-LIT@v1", payload: { sensitivity: "sensitive" } } }, policy(new Set(WHOLE_LEARNER_SENSITIVE_TOPICS))),
    { reason: "district_approval_required" },
  );

  const setting = parseWholeLearnerSetting(districtPolicy());
  const facts = (consents: any[], rightsTransferred = false) => ({ ok: true as const, facts: { rightsTransferred, consents } });
  assert.deepEqual([...consentedTopicsFrom(facts([{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2, effectiveUntil: null }]), setting)], ["feelings_checkin"]);
  assert.equal(consentedTopicsFrom(facts([{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1, effectiveUntil: null }]), setting).size, 0, "an older policy version's consent does not count");
  assert.equal(consentedTopicsFrom(facts([{ topic: "feelings_checkin", granted: false, policyVersion: POLICY_V2, effectiveUntil: null }]), setting).size, 0, "a refusal is not a grant");
  assert.equal(consentedTopicsFrom(facts([{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2, effectiveUntil: "2001-01-01T00:00:00.000Z" }]), setting).size, 0, "expired");
  assert.equal(consentedTopicsFrom(facts([{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2, effectiveUntil: null }], true), setting).size, 0, "rights transferred");
  assert.equal(consentedTopicsFrom({ ok: false, reason: "http_503" }, setting).size, 0, "family-svc down");
});

test("SEC-4: the consent client fails closed — 503, network error, or an answer about another learner", async () => {
  const tenantId = randomUUID();
  const learnerId = randomUUID();
  globalThis.fetch = familyStub as typeof fetch;
  try {
    familyAnswers.set(learnerId, { tenantId, mode: "down" });
    assert.equal((await fetchWholeLearnerConsents(tenantId, learnerId)).ok, false);
    familyAnswers.set(learnerId, { tenantId, mode: "network_error" });
    assert.equal((await fetchWholeLearnerConsents(tenantId, learnerId)).ok, false);
    familyAnswers.set(learnerId, { tenantId, mode: { learnerId: randomUUID(), consents: [{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2 }] } });
    assert.equal((await fetchWholeLearnerConsents(tenantId, learnerId)).ok, false);
    familyAnswers.set(learnerId, { tenantId, mode: { consents: [{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2 }] } });
    const ok = await fetchWholeLearnerConsents(tenantId, learnerId);
    assert.equal(ok.ok, true);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// ── Route cases (real Postgres) ─────────────────────────────────────────────

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
let flagWas: string | undefined;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  flagWas = process.env[FLAG];
});

after(async () => {
  globalThis.fetch = realFetch;
  if (flagWas === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flagWas;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; token: string; learnerToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, districtSettings } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `sec4-wl-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `sec4-wl-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `sec4-wl-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "9" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "9" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  await db.insert(districtSettings).values({ tenantId: t.id, featureOverrides: districtPolicy() } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

const CHECK_PAYLOAD = { scale: "words", options: [{ id: "calm", label: "Calm" }, { id: "curious", label: "Curious" }], allowNote: false };
const CHECK_PROMPT = "Synthetic check-in — how are you feeling about the topic?";

function checkInStep(): Step {
  return stepSchema.parse({
    id: `sec4-check-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: CHECK_PROMPT,
    hints: [],
    purpose: "practice",
    constructId: "self-awareness",
    objectiveRole: "target",
    domainTask: { schema: "HAR-CHECK@v1", construct: "self-awareness", scored: false, payload: CHECK_PAYLOAD },
  });
}

async function sessionWithSteps(fam: Family, steps: Step[]) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  data.lessonShell.state.stepIndex = 1;
  data.lessonShell.lesson.steps.splice(1, 0, ...steps);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return { sessionId };
}

async function servedCheckIn(fam: Family, sessionId: string, step: Step) {
  const read = await call(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(read.status, 200, read.text);
  const wire = (read.body.lesson.steps as any[]).find((s) => s.id === step.id);
  assert.ok(wire, "the step keeps its position");
  return { wire, text: read.text };
}

function assertWithheld(wire: any, text: string) {
  assert.equal(wire.kind, "teach");
  assert.equal(wire.prompt, WHOLE_LEARNER_WITHHELD_PROMPT);
  assert.equal(wire.placeholderCode, "whole_learner.unavailable");
  assert.equal(wire.domainTask, undefined, "no P8 payload on the wire");
  assert.equal(text.includes(CHECK_PROMPT), false);
}

test("SEC-4: with district approval and the release flag ON, a check-in is withheld without parent consent, with a consent for an old policy version, and while family-svc is down — and served with a current consent", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  globalThis.fetch = familyStub as typeof fetch;
  try {
    const fam = await seedFamily();
    const step = checkInStep();
    const { sessionId } = await sessionWithSteps(fam, [step]);

    // 1. No consent on file (family-svc answers, nothing granted).
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: { consents: [] } });
    let served = await servedCheckIn(fam, sessionId, step);
    assertWithheld(served.wire, served.text);
    assert.ok(familyCalls.includes(fam.learnerId), "the gate asked family-svc");

    // 2. A consent bound to an OLDER district policy version does not count.
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: { consents: [{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1 }] } });
    served = await servedCheckIn(fam, sessionId, step);
    assertWithheld(served.wire, served.text);

    // 3. family-svc unreachable (503, then a network error) → withheld.
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: "down" });
    served = await servedCheckIn(fam, sessionId, step);
    assertWithheld(served.wire, served.text);
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: "network_error" });
    served = await servedCheckIn(fam, sessionId, step);
    assertWithheld(served.wire, served.text);

    // 4. A consent for the current binding → served.
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: { consents: [{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2 }] } });
    served = await servedCheckIn(fam, sessionId, step);
    assert.equal(served.wire.domainTask?.schema, "HAR-CHECK@v1");
    assert.equal(served.wire.prompt, CHECK_PROMPT);
  } finally {
    delete process.env[FLAG];
    globalThis.fetch = realFetch;
  }
});

test("SEC-4: consent withdrawn mid-task → the answer is recorded neutrally (parent_consent_required), never scored", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  globalThis.fetch = familyStub as typeof fetch;
  try {
    const fam = await seedFamily();
    const step = checkInStep();
    const { sessionId } = await sessionWithSteps(fam, [step]);
    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: { consents: [{ topic: "feelings_checkin", granted: true, policyVersion: POLICY_V2 }] } });
    assert.equal((await servedCheckIn(fam, sessionId, step)).wire.domainTask?.schema, "HAR-CHECK@v1", "served while consented");

    familyAnswers.set(fam.learnerId, { tenantId: fam.tenantId, mode: { consents: [{ topic: "feelings_checkin", granted: false, policyVersion: POLICY_V2 }] } });
    const key = `sec4-${randomUUID()}`;
    const ans = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response: {}, hintsUsed: 0, clientEventId: key,
      domainResponse: { schema: "HAR-CHECK@v1", value: { optionId: "calm" } },
    });
    assert.equal(ans.status, 200, ans.text);
    assert.equal(ans.body.result, "recorded");
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.validity, "unscored");
    assert.equal(ans.body.reasonCode, "parent_consent_required");
    assert.equal(ans.body.countsTowardMastery, false);
    const audits = await db
      .select()
      .from(dbmod.auditEvents)
      .where(orm.and(orm.eq(dbmod.auditEvents.eventType, "WHOLE_LEARNER_TASK_WITHHELD"), orm.eq(dbmod.auditEvents.resourceId, sessionId)));
    assert.equal(audits.length, 1);
    assert.equal((audits[0].details as any).reason, "parent_consent_required");
  } finally {
    delete process.env[FLAG];
    globalThis.fetch = realFetch;
  }
});
