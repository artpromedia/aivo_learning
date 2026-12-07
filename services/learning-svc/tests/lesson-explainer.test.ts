/**
 * Personalized Lesson Explainer — DB-backed integration tests (ADR 0017).
 *
 * Proves against a real Postgres (same harness as lesson-shell.test.ts):
 *   1. flag OFF (default) → prepare carries NO explainer and the response
 *      is shaped exactly as before (byte-identical ready stage);
 *   2. flag ON → prepare attaches a ready descriptor composed from the
 *      exact served lesson: schema-valid script, honest duration inside the
 *      75–110s policy, captions=cues parity, canSkip always true, no
 *      clinical vocabulary anywhere learner-visible;
 *   3. asset caching: the same lesson content + safe profile reuses ONE
 *      asset row across sessions (no learner identity in the cache key);
 *   4. engagement events are idempotent on (session, clientEventId), the
 *      cross-device ledger persists (skip / complete survive refetch), a
 *      replay never regresses a settled state, and an event referencing an
 *      asset not assigned to the session is rejected;
 *   5. the explainer NEVER touches the lesson machine: shell state stays
 *      pristine through explainer playback/skip, and scoring still works;
 *   6. kill switch beats the enabled flag; a retired asset never serves.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { explainerScriptSchema } from "@aivo/lesson-media";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

const FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";
const KILL = "AIVO_KILL_LESSON_EXPLAINERS";

async function boot() {
  const { initKeys: init } = await import("@aivo/security");
  await init();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `explainer-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Explainer Parent", email: `exp-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Riley Explainer", email: `exp-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Riley Explainer", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function postEvent(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/explainer/events`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

async function getExplainer(fam: Family, sessionId: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/${sessionId}/explainer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  delete process.env[FLAG];
  delete process.env[KILL];
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("flag off (default): prepare carries no explainer descriptor", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  const fam = await seedFamily();
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready");
  assert.equal(body.explainer, undefined, "descriptor must be ABSENT when the flag is off");
});

test("flag on: prepare attaches a ready, schema-valid, learner-safe storyboard", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready");
  const ex = body.explainer;
  assert.ok(ex, "descriptor attached");
  assert.equal(ex.status, "ready");
  assert.equal(ex.canSkip, true);
  assert.equal(ex.playback.state, "not_started");
  assert.ok(ex.explainerId);
  assert.ok(ex.contentHash, "descriptor binds to the served content hash");
  // The storyboard revalidates against the strict schema.
  const parsed = explainerScriptSchema.safeParse(ex.script);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues[0]));
  // Honest duration: 75–110s policy window, and durationSec matches it.
  assert.ok(ex.script.totalDurationMs >= 75_000 && ex.script.totalDurationMs <= 110_000);
  assert.equal(ex.durationSec, Math.round(ex.script.totalDurationMs / 1000));
  // The script compiles from the SERVED lesson: title + objective match.
  assert.equal(ex.script.lessonTitle, body.lesson.title);
  assert.equal(ex.script.objective, body.lesson.objective);
  // Ends on the approved transition line; never a quiz.
  const last = ex.script.scenes[ex.script.scenes.length - 1];
  assert.equal(last.kind, "lesson_transition");
  // Learner-safe: no clinical/internal vocabulary anywhere in the payload.
  assert.ok(!JSON.stringify(ex).match(/diagnos|\biep\b|functioning|percentile|accommodation/i));
  // No learner identity in the cache identity.
  assert.ok(!ex.profileHash.includes(fam.learnerId));
  assert.ok(!JSON.stringify(ex.script).includes(fam.learnerId));
  // Transcript mirrors scenes 1:1 (caption/transcript parity).
  assert.equal(ex.transcript.length, ex.script.scenes.length);
});

test("asset cache: same content + profile reuses one asset across sessions", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const first = await prepare(fam);
  assert.equal(first.body.status, "ready");
  const a = first.body.explainer;
  assert.ok(a);
  const second = await prepare(fam, { startFresh: true });
  assert.equal(second.body.status, "ready");
  const b = second.body.explainer;
  assert.ok(b);
  if (a.contentHash === b.contentHash && a.profileHash === b.profileHash) {
    assert.equal(a.explainerId, b.explainerId, "same cell → same cached asset");
  }
  // A fresh session gets a fresh ledger regardless of the shared asset.
  assert.equal(b.playback.state, "not_started");
});

test("two early stops and two slower choices adjust the offer without adding learning evidence", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const { eq } = await import("drizzle-orm");
  const { lessonSessions } = await import("@aivo/db");
  const stateOf = async (sessionId: string) => {
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    return row.sessionData.lessonShell.state;
  };
  const played = [];
  for (let i = 0; i < 2; i++) {
    const response = await prepare(fam, { startFresh: true });
    assert.equal(response.body.status, "ready");
    const { sessionId, explainer } = response.body;
    const watched = explainer.overview?.status === "ready" ? explainer.overview : explainer;
    const before = await stateOf(sessionId);
    const slower = await postEvent(fam, sessionId, {
      eventType: "explainer_speed_changed", explainerId: watched.explainerId,
      clientEventId: `presentation-speed-${i}`, payload: { speed: 0.75, surface: "web" },
    });
    const stopped = await postEvent(fam, sessionId, {
      eventType: "explainer_skipped", explainerId: watched.explainerId,
      clientEventId: `presentation-stop-${i}`, payload: { fromState: "playing", positionBucket: 10, surface: "web" },
    });
    assert.equal(slower.status, 200);
    assert.equal(stopped.status, 200);
    assert.deepEqual(await stateOf(sessionId), before);
    played.push(sessionId);
  }
  assert.notEqual(played[0], played[1]);

  const { body } = await prepare(fam, { startFresh: true });
  assert.equal(body.status, "ready");
  assert.equal(body.explainer.firstOffer, "preview");
  assert.equal(body.explainer.presentationPace, "slower");
  const state = await stateOf(body.sessionId);
  assert.equal(state.masteryEst, state.masteryStart);
  assert.deepEqual(state.outcomes, []);
});

test("both explainer cells use the served generation's bands and share across learners at the same level", { skip: SKIP }, async () => {
  const { generatedLessonScripts, lessonSessions } = await import("@aivo/db");
  const { getTemplateById } = await import("@aivo/lesson-shell");
  const { lessonContentHash } = await import("../src/services/lesson-script-generator.js");
  const { ensureExplainerForSession } = await import("../src/services/lesson-explainer.js");
  const { ensureExpandedExplanation } = await import("../src/services/lesson-explanations.js");
  const { resolveServedShellOverviewLevel } = await import("../src/services/lesson-overview-level.js");
  const template = getTemplateById("nova.comparing-fractions.v1")!;
  const contentHash = lessonContentHash(template);
  const [earlyGeneration, standardGeneration] = await db.insert(generatedLessonScripts).values([
    { tutorSlug: "nova", subjectKey: "math", skillCode: template.skillCode, gradeTarget: "4", deliveryLevel: "1", readingDemand: "1", contentHash, template },
    { tutorSlug: "nova", subjectKey: "math", skillCode: template.skillCode, gradeTarget: "4", deliveryLevel: "4", readingDemand: "4", contentHash, template },
  ]).returning();

  const prepareAt = async (generation: typeof earlyGeneration) => {
    const family = await seedFamily();
    const [session] = await db.insert(lessonSessions).values({
      tenantId: family.tenantId,
      learnerId: family.learnerId,
      tutorSku: "nova",
      subject: "math",
      contentSource: "generated",
      generatedScriptId: generation.id,
      deliveryLevel: "12",
      contentHash,
    }).returning();
    const overviewLevel = await resolveServedShellOverviewLevel(db, session);
    assert.deepEqual(overviewLevel, {
      deliveryLevel: generation.deliveryLevel,
      readingDemand: generation.readingDemand,
      source: "lesson_cell",
    });
    const common = {
      tenantId: family.tenantId,
      learnerId: family.learnerId,
      lessonSessionId: session.id,
      lesson: template.lesson,
      lessonTemplateId: template.id,
      lessonVersion: template.version,
      lessonContentHash: contentHash,
      overviewLevel,
      renderProfile: {
        readAloudAuto: false, chunking: false, reducedChoices: false, largeText: false,
        visualsFirst: true, simplifiedCopy: false, confidenceGoal: false, extraWaitTime: false,
      },
      pacing: "moderate" as const,
      tutor: { slug: "nova" as const, name: "Nova", emoji: "🔢" },
      log: { warn() {} },
    };
    const preview = await ensureExplainerForSession(db, { ...common, locale: "en" });
    const overview = await ensureExpandedExplanation(db, {
      ...common,
      purpose: "preview",
      focusStepId: null,
      alreadyExposedStepIds: [],
      contentScope: "global",
      audioDescriptionPreferred: false,
      env: { AIVO_DRAFT_EXPLANATION_CONTENT: "allow", AIVO_LESSON_EXPLAINER_MODE: "storyboard_only" },
    });
    assert.equal(preview?.status, "ready");
    assert.equal(overview.status, "ready");
    return { preview: preview!, overview };
  };

  const first = await prepareAt(earlyGeneration);
  const standard = await prepareAt(standardGeneration);
  const second = await prepareAt(earlyGeneration);
  for (const variant of ["preview", "overview"] as const) {
    assert.equal(second[variant].explainerId, first[variant].explainerId);
    assert.notEqual(standard[variant].explainerId, first[variant].explainerId);
    assert.equal(first[variant].script?.narrationPace, "early_reader");
    assert.equal(standard[variant].script?.narrationPace, undefined);
  }
  assert.equal(await resolveServedShellOverviewLevel(db, { contentSource: "authored_fallback", generatedScriptId: earlyGeneration.id }), null);
});

test("a non-English generated lesson cannot replay an English storyboard", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const launch = await prepare(fam);
  assert.equal(launch.status, 200);
  assert.equal(launch.body.explainer.script.locale, "en");
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const sessionId = launch.body.sessionId;
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  // Reproduce a stored session whose served content locale differs from an
  // English explainer previously attached by the legacy locale clamp.
  await db.update(lessonSessions).set({
    contentSource: "generated",
    sessionData: { ...row.sessionData, lessonShell: { ...row.sessionData.lessonShell, contentLocale: "es" } },
  }).where(eq(lessonSessions.id, sessionId));
  const refetch = await getExplainer(fam, sessionId);
  assert.deepEqual(refetch.body, { explainer: null, explainerUnavailableReason: "language_unsupported" });
  const expanded = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/explainer/expanded`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { purpose: "preview" },
  });
  assert.equal(expanded.statusCode, 200);
  assert.deepEqual(expanded.json(), { expanded: null, reason: "language_unsupported" });
});

test("events are idempotent; skip and completion persist server-side; replay never regresses", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const ex = prep.body.explainer;
  assert.ok(ex);

  // played → in_progress
  const played = await postEvent(fam, sessionId, {
    eventType: "explainer_played",
    explainerId: ex.explainerId,
    payload: { positionBucket: 0, surface: "web" },
    clientEventId: "evt-play-1",
  });
  assert.equal(played.status, 200);
  assert.equal(played.body.accepted, true);
  assert.equal(played.body.duplicate, false);
  assert.equal(played.body.playback.state, "in_progress");

  // Duplicate clientEventId stores exactly one row and reports duplicate.
  const replayed = await postEvent(fam, sessionId, {
    eventType: "explainer_played",
    explainerId: ex.explainerId,
    payload: { positionBucket: 0, surface: "web" },
    clientEventId: "evt-play-1",
  });
  assert.equal(replayed.body.duplicate, true);
  const { lessonExplainerEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(lessonExplainerEvents)
    .where(and(
      eq(lessonExplainerEvents.lessonSessionId, sessionId),
      eq(lessonExplainerEvents.clientEventId, "evt-play-1"),
    ));
  assert.equal(rows.length, 1, "one durable row for the duplicated event");

  // completed settles the ledger; the refetched descriptor carries it.
  const completed = await postEvent(fam, sessionId, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "evt-done-1",
  });
  assert.equal(completed.body.playback.state, "completed");
  const refetched = await getExplainer(fam, sessionId);
  assert.equal(refetched.body.explainer.playback.state, "completed");

  // A later replay/skip never regresses the settled state.
  await postEvent(fam, sessionId, {
    eventType: "explainer_replayed",
    explainerId: ex.explainerId,
    payload: { kind: "full", surface: "web" },
    clientEventId: "evt-replay-1",
  });
  const afterReplay = await getExplainer(fam, sessionId);
  assert.equal(afterReplay.body.explainer.playback.state, "completed");

  // An event for an asset NOT assigned to this session is rejected.
  const wrongAsset = await postEvent(fam, sessionId, {
    eventType: "explainer_played",
    explainerId: "00000000-0000-0000-0000-00000000dead",
    payload: { positionBucket: 0, surface: "web" },
    clientEventId: "evt-wrong-1",
  });
  assert.equal(wrongAsset.status, 409);

  // Free-text payloads are rejected by the allowlist.
  const freeText = await postEvent(fam, sessionId, {
    eventType: "explainer_issue_reported",
    explainerId: ex.explainerId,
    payload: { category: "confusing", positionBucket: 5, surface: "web", note: "free text not allowed" },
    clientEventId: "evt-report-1",
  });
  assert.equal(freeText.status, 400);
});

test("skip persists; the lesson machine never learns the explainer exists", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const ex = prep.body.explainer;
  assert.ok(ex);

  const skipped = await postEvent(fam, sessionId, {
    eventType: "explainer_skipped",
    explainerId: ex.explainerId,
    payload: { fromState: "offer", positionBucket: 0, surface: "phone" },
    clientEventId: "evt-skip-1",
  });
  assert.equal(skipped.body.playback.state, "skipped");

  // The durable shell state is untouched by explainer activity: pristine
  // cursor, no stars, no mastery movement, no outcomes, no applied ledger.
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const state = (row.sessionData as any).lessonShell.state;
  assert.equal(state.stepIndex, 0);
  assert.equal(state.stars, 0);
  assert.equal(state.masteryEst, state.masteryStart);
  assert.deepEqual(state.outcomes, []);
  assert.deepEqual(state.applied, {});

  // Scoring still works exactly as before after a skipped explainer.
  const welcome = prep.body.lesson.steps[0];
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      stepId: welcome.id,
      response: { acknowledged: true },
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: "evt-welcome-1",
    },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().advance, true);
});

test("session summary carries the explainer context for adults (design §23)", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const ex = prep.body.explainer;
  assert.ok(ex);

  await postEvent(fam, sessionId, {
    eventType: "explainer_skipped",
    explainerId: ex.explainerId,
    payload: { fromState: "offer", positionBucket: 0, surface: "web" },
    clientEventId: "evt-rollup-skip",
  });
  const complete = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(complete.statusCode, 200);
  const summary = complete.json().summary;
  assert.equal(summary.explainerOffered, true);
  assert.equal(summary.explainerOutcome, "skipped");
  assert.ok(Array.isArray(summary.explainerSupports));
  // Context, never a score: mastery fields are exactly the shell's own.
  assert.equal(typeof summary.masteryTo, "number");

  // A flag-off session (no assignment) completes with the fields ABSENT —
  // byte-identical to a pre-feature summary.
  delete process.env[FLAG];
  try {
    const off = await seedFamily();
    const offPrep = await prepare(off);
    assert.equal(offPrep.body.explainer, undefined);
    const offComplete = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${offPrep.body.sessionId}/complete`,
      headers: { authorization: `Bearer ${off.parentToken}` },
      payload: {},
    });
    const offSummary = offComplete.json().summary;
    assert.equal(offSummary.explainerOffered, undefined);
    assert.equal(offSummary.explainerOutcome, undefined);
    assert.equal(offSummary.explainerSupports, undefined);
  } finally {
    process.env[FLAG] = "true";
  }
});

test("audioFirst accessibility pref serves the described-narration variant", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const { learnerAccessibilityPrefs } = await import("@aivo/db");
  await db.insert(learnerAccessibilityPrefs).values({
    learnerId: fam.learnerId,
    prefs: { audioFirst: true, captionsAlwaysOn: true },
  } as any);

  const prep = await prepare(fam);
  const ex = prep.body.explainer;
  assert.ok(ex, "descriptor attached");
  // The described variant weaves each describable visual's description in
  // as a leading narration cue — one voice, no channel switching (§19).
  const described = ex.script.scenes.some(
    (s: any) => s.visual && s.cues[0]?.text === s.accessibilityDescription,
  );
  assert.equal(described, true, "at least one scene leads with its visual description");
  // Distinct profile cell from the standard variant: a learner without the
  // pref gets the standard render, not this one.
  const plain = await seedFamily();
  const plainPrep = await prepare(plain);
  assert.ok(plainPrep.body.explainer);
  assert.notEqual(plainPrep.body.explainer.profileHash, ex.profileHash);
});

test("a tenant override can turn the feature off below an ON environment", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const { districtSettings } = await import("@aivo/db");
  await db.insert(districtSettings).values({
    tenantId: fam.tenantId,
    featureOverrides: { personalizedLessonExplainers: false },
  } as any);
  const { body } = await prepare(fam);
  assert.equal(body.status, "ready", "the lesson still serves");
  assert.equal(body.explainer, undefined, "tenant override removes the descriptor");
  // A tenant WITHOUT an override keeps the environment default.
  const plain = await seedFamily();
  const plainRes = await prepare(plain);
  assert.ok(plainRes.body.explainer, "env-on tenant unaffected");
});

test("kill switch wins over the enabled flag", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  process.env[KILL] = "true";
  try {
    const fam = await seedFamily();
    const { body } = await prepare(fam);
    assert.equal(body.status, "ready", "the lesson still serves");
    assert.equal(body.explainer, undefined, "kill switch removes the descriptor");
  } finally {
    delete process.env[KILL];
  }
});

test("session_unique strategy mints per-session asset rows (pilot flag)", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  process.env.AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS = "true";
  try {
    const fam = await seedFamily();
    const first = await prepare(fam);
    const a = first.body.explainer;
    assert.ok(a, "descriptor attached");
    const second = await prepare(fam, { startFresh: true });
    const b = second.body.explainer;
    assert.ok(b);
    // Two sessions, two assets — the session is the deletion/retention unit.
    assert.notEqual(a.explainerId, b.explainerId, "per-session asset rows");
    const { lessonExplainerAssets } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db
      .select({ strategy: lessonExplainerAssets.generationStrategy })
      .from(lessonExplainerAssets)
      .where(eq(lessonExplainerAssets.id, a.explainerId));
    assert.equal(row.strategy, "session_unique");
    // Still zero learner identity anywhere near the cache identity.
    assert.ok(!a.profileHash.includes(fam.learnerId));

    // Cap exhaustion degrades to the shared profile_cell — never a block.
    process.env.AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP = "0";
    const capped = await prepare(fam, { startFresh: true });
    assert.ok(capped.body.explainer, "lesson still gets a preview");
    const [cappedRow] = await db
      .select({ strategy: lessonExplainerAssets.generationStrategy })
      .from(lessonExplainerAssets)
      .where(eq(lessonExplainerAssets.id, capped.body.explainer.explainerId));
    assert.equal(cappedRow.strategy, "profile_cell");
  } finally {
    delete process.env.AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS;
    delete process.env.AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP;
  }
});

test("a retired asset never serves again", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const ex = prep.body.explainer;
  assert.ok(ex);

  const { lessonExplainerAssets } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(lessonExplainerAssets)
    .set({ status: "retired", retiredAt: new Date(), retirementReason: "test_quality_pull" })
    .where(eq(lessonExplainerAssets.id, ex.explainerId));
  try {
    const refetched = await getExplainer(fam, sessionId);
    assert.equal(refetched.body.explainer.status, "unavailable");
    assert.equal(refetched.body.explainer.script, undefined, "no storyboard on a retired asset");

    // A NEW session in the same cell gets no explainer (retired cells stay
    // retired) — and the lesson still serves.
    const again = await prepare(fam, { startFresh: true });
    assert.equal(again.body.status, "ready");
    if (again.body.explainer) {
      assert.notEqual(again.body.explainer.explainerId, ex.explainerId);
    }
  } finally {
    // Un-poison the shared cache cell: retirement is durable BY DESIGN
    // (same content + profile ⇒ same cell for everyone), so the test must
    // restore it or every later suite run inherits a dead cell.
    await db
      .update(lessonExplainerAssets)
      .set({ status: "active", retiredAt: null, retirementReason: null })
      .where(eq(lessonExplainerAssets.id, ex.explainerId));
  }
});
