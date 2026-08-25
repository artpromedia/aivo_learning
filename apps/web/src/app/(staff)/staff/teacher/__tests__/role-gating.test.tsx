/**
 * `/staff/teacher` + `/staff/provider` page-level role gating (W4 §7.6):
 * a wrong-role visit renders the honest permission screen — with real copy
 * and a way back to the visitor's own home — never a blank, and never the
 * other role's data component. (The outer `(staff)` + `(staff)/staff`
 * layouts already exclude parent/learner/admin roles with `RoleDenied`;
 * these tests cover the narrowing INSIDE the teacher/therapist pool.)
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import * as React from "react";
import type { User } from "@/lib/contracts/types";
import enMessages from "../../../../../../messages/en.json";

const getCurrentUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: (...a: unknown[]) => getCurrentUser(...a),
  requireRole: async (allowed: string[]) => {
    const user = await getCurrentUser();
    return { user, allowed: allowed.includes(user.role) };
  },
}));

vi.mock("next-intl/server", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    getTranslations: async (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import StaffTeacherHomePage from "../page";
import StaffProviderHomePage from "../../provider/page";
import StaffCaseManagerLayout from "../../layout";
import { TeacherHome } from "@/components/staff-iep/TeacherHome";
import { ProviderHome } from "@/components/staff-iep/ProviderHome";
import { CaseManagerHome } from "@/components/staff-iep/CaseManagerHome";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { RoleDenied } from "@/components/shell/RoleDenied";

const teacher = { id: "u1", role: "teacher", name: "D. Chen" } as unknown as User;
const therapist = { id: "u2", role: "therapist", name: "K. Osei" } as unknown as User;

/** Find the PermissionDenied element (if any) in a shallow server-page tree. */
function findPermissionDenied(el: React.ReactElement): React.ReactElement | null {
  if (el.type === PermissionDenied) return el;
  const children = (el.props as { children?: React.ReactNode }).children;
  for (const child of React.Children.toArray(children ?? [])) {
    if (React.isValidElement(child)) {
      const found = findPermissionDenied(child);
      if (found) return found;
    }
  }
  return null;
}

beforeEach(() => {
  getCurrentUser.mockReset();
});

describe("/staff/teacher role gating", () => {
  it("renders TeacherHome for a teacher", async () => {
    getCurrentUser.mockResolvedValue(teacher);
    const el = await StaffTeacherHomePage();
    expect(el.type).toBe(TeacherHome);
  });

  it("renders the honest permission screen — with copy and a route back to their own home — for a therapist", async () => {
    getCurrentUser.mockResolvedValue(therapist);
    const el = await StaffTeacherHomePage();
    const denied = findPermissionDenied(el);
    expect(denied, "permission screen must render, never a blank").toBeTruthy();
    const props = denied!.props as { title: string; body: string; actionHref?: string };
    expect(props.title).toBe(enMessages.staffIep.homes.teacher.deniedTitle);
    expect(props.body).toBe(enMessages.staffIep.homes.teacher.deniedBody);
    expect(props.actionHref).toBe("/therapist");
  });
});

describe("/staff/caseload role gating (the existing (staff)/staff layout that wraps the new home)", () => {
  it("passes the case-manager pool (teacher/therapist) through to the page", async () => {
    getCurrentUser.mockResolvedValue(teacher);
    const el = await StaffCaseManagerLayout({ children: <CaseManagerHome /> });
    expect(findPermissionDenied(el as React.ReactElement)).toBeNull();
  });

  it("renders the honest RoleDenied permission screen for a parent — never a blank", async () => {
    getCurrentUser.mockResolvedValue({ id: "u3", role: "parent", name: "T. Mills" } as unknown as User);
    const el = (await StaffCaseManagerLayout({ children: <CaseManagerHome /> })) as React.ReactElement;
    expect(el.type).toBe(RoleDenied);
  });
});

describe("/staff/provider role gating", () => {
  it("renders ProviderHome for a therapist (the technical role every provider carries)", async () => {
    getCurrentUser.mockResolvedValue(therapist);
    const el = await StaffProviderHomePage();
    expect(el.type).toBe(ProviderHome);
  });

  it("renders the honest permission screen for a teacher", async () => {
    getCurrentUser.mockResolvedValue(teacher);
    const el = await StaffProviderHomePage();
    const denied = findPermissionDenied(el);
    expect(denied, "permission screen must render, never a blank").toBeTruthy();
    const props = denied!.props as { title: string; actionHref?: string };
    expect(props.title).toBe(enMessages.staffIep.homes.provider.deniedTitle);
    expect(props.actionHref).toBe("/teacher");
  });
});
