import { describe, it, expect } from "vitest";
import { buildCapabilityMatrix } from "../capability-matrix";
import { Role } from "@aivo/security/roles";

describe("buildCapabilityMatrix", () => {
  const matrix = buildCapabilityMatrix();
  const find = (area: string) => matrix.rows.find((r) => r.area.startsWith(area))!;

  it("lists every platform role as a column", () => {
    const keys = matrix.roles.map((r) => r.key);
    expect(keys).toContain(Role.PLATFORM_ADMIN);
    expect(keys).toContain(Role.FINANCE);
    expect(keys).toContain(Role.SUPPORT);
  });

  it("super admin sees at least read on every area (carries *)", () => {
    for (const row of matrix.rows) {
      expect(row.access[Role.PLATFORM_ADMIN]).not.toBe("none");
    }
  });

  it("super admin manages areas that define a manage action", () => {
    // Tenants/billing/flags/security/etc define a manage permission → manage.
    // Learners/audit/support have no manage action in the matrix → read only.
    expect(find("Tenants").access[Role.PLATFORM_ADMIN]).toBe("manage");
    expect(find("Billing").access[Role.PLATFORM_ADMIN]).toBe("manage");
    expect(find("Learners").access[Role.PLATFORM_ADMIN]).toBe("read");
    expect(find("Global audit").access[Role.PLATFORM_ADMIN]).toBe("read");
  });

  it("finance manages billing but not tenants", () => {
    expect(find("Billing").access[Role.FINANCE]).toBe("manage");
    expect(find("Tenants").access[Role.FINANCE]).toBe("none");
  });

  it("support cannot reach FERPA-scoped learner data", () => {
    expect(find("Learners").access[Role.SUPPORT]).toBe("none");
  });

  it("devops manages feature flags and security", () => {
    expect(find("Feature flags").access[Role.DEVOPS]).toBe("manage");
    expect(find("Security").access[Role.DEVOPS]).toBe("manage");
  });
});
