import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { MemoryOpsAlertOutboxStore, OpsAlertClient, type OpsAlertEnvelope } from "@aivo/ops-alerts";
import { installHomeworkSafetyPager, reportHomeworkSafetyOutage } from "../src/lib/homework-safety-alert.js";

test("a homework safety outage pages ops, retries a failed delivery and coalesces repeated requests", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const outbox = new MemoryOpsAlertOutboxStore();
  const attempted: OpsAlertEnvelope[] = [];
  let proxyStatus = 503;
  const pager = new OpsAlertClient({
    service: "tutor-svc",
    proxyUrl: "https://alerts.test",
    serviceToken: "test-token",
    outbox,
    fetchImpl: async (url, init) => {
      assert.equal(String(url), "https://alerts.test/api/alerts/page");
      assert.equal(new Headers(init?.headers).get("x-service-token"), "test-token");
      attempted.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: proxyStatus });
    },
  });
  installHomeworkSafetyPager(pager);

  reportHomeworkSafetyOutage();
  reportHomeworkSafetyOutage();
  await setImmediate();
  assert.equal(attempted.length, 1);
  assert.equal(attempted[0].service, "tutor-svc");
  assert.equal(attempted[0].severity, "warning");
  assert.match(attempted[0].title, /safety evaluator unavailable/i);
  assert.equal(attempted[0].context, undefined);
  assert.equal(await outbox.size(), 1);

  proxyStatus = 200;
  assert.deepEqual(await pager.flushOutbox(), { drained: 1, remaining: 0 });
  assert.equal(attempted[1].id, attempted[0].id);

  now += 5 * 60 * 1000 - 1;
  reportHomeworkSafetyOutage();
  assert.equal(attempted.length, 2);
  now += 1;
  reportHomeworkSafetyOutage();
  await setImmediate();
  assert.equal(attempted.length, 3);
  assert.notEqual(attempted[2].id, attempted[0].id);
});
