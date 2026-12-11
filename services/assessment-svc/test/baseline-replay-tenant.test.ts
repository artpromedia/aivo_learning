import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/pg-proxy";
import { finalizeBaselineSession, serviceAuditRequest } from "../src/services/baseline-finalizer.js";

const learner = { id: "00000000-0000-4000-8000-000000000001", tenantId: "00000000-0000-4000-8000-000000000002" };
const row = { id: "00000000-0000-4000-8000-000000000003", finalizedAt: new Date("2026-01-01T00:00:00Z") };

for (const hasLocal of [true, false]) {
  test(`pre-0296 replay only considers the learner's own tenant (local revision: ${hasLocal})`, async () => {
    // Exercise the actual Drizzle query. The same learner ID has a higher
    // revision in a different tenant. No session-specific revision exists.
    const db = drizzle(async (sql, params) => {
      if (sql.includes('from "adaptive_baseline_sessions"')) return { rows: [[row.finalizedAt.toISOString().slice(0, -1), {}]] };
      assert.match(sql, /from "learner_adaptive_profiles"/);
      if (!sql.includes("order by")) return { rows: [] };
      const scoped = /"tenant_id" = \$\d+/.test(sql) && params.includes(learner.tenantId);
      if (!scoped) return { rows: [["foreign", 99]] };
      assert.ok(params.includes(learner.id));
      return { rows: hasLocal ? [["local", 2]] : [] };
    });
    const outcome = await finalizeBaselineSession({
      db, learner, row, estimator: "sgd", request: serviceAuditRequest({}, "test"), log: {},
    });
    assert.equal(outcome.kind, "already_finalized");
    assert.equal(outcome.response.adaptiveProfileId, hasLocal ? "local" : null);
    assert.equal(outcome.response.adaptiveProfileVersion, hasLocal ? 2 : null);
    assert.equal(outcome.response.revisionMatchesSession, false);
    assert.equal(outcome.response.thetaPlacement, null);
    assert.equal(outcome.response.subjectThetas, null);
  });
}
