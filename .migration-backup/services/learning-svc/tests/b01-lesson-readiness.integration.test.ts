/**
 * B01 (frontend audit F02) — the readiness/prepare contract against the REAL
 * routes + Postgres (same harness as b23-honest-grade-serving.integration):
 *
 *   1. a returning learner's mastered skill never comes back as the hub's
 *      projected objective (the old projection walked with an empty set);
 *   2. authored_only + no in-band template → readinessV2 `unavailable` with
 *      `no_inventory`, never `preparing`; an llm mode alone (no durable
 *      record) still never shows `preparing`;
 *   3. POST /prepare-request creates the durable record idempotently and
 *      only then does the hub say `preparing`;
 *   4. under a generated-eligible configuration, /prepare for an EMPTY
 *      authored cell resolves through the generated path (never
 *      `no_lesson_for_grade`, never an off-grade authored template), and a
 *      refused generation is the DISTINCT `generation_refused` reason;
 *   5. two /prepare calls with the same Idempotency-Key produce ONE session;
 *   6. /tutors and /prepare agree over the authored grade × tutor cells.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;
const ENV_KEYS = ["AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"] as const;
const envWas: Record<string, string | undefined> = {};

/** A generated lesson the schema + grounding gates accept. It declares no
 * skillCode of its own: the serve is force-pinned to the request target and
 * the exact-target gate records "no independent target id to cross-check". */
const GENERATED_LESSON = {
  title: "Generated for this cell",
  objective: "Practice the projected next objective at the learner's own band.",
  why: "This was made for exactly this learner's target.",
  already: ["You have done the warm-up.", "You know the basics."],
  byEnd: "By the end you'll have practiced the target skill.",
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "s2",
      stage: "practice",
      kind: "mcq",
      prompt: "Pick the best answer.",
      simplePrompt: "Pick one.",
      choices: [{ t: "Right", correct: true }, { t: "Not right" }],
      hints: ["Think it through."],
      masteryDelta: 10,
    },
    { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
  ],
  nextUp: "More practice next time.",
  homeworkTie: null,
};

let aiGenerateMode: "ok" | "fail" | "off" = "off";
let aiGenerateCalls = 0;

function stubFetch(): void {
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/api/ai/generate")) {
      aiGenerateCalls++;
      if (aiGenerateMode === "ok") {
        return new Response(
          JSON.stringify({
            content: JSON.stringify(GENERATED_LESSON),
            model: "stub-model",
            prompt_tokens: 10,
            completion_tokens: 100,
            quality_score: 0.9,
            quality_gate_passed: true,
            quality_gate_log: { safety: { pass: true } },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("stubbed generation failure", { status: 503 });
    }
    return realFetch(url, init);
  }) as typeof fetch;
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family { tenantId: string; learnerId: string; parentToken: string; parentId: string }

async function seedFamily(grade: string): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b01-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `b01-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `b01-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: grade, delivery_level: grade },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function tutorsReadiness(fam: Family) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 300));
  return res.json().readiness as Record<string, any>;
}

async function prepare(fam: Family, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}`, ...headers },
    payload: { learnerId: fam.learnerId, ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function completeSessions(fam: Family, tutorSku: string, subject: string, masteryAfter: Record<string, number>, count: number) {
  const { lessonSessions } = await import("@aivo/db");
  for (let i = 0; i < count; i++) {
    await db.insert(lessonSessions).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku,
      subject,
      status: "COMPLETED",
      masteryAfter,
      completedAt: new Date(Date.now() - i * 60_000),
    } as any);
  }
}

before(async () => {
  if (SKIP) return;
  for (const k of ENV_KEYS) envWas[k] = process.env[k];
  stubFetch();
  await boot();
});
after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  for (const k of ENV_KEYS) {
    if (envWas[k] === undefined) delete process.env[k];
    else process.env[k] = envWas[k];
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});
beforeEach(() => {
  delete process.env.AIVO_LESSON_SCRIPT_MODE;
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  aiGenerateMode = "off";
  aiGenerateCalls = 0;
});

test("a returning learner's mastered skill is not the projected objective (F02 defect 1)", { skip: SKIP }, async () => {
  const fam = await seedFamily("3");
  const fresh = await tutorsReadiness(fam);
  const nova = fresh.nova;
  assert.ok(nova.readinessV2, "readinessV2 rides beside the legacy fields");
  assert.equal(nova.readinessV2.nextBasis, "fresh_start");
  const firstTarget = nova.readinessV2.objective?.id;
  assert.ok(firstTarget, "grade-3 Nova projects a first objective");
  const { TUTOR_KEY_TO_SKU } = await import("@aivo/billing-entitlements");
  await completeSessions(fam, TUTOR_KEY_TO_SKU.nova, "Math", { [firstTarget]: 90 }, 2);
  const returning = await tutorsReadiness(fam);
  assert.equal(returning.nova.readinessV2.nextBasis, "learner_evidence");
  assert.notEqual(returning.nova.readinessV2.objective?.id, firstTarget, "the mastered skill moved out of the projection");
  assert.notEqual(returning.nova.readinessV2.etag, nova.readinessV2.etag, "completion evidence invalidates the etag");
});

test("authored_only, empty cell: unavailable/no_inventory, never preparing; llm mode alone adds nothing (F02 defect 2)", { skip: SKIP }, async () => {
  const fam = await seedFamily("12");
  const authoredOnly = await tutorsReadiness(fam);
  assert.equal(authoredOnly.sage.readinessV2.state, "unavailable", JSON.stringify(authoredOnly.sage));
  assert.ok(authoredOnly.sage.readinessV2.reasons.includes("no_inventory"));
  assert.equal(authoredOnly.sage.readiness, "none");

  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  const llmNoRecord = await tutorsReadiness(fam);
  assert.equal(llmNoRecord.sage.readinessV2.state, "unavailable", "no durable record → still not preparing");
  assert.equal(llmNoRecord.sage.readinessV2.inventory, "generated_eligible");
  assert.notEqual(llmNoRecord.sage.readiness, "preparing");
});

test("an unmeasured subject projects the placement-probe serve — never none (BX02 item 5)", { skip: SKIP }, async () => {
  const fam = await seedFamily("7");
  const { learners, learnerProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // The baseline ran and could not measure coding (the bank has no items):
  // the band is an enrolled-grade backfill, flagged in the status map — the
  // exact state /prepare serves a placement probe for.
  await db.update(learners).set({
    curriculumAlignment: {
      grade_band: "7",
      delivery_level: "7",
      delivery_levels_status: { coding: "not_measured" },
    },
  }).where(eq(learners.id, fam.learnerId));
  await db.update(learnerProfiles)
    .set({ baselineCompletedAt: new Date() })
    .where(eq(learnerProfiles.learnerId, fam.learnerId));
  const readiness = await tutorsReadiness(fam);
  assert.equal(readiness.pixel.readinessV2.state, "ready", JSON.stringify(readiness.pixel.readinessV2));
  assert.notEqual(readiness.pixel.readiness, "none", JSON.stringify(readiness.pixel));
  assert.deepEqual(readiness.pixel.readinessV2.reasons, [], "a probe-served cell carries no blocking reasons");
});

test("prepare-request creates the durable record idempotently; only then does the hub say preparing", { skip: SKIP }, async () => {
  const fam = await seedFamily("12");
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  const req = async () =>
    app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare-request",
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { learnerId: fam.learnerId, tutorSlug: "sage" },
    });
  const first = await req();
  assert.equal(first.statusCode, 200, first.body.slice(0, 300));
  const prep1 = first.json().preparation;
  assert.equal(prep1.status, "requested");
  const second = await req();
  assert.equal(second.json().preparation.requestId, prep1.requestId, "idempotent per (learner, tutor, objective)");

  const readiness = await tutorsReadiness(fam);
  assert.equal(readiness.sage.readinessV2.state, "preparing", JSON.stringify(readiness.sage.readinessV2));
  assert.equal(readiness.sage.readiness, "preparing");
  assert.equal(readiness.sage.readinessV2.preparation?.requestId, prep1.requestId);

  // Under authored_only nothing can fulfil the request: typed refusal.
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  const fam2 = await seedFamily("12");
  const refused = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare-request",
    headers: { authorization: `Bearer ${fam2.parentToken}` },
    payload: { learnerId: fam2.learnerId, tutorSlug: "sage" },
  });
  assert.equal(refused.statusCode, 409);
  assert.equal(refused.json().code, "preparation_unavailable");
});

test("empty authored cell under llm_preferred resolves through the generated path — never no_lesson_for_grade, never off-grade authored (F02 defect 3)", { skip: SKIP }, async () => {
  const fam = await seedFamily("12");
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  aiGenerateMode = "ok";
  const res = await prepare(fam, { tutorSlug: "sage", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 500));
  // Served through the generated path — live on first run, the cell's cached
  // generated script on a re-run against the same database. Either way the
  // content source is honest and no authored template was borrowed.
  assert.equal(res.body.contentSource, "generated");
  assert.equal(res.body.lesson.title, GENERATED_LESSON.title, "the served lesson is the generated one, not a borrowed authored template");
  assert.ok(res.body.asOf && res.body.etag, "prepare responses carry asOf/etag");
});

test("when the generated path also refuses, the reason is generation_refused — not no_lesson_for_grade", { skip: SKIP }, async () => {
  // A different cell (grade 11) than the generated-serve test above: a
  // failed generation is never cached, so this cell stays empty and the
  // refusal path is exercised on every run.
  const fam = await seedFamily("11");
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  aiGenerateMode = "fail";
  const res = await prepare(fam, { tutorSlug: "sage", startFresh: true });
  assert.equal(res.body.status, "empty_curriculum", JSON.stringify(res.body).slice(0, 500));
  assert.equal(res.body.stateContext?.reason, "generation_refused");
  assert.ok(res.body.stateContext?.reasonCode, "the refusal carries its machine reason code");
  assert.notEqual(res.body.stateContext?.reason, "no_lesson_for_grade");
});

test("two /prepare calls with the same Idempotency-Key produce one session", { skip: SKIP }, async () => {
  const fam = await seedFamily("3");
  const headers = { "idempotency-key": "b01-double-tap-1" };
  const first = await prepare(fam, { tutorSlug: "nova", startFresh: true }, headers);
  assert.equal(first.body.status, "ready", JSON.stringify(first.body).slice(0, 300));
  const second = await prepare(fam, { tutorSlug: "nova" }, headers);
  assert.equal(second.body.status, "ready");
  assert.equal(second.body.sessionId, first.body.sessionId, "the same key names the same session");
  assert.equal(second.body.replayed, true);
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId));
  assert.equal(rows.length, 1, "exactly one session row exists");
});

test("a committed serve fulfils the open preparation record (preparing → ready, etag changes)", { skip: SKIP }, async () => {
  const fam = await seedFamily("3");
  // A grade-3 Nova cell is servable; the prepare-request is born "ready",
  // so force an open record for the fulfilment proof via a different state:
  // use sage/12 + llm_preferred + a working generator.
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  aiGenerateMode = "ok";
  const fam12 = await seedFamily("12");
  const reqRes = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare-request",
    headers: { authorization: `Bearer ${fam12.parentToken}` },
    payload: { learnerId: fam12.learnerId, tutorSlug: "sage" },
  });
  assert.equal(reqRes.statusCode, 200);
  assert.equal(reqRes.json().preparation.status, "requested");
  const before = await tutorsReadiness(fam12);
  assert.equal(before.sage.readinessV2.state, "preparing");
  const served = await prepare(fam12, { tutorSlug: "sage", startFresh: true });
  assert.equal(served.body.status, "ready", JSON.stringify(served.body).slice(0, 300));
  const after = await tutorsReadiness(fam12);
  assert.notEqual(after.sage.readinessV2.state, "preparing", "the serve fulfilled the record");
  assert.equal(after.sage.readinessV2.preparation?.status, "ready");
  assert.notEqual(after.sage.readinessV2.etag, before.sage.readinessV2.etag, "preparation change invalidates the etag");

  // B04: the ready transition EMITTED the lesson.readiness_available outbox
  // event, in the same transaction as the serve, addressed to comms-svc's
  // internal consumer.
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(and(
      eq(adaptiveEventOutbox.learnerId, fam12.learnerId),
      eq(adaptiveEventOutbox.eventType, "lesson.readiness_available"),
    ));
  assert.equal(events.length, 1, "one event per fulfilled preparation record");
  assert.equal(events[0].audience, "comms-svc");
  assert.equal(events[0].targetPath, "/api/comms/internal/lesson-readiness-event");
  const payload = events[0].payload as Record<string, unknown>;
  assert.equal(payload.tutorSlug, "sage");
  assert.equal(payload.grade, "12");
  assert.ok(payload.readinessEtag, "the transition carries its readiness etag");
  assert.equal(events[0].idempotencyKey, `lesson-readiness:${reqRes.json().preparation.requestId}:ready`);
  void fam;
});

test("/tutors and /prepare agree across the authored grade × tutor cells", { skip: SKIP }, async () => {
  for (const grade of ["3", "12"]) {
    const fam = await seedFamily(grade);
    const readiness = await tutorsReadiness(fam);
    for (const [slug, entry] of Object.entries<any>(readiness)) {
      const res = await prepare(fam, { tutorSlug: slug, startFresh: true });
      const v2 = entry.readinessV2;
      const label = `grade ${grade} ${slug}: projection ${v2.state} vs prepare ${res.body.status}`;
      if (v2.state === "ready" || v2.state === "practice_only") {
        // Serving-time refinements the projection cannot know (required
        // support delivery, certified-variant readability) may still refuse;
        // what may NEVER happen is an empty_curriculum or a lock.
        assert.ok(
          ["ready", "resume", "content_variant_unavailable", "support_unavailable"].includes(res.body.status),
          label,
        );
      } else if (v2.state === "unavailable" && v2.reasons.includes("no_inventory")) {
        assert.equal(res.body.status, "empty_curriculum", label);
      } else if (v2.state === "locked") {
        assert.ok(["subscription_needed", "weekly_limit_reached"].includes(res.body.status), label);
      } else {
        assert.fail(`unexpected projection state without a preparation record: ${label}`);
      }
    }
  }
});
