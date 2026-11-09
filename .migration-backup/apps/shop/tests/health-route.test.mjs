import test from "node:test";
import assert from "node:assert/strict";
import { dynamic, GET } from "../src/app/api/health/route.ts";

test("health route is dynamic and returns an OK response", async () => {
  assert.equal(dynamic, "force-dynamic");
  const response = GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});
