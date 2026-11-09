import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ADMIN_ROLES, ADMIN_SETTINGS_ROLES, DISTRICT_CONSOLE_ROLES, SCHOOL_CONSOLE_ROLES,
  PLATFORM_ROLES_NEVER_ALLOWED, isCustomerAdminRole,
} from "@/lib/admin/access";

const appRoot = path.resolve(__dirname, "..", "..", "..", "app");
const read = (relative: string) => fs.readFileSync(path.join(appRoot, relative), "utf8");

const ADMIN_GATES = [
  "admin/layout.tsx",
  "admin/district/layout.tsx",
  "admin/school/layout.tsx",
  "admin/settings/page.tsx",
];

describe("customer admin serves organization roles only", () => {
  it("keeps every platform role out of every allow-list", () => {
    const lists = { ADMIN_ROLES, ADMIN_SETTINGS_ROLES, DISTRICT_CONSOLE_ROLES, SCHOOL_CONSOLE_ROLES };
    for (const [name, list] of Object.entries(lists)) {
      for (const forbidden of PLATFORM_ROLES_NEVER_ALLOWED) {
        expect(list, `${name} admits ${forbidden}`).not.toContain(forbidden);
      }
    }
    expect(isCustomerAdminRole("platform_admin")).toBe(false);
    expect(isCustomerAdminRole("district_admin")).toBe(true);
    expect(isCustomerAdminRole(null)).toBe(false);
  });

  it("scopes each console to the roles that own it", () => {
    expect([...DISTRICT_CONSOLE_ROLES]).toEqual(["district_admin"]);
    expect([...SCHOOL_CONSOLE_ROLES]).toEqual(["school_admin", "sped_lead"]);
    // A school admin cannot reach the district console, and a district admin
    // does not administer an individual school's console — both are enforced
    // again by admin-svc, which pins the caller to their own scope.
    expect(DISTRICT_CONSOLE_ROLES).not.toContain("school_admin");
    expect(SCHOOL_CONSOLE_ROLES).not.toContain("district_admin");
  });

  it("has no gate that names a platform role inline", () => {
    // The regression this replaces: two layouts hand-listed "platform_admin"
    // in their role checks. Gates now read the shared lists above, so the
    // boundary is stated once and asserted here.
    const offenders = ADMIN_GATES.filter((file) => {
      const code = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      return /["']platform_admin["']/.test(code);
    });
    expect(offenders).toEqual([]);
  });
});

describe("customer compliance never touches the platform tier", () => {
  const walk = (dir: string): string[] =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
          entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
        )
      : [];

  it("no customer file fetches a platform-compliance endpoint or renders the platform tier", () => {
    // Acceptance row A9: the customer app never fetches platform-compliance
    // endpoints and never renders the platform score. The SOC2/vendor-risk
    // posture is AIVO's; a district sees its own tenant-scoped model plus a
    // "managed by AIVO" note.
    const webSrc = path.resolve(__dirname, "..", "..", "..");
    const files = [
      ...walk(path.join(webSrc, "app", "admin")),
      ...walk(path.join(webSrc, "components", "admin")),
      ...walk(path.join(webSrc, "lib", "api")),
    ].filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"));
    const offenders = files.filter((f) => {
      const code = fs.readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      return /platform-compliance|\/api\/platform\/compliance|tier:\s*["']platform["']/.test(code);
    });
    expect(offenders.map((f) => path.relative(webSrc, f))).toEqual([]);
  });
});

describe("no platform console is reachable from the customer app", () => {
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
    );

  it("routes no admin page at a platform-only path", () => {
    // Platform consoles live on their own host in apps/platform-admin. A route
    // here with one of these names would ship control-plane surface area to a
    // district browser even if it 403'd — the URL alone leaks the shape.
    const PLATFORM_ONLY = ["tenants", "impersonation", "feature-flags", "ai-governance", "pilots", "system-health"];
    const routes = walk(path.join(appRoot, "admin"))
      .filter((file) => file.endsWith("page.tsx"))
      .map((file) => path.relative(appRoot, path.dirname(file)));
    const leaks = routes.filter((route) =>
      PLATFORM_ONLY.some((segment) => route.split(path.sep).includes(segment)),
    );
    expect(leaks).toEqual([]);
  });
});
