/** A completed empty read and a failed verification have different authorization effects. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { brainStates, consents, learnerAdaptiveProfiles, learners, learningPaths } from "@aivo/db";
import { withUnmanagedDiscovery } from "./helpers/unmanaged-discovery.js";

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";

const learnerId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const tenantId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const revision = "11111111-1111-1111-1111-111111111111";
const checks = { approval: brainStates, revision: learnerAdaptiveProfiles, consent: consents };
type Check = keyof typeof checks;
type Method = "GET" | "POST";

async function probe(method: Method, options: {
  outage?: Check;
  existing?: boolean;
  legacy?: boolean;
  withdrawn?: boolean;
  retry?: boolean;
  pathUnavailable?: boolean;
}) {
  const { registerSessionRoutes } = await import("../sessions.js");
  const writes: Record<string, unknown>[] = [];
  const reads: unknown[] = [];
  let failedRead = options.outage && checks[options.outage];
  const db = {
    execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected query"); }),
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          reads.push(table);
          if (table === failedRead || (options.pathUnavailable && table === learningPaths)) {
            throw new Error(`private statement containing ${learnerId} and ${tenantId}`);
          }
          let rows: unknown[] = [];
          if (table === learners) rows = [{ tenantId }];
          if (table === brainStates) {
            rows = [{ id: "brain", approvalStatus: "approved", version: 4, learningProfileRevisionId: options.legacy ? null : revision }];
          }
          if (table === learnerAdaptiveProfiles && !options.legacy) {
            rows = [{ id: revision, profileVersion: 3, revisionReason: "baseline", guardianReviewStatus: "acknowledged" }];
          }
          if (table === consents && !options.legacy) rows = [{ granted: !options.withdrawn }];
          if (table === learningPaths) rows = options.existing ? [{ id: "existing" }] : writes;
          const result = Promise.resolve(rows);
          return Object.assign(result, { orderBy: () => result, limit: (n: number) => Promise.resolve(rows.slice(0, n)) });
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        assert.equal(table, learningPaths);
        writes.push({ id: "new", ...row });
        return { returning: async () => writes };
      },
    }),
  };
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, db);
  const request = () => app.inject({
    method,
    url: `/api/learning/path/${learnerId}/math${method === "POST" ? "/init" : ""}`,
    headers: { "x-internal-service": "brain-svc", "x-service-token": "test-internal-token" },
  });
  try {
    const first = await request();
    if (!options.retry) return { first, reads, writes };
    assert.equal(writes.length, 0);
    failedRead = undefined;
    const retry = await request();
    const replay = await request();
    return { first, retry, replay, reads, writes };
  } finally {
    await app.close();
  }
}

for (const method of ["GET", "POST"] as const) {
  for (const outage of ["approval", "revision", "consent"] as const) {
    test(`${method} cannot create a path during a ${outage} outage and creates once after recovery`, async () => {
      const { first, retry, replay, writes } = await probe(method, { outage, retry: true });
      assert.equal(first.statusCode, 503, first.body);
      assert.deepEqual(first.json(), {
        error: "Learning could not be opened right now. Please try again.",
        code: "learning_path_verification_unavailable",
        retryable: true,
      });
      assert.equal(retry?.statusCode, 200, retry?.body);
      assert.equal(replay?.statusCode, 200, replay?.body);
      assert.equal(writes.length, 1);
      assert.equal(writes[0].profileRevisionId, revision);
    });
  }

  test(`${method} preserves unpinned legacy approval on successful empty reads`, async () => {
    const { first, writes, reads } = await probe(method, { legacy: true });
    assert.equal(first.statusCode, 200, first.body);
    assert.ok(reads.includes(learnerAdaptiveProfiles) && reads.includes(consents));
    assert.equal(writes.length, 1);
    assert.equal(writes[0].profileRevisionId, null);
  });

  test(`${method} does not mistake a failed legacy consent lookup for an empty ledger`, async () => {
    const { first, writes } = await probe(method, { legacy: true, outage: "consent" });
    assert.equal(first.statusCode, 503, first.body);
    assert.equal(writes.length, 0);
  });

  test(`${method} rechecks consent on recovery and honors a withdrawal`, async () => {
    const { first, retry, writes } = await probe(method, { outage: "consent", retry: true, withdrawn: true });
    assert.equal(first.statusCode, 503, first.body);
    assert.equal(retry?.statusCode, 403, retry?.body);
    assert.equal(retry?.json().code, "consent_withdrawn");
    assert.equal(writes.length, 0);
  });
}

test("existing GET remains read-only without probing the approval service", async () => {
  const { first, reads, writes } = await probe("GET", { existing: true, outage: "approval" });
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().id, "existing");
  assert.ok(!reads.includes(brainStates));
  assert.equal(writes.length, 0);
});

test("verified base approval can replay an existing init during a revision outage", async () => {
  const { first, writes } = await probe("POST", { existing: true, outage: "revision" });
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().status, "already_exists");
  assert.equal(writes.length, 0);
});

test("unverified base approval cannot return a path from init", async () => {
  const { first, writes } = await probe("POST", { existing: true, outage: "approval" });
  assert.equal(first.statusCode, 503, first.body);
  assert.equal(writes.length, 0);
});

test("a second outage during idempotent lookup cannot leak the query or create a path", async () => {
  const { first, writes } = await probe("POST", { outage: "revision", pathUnavailable: true });
  assert.equal(first.statusCode, 503, first.body);
  assert.equal(first.json().code, "learning_path_verification_unavailable");
  assert.doesNotMatch(first.body, /private statement|aaaaaaaa|bbbbbbbb/);
  assert.equal(writes.length, 0);
});
