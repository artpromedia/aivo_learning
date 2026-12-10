/** Implicit path initialization must enforce the explicit init contract. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { brainStates, learners, learningPaths, learnerAdaptiveProfiles, consents } from "@aivo/db";
import { isDiscoveryGateQuery } from "./helpers/unmanaged-discovery.js";

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";

const learnerId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const tenantId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const revisionId = "11111111-1111-1111-1111-111111111111";
const routes = ["", "/init", "/refresh-topics", "/advance"] as const;
type Route = (typeof routes)[number];

async function invoke(route: Route, scenario: "held" | "stale" | "local" | "create" | "legacy" | "deleted" | "moved" | "invalid" | "unauthenticated" | "read" | "amended" | "withdrawn" | "pending" | "foreignOnly") {
  const { registerSessionRoutes } = await import("../sessions.js");
  const dialect = new PgDialect();
  const inserted: Record<string, unknown>[] = [];
  let pathReads = 0;
  let authorizationReads = 0;
  const db = {
    execute: async (query: SQL) => {
      assert.ok(isDiscoveryGateQuery(query));
      if (scenario === "invalid") return [];
      if (scenario === "legacy") return [{ managed: false, active_revision_id: null, active_profile_version: null, brain_id: null }];
      return [{ managed: true, active_revision_id: scenario === "held" ? null : revisionId,
        active_profile_version: scenario === "held" ? null : 3, brain_id: "brain" }];
    },
    select: () => ({
      from: (table: unknown) => ({
        where: (filter: SQL) => {
          const { sql, params } = dialect.sqlToQuery(filter);
          const scoped = sql.includes('"tenant_id"') && params.includes(tenantId) && params.includes(learnerId);
          let rows: unknown[] = [];
          if (table === learners) {
            authorizationReads++;
            const recheck = authorizationReads > 1;
            rows = recheck && scenario === "deleted" ? [] : [{ tenantId: recheck && scenario === "moved" ? revisionId : tenantId }];
          }
          if (table === brainStates) rows = [{ id: "brain", version: 2, approvalStatus: scenario === "amended" ? "amended" : scenario === "pending" ? "pending_parent_review" : "approved",
            learningProfileRevisionId: scenario === "stale" ? "superseded" : revisionId }];
          if (table === learnerAdaptiveProfiles) {
            rows = [{ id: revisionId, profileVersion: 3, revisionReason: "baseline", guardianReviewStatus: "acknowledged" }];
          }
          if (table === consents) rows = [{ granted: scenario !== "withdrawn" }];
          if (table === learningPaths) {
            pathReads++;
            rows = scenario === "local" || scenario === "read" || (scenario === "foreignOnly" && !scoped)
              ? [{ id: scoped ? "local" : "foreign", learnerId, subject: "math", topicSequence: [], completedTopics: [] }]
              : [];
          }
          const result = Promise.resolve(rows);
          return Object.assign(result, { orderBy: () => result, limit: (n: number) => Promise.resolve(rows.slice(0, n)) });
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        assert.equal(table, learningPaths);
        inserted.push(row);
        return { returning: async () => [{ id: "created", ...row }] };
      },
    }),
  };
  const app = Fastify({ logger: false });
  try {
    registerSessionRoutes(app, db);
    const res = await app.inject({
      method: route ? "POST" : "GET",
      url: `/api/learning/path/${learnerId}/math${route}`,
      headers: scenario === "unauthenticated" ? {} : { "x-internal-service": "brain-svc", "x-service-token": "test-internal-token" },
    });
    return { res, inserted, pathReads, authorizationReads };
  } finally {
    await app.close();
  }
}

for (const route of routes) {
  test(`${route || "GET"} cannot initialize or change a path before Discovery release`, async () => {
    const { res, inserted, pathReads } = await invoke(route, "held");
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().error, "discovery_review_required");
    assert.equal(pathReads, route ? 0 : 1);
    assert.equal(inserted.length, 0);
  });

}

for (const route of ["", "/init"] as const) {
  test(`${route || "GET"} refuses a superseded approval before creating a path`, async () => {
    const { res, inserted, pathReads } = await invoke(route, "stale");
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "brain_profile_revision_stale");
    assert.equal(pathReads, route ? 0 : 1);
    assert.equal(inserted.length, 0);
  });
}

for (const route of ["", "/init"] as const) {
  test(`${route || "GET"} returns only the authorized tenant's path`, async () => {
    const { res } = await invoke(route, "local");
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((route ? res.json().path : res.json()).id, "local");
  });
}

test("GET initializes a missing path with the authorized approval identity", async () => {
  const { res, inserted } = await invoke("", "create");
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].tenantId, tenantId);
  assert.equal(inserted[0].brainStateId, "brain");
  assert.equal(inserted[0].profileRevisionId, revisionId);
});

for (const [scenario, status, code] of [
  ["invalid", 503, "discovery_release_unavailable"],
  ["withdrawn", 403, "consent_withdrawn"],
  ["pending", 403, "brain_not_approved"],
  ["deleted", 404, undefined],
  ["moved", 404, undefined],
  ["unauthenticated", 401, undefined],
] as const) {
  test(`GET cannot initialize a path when the authorization state is ${scenario}`, async () => {
    const { res, inserted } = await invoke("", scenario);
    assert.equal(res.statusCode, status, res.body);
    if (code) assert.equal(res.json().code, code);
    assert.equal(inserted.length, 0);
  });
}

test("GET of an existing path needs read access only and never initializes a second path", async () => {
  const { res, authorizationReads, inserted } = await invoke("", "read");
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(authorizationReads, 1);
  assert.equal(inserted.length, 0);
});

for (const scenario of ["legacy", "amended"] as const) {
  test(`GET can create a path with a valid ${scenario} approval`, async () => {
    const { res, inserted } = await invoke("", scenario);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(inserted.length, 1);
    assert.equal(inserted[0].brainApprovalStatus, scenario === "amended" ? "amended" : "approved");
  });
}

for (const route of ["/refresh-topics", "/advance"] as const) {
  test(`${route} treats another tenant's path as absent`, async () => {
    const { res, inserted } = await invoke(route, "foreignOnly");
    assert.equal(res.statusCode, 404, res.body);
    assert.equal(inserted.length, 0);
  });
}
