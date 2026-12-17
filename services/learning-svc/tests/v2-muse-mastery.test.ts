import assert from "node:assert/strict";
import { test } from "node:test";
import { writeMasteryToWebStore } from "../src/services/web-mastery-writer.js";

test("D7-B6: writeMasteryToWebStore writes zero rows for Muse or keyed_no_mastery", async () => {
  let dbTouched = false;
  const fakeDb = {
    select: () => {
      dbTouched = true;
      throw new Error("DB must not be touched for Muse / keyed_no_mastery");
    },
    insert: () => {
      dbTouched = true;
      throw new Error("DB must not be touched for Muse / keyed_no_mastery");
    },
    update: () => {
      dbTouched = true;
      throw new Error("DB must not be touched for Muse / keyed_no_mastery");
    },
    delete: () => {
      dbTouched = true;
      throw new Error("DB must not be touched for Muse / keyed_no_mastery");
    },
  };
  const noopLog = { info: () => {}, warn: () => {} };

  const museResult = await writeMasteryToWebStore(fakeDb, noopLog, {
    tenantId: "t-1",
    learnerId: "l-1",
    updates: { "muse.color.1": 1.0 },
    tutorSlug: "muse",
    scoring: "keyed_no_mastery",
  });
  assert.deepEqual(museResult, []);
  assert.equal(dbTouched, false);

  const unscoredResult = await writeMasteryToWebStore(fakeDb, noopLog, {
    tenantId: "t-1",
    learnerId: "l-1",
    updates: { "nova.frac.1": 0.9 },
    tutorSlug: "nova",
    scoring: "unscored",
  });
  assert.deepEqual(unscoredResult, []);
  assert.equal(dbTouched, false);
});
