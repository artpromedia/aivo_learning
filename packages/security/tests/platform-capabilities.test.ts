/**
 * The COMPLETE platform role × capability matrix, pinned (admin-estate
 * Prompt 2). Every row below is an explicit policy decision: a change to a
 * role's authority must edit this file, which is what makes it a decision
 * instead of drift. Also proves the fail-closed edges: unknown roles,
 * unknown capabilities, customer roles carrying overlapping permissions,
 * impersonation tokens, revoked (empty-bag) sessions, narrowed bags, and
 * wildcard smuggling.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Role,
  Permission,
  PLATFORM_ADMIN_ROLES,
  allPlatformCapabilities,
  decidePlatformCapability,
  hasPlatformCapability,
  platformCapabilitiesForRole,
  rolesWithPlatformCapability,
  platformDenialEvent,
  capabilityStepUpScope,
  type PlatformCapability,
} from "../src/index.js";

/** THE matrix. Keys sorted for stable diffs. */
const EXPECTED: Record<string, readonly PlatformCapability[]> = {
  // Wildcard: every capability, the two documented super-only ones included.
  [Role.PLATFORM_ADMIN]: [...allPlatformCapabilities].sort(),
  [Role.DEVOPS]: [
    "ai.read",
    "audit.read",
    "compliance.read",
    "flags.manage",
    "flags.read",
    "jobs.manage",
    "jobs.read",
    "platform.read",
    "security.manage",
    "security.read",
    "settings.manage",
    "tenants.read",
  ],
  // Read-only Engineering: not one manage capability, anywhere.
  [Role.ENGINEERING]: [
    "ai.read",
    "audit.read",
    "curriculum.read",
    "flags.read",
    "jobs.read",
    "platform.read",
    "security.read",
  ],
  [Role.FINANCE]: [
    "billing.manage",
    "billing.read",
    "compliance.read",
    "platform.read",
    "tenants.read",
  ],
  [Role.SALES]: ["billing.read", "platform.read", "tenants.manage", "tenants.read"],
  [Role.MARKETING]: ["ai.read", "content.manage", "curriculum.read", "platform.read", "tenants.read"],
  [Role.SECURITY]: [
    "ai.read",
    "audit.read",
    "compliance.manage",
    "compliance.read",
    "flags.read",
    "impersonation.start",
    "learners.read",
    "platform.read",
    "security.manage",
    "security.read",
    "settings.manage",
  ],
  [Role.SUPPORT]: [
    "impersonation.start",
    "learners.read",
    "platform.read",
    "support.manage",
    "support.read",
    "tenants.read",
    "users.read",
  ],
  // Customer Care = Support minus impersonation, by definition.
  [Role.CUSTOMER_CARE]: [
    "learners.read",
    "platform.read",
    "support.manage",
    "support.read",
    "tenants.read",
    "users.read",
  ],
};

test("the full role × capability matrix matches the pinned policy", () => {
  assert.deepEqual(
    [...PLATFORM_ADMIN_ROLES].sort(),
    Object.keys(EXPECTED).sort(),
    "every platform role has a pinned row",
  );
  for (const role of PLATFORM_ADMIN_ROLES) {
    assert.deepEqual(
      platformCapabilitiesForRole(role).sort(),
      [...EXPECTED[role]].sort(),
      `capability set for ${role}`,
    );
  }
});

test("read-only engineering cannot mutate (no manage/impersonation capability)", () => {
  for (const capability of platformCapabilitiesForRole(Role.ENGINEERING)) {
    assert.match(capability, /\.read$/, `ENGINEERING holds non-read capability ${capability}`);
  }
});

test("customer care never impersonates; support does", () => {
  assert.equal(hasPlatformCapability({ role: Role.CUSTOMER_CARE }, "impersonation.start"), false);
  assert.equal(hasPlatformCapability({ role: Role.SUPPORT }, "impersonation.start"), true);
  assert.deepEqual(rolesWithPlatformCapability("impersonation.start").sort(), [
    Role.PLATFORM_ADMIN,
    Role.SECURITY,
    Role.SUPPORT,
  ]);
});

test("customer-support operators cannot reach finance, security or config mutations", () => {
  for (const role of [Role.SUPPORT, Role.CUSTOMER_CARE]) {
    for (const capability of [
      "billing.manage",
      "security.manage",
      "flags.manage",
      "settings.manage",
      "compliance.manage",
      "tenants.manage",
      "users.manage",
    ] as const) {
      assert.equal(hasPlatformCapability({ role }, capability), false, `${role} × ${capability}`);
    }
  }
});

test("Security & Trust holds exactly its granted security operations", () => {
  const security = { role: Role.SECURITY };
  assert.equal(hasPlatformCapability(security, "security.manage"), true);
  assert.equal(hasPlatformCapability(security, "compliance.manage"), true);
  assert.equal(hasPlatformCapability(security, "impersonation.start"), true);
  // …and nothing beyond the grant:
  assert.equal(hasPlatformCapability(security, "billing.manage"), false);
  assert.equal(hasPlatformCapability(security, "tenants.manage"), false);
  assert.equal(hasPlatformCapability(security, "jobs.manage"), false);
  assert.equal(hasPlatformCapability(security, "flags.manage"), false);
  assert.equal(hasPlatformCapability(security, "users.manage"), false);
  assert.equal(hasPlatformCapability(security, "statusPage.manage"), false);
});

test("super-admin-only capabilities: wildcard baseline only, never via bag", () => {
  for (const capability of ["statusPage.manage", "curriculumSources.manage"] as const) {
    assert.deepEqual(rolesWithPlatformCapability(capability), [Role.PLATFORM_ADMIN]);
    // A bag claiming `*` on a non-super role is stripped (wildcard is role
    // authority) — smuggling denied.
    assert.equal(
      hasPlatformCapability({ role: Role.DEVOPS, permissions: ["*"] }, capability),
      false,
    );
    // A NARROWED super (explicit bag without `*`) also loses it.
    assert.equal(
      hasPlatformCapability(
        { role: Role.PLATFORM_ADMIN, permissions: [Permission.SecurityWrite] },
        capability,
      ),
      false,
    );
  }
});

test("fail-closed edges: unknown role, unknown capability, customer roles, stale sessions", () => {
  // Unknown / absent roles hold nothing.
  assert.deepEqual(platformCapabilitiesForRole("INTERN"), []);
  assert.deepEqual(platformCapabilitiesForRole(null), []);
  assert.equal(decidePlatformCapability({ role: "INTERN" }, "platform.read").allowed, false);
  assert.equal(
    (decidePlatformCapability({ role: "INTERN" }, "platform.read") as { reason: string }).reason,
    "not_platform_role",
  );
  // Unknown capability authorizes nobody — the super admin included.
  const unknown = decidePlatformCapability({ role: Role.PLATFORM_ADMIN }, "totally.new");
  assert.equal(unknown.allowed, false);
  assert.equal((unknown as { reason: string }).reason, "unknown_capability");
  // Customer roles never hold platform capabilities, even where the wire
  // permission overlaps (a district admin's user:manage is not users.manage).
  assert.equal(hasPlatformCapability({ role: Role.DISTRICT_ADMIN }, "users.manage"), false);
  assert.equal(hasPlatformCapability({ role: Role.SCHOOL_ADMIN }, "platform.read"), false);
  // A revoked session (explicitly empty bag) holds nothing, role regardless.
  assert.equal(
    hasPlatformCapability({ role: Role.PLATFORM_ADMIN, permissions: [] }, "platform.read"),
    false,
  );
  // A narrowed bag keeps only what it names.
  const narrowed = { role: Role.DEVOPS, permissions: [Permission.JobsRead] };
  assert.equal(hasPlatformCapability(narrowed, "jobs.read"), true);
  assert.equal(hasPlatformCapability(narrowed, "jobs.manage"), false);
  assert.equal(hasPlatformCapability(narrowed, "security.manage"), false);
});

test("impersonation tokens are refused for every platform capability", () => {
  for (const claims of [
    { role: Role.PLATFORM_ADMIN, impersonatedBy: "op-1" },
    { role: Role.SECURITY, imp: true },
  ]) {
    for (const capability of allPlatformCapabilities) {
      const d = decidePlatformCapability(claims, capability);
      assert.equal(d.allowed, false, `${JSON.stringify(claims)} × ${capability}`);
    }
  }
});

test("impersonation and high-risk capability classes carry step-up scopes", () => {
  assert.equal(capabilityStepUpScope("impersonation.start"), "user:impersonate");
  assert.equal(capabilityStepUpScope("flags.manage"), "config:update");
  assert.equal(capabilityStepUpScope("devices.manage"), "focus:release");
  assert.equal(capabilityStepUpScope("billing.read"), null);
  assert.equal(capabilityStepUpScope("no.such.capability"), null);
});

test("denial events are structured, machine-readable, and secret-free", () => {
  const decision = decidePlatformCapability(
    { role: Role.ENGINEERING, sub: "eng-1", tenantId: null },
    "jobs.manage",
  );
  assert.equal(decision.allowed, false);
  if (decision.allowed) throw new Error("unreachable");
  const event = platformDenialEvent(decision, { role: Role.ENGINEERING, sub: "eng-1" }, {
    service: "admin-svc",
    method: "POST",
    path: "/api/admin-svc/jobs/x/run-now",
  });
  assert.equal(event.event, "platform_authz_denied");
  assert.equal(event.capability, "jobs.manage");
  assert.equal(event.reason, "missing_permission");
  assert.equal(event.requiredPermission, Permission.JobsManage);
  assert.equal(event.actorRole, Role.ENGINEERING);
  assert.equal(event.impersonated, false);
});
