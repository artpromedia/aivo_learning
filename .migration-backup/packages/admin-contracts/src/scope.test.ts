/**
 * Pure campus-selection semantics (school-scope canonicalization).
 *
 * Every fixture uses DELIBERATELY DIFFERENT ids for tenant and school —
 * the `tenantId === schoolId` equality is the defect this contract
 * eliminates; the only same-id case is the explicit legacy-alias fallback,
 * where the tenant id is a MAPPING KEY the server resolves through
 * `school_tenant_aliases`.
 */
import { describe, expect, it } from "vitest";
import {
  isScopeErrorCode,
  scopeDenial,
  selectSchoolForScope,
  SCOPE_ERROR_CODES,
} from "./scope.js";

const TENANT = "aaaa0000-1111-4222-8333-000000000001";
const SCHOOL_A = "bbbb0000-1111-4222-8333-00000000000a";
const SCHOOL_B = "bbbb0000-1111-4222-8333-00000000000b";
const UNLISTED = "cccc0000-1111-4222-8333-00000000000c";

describe("selectSchoolForScope", () => {
  it("honors a requested campus inside the durable set", () => {
    const r = selectSchoolForScope({
      requestedSchoolId: SCHOOL_B,
      primarySchoolId: SCHOOL_A,
      availableSchoolIds: [SCHOOL_A, SCHOOL_B],
      tenantId: TENANT,
    });
    expect(r).toEqual({ ok: true, schoolId: SCHOOL_B, source: "selected" });
  });

  it("fails closed on a requested campus outside the set — never silently replaced", () => {
    const r = selectSchoolForScope({
      requestedSchoolId: UNLISTED,
      primarySchoolId: SCHOOL_A,
      availableSchoolIds: [SCHOOL_A, SCHOOL_B],
      tenantId: TENANT,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("school_not_assigned");
  });

  it("defaults to the primary claim when it is a member of the set", () => {
    const r = selectSchoolForScope({
      primarySchoolId: SCHOOL_A,
      availableSchoolIds: [SCHOOL_A, SCHOOL_B],
      tenantId: TENANT,
    });
    expect(r).toEqual({ ok: true, schoolId: SCHOOL_A, source: "primary" });
  });

  it("refuses a primary claim the durable set no longer contains (revoked)", () => {
    const r = selectSchoolForScope({
      primarySchoolId: UNLISTED,
      availableSchoolIds: [SCHOOL_A],
      tenantId: TENANT,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("assignment_revoked");
  });

  it("selects a sole assignment; demands a selection for multi-campus with no signal", () => {
    expect(
      selectSchoolForScope({ availableSchoolIds: [SCHOOL_B], tenantId: TENANT }),
    ).toEqual({ ok: true, schoolId: SCHOOL_B, source: "sole_assignment" });

    const multi = selectSchoolForScope({
      availableSchoolIds: [SCHOOL_A, SCHOOL_B],
      tenantId: TENANT,
    });
    expect(multi.ok).toBe(false);
    if (!multi.ok) expect(multi.code).toBe("school_not_selected");
  });

  it("falls back to the explicit tenant alias only when permitted and nothing durable exists", () => {
    const allowed = selectSchoolForScope({ tenantId: TENANT, allowLegacyTenantAlias: true });
    expect(allowed).toEqual({ ok: true, schoolId: TENANT, source: "legacy_tenant_alias" });

    const strict = selectSchoolForScope({ tenantId: TENANT });
    expect(strict.ok).toBe(false);
    if (!strict.ok) expect(strict.code).toBe("school_not_selected");
  });
});

describe("scope error vocabulary", () => {
  it("carries exactly the five canonical codes", () => {
    expect([...SCOPE_ERROR_CODES]).toEqual([
      "school_not_selected",
      "school_not_assigned",
      "school_not_in_tenant",
      "assignment_revoked",
      "invalid_scope",
    ]);
    expect(isScopeErrorCode("school_not_in_tenant")).toBe(true);
    expect(isScopeErrorCode("forbidden_cross_tenant")).toBe(false);
  });

  it("maps codes to fail-closed statuses", () => {
    expect(scopeDenial("school_not_selected", "x").status).toBe(400);
    expect(scopeDenial("school_not_assigned", "x").status).toBe(403);
    expect(scopeDenial("invalid_scope", "x", 400).status).toBe(400);
  });
});
