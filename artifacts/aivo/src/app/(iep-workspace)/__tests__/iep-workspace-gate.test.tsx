/**
 * The learner IEP workspace gate. The school SPED workspace links every
 * learner to `/learners/:id/iep`; that route used to live under `(staff)`,
 * whose layout admits teacher / therapist / parent only, so the SPED lead and
 * principal — the roles the workspace exists for — dead-ended in RoleDenied.
 * The workspace is now its own route group whose gate also admits the
 * school-console SPED roles (both backends already authorize them), while
 * the rest of `(staff)` keeps its narrower gate.
 */
import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import type { Role, User } from "@/lib/contracts/types";
import { IEP_WORKSPACE_ROLES, iepWorkspaceBackHref, iepWorkspaceNavGroup } from "@/lib/iep/workspaceAccess";

let currentUser: User;
vi.mock("@/lib/auth/session", () => ({
  requireRole: async (allowed: Role[]) => ({ user: currentUser, allowed: allowed.includes(currentUser.role) }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string) => (key: string) => `${ns}.${key}`,
}));
vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ navGroup, areaLabel, children }: { navGroup: string; areaLabel: string; children: React.ReactNode }) => (
    <div data-shell={navGroup} data-area={areaLabel}>{children}</div>
  ),
}));
vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: ({ user }: { user: User }) => <p data-denied={user.role} />,
}));

import IepWorkspaceLayout from "../layout";

const APP = path.resolve(__dirname, "../..");
const userAs = (role: Role): User => ({ id: `u-${role}`, role, name: "Synthetic User", email: null, tenantId: "t1" }) as unknown as User;

async function render(role: Role) {
  currentUser = userAs(role);
  return renderToStaticMarkup(await IepWorkspaceLayout({ children: <span>workspace</span> }));
}

describe("learner IEP workspace gate", () => {
  it("admits the SPED lead and principal with the admin shell and their workspace label", async () => {
    const sped = await render("sped_lead");
    expect(sped).toContain('data-shell="admin"');
    expect(sped).toContain('data-area="auth.admin.spedBadge"');
    expect(sped).toContain("workspace");
    const principal = await render("school_admin");
    expect(principal).toContain('data-shell="admin"');
    expect(principal).toContain('data-area="auth.admin.badge"');
  });

  it("keeps teacher / therapist / parent on their own shells", async () => {
    for (const role of ["teacher", "therapist", "parent"] as const) {
      const html = await render(role);
      expect(html).toContain(`data-shell="${role}"`);
      expect(html).toContain(`data-area="auth.roles.${role}"`);
    }
  });

  it("denies everyone else — district admins need an audited support reason upstream", async () => {
    for (const role of ["district_admin", "platform_admin", "caregiver", "learner"] as const) {
      const html = await render(role);
      expect(html).toContain(`data-denied="${role}"`);
      expect(html).not.toContain("workspace");
    }
  });

  it("sends school-console roles back to the school SPED workspace", () => {
    expect(iepWorkspaceBackHref("sped_lead")).toBe("/admin/school/sped");
    expect(iepWorkspaceBackHref("school_admin")).toBe("/admin/school/sped");
    expect(iepWorkspaceBackHref("teacher")).toBe("/teacher/iep");
    expect(iepWorkspaceNavGroup("therapist")).toBe("therapist");
    expect(IEP_WORKSPACE_ROLES).not.toContain("district_admin");
  });
});

describe("route structure guard", () => {
  it("the learner IEP subtree lives in (iep-workspace), never back under the narrower (staff) gate", () => {
    expect(existsSync(path.join(APP, "(iep-workspace)/learners/[learnerId]/iep/page.tsx"))).toBe(true);
    expect(existsSync(path.join(APP, "(staff)/learners/[learnerId]/iep"))).toBe(false);
  });

  it("the school SPED workspace still links learners to the IEP workspace route", () => {
    const src = readFileSync(path.resolve(APP, "../components/iep-canonical/SchoolSpedWorkspaceCanonical.tsx"), "utf8");
    expect(src).toContain("/learners/${encodeURIComponent(row.learnerId)}/iep");
  });
});
