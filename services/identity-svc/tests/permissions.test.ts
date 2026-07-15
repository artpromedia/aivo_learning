import { test } from "node:test";
import assert from "node:assert/strict";
import { Permission } from "@aivo/security";
import {
  delegatedAdminRbacV2Enabled,
  grantCoversScope,
  grantIsActive,
  grantsForRequest,
  isGrantScopeType,
  permissionsForCurrentRole,
  requestHasPermission,
  requestHasPermissionForScope,
  requestPermissionForScope,
  type GrantLike,
} from "../src/lib/permissions.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const SCHOOL_X = "33333333-3333-4333-8333-333333333333";
const SCHOOL_Y = "44444444-4444-4444-8444-444444444444";

const future = () => new Date(Date.now() + 3600_000);
const past = () => new Date(Date.now() - 3600_000);

function grant(overrides: Partial<GrantLike> = {}): GrantLike {
  return {
    permission: Permission.StaffRead,
    scopeType: "school",
    scopeId: SCHOOL_X,
    expiresAt: null,
    revokedAt: null,
    ...overrides,
  };
}

test("permissionsForCurrentRole derives only the active role permission set", () => {
  const permissions = permissionsForCurrentRole("DISTRICT_ADMIN");
  assert.ok(permissions.includes(Permission.SchoolCreate));
  assert.ok(!permissions.includes(Permission.StaffProvision));
});

test("requestHasPermission falls back to the role matrix when token claims are absent", () => {
  assert.equal(
    requestHasPermission({ role: "SCHOOL_ADMIN" }, Permission.LearnerCreate),
    true,
  );
  assert.equal(
    requestHasPermission({ role: "SCHOOL_ADMIN" }, Permission.SchoolCreate),
    false,
  );
});

test("requestHasPermission uses the current token permission bag, not available roles", () => {
  const payload = {
    role: "TEACHER",
    permissions: [Permission.ClassRead, Permission.ClassWrite],
    availableRoles: ["TEACHER", "DISTRICT_ADMIN"],
  };
  assert.equal(requestHasPermission(payload, Permission.ClassWrite), true);
  assert.equal(requestHasPermission(payload, Permission.SchoolCreate), false);
});

test("delegatedAdminRbacV2Enabled defaults off", () => {
  assert.equal(delegatedAdminRbacV2Enabled(), false);
});

// ---------------------------------------------------------------------------
// RBAC v2 — normalized grant union (static matrix ∪ active scoped grants)
// ---------------------------------------------------------------------------

test("grant union: a tenant/district-wide grant fills a matrix hole; static baseline unchanged", () => {
  // SPED_LEAD's matrix has SchoolRead but NOT StaffRead.
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  assert.equal(requestHasPermission(sped, Permission.StaffRead), false, "no grants → matrix only");
  const grants = [grant({ scopeType: "district", scopeId: TENANT })];
  assert.equal(requestHasPermission(sped, Permission.StaffRead, grants, TENANT), true);
  // Union never removes matrix permissions.
  assert.equal(requestHasPermission(sped, Permission.SchoolRead, grants, TENANT), true);
});

test("negative: a school-scoped grant never satisfies an unscoped (district-wide) check", () => {
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  const grants = [grant({ scopeType: "school", scopeId: SCHOOL_X })];
  assert.equal(requestHasPermission(sped, Permission.StaffRead, grants, TENANT), false);
});

test("scope-aware: grant for school X authorizes school X and ONLY school X", () => {
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  const grants = [grant({ scopeType: "school", scopeId: SCHOOL_X })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, grants, TENANT),
    true,
  );
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_Y }, grants, TENANT),
    false,
    "school X grant must not authorize school Y",
  );
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "district", scopeId: TENANT }, grants, TENANT),
    false,
    "school grant must not satisfy a district-wide check",
  );
  assert.equal(
    requestHasPermissionForScope(sped, Permission.SchoolWrite, { scopeType: "school", scopeId: SCHOOL_X }, grants, TENANT),
    false,
    "grant only carries the permission it names",
  );
});

test("scope-aware: wider grants cover narrower scopes within their own tenant only", () => {
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  const districtGrant = [grant({ scopeType: "district", scopeId: TENANT })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, districtGrant, TENANT),
    true,
    "district grant covers any school in the district",
  );
  const tenantGrant = [grant({ scopeType: "tenant", scopeId: TENANT })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "district", scopeId: TENANT }, tenantGrant, TENANT),
    true,
    "tenant grant covers district scope",
  );
  // Same grant evaluated against a request pinned to a DIFFERENT tenant
  // (defense in depth — the loader already tenant-filters).
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, districtGrant, OTHER_TENANT),
    false,
    "wide grants stop at their tenant boundary",
  );
});

test("expiry honored: an expired grant authorizes nothing; a future expiry still works", () => {
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  const expired = [grant({ expiresAt: past() })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, expired, TENANT),
    false,
  );
  const live = [grant({ expiresAt: future() })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, live, TENANT),
    true,
  );
});

test("revocation is immediate: a revoked grant authorizes nothing", () => {
  const sped = { role: "SPED_LEAD", tenantId: TENANT, sub: "u1" };
  const revoked = [grant({ revokedAt: new Date() })];
  assert.equal(
    requestHasPermissionForScope(sped, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, revoked, TENANT),
    false,
  );
  assert.equal(grantIsActive(grant({ revokedAt: new Date() })), false);
  assert.equal(grantIsActive(grant({ expiresAt: past() })), false);
  assert.equal(grantIsActive(grant()), true);
});

test("grantCoversScope fails closed on unknown scope types and isGrantScopeType validates", () => {
  assert.equal(
    grantCoversScope(grant({ scopeType: "galaxy" }), { scopeType: "school", scopeId: SCHOOL_X }, TENANT),
    false,
  );
  assert.equal(isGrantScopeType("school"), true);
  assert.equal(isGrantScopeType("tenant"), true);
  assert.equal(isGrantScopeType("district"), true);
  assert.equal(isGrantScopeType("SCHOOL"), false);
  assert.equal(isGrantScopeType(""), false);
});

test("requestHasPermissionForScope denies anonymous / role-less payloads outright", () => {
  const grants = [grant({ scopeType: "tenant", scopeId: TENANT })];
  assert.equal(
    requestHasPermissionForScope(null, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, grants, TENANT),
    false,
  );
  assert.equal(
    requestHasPermissionForScope({ role: null }, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }, grants, TENANT),
    false,
  );
});

// ---------------------------------------------------------------------------
// Per-request cache: one load per (user, tenant) per request, nothing shared
// across requests — revocation lands on the very next request.
// ---------------------------------------------------------------------------

function fakeDbReturning(rowsPerCall: GrantLike[][], calls: { count: number }) {
  return {
    select() {
      return {
        from() {
          return {
            where: async () => {
              const rows = rowsPerCall[Math.min(calls.count, rowsPerCall.length - 1)];
              calls.count += 1;
              return rows;
            },
          };
        },
      };
    },
  };
}

test("grantsForRequest caches per request object and never across requests", async () => {
  const calls = { count: 0 };
  const active = [grant()];
  const db = fakeDbReturning([active, []], calls);
  const reqA: any = { user: { sub: "u1", role: "SPED_LEAD", tenantId: TENANT } };

  const first = await grantsForRequest(reqA, db, { userId: "u1", tenantId: TENANT });
  const second = await grantsForRequest(reqA, db, { userId: "u1", tenantId: TENANT });
  assert.equal(calls.count, 1, "same request → single query");
  assert.deepEqual(first, second);

  // A NEW request re-queries and sees the revocation (empty set).
  const reqB: any = { user: { sub: "u1", role: "SPED_LEAD", tenantId: TENANT } };
  const afterRevoke = await grantsForRequest(reqB, db, { userId: "u1", tenantId: TENANT });
  assert.equal(calls.count, 2, "new request → fresh query");
  assert.deepEqual(afterRevoke, []);
});

test("requestPermissionForScope: static matrix short-circuits without touching the db", async () => {
  let queried = false;
  const db = {
    select() {
      queried = true;
      throw new Error("must not query for matrix-satisfied checks");
    },
  };
  const req: any = {
    user: { sub: "u1", role: "DISTRICT_ADMIN", tenantId: TENANT },
    tenantId: TENANT,
  };
  const ok = await requestPermissionForScope(req, db, Permission.DistrictRead, {
    scopeType: "district",
    scopeId: TENANT,
  });
  assert.equal(ok, true);
  assert.equal(queried, false);
});

test("requestPermissionForScope unions db grants for a matrix hole (scope enforced)", async () => {
  const calls = { count: 0 };
  const db = fakeDbReturning([[grant({ scopeType: "school", scopeId: SCHOOL_X })]], calls);
  const req: any = {
    user: { sub: "u1", role: "SPED_LEAD", tenantId: TENANT },
    tenantId: TENANT,
    schoolId: SCHOOL_X,
  };
  assert.equal(
    await requestPermissionForScope(req, db, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_X }),
    true,
  );
  assert.equal(
    await requestPermissionForScope(req, db, Permission.StaffRead, { scopeType: "school", scopeId: SCHOOL_Y }),
    false,
    "cached grants still respect scope on every check",
  );
  assert.equal(calls.count, 1, "both checks share the one per-request load");
});
