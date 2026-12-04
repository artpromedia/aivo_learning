import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_NIGHTLY_RESERVE_PAIR_LIMIT,
  nightlyReserveFillOnce,
  nightlyReservePairLimit,
} from "../src/services/lesson-reserve-runner.js";

test("the nightly pair bound stays 500 when AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT is unset or blank", () => {
  assert.equal(DEFAULT_NIGHTLY_RESERVE_PAIR_LIMIT, 500);
  assert.equal(nightlyReservePairLimit({}), 500);
  assert.equal(nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: "" }), 500);
  assert.equal(nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: "  " }), 500);
});

test("the nightly pair bound reads a whole number, including 0", () => {
  assert.equal(nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: "10" }), 10);
  assert.equal(nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: " 25 " }), 25);
  assert.equal(nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: "0" }), 0);
});

test("a nightly pair bound that is not a whole number refuses instead of falling back to the default", () => {
  for (const bad of ["ten", "-1", "2.5", "1e3", "10 pairs"]) {
    assert.throws(
      () => nightlyReservePairLimit({ AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT: bad }),
      /AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT must be a whole number/,
      bad,
    );
  }
});

test("a nightly pass bounded at 0 reads nothing and generates nothing", async () => {
  // Any read or route call would throw: the pass must return before touching either.
  const untouchable = new Proxy({}, {
    get() {
      throw new Error("the nightly pass touched the database or the app with a bound of 0");
    },
  });
  const stats = await nightlyReserveFillOnce(untouchable as never, untouchable as never, {
    limit: 0,
    entitledTutors: async () => {
      throw new Error("entitlements were read with a bound of 0");
    },
  });
  assert.deepEqual(stats, { pairs: 0, bounded: false, filled: 0, refused: 0, failed: 0 });
});
