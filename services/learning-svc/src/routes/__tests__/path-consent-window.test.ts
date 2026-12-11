/** Verify consent at initialization, even when the learner already has a path. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { brainStates, learners, learnerAdaptiveProfiles, learningPaths, consents } from "@aivo/db";
import { withUnmanagedDiscovery } from "./helpers/unmanaged-discovery.js";

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";

const learnerId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const tenantId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const revisionId = "11111111-1111-1111-1111-111111111111";
const past = new Date("2000-01-01T00:00:00Z");
const future = new Date("2199-01-01T00:00:00Z");
type Decision = { granted: boolean; revokedAt?: Date; effectiveFrom?: Date; effectiveUntil?: Date };

async function init(decisions: Decision[] | "unavailable") {
  const { registerSessionRoutes } = await import("../sessions.js");
  const dialect = new PgDialect();
  const consentReads: Array<{ sql: string; params: unknown[] }> = [];
  let pathReads = 0;
  const db = {
    execute: withUnmanagedDiscovery(async () => { throw new Error("Unexpected query"); }),
    select: () => ({
      from: (table: unknown) => ({
        where: (filter: SQL) => {
          let rows: unknown[] = [];
          if (table === learners) rows = [{ tenantId }];
          if (table === brainStates) {
            rows = [{ id: "brain", version: 1, approvalStatus: "approved", learningProfileRevisionId: revisionId }];
          }
          if (table === learnerAdaptiveProfiles) {
            rows = [{ id: revisionId, profileVersion: 1, revisionReason: "baseline", guardianReviewStatus: "acknowledged" }];
          }
          if (table === consents) {
            consentReads.push(dialect.sqlToQuery(filter));
            if (decisions === "unavailable") throw new Error("simulated ledger outage");
            rows = decisions;
          }
          if (table === learningPaths) {
            pathReads++;
            rows = [{ id: "existing" }];
          }
          const result = Promise.resolve(rows);
          return Object.assign(result, {
            orderBy: () => result,
            limit: (n: number) => Promise.resolve(rows.slice(0, n)),
          });
        },
      }),
    }),
  };
  const app = Fastify({ logger: false });
  try {
    registerSessionRoutes(app, db);
    const res = await app.inject({
      method: "POST",
      url: `/api/learning/path/${learnerId}/math/init`,
      headers: { "x-internal-service": "brain-svc", "x-service-token": "test-internal-token" },
    });
    return { res, consentReads, pathReads };
  } finally {
    await app.close();
  }
}

for (const [label, decision, code] of [
  ["explicit withdrawal", { granted: false }, "consent_withdrawn"],
  ["timestamp revocation", { granted: true, revokedAt: past }, "consent_withdrawn"],
  ["expired grant", { granted: true, effectiveUntil: past }, "consent_expired"],
  ["future grant", { granted: true, effectiveFrom: future }, "guardian_consent_not_effective"],
] as const) {
  test(`a latest ${label} prevents init despite an older grant`, async () => {
    const { res, pathReads } = await init([decision, { granted: true }]);
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, code);
    assert.equal(pathReads, 0);
  });
}

test("the latest active re-grant supersedes a previous withdrawal", async () => {
  const { res, consentReads } = await init([{ granted: true, effectiveFrom: past, effectiveUntil: future }, { granted: false }]);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(consentReads.length, 1);
  const { sql, params } = consentReads[0];
  assert.match(sql, /"consents"\."tenant_id" = \$\d+ or "consents"\."tenant_id" is null/i);
  assert.match(sql, /"consents"\."subject_id" = \$\d+/i);
  assert.match(sql, /select\s+"learners"\."user_id"\s+from\s+"learners"/i);
  assert.match(sql, /"learners"\."id" = \$\d+ and "learners"\."tenant_id" = \$\d+/i);
  assert.deepEqual(params, [tenantId, learnerId, learnerId, tenantId, "child_data_collection"]);
});

test("a missing legacy ledger does not itself revoke approval", async () => {
  const { res } = await init([]);
  assert.equal(res.statusCode, 200, res.body);
});

test("a ledger outage preserves the existing extended-check fallback after brain approval", async () => {
  const { res, consentReads } = await init("unavailable");
  assert.equal(consentReads.length, 1);
  assert.equal(res.statusCode, 200, res.body);
});
