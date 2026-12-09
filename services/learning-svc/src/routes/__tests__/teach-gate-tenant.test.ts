/** The learning path must use the authorized learner tenant for both pins. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { brainStates, learners, learningPaths, learnerAdaptiveProfiles, consents } from "@aivo/db";
import { withUnmanagedDiscovery } from "./helpers/unmanaged-discovery.js";

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";

const learnerId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const tenantId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const revisionId = "11111111-1111-1111-1111-111111111111";
const staleId = "22222222-2222-2222-2222-222222222222";

async function openPath(localBrainPin: string | null | undefined, localRevision: string | null, requestedChanges = false) {
  const { registerSessionRoutes } = await import("../sessions.js");
  const seen = new Set<string>();
  const dialect = new PgDialect();
  const db = {
    execute: withUnmanagedDiscovery(async () => { throw new Error("Unexpected raw SQL"); }),
    select: () => ({
      from: (table: unknown) => ({
        where: (filter: SQL) => {
          const { sql, params } = dialect.sqlToQuery(filter);
          const scoped = /"tenant_id" = \$\d+/.test(sql) && params.includes(tenantId) && params.includes(learnerId);
          let rows: unknown[] = [];
          if (table === learners) rows = [{ tenantId }];
          if (table === brainStates) {
            if (scoped) seen.add("brain");
            // A newer approval in a different tenant would otherwise win.
            const pin = scoped ? localBrainPin : staleId;
            if (pin !== undefined) rows = [{ id: "brain", version: 2, approvalStatus: "approved", learningProfileRevisionId: pin }];
          }
          if (table === learnerAdaptiveProfiles) {
            if (scoped && sql.includes("discovery_brain_gate") && params.includes("approved")) seen.add("governing");
            rows = scoped && !localRevision ? [] : [{
              id: scoped ? localRevision : staleId,
              profileVersion: scoped ? 3 : 20,
              revisionReason: "baseline",
              guardianReviewStatus: scoped && requestedChanges ? "changes_requested" : "acknowledged",
            }];
          }
          if (table === consents) rows = [{ granted: true }];
          if (table === learningPaths) rows = [{ id: "existing" }];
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
      method: "POST", url: `/api/learning/path/${learnerId}/math/init`,
      headers: { "x-internal-service": "brain-svc", "x-service-token": "test-internal-token" },
      payload: { functioning_level: "STANDARD" },
    });
    return { res, seen };
  } finally {
    await app.close();
  }
}

test("an approved brain in another tenant cannot authorize a path", async () => {
  const { res } = await openPath(undefined, revisionId);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "brain_not_approved");
});

test("a newer foreign revision cannot override the local guardian's change request", async () => {
  const { res } = await openPath(revisionId, revisionId, true);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "guardian_changes_requested");
});

test("the stale approval response identifies only the local governing revision", async () => {
  const { res } = await openPath(staleId, revisionId);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "brain_profile_revision_stale");
  assert.equal(res.json().currentRevisionId, revisionId);
  assert.equal(res.json().currentProfileVersion, 3);
});

test("an approved local pin uses the same Discovery-aware selector as onboarding", async () => {
  const { res, seen } = await openPath(revisionId, revisionId);
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(seen, new Set(["brain", "governing"]));
});

test("a pinned approval cannot fall through when no revision governs in this tenant", async () => {
  const { res } = await openPath(staleId, null);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "brain_profile_revision_stale");
  assert.equal(res.json().currentRevisionId, null);
});

test("an unpinned historical approval still works without a local revision", async () => {
  const { res } = await openPath(null, null);
  assert.equal(res.statusCode, 200, res.body);
});
