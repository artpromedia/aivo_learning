import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { verifyTeacherAccess } from "../src/auth.js";

const TENANT = "33333333-3333-3333-8333-333333333333";
const TEACHER = "11111111-1111-1111-8111-111111111111";
const LEARNER = "22222222-2222-2222-8222-222222222222";

/** Fake drizzle handle: Sprint 14 routes reads through withTenantContext,
 *  so the fake also implements `transaction` handing back a tx whose
 *  `execute` absorbs SET LOCAL and whose select-chain resolves to `rows`.
 *  Drizzle query builders are thenables, so the chain resolves to `rows`
 *  both at `.limit()` and when awaited directly (the C01 canonical teacher
 *  decision reads the grant + link rows without a limit). */
function fakeDb(rows: unknown[]) {
  const chain: any = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: async () => rows,
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
    execute: async () => ({}),
  };
  chain.transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(chain);
  return chain;
}

/** db whose use throws — proves the guard short-circuits before any query. */
function explodingDb() {
  return {
    select() {
      throw new Error("db should not be touched");
    },
    transaction() {
      throw new Error("db should not be touched");
    },
  } as any;
}

describe("verifyTeacherAccess", () => {
  it("returns false for non-UUID inputs without querying the db", async () => {
    assert.equal(await verifyTeacherAccess(explodingDb(), TENANT, "not-a-uuid", LEARNER), false);
    assert.equal(await verifyTeacherAccess(explodingDb(), TENANT, TEACHER, "nope"), false);
  });

  it("returns true when an ACCEPTED learner_teachers row exists", async () => {
    const db = fakeDb([{ id: "lt_1", status: "ACCEPTED" }]);
    assert.equal(await verifyTeacherAccess(db, TENANT, TEACHER, LEARNER), true);
  });

  it("returns false when the only rows are a REVOKED / EXPIRED / SUSPENDED relationship (C01 tombstones)", async () => {
    for (const row of [
      { id: "g_1", status: "REVOKED", relationship: "parent_invited_teacher" },
      { id: "g_2", status: "EXPIRED", relationship: "parent_invited_teacher" },
      { id: "g_3", status: "SUSPENDED", relationship: "parent_invited_teacher" },
      { id: "g_4", status: "ACCEPTED", relationship: "parent_invited_teacher", expiresAt: new Date(Date.now() - 1000) },
    ]) {
      assert.equal(await verifyTeacherAccess(fakeDb([row]), TENANT, TEACHER, LEARNER), false, JSON.stringify(row));
    }
  });

  it("returns false when no link row is found", async () => {
    const db = fakeDb([]);
    assert.equal(await verifyTeacherAccess(db, TENANT, TEACHER, LEARNER), false);
  });

  it("returns false (does not throw) when the query rejects", async () => {
    const chain: any = {
      execute: async () => ({}),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              throw new Error("connection lost");
            },
          }),
        }),
      }),
    };
    const db: any = { ...chain, transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(chain) };
    assert.equal(await verifyTeacherAccess(db, TENANT, TEACHER, LEARNER), false);
  });
});
