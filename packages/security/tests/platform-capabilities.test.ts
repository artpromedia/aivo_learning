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
  highRiskOperation,
  HIGH_RISK_OPERATIONS,
  STEP_UP_SCOPES,
  type PlatformCapability,
} from "../src/index.js";
import { decidePlatformCapability as decideViaSlimPlatformEntry } from "../src/platform.js";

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
    // C02: authors program inputs and operates the queue; never approves,
    // qualifies or revokes.
    "model_program.author",
    "model_program.operate",
    "model_program.read",
    "platform.read",
    "security.manage",
    "security.read",
    "settings.manage",
    "tenants.read",
  ],
  // Read-only Engineering: not one manage capability, anywhere. (C02 keeps
  // it that way: model_program.read only — authoring / operating the
  // training queue is a DEVOPS or PLATFORM_ADMIN seat, an explicit grant
  // decision this row would have to change.)
  [Role.ENGINEERING]: [
    "ai.read",
    "audit.read",
    "curriculum.read",
    "flags.read",
    "jobs.read",
    "model_program.read",
    "platform.read",
    "security.read",
  ],
  [Role.FINANCE]: [
    "billing.manage",
    "billing.read",
    "compliance.read",
    "platform.read",
    // Round-2 S2: price campaigns end to end. publish/revoke ride the
    // billing:manage Finance already held, plus a per-operation step-up.
    "price_campaigns.draft",
    "price_campaigns.publish",
    "price_campaigns.read",
    "price_campaigns.revoke",
    // RT-08: Finance reads deals/orders and is the seat that commercially
    // authorizes an order (billing:manage); it never drafts or issues quotes.
    "sales.order.authorize",
    "sales.order.suspend",
    "sales.read",
    "tenants.read",
  ],
  // RT-08: Sales runs the deal → quote → order → fulfillment workflow but
  // cannot commercially authorize its own order (no billing:manage).
  [Role.SALES]: [
    "billing.read",
    "platform.read",
    "price_campaigns.read",
    "sales.deal.close",
    "sales.fulfillment.request",
    "sales.fulfillment.retry",
    "sales.order.create",
    "sales.order.cancel",
    "sales.quote.create",
    "sales.quote.issue",
    "sales.read",
    "tenants.manage",
    "tenants.read",
  ],
  // ai:read carries the model-program READ view (readiness / registry
  // summaries); Marketing holds no model-program mutation.
  [Role.MARKETING]: [
    "ai.read",
    // P6 (D05): the content-workflow lanes ride the same ContentManage wire
    // permission content.manage already granted this seat — the legacy
    // publish route was already reachable here. Publication and withdrawal
    // are additionally step-up-gated (content:publish) per operation, and a
    // permission bag can still revoke each lane individually.
    "content.author",
    "content.manage",
    "content.publish",
    "content.review",
    "content.withdraw",
    "curriculum.read",
    "model_program.read",
    "platform.read",
    // Round-2 S2: Marketing plans price campaigns (read + draft) but never
    // publishes or revokes one — that needs billing:manage + step-up.
    "price_campaigns.draft",
    "price_campaigns.read",
    "tenants.read",
  ],
  [Role.SECURITY]: [
    "ai.read",
    "audit.read",
    "compliance.manage",
    "compliance.read",
    "flags.read",
    "impersonation.start",
    "learners.read",
    // C02: rights withdrawal is a trust decision — Security revokes; it
    // never authors, approves, qualifies or operates campaigns.
    "model_program.read",
    "model_program.revoke",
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

// ── C02: model-program governance capabilities ───────────────────────────

const MODEL_PROGRAM_MUTATIONS = [
  "model_program.author",
  "model_program.approve",
  "model_program.qualify",
  "model_program.operate",
  "model_program.revoke",
] as const;

test("C02: customer-facing and finance seats hold NO model-program mutation capability", () => {
  for (const role of [Role.SALES, Role.SUPPORT, Role.MARKETING, Role.CUSTOMER_CARE, Role.FINANCE]) {
    for (const capability of MODEL_PROGRAM_MUTATIONS) {
      assert.equal(hasPlatformCapability({ role }, capability), false, `${role} × ${capability}`);
    }
  }
  // …and neither does any customer-facing org role, whatever it carries.
  for (const role of [Role.DISTRICT_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.PARENT]) {
    for (const capability of ["model_program.read", ...MODEL_PROGRAM_MUTATIONS] as const) {
      assert.equal(hasPlatformCapability({ role }, capability), false, `${role} × ${capability}`);
    }
  }
});

test("C02: the model-program seats are exactly PLATFORM_ADMIN + DEVOPS (author/operate) + SECURITY (revoke)", () => {
  assert.deepEqual(rolesWithPlatformCapability("model_program.author").sort(), [Role.DEVOPS, Role.PLATFORM_ADMIN]);
  assert.deepEqual(rolesWithPlatformCapability("model_program.operate").sort(), [Role.DEVOPS, Role.PLATFORM_ADMIN]);
  assert.deepEqual(rolesWithPlatformCapability("model_program.approve"), [Role.PLATFORM_ADMIN]);
  assert.deepEqual(rolesWithPlatformCapability("model_program.qualify"), [Role.PLATFORM_ADMIN]);
  assert.deepEqual(rolesWithPlatformCapability("model_program.revoke").sort(), [Role.PLATFORM_ADMIN, Role.SECURITY]);
  assert.deepEqual(rolesWithPlatformCapability("model_program.read").sort(), [
    Role.DEVOPS,
    Role.ENGINEERING,
    Role.MARKETING,
    Role.PLATFORM_ADMIN,
    Role.SECURITY,
  ]);
  // A narrowed bag loses what it does not name; the wildcard cannot be smuggled.
  assert.equal(
    hasPlatformCapability({ role: Role.DEVOPS, permissions: [Permission.ModelProgramAuthor] }, "model_program.operate"),
    false,
  );
  assert.equal(hasPlatformCapability({ role: Role.DEVOPS, permissions: ["*"] }, "model_program.approve"), false);
  assert.equal(hasPlatformCapability({ role: Role.PLATFORM_ADMIN, permissions: [] }, "model_program.approve"), false);
});

test("C02: approve / qualify / revoke are step-up-gated high-risk operations; author / operate are not", () => {
  for (const key of ["model_program.approve", "model_program.qualify", "model_program.revoke"] as const) {
    assert.equal(capabilityStepUpScope(key), "config:update");
    const op = highRiskOperation(key);
    assert.ok(op, `${key} registered in HIGH_RISK_OPERATIONS`);
    assert.equal(op?.scope, "config:update");
    assert.equal(op?.permission, decidePlatformCapability({ role: Role.PLATFORM_ADMIN }, key).permission);
  }
  assert.equal(capabilityStepUpScope("model_program.author"), null);
  assert.equal(capabilityStepUpScope("model_program.operate"), null);
  assert.equal(highRiskOperation("model_program.author"), null);
  assert.equal(highRiskOperation("model_program.operate"), null);
});

test("WS1 (addendum C3): collaboration limits and provider registry create/publish are step-up-gated", () => {
  const limits = highRiskOperation("contract.collaboration_limits.write");
  assert.ok(limits, "contract.collaboration_limits.write registered");
  assert.equal(limits?.scope, "config:update");
  // Same wire permission as the billing.manage capability the route checks.
  assert.equal(limits?.permission, Permission.BillingManage);
  assert.equal(
    limits?.permission,
    decidePlatformCapability({ role: Role.PLATFORM_ADMIN }, "billing.manage").permission,
  );
  for (const key of ["integration.provider.create", "integration.provider.publish"] as const) {
    const op = highRiskOperation(key);
    assert.ok(op, `${key} registered`);
    assert.equal(op?.scope, "config:update");
    assert.equal(op?.permission, Permission.IntegrationsManage);
  }
  // Edits, tests, pause/resume/retire are not in the registry: only create
  // and publish change what the fleet trusts.
  assert.equal(highRiskOperation("integration.provider.update"), null);
});

test("S2: price campaign publish/revoke are step-up-gated billing:manage operations; read/draft are not", () => {
  for (const key of ["price_campaigns.publish", "price_campaigns.revoke"] as const) {
    const op = highRiskOperation(key);
    assert.ok(op, `${key} registered in HIGH_RISK_OPERATIONS`);
    assert.equal(op?.scope, "pricing:publish");
    assert.equal(op?.permission, Permission.BillingManage);
    assert.equal(capabilityStepUpScope(key), "pricing:publish");
    assert.equal(op?.permission, decidePlatformCapability({ role: Role.PLATFORM_ADMIN }, key).permission);
  }
  assert.equal(highRiskOperation("price_campaigns.draft"), null);
  assert.equal(capabilityStepUpScope("price_campaigns.read"), null);
  assert.deepEqual(rolesWithPlatformCapability("price_campaigns.publish").sort(), [Role.FINANCE, Role.PLATFORM_ADMIN]);
  assert.deepEqual(rolesWithPlatformCapability("price_campaigns.draft").sort(), [
    Role.FINANCE,
    Role.MARKETING,
    Role.PLATFORM_ADMIN,
  ]);
  // A narrowed bag: draft without read is draft only; org roles hold nothing.
  assert.equal(
    hasPlatformCapability({ role: Role.MARKETING, permissions: [Permission.PriceCampaignsDraft] }, "price_campaigns.read"),
    false,
  );
  assert.equal(
    hasPlatformCapability({ role: Role.DISTRICT_ADMIN, permissions: [Permission.PriceCampaignsRead] }, "price_campaigns.read"),
    false,
  );
});

test("C02: the slim ./platform entry decides with the SAME canonical function", () => {
  assert.equal(decideViaSlimPlatformEntry, decidePlatformCapability);
  assert.deepEqual(
    decideViaSlimPlatformEntry({ role: Role.SALES, sub: "s-1" }, "model_program.author"),
    decidePlatformCapability({ role: Role.SALES, sub: "s-1" }, "model_program.author"),
  );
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


// ── RT-08: sales workflow capabilities ───────────────────────────────────

test("RT-08: the sales capabilities map to SALES/FINANCE/PLATFORM_ADMIN with separation of duties", () => {
  assert.deepEqual(rolesWithPlatformCapability("sales.read").sort(), [
    Role.FINANCE,
    Role.PLATFORM_ADMIN,
    Role.SALES,
  ]);
  for (const key of [
    "sales.quote.create",
    "sales.quote.issue",
    "sales.order.create",
    "sales.fulfillment.request",
    "sales.fulfillment.retry",
  ] as const) {
    assert.deepEqual(rolesWithPlatformCapability(key).sort(), [Role.PLATFORM_ADMIN, Role.SALES], key);
  }
  // The seat that sells never certifies payment; the seat that certifies
  // payment never issues quotes.
  assert.deepEqual(rolesWithPlatformCapability("sales.order.authorize").sort(), [
    Role.FINANCE,
    Role.PLATFORM_ADMIN,
  ]);
  assert.equal(hasPlatformCapability({ role: Role.SALES }, "sales.order.authorize"), false);
  assert.equal(hasPlatformCapability({ role: Role.FINANCE }, "sales.quote.issue"), false);
  // Customer-facing org roles and impersonation tokens hold none of them.
  for (const role of [Role.DISTRICT_ADMIN, Role.SCHOOL_ADMIN, Role.PARENT]) {
    assert.equal(hasPlatformCapability({ role }, "sales.read"), false, role);
  }
  assert.equal(
    hasPlatformCapability({ role: Role.SALES, impersonatedBy: "op-1" }, "sales.quote.create"),
    false,
  );
  // A narrowed bag keeps only what it names.
  assert.equal(
    hasPlatformCapability({ role: Role.SALES, permissions: [Permission.SalesRead] }, "sales.quote.create"),
    false,
  );
  assert.equal(
    hasPlatformCapability({ role: Role.SALES, permissions: [Permission.SalesRead] }, "sales.read"),
    true,
  );
});

test("RT-08: quote issue and order authorization are step-up-gated in their own scopes", () => {
  const issue = highRiskOperation("sales.quote.issue");
  assert.ok(issue, "sales.quote.issue registered");
  assert.equal(issue?.scope, "quote:issue");
  assert.equal(issue?.permission, Permission.SalesManage);
  assert.equal(capabilityStepUpScope("sales.quote.issue"), "quote:issue");

  const authorize = highRiskOperation("sales.order.authorize");
  assert.ok(authorize, "sales.order.authorize registered");
  assert.equal(authorize?.scope, "order:authorize");
  assert.equal(authorize?.permission, Permission.BillingManage);
  assert.equal(capabilityStepUpScope("sales.order.authorize"), "order:authorize");

  assert.ok((STEP_UP_SCOPES as readonly string[]).includes("quote:issue"));
  assert.ok((STEP_UP_SCOPES as readonly string[]).includes("order:authorize"));
  // No other operation shares either scope (no cross-replay).
  for (const scope of ["quote:issue", "order:authorize"]) {
    const users = Object.entries(HIGH_RISK_OPERATIONS)
      .filter(([, v]) => v.scope === scope)
      .map(([k]) => k);
    assert.equal(users.length, 1, `${scope} used by ${users.join(", ")}`);
  }
  // Drafting, acceptance and fulfillment are not step-up operations.
  for (const key of ["sales.quote.create", "sales.order.create", "sales.fulfillment.request", "sales.fulfillment.retry"]) {
    assert.equal(highRiskOperation(key), null, key);
    assert.equal(capabilityStepUpScope(key), null, key);
  }
});

test("RT-08: lifecycle endings — close/cancel are Sales, suspend/resume are Finance with their own step-up", () => {
  for (const key of ["sales.deal.close", "sales.order.cancel"] as const) {
    assert.deepEqual(rolesWithPlatformCapability(key).sort(), [Role.PLATFORM_ADMIN, Role.SALES], key);
    assert.equal(capabilityStepUpScope(key), null, key);
  }
  assert.deepEqual(rolesWithPlatformCapability("sales.order.suspend").sort(), [Role.FINANCE, Role.PLATFORM_ADMIN]);
  assert.equal(capabilityStepUpScope("sales.order.suspend"), "order:suspend");
  for (const key of ["sales.order.suspend", "sales.order.resume"]) {
    const op = highRiskOperation(key);
    assert.ok(op, `${key} registered`);
    assert.equal(op?.scope, "order:suspend");
    assert.equal(op?.permission, Permission.BillingManage);
  }
  assert.ok((STEP_UP_SCOPES as readonly string[]).includes("order:suspend"));
  // The scope is shared by the suspend/resume pair only.
  const users = Object.entries(HIGH_RISK_OPERATIONS)
    .filter(([, v]) => v.scope === "order:suspend")
    .map(([k]) => k)
    .sort();
  assert.deepEqual(users, ["sales.order.resume", "sales.order.suspend"]);
  // A new customer tenant is created through the existing tenant-create gate.
  assert.equal(highRiskOperation("tenant.create")?.scope, "district:create");
  assert.equal(hasPlatformCapability({ role: Role.SALES }, "tenants.manage"), true);
});
