/**
 * SPED_LEAD admin-auth integration (ADMIN-SPED-001 / section 2.4 of the
 * admin-review plan): the role flows through every seam — identity-svc role
 * mapping, role landing page, role label, settings route, RBAC permissions —
 * so a SPED lead lands on /admin (school overview) with a SPED workspace
 * label instead of falling back to "parent" or being rejected by the shell.
 *
 * The owning backend remains the security boundary; these assertions cover
 * the UX-layer seam that previously dropped SPED leads on the floor.
 */
import { describe, it, expect } from "vitest";
import { mapIdentityRole } from "@/lib/auth/identity";
import {
  isAdminRole,
  isSchoolScopedAdminRole,
  roleHome,
  roleSettings,
  roleLabelKey,
} from "@/lib/auth/roles";
import { can, isAdmin } from "@/server/core/rbac";

describe("SPED_LEAD admin-auth seam", () => {
  it("identity-svc SPED_LEAD maps to the sped_lead frontend role (was falling back to parent)", () => {
    expect(mapIdentityRole("SPED_LEAD")).toBe("sped_lead");
  });

  it("admits sped_lead as a school-scoped admin role", () => {
    expect(isAdminRole("sped_lead")).toBe(true);
    expect(isSchoolScopedAdminRole("sped_lead")).toBe(true);
    // The principal is also school-scoped; district/platform are not.
    expect(isSchoolScopedAdminRole("school_admin")).toBe(true);
    expect(isSchoolScopedAdminRole("district_admin")).toBe(false);
    expect(isSchoolScopedAdminRole("platform_admin")).toBe(false);
  });

  it("lands a SPED lead on the school console (/admin), not a consumer app", () => {
    expect(roleHome("sped_lead")).toBe("/admin");
    expect(roleSettings("sped_lead")).toBe("/admin/settings");
  });

  it("uses the SPED-specific badge instead of the generic admin label", () => {
    expect(roleLabelKey("sped_lead")).toBe("auth.admin.spedBadge");
    expect(roleLabelKey("school_admin")).toBe("auth.admin.badge");
  });

  it("server-side rbac admits SPED IEP/progress writes but denies billing/devices", () => {
    const sped = { id: "u-sped", role: "sped_lead" as const, tenantId: "lincoln" };
    expect(can(sped, "iep:read")).toBe(true);
    expect(can(sped, "iep:write")).toBe(true);
    expect(can(sped, "progress:read")).toBe(true);
    expect(can(sped, "progress:write")).toBe(true);
    expect(can(sped, "audit:write")).toBe(true);
    // D-14: a SPED lead is a district brain approver for a learner with no parent.
    expect(can(sped, "brain:read")).toBe(true);
    expect(can(sped, "brain:write")).toBe(true);
    // Denied by default — these are principal/district powers per the plan.
    expect(can(sped, "billing:manage")).toBe(false);
    expect(can(sped, "device:manage")).toBe(false);
    expect(can(sped, "integrations:manage")).toBe(false);
    expect(can(sped, "trust:manage")).toBe(false);
    expect(can(sped, "content:manage")).toBe(false);
  });

  it("considers SPED leads as admins for shell-role gating", () => {
    expect(isAdmin("sped_lead")).toBe(true);
  });
});
