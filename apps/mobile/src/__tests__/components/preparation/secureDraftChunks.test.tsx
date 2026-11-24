// Runs under jest (not `npm test`): secureDraftChunks imports the
// @aivo/prelearner runtime through the babel/jest alias, which Node's
// type-stripping runner cannot resolve (same split as offline-packages.test.tsx).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createSecureDraftStorage } from "../../../lib/prelearner/secureDraftChunks";
import type { LocalDraft, RequestScope } from "@aivo/prelearner";

const s: RequestScope = {
  tenantId: "tenant",
  source: "family",
  cycleId: "cycle",
  requestId: "request",
  respondentId: "alice",
  learnerId: "child",
  role: "caregiver",
  revision: 1,
};
const sample = (v: string, scope = s): LocalDraft => ({
  base: { version: 0, cells: {}, cursor: null, scope, savedAt: null },
  cells: { q: { v } },
  cursor: "q",
});
function mock() {
  const publicRows = new Map<string, string>(),
    privateRows = new Map<string, string>();
  let generation = 0,
    failAt = -1,
    count = 0;
  const store = createSecureDraftStorage({
    metadata: {
      async getItem(k) {
        return publicRows.get(k) ?? null;
      },
      async setItem(k, v) {
        publicRows.set(k, v);
      },
      async removeItem(k) {
        publicRows.delete(k);
      },
      async getAllKeys() {
        return [...publicRows.keys()];
      },
    },
    secret: {
      async get(k) {
        return privateRows.get(k) ?? null;
      },
      async put(k, v) {
        if (++count === failAt) throw Error("Simulated keychain interruption");
        assert(Buffer.byteLength(v, "utf8") <= 1280);
        privateRows.set(k, v);
      },
      async erase(k) {
        privateRows.delete(k);
      },
    },
    async digest(s) {
      return createHash("sha256").update(s).digest("hex");
    },
    random: () => String(++generation),
  });
  return {
    store,
    publicRows,
    privateRows,
    interrupt() {
      failAt = count + 2;
    },
  };
}
test("large Unicode assessment is recoverable from secure chunks; metadata stores no raw child data", async () => {
  const { store, publicRows, privateRows } = mock(),
    v = "Private observation 🙂 ".repeat(1800);
  await store.write(s, sample(v));
  assert.equal((await store.read(s))?.cells.q.v, v);
  assert(privateRows.size > 2);
  const metadata = JSON.stringify([...publicRows.entries()]);
  for (const word of ["Private", "observation", "alice", "tenant", "child"])
    assert(!metadata.includes(word));
  await store.clearOwner("tenant", "alice");
  assert.equal(await store.read(s), null);
  assert.equal(privateRows.size, 0);
});
test("interrupted write preserves last committed answer, cleans stale chunks and can retry", async () => {
  const { store, interrupt, privateRows } = mock();
  await store.write(s, sample("first"));
  interrupt();
  await assert.rejects(() =>
    store.write(s, sample("a longer revision ".repeat(100))),
  );
  assert.equal((await store.read(s))?.cells.q.v, "first");
  assert.equal(privateRows.size, 1);
  await store.write(s, sample("new"));
  assert.equal((await store.read(s))?.cells.q.v, "new");
});
test("sign out purges the adult across tenants including interrupted generations, leaving other accounts intact", async () => {
  const { store, interrupt, publicRows, privateRows } = mock(),
    b = { ...s, respondentId: "another" };
  await store.write(s, sample("A1"));
  await store.write(
    { ...s, tenantId: "t2" },
    sample("A2", { ...s, tenantId: "t2" }),
  );
  await store.write(b, sample("B", b));
  interrupt();
  await assert.rejects(() => store.write(s, sample("long".repeat(2000))));
  await store.clearActor("alice");
  assert.equal(await store.read(s), null);
  assert.equal(await store.read({ ...s, tenantId: "t2" }), null);
  assert.equal((await store.read(b))?.cells.q.v, "B");
  assert.equal(privateRows.size, 1);
  assert.equal(publicRows.size, 2);
});
