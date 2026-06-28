import { describe, it, expect } from "vitest";
import { Role } from "@aivo/security/roles";
import { Permission } from "@aivo/security/permissions";
import { CONSOLE_READ_PERMISSION, mayManage, type ConsoleKey } from "../console";
import type { PlatformActor } from "../rbac";

const actor = (role: Role, permissions?: string[]): PlatformActor => ({
  id: "u1",
  role,
  permissions,
  tenantId: null,
});

describe("console RBAC mapping", () => {
  it("maps every console key to a read permission", () => {
    const keys: ConsoleKey[] = [
      "overview", "tenants", "learners", "impersonation", "billing",
      "collaboration-limits", "feature-flags", "security", "audit",
      "ai-governance", "system-health", "jobs", "compliance", "support",
      "content", "access", "settings",
    ];
    for (const k of keys) expect(CONSOLE_READ_PERMISSION[k]).toBeTruthy();
  });

  it("super admin may manage every mutating console", () => {
    const a = actor(Role.PLATFORM_ADMIN); // role default carries *
    expect(mayManage(a, "tenants")).toBe(true);
    expect(mayManage(a, "feature-flags")).toBe(true);
    expect(mayManage(a, "learners")).toBe(true); // gated impersonation
    expect(mayManage(a, "access")).toBe(true);
  });

  it("a read-only operator cannot manage", () => {
    // Explicit session permissions override the role default (grant-aware).
    const a = actor(Role.SUPPORT, [Permission.PlatformRead, Permission.SupportRead]);
    expect(mayManage(a, "tenants")).toBe(false);
    expect(mayManage(a, "billing")).toBe(false);
    expect(mayManage(a, "feature-flags")).toBe(false);
  });

  it("only the impersonation grant unlocks learner login", () => {
    const noGrant = actor(Role.SUPPORT, [Permission.LearnerRead]);
    const withGrant = actor(Role.SUPPORT, [Permission.LearnerRead, Permission.ImpersonationStart]);
    expect(mayManage(noGrant, "learners")).toBe(false);
    expect(mayManage(withGrant, "learners")).toBe(true);
  });

  it("non-platform roles are never authorized", () => {
    const district = actor(Role.DISTRICT_ADMIN, [Permission.All]);
    expect(mayManage(district, "tenants")).toBe(false);
  });
});
