/**
 * The staging fixture-lease route (POST /api/__test__/fixture-lease) on a real
 * migrated Postgres: read, compare-and-set, and the batch `read-many` the
 * lease manager's reader-slot scan now uses.
 *
 * Mobile E2E #588/#595: a converge sent ~140 requests to family-svc, 112 of
 * them fixture-lease calls, and 96 of those were single reads of the 12
 * reader slots per resource, all inside one per-caller rate-limit window with
 * every product read. `read-many` answers the whole slot set from ONE
 * statement. It is a read only: every write is still one version-guarded
 * compare-and-set per record, which these tests pin alongside it.
 *
 * Skipped without DATABASE_URL in ordinary runs; FAILS instead under the
 * DB-certification job (AIVO_REQUIRE_DB_CERTIFICATION=1) via dbSuiteSkip().
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const TOKEN = "fixture-lease-route-test-token";
const RUN = randomUUID().slice(0, 8);
const res = (name: string) => `lease-route-${RUN}.${name}`;

let app: any = null;
let teardown: (() => Promise<void>) | null = null;

before(async () => {
  if (SKIP) return;
  process.env.FAMILY_TEST_MODE = "1";
  process.env.FIXTURE_AUTH_TOKEN = TOKEN;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  const provisioned = await provisionTestDatabase();
  app = Fastify({ logger: false });
  (app as any).db = provisioned.db;
  registerTestHelperRoutes(app);
  await app.ready();
  teardown = async () => {
    await app.close();
    await provisioned.teardown();
  };
});

after(async () => {
  if (teardown) await teardown();
});

const lease = (body: unknown, token: string | null = TOKEN) =>
  app.inject({
    method: "POST",
    url: "/api/__test__/fixture-lease",
    headers: { "content-type": "application/json", ...(token !== null ? { "x-fixture-auth": token } : {}) },
    payload: JSON.stringify(body),
  });

const record = (resource: string, owner: string) => ({
  resource,
  owner,
  leaseId: randomUUID(),
  tenantId: randomUUID(),
  acquiredAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
});

test("read → claim → a second claim loses; replace and release are guarded by the version read", { skip: SKIP }, async () => {
  const r = res("exclusive");
  assert.deepEqual((await lease({ op: "read", resource: r })).json(), { record: null, version: null });
  assert.deepEqual((await lease({ op: "cas", resource: r, expectedVersion: null, record: record(r, "lane-a") })).json(), { ok: true });
  assert.deepEqual((await lease({ op: "cas", resource: r, expectedVersion: null, record: record(r, "lane-b") })).json(), { ok: false }, "exactly one claimer wins");
  const read = (await lease({ op: "read", resource: r })).json();
  assert.equal(read.record.owner, "lane-a");
  assert.equal(read.version, "1");
  assert.deepEqual((await lease({ op: "cas", resource: r, expectedVersion: "7", record: null })).json(), { ok: false }, "a stale version never releases");
  assert.deepEqual((await lease({ op: "cas", resource: r, expectedVersion: "1", record: record(r, "lane-a") })).json(), { ok: true }, "renewal at the read version");
  assert.deepEqual((await lease({ op: "cas", resource: r, expectedVersion: "2", record: null })).json(), { ok: true }, "release at the read version");
  assert.deepEqual((await lease({ op: "read", resource: r })).json(), { record: null, version: null });
});

test("read-many returns every snapshot in the order asked, from one statement, equal to the single reads", { skip: SKIP }, async () => {
  const slots = Array.from({ length: 12 }, (_, i) => res(`shared:r${i}`));
  await lease({ op: "cas", resource: slots[3], expectedVersion: null, record: record(slots[3], "android-shard2") });
  await lease({ op: "cas", resource: slots[7], expectedVersion: null, record: record(slots[7], "ios-shard1") });
  await lease({ op: "cas", resource: slots[7], expectedVersion: "1", record: record(slots[7], "ios-shard1") });

  const batch = await lease({ op: "read-many", resources: slots });
  assert.equal(batch.statusCode, 200);
  const { snapshots } = batch.json();
  assert.deepEqual(snapshots.map((s: { resource: string }) => s.resource), slots, "same order as asked");
  for (let i = 0; i < slots.length; i++) {
    const single = (await lease({ op: "read", resource: slots[i] })).json();
    assert.deepEqual({ record: snapshots[i].record, version: snapshots[i].version }, single, slots[i]);
  }
  assert.equal(snapshots[3].record.owner, "android-shard2");
  assert.equal(snapshots[7].version, "2");
  assert.equal(snapshots.filter((s: { record: unknown }) => s.record === null).length, 10);
});

test("read-many is validated like read and gated like every fixture route", { skip: SKIP }, async () => {
  for (const resources of [[], Array.from({ length: 65 }, (_, i) => res(`x${i}`)), [res("ok"), "bad name!"], "not-an-array", undefined]) {
    const r = await lease({ op: "read-many", resources });
    assert.equal(r.statusCode, 422, JSON.stringify(resources)?.slice(0, 40));
    assert.equal(r.json().detail, "resources_must_be_1_to_64_short_logical_names");
  }
  assert.equal((await lease({ op: "read-many", resources: [res("a")] }, null)).statusCode, 404, "no x-fixture-auth: not found");
  assert.equal((await lease({ op: "read-many", resources: [res("a")] }, "wrong")).statusCode, 404, "a wrong token: not found");
  const unknown = await lease({ op: "write-anything", resource: res("a") });
  assert.equal(unknown.statusCode, 422);
  assert.equal(unknown.json().detail, "op_must_be_read_read-many_or_cas");
});
