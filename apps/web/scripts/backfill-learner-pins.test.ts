/**
 * §5 — learner-PIN backfill core. Verifies migration accounting and that the
 * local pin_hash is cleared on commit only when the import succeeded (so a
 * failed learner keeps its hash for the read-fallback + a later retry).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { isNull } from "drizzle-orm";
import { createTestDb, type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin } from "@/server/core/learner-pin";
import { backfillLearnerPins, coverageComplete, type BackfillDeps } from "./backfill-learner-pins";

let db: Db;

async function seedLearner(firstName: string, pin: string | null): Promise<string> {
  const [r] = await db
    .insert(learners)
    .values({
      tenantId: "tenant-x",
      firstName,
      lastName: "T",
      pinHash: pin ? await hashPin(pin) : null,
    } as typeof learners.$inferInsert)
    .returning({ id: learners.id });
  return r.id;
}

beforeEach(async () => {
  db = await createTestDb();
});

describe("backfillLearnerPins", () => {
  it("dry-run reports the delta and writes nothing", async () => {
    await seedLearner("Mia", "1234");
    await seedLearner("Leo", "5678");
    await seedLearner("NoPin", null); // excluded (pin_hash is null)

    const deps: BackfillDeps = { importCredential: async () => ({ ok: true, imported: true, status: 200 }) };
    const res = await backfillLearnerPins(db as never, deps, { commit: false });

    expect(res.scanned).toBe(2);
    expect(res.imported).toBe(2);
    expect(res.cleared).toBe(0); // dry-run writes nothing
    const stillSet = await db.select({ id: learners.id }).from(learners).where(isNull(learners.pinHash));
    expect(stillSet.length).toBe(1); // only the NoPin learner
  });

  it("commit imports, clears the local hash, and counts already-present vs failed", async () => {
    const a = await seedLearner("A", "1111"); // imported
    const b = await seedLearner("B", "2222"); // already present in identity
    const c = await seedLearner("C", "3333"); // import fails

    const deps: BackfillDeps = {
      importCredential: async (learnerId) => {
        if (learnerId === a) return { ok: true, imported: true, status: 200 };
        if (learnerId === b) return { ok: true, imported: false, status: 200 };
        return { ok: false, status: 502 };
      },
    };
    const res = await backfillLearnerPins(db as never, deps, { commit: true });

    expect(res.scanned).toBe(3);
    expect(res.imported).toBe(1);
    expect(res.alreadyPresent).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.cleared).toBe(2); // a + b cleared; c kept
    expect(res.failures).toEqual([{ learnerId: c, status: 502 }]);

    // a + b have their local hash nulled; c keeps it for the read-fallback/retry.
    const cleared = await db.select({ id: learners.id }).from(learners).where(isNull(learners.pinHash));
    const clearedIds = cleared.map((r) => r.id).sort();
    expect(clearedIds).toEqual([a, b].sort());
  });

  it("is idempotent — a second commit run finds nothing left to migrate", async () => {
    await seedLearner("Solo", "4242");
    const deps: BackfillDeps = { importCredential: async () => ({ ok: true, imported: true, status: 200 }) };
    await backfillLearnerPins(db as never, deps, { commit: true });
    const second = await backfillLearnerPins(db as never, deps, { commit: true });
    expect(second.scanned).toBe(0);
  });
});

describe("coverageComplete (WS2 migration proof)", () => {
  it("is true when every legacy PIN imported/confirmed (0 failures)", async () => {
    await seedLearner("A", "1111");
    await seedLearner("B", "2222");
    const deps: BackfillDeps = { importCredential: async () => ({ ok: true, imported: true, status: 200 }) };
    const res = await backfillLearnerPins(db as never, deps, { commit: false });
    expect(coverageComplete(res)).toBe(true);
  });

  it("is true when there are no legacy PINs left to migrate (scanned=0)", async () => {
    await seedLearner("NoPin", null);
    const deps: BackfillDeps = { importCredential: async () => ({ ok: true, imported: true, status: 200 }) };
    const res = await backfillLearnerPins(db as never, deps, { commit: false });
    expect(res.scanned).toBe(0);
    expect(coverageComplete(res)).toBe(true);
  });

  it("is FALSE when any learner cannot be confirmed in identity-svc (404 not-found)", async () => {
    const good = await seedLearner("Good", "1111");
    await seedLearner("Orphan", "2222"); // not in identity → 404
    const deps: BackfillDeps = {
      importCredential: async (id) =>
        id === good ? { ok: true, imported: true, status: 200 } : { ok: false, status: 404 },
    };
    const res = await backfillLearnerPins(db as never, deps, { commit: false });
    expect(res.failed).toBe(1);
    expect(coverageComplete(res)).toBe(false);
  });
});
