/**
 * Canonical customer-admin scope resolution (school-scope canonicalization).
 *
 * Pins the ONE resolver every admin surface consumes:
 *   - the campus comes from VERIFIED session claims (primary schoolId +
 *     durable availableSchoolIds), never from the tenant id;
 *   - `?school=` is a validated preference that FAILS CLOSED when it names
 *     anything outside the assignment set — it is never silently replaced;
 *   - legacy sessions without school claims fall back to the tenant id as
 *     an EXPLICIT alias (schoolIdSource: "legacy_tenant_alias") that the
 *     services resolve through the school_tenant_aliases mapping;
 *   - a school/caseload scope without a resolved campus reads NOTHING
 *     (registry gate).
 *
 * Every fixture uses DELIBERATELY DIFFERENT UUIDs for tenantId and
 * schoolId.
 */
import { describe, expect, it } from "vitest";
import { resolveCustomerAdmin } from "../scope";
import { sourcesForRoleAndScope } from "../registry";
import type { SessionData } from "@/lib/auth/session";

const TENANT = "aaaa1111-2222-4333-8444-000000000001";
const SCHOOL_A = "bbbb1111-2222-4333-8444-00000000000a";
const SCHOOL_B = "bbbb1111-2222-4333-8444-00000000000b";
const FOREIGN_SCHOOL = "cccc1111-2222-4333-8444-00000000000c";

function session(overrides: Partial<SessionData>): SessionData {
  return {
    userId: "99991111-2222-4333-8444-000000000099",
    role: "school_admin",
    tenantId: TENANT,
    ...overrides,
  } as SessionData;
}

describe("resolveCustomerAdmin — campus resolution", () => {
  it("resolves the REAL primary school claim, never the tenant id", () => {
    const resolved = resolveCustomerAdmin(
      session({ schoolId: SCHOOL_A, availableSchoolIds: [SCHOOL_A] }),
    );
    expect(resolved?.scope.schoolId).toBe(SCHOOL_A);
    expect(resolved?.scope.schoolId).not.toBe(resolved?.scope.tenantId);
    expect(resolved?.scope.schoolIdSource).toBe("primary");
    expect(resolved?.campusDenial).toBeUndefined();
  });

  it("honors a requested campus that is in the durable assignment set", () => {
    const resolved = resolveCustomerAdmin(
      session({ schoolId: SCHOOL_A, availableSchoolIds: [SCHOOL_A, SCHOOL_B] }),
      { requestedSchoolId: SCHOOL_B },
    );
    expect(resolved?.scope.schoolId).toBe(SCHOOL_B);
    expect(resolved?.scope.schoolIdSource).toBe("selected");
  });

  it("FAILS CLOSED when the client alters the selection to an unassigned school", () => {
    const resolved = resolveCustomerAdmin(
      session({ schoolId: SCHOOL_A, availableSchoolIds: [SCHOOL_A, SCHOOL_B] }),
      { requestedSchoolId: FOREIGN_SCHOOL },
    );
    expect(resolved?.campusDenial?.code).toBe("school_not_assigned");
    expect(resolved?.scope.schoolId).toBeUndefined();
    // ...and a denied campus reads NOTHING.
    expect(sourcesForRoleAndScope("school_admin", resolved!.scope)).toEqual([]);
  });

  it("selects a sole assignment when the session has no primary claim", () => {
    const resolved = resolveCustomerAdmin(session({ availableSchoolIds: [SCHOOL_B] }));
    expect(resolved?.scope.schoolId).toBe(SCHOOL_B);
    expect(resolved?.scope.schoolIdSource).toBe("sole_assignment");
  });

  it("refuses a stale primary claim whose assignment set no longer contains it", () => {
    const resolved = resolveCustomerAdmin(
      session({ schoolId: FOREIGN_SCHOOL, availableSchoolIds: [SCHOOL_A, SCHOOL_B] }),
    );
    expect(resolved?.campusDenial?.code).toBe("assignment_revoked");
    expect(resolved?.scope.schoolId).toBeUndefined();
  });

  it("legacy sessions without school claims fall back to the EXPLICIT tenant alias", () => {
    const resolved = resolveCustomerAdmin(session({}));
    expect(resolved?.scope.schoolId).toBe(TENANT);
    expect(resolved?.scope.schoolIdSource).toBe("legacy_tenant_alias");
  });

  it("sped_lead resolves a caseload scope with the same campus rules", () => {
    const resolved = resolveCustomerAdmin(
      session({ role: "sped_lead", schoolId: SCHOOL_A, availableSchoolIds: [SCHOOL_A] }),
    );
    expect(resolved?.scope.kind).toBe("caseload");
    expect(resolved?.scope.schoolId).toBe(SCHOOL_A);
  });

  it("district_admin resolves an organization scope with no campus", () => {
    const resolved = resolveCustomerAdmin(session({ role: "district_admin" }));
    expect(resolved?.scope.kind).toBe("organization");
    expect(resolved?.scope.schoolId).toBeUndefined();
  });

  it("returns null for non-customer roles and for sessions without a tenant", () => {
    expect(resolveCustomerAdmin(session({ role: "platform_admin" as never }))).toBeNull();
    expect(resolveCustomerAdmin(session({ tenantId: undefined }))).toBeNull();
    expect(resolveCustomerAdmin(null)).toBeNull();
  });
});
