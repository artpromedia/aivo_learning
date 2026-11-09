import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Regression tests for the observed district-admin console failures
 * (§7 / §35 of the district-admin SaaS plan):
 *
 *   - GET /api/admin/overview/tenants → 403  (platform endpoint called from the
 *     district console's account menu)
 *   - "Oakland Unified" demo stub shown for unrelated districts
 *
 * These are static source/contract assertions so they run without a live
 * backend. They pin the invariant: the CUSTOMER (district/school) admin
 * consoles never call PLATFORM control-plane endpoints, and no admin surface
 * hardcodes a demo organization name. If anyone re-introduces `listTenants()`
 * into a customer header or re-points a customer card at
 * `/api/admin/overview/*`, this fails loudly.
 *
 * EXCEPTION (check-admin-e2e-wiring gate): the /admin/settings surface
 * (AdminSettingsClient) is the ONE surface sanctioned to call the admin-svc
 * platform routes (`/api/admin-svc/settings/platform`, `admin-mfa-required`,
 * `platform/system-health`, `tenants/:id`) — wired end-to-end with NO local
 * success. Authorization stays with the backend (the platform namespace 403s
 * org-scoped roles), and the client must render that refusal honestly as a
 * "managed by platform operators" state. The dedicated describe block below
 * pins exactly that contract.
 */

// apps/web/src/
const SRC = fileURLToPath(new URL("../../", import.meta.url));
// apps/web/
const WEB = fileURLToPath(new URL("../../../", import.meta.url));

const read = (rel: string) => readFileSync(SRC + rel, "utf8");

/**
 * Strip comments so the endpoint/demo-name scans inspect executable code only —
 * the source files document the removed platform endpoints (and the historical
 * "Oakland Unified" leak) in their headers on purpose, and those explanations
 * must not trip the guard. Block comments (including JSX block comments) and
 * line comments are removed; `://` (e.g. https URLs) is preserved.
 */
const stripComments = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");

const readCode = (rel: string) => stripComments(read(rel));

// The customer (org-admin) consoles rendered for a district / school admin.
// AdminSettingsClient is deliberately NOT in this list: per the
// check-admin-e2e-wiring gate it is the one surface wired to the admin-svc
// platform settings/health/tenant routes (see the dedicated block below).
const CUSTOMER_ADMIN_SOURCES = [
  "components/admin/AdminAccountMenu.tsx",
  // Redesigned customer-admin command center (one shared architecture,
  // three role compositions) — held to the same invariant.
  "components/admin/dashboard/AdminDashboardShell.tsx",
  "components/admin/dashboard/AdminDashboardToolbar.tsx",
  "components/admin/SchoolSpedWorkspace.tsx",
  "lib/admin-dashboard/build-dashboard.ts",
  "lib/admin-dashboard/registry.ts",
  "lib/admin-dashboard/district-builders.ts",
  "lib/admin-dashboard/school-builders.ts",
  "lib/admin-dashboard/sped-builders.ts",
  "lib/admin-dashboard/sources/district.ts",
  "lib/admin-dashboard/sources/school.ts",
  "lib/admin-dashboard/sources/sped.ts",
  // New district-admin consoles (DoD §15/§16/§17) — held to the same invariant.
  "components/admin/DistrictInvitations.tsx",
  "components/admin/DistrictCurriculumConsole.tsx",
  "components/admin/DistrictProvisioning.tsx",
  "components/admin/DistrictProvisioningBatch.tsx",
];

// Every admin surface, including the sanctioned settings client — used for the
// demo-org-name scan, which has no exceptions.
const ALL_ADMIN_SOURCES = [...CUSTOMER_ADMIN_SOURCES, "components/admin/AdminSettingsClient.tsx"];

// Platform control-plane signals that must never appear in a customer console.
const PLATFORM_ENDPOINT_SIGNALS = [
  "listTenants",
  "/api/admin/overview", // tenants/kpis/users/districts/... — all platform-only
  "getAdminSettings",
  "setAdminMfaRequired",
  "setAuditLogging",
  "/api/admin-svc/settings/platform",
];

// Seeded demo organization names that must never leak into a production surface.
const DEMO_ORG_NAMES = ["Oakland Unified", "Lincoln Elementary", "Demo District", "Sample District"];

describe("district/school console never calls platform-admin endpoints (§7 regression)", () => {
  for (const rel of CUSTOMER_ADMIN_SOURCES) {
    it(`${rel} references no platform control-plane endpoint`, () => {
      const src = readCode(rel);
      for (const signal of PLATFORM_ENDPOINT_SIGNALS) {
        expect(src, `${rel} must not reference platform signal "${signal}"`).not.toContain(signal);
      }
    });
  }

  it("customer API client does not export the platform tenant directory or unsanctioned platform mutators", () => {
    const api = read("lib/api/index.ts");
    // getAdminSettings / setAdminMfaRequired are sanctioned (admin-e2e-wiring
    // gate) and asserted positively below; the directory + audit-logging
    // mutator remain platform-app-only.
    for (const exported of ["export const listTenants", "export const setAuditLogging"]) {
      expect(api, `customer client must not define "${exported}"`).not.toContain(exported);
    }
  });
});

describe("/admin/settings is wired end-to-end to admin-svc, honestly (check-admin-e2e-wiring)", () => {
  it("the API client backs settings/MFA/health/tenant reads with the real admin-svc routes", () => {
    const api = read("lib/api/index.ts");
    for (const signal of [
      "export const getAdminSettings",
      "export const setAdminMfaRequired",
      "export const getAdminSystemHealth",
      "export const getAdminTenant",
      "/api/admin-svc/settings/platform",
      "/api/admin-svc/settings/admin-mfa-required",
      "/api/admin-svc/platform/system-health",
      "/api/admin-svc/tenants/",
    ]) {
      expect(api, `api client must wire "${signal}"`).toContain(signal);
    }
  });

  it("AdminSettingsClient loads backend state and renders a backend refusal honestly", () => {
    const src = readCode("components/admin/AdminSettingsClient.tsx");
    expect(src).toContain("api.getAdminSettings");
    expect(src).toContain("api.setAdminMfaRequired");
    expect(src).toContain("api.getAdminSystemHealth");
    expect(src).toContain("api.getAdminTenant");
    // The backend owns authorization — a 403 must surface as an explicit
    // "managed by platform operators" state, never a fake toggle.
    expect(src).toContain("SVC_403");
    expect(src).toContain("platformManaged");
    // The personal-MFA setter must never stand in for the platform policy.
    expect(src).not.toContain("setTwoFactor");
    // The platform tenant DIRECTORY stays out; only the caller's own tenant
    // record (getAdminTenant) is read.
    expect(src).not.toContain("listTenants");
    expect(src).not.toContain("/api/admin/overview");
  });
});

describe("no demo organization name leaks into the customer console (§5 regression)", () => {
  for (const rel of ALL_ADMIN_SOURCES) {
    it(`${rel} hardcodes no demo organization name`, () => {
      const src = readCode(rel);
      for (const name of DEMO_ORG_NAMES) {
        expect(src, `${rel} must not hardcode "${name}"`).not.toContain(name);
      }
    });
  }

  it("admin scope labels are generic, not seeded demo organizations", () => {
    const messages = JSON.parse(read("../messages/en.json")) as {
      admin: { district: { scopeName: string }; school: { scopeName: string; scopeNameSped: string } };
    };
    const labels = [
      messages.admin.district.scopeName,
      messages.admin.school.scopeName,
      messages.admin.school.scopeNameSped,
    ];
    for (const label of labels) {
      for (const name of DEMO_ORG_NAMES) {
        expect(label, `scope label "${label}" must not be a demo org name`).not.toContain(name);
      }
    }
  });
});

describe("overview headers render the real, tenant-scoped organization name (§4)", () => {
  it("the dashboard header binds the REAL org/school display name from the tenant-scoped payload", () => {
    // The orchestrator refines the scope's displayName from the payload's
    // organization/school summary source — never an i18n stub, never a
    // client-supplied hint.
    const orchestrator = read("lib/admin-dashboard/build-dashboard.ts");
    expect(orchestrator).toContain("displayName: org.data.name");
    expect(orchestrator).toContain("displayName: bag.schoolSummary.data.name");
    // And the toolbar renders exactly that scope field (with a localized
    // fallback when the read failed — null, never a fake name).
    const toolbar = read("components/admin/dashboard/AdminDashboardToolbar.tsx");
    expect(toolbar).toContain("vm.scope.displayName");
  });

  it("AdminAccountMenu uses the scoped memberships endpoint, not the platform tenant list", () => {
    const src = read("components/admin/AdminAccountMenu.tsx");
    expect(src).toContain("workspaceName");
    // The switcher is populated from the caller's OWN memberships (scoped), never
    // the platform-wide tenant directory. The platform-signal scan above already
    // asserts no listTenants / /api/admin/overview reference.
    expect(src).toContain("getMyWorkspaces");
  });
});

describe("new district consoles use well-formed, identity-scoped endpoints (DoD §15/§16/§17/§36)", () => {
  const api = read("lib/api/index.ts");

  // The exact api functions added for the new district consoles.
  const NEW_DISTRICT_FUNCTIONS = [
    "listDistrictInvitations",
    "resendDistrictInvitation",
    "revokeDistrictInvitation",
    "getDistrictCurriculum",
    "listDistrictCurriculumUnmapped",
    "previewCurriculumLocation",
    "updateDistrictCurriculumPolicy",
    "getProvisioningSummary",
    "listProvisioningBatches",
    "getProvisioningBatch",
    "recordProvisioningBatch",
  ];

  it("every new district api function is exported", () => {
    for (const fn of NEW_DISTRICT_FUNCTIONS) {
      expect(api, `missing export ${fn}`).toContain(`export const ${fn}`);
    }
  });

  it("new district endpoints target the identity service (never a platform namespace)", () => {
    // All /api/district/* literals in the client must be routed through the
    // "identity" BFF svc — never "admin"/platform. Pull each viaService* call's
    // (svc, path) pair and assert district paths use identity.
    const callRe = /viaService(?:Write)?<[^>]*>\(\s*"([a-z-]+)",\s*(?:`|")([^`"$]*)/g;
    let m: RegExpExecArray | null;
    let checked = 0;
    while ((m = callRe.exec(api))) {
      const [, svc, path] = m;
      if (path.includes("/api/district/")) {
        expect(svc, `district path "${path}" must use the identity svc, got "${svc}"`).toBe("identity");
        checked++;
      }
    }
    expect(checked, "expected to inspect several district endpoints").toBeGreaterThan(10);
  });

  it("no malformed / duplicated API path segments in the client (DoD §36)", () => {
    // Guard against the doubled-segment class of bug (e.g. /api/api/,
    // district/district, /api/district/district/). The one legitimate doubled
    // token is the BFF proxy prefix `admin/admin` (svc name + route prefix),
    // which is constructed in the transport layer, not here.
    const MALFORMED = [
      "/api/api/",
      "district/district",
      "/api/district/api/",
      "invitations/invitations",
      "curriculum/curriculum",
      "provisioning/provisioning",
    ];
    for (const bad of MALFORMED) {
      expect(api, `client must not contain malformed path fragment "${bad}"`).not.toContain(bad);
    }
  });
});

describe("test harness can locate the web package root", () => {
  it("resolves apps/web from the test file URL", () => {
    expect(() => readFileSync(WEB + "package.json", "utf8")).not.toThrow();
  });
});
