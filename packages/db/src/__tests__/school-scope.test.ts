/**
 * The shared school-scope resolver — every admit/deny branch of
 * `resolveSchoolAccessContext` (school-scope canonicalization).
 *
 * Every fixture uses DELIBERATELY DIFFERENT UUIDs for tenant and school
 * ids: the equality `tenantId === schoolId` is the defect this resolver
 * eliminates, so no test may depend on it — except the explicit
 * legacy-school-tenant adapter cases, where the SAME id is exercised as a
 * MAPPING key (tenants.type = B2B_SCHOOL / school_tenant_aliases), never
 * as an equality between a caller claim and a path param.
 */
import { describe, expect, it } from "vitest";
import { resolveSchoolAccessContext, resolveSchoolRecord } from "../school-scope.js";
import { createSchoolScopeFakeDb } from "../test-helpers.js";

// Organizations.
const DISTRICT_A = "aaaaaaaa-1111-4a11-8a11-000000000001";
const DISTRICT_B = "bbbbbbbb-2222-4b22-8b22-000000000002";
/** Legacy single-school tenant with NO schools row (pre-migration). */
const LEGACY_SCHOOL_TENANT = "cccccccc-3333-4c33-8c33-000000000003";
/** Legacy single-school tenant WITH a canonical schools row + alias. */
const ALIASED_SCHOOL_TENANT = "dddddddd-4444-4d44-8d44-000000000004";

// Schools — none of these equals any tenant id.
const SCHOOL_A1 = "11111111-aaaa-4aaa-8aaa-000000000011";
const SCHOOL_A2 = "22222222-aaaa-4aaa-8aaa-000000000022";
const SCHOOL_B1 = "33333333-bbbb-4bbb-8bbb-000000000033";
const CANONICAL_OF_ALIASED = "44444444-dddd-4ddd-8ddd-000000000044";

// Actors.
const MULTI_ADMIN = "99999999-0000-4000-8000-000000000101";
const SINGLE_ADMIN = "99999999-0000-4000-8000-000000000102";
const SPED_LEAD_USER = "99999999-0000-4000-8000-000000000103";
const REVOKED_ADMIN = "99999999-0000-4000-8000-000000000104";
const DISTRICT_ADMIN_USER = "99999999-0000-4000-8000-000000000105";
const LEGACY_ADMIN = "99999999-0000-4000-8000-000000000106";
const PLATFORM_OPERATOR = "99999999-0000-4000-8000-000000000107";

function fakeDb() {
  return createSchoolScopeFakeDb({
    tenants: [
      { id: DISTRICT_A, type: "B2B_DISTRICT", name: "District A" },
      { id: DISTRICT_B, type: "B2B_DISTRICT", name: "District B" },
      { id: LEGACY_SCHOOL_TENANT, type: "B2B_SCHOOL", name: "Legacy School" },
      { id: ALIASED_SCHOOL_TENANT, type: "B2B_SCHOOL", name: "Aliased School" },
    ],
    schools: [
      { id: SCHOOL_A1, tenantId: DISTRICT_A, name: "Campus A1" },
      { id: SCHOOL_A2, tenantId: DISTRICT_A, name: "Campus A2" },
      { id: SCHOOL_B1, tenantId: DISTRICT_B, name: "Campus B1" },
      { id: CANONICAL_OF_ALIASED, tenantId: ALIASED_SCHOOL_TENANT, name: "Aliased Campus" },
    ],
    aliases: [
      {
        legacyTenantId: ALIASED_SCHOOL_TENANT,
        schoolId: CANONICAL_OF_ALIASED,
        tenantId: ALIASED_SCHOOL_TENANT,
        createdSchool: true,
      },
    ],
    assignments: [
      { userId: MULTI_ADMIN, tenantId: DISTRICT_A, schoolId: SCHOOL_A1, role: "SCHOOL_ADMIN" },
      { userId: MULTI_ADMIN, tenantId: DISTRICT_A, schoolId: SCHOOL_A2, role: "SCHOOL_ADMIN" },
      { userId: SINGLE_ADMIN, tenantId: DISTRICT_A, schoolId: SCHOOL_A1, role: "SCHOOL_ADMIN" },
      { userId: SPED_LEAD_USER, tenantId: DISTRICT_A, schoolId: SCHOOL_A1, role: "SPED_LEAD" },
      {
        userId: REVOKED_ADMIN,
        tenantId: DISTRICT_A,
        schoolId: SCHOOL_A2,
        role: "SCHOOL_ADMIN",
        removedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    users: [
      { id: MULTI_ADMIN, tenantId: DISTRICT_A, role: "SCHOOL_ADMIN", schoolId: SCHOOL_A1 },
      { id: SINGLE_ADMIN, tenantId: DISTRICT_A, role: "SCHOOL_ADMIN", schoolId: SCHOOL_A1 },
      { id: SPED_LEAD_USER, tenantId: DISTRICT_A, role: "SPED_LEAD", schoolId: SCHOOL_A1 },
      { id: REVOKED_ADMIN, tenantId: DISTRICT_A, role: "SCHOOL_ADMIN", schoolId: null },
      { id: DISTRICT_ADMIN_USER, tenantId: DISTRICT_A, role: "DISTRICT_ADMIN", schoolId: null },
      { id: LEGACY_ADMIN, tenantId: LEGACY_SCHOOL_TENANT, role: "SCHOOL_ADMIN", schoolId: null },
    ],
  });
}

describe("resolveSchoolRecord", () => {
  it("resolves a canonical schools row with its owning tenant", async () => {
    const record = await resolveSchoolRecord(fakeDb(), SCHOOL_A1);
    expect(record).toMatchObject({
      schoolId: SCHOOL_A1,
      tenantId: DISTRICT_A,
      mapping: "schools_table",
      singleCampusTenant: false,
    });
    expect(record?.campusKeys).toEqual([SCHOOL_A1]);
  });

  it("maps a legacy alias id to its canonical school with both campus keys", async () => {
    const record = await resolveSchoolRecord(fakeDb(), ALIASED_SCHOOL_TENANT);
    expect(record).toMatchObject({
      schoolId: CANONICAL_OF_ALIASED,
      tenantId: ALIASED_SCHOOL_TENANT,
      mapping: "alias",
      singleCampusTenant: true,
    });
    expect(record?.campusKeys).toEqual([CANONICAL_OF_ALIASED, ALIASED_SCHOOL_TENANT]);
  });

  it("resolving the canonical id of an aliased school keeps the alias key", async () => {
    const record = await resolveSchoolRecord(fakeDb(), CANONICAL_OF_ALIASED);
    expect(record?.mapping).toBe("schools_table");
    expect(record?.singleCampusTenant).toBe(true);
    expect(record?.campusKeys).toContain(ALIASED_SCHOOL_TENANT);
  });

  it("accepts a pre-migration B2B_SCHOOL tenant as its own sole campus", async () => {
    const record = await resolveSchoolRecord(fakeDb(), LEGACY_SCHOOL_TENANT);
    expect(record).toMatchObject({
      schoolId: LEGACY_SCHOOL_TENANT,
      tenantId: LEGACY_SCHOOL_TENANT,
      mapping: "legacy_school_tenant",
      singleCampusTenant: true,
    });
  });

  it("resolves nothing for an unknown id and for a non-school tenant id", async () => {
    expect(await resolveSchoolRecord(fakeDb(), "55555555-9999-4999-8999-000000000055")).toBeNull();
    expect(await resolveSchoolRecord(fakeDb(), DISTRICT_A)).toBeNull();
  });
});

describe("resolveSchoolAccessContext — positive matrix", () => {
  it("admits a district admin to each school of their own tenant", async () => {
    for (const school of [SCHOOL_A1, SCHOOL_A2]) {
      const res = await resolveSchoolAccessContext(
        fakeDb(),
        { sub: DISTRICT_ADMIN_USER, role: "DISTRICT_ADMIN", tenantId: DISTRICT_A },
        school,
      );
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.ctx.tenantId).toBe(DISTRICT_A);
        expect(res.ctx.schoolId).toBe(school);
        expect(res.ctx.schoolId).not.toBe(res.ctx.tenantId);
      }
    }
  });

  it("admits a single-school admin to their assigned school", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      SCHOOL_A1,
    );
    expect(res.ok).toBe(true);
  });

  it("admits a multi-school admin switching between assigned campuses", async () => {
    for (const school of [SCHOOL_A1, SCHOOL_A2]) {
      const res = await resolveSchoolAccessContext(
        fakeDb(),
        {
          sub: MULTI_ADMIN,
          role: "SCHOOL_ADMIN",
          tenantId: DISTRICT_A,
          schoolId: SCHOOL_A1,
          availableSchoolIds: [SCHOOL_A1, SCHOOL_A2],
        },
        school,
      );
      expect(res.ok, `campus ${school}`).toBe(true);
      if (res.ok) expect(res.ctx.schoolId).toBe(school);
    }
  });

  it("defaults a school-scoped role to its primary school claim when no school is requested", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      undefined,
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.ctx.schoolId).toBe(SCHOOL_A1);
  });

  it("admits a SPED lead only to their assigned school", async () => {
    const ok = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SPED_LEAD_USER, role: "SPED_LEAD", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      SCHOOL_A1,
    );
    expect(ok.ok).toBe(true);
    const denied = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SPED_LEAD_USER, role: "SPED_LEAD", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      SCHOOL_A2,
    );
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe("school_not_assigned");
  });

  it("preserves impersonation attribution on the resolved context", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      {
        sub: SINGLE_ADMIN,
        role: "SCHOOL_ADMIN",
        tenantId: DISTRICT_A,
        schoolId: SCHOOL_A1,
        impersonatedBy: PLATFORM_OPERATOR,
      },
      SCHOOL_A1,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ctx.actor.impersonatedBy).toBe(PLATFORM_OPERATOR);
      expect(res.ctx.actor.sub).toBe(SINGLE_ADMIN);
    }
  });

  it("admits a legacy school-tenant admin to their sole campus via the typed adapter", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: LEGACY_ADMIN, role: "SCHOOL_ADMIN", tenantId: LEGACY_SCHOOL_TENANT },
      LEGACY_SCHOOL_TENANT,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ctx.mapping).toBe("legacy_school_tenant");
      expect(res.ctx.singleCampusTenant).toBe(true);
    }
  });

  it("resolves a legacy alias request to the canonical school id", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: LEGACY_ADMIN, role: "SCHOOL_ADMIN", tenantId: ALIASED_SCHOOL_TENANT },
      ALIASED_SCHOOL_TENANT,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ctx.schoolId).toBe(CANONICAL_OF_ALIASED);
      expect(res.ctx.campusKeys).toEqual([CANONICAL_OF_ALIASED, ALIASED_SCHOOL_TENANT]);
    }
  });
});

describe("resolveSchoolAccessContext — negative matrix (fails closed)", () => {
  it("refuses a school admin requesting an unassigned school in the SAME tenant", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      SCHOOL_A2,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("school_not_assigned");
      expect(res.status).toBe(403);
    }
  });

  it("refuses a school admin requesting another tenant's school", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A, schoolId: SCHOOL_A1 },
      SCHOOL_B1,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("school_not_in_tenant");
  });

  it("refuses a district admin requesting another tenant's school", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: DISTRICT_ADMIN_USER, role: "DISTRICT_ADMIN", tenantId: DISTRICT_A },
      SCHOOL_B1,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("school_not_in_tenant");
  });

  it("refuses a cross-tenant request for a legacy school-tenant id", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: DISTRICT_ADMIN_USER, role: "DISTRICT_ADMIN", tenantId: DISTRICT_A },
      LEGACY_SCHOOL_TENANT,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("school_not_in_tenant");
  });

  it("names a revoked assignment as assignment_revoked, not merely unassigned", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: REVOKED_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A },
      SCHOOL_A2,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("assignment_revoked");
  });

  it("refuses an unknown role", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "TEACHER", tenantId: DISTRICT_A },
      SCHOOL_A1,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("invalid_scope");
  });

  it("refuses PLATFORM_ADMIN outright — impersonation is the only operator path", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: PLATFORM_OPERATOR, role: "PLATFORM_ADMIN", tenantId: DISTRICT_A },
      SCHOOL_A1,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("invalid_scope");
  });

  it("refuses a missing tenant claim", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: SINGLE_ADMIN, role: "SCHOOL_ADMIN", schoolId: SCHOOL_A1 },
      SCHOOL_A1,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("invalid_scope");
      expect(res.status).toBe(400);
    }
  });

  it("refuses a school-scoped role with no resolvable campus", async () => {
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: REVOKED_ADMIN, role: "SCHOOL_ADMIN", tenantId: DISTRICT_A },
      undefined,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("school_not_selected");
  });

  it("never authorizes through id equality: a token whose tenant equals the requested id but names no school record is refused", async () => {
    // DISTRICT_A is a real tenant, but not a school — the old guards would
    // have admitted payload.tenantId === :schoolId here.
    const res = await resolveSchoolAccessContext(
      fakeDb(),
      { sub: DISTRICT_ADMIN_USER, role: "DISTRICT_ADMIN", tenantId: DISTRICT_A },
      DISTRICT_A,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("school_not_in_tenant");
  });
});
