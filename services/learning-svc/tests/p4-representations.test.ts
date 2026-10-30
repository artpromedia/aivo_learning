/**
 * P4 (D01 handoff) — `representation.v1` against the real routes + Postgres
 * (generation injected, so this suite pins the learning-svc contract: scope
 * authorization, offers, durable idempotent receipts, atomic apply):
 *
 *   - offers: binding (stepIndex, canonical objectiveRole, server digest),
 *     profile block, availability from the constraint probe, access-support
 *     offers, 409 on stale step / moved plan;
 *   - request: requestId key rules; same key + same body replays the durable
 *     receipt; same key + different body 409 idempotency_conflict; a
 *     non-generatable kind is a durable typed refusal; the delivered wire
 *     step is the CLIENT projection (no choice correctness, no masteryDelta);
 *   - restart recovery: the offers reread exposes the open request with its
 *     ORIGINAL body;
 *   - apply: wrong revision/version refused; the real apply splices the
 *     server-held step under the shell row lock (identity + choices + tail
 *     preserved, planVersion bumped), replays idempotently, and a second
 *     revision at the old base version gets plan_version_conflict;
 *   - quarantined content never delivers a revision;
 *   - the adult explanation helper reports the recorded history only.
 *
 * Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
let generateCalls = 0;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { registerLessonRepresentationRoutes } = await import("../src/routes/lesson-representations.js");
  app = Fastify({ logger: false });
  registerLessonRepresentationRoutes(app, db, {
    probe: async () => ({
      ok: true,
      offers: [
        { kind: "nature_example", available: true, unavailableReason: null },
        { kind: "plain_example", available: true, unavailableReason: null },
        { kind: "another_example", available: false, unavailableReason: "not_supported_for_step" },
      ],
    }),
    generate: async (input: any) => {
      generateCalls += 1;
      return {
        ok: true,
        presentation: {
          prompt: `GEN(${input.kind}): ${input.sources.prompt}`,
          visual: { type: "scene", emoji: "🌟", caption: "Generated" },
          narration: { text: "GEN narration" },
          themeSlug: input.kind === "nature_example" ? "dinosaurs" : null,
        },
      };
    },
  });
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seed() {
  const { tenants, users, learners, lessonSessions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `p4-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P4 Parent", email: `p4-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P4 Learner", email: `p4-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "P4 Learner", gradeLevel: "3" } as any)
    .returning();
  // The stamp keeps each seed's contentVersion unique: the quarantine case
  // pins a digest, and a shared digest across runs would quarantine every
  // later seed in the shared test database.
  const steps = [
    {
      id: "s1", stage: "learn", kind: "teach",
      prompt: `Fractions name equal parts of a whole. (${stamp})`,
      simplePrompt: "A fraction is parts of a whole.",
      anotherWay: "Think of a pizza cut into equal slices.",
      hints: [], objectiveRole: "target",
    },
    {
      id: "s2", stage: "practice", kind: "quiz",
      prompt: `Which is bigger: 3/4 or 2/3? (${stamp})`,
      choices: [
        { t: "3/4", correct: true },
        { t: "2/3" },
      ],
      hints: ["Compare the missing piece."],
      masteryDelta: 5,
      isCheck: true,
      objectiveRole: "target",
    },
  ];
  const [session] = await db
    .insert(lessonSessions)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status: "IN_PROGRESS",
      sessionData: {
        lessonShell: {
          tutorSlug: "nova",
          lesson: {
            title: "Fractions",
            objective: "Compare two fractions",
            skillCode: "3.NF.d",
            steps,
          },
          state: { stepIndex: 0, hintLevel: 0, outcomes: [] },
        },
      },
    } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, sessionId: session.id, parentToken };
}

const get = (url: string, token: string) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
const post = (url: string, token: string, payload: unknown) =>
  app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload: payload as any });

test("offers, idempotent request, projection and atomic apply", { skip: SKIP }, async () => {
  const s = await seed();
  const base = `/api/learning/lesson-shell/${s.sessionId}/representations`;

  // ── Offers. ────────────────────────────────────────────────────────────
  const offers = await get(`${base}?stepId=s2&planVersion=0`, s.parentToken);
  assert.equal(offers.statusCode, 200, offers.body);
  const o = offers.json();
  assert.equal(o.contractVersion, "representation.v1");
  assert.equal(o.stepBinding.stepIndex, 1);
  assert.equal(o.stepBinding.objectiveRole, "target");
  assert.equal(o.stepBinding.objectiveDigest.length, 24, "server-issued digest");
  assert.ok(typeof o.contentVersion === "string" && o.contentVersion.length > 0);
  const kinds = Object.fromEntries(o.offers.map((x: any) => [x.kind, x]));
  assert.equal(kinds.nature_example.available, true);
  assert.equal(kinds.another_example.available, false);
  assert.equal(kinds.read_aloud.available, true);
  assert.equal(kinds.break.available, true);
  assert.equal(o.pending, null);
  assert.equal(o.current.representationId, null);

  // Version/scope mismatches are typed.
  assert.equal((await get(`${base}?stepId=s2&planVersion=7`, s.parentToken)).statusCode, 409);
  assert.equal((await get(`${base}?stepId=s2&planVersion=7`, s.parentToken)).json().code, "plan_version_conflict");
  assert.equal((await get(`${base}?stepId=nope&planVersion=0`, s.parentToken)).json().code, "stale_step");

  // ── Request (idempotent, durable, projected). ──────────────────────────
  const requestId = `req-${crypto.randomUUID()}`;
  const body = { requestId, stepId: "s2", planVersion: 0, contentVersion: o.contentVersion, kind: "nature_example" };
  const callsBefore = generateCalls;
  const first = await post(base, s.parentToken, body);
  assert.equal(first.statusCode, 200, first.body);
  const receipt = first.json();
  assert.equal(receipt.status, "delivered");
  assert.equal(receipt.basePlanVersion, 0);
  assert.equal(receipt.delivery.planVersion, 1);
  assert.deepEqual(receipt.delivery.stepBinding, o.stepBinding);
  // The WIRE step is the client projection: no answer key, no mastery.
  const wireStep = receipt.delivery.replacementStep;
  assert.match(wireStep.prompt, /^GEN\(nature_example\)/);
  assert.equal(wireStep.masteryDelta, undefined, "server-held fields never ship");
  assert.ok(wireStep.choices.every((c: any) => !("correct" in c)), "choice correctness never ships");
  assert.equal(wireStep.hintCount, 1);
  assert.equal(receipt.delivery.media.visual.kind, "scene");
  assert.equal(receipt.delivery.media.narration.text, "GEN narration");

  // Replay: same durable receipt, no second generation.
  const replay = await post(base, s.parentToken, body);
  assert.equal(replay.statusCode, 200);
  assert.deepEqual(replay.json(), receipt, "the durable receipt replays verbatim");
  assert.equal(generateCalls, callsBefore + 1, "one generation for one key");

  // Key reuse with a different body is the typed conflict.
  const conflict = await post(base, s.parentToken, { ...body, kind: "plain_example" });
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.json().code, "idempotency_conflict");

  // ── Restart recovery: the offers reread exposes the open request. ──────
  const reread = await get(`${base}?stepId=s2&planVersion=0`, s.parentToken);
  assert.equal(reread.json().pending.requestId, requestId);
  assert.deepEqual(reread.json().pending.body, body, "the ORIGINAL body is recoverable");

  // Receipt reread.
  const gotten = await get(`${base}/${requestId}`, s.parentToken);
  assert.equal(gotten.statusCode, 200);
  assert.equal(gotten.json().status, "delivered");
  assert.equal((await get(`${base}/absent-key`, s.parentToken)).statusCode, 404);

  // ── Apply: version-checked, atomic, idempotent. ────────────────────────
  const applyUrl = `${base}/${requestId}/apply`;
  const wrongRev = await post(applyUrl, s.parentToken, { revisionId: crypto.randomUUID(), planVersion: 1 });
  assert.equal(wrongRev.statusCode, 409);
  const wrongVer = await post(applyUrl, s.parentToken, { revisionId: receipt.delivery.revisionId, planVersion: 9 });
  assert.equal(wrongVer.statusCode, 409);

  const applied = await post(applyUrl, s.parentToken, { revisionId: receipt.delivery.revisionId, planVersion: 1 });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.deepEqual(applied.json(), { status: "applied", requestId, revisionId: receipt.delivery.revisionId, planVersion: 1 });

  // The session state moved atomically: SAME step identity and position,
  // new presentation, answers intact server-side, ledger bumped.
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, s.sessionId));
  const shell = (row.sessionData as any).lessonShell;
  assert.equal(shell.state.adaptive.planVersion, 1);
  const spliced = shell.lesson.steps[1];
  assert.equal(spliced.id, "s2");
  assert.match(spliced.prompt, /^GEN\(nature_example\)/);
  assert.equal(spliced.choices.find((c: any) => c.correct).t, "3/4", "the answer key survives server-side");
  assert.equal(spliced.masteryDelta, 5, "scoring survives server-side");
  assert.equal(shell.lesson.steps[0].id, "s1", "the tail is untouched");

  // Idempotent replay; and the receipt reads applied.
  const replayApply = await post(applyUrl, s.parentToken, { revisionId: receipt.delivery.revisionId, planVersion: 1 });
  assert.equal(replayApply.statusCode, 200);
  assert.equal((await get(`${base}/${requestId}`, s.parentToken)).json().status, "applied");

  // The plan moved: a request still scoped to version 0 is a typed conflict.
  const stale = await post(base, s.parentToken, {
    requestId: `req-${crypto.randomUUID()}`,
    stepId: "s2",
    planVersion: 0,
    contentVersion: o.contentVersion,
    kind: "plain_example",
  });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().code, "plan_version_conflict");

  // ── Non-generatable kinds are durable, honest refusals. ────────────────
  const offers1 = await get(`${base}?stepId=s2&planVersion=1`, s.parentToken);
  const breakReq = await post(base, s.parentToken, {
    requestId: `req-${crypto.randomUUID()}`,
    stepId: "s2",
    planVersion: 1,
    contentVersion: offers1.json().contentVersion,
    kind: "break",
  });
  assert.equal(breakReq.statusCode, 200, breakReq.body);
  assert.equal(breakReq.json().status, "refused");
  assert.equal(breakReq.json().failure.code, "content_unavailable");
  assert.ok(breakReq.json().failure.alternatives.includes("plain_example"));

  // ── Adult explanation history: recorded facts only. ────────────────────
  const { representationExplanationFor } = await import("../src/routes/lesson-representations.js");
  const section = await representationExplanationFor(db, {
    sessionId: s.sessionId,
    profileStatus: "current",
    profileAsOf: null,
  });
  assert.ok(section, "history exists for this session");
  assert.equal(section!.contractVersion, "representation-explanation.v1");
  const deliveries = (section as any).deliveries;
  const appliedRow = deliveries.find((d: any) => d.requestId === requestId);
  assert.equal(appliedRow.status, "applied");
  assert.equal(appliedRow.requestedBy, "adult", "a guardian token is an adult request");
  const empty = await representationExplanationFor(db, {
    sessionId: crypto.randomUUID(),
    profileStatus: "current",
    profileAsOf: null,
  });
  assert.equal(empty, null, "no invented history on absence");
});

test("scope authorization and quarantined content", { skip: SKIP }, async () => {
  const s = await seed();
  const base = `/api/learning/lesson-shell/${s.sessionId}/representations`;

  // A stranger (another tenant's parent) gets the non-oracle 404.
  const { tenants, users } = await import("@aivo/db");
  const [otherTenant] = await db.insert(tenants).values({ name: `p4-o-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
  const [stranger] = await db
    .insert(users)
    .values({ tenantId: otherTenant.id, name: "P4 Stranger", email: `p4-s-${crypto.randomUUID()}@test.local`, role: "PARENT" } as any)
    .returning();
  const strangerToken = await signJWT({ sub: stranger.id, tenantId: otherTenant.id, role: "PARENT" });
  assert.equal((await get(`${base}?stepId=s1&planVersion=0`, strangerToken)).statusCode, 404);
  assert.equal(
    (await post(base, strangerToken, { requestId: "req-x", stepId: "s1", planVersion: 0, contentVersion: "x", kind: "plain_example" })).statusCode,
    404,
  );

  // Deliver a revision FIRST — review R1 pins that a quarantine landing
  // AFTER delivery still refuses the apply.
  const offers = await get(`${base}?stepId=s1&planVersion=0`, s.parentToken);
  const contentVersion = offers.json().contentVersion;
  const deliveredId = `req-${crypto.randomUUID()}`;
  const delivered = await post(base, s.parentToken, {
    requestId: deliveredId,
    stepId: "s1",
    planVersion: 0,
    contentVersion,
    kind: "plain_example",
  });
  assert.equal(delivered.statusCode, 200, delivered.body);
  assert.equal(delivered.json().status, "delivered");
  const deliveredRevision = delivered.json().delivery.revisionId;

  const { learningCorrectionIncidents, contentServingQuarantines, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [incident] = await db
    .insert(learningCorrectionIncidents)
    .values({
      incidentKey: `p4-quarantine-${crypto.randomUUID()}`,
      kind: "content_error",
      status: "identified",
      affectedRef: { contentVersion },
      servingWindowStart: new Date(),
      reason: "P4 test quarantine",
      openedBy: "p4-test",
      openedByRole: "PLATFORM_ADMIN",
    } as any)
    .returning();
  await db.insert(contentServingQuarantines).values({
    incidentId: incident.id,
    scopeKind: "content_version",
    scopeValue: contentVersion,
    status: "active",
    reason: "P4 test quarantine",
    createdBy: "p4-test",
  } as any);
  try {
    const blocked = await post(base, s.parentToken, {
      requestId: `req-${crypto.randomUUID()}`,
      stepId: "s1",
      planVersion: 0,
      contentVersion,
      kind: "plain_example",
    });
    assert.equal(blocked.statusCode, 200, blocked.body);
    assert.equal(blocked.json().status, "failed");
    assert.equal(blocked.json().failure.code, "content_unavailable");

    // Review R1: the already-DELIVERED revision refuses to apply under the
    // quarantine — typed, and NOTHING mutates (shell, plan version, receipt).
    const applyBlocked = await post(`${base}/${deliveredId}/apply`, s.parentToken, {
      revisionId: deliveredRevision,
      planVersion: 1,
    });
    assert.equal(applyBlocked.statusCode, 409, applyBlocked.body);
    assert.equal(applyBlocked.json().code, "content_unavailable");
    const [rowAfter] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, s.sessionId));
    const shellAfter = (rowAfter.sessionData as any).lessonShell;
    assert.doesNotMatch(shellAfter.lesson.steps[0].prompt, /^GEN\(/, "the shell never mutated");
    assert.equal(shellAfter.state.adaptive?.planVersion ?? 0, 0, "the plan version never moved");
    const receiptAfter = await get(`${base}/${deliveredId}`, s.parentToken);
    assert.equal(receiptAfter.json().status, "delivered", "the receipt stays delivered, not applied");
  } finally {
    // Lift the quarantine so later runs against the shared database are
    // never blocked by this test's digest.
    await db
      .update(contentServingQuarantines)
      .set({ status: "lifted", liftedBy: "p4-test", liftedAt: new Date() })
      .where(eq(contentServingQuarantines.incidentId, incident.id));
  }
  // Once the quarantine lifts, the untouched delivered revision applies —
  // the refusal mutated nothing it would need back.
  const applyAfterLift = await post(`${base}/${deliveredId}/apply`, s.parentToken, {
    revisionId: deliveredRevision,
    planVersion: 1,
  });
  assert.equal(applyAfterLift.statusCode, 200, applyAfterLift.body);
});

test("R2: aged pending recovery is exact-body only, lease-claimed and never overwrites a winner", { skip: SKIP }, async () => {
  const s = await seed();
  const base = `/api/learning/lesson-shell/${s.sessionId}/representations`;
  const { lessonRepresentationRequests } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { createHash } = await import("node:crypto");

  const offers = await get(`${base}?stepId=s1&planVersion=0`, s.parentToken);
  const contentVersion = offers.json().contentVersion;
  const requestId = `req-${crypto.randomUUID()}`;
  const body = { requestId, stepId: "s1", planVersion: 0, contentVersion, kind: "plain_example" };
  const digestOf = (b: typeof body) =>
    createHash("sha256")
      .update(JSON.stringify([b.requestId, b.stepId, b.planVersion, b.contentVersion, b.kind]))
      .digest("hex");

  // A durable CRASHED pending row: claimed 60s ago, never finished.
  const aged = new Date(Date.now() - 60_000);
  await db.insert(lessonRepresentationRequests).values({
    tenantId: s.tenantId,
    learnerId: s.learnerId,
    lessonSessionId: s.sessionId,
    requestId,
    stepId: "s1",
    kind: "plain_example",
    basePlanVersion: 0,
    contentVersion,
    bodySha256: digestOf(body),
    requestedBy: "adult",
    status: "pending",
    createdAt: aged,
    updatedAt: aged,
  } as any);

  // A DIFFERENT body under the crashed key is the typed conflict — the row
  // keeps its original identity and nothing generates.
  const callsBefore = generateCalls;
  const hijack = await post(base, s.parentToken, { ...body, kind: "nature_example" });
  assert.equal(hijack.statusCode, 409, hijack.body);
  assert.equal(hijack.json().code, "idempotency_conflict");
  assert.equal(generateCalls, callsBefore, "a conflicting body never generates");
  const [untouched] = await db
    .select()
    .from(lessonRepresentationRequests)
    .where(and(eq(lessonRepresentationRequests.lessonSessionId, s.sessionId), eq(lessonRepresentationRequests.requestId, requestId)));
  assert.equal(untouched.kind, "plain_example");
  assert.equal(untouched.status, "pending", "the crashed row is untouched by the conflicting body");

  // The EXACT body reclaims the crashed work: one generation, the original
  // identity, a delivered receipt.
  const reclaimed = await post(base, s.parentToken, body);
  assert.equal(reclaimed.statusCode, 200, reclaimed.body);
  assert.equal(reclaimed.json().status, "delivered");
  assert.equal(reclaimed.json().kind, "plain_example");
  assert.match(reclaimed.json().delivery.replacementStep.prompt, /^GEN\(plain_example\)/);
  assert.equal(generateCalls, callsBefore + 1, "exactly one generation for the reclaim");

  // A stale retry of the SAME body against the now-delivered row replays the
  // receipt — even when the row looks aged again, the status guard holds and
  // nothing regenerates or overwrites the winner.
  await db
    .update(lessonRepresentationRequests)
    .set({ updatedAt: new Date(Date.now() - 120_000) })
    .where(and(eq(lessonRepresentationRequests.lessonSessionId, s.sessionId), eq(lessonRepresentationRequests.requestId, requestId)));
  const replay = await post(base, s.parentToken, body);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.deepEqual(replay.json(), reclaimed.json(), "the winner's receipt replays verbatim");
  assert.equal(generateCalls, callsBefore + 1, "no second generation");
});
