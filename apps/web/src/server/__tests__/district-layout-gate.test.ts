/**
 * /admin/district layout — deployment gate for district enterprise mode.
 *
 * With AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=false the layout renders the
 * honest "not enabled for this deployment" state for EVERY role (the backing
 * tenant-svc / admin-svc APIs are 404 when the mode is off); with the mode on
 * (explicit or the non-production default) the pre-existing role gate is
 * unchanged. The layout is an async server component, so the tests invoke it
 * directly and inspect the returned element tree — no DOM needed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => ({ role: "district_admin" })),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) => {
    const copy: Record<string, Record<string, string>> = {
      "admin.district.pages": {
        districtToolsDisabledTitle: "District tools aren't enabled",
        districtToolsDisabledBody:
          "District enterprise mode is not enabled for this deployment, so the district admin console and its APIs are switched off.",
      },
    };
    return copy[namespace]?.[key] ?? key;
  },
}));

import DistrictAdminLayout from "@/app/admin/district/layout";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { getCurrentUser } from "@/lib/auth/session";

const FLAG = "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE";
const savedFlag = process.env[FLAG];

afterEach(() => {
  if (savedFlag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = savedFlag;
  vi.mocked(getCurrentUser).mockResolvedValue({ role: "district_admin" } as never);
});

/** Depth-first search of a React element tree for a component type. */
function findByType(node: unknown, type: unknown): React.ReactElement | null {
  if (!React.isValidElement(node)) return null;
  if (node.type === type) return node;
  const children = (node.props as { children?: React.ReactNode }).children;
  for (const child of React.Children.toArray(children ?? [])) {
    const hit = findByType(child, type);
    if (hit) return hit;
  }
  return null;
}

const CHILD = React.createElement("main", { id: "district-pages" });

describe("DistrictAdminLayout deployment gate", () => {
  it("mode off → honest 'not enabled' state, children never rendered", async () => {
    process.env[FLAG] = "false";
    const tree = await DistrictAdminLayout({ children: CHILD });
    const empty = findByType(tree, EmptyState);
    expect(empty).not.toBeNull();
    const props = empty!.props as { title?: string; body?: string };
    expect(props.title).toMatch(/aren't enabled/i);
    expect(props.body).toMatch(/not enabled for this deployment/i);
    expect(findByType(tree, PermissionDenied)).toBeNull();
    expect(findByType(tree, "main")).toBeNull();
  });

  it("mode off → disabled even for platform_admin (deployment gate precedes role gate)", async () => {
    process.env[FLAG] = "false";
    vi.mocked(getCurrentUser).mockResolvedValue({ role: "platform_admin" } as never);
    const tree = await DistrictAdminLayout({ children: CHILD });
    expect(findByType(tree, EmptyState)).not.toBeNull();
  });

  it("mode on → district_admin passes through to the pages", async () => {
    process.env[FLAG] = "true";
    const tree = await DistrictAdminLayout({ children: CHILD });
    expect(findByType(tree, EmptyState)).toBeNull();
    expect(findByType(tree, "main")).not.toBeNull();
  });

  it("mode unset (non-production default: enabled) → role gate still applies", async () => {
    delete process.env[FLAG];
    vi.mocked(getCurrentUser).mockResolvedValue({ role: "school_admin" } as never);
    const tree = await DistrictAdminLayout({ children: CHILD });
    expect(findByType(tree, PermissionDenied)).not.toBeNull();
    expect(findByType(tree, "main")).toBeNull();
  });
});
