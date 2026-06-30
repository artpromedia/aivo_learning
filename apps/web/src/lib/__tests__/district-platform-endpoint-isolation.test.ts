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
 *   - /admin/settings rendering platform-only policy toggles that 403
 *
 * These are static source/contract assertions so they run without a live
 * backend. They pin the invariant: the CUSTOMER (district/school) admin surface
 * never calls PLATFORM control-plane endpoints, and never hardcodes a demo
 * organization name. If anyone re-introduces `listTenants()` into a customer
 * header, or re-points a customer card at `/api/admin/overview/*` or
 * `/api/admin-svc/settings/platform`, this fails loudly.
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

// The customer (org-admin) surfaces rendered for a district / school admin.
const CUSTOMER_ADMIN_SOURCES = [
  "components/admin/AdminAccountMenu.tsx",
  "components/admin/DistrictOverview.tsx",
  "components/admin/SchoolOverview.tsx",
  "components/admin/AdminSettingsClient.tsx",
];

// Platform control-plane signals that must never appear in a customer surface.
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

  it("customer API client does not export the platform tenant directory or platform settings mutators", () => {
    const api = read("lib/api/index.ts");
    for (const exported of [
      "export const listTenants",
      "export const getAdminSettings",
      "export const setAdminMfaRequired",
      "export const setAuditLogging",
    ]) {
      expect(api, `customer client must not define "${exported}"`).not.toContain(exported);
    }
  });
});

describe("no demo organization name leaks into the customer console (§5 regression)", () => {
  for (const rel of CUSTOMER_ADMIN_SOURCES) {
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
  it("DistrictOverview binds the eyebrow + account menu to the payload's districtName", () => {
    const src = read("components/admin/DistrictOverview.tsx");
    // Real name comes from the tenant-scoped overview payload, not an i18n stub.
    expect(src).toContain("overview.data.districtName");
    expect(src).toContain("workspaceName={districtName");
  });

  it("SchoolOverview binds the eyebrow + account menu to the payload's schoolName", () => {
    const src = read("components/admin/SchoolOverview.tsx");
    expect(src).toContain("overview.data.schoolName");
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

describe("test harness can locate the web package root", () => {
  it("resolves apps/web from the test file URL", () => {
    expect(() => readFileSync(WEB + "package.json", "utf8")).not.toThrow();
  });
});
