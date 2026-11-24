/**
 * BH-11 — banked domain scoring through the REAL `/answer` route
 * (real Postgres). DB-gated like every learning-svc suite (skips without
 * DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * The answer body carries `domainResponse: { schema, value }`. The banked
 * scorer registry reads the bare VALUE (CHR-SEQ reads `value.order`), so the
 * route must hand the scorer the envelope's value — and only after the
 * envelope's declared schema matches the step's and the item's schema. A
 * mismatched envelope is never scored and never credited.
 *
 * Fixture: an APPROVED CHR-SEQ@v1 item under a run-unique key (a test
 * fixture of the scoring path, not a review claim; retired afterwards),
 * referenced by a domain-task step injected as the session's current step.
 *
 * C6 (second half of the file): CAD-NOTE / CAD-BEAT / SAGE-COMP / ECHO-COMM /
 * HAR-ID responses are read against the served item before scoring. The
 * cases use approved copies of the STARTER items and the historical web,
 * native and canonical response shapes: correct, incorrect, incomplete,
 * malformed, uncalibrated, optional disclosure and replay — with CHR-SEQ
 * and adult review as untouched controls.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { BANKED_DOMAIN_RESPONSE_VERSION, BANKED_RESPONSE_MAX_REPAIRS, stepSchema, type Step } from "@aivo/lesson-shell";
import { SCORER_VERSION } from "../src/services/domain-scorers.js";
import { BANKED_RESPONSE_INTERPRETATION_VERSION } from "../src/services/banked-domain-response.js";
import { validateWholeLearnerApproveBody } from "../src/services/whole-learner-approval.js";
import { invalidateLearningTenantFlags } from "../src/lib/tenant-flags.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { SEED_ITEMS } from "../../../packages/db/src/seed-domain-items.js";
import { bankedResponseFixture } from "../../../packages/lesson-shell/tests/fixtures/banked-domain-responses.js";

/** HAR-ID is a Harmony (health/SEL) schema: served and scored only under this release flag. */
const WHOLE_LEARNER_FLAG = ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel;

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;
const RUN = `bh11${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];

const EVENTS = ["evt.harvest", "evt.planting", "evt.watering"];
const KEYED_ORDER = ["evt.planting", "evt.watering", "evt.harvest"];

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
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  if (insertedItemIds.length) {
    await db
      .update(dbmod.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(orm.inArray(dbmod.domainItems.id, insertedItemIds));
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; token: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `bh11-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh11-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh11-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "4" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "4" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

/** An APPROVED, auto-scored CHR-SEQ@v1 item under a run-unique key. */
async function approvedChrSeqItem() {
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: `test.bh11.${RUN}.chr-seq.${Math.random().toString(16).slice(2, 6)}`,
      version: 1,
      schema: "CHR-SEQ@v1",
      construct: "sequencing-events",
      payload: { events: EVENTS },
      answerKey: { order: KEYED_ORDER },
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:bh11",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

/** Prepare a real lesson session, then make a banked CHR-SEQ step current. */
async function sessionWithBankedStep(fam: Family, item: { itemKey: string; version: number }) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  return { sessionId, step: await injectBankedStep(sessionId, item) };
}

/** Make a fresh banked CHR-SEQ step (new id) the session's current step. */
async function injectBankedStep(sessionId: string, item: { itemKey: string; version: number }): Promise<Step> {
  const step: Step = stepSchema.parse({
    id: `bh11-chr-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "order",
    title: "Put it in order",
    prompt: "Put the farming steps in order.",
    items: EVENTS.map((t) => ({ t })),
    answer: KEYED_ORDER.map((e) => EVENTS.indexOf(e)),
    hints: ["What has to happen first?"],
    masteryDelta: 8,
    purpose: "practice",
    constructId: "sequencing-events",
    objectiveRole: "target",
    domainTask: {
      schema: "CHR-SEQ@v1",
      construct: "sequencing-events",
      scored: true,
      payload: { events: EVENTS },
      itemRef: { itemKey: item.itemKey, version: item.version },
    },
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return step;
}

const answer = (fam: Family, sessionId: string, step: Step, domainResponse: { schema: string; value: unknown }, clientEventId = `bh11-${randomUUID()}`) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    clientEventId,
    domainResponse,
  });

async function responseRows(sessionId: string, stepId: string) {
  return db
    .select()
    .from(dbmod.domainItemResponses)
    .where(orm.and(orm.eq(dbmod.domainItemResponses.sessionId, sessionId), orm.eq(dbmod.domainItemResponses.stepId, stepId)));
}

test("banked CHR-SEQ via /answer: the keyed order is correct, earns mastery, persists a correct row; replay is idempotent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);
  const envelope = { schema: step.domainTask!.schema, value: { order: KEYED_ORDER } };
  const key = `bh11-${randomUUID()}`;

  const ans = await answer(fam, sessionId, step, envelope, key);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "correct", JSON.stringify(ans.body));
  assert.ok(ans.body.masteryDelta > 0, `expected a positive mastery delta, got ${ans.body.masteryDelta}`);
  assert.equal(ans.body.validity, "valid");
  assert.equal(ans.body.countsTowardMastery, true);
  // C6 control: a family outside the compatibility boundary carries no reading.
  assert.equal(ans.body.bankedResponse, undefined);

  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "correct");
  assert.equal(rows[0].itemId, item.id);
  assert.equal(rows[0].scorerVersion, SCORER_VERSION);
  // The full submitted envelope is kept for audit.
  assert.deepEqual(rows[0].response, envelope);

  // Replay under the same attempt key: same verdict, no second row, no double credit.
  const replay = await answer(fam, sessionId, step, envelope, key);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.masteryDelta, ans.body.masteryDelta);
  assert.equal(replay.body.replayed, true);
  assert.equal((await responseRows(sessionId, step.id)).length, 1);
});

test("banked CHR-SEQ via /answer: a wrong order is incorrect, never credited", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);

  const ans = await answer(fam, sessionId, step, { schema: step.domainTask!.schema, value: { order: [...KEYED_ORDER].reverse() } });
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "incorrect", JSON.stringify(ans.body));
  assert.equal(ans.body.masteryDelta, 0);
  assert.equal(ans.body.validity, "valid");

  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "incorrect");
});

test("banked CHR-SEQ via /answer: a schema-mismatched envelope is never scored or credited, even with the keyed value", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);

  // The keyed order, declared under another schema (and an unversioned
  // spelling of the right one): neither may be read as a CHR-SEQ answer.
  for (const [i, schema] of ["ATL-MAP@v1", "CHR-SEQ"].entries()) {
    const current = i === 0 ? step : await injectBankedStep(sessionId, item);
    const envelope = { schema, value: { order: KEYED_ORDER } };
    const ans = await answer(fam, sessionId, current, envelope);
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.notEqual(ans.body.result, "correct", `${schema}: ${JSON.stringify(ans.body)}`);
    assert.notEqual(ans.body.result, "incorrect", `${schema}: ${JSON.stringify(ans.body)}`);
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.countsTowardMastery, false);
    assert.equal(ans.body.reasonCode, "malformed");
    const rows = await responseRows(sessionId, current.id);
    assert.equal(rows.length, 1, schema);
    assert.equal(rows[0].result, "malformed", schema);
    assert.deepEqual(rows[0].response, envelope);
  }

  // The mismatch never touches the item's calibration stats.
  const stats = await db.select().from(dbmod.domainItemStats).where(orm.eq(dbmod.domainItemStats.itemId, item.id));
  assert.equal(stats.length, 0);
});

// ---------------------------------------------------------------------------
// C6 — banked-domain response compatibility at the scoring boundary.
//
// Every case goes through the real `/answer` handler against an APPROVED copy
// of a STARTER bank item (packages/db seed-domain-items.ts: same schema,
// version, construct, payload and key, under a run-unique key and retired
// afterwards), with the response shapes the web and native surfaces send
// today and the canonical `banked-domain-response@v1` shapes
// (packages/lesson-shell/tests/fixtures/banked-domain-responses.ts).
// ---------------------------------------------------------------------------

type StarterItem = { id: string; itemKey: string; version: number; schema: string; construct: string; payload: Record<string, unknown> };

/** An approved copy of a starter item. `bindApproval` writes the digest-bound approval the admin approve route writes. */
async function starterItem(seedKey: string, over: Record<string, unknown> = {}, opts: { bindApproval?: boolean } = {}): Promise<StarterItem> {
  const seed = SEED_ITEMS.find((s) => s.itemKey === seedKey);
  assert.ok(seed, `no starter item ${seedKey}`);
  const values: Record<string, unknown> = {
    itemKey: `test.c6.${RUN}.${seedKey}.${Math.random().toString(16).slice(2, 6)}`,
    version: seed.version,
    schema: seed.schema,
    construct: seed.construct,
    payload: seed.payload,
    answerKey: seed.answerKey ?? null,
    scoringMode: seed.scoringMode,
    rubric: (seed as { rubric?: unknown }).rubric ?? null,
    status: "approved",
    authoredBy: "test:c6",
    reviewedBy: "test-reviewer",
    approvedAt: new Date(),
    ...over,
  };
  if (opts.bindApproval) {
    const bound = validateWholeLearnerApproveBody({}, values as never, "test-reviewer");
    assert.equal(bound.ok, true, JSON.stringify(bound));
    if (bound.ok) values.rubric = bound.updatedRubric;
  }
  const [row] = await db.insert(dbmod.domainItems).values(values).returning();
  insertedItemIds.push(row.id);
  return row;
}

/**
 * CR-A: the note starter has no playable stimulus, and an answer to a note
 * item that has nothing to hear is no longer scored. The C6 cases below are
 * about how a note RESPONSE is read, so they run on a copy of the starter
 * that carries an authored stimulus (a reserved-domain test URL; no audio
 * asset exists or is added). The stimulus-less starter itself is covered in
 * cra-frontend-contract-routes.test.ts.
 */
async function playableNoteStarter(): Promise<StarterItem> {
  const seed = SEED_ITEMS.find((s) => s.itemKey === "seed.cad-note.id-001")!;
  return starterItem("seed.cad-note.id-001", {
    payload: { ...(seed.payload as Record<string, unknown>), stimulus: { kind: "audio", url: "https://media.example.test/stimuli/7f3a9c21.mp3" } },
  });
}

function starterStep(item: StarterItem): Step {
  return stepSchema.parse({
    id: `c6-${item.schema.split("@")[0]!.toLowerCase()}-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: String(item.payload.prompt ?? "Starter item"),
    hints: ["Look at it once more."],
    masteryDelta: 8,
    purpose: "practice",
    constructId: item.construct,
    objectiveRole: "target",
    domainTask: {
      schema: item.schema,
      construct: item.construct,
      scored: true,
      payload: item.payload,
      itemRef: { itemKey: item.itemKey, version: item.version },
    },
  });
}

/** A real session whose remaining steps are exactly `steps` (the first one current). */
async function sessionWithStarterSteps(fam: Family, steps: Step[]) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, shell.lesson.steps.length, ...steps);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return sessionId;
}

async function shellState(sessionId: string) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.state as {
    stepIndex: number; stars: number; masteryEst: number; attempts: number; hintsUsed: number;
    applied: Record<string, string>; outcomes: Array<{ stepId: string; result: string; masteryDelta: number; starsDelta: number }>;
  };
}

const send = (fam: Family, sessionId: string, step: Step, value: unknown, extra: Record<string, unknown> = {}) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    clientEventId: `c6-${randomUUID()}`,
    domainResponse: { schema: step.domainTask!.schema, value },
    ...extra,
  });

async function itemStats(itemId: string) {
  const [row] = await db.select().from(dbmod.domainItemStats).where(orm.eq(dbmod.domainItemStats.itemId, itemId));
  return row ? { attempts: row.attempts as number, correct: row.correct as number } : null;
}

async function verdictEventTypes(sessionId: string, stepId: string): Promise<string[]> {
  const rows = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
  return rows.filter((r: any) => r.stepId === stepId && String(r.clientEventId ?? "").endsWith(":verdict")).map((r: any) => r.eventType as string);
}

test("C6 reading (SAGE-COMP starter) via /answer: the seeded answer is correct from historical web (q0), native (0) and canonical; 'On a leaf' is not; replay is verbatim", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await starterItem("seed.sage-comp.choice-001");
  const steps = [starterStep(item), starterStep(item), starterStep(item), starterStep(item)];
  const sessionId = await sessionWithStarterSteps(fam, steps);
  const before = await shellState(sessionId);

  const cases: Array<{ fixture: string; contract: string; adaptations: string[]; inputMode: string }> = [
    { fixture: "sage.web.q0.correct", contract: "legacy", adaptations: ["sage_q_index_alias"], inputMode: "tap" },
    { fixture: "sage.native.index.correct", contract: "legacy", adaptations: ["sage_empty_text_field_ignored"], inputMode: "switch" },
    { fixture: "sage.canonical.correct", contract: BANKED_DOMAIN_RESPONSE_VERSION, adaptations: [], inputMode: "tap" },
  ];
  let webKey = "";
  let webAnswer: any = null;
  for (const [i, c] of cases.entries()) {
    const step = steps[i]!;
    const value = bankedResponseFixture(c.fixture).value;
    const clientEventId = `c6-${randomUUID()}`;
    const ans = await send(fam, sessionId, step, value, { clientEventId, inputMode: c.inputMode });
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "correct", `${c.fixture}: ${JSON.stringify(ans.body)}`);
    assert.equal(ans.body.masteryDelta, 8, c.fixture);
    assert.equal(ans.body.starsDelta, 1, c.fixture);
    assert.equal(ans.body.advance, true, c.fixture);
    assert.equal(ans.body.validity, "valid", c.fixture);
    assert.equal(ans.body.reasonCode, null, c.fixture);
    assert.equal(ans.body.countsTowardMastery, true, c.fixture);
    assert.deepEqual(ans.body.bankedResponse, {
      schema: "SAGE-COMP@v1",
      contract: c.contract,
      kind: "question_choices",
      status: "scored",
      disposition: "scored",
      reasonCode: null,
      observedConstruct: "reading-comprehension",
      inputMode: c.inputMode,
      adaptations: c.adaptations,
    }, c.fixture);
    const rows = await responseRows(sessionId, step.id);
    assert.equal(rows.length, 1, c.fixture);
    assert.equal(rows[0].result, "correct", c.fixture);
    assert.equal(rows[0].itemId, item.id);
    assert.equal(rows[0].itemVersion, 1);
    // Original payload and provenance: the envelope as sent, plus how it was read.
    assert.deepEqual(rows[0].response, { schema: "SAGE-COMP@v1", value }, c.fixture);
    assert.equal(rows[0].evidence.kind, "banked_response_interpretation", c.fixture);
    assert.equal(rows[0].evidence.interpretationVersion, BANKED_RESPONSE_INTERPRETATION_VERSION);
    assert.equal(rows[0].evidence.contract, c.contract, c.fixture);
    if (i === 0) { webKey = clientEventId; webAnswer = ans.body; }
  }

  const wrongStep = steps[3]!;
  const wrong = await send(fam, sessionId, wrongStep, bankedResponseFixture("sage.web.q0.incorrect").value);
  assert.equal(wrong.status, 200, JSON.stringify(wrong.body));
  assert.equal(wrong.body.result, "incorrect", JSON.stringify(wrong.body));
  assert.equal(wrong.body.masteryDelta, 0);
  assert.equal(wrong.body.starsDelta, 0);
  assert.equal(wrong.body.validity, "valid");
  assert.equal(wrong.body.bankedResponse.status, "scored");
  assert.equal((await responseRows(sessionId, wrongStep.id))[0].result, "incorrect");

  // Item / stars / mastery records.
  assert.deepEqual(await itemStats(item.id), { attempts: 4, correct: 3 });
  const after = await shellState(sessionId);
  assert.equal(after.stars, before.stars + 3);
  assert.ok(after.masteryEst > before.masteryEst, `mastery rose (${before.masteryEst} → ${after.masteryEst})`);
  assert.deepEqual(after.outcomes.slice(-4).map((o) => o.result), ["correct", "correct", "correct", "incorrect"]);

  // Replay of the historical web attempt: the stored verdict, receipt and reading — no new row, no new credit.
  const replay = await send(fam, sessionId, steps[0]!, bankedResponseFixture("sage.web.q0.correct").value, { clientEventId: webKey });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.masteryDelta, webAnswer.masteryDelta);
  assert.equal(replay.body.receipt.receiptId, webAnswer.receipt.receiptId);
  assert.deepEqual(replay.body.bankedResponse, webAnswer.bankedResponse);
  assert.equal((await responseRows(sessionId, steps[0]!.id)).length, 1);
  assert.deepEqual(await itemStats(item.id), { attempts: 4, correct: 3 });
  assert.equal((await shellState(sessionId)).stars, after.stars);
});

test("C6 via /answer: a receipt committed before the boundary replays its stored verdict — the seeded web answer once judged incorrect is not re-scored", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await starterItem("seed.sage-comp.choice-001");
  const step = starterStep(item);
  const sessionId = await sessionWithStarterSteps(fam, [step, starterStep(item)]);
  const key = `c6-old-${randomUUID()}`;
  const seededEnvelope = { schema: "SAGE-COMP@v1", value: bankedResponseFixture("sage.web.q0.correct").value };

  // Commit a real incorrect attempt, then give its rows the shape the
  // pre-C6 server stored for the SEEDED answer sent by the web surface
  // (raw `q0` read against key "0" → incorrect): that envelope on the attempt
  // and response rows, no interpretation, no `bankedResponse` on the verdict.
  const original = await send(fam, sessionId, step, bankedResponseFixture("sage.web.q0.incorrect").value, { clientEventId: key });
  assert.equal(original.body.result, "incorrect", JSON.stringify(original.body));
  const [responseRow] = await responseRows(sessionId, step.id);
  await db.update(dbmod.domainItemResponses).set({ response: seededEnvelope, evidence: null }).where(orm.eq(dbmod.domainItemResponses.id, responseRow.id));
  const events = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
  const attemptEvent = events.find((e: any) => e.clientEventId === key);
  const verdictEvent = events.find((e: any) => e.clientEventId === `${key}:verdict`);
  assert.ok(attemptEvent && verdictEvent);
  await db.update(dbmod.lessonShellEvents).set({ payload: { ...attemptEvent.payload, domainResponse: seededEnvelope } }).where(orm.eq(dbmod.lessonShellEvents.id, attemptEvent.id));
  const { bankedResponse: _added, ...historicalVerdict } = verdictEvent.payload.verdict;
  await db.update(dbmod.lessonShellEvents).set({ payload: { ...verdictEvent.payload, verdict: historicalVerdict } }).where(orm.eq(dbmod.lessonShellEvents.id, verdictEvent.id));
  const before = await shellState(sessionId);

  // The same client resends the seeded answer under the same attempt key.
  const replay = await send(fam, sessionId, step, seededEnvelope.value, { clientEventId: key });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "incorrect", "the committed verdict stands; nothing is re-read");
  assert.equal(replay.body.masteryDelta, 0);
  assert.equal(replay.body.starsDelta, 0);
  assert.equal(replay.body.validity, "valid");
  assert.equal(replay.body.bankedResponse, undefined);
  assert.equal(replay.body.receipt.receiptId, original.body.receipt.receiptId);

  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "incorrect");
  assert.equal(rows[0].evidence, null);
  assert.deepEqual(rows[0].response, seededEnvelope);
  assert.deepEqual(await itemStats(item.id), { attempts: 1, correct: 0 });
  const after = await shellState(sessionId);
  assert.equal(after.stars, before.stars);
  assert.equal(after.masteryEst, before.masteryEst);
  assert.equal(after.stepIndex, before.stepIndex);
  assert.equal(after.outcomes.length, before.outcomes.length);
  assert.deepEqual(await verdictEventTypes(sessionId, step.id), ["answer_incorrect"]);
});

test("C6 via /answer: incomplete and ambiguous work is never marked wrong and never advances silently — the step stays for a repair, then scores", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const reading = await starterItem("seed.sage-comp.choice-001");
  const note = await playableNoteStarter();
  const readingStep = starterStep(reading);
  const noteStep = starterStep(note);
  const sessionId = await sessionWithStarterSteps(fam, [readingStep, noteStep]);
  const before = await shellState(sessionId);

  // Reading: sent with no answer picked (historical web shape).
  const emptyKey = `c6-${randomUUID()}`;
  const empty = await send(fam, sessionId, readingStep, bankedResponseFixture("sage.web.unanswered").value, { clientEventId: emptyKey });
  assert.equal(empty.status, 200, JSON.stringify(empty.body));
  assert.equal(empty.body.result, "recorded", JSON.stringify(empty.body));
  assert.equal(empty.body.advance, false);
  assert.equal(empty.body.nextStepIndex, before.stepIndex);
  assert.equal(empty.body.masteryDelta, 0);
  assert.equal(empty.body.starsDelta, 0);
  assert.equal(empty.body.revealHint, null, "nothing was judged, so no hint is charged");
  assert.equal(empty.body.validity, "unscored");
  assert.equal(empty.body.reasonCode, "unanswered_questions");
  assert.equal(empty.body.countsTowardMastery, false);
  assert.ok(empty.body.feedback.length > 0);
  assert.deepEqual(empty.body.bankedResponse, {
    schema: "SAGE-COMP@v1",
    contract: "legacy",
    kind: "question_choices",
    status: "incomplete",
    disposition: "repair",
    reasonCode: "unanswered_questions",
    observedConstruct: "none",
    inputMode: "tap",
    adaptations: [],
    repair: { action: "answer_every_question", targets: ["0"], attemptsRemaining: 1 },
  });
  // The shell state did not move: same step, no attempt, no hint, no outcome.
  const held = await shellState(sessionId);
  assert.equal(held.stepIndex, before.stepIndex);
  assert.equal(held.stars, before.stars);
  assert.equal(held.masteryEst, before.masteryEst);
  assert.equal(held.attempts, before.attempts);
  assert.equal(held.hintsUsed, before.hintsUsed);
  assert.equal(held.outcomes.length, before.outcomes.length);
  assert.equal(held.applied[readingStep.id], undefined);
  let rows = await responseRows(sessionId, readingStep.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "inconclusive");
  assert.deepEqual(rows[0].response, { schema: "SAGE-COMP@v1", value: bankedResponseFixture("sage.web.unanswered").value });
  assert.equal(await itemStats(reading.id), null);

  // Replay of the repair request: verbatim, still not advanced, no second row.
  const emptyReplay = await send(fam, sessionId, readingStep, bankedResponseFixture("sage.web.unanswered").value, { clientEventId: emptyKey });
  assert.equal(emptyReplay.status, 200, JSON.stringify(emptyReplay.body));
  assert.equal(emptyReplay.body.replayed, true);
  assert.equal(emptyReplay.body.advance, false);
  assert.equal(emptyReplay.body.nextStepIndex, before.stepIndex);
  assert.equal(emptyReplay.body.reasonCode, "unanswered_questions");
  assert.deepEqual(emptyReplay.body.bankedResponse, empty.body.bankedResponse);
  assert.equal(emptyReplay.body.receipt.receiptId, empty.body.receipt.receiptId);
  assert.equal((await responseRows(sessionId, readingStep.id)).length, 1);

  // The repaired answer earns the credit a first-try answer earns.
  const fixed = await send(fam, sessionId, readingStep, bankedResponseFixture("sage.web.q0.correct").value);
  assert.equal(fixed.body.result, "correct", JSON.stringify(fixed.body));
  assert.equal(fixed.body.masteryDelta, 8);
  assert.equal(fixed.body.advance, true);
  rows = await responseRows(sessionId, readingStep.id);
  assert.deepEqual(rows.map((r: any) => r.result).sort(), ["correct", "inconclusive"]);
  assert.deepEqual(await itemStats(reading.id), { attempts: 1, correct: 1 });

  // Note: two notes picked for a one-note question is ambiguous, not wrong.
  const two = await send(fam, sessionId, noteStep, bankedResponseFixture("note.historical.two-notes").value);
  assert.equal(two.body.result, "recorded", JSON.stringify(two.body));
  assert.equal(two.body.advance, false);
  assert.equal(two.body.reasonCode, "ambiguous_selection");
  assert.equal(two.body.bankedResponse.status, "malformed");
  assert.deepEqual(two.body.bankedResponse.repair, { action: "select_one_note", attemptsRemaining: 1 });
  assert.equal(await itemStats(note.id), null);
  // A single wrong note IS an answer, and it is incorrect.
  const one = await send(fam, sessionId, noteStep, bankedResponseFixture("note.historical.single.incorrect").value);
  assert.equal(one.body.result, "incorrect", JSON.stringify(one.body));
  assert.equal(one.body.validity, "valid");
  assert.equal(one.body.bankedResponse.status, "scored");
  assert.deepEqual(one.body.bankedResponse.adaptations, ["cad_note_single_notes_array"]);
  assert.deepEqual(await itemStats(note.id), { attempts: 1, correct: 0 });

  // Receipts: repair requests are `response_recorded`, never an incorrect verdict.
  assert.deepEqual((await verdictEventTypes(sessionId, readingStep.id)).sort(), ["answer_correct", "response_recorded"]);
  assert.deepEqual((await verdictEventTypes(sessionId, noteStep.id)).sort(), ["answer_incorrect", "response_recorded"]);
});

test("C6 via /answer: a client that cannot repair is never held — after the bounded requests the step closes unscored, saying so", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await starterItem("seed.echo-comm.comp-001");
  const step = starterStep(item);
  const next = starterStep(item);
  const sessionId = await sessionWithStarterSteps(fam, [step, next]);
  const before = await shellState(sessionId);
  const stuck = bankedResponseFixture("echo.historical.message.two-symbols").value;

  for (let n = 1; n <= BANKED_RESPONSE_MAX_REPAIRS; n++) {
    const ans = await send(fam, sessionId, step, stuck, { inputMode: "aac" });
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.advance, false, `request ${n}`);
    assert.equal(ans.body.reasonCode, "choice_unresolved");
    assert.deepEqual(ans.body.bankedResponse.repair, { action: "select_one_choice", attemptsRemaining: BANKED_RESPONSE_MAX_REPAIRS - n });
  }
  const closed = await send(fam, sessionId, step, stuck, { inputMode: "aac" });
  assert.equal(closed.status, 200, JSON.stringify(closed.body));
  assert.equal(closed.body.result, "recorded", JSON.stringify(closed.body));
  assert.equal(closed.body.advance, true);
  assert.equal(closed.body.masteryDelta, 0);
  assert.equal(closed.body.starsDelta, 0);
  assert.equal(closed.body.validity, "unscored");
  assert.equal(closed.body.reasonCode, "repair_attempts_exhausted");
  assert.equal(closed.body.countsTowardMastery, false);
  assert.equal(closed.body.bankedResponse.status, "malformed");
  assert.equal(closed.body.bankedResponse.disposition, "unscored");
  assert.equal(closed.body.bankedResponse.inputMode, "aac");
  assert.equal(closed.body.bankedResponse.repair, undefined);

  const after = await shellState(sessionId);
  assert.equal(after.stepIndex, before.stepIndex + 1);
  assert.equal(after.stars, before.stars);
  assert.equal(after.masteryEst, before.masteryEst);
  assert.equal(after.outcomes.at(-1)!.result, "recorded");
  assert.equal(await itemStats(item.id), null);
  assert.deepEqual((await responseRows(sessionId, step.id)).map((r: any) => r.result), ["malformed", "malformed", "malformed"]);
  assert.deepEqual([...new Set(await verdictEventTypes(sessionId, step.id))], ["response_recorded"]);
});

test("C6 rhythm (CAD-BEAT starter) via /answer: historical taps without calibration are unscored (calibration_missing), never poor rhythm; calibrated taps are judged", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await starterItem("seed.cad-beat.tap-001");
  const steps = [starterStep(item), starterStep(item), starterStep(item), starterStep(item)];
  const sessionId = await sessionWithStarterSteps(fam, steps);
  const before = await shellState(sessionId);

  for (const [i, fixture] of ["beat.historical.taps-only", "beat.canonical.no-calibration"].entries()) {
    const ans = await send(fam, sessionId, steps[i]!, bankedResponseFixture(fixture).value);
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "recorded", `${fixture}: ${JSON.stringify(ans.body)}`);
    assert.notEqual(ans.body.result, "incorrect");
    assert.equal(ans.body.advance, true, fixture);
    assert.equal(ans.body.masteryDelta, 0, fixture);
    assert.equal(ans.body.starsDelta, 0, fixture);
    assert.equal(ans.body.validity, "unscored", fixture);
    assert.equal(ans.body.reasonCode, "calibration_missing", fixture);
    assert.equal(ans.body.countsTowardMastery, false, fixture);
    assert.equal(ans.body.bankedResponse.status, "uncalibrated", fixture);
    assert.equal(ans.body.bankedResponse.disposition, "unscored", fixture);
    assert.equal(ans.body.bankedResponse.observedConstruct, "none", fixture);
    assert.equal((await responseRows(sessionId, steps[i]!.id))[0].result, "inconclusive", fixture);
  }
  assert.equal(await itemStats(item.id), null, "an uncalibrated attempt is not an item attempt");
  const unscored = await shellState(sessionId);
  assert.equal(unscored.stars, before.stars);
  assert.equal(unscored.masteryEst, before.masteryEst);

  const poor = await send(fam, sessionId, steps[2]!, bankedResponseFixture("beat.canonical.off-beat").value);
  assert.equal(poor.body.result, "incorrect", JSON.stringify(poor.body));
  assert.equal(poor.body.validity, "valid");
  assert.equal(poor.body.bankedResponse.observedConstruct, "rhythm-timing");
  const good = await send(fam, sessionId, steps[3]!, bankedResponseFixture("beat.canonical.on-beat").value);
  assert.equal(good.body.result, "correct", JSON.stringify(good.body));
  assert.equal(good.body.masteryDelta, 8);
  assert.deepEqual(await itemStats(item.id), { attempts: 2, correct: 1 });
});

test("C6 Echo via /answer: an exact receptive choice scores; an expressive turn is recorded and never right or wrong", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const receptive = await starterItem("seed.echo-comm.comp-001");
  // The same content authored as an EXPRESSIVE item: its key names no receptive answer to score.
  const expressive = await starterItem("seed.echo-comm.comp-001", {
    construct: "expressive-communication",
    payload: { prompt: "Tell me about the bird.", aacBoard: ["In the tree", "On the ground", "I like it"] },
    answerKey: { mode: "expressive", choiceId: "In the tree" },
  });
  const steps = [starterStep(receptive), starterStep(receptive), starterStep(expressive)];
  const sessionId = await sessionWithStarterSteps(fam, steps);
  const before = await shellState(sessionId);

  const exact = await send(fam, sessionId, steps[0]!, bankedResponseFixture("echo.historical.message.correct").value, { inputMode: "aac" });
  assert.equal(exact.body.result, "correct", JSON.stringify(exact.body));
  assert.equal(exact.body.bankedResponse.kind, "receptive_choice");
  assert.equal(exact.body.bankedResponse.observedConstruct, "listening-comprehension");
  assert.equal(exact.body.bankedResponse.inputMode, "aac");
  assert.deepEqual(exact.body.bankedResponse.adaptations, ["echo_message_exact_choice"]);

  for (const [step, value] of [
    [steps[1]!, bankedResponseFixture("echo.canonical.expressive").value],
    // On the expressive item even the string its key names is communication, not an answer.
    [steps[2]!, { message: "In the tree" }],
  ] as const) {
    const ans = await send(fam, sessionId, step, value, { inputMode: "aac" });
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "recorded", JSON.stringify(ans.body));
    assert.equal(ans.body.advance, true);
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.starsDelta, 0);
    assert.equal(ans.body.validity, "unscored");
    assert.equal(ans.body.reasonCode, "expressive_communication");
    assert.equal(ans.body.countsTowardMastery, false);
    assert.equal(ans.body.bankedResponse.status, "expressive_communication");
    assert.equal(ans.body.bankedResponse.observedConstruct, "expressive-communication");
    assert.equal(ans.body.bankedResponse.inputMode, "aac");
    assert.equal((await responseRows(sessionId, step.id))[0].result, "inconclusive");
  }
  assert.deepEqual(await itemStats(receptive.id), { attempts: 1, correct: 1 });
  assert.equal(await itemStats(expressive.id), null);
  assert.equal((await shellState(sessionId)).stars, before.stars + 1);
  // The learner's words are in the response row, never in the receipt the verdict snapshots.
  const events = await db.select().from(dbmod.lessonShellEvents).where(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId));
  const verdicts = events.filter((r: any) => String(r.clientEventId ?? "").endsWith(":verdict"));
  assert.equal(JSON.stringify(verdicts.map((r: any) => r.payload)).includes("I need a break"), false);
});

test("C6 story feelings (HAR-ID starter) via /answer: scored only when released and approval-bound; historical `selected` scores; an optional share or a private check-in never does", { skip: SKIP }, async () => {
  const flagWas = process.env[WHOLE_LEARNER_FLAG];
  process.env[WHOLE_LEARNER_FLAG] = "true";
  invalidateLearningTenantFlags();
  try {
    const fam = await seedFamily();
    const item = await starterItem("seed.har-id.set-001", {}, { bindApproval: true });
    // The starter exactly as the seed script writes it: approved, but with no digest-bound approval.
    const unbound = await starterItem("seed.har-id.set-001");
    const steps = [starterStep(item), starterStep(item), starterStep(item), starterStep(item), starterStep(unbound)];
    const sessionId = await sessionWithStarterSteps(fam, steps);
    const before = await shellState(sessionId);

    const right = await send(fam, sessionId, steps[0]!, bankedResponseFixture("har.historical.selected.correct").value);
    assert.equal(right.status, 200, JSON.stringify(right.body));
    assert.equal(right.body.result, "correct", JSON.stringify(right.body));
    assert.equal(right.body.masteryDelta, 8);
    assert.equal(right.body.validity, "valid");
    assert.equal(right.body.evidenceClassification, "skill_practice");
    assert.equal(right.body.bankedResponse.kind, "identified_set");
    assert.equal(right.body.bankedResponse.observedConstruct, "emotion-identification");
    assert.deepEqual(right.body.bankedResponse.adaptations, ["har_selected_alias"]);
    const [rightRow] = await responseRows(sessionId, steps[0]!.id);
    // The Whole-Learner evidence record is kept; the reading rides inside it.
    assert.equal(rightRow.evidence.kind, "whole_learner_evidence");
    assert.equal(rightRow.evidence.countsTowardMastery, true);
    assert.equal(rightRow.evidence.bankedResponse.status, "scored");

    const wrong = await send(fam, sessionId, steps[1]!, bankedResponseFixture("har.historical.selected.incorrect").value);
    assert.equal(wrong.body.result, "incorrect", JSON.stringify(wrong.body));

    // "I want to talk to someone" with the keyed feelings still selected is not an answer.
    const share = await send(fam, sessionId, steps[2]!, bankedResponseFixture("har.native.share-with-keyed-set").value);
    // The learner's own feelings, sent as such, are never an identification.
    const mine = await send(fam, sessionId, steps[3]!, bankedResponseFixture("har.canonical.private-check-in").value);
    for (const [ans, reason, step] of [[share, "optional_disclosure", steps[2]!], [mine, "private_check_in", steps[3]!]] as const) {
      assert.equal(ans.status, 200, JSON.stringify(ans.body));
      assert.equal(ans.body.result, "recorded", JSON.stringify(ans.body));
      assert.equal(ans.body.advance, true);
      assert.equal(ans.body.masteryDelta, 0);
      assert.equal(ans.body.starsDelta, 0);
      assert.equal(ans.body.validity, "unscored");
      assert.equal(ans.body.reasonCode, reason);
      assert.equal(ans.body.countsTowardMastery, false);
      assert.equal(ans.body.bankedResponse.status, reason);
      assert.equal(ans.body.wholeLearnerEvidence.countsTowardMastery, false);
      const [row] = await responseRows(sessionId, step.id);
      assert.equal(row.result, "inconclusive");
      assert.equal(row.evidence.countsTowardMastery, false);
      assert.equal(row.evidence.bankedResponse.reasonCode, reason);
    }
    assert.deepEqual(await itemStats(item.id), { attempts: 2, correct: 1 });
    assert.equal((await shellState(sessionId)).stars, before.stars + 1);

    // Existing gate, unchanged: without its approval binding the starter is withheld, whatever is sent.
    const withheld = await send(fam, sessionId, steps[4]!, bankedResponseFixture("har.canonical.correct").value);
    assert.equal(withheld.status, 200, JSON.stringify(withheld.body));
    assert.equal(withheld.body.result, "recorded");
    assert.equal(withheld.body.reasonCode, "approval_digest_mismatch");
    assert.equal(withheld.body.masteryDelta, 0);
    assert.equal(withheld.body.bankedResponse, undefined);
    assert.equal((await responseRows(sessionId, steps[4]!.id)).length, 0);
  } finally {
    if (flagWas === undefined) delete process.env[WHOLE_LEARNER_FLAG];
    else process.env[WHOLE_LEARNER_FLAG] = flagWas;
    invalidateLearningTenantFlags();
  }
});

test("C6 story feelings via /answer: with the health/SEL release OFF the step is withheld exactly as before", { skip: SKIP }, async () => {
  const flagWas = process.env[WHOLE_LEARNER_FLAG];
  delete process.env[WHOLE_LEARNER_FLAG];
  invalidateLearningTenantFlags();
  try {
    const fam = await seedFamily();
    const item = await starterItem("seed.har-id.set-001", {}, { bindApproval: true });
    const step = starterStep(item);
    const sessionId = await sessionWithStarterSteps(fam, [step]);
    const ans = await send(fam, sessionId, step, bankedResponseFixture("har.historical.selected.correct").value);
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.equal(ans.body.result, "recorded");
    assert.equal(ans.body.reasonCode, "feature_disabled");
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.bankedResponse, undefined);
    assert.equal((await responseRows(sessionId, step.id)).length, 0);
  } finally {
    if (flagWas !== undefined) process.env[WHOLE_LEARNER_FLAG] = flagWas;
    invalidateLearningTenantFlags();
  }
});

test("C6 controls via /answer: an unrelated scored family and adult review are untouched, and the adult summary counts only what was scored", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sequence = await starterItem("seed.chr-seq.timeline-001");
  const writing = await starterItem("seed.sage-wri.review-001");
  const reading = await starterItem("seed.sage-comp.choice-001");
  const beat = await starterItem("seed.cad-beat.tap-001");
  const note = await playableNoteStarter();
  const [sSeq, sWri, sRead, sBeat, sNote] = [sequence, writing, reading, beat, note].map(starterStep) as [Step, Step, Step, Step, Step];
  const sessionId = await sessionWithStarterSteps(fam, [sSeq, sWri, sRead, sBeat, sNote]);
  const before = await shellState(sessionId);

  // Control 1: an unrelated scored family reads its raw value, as before.
  const seq = await send(fam, sessionId, sSeq, { order: (SEED_ITEMS[0]!.answerKey as { order: string[] }).order });
  assert.equal(seq.body.result, "correct", JSON.stringify(seq.body));
  assert.equal(seq.body.masteryDelta, 8);
  assert.equal(seq.body.bankedResponse, undefined);
  assert.equal((await responseRows(sessionId, sSeq.id))[0].evidence, null);

  // Control 2: adult review still records and queues exactly one pending review.
  const wri = await send(fam, sessionId, sWri, { text: "My dog runs fast. She likes the park." }, { inputMode: "type" });
  assert.equal(wri.body.result, "recorded", JSON.stringify(wri.body));
  assert.equal(wri.body.validity, "unscored");
  assert.equal(wri.body.reasonCode, "adult_review_pending");
  assert.equal(wri.body.advance, true);
  assert.equal(wri.body.bankedResponse, undefined);
  const [wriRow] = await responseRows(sessionId, sWri.id);
  assert.equal(wriRow.result, "pending_review");
  const reviews = await db.select().from(dbmod.domainResponseReviews).where(orm.eq(dbmod.domainResponseReviews.responseId, wriRow.id));
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].status, "pending");
  assert.equal(reviews[0].rubricVersion, "seed-rubric@v1");

  // The compatibility families: one credited, one unscored, one repaired then credited.
  assert.equal((await send(fam, sessionId, sRead, bankedResponseFixture("sage.web.q0.correct").value)).body.result, "correct");
  assert.equal((await send(fam, sessionId, sBeat, bankedResponseFixture("beat.historical.taps-only").value)).body.reasonCode, "calibration_missing");
  assert.equal((await send(fam, sessionId, sNote, bankedResponseFixture("note.historical.two-notes").value)).body.advance, false);
  const last = await send(fam, sessionId, sNote, bankedResponseFixture("note.historical.single.correct").value);
  assert.equal(last.body.result, "correct", JSON.stringify(last.body));
  assert.equal(last.body.completed, true, JSON.stringify(last.body));

  const state = await shellState(sessionId);
  assert.equal(state.stars, before.stars + 3);
  assert.deepEqual(state.outcomes.slice(-5).map((o) => o.result), ["correct", "recorded", "correct", "recorded", "correct"]);
  assert.deepEqual(state.outcomes.slice(-5).map((o) => o.starsDelta), [1, 0, 1, 0, 1]);

  // Adult summary (the parent's read): five steps attempted, three scored and
  // solved independently, nothing counted as a miss, no hint charged by the repair.
  const done = await call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 400));
  const read = await call(fam.token, "GET", `/api/learning/lesson-shell/${sessionId}/summary`);
  assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 400));
  const summary = read.body.summary;
  assert.equal(summary.completed, true);
  assert.equal(summary.attempted, before.outcomes.length + 5);
  assert.equal(summary.stars, state.stars);
  assert.equal(summary.masteryTo, state.masteryEst);
  assert.ok(summary.masteryTo > summary.masteryFrom);
  assert.equal(summary.hintsUsed, before.hintsUsed);
  assert.equal(summary.scored, true);
  assert.deepEqual(summary.independent, { solo: 3, supported: 0 });

  // Mastery evidence written at completion: one row per SCORED construct —
  // none for the uncalibrated rhythm step or the writing awaiting review.
  const evidence = await db.select().from(dbmod.adaptiveMasteryEvidence).where(orm.eq(dbmod.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  assert.deepEqual(
    evidence.map((e: any) => `${e.skillId}:${e.attempted}:${e.correct}`).sort(),
    ["note-identification:1:1", "reading-comprehension:1:1", "sequencing-events:1:1"],
  );
});
