import { test } from "node:test";
import assert from "node:assert";
import {
  loadSchoolAssignments,
  hasSchoolAssignment,
} from "../src/lib/school-assignments.js";

/**
 * School-scoped role assignment resolver (ADMIN-SCOPE-001).
 *
 * `loadSchoolAssignments` reads two sources and merges them — durable
 * `school_admin_assignments` rows first (authoritative), then the legacy
 * `users.school_id` pin (so unmigrated admins still resolve). Tests
 * exercise every branch with an inline mock-db that records the queries
 * and returns canned rows. No real Postgres needed.
 */

interface Recorded {
  assignmentRows: Array<{ schoolId: string; role: string }>;
  userRow:
    | { schoolId: string | null; role: string | null; tenantId: string | null }
    | null;
  /** Whether the assignment query should throw (simulate pre-migration). */
  assignmentsThrow?: boolean;
  /** Soft-removed rows for the pin's campus (the explicit-revocation probe). */
  revokedRows?: Array<{ id: string }>;
}

function mockDb(scenario: Recorded) {
  // The resolver calls `db.select(...).from(table)...` up to three times —
  // school_admin_assignments (active), then users (the legacy pin), then,
  // when the pin qualifies, a REVOKED-row probe for the pin's campus
  // (explicit revocation beats the implicit pin — release-certification
  // stale-role fix). `from()` receives a Drizzle table object that doesn't
  // expose a friendly name in mocks, so we distinguish by call order.
  let selectCallIndex = 0;
  return {
    select(_columns?: unknown) {
      const which =
        selectCallIndex === 0 ? "assignments" : selectCallIndex === 1 ? "users" : "revoked";
      selectCallIndex += 1;
      const api: any = {
        from(_t: unknown) {
          return api;
        },
        where(_w: unknown) {
          return api;
        },
        limit(_n: number) {
          return api;
        },
        // Implements the PromiseLike protocol: a real query-builder is
        // awaitable because it has a .then. We model rejection as `reject`
        // (NOT a throw inside .then) so the helper's `try/catch await`
        // catches it the same way it would a real driver error.
        then(
          resolve: (rows: unknown[]) => void,
          reject: (err: unknown) => void,
        ) {
          if (which === "assignments") {
            if (scenario.assignmentsThrow) {
              reject(new Error("table missing"));
              return;
            }
            resolve(scenario.assignmentRows);
            return;
          }
          if (which === "revoked") {
            // Pre-migration the assignments table is missing for this
            // probe too — the resolver's catch treats that as "no explicit
            // revocation can exist" and the pin stands.
            if (scenario.assignmentsThrow) {
              reject(new Error("table missing"));
              return;
            }
            resolve(scenario.revokedRows ?? []);
            return;
          }
          resolve(scenario.userRow ? [scenario.userRow] : []);
        },
      };
      return api;
    },
  };
}

test("returns [] for empty inputs (no DB call needed)", async () => {
  const db = mockDb({ assignmentRows: [], userRow: null });
  assert.deepEqual(await loadSchoolAssignments(db, "", "tenant"), []);
  assert.deepEqual(await loadSchoolAssignments(db, "user", ""), []);
  assert.deepEqual(await loadSchoolAssignments(db, "user", "tenant", []), []);
});

test("durable assignments are authoritative when both sources agree", async () => {
  const db = mockDb({
    assignmentRows: [
      { schoolId: "school-a", role: "SCHOOL_ADMIN" },
      { schoolId: "school-b", role: "SPED_LEAD" },
    ],
    userRow: { schoolId: "school-a", role: "SCHOOL_ADMIN", tenantId: "t1" },
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  // school-a appears once (durable wins on dedup), school-b only via assignments.
  assert.equal(result.length, 2);
  const ids = result.map((r) => r.schoolId).sort();
  assert.deepEqual(ids, ["school-a", "school-b"]);
  // Both come from the assignments table per the dedup rule.
  for (const r of result) {
    assert.equal(r.source, "school_admin_assignments");
  }
});

test("legacy users.school_id is honoured when no durable row exists", async () => {
  const db = mockDb({
    assignmentRows: [],
    userRow: { schoolId: "school-x", role: "SCHOOL_ADMIN", tenantId: "t1" },
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  assert.equal(result.length, 1);
  assert.equal(result[0].schoolId, "school-x");
  assert.equal(result[0].source, "users.school_id");
});

test("an EXPLICITLY REVOKED assignment beats the stale legacy pin", async () => {
  const db = mockDb({
    assignmentRows: [],
    userRow: { schoolId: "school-x", role: "SCHOOL_ADMIN", tenantId: "t1" },
    // The durable row for this exact campus was soft-removed: the pin must
    // NOT resurrect the access (release-certification stale-role finding).
    revokedRows: [{ id: "rev-1" }],
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  assert.deepEqual(result, []);
});

test("legacy pin is ignored when its tenant differs from the requested tenant", async () => {
  const db = mockDb({
    assignmentRows: [],
    // The user belongs to t2, but the caller is asking about t1 — a
    // cross-tenant leak we must prevent.
    userRow: { schoolId: "school-x", role: "SCHOOL_ADMIN", tenantId: "t2" },
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  assert.deepEqual(result, []);
});

test("legacy pin is ignored when the user's role isn't in the requested set", async () => {
  const db = mockDb({
    assignmentRows: [],
    // The user is a TEACHER. Teachers don't get school-admin scope just
    // because they happen to have a school_id pin (some legacy data did).
    userRow: { schoolId: "school-x", role: "TEACHER", tenantId: "t1" },
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  assert.deepEqual(result, []);
});

test("the resolver degrades to the legacy pin when the assignments table is missing", async () => {
  const db = mockDb({
    assignmentsThrow: true,
    assignmentRows: [],
    userRow: { schoolId: "school-x", role: "SPED_LEAD", tenantId: "t1" },
  });
  const result = await loadSchoolAssignments(db, "user", "t1");
  // Pre-migration: the assignments query throws, but the legacy pin still
  // resolves so the login isn't blocked.
  assert.equal(result.length, 1);
  assert.equal(result[0].schoolId, "school-x");
  assert.equal(result[0].source, "users.school_id");
});

test("hasSchoolAssignment is true iff the school appears in the resolved set", async () => {
  // Fresh mock per probe — `mockDb` tracks select call order per instance,
  // so re-using one across multiple resolves would mis-route the queries.
  const scenario = {
    assignmentRows: [
      { schoolId: "school-a", role: "SCHOOL_ADMIN" },
      { schoolId: "school-b", role: "SPED_LEAD" },
    ],
    userRow: null,
  };
  assert.equal(await hasSchoolAssignment(mockDb(scenario), "user", "t1", "school-a"), true);
  assert.equal(await hasSchoolAssignment(mockDb(scenario), "user", "t1", "school-b"), true);
  assert.equal(await hasSchoolAssignment(mockDb(scenario), "user", "t1", "school-z"), false);
});
