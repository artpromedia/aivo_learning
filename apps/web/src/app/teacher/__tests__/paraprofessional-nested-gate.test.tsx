// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// F6 (#607 review): the paraprofessional's approved teacher scope is the
// read-only list at /teacher/students. The learner pages nested under it must
// be refused on a full load AND after a soft navigation from the list (where
// the teacher layout is reused and its server path check does not run again).

const state = vi.hoisted(() => ({
  guard: vi.fn(),
  serverPath: "/teacher/students",
  clientPath: "/teacher/students",
}));
vi.mock("@/lib/auth/session", () => ({ requireRole: state.guard }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductEducatorEnabled: async () => false }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-aivo-pathname": state.serverPath }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => state.clientPath }));
vi.mock("next-intl/server", () => ({ getTranslations: () => (key: string) => key }));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/handoff/HandoffCompletion", () => ({ HandoffCompletion: () => null }));

import TeacherLayout from "../layout";
import TeacherLearnerLayout from "../students/[learnerId]/layout";
import { TeacherRoleGate, isParaprofessionalTeacherPathAllowed, normalizeTeacherPathname } from "../TeacherRoleGate";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const nested = [
  "/teacher/students/lr-1/adaptive",
  "/teacher/students/lr-1/work",
  "/teacher/students/lr-1/corrections/inc-1",
];

const as = (role: string) => state.guard.mockImplementation(async (allowed: string[]) => ({
  user: { role, name: "Staff", id: "staff" },
  allowed: allowed.includes(role),
}));

describe("the path a paraprofessional may open", () => {
  it("is the list only, with or without a locale prefix or trailing slash", () => {
    for (const p of ["/teacher/students", "/teacher/students/", "/es/teacher/students", "/ar/teacher/students/", "/teacher/students?page=2"]) {
      expect(isParaprofessionalTeacherPathAllowed(p), p).toBe(true);
    }
    for (const p of [...nested, ...nested.map((n) => "/es" + n), "/teacher", "/teacher/gradebook", "/teacher/studentsx", null, ""]) {
      expect(isParaprofessionalTeacherPathAllowed(p), String(p)).toBe(false);
    }
    expect(normalizeTeacherPathname("/fr/teacher/students/lr-1/work/")).toBe("/teacher/students/lr-1/work");
  });
});

describe("TeacherRoleGate (client)", () => {
  it.each(nested)("denies a paraprofessional on %s", (path) => {
    state.clientPath = path;
    render(<TeacherRoleGate role="paraprofessional" denied={<p>Denied</p>}><p>Page</p></TeacherRoleGate>);
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Page")).toBeNull();
  });

  it.each(nested)("admits a teacher on %s", (path) => {
    state.clientPath = path;
    render(<TeacherRoleGate role="teacher" denied={<p>Denied</p>}><p>Page</p></TeacherRoleGate>);
    expect(screen.getByText("Page")).toBeTruthy();
  });
});

describe("soft navigation from the list", () => {
  it.each(nested)("the reused teacher layout, rendered for the list, refuses a paraprofessional once the page is %s", async (path) => {
    as("paraprofessional");
    state.serverPath = "/teacher/students"; // the layout's server check ran for the list
    state.clientPath = path; // then the browser moved on without a new layout render
    render(await TeacherLayout({ children: <p>Page</p> }));
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Page")).toBeNull();
  });

  it("still shows the list itself to a paraprofessional", async () => {
    as("paraprofessional");
    state.serverPath = "/teacher/students";
    state.clientPath = "/teacher/students";
    render(await TeacherLayout({ children: <p>Page</p> }));
    expect(screen.getByText("Page")).toBeTruthy();
  });
});

describe("students/[learnerId] layout (server)", () => {
  it("refuses a paraprofessional on every nested page, whatever the client gate does", async () => {
    as("paraprofessional");
    render(await TeacherLearnerLayout({ children: <p>Page</p> }));
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Page")).toBeNull();
    expect(state.guard).toHaveBeenCalledWith(["teacher"]);
  });

  it("admits a teacher unchanged", async () => {
    as("teacher");
    render(await TeacherLearnerLayout({ children: <p>Page</p> }));
    expect(screen.getByText("Page")).toBeTruthy();
  });
});
