/**
 * Sprint 3 (production readiness) — AAC symbol-board construction.
 *
 * Verifies buildSymbolBoard against a real Postgres: the board is anchored by
 * curated core vocabulary (never empty), is idempotent across calls, includes
 * fringe words, and resolves symbol image URLs. Skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
process.env.AAC_SYMBOL_BASE_URL ??= "https://symbols.example.test/mulberry";

async function ctx() {
  const { createDb, learners, aacVocabulary } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { buildSymbolBoard, ensureCoreVocabulary } = await import("../src/lib/aac-board.js");
  return { db, learners, aacVocabulary, buildSymbolBoard, ensureCoreVocabulary };
}

/**
 * The `learners` table has NOT NULL foreign keys to `tenants` / `users`
 * (tenantId, userId, parentId) plus a NOT NULL `name`, so `values({})` is
 * not a valid bootstrap — Postgres rejects it with a tenant_id null
 * violation. Seed the minimum graph (tenant + parent user + learner user)
 * so the AAC board logic can attach to a real learner row.
 */
async function seedLearner(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `aac-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: `aac-parent-${stamp}`,
      email: `aac-parent-${stamp}@test.local`,
      role: "PARENT",
    } as any)
    .returning();
  const [luser] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: `aac-learner-${stamp}`,
      email: `aac-learner-${stamp}@test.local`,
      role: "LEARNER",
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: t.id,
      userId: luser.id,
      parentId: parent.id,
      name: `AAC Test Learner ${stamp}`,
    } as any)
    .returning();
  return { learner, tenant: t, parent, luser };
}

async function cleanupLearner(
  db: any,
  ids: { learner: { id: string }; tenant: { id: string }; parent: { id: string }; luser: { id: string } },
) {
  const { learners, users, tenants } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    await db.delete(learners).where(eq(learners.id, ids.learner.id));
  } catch {
    /* ignore */
  }
  try {
    await db.delete(users).where(eq(users.id, ids.luser.id));
    await db.delete(users).where(eq(users.id, ids.parent.id));
  } catch {
    /* ignore */
  }
  try {
    await db.delete(tenants).where(eq(tenants.id, ids.tenant.id));
  } catch {
    /* ignore */
  }
}

test("buildSymbolBoard anchors a board with core vocabulary", { skip: SKIP }, async () => {
  const { db, learners, aacVocabulary, buildSymbolBoard } = await ctx();
  const { eq } = await import("drizzle-orm");
  const ids = await seedLearner(db);
  const learner = ids.learner;
  try {
    const board = await buildSymbolBoard(db, learner.id, "en");
    assert.ok(board.items.length >= 16, "core board has at least 16 words");
    assert.equal(board.locale, "en");
    assert.ok(board.grid.rows > 0 && board.grid.cols > 0);
    const want = board.items.find((i) => i.label === "want");
    assert.ok(want, "core word 'want' present");
    assert.match(want!.imageUrl, /want\.svg$/);

    // Idempotent: a second build does not duplicate the core rows.
    const board2 = await buildSymbolBoard(db, learner.id, "en");
    assert.equal(board2.items.length, board.items.length);
    const rows = await db
      .select()
      .from(aacVocabulary)
      .where(eq(aacVocabulary.learnerId, learner.id));
    assert.equal(rows.length, board.items.length);
  } finally {
    await cleanupLearner(db, ids);
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  }
});

test("buildSymbolBoard includes fringe words layered on core", { skip: SKIP }, async () => {
  const { db, learners, aacVocabulary, buildSymbolBoard } = await ctx();
  const ids = await seedLearner(db);
  const learner = ids.learner;
  try {
    // Seed core first, then add a fringe word.
    await buildSymbolBoard(db, learner.id, "en");
    await db.insert(aacVocabulary).values({
      learnerId: learner.id,
      locale: "en",
      label: "dinosaur",
      symbolKey: "dinosaur",
      kind: "fringe",
      gridRow: 4,
      gridCol: 0,
    });
    const board = await buildSymbolBoard(db, learner.id, "en");
    const fringe = board.items.find((i) => i.label === "dinosaur");
    assert.ok(fringe, "fringe word present on the board");
    assert.ok(board.grid.rows >= 5, "grid grew to fit the fringe row");
  } finally {
    await cleanupLearner(db, ids);
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  }
});

test("a Spanish request is served the English board labelled as English until the Spanish set passes a separate agent review (AT1, amended D13)", { skip: SKIP }, async () => {
  const { db, aacVocabulary, buildSymbolBoard } = await ctx();
  const { eq } = await import("drizzle-orm");
  const ids = await seedLearner(db);
  try {
    delete process.env.AIVO_FEATURE_AAC_UNREVIEWED_CORE_VOCABULARY;
    const board = await buildSymbolBoard(db, ids.learner.id, "es");
    assert.equal(board.locale, "en");
    assert.deepEqual(
      { served: board.language.locale, fallback: board.language.fallbackToEnglish, requested: board.language.requestedLocale },
      { served: "en", fallback: true, requested: "es" },
    );
    const rows = await db.select().from(aacVocabulary).where(eq(aacVocabulary.learnerId, ids.learner.id));
    assert.ok(rows.every((r: any) => r.locale === "en"), "English labels are never stored under es");
    for (const key of ["hurt", "bathroom", "sick", "scared", "break", "too_loud", "all_done"]) {
      assert.ok(board.items.some((i) => i.id === key), `safety word ${key} on the board`);
    }

    process.env.AIVO_FEATURE_AAC_UNREVIEWED_CORE_VOCABULARY = "true";
    const seededAt = new Date("2026-01-01T00:00:00Z");
    const prior = { learnerId: ids.learner.id, locale: "es", kind: "core", createdAt: seededAt, updatedAt: seededAt };
    await db.insert(aacVocabulary).values([
      { ...prior, symbolKey: "sick", label: "enfermo / sick", gridRow: 4, gridCol: 2 },
      { ...prior, symbolKey: "want", label: "quiero algo", gridRow: 0, gridCol: 2, updatedAt: new Date("2026-02-01T00:00:00Z") },
    ]);
    const es = await buildSymbolBoard(db, ids.learner.id, "es-US");
    assert.equal(es.locale, "es");
    assert.equal(es.language.reviewStatus, "pending_agent_review");
    assert.equal(es.items.find((i) => i.id === "hurt")?.safetyGloss, "hurt");
    assert.equal(es.items.find((i) => i.id === "all_done")?.safetyGloss, "all done");
    assert.equal(es.items.find((i) => i.id === "sick")?.label, "me siento mal");
    assert.equal(es.items.find((i) => i.id === "want")?.label, "quiero algo");
    const saved = await db.select().from(aacVocabulary).where(eq(aacVocabulary.learnerId, ids.learner.id));
    assert.equal(saved.find((row: any) => row.locale === "es" && row.symbolKey === "sick")?.label, "me siento mal");
  } finally {
    delete process.env.AIVO_FEATURE_AAC_UNREVIEWED_CORE_VOCABULARY;
    await cleanupLearner(db, ids);
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  }
});

test("the board follows the communication language, not the instruction language (SL5)", async () => {
  const { aacBoardLocale } = await import("../src/routes/language-profile.js");
  assert.equal(aacBoardLocale({ communication: "es", preferred: "en", primary: "en" }), "es");
  assert.equal(aacBoardLocale({ communication: null, preferred: "en", primary: "es" }), "en");
});
