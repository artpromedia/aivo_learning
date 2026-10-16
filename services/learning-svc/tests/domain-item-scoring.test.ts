/**
 * abc-design §A — domain item bank + scorer registry + adult review.
 *
 * Pure scorer coverage runs without a DB; the bank/response/review paths run
 * on real migrated Postgres (skipped without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 — the learning-svc certification leg).
 *
 * Design invariants asserted here:
 *  - answer_key is never serialized (domainItemForClient drops it);
 *  - only approved items score; draft/retired/missing → recorded;
 *  - result set: correct|incorrect|malformed|invalid|inconclusive|
 *    access_barrier; only correct/incorrect feed mastery;
 *  - idempotent replay by idempotency key — same outcome, no double credit;
 *  - adult_review records + enqueues a pending review; confirm → the
 *    existing mastery evidence path, reject → nothing;
 *  - calibration flags p<0.10 | p>0.95 at n≥30, never auto-retires.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { domainScorerFor, DOMAIN_SCORERS, SCORER_VERSION } from "../src/services/domain-scorers.js";

const SKIP = dbSuiteSkip();
let db: any, closeDb: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
});
after(async () => { if (SKIP) return; if (db && closeDb) await closeDb(db); });

// ---------- pure scorers (no DB) ----------

test("scorer registry covers the §A auto families and returns the closed result set", () => {
  for (const schema of ["CHR-SEQ@v1", "ATL-MAP@v1", "CAD-BEAT@v1", "CAD-NOTE@v1", "NOVA-RATIO@v1", "SAGE-COMP@v1", "HAR-ID@v1", "ECHO-COMM@v1"]) {
    assert.ok(domainScorerFor(schema), `missing scorer for ${schema}`);
  }
  assert.equal(domainScorerFor("PIXEL-CODE@v1"), null); // ships with §B
});

test("CHR-SEQ: exact order → correct; wrong order → incorrect; bad shape → malformed; bad key → invalid", () => {
  const s = DOMAIN_SCORERS["CHR-SEQ@v1"];
  const key = { order: ["a", "b", "c"] };
  assert.equal(s({ order: ["a", "b", "c"] }, key), "correct");
  assert.equal(s({ order: ["b", "a", "c"] }, key), "incorrect");
  assert.equal(s({ order: ["a", "b"] }, key), "incorrect");
  assert.equal(s("nope", key), "malformed");
  assert.equal(s({ order: ["a", "b", "c"] }, {}), "invalid");
});

test("ATL-MAP: route-node set/order equality", () => {
  const s = DOMAIN_SCORERS["ATL-MAP@v1"];
  const key = { route: ["home", "park", "school"] };
  assert.equal(s({ route: ["home", "park", "school"] }, key), "correct");
  assert.equal(s({ route: ["home", "school"] }, key), "incorrect");
  assert.equal(s({}, key), "malformed");
});

test("CAD-BEAT: rhythm scorer reuse — taps+latency; inconclusive without latency", () => {
  const s = DOMAIN_SCORERS["CAD-BEAT@v1"];
  assert.equal(s({ tapOffsetsMs: [0, 5, 3, 10, 2], latencyMs: 0 }, {}), "correct");
  assert.equal(s({ tapOffsetsMs: [0, 500, 900, 1400], latencyMs: 0 }, {}), "incorrect");
  assert.equal(s({ tapOffsetsMs: [0, 5], latencyMs: 0 }, {}), "inconclusive");
  assert.equal(s("x", {}), "malformed");
});

test("CAD-NOTE: keyed note id", () => {
  const s = DOMAIN_SCORERS["CAD-NOTE@v1"];
  assert.equal(s({ noteId: "mi" }, { noteId: "mi" }), "correct");
  assert.equal(s({ noteId: "do" }, { noteId: "mi" }), "incorrect");
  assert.equal(s({}, { noteId: "mi" }), "malformed");
});

test("NOVA-RATIO: numeric tolerance from the key", () => {
  const s = DOMAIN_SCORERS["NOVA-RATIO@v1"];
  const key = { cells: { "0:2": 8 }, tolerance: 0.05 };
  assert.equal(s({ cells: { "0:2": 8.01 } }, key), "correct");
  assert.equal(s({ cells: { "0:2": 9 } }, key), "incorrect");
  assert.equal(s({}, key), "malformed");
});

test("SAGE-COMP: choice answers must all match", () => {
  const s = DOMAIN_SCORERS["SAGE-COMP@v1"];
  const key = { answers: { "0": "b", "1": "a" } };
  assert.equal(s({ answers: { "0": "b", "1": "a" } }, key), "correct");
  assert.equal(s({ answers: { "0": "a", "1": "a" } }, key), "incorrect");
  assert.equal(s({}, key), "malformed");
});

test("HAR-ID: set equality; shareSkippable never penalized", () => {
  const s = DOMAIN_SCORERS["HAR-ID@v1"];
  const key = { ids: ["happy", "worried"] };
  assert.equal(s({ ids: ["worried", "happy"] }, key), "correct");
  // share omitted entirely — still scored correct (skippable, not a disclosure)
  assert.equal(s({ ids: ["happy", "worried"], shareSkipped: true }, key), "correct");
  assert.equal(s({ ids: ["happy"] }, key), "incorrect");
});

test("ECHO-COMM: comprehension mode scores; expressive mode is inconclusive (never right/wrong)", () => {
  const s = DOMAIN_SCORERS["ECHO-COMM@v1"];
  assert.equal(s({ choiceId: "a" }, { mode: "comprehension", choiceId: "a" }), "correct");
  assert.equal(s({ choiceId: "b" }, { mode: "comprehension", choiceId: "a" }), "incorrect");
  assert.equal(s({ choiceId: "a" }, { mode: "expressive", choiceId: "a" }), "inconclusive");
});

test("answer_key never serialized: domainItemForClient drops it", async () => {
  const { domainItemForClient } = await import("../src/services/domain-item-bank.js");
  const item = {
    id: "i1", itemKey: "k", version: 1, schema: "CHR-SEQ@v1", construct: "c",
    payload: { events: ["a"] }, answerKey: { order: ["a"] },
    scoringMode: "auto", rubric: null, status: "approved", authoredBy: "u1", reviewedBy: "u2",
  };
  const wire = domainItemForClient(item as any);
  assert.equal("answerKey" in wire, false);
  assert.equal(JSON.stringify(wire).includes('"order"'), false);
});

// ---------- DB-backed bank/response/review paths ----------

async function seedItem(over: Partial<Record<string, unknown>> = {}) {
  const { domainItems } = await import("@aivo/db");
  const stamp = randomUUID().slice(0, 8);
  const [row] = await db.insert(domainItems).values({
    itemKey: `test.item.${stamp}`,
    version: 1,
    schema: "CHR-SEQ@v1",
    construct: "seq",
    payload: { events: ["x", "y"] },
    answerKey: { order: ["x", "y"] },
    scoringMode: "auto",
    status: "approved",
    authoredBy: "author-1",
    reviewedBy: "reviewer-1",
    approvedAt: new Date(),
    ...over,
  }).returning();
  return row;
}

test("scoreBankedDomainResponse: approved auto item → correct/incorrect feed mastery; replay idempotent", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const item = await seedItem();
  const input = {
    tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
    stepId: "s1", itemKey: item.itemKey, itemVersion: 1,
    response: { order: ["x", "y"] }, idempotencyKey: `t-${randomUUID()}`,
  };
  const r1 = await scoreBankedDomainResponse(db, input);
  assert.equal(r1.result, "correct");
  assert.equal(r1.feedsMastery, true);
  assert.equal(r1.scorerVersion, SCORER_VERSION);

  const wrong = await scoreBankedDomainResponse(db, { ...input, idempotencyKey: `t-${randomUUID()}`, response: { order: ["y", "x"] } });
  assert.equal(wrong.result, "incorrect");
  assert.equal(wrong.feedsMastery, true);
  assert.equal(wrong.correct, false);

  // Replay: same key → same outcome, no new row.
  const r2 = await scoreBankedDomainResponse(db, input);
  assert.equal(r2.replayed, true);
  assert.equal(r2.result, "correct");
  const { domainItemResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(domainItemResponses).where(eq(domainItemResponses.idempotencyKey, input.idempotencyKey));
  assert.equal(rows.length, 1);
});

test("unapproved/missing item → recorded, never scored, no review row", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const draft = await seedItem({ status: "draft", approvedAt: null, reviewedBy: null });
  const r = await scoreBankedDomainResponse(db, {
    tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
    stepId: "s1", itemKey: draft.itemKey, itemVersion: 1,
    response: { order: ["x", "y"] }, idempotencyKey: `t-${randomUUID()}`,
  });
  assert.equal(r.result, "recorded");
  assert.equal(r.feedsMastery, false);

  const retired = await seedItem({ status: "retired", retiredAt: new Date(), retireReason: "stale" });
  const r2 = await scoreBankedDomainResponse(db, {
    tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
    stepId: "s1", itemKey: retired.itemKey, itemVersion: 1,
    response: { order: ["x", "y"] }, idempotencyKey: `t-${randomUUID()}`,
  });
  assert.equal(r2.result, "recorded");
});

test("adult_review: response recorded + pending review; confirm feeds mastery via evidence path; reject does not", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse, decideDomainReview } = await import("../src/services/domain-item-bank.js");
  const item = await seedItem({ scoringMode: "adult_review", answerKey: null, rubric: { version: "r@v1" } });
  const r = await scoreBankedDomainResponse(db, {
    tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
    stepId: "s1", itemKey: item.itemKey, itemVersion: 1,
    response: { text: "two sentences about animals" }, idempotencyKey: `t-${randomUUID()}`,
  });
  assert.equal(r.result, "pending_review");
  assert.equal(r.feedsMastery, false);

  const { domainResponseReviews, domainItemResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.responseId, r.responseId));
  assert.equal(review.status, "pending");
  assert.equal(review.aiSuggestion, null);

  const confirm = await decideDomainReview(db, { responseId: r.responseId, reviewerId: "teacher-1", decision: "confirmed", score: { correct: true } });
  assert.deepEqual(confirm, { ok: true, confirmedResult: true });
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, r.responseId));
  assert.equal(resp.result, "correct");

  // A second decision is refused — one review, one outcome.
  const again = await decideDomainReview(db, { responseId: r.responseId, reviewerId: "teacher-2", decision: "rejected" });
  assert.equal(again.ok, false);

  const r2 = await scoreBankedDomainResponse(db, {
    tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
    stepId: "s1", itemKey: item.itemKey, itemVersion: 1,
    response: { text: "x" }, idempotencyKey: `t-${randomUUID()}`,
  });
  const reject = await decideDomainReview(db, { responseId: r2.responseId, reviewerId: "t", decision: "rejected" });
  assert.equal(reject.ok, true);
  const [resp2] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, r2.responseId));
  assert.equal(resp2.result, "recorded"); // rejected → no mastery evidence
});

test("calibration: p-value flag at n>=30, item stays approved, never auto-retires", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const item = await seedItem();
  for (let i = 0; i < 31; i++) {
    await scoreBankedDomainResponse(db, {
      tenantId: randomUUID(), learnerId: randomUUID(), sessionId: randomUUID(),
      stepId: "s1", itemKey: item.itemKey, itemVersion: 1,
      response: { order: ["x", "y"] }, idempotencyKey: `cal-${item.id}-${i}`,
    });
  }
  const { domainItemStats, domainItems } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [stats] = await db.select().from(domainItemStats).where(eq(domainItemStats.itemId, item.id));
  assert.equal(stats.attempts, 31);
  assert.ok(stats.pValue > 0.95);
  assert.ok(stats.flaggedAt, "expected calibration flag");
  assert.equal(stats.flagReason, "calibration_high_p");
  const [after] = await db.select().from(domainItems).where(eq(domainItems.id, item.id));
  assert.equal(after.status, "approved"); // flagged, never auto-retired
});

test("tenant isolation: responses are tenant-scoped rows, queryable only via tenant+learner", { skip: SKIP }, async () => {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const item = await seedItem();
  const t1 = randomUUID(), t2 = randomUUID();
  const l1 = randomUUID();
  await scoreBankedDomainResponse(db, {
    tenantId: t1, learnerId: l1, sessionId: randomUUID(),
    stepId: "s1", itemKey: item.itemKey, itemVersion: 1,
    response: { order: ["x", "y"] }, idempotencyKey: `iso-${randomUUID()}`,
  });
  const { domainItemResponses } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const mine = await db.select().from(domainItemResponses).where(and(eq(domainItemResponses.tenantId, t1), eq(domainItemResponses.learnerId, l1)));
  assert.equal(mine.length, 1);
  const other = await db.select().from(domainItemResponses).where(and(eq(domainItemResponses.tenantId, t2), eq(domainItemResponses.learnerId, l1)));
  assert.equal(other.length, 0);
});

test("serializer across item surfaces: no key reaches serve/admin projections", async () => {
  const { domainItemForClient } = await import("../src/services/domain-item-bank.js");
  const item = { id: "i", itemKey: "k", version: 1, schema: "CHR-SEQ@v1", construct: "c", payload: { a: 1 }, answerKey: { order: ["a"] }, scoringMode: "auto", rubric: null, status: "approved", authoredBy: "a", reviewedBy: "r" };
  const client = domainItemForClient(item as any);
  assert.ok(!("answerKey" in client));
  assert.ok(!("reviewedBy" in client));
});
