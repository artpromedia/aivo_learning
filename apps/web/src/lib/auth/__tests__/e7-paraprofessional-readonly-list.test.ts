/**
 * Close-out E7 (D15 Choice 7):
 * Proves paraprofessionals get ONLY a single read-only learner list page
 * (/teacher/students) in the teacher shell, while every other teacher page
 * (gradebook, assignments, root /teacher, etc.) renders RoleDenied and never
 * mounts the teacher page.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@/lib/contracts/types";

let mockSegment: string | null = "students";
let mockUser: User = {
  id: "u-para-1",
  name: "Pat Paraprofessional",
  email: "para@school.example",
  role: "paraprofessional",
  initials: "PP",
  tenantId: "tenant-1",
  locale: "en",
};

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => mockSegment,
  usePathname: () => (mockSegment ? `/teacher/${mockSegment}` : "/teacher"),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: (n: number) => String(n) }),
}));

vi.mock("@/lib/auth/session", () => ({
  requireRole: async (allowed: readonly string[]) => ({
    user: mockUser,
    allowed: allowed.includes(mockUser.role),
  }),
  getCurrentUser: async () => mockUser,
}));

vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ children }: { children: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "role-app-shell" }, children),
}));

vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: ({ user }: { user?: User | null }) =>
    React.createElement("div", { "data-testid": "role-denied" }, `Denied for ${user?.role ?? "unknown"}`),
}));

vi.mock("@/components/handoff/HandoffCompletion", () => ({
  HandoffCompletion: () => null,
}));

vi.mock("@/components/teacher/TeacherStudentsClient", () => ({
  default: () => React.createElement("div", { "data-testid": "teacher-students-full" }, "Full Teacher Controls"),
}));

vi.mock("@/components/teacher/TeacherListRead", () => ({
  useTeacherList: () => ({
    rows: [{ id: "learner-1", name: "Maya Lin", grade: "4", mastery: 78 }],
    loading: false,
    error: null,
    retry: () => {},
  }),
  TeacherReadFailure: () => null,
}));

import TeacherLayout from "@/app/teacher/layout";
import TeacherStudentsPage from "@/app/teacher/students/page";
import { roleHome, roleSettings } from "../roles";

describe("E7: paraprofessional narrowed to read-only /teacher/students list", () => {
  beforeEach(() => {
    mockUser = {
      id: "u-para-1",
      name: "Pat Paraprofessional",
      email: "para@school.example",
      role: "paraprofessional",
      initials: "PP",
      tenantId: "tenant-1",
      locale: "en",
    };
  });

  it("lands paraprofessionals on /teacher/students and renders the read-only list without teacher write controls", async () => {
    expect(roleHome("paraprofessional")).toBe("/teacher/students");
    expect(roleSettings("paraprofessional")).toBe("/teacher/students");

    mockSegment = "students";
    const pageEl = await TeacherStudentsPage();
    const html = renderToStaticMarkup(await TeacherLayout({ children: pageEl }));

    expect(html).toContain('data-testid="paraprofessional-readonly-list"');
    expect(html).toContain("Maya Lin");
    expect(html).not.toContain('data-testid="teacher-students-full"');
    expect(html).not.toContain("/teacher/learners/provision");
    expect(html).not.toContain('data-testid="role-denied"');
  });

  it("refuses /teacher/gradebook and root /teacher for paraprofessionals with RoleDenied without mounting the page", async () => {
    const gradebookSpy = vi.fn();
    function FakeGradebook() {
      gradebookSpy();
      return React.createElement("div", { "data-testid": "gradebook-page" }, "Gradebook");
    }

    mockSegment = "gradebook";
    const gradebookHtml = renderToStaticMarkup(
      await TeacherLayout({ children: React.createElement(FakeGradebook) }),
    );
    expect(gradebookHtml).toContain('data-testid="role-denied"');
    expect(gradebookHtml).not.toContain('data-testid="gradebook-page"');
    expect(gradebookSpy).not.toHaveBeenCalled();

    mockSegment = null;
    const rootHtml = renderToStaticMarkup(
      await TeacherLayout({ children: React.createElement(FakeGradebook) }),
    );
    expect(rootHtml).toContain('data-testid="role-denied"');
    expect(gradebookSpy).not.toHaveBeenCalled();
  });

  it("still gives full teacher controls on /teacher/students and /teacher/gradebook to teachers", async () => {
    mockUser = { ...mockUser, id: "u-teacher-1", role: "teacher" };

    mockSegment = "students";
    const pageEl = await TeacherStudentsPage();
    const studentsHtml = renderToStaticMarkup(await TeacherLayout({ children: pageEl }));
    expect(studentsHtml).toContain('data-testid="teacher-students-full"');
    expect(studentsHtml).not.toContain('data-testid="role-denied"');

    mockSegment = "gradebook";
    const gradebookHtml = renderToStaticMarkup(
      await TeacherLayout({
        children: React.createElement("div", { "data-testid": "gradebook-page" }, "Gradebook"),
      }),
    );
    expect(gradebookHtml).toContain('data-testid="gradebook-page"');
    expect(gradebookHtml).not.toContain('data-testid="role-denied"');
  });
});
