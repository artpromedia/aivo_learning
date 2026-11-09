import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CREATE_INTENTS, OPERATOR_MENU_ITEM, PALETTE_ACTIONS, PLATFORM_NAV, NAV_ICONS,
} from "@/components/nav/platform-admin-nav";
import enMessages from "../../../../messages/en.json";
import { NAV_MANAGE_PERMISSION, NAV_PERMISSION, ROLE_ACCESS, ROLES, canSee, type PlatformRole } from "@/lib/rbac/roles";
import { isNavItemActive } from "@/lib/nav-active";

/**
 * Navigation architecture tests (command-center spec §3/§7 + Phase 8):
 * unique keys, no one-item groups, permission coverage, no-role-gains-access
 * on the integrations split, nested-route active state, and the palette
 * intent contract (every ?new= is consumed by a real destination).
 */

const ALL_ITEMS = PLATFORM_NAV.flatMap((g) => g.items);
const ROLES_ALL = Object.keys(ROLES) as PlatformRole[];

describe("nav registry shape", () => {
  it("uses the seven workflow groups, in triage order (ids — labels live in catalogs)", () => {
    expect(PLATFORM_NAV.map((g) => g.groupKey)).toEqual([
      "commandCenter",
      // Intelligence Operations (design handoff): the content-and-model
      // pipeline consoles, between triage and revenue.
      "intelligence",
      "customers",
      "learning",
      "operations",
      "trust",
      "administration",
    ]);
  });

  it("gives every group, item, and palette action a label in the en catalog (ids never render raw)", () => {
    const groups = enMessages.shell.nav.groups as Record<string, string>;
    const items = enMessages.shell.nav.items as Record<string, string>;
    const actions = enMessages.shell.palette.actions as Record<string, string>;
    for (const g of PLATFORM_NAV) {
      expect(groups[g.groupKey], `no shell.nav.groups.${g.groupKey}`).toBeTruthy();
      for (const it of g.items) expect(items[it.navKey], `no shell.nav.items.${it.navKey}`).toBeTruthy();
    }
    expect(items[OPERATOR_MENU_ITEM.navKey]).toBeTruthy();
    for (const a of PALETTE_ACTIONS) {
      expect(actions[a.actionKey], `no shell.palette.actions.${a.actionKey}`).toBeTruthy();
    }
  });

  it("has no one-item groups and no duplicate navKeys", () => {
    for (const group of PLATFORM_NAV) {
      expect(group.items.length, group.groupKey).toBeGreaterThanOrEqual(2);
    }
    const keys = ALL_ITEMS.map((it) => it.navKey);
    expect(new Set(keys).size).toBe(keys.length);
    // settings lives in the operator menu, not the sidebar.
    expect(keys).not.toContain("settings");
    expect(OPERATOR_MENU_ITEM.navKey).toBe("settings");
  });

  it("gives every console a permission and an icon", () => {
    for (const item of ALL_ITEMS) {
      expect(NAV_PERMISSION[item.navKey], `${item.navKey} has no permission`).toBeDefined();
      expect(NAV_ICONS[item.navKey], `${item.navKey} has no icon`).toBeDefined();
    }
  });

  it("registers corrections under Learning with the canonical content-manage gates", () => {
    const item = ALL_ITEMS.find((entry) => entry.navKey === "corrections");
    expect(item?.href).toBe("/platform/corrections");
    expect(PLATFORM_NAV.find((group) => group.items.includes(item!))?.groupKey).toBe("learning");
    expect(NAV_ICONS.corrections).toBeDefined();
    expect(NAV_PERMISSION.corrections).toBe(NAV_PERMISSION.content);
    expect(NAV_MANAGE_PERMISSION.corrections).toBe(NAV_MANAGE_PERMISSION.content);
  });

  it("keeps integrations visible to every family — read-only, no role gained access", () => {
    for (const role of ROLES_ALL) {
      // Visibility parity with the settings key it used to ride.
      expect(canSee(role, "integrations"), role).toBe(true);
      expect(ROLE_ACCESS[role].integrations, role).toBe("read");
    }
  });

  // Pure re-statement of navForRole (which is server-only): filter by canSee,
  // drop empty groups. The layout uses the same canSee, so this pins behavior.
  const groupsFor = (role: PlatformRole) =>
    PLATFORM_NAV.map((g) => ({ ...g, items: g.items.filter((it) => canSee(role, it.navKey)) })).filter(
      (g) => g.items.length > 0,
    );

  it("filters groups server-side and drops empty groups", () => {
    const careGroups = groupsFor("care");
    expect(careGroups.some((g) => g.groupKey === "trust")).toBe(false);
    const careKeys = careGroups.flatMap((g) => g.items.map((i) => i.navKey));
    expect(careKeys).not.toContain("impersonation");
    expect(careKeys).toContain("support");
    // Engineering: diagnostic consoles only, nothing commercial.
    const engKeys = groupsFor("engineering").flatMap((g) => g.items.map((i) => i.navKey));
    expect(engKeys).not.toContain("billing");
    expect(engKeys).toContain("system-health");
  });
});

describe("nested-route active state", () => {
  it("prefix-matches nested routes and keeps /platform exact", () => {
    expect(isNavItemActive("/platform/tenants", "/platform/tenants")).toBe(true);
    expect(isNavItemActive("/platform/tenants/t_123", "/platform/tenants")).toBe(true);
    expect(isNavItemActive("/platform/tenants-other", "/platform/tenants")).toBe(false);
    expect(isNavItemActive("/platform/tenants", "/platform")).toBe(false);
    expect(isNavItemActive("/platform", "/platform")).toBe(true);
  });
});

describe("command-palette intent contract", () => {
  const APP_DIR = path.resolve(__dirname, "../../../app/platform");

  function sourcesUnder(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) out.push(...sourcesUnder(full));
      else if (entry.endsWith(".tsx") || entry.endsWith(".ts")) out.push(full);
    }
    return out;
  }

  it("registers every ?new= the palette emits, and points it at the right console", () => {
    for (const action of PALETTE_ACTIONS) {
      const m = action.href.match(/\?new=([a-z0-9_-]+)/i);
      if (!m) continue;
      const intent = m[1] as keyof typeof CREATE_INTENTS;
      expect(CREATE_INTENTS[intent], `intent ${intent} unregistered`).toBeDefined();
      expect(action.href.startsWith(CREATE_INTENTS[intent].href), `${action.href} vs ${CREATE_INTENTS[intent].href}`).toBe(true);
      expect(action.navKey).toBe(CREATE_INTENTS[intent].navKey);
    }
  });

  it("finds a real useCreateIntent consumer for every registered intent", () => {
    const files = sourcesUnder(APP_DIR);
    for (const intent of Object.keys(CREATE_INTENTS)) {
      const consumed = files.some((f) => readFileSync(f, "utf8").includes(`useCreateIntent("${intent}"`));
      expect(consumed, `no destination consumes ?new=${intent}`).toBe(true);
    }
  });

  it("ships no create-flag action — there is no create-flag backend", () => {
    const actionLabels = enMessages.shell.palette.actions as Record<string, string>;
    expect(
      PALETTE_ACTIONS.some((a) => /flag/i.test(a.actionKey) || /flag/i.test(actionLabels[a.actionKey] ?? "")),
    ).toBe(false);
    expect(Object.keys(CREATE_INTENTS)).not.toContain("flag");
  });
});
