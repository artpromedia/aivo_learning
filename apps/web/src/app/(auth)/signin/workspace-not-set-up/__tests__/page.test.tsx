/**
 * The workspace-not-set-up page shows a fresh refused-sign-in notice before
 * it looks at any session still in the cookie (PR 607 review): a refused
 * second account must not be sent on to the earlier account's home.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@/lib/contracts/types";

const redirectMock = vi.fn((url: string) => {
  throw Object.assign(new Error(`NEXT_REDIRECT:${url}`), { url });
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectMock(url) }));

let currentUser: User | null = null;
let notice: { notice: "role_not_enabled"; rawRole: string; at: number } | null = null;
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => currentUser }));
vi.mock("@/lib/auth/role-not-setup-notice", () => ({ readRoleNotSetUpNotice: async () => notice }));
vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: (props: { user?: User; rawRole?: string }) => ({ type: "RoleDenied", props }),
}));

import WorkspaceNotSetUpPage from "../page";

const teacher: User = {
  id: "u-teacher",
  name: "Test teacher",
  email: "teacher@school.example",
  role: "teacher",
  initials: "TT",
  tenantId: "tenant-1",
  locale: "en",
};

async function render() {
  try {
    return { element: (await WorkspaceNotSetUpPage()) as unknown as { props: { user?: User; rawRole?: string } }, redirectTo: null };
  } catch (err) {
    const url = (err as { url?: string }).url;
    if (url) return { element: null, redirectTo: url };
    throw err;
  }
}

describe("workspace-not-set-up page", () => {
  beforeEach(() => {
    currentUser = null;
    notice = null;
    redirectMock.mockClear();
  });

  it("shows the refused role, not the earlier account's home, when both a notice and a session exist", async () => {
    currentUser = teacher;
    notice = { notice: "role_not_enabled", rawRole: "SCHOOL_NURSE", at: Date.now() };
    const { element, redirectTo } = await render();
    expect(redirectTo).toBeNull();
    expect(element?.props.rawRole).toBe("SCHOOL_NURSE");
    expect(element?.props.user).toBeUndefined();
  });

  it("shows the refused role with no session", async () => {
    notice = { notice: "role_not_enabled", rawRole: "INTERVENER", at: Date.now() };
    const { element } = await render();
    expect(element?.props.rawRole).toBe("INTERVENER");
  });

  it("sends a signed-in user whose home admits them to that home when there is no notice (today's sessions)", async () => {
    currentUser = teacher;
    const { redirectTo } = await render();
    expect(redirectTo).toBe("/teacher");
  });

  it("sends a visitor with neither a notice nor a session to sign-in", async () => {
    const { redirectTo } = await render();
    expect(redirectTo).toBe("/signin");
  });
});
