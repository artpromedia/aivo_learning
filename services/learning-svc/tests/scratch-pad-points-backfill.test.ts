import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { rmSync } from "node:fs";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const localDir = join(tmpdir(), `scratch-pad-backfill-${randomUUID()}`);
const originalDir = process.env.SCRATCH_PAD_LOCAL_DIR;

before(() => {
  process.env.SCRATCH_PAD_LOCAL_DIR = localDir;
});

after(() => {
  if (originalDir === undefined) delete process.env.SCRATCH_PAD_LOCAL_DIR;
  else process.env.SCRATCH_PAD_LOCAL_DIR = originalDir;
  rmSync(localDir, { recursive: true, force: true });
});

test("backfill planner counts inline points in an in-memory scratch-pad store", async () => {
  const { InMemoryScratchPadStore } = await import(
    "../src/services/scratch-pad-store.js"
  );
  const { planScratchPadPointsBackfill } = await import(
    "../scripts/scratch-pad-points-backfill.js"
  );
  const store = new InMemoryScratchPadStore();
  const session = await store.createSession({
    id: randomUUID(),
    tenantId: randomUUID(),
    learnerId: randomUUID(),
    mode: "math_grid",
    template: "math_grid",
    pageId: randomUUID(),
  });
  const page = store.pages.get([...store.pages.keys()][0]);
  page.strokesJson = [{ tool: "pencil", points: [{ x: 987.654, y: 2, t: 0 }] }];
  const payload = {
    schemaVersion: 1,
    sessionId: session.id,
    pageId: page.id,
    seq: 1,
    strokes: [{ x: 987.654, y: 2, t: 0 }],
    objects: [],
    removedStrokeIds: [],
    removedObjectIds: [],
    clientClock: "2026-01-01T00:00:01.000Z",
  };
  store.ledger.push({
    id: randomUUID(),
    sessionId: session.id,
    pageId: page.id,
    seq: 1,
    payloadJson: payload,
    payloadDigest: "legacy",
  });
  const plan = planScratchPadPointsBackfill(
    [...store.pages.values()],
    store.ledger,
  );
  assert.equal(plan.pages, 1);
  assert.equal(plan.ledgerRows, 1);
  assert.ok(plan.bytes > 0);
});

test(
  "page-scoped backfill is dry-run by default, applies idempotently in a local DB transaction",
  { skip: SKIP },
  async () => {
    const dbMod = await import("@aivo/db");
    const { computePayloadDigest } = await import(
      "../src/services/scratch-pad-store.js"
    );
    const { isPointsRef } = await import("../src/services/scratch-pad-points.js");
    const { runScratchPadPointsBackfill } = await import(
      "../scripts/scratch-pad-points-backfill.js"
    );
    const db = dbMod.createDb(process.env.DATABASE_URL!);
    const sessionId = randomUUID();
    const pageId = randomUUID();
    const tenantId = randomUUID();
    const learnerId = randomUUID();
    const stroke = {
      tool: "pencil",
      points: [{ x: 987.654, y: 2, t: 0 }],
    };
    const payload = {
      schemaVersion: 1,
      sessionId,
      pageId,
      seq: 1,
      strokes: [stroke],
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
    };
    try {
      await db.insert(dbMod.scratchPadSessions).values({
        id: sessionId,
        tenantId,
        learnerId,
        mode: "math_grid",
        template: "math_grid",
      } as any);
      await db.insert(dbMod.scratchPadPages).values({
        id: pageId,
        sessionId,
        tenantId,
        strokesJson: [stroke],
        objectsJson: [],
      } as any);
      await db.insert(dbMod.scratchPadStrokes).values({
        id: randomUUID(),
        sessionId,
        pageId,
        tenantId,
        seq: 1,
        payloadJson: payload,
        payloadDigest: computePayloadDigest(payload as any),
        strokeCount: 1,
      } as any);

      const dryRun = await runScratchPadPointsBackfill(db, { pageIds: [pageId] });
      assert.equal(dryRun.pages, 1);
      assert.equal(dryRun.ledgerRows, 1);
      assert.ok(dryRun.bytes > 0);
      assert.ok(Array.isArray((await db.select().from(dbMod.scratchPadPages).where(
        eq(dbMod.scratchPadPages.id, pageId),
      ))[0].strokesJson));

      const applied = await runScratchPadPointsBackfill(db, {
        apply: true,
        pageIds: [pageId],
      });
      assert.deepEqual(applied, dryRun);
      const [storedPage] = await db
        .select()
        .from(dbMod.scratchPadPages)
        .where(eq(dbMod.scratchPadPages.id, pageId));
      const [storedLedger] = await db
        .select()
        .from(dbMod.scratchPadStrokes)
        .where(eq(dbMod.scratchPadStrokes.pageId, pageId));
      assert.equal(isPointsRef(storedPage.strokesJson), true);
      assert.deepEqual(storedPage.objectsJson, []);
      assert.equal(isPointsRef(storedLedger.payloadJson), true);
      assert.doesNotMatch(JSON.stringify([storedPage, storedLedger]), /987\.654|"points"\s*:/);

      const replay = await runScratchPadPointsBackfill(db, {
        apply: true,
        pageIds: [pageId],
      });
      assert.deepEqual(replay, { pages: 0, ledgerRows: 0, bytes: 0 });
    } finally {
      await db.delete(dbMod.scratchPadStrokes).where(eq(dbMod.scratchPadStrokes.pageId, pageId));
      await db.delete(dbMod.scratchPadPages).where(eq(dbMod.scratchPadPages.id, pageId));
      await db.delete(dbMod.scratchPadSessions).where(eq(dbMod.scratchPadSessions.id, sessionId));
      await dbMod.closeDb(db);
    }
  },
);
