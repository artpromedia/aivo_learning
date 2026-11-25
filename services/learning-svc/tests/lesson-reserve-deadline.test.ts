import assert from "node:assert/strict";
import { test } from "node:test";
import { lessonFreshDeadlineMs, withFreshDeadline } from "../src/services/lesson-reserve.js";

test("fresh generation gets exactly its configured window before reserve fallback", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const fresh = new Promise<void>(() => {});
  let expired = false;
  const windowMs = lessonFreshDeadlineMs({ LESSON_FRESH_DEADLINE_MS: "250" });
  const selection = withFreshDeadline(fresh, windowMs).then((result) => {
    expired = result.timedOut;
  });
  t.mock.timers.tick(249);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(expired, false);

  t.mock.timers.tick(1);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(expired, true);
  await selection;
});
