import { test } from "node:test";
import assert from "node:assert/strict";
import { BrainCorrectionOutbox, type KeyValueStore } from "../lib/brainCorrectionOutbox.ts";

function device() {
  const bag = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(k) { return bag.get(k) ?? null; },
    async setItem(k, v) { bag.set(k, v); },
    async removeItem(k) { bag.delete(k); },
  };
  return (account: string | null) => new BrainCorrectionOutbox(store, undefined, undefined, {
    accountScope: () => account,
  });
}

const correction = {
  learnerId: "learner", fieldPath: "supports", correctedValue: "quiet breaks",
  brainProfileId: "profile", profileRevision: 4,
};

test("replay preserves the profile the parent saw, including after restart", async () => {
  const open = device();
  await open("parent").enqueue(correction);
  let body: unknown;
  await open("parent").flush({
    apiBase: "https://api.test",
    fetchFn: async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({ code: "stale_profile_revision" }, { status: 409 });
    },
  });
  assert.deepEqual(body, { fieldPath: "supports", correctedValue: "quiet breaks", brainProfileId: "profile", profileRevision: 4 });
  assert.equal((await open("parent").deadLetters())[0]?.error, "stale_profile_revision");
});

test("an updated draft for a new revision cannot carry the old before-value or note", async () => {
  const box = device()("parent");
  await box.enqueue({ ...correction, note: "old note", originalValue: "old" });
  await box.enqueue({ ...correction, profileRevision: 5 });
  const rows = await box.pendingForLearner("learner");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].profileRevision, 5);
  assert.equal(rows[0].note, undefined);
  assert.equal(rows[0].originalValue, undefined);
});

test("one guardian cannot read or discard another guardian's rejected correction", async () => {
  const open = device();
  for (const account of ["first", "second"]) {
    await open(account).enqueue({ ...correction, note: account });
    await open(account).flush({
      apiBase: "https://api.test",
      fetchFn: async () => new Response(null, { status: 409 }),
    });
  }
  assert.deepEqual(await open(null).deadLetters(), []);
  assert.deepEqual((await open("second").deadLetters()).map((row) => row.note), ["second"]);
  await open("second").discardDeadLetter("supports", "learner");
  assert.deepEqual((await open("first").deadLetters()).map((row) => row.note), ["first"]);
});
