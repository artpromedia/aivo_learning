import test from "node:test";
import assert from "node:assert/strict";
import { aggregateRow, previewRows, requiredCount, requiredBoolean, setupFreshness } from "../src/lib/overview-read-guards.js";
import { attempt, envelopeOf, type SourceEnvelope } from "../src/lib/source-read.js";

const readAt = "2026-12-10T14:00:00.000Z";

test("a missing aggregate row degrades its source instead of reading as an empty district", async () => {
  const read = await attempt(async () => requiredCount(aggregateRow({ rows: [] }).total));
  assert.equal(envelopeOf(read, readAt).state, "unavailable");
  assert.throws(() => aggregateRow([{}, {}]));
  assert.equal(requiredCount(aggregateRow([{ total: 0 }]).total), 0);
  assert.equal(requiredCount(aggregateRow({ rows: [{ total: "12" }] }).total), 12);
});

test("counts, booleans and previews reject invalid wire values", () => {
  for (const value of [null, undefined, false, "", " ", "0.", -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => requiredCount(value));
  }
  assert.equal(requiredBoolean(false), false);
  assert.throws(() => requiredBoolean("false"));
  assert.deepEqual(previewRows("[]"), []);
  assert.throws(() => previewRows(null));
  assert.throws(() => previewRows([null]));
});

test("roster and setup carry the oldest verified timestamp, even when just one input was stale", () => {
  const live: SourceEnvelope = { state: "ok", readAt };
  const a: SourceEnvelope = { state: "stale", readAt, snapshotAt: "2026-12-10T13:00:00.000Z", reasonCode: "timeout" };
  const b: SourceEnvelope = { ...a, snapshotAt: "2026-12-10T12:00:00.000Z" };
  assert.deepEqual(setupFreshness(readAt, live, { state: "empty", readAt }, "district-overview"), live);
  for (const [schools, setup] of [[a, b], [b, a], [b, live], [live, b]]) {
    const result = setupFreshness(readAt, schools!, setup!, "district-overview");
    assert.equal(result.state, "stale");
    assert.equal(result.snapshotAt, b.snapshotAt);
    assert.equal(result.failureDomain, "district-overview");
    assert.equal(result.reasonCode, "timeout");
  }
});
