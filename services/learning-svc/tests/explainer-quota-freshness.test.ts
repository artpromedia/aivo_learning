/**
 * A2 explainer hardening remainder (GL-A2-2/3/4/6) — DB-backed:
 *
 *  - quota is an atomic per-(day, tenant) reservation ledger: concurrent
 *    serves can never jointly exceed the cap, degradation releases the
 *    never-consumed slot, and tenants do not share a global pool;
 *  - the freshness rewrite is version-CAS'd and leaves an append-only
 *    `explainer_assignment_replaced` history event carrying the replaced
 *    revision;
 *  - every serve decision writes a durable receipt (strategy, cache hit,
 *    quota degradation, outcome).
 *
 * Runs against the real database (no mocks): provisionTestDatabase.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

/** Minimal composable lesson (mirrors lesson-media's nova fixture shape). */
const LESSON = {
  title: "Comparing fractions",
  objective: "Learn to tell which of two fractions is bigger.",
  why: "Sharing fairly means knowing which piece is bigger.",
  already: ["Sharing fairly"],
  byEnd: "By the end, you'll be able to tell which fraction is bigger.",
  skillCode: "3.NF.d",
  nextUp: "Adding fractions",
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "s2",
      stage: "learn",
      kind: "teach",
      prompt: "A fraction has two numbers.",
      title: "The big idea",
      chunks: ["The bottom number tells how many equal pieces."],
      hints: [],
    },
    {
      id: "s3",
      stage: "guided",
      kind: "guided",
      prompt: "Which is bigger — one half or one fourth?",
      choices: [
        { t: "One half", correct: true },
        { t: "One fourth", correct: false },
      ],
      feedbackRight: "Yes — one half is bigger.",
      hints: [],
    },
  ],
} as any;

function argsFor(overrides: Record<string, unknown> = {}) {
  return {
    lesson: LESSON,
    lessonTemplateId: "tmpl-frac-1",
    lessonVersion: 1,
    lessonContentHash: "sha256:" + "a".repeat(64),
    renderProfile: { fontScale: 1, motionReduced: false, visualDensity: "standard" } as any,
    pacing: "moderate" as const,
    locale: "en",
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" } as any,
    accessibility: { audioDescriptionPreferred: false },
    log: { info() {}, warn() {} },
    ...overrides,
  };
}

test("quota ledger: cap is enforced atomically per tenant and degrades honestly", { skip: SKIP }, async () => {
  const { provisionTestDatabase, lessonExplainerDailyQuota, lessonExplainerServeReceipts } =
    await import("@aivo/db");
  const { ensureExplainerForSession } = await import("../src/services/lesson-explainer.js");
  const { eq } = await import("drizzle-orm");
  const { db, teardown } = await provisionTestDatabase();
  const { randomUUID } = await import("node:crypto");
  process.env.AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS = "1";
  process.env.AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP = "2";
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  try {
    // Three CONCURRENT serves for tenant A under a cap of 2: exactly two may
    // reserve session_unique; the third degrades to the shared cell.
    const serves = await Promise.all(
      [1, 2, 3].map((i) =>
        ensureExplainerForSession(db, argsFor({
          tenantId: tenantA,
          learnerId: randomUUID(),
          lessonSessionId: randomUUID(),
        }) as any),
      ),
    );
    assert.ok(serves.every(Boolean), "every session still gets a preview");
    const [ledgerA] = await db
      .select()
      .from(lessonExplainerDailyQuota)
      .where(eq(lessonExplainerDailyQuota.tenantId, tenantA));
    assert.equal(ledgerA.used, 2, "reservations never exceed the cap");

    const receipts = await db
      .select()
      .from(lessonExplainerServeReceipts)
      .where(eq(lessonExplainerServeReceipts.tenantId, tenantA));
    assert.equal(receipts.length, 3, "every serve decision leaves a receipt");
    const degraded = receipts.filter((r: any) => r.quotaDegraded);
    assert.equal(degraded.length, 1, "exactly one serve degraded");
    assert.equal(degraded[0].strategy, "profile_cell");

    // Tenant B has its OWN pool — not starved by tenant A.
    const serveB = await ensureExplainerForSession(db, argsFor({
      tenantId: tenantB,
      learnerId: randomUUID(),
      lessonSessionId: randomUUID(),
    }) as any);
    assert.ok(serveB);
    const [ledgerB] = await db
      .select()
      .from(lessonExplainerDailyQuota)
      .where(eq(lessonExplainerDailyQuota.tenantId, tenantB));
    assert.equal(ledgerB.used, 1, "tenant pools are independent");
  } finally {
    delete process.env.AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS;
    delete process.env.AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP;
    await teardown();
  }
});

test("freshness rewrite: CAS'd re-point leaves an append-only history event", { skip: SKIP }, async () => {
  const { provisionTestDatabase, lessonExplainerEvents, lessonSessionExplainers } =
    await import("@aivo/db");
  const { ensureExplainerForSession } = await import("../src/services/lesson-explainer.js");
  const { eq } = await import("drizzle-orm");
  const { db, teardown } = await provisionTestDatabase();
  const { randomUUID } = await import("node:crypto");
  const tenantId = randomUUID();
  const learnerId = randomUUID();
  const sessionId = randomUUID();
  try {
    const first = await ensureExplainerForSession(db, argsFor({
      tenantId, learnerId, lessonSessionId: sessionId,
      lessonContentHash: "sha256:" + "b".repeat(64),
    }) as any);
    assert.ok(first);

    // The lesson content changes under the session → the assignment
    // re-points, playback resets, and the REPLACED revision is preserved.
    const second = await ensureExplainerForSession(db, argsFor({
      tenantId, learnerId, lessonSessionId: sessionId,
      lessonContentHash: "sha256:" + "c".repeat(64),
    }) as any);
    assert.ok(second);

    const [assignment] = await db
      .select()
      .from(lessonSessionExplainers)
      .where(eq(lessonSessionExplainers.lessonSessionId, sessionId));
    assert.equal(assignment.lessonContentHash, "sha256:" + "c".repeat(64));
    assert.equal(assignment.version, 2, "the CAS'd rewrite bumped the version");

    const history = await db
      .select()
      .from(lessonExplainerEvents)
      .where(eq(lessonExplainerEvents.lessonSessionId, sessionId));
    const replaced = history.filter((e: any) => e.eventType === "explainer_assignment_replaced");
    assert.equal(replaced.length, 1, "the replaced revision left a durable trail");
    const payload = replaced[0].payload as any;
    assert.equal(payload.previousContentHash, "sha256:" + "b".repeat(64));
    assert.equal(payload.newContentHash, "sha256:" + "c".repeat(64));
    assert.equal(payload.reason, "lesson_content_changed");
  } finally {
    await teardown();
  }
});

test("unchanged content is a stable no-op (same assignment, no history)", { skip: SKIP }, async () => {
  const { provisionTestDatabase, lessonExplainerEvents, lessonSessionExplainers } =
    await import("@aivo/db");
  const { ensureExplainerForSession } = await import("../src/services/lesson-explainer.js");
  const { eq } = await import("drizzle-orm");
  const { db, teardown } = await provisionTestDatabase();
  const { randomUUID } = await import("node:crypto");
  const tenantId = randomUUID();
  const sessionId = randomUUID();
  try {
    const hash = "sha256:" + "d".repeat(64);
    await ensureExplainerForSession(db, argsFor({
      tenantId, learnerId: randomUUID(), lessonSessionId: sessionId, lessonContentHash: hash,
    }) as any);
    await ensureExplainerForSession(db, argsFor({
      tenantId, learnerId: randomUUID(), lessonSessionId: sessionId, lessonContentHash: hash,
    }) as any);
    const [assignment] = await db
      .select()
      .from(lessonSessionExplainers)
      .where(eq(lessonSessionExplainers.lessonSessionId, sessionId));
    assert.equal(assignment.version, 1, "no rewrite for unchanged content");
    const history = await db
      .select()
      .from(lessonExplainerEvents)
      .where(eq(lessonExplainerEvents.lessonSessionId, sessionId));
    assert.equal(
      history.filter((e: any) => e.eventType === "explainer_assignment_replaced").length,
      0,
    );
  } finally {
    await teardown();
  }
});
