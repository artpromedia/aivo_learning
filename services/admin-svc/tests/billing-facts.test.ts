/** billing-svc owns MRR/seats; admin-svc keeps them unknown when billing can't be read. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBillingFacts, readBillingFacts } from "../src/lib/billing-facts.js";

const row = { tenantId: "t1", mrrCents: 3999, currency: "USD", interval: "month", seats: null, basis: "plan_catalog" };

test("parseBillingFacts accepts null-preserving rows and rejects malformed envelopes", () => {
  assert.deepEqual(parseBillingFacts({ accounts: [row] }), [row]);
  assert.deepEqual(parseBillingFacts({ accounts: [{ ...row, mrrCents: null }] })[0]!.mrrCents, null);
  assert.throws(() => parseBillingFacts({}));
  assert.throws(() => parseBillingFacts({ accounts: [{ ...row, mrrCents: "12" }] }));
  assert.throws(() => parseBillingFacts({ accounts: [{ ...row, seats: -1 }] }));
});

test("readBillingFacts: keyed map on success, null on outage or malformed reply", async () => {
  process.env.INTERNAL_SERVICE_TOKEN ??= "unit-test-token";
  const reply = (status: number, body: unknown): typeof fetch =>
    (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as any;
  const ok = await readBillingFacts({ baseUrl: "http://billing.test", fetchImpl: reply(200, { accounts: [row] }) });
  assert.equal(ok?.get("t1")?.mrrCents, 3999);
  assert.equal(await readBillingFacts({ baseUrl: "http://billing.test", fetchImpl: reply(503, { error: "down" }) }), null);
  assert.equal(await readBillingFacts({ baseUrl: "http://billing.test", fetchImpl: reply(200, { rows: [] }) }), null);
  const network: typeof fetch = (async () => { throw new Error("ECONNREFUSED"); }) as any;
  assert.equal(await readBillingFacts({ baseUrl: "http://billing.test", fetchImpl: network }), null);
});
