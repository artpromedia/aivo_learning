import test from "node:test";
import assert from "node:assert/strict";

import { assertEmailOutboxEnabledInProduction } from "../src/index.js";

test("production refuses to boot with the email drain worker disabled", () => {
  assert.throws(
    () =>
      assertEmailOutboxEnabledInProduction({
        NODE_ENV: "production",
        EMAIL_OUTBOX_WORKER_DISABLED: "1",
      }),
    /would never drain/i,
  );
});

test("staging refuses to bypass the durable email outbox", () => {
  assert.throws(
    () =>
      assertEmailOutboxEnabledInProduction({
        NODE_ENV: "staging",
        EMAIL_OUTBOX_DISABLED: "1",
      }),
    /must remain durable/i,
  );
});

test("local development may explicitly disable the worker for migrations", () => {
  assert.doesNotThrow(() =>
    assertEmailOutboxEnabledInProduction({
      NODE_ENV: "development",
      EMAIL_OUTBOX_WORKER_DISABLED: "1",
    }),
  );
});
