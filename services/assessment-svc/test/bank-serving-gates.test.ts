/**
 * Bank serving gates (AIVO-P0-06 follow-through, G1 machinery):
 *
 *   1. VERSION SELECTION — latest frozen APPROVED wins. The old query ordered
 *      ASCENDING and took the first row, so the moment v2 existed it would
 *      have served the OLDEST bank forever.
 *   2. REVIEW GATE — a frozen-but-pending bank (AI-authored items awaiting
 *      human curriculum review) never serves in production/staging; dev/test
 *      fall back loudly.
 *   3. GRADE-WINDOW SELECTION — with a full K-12 bank, a learner's draw is
 *      bounded to +/-3 grades of their band: a 9th grader must never be
 *      served a kindergarten counting item.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { assessmentBankVersions, assessmentBankItems } from "@aivo/db";
import {
  buildBaselineSnapshotFromDb,
  loadFrozenBank,
  clearBankCacheForTest,
} from "../src/services/assessment-bank-db.js";

const originalEnv = process.env.NODE_ENV;

beforeEach(() => clearBankCacheForTest());
afterEach(() => {
  process.env.NODE_ENV = originalEnv;
  clearBankCacheForTest();
});

/** Minimal thenable-chain fake for the two drizzle queries the loader runs. */
function fakeDb(versions: any[], itemsByVersionId: Record<string, any[]>) {
  return {
    select() {
      return {
        from(table: unknown) {
          if (table === assessmentBankVersions) {
            return {
              where() {
                return {
                  orderBy() {
                    // mirror `desc(version)` — lexicographic desc works for vN.N.N
                    return Promise.resolve(
                      [...versions].sort((a, b) => (a.version < b.version ? 1 : -1)),
                    );
                  },
                };
              },
            };
          }
          if (table === assessmentBankItems) {
            return {
              where: (cond: any) => {
                // the loader queries by bankVersionId equality; our fake keys on it
                void cond;
                return Promise.resolve(itemsByVersionId[lastRequestedVersionId] ?? []);
              },
            };
          }
          throw new Error("unexpected table");
        },
      };
    },
  } as any;
}

// The loader reads version.id from whichever version row it picked; capture it
// through a getter so the item query can answer for the right version.
let lastRequestedVersionId = "";
function versionRow(id: string, version: string, reviewState: string) {
  return {
    get id() {
      lastRequestedVersionId = id;
      return id;
    },
    version,
    reviewState,
    frozen: true,
    contentHash: `sha256:${id}`,
  };
}

function bankItem(itemKey: string, subject: string, gradeBand: string, b: number) {
  return {
    itemKey,
    subject,
    skillId: `${subject}.x.${gradeBand.toLowerCase()}`,
    gradeBand,
    surface: "multiple_choice",
    prompt: `Prompt ${itemKey}`,
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
      { id: "c", label: "3" },
      { id: "d", label: "4" },
    ],
    answerKey: "a",
    hints: [],
    modalities: ["visual"],
    lightReading: false,
    irtA: 1.0,
    irtB: b,
  };
}

test("serves the LATEST approved frozen version, not the oldest", async () => {
  process.env.NODE_ENV = "staging";
  const db = fakeDb(
    [versionRow("v1id", "v1.0.0", "approved"), versionRow("v2id", "v2.0.0", "approved")],
    { v1id: [bankItem("old-1", "math", "3", 0)], v2id: [bankItem("new-1", "math", "3", 0)] },
  );
  const bank = await loadFrozenBank(db);
  assert.equal(bank!.version, "v2.0.0");
  assert.equal(bank!.items[0].itemKey, "new-1");
});

test("a pending-review bank NEVER serves in production/staging", async () => {
  process.env.NODE_ENV = "staging";
  const db = fakeDb(
    [versionRow("v1id", "v1.0.0", "approved"), versionRow("v2id", "v2.0.0", "pending_review")],
    { v1id: [bankItem("old-1", "math", "3", 0)], v2id: [bankItem("new-1", "math", "3", 0)] },
  );
  const bank = await loadFrozenBank(db);
  // The approved v1 serves; the pending v2 is pinned for review, not served.
  assert.equal(bank!.version, "v1.0.0");
});

test("ONLY pending versions in production → no bank (fail closed upstream)", async () => {
  process.env.NODE_ENV = "production";
  const db = fakeDb([versionRow("v2id", "v2.0.0", "pending_review")], {
    v2id: [bankItem("new-1", "math", "3", 0)],
  });
  assert.equal(await loadFrozenBank(db), null);
  await assert.rejects(
    () => buildBaselineSnapshotFromDb(db, { learnerId: "l1", gradeBand: "3" }),
    /no frozen assessment bank/,
  );
});

test("dev/test falls back to the pending bank (loudly) so it stays exercisable", async () => {
  process.env.NODE_ENV = "test";
  const db = fakeDb([versionRow("v2id", "v2.0.0", "pending_review")], {
    v2id: [bankItem("new-1", "math", "3", 0)],
  });
  const bank = await loadFrozenBank(db);
  assert.equal(bank!.version, "v2.0.0");
});

test("grade-window selection: a 9th grader is never served a K item", async () => {
  process.env.NODE_ENV = "test";
  // Full-spread bank: math + reading at K, 3, 6, 8, 9, 10, 12 (4 items each
  // cell) so both the adequacy gate and the window have plenty to work with.
  const items: any[] = [];
  for (const subject of ["math", "reading"]) {
    for (const grade of ["K", "3", "6", "8", "9", "10", "12"]) {
      for (let i = 0; i < 4; i++) {
        const g = grade === "K" ? 0 : Number(grade);
        items.push(bankItem(`${subject}-${grade.toLowerCase()}-item-${i}`, subject, grade, (g - 4) * 0.55));
      }
    }
  }
  const db = fakeDb([versionRow("v2id", "v2.0.0", "approved")], { v2id: items });

  const snapshot = await buildBaselineSnapshotFromDb(db, { learnerId: "learner-9", gradeBand: "9" });
  assert.ok(snapshot);
  const served = snapshot!.items.map((i) => i.baseline.id);
  assert.ok(served.length > 0);
  for (const key of served) {
    const grade = key.split("-")[1];
    const g = grade === "k" ? 0 : Number(grade);
    assert.ok(Math.abs(g - 9) <= 3, `grade-9 learner drew out-of-window item ${key}`);
  }
});

test("an ungraded learner keeps the whole bank in scope (no window to apply)", async () => {
  process.env.NODE_ENV = "test";
  const items = [
    ...Array.from({ length: 5 }, (_, i) => bankItem(`math-k-a-${i}`, "math", "K", -2)),
    ...Array.from({ length: 5 }, (_, i) => bankItem(`reading-12-a-${i}`, "reading", "12", 4)),
  ];
  const db = fakeDb([versionRow("v2id", "v2.0.0", "approved")], { v2id: items });
  const snapshot = await buildBaselineSnapshotFromDb(db, { learnerId: "l1", gradeBand: null });
  assert.ok(snapshot);
  const subjects = new Set(snapshot!.items.map((i) => i.baseline.subjectId));
  assert.deepEqual([...subjects].sort(), ["math", "reading"]);
});
