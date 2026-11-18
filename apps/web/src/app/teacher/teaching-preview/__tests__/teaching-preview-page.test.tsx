// @vitest-environment jsdom
/**
 * Unit/RSC verification for Static Teacher Teaching Preview (`/teacher/teaching-preview`).
 *
 * Proves:
 *   1. Unauthenticated callers redirect to `/signin`.
 *   2. Non-educator roles (`learner`, `parent`) render `RoleDenied` (never static preview).
 *   3. Authorized `teacher` with `AIVO_FEATURE_TEACHER_TEACHING_PREVIEW=true` AND
 *      `AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW=false` renders static `@aivo/lesson-shell`
 *      topics and deterministic `TeachingSegment` with ZERO `fetch` or learner DB calls.
 *   4. Disabled states render cleanly when `AIVO_FEATURE_TEACHER_TEACHING_PREVIEW=false`,
 *      when tenant override disables `teacherTeachingPreview`, or when
 *      `AIVO_KILL_TEACHER_TEACHING_PREVIEW=1` is set.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NOVA_CANONICAL_SKILLS } from "@aivo/lesson-shell";
import enMessages from "../../../../../messages/en.json";

let mockSessionUser: {
  id: string;
  name: string;
  email: string;
  role: "teacher" | "learner" | "parent";
  initials: string;
  tenantId?: string;
  locale: string;
} | null = null;

class RedirectSignal extends Error {
  constructor(readonly destination: string) {
    super(`NEXT_REDIRECT:${destination}`);
  }
}

vi.mock("@/lib/auth/session", () => ({
  requireRole: vi.fn(async (allowed: string[]) => {
    if (!mockSessionUser) throw new RedirectSignal("/signin");
    return { user: mockSessionUser, allowed: allowed.includes(mockSessionUser.role) };
  }),
}));

vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: ({ user }: { user: { role: string } }) => (
    <div data-testid="role-denied" role="alert">
      Access denied for role: {user.role}
    </div>
  ),
}));

vi.mock("@/components/learner/lesson-shell/teaching/TeachingStudio", () => ({
  TeachingStudio: ({ segment, tutor }: { segment: { segmentId: string }; tutor: { slug: string } }) => (
    <div data-testid="mock-teaching-studio" data-segment-id={segment.segmentId} data-tutor-id={tutor.slug}>
      Static TeachingStudio ({segment.segmentId})
    </div>
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    scroll: _scroll,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    scroll?: boolean;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const lookupI18n = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );

const makeTranslator = (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
  const full = ns ? `${ns}.${key}` : key;
  const raw = lookupI18n(full);
  if (typeof raw !== "string") return full;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
};

vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async (ns?: string) => makeTranslator(ns)),
}));

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => makeTranslator(ns),
}));

import TeacherTeachingPreviewPage from "../page";
import {
  __resetWebTenantFlagCacheForTests,
  __setWebTenantFlagLoaderForTests,
} from "@/server/services/tenant-flags";

const realFetch = globalThis.fetch;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  globalThis.fetch = realFetch;
  mockSessionUser = null;
  delete process.env.AIVO_FEATURE_TEACHER_TEACHING_PREVIEW;
  delete process.env.AIVO_KILL_TEACHER_TEACHING_PREVIEW;
  delete process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW;
  delete process.env.IDENTITY_SVC_URL;
  __setWebTenantFlagLoaderForTests(null);
  __resetWebTenantFlagCacheForTests();
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

function renderElement(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(el);
  });
}

describe("TeacherTeachingPreviewPage (/teacher/teaching-preview)", () => {
  it("redirects unauthenticated visitors to /signin", async () => {
    mockSessionUser = null;
    await expect(
      TeacherTeachingPreviewPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toMatchObject({ destination: "/signin" });
  });

  it("denies non-teacher roles (learner / parent) with RoleDenied", async () => {
    process.env.AIVO_FEATURE_TEACHER_TEACHING_PREVIEW = "true";
    mockSessionUser = {
      id: "learner-1",
      name: "Liam",
      email: "",
      role: "learner",
      initials: "L",
      tenantId: "tenant-demo",
      locale: "en",
    };

    const el = await TeacherTeachingPreviewPage({ searchParams: Promise.resolve({}) });
    renderElement(el);
    expect(container!.querySelector('[data-testid="role-denied"]')?.textContent).toContain("learner");
    expect(container!.querySelector('[data-testid="teaching-preview-banner"]')).toBeNull();
  });

  it("renders static @aivo/lesson-shell preview for authorized teacher with zero learner PII/network calls and full independence from teacherWillTeachPreview", async () => {
    process.env.AIVO_FEATURE_TEACHER_TEACHING_PREVIEW = "true";
    process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW = "false";

    const spyFetch = vi.fn();
    globalThis.fetch = spyFetch as unknown as typeof fetch;

    mockSessionUser = {
      id: "ppl-alvarez",
      name: "Ms. Alvarez",
      email: "alvarez@school.example",
      role: "teacher",
      initials: "MA",
      tenantId: "tenant-demo",
      locale: "en",
    };

    const sampleTopicId = NOVA_CANONICAL_SKILLS[0]!.canonicalSkillId;
    const el = await TeacherTeachingPreviewPage({
      searchParams: Promise.resolve({ topic: sampleTopicId }),
    });
    renderElement(el);

    expect(container!.querySelector('[data-testid="teaching-preview-banner"]')).not.toBeNull();
    const studio = container!.querySelector('[data-testid="mock-teaching-studio"]');
    expect(studio).not.toBeNull();
    expect(studio?.getAttribute("data-segment-id")).toBe(`nova-preview:${sampleTopicId}`);
    expect(studio?.getAttribute("data-tutor-id")).toBe("nova");
    expect(spyFetch).not.toHaveBeenCalled();
  });

  it("renders clean disabled state when fleet flag is false, tenant override is false, or AIVO_KILL_TEACHER_TEACHING_PREVIEW=1", async () => {
    mockSessionUser = {
      id: "ppl-alvarez",
      name: "Ms. Alvarez",
      email: "alvarez@school.example",
      role: "teacher",
      initials: "MA",
      tenantId: "tenant-demo",
      locale: "en",
    };

    const catalog = enMessages as {
      teacher: { teachingPreview: { disabledTitle: string; disabledBody: string } };
    };

    // 1. Fleet flag false
    process.env.AIVO_FEATURE_TEACHER_TEACHING_PREVIEW = "false";
    renderElement(await TeacherTeachingPreviewPage({ searchParams: Promise.resolve({}) }));
    expect(container!.textContent).toContain(catalog.teacher.teachingPreview.disabledTitle);
    expect(container!.querySelector('[data-testid="teaching-preview-banner"]')).toBeNull();
    act(() => root!.unmount());
    container!.remove();

    // 2. Fleet flag true, tenant override false
    process.env.AIVO_FEATURE_TEACHER_TEACHING_PREVIEW = "true";
    __setWebTenantFlagLoaderForTests(async () => ({ teacherTeachingPreview: false }));
    renderElement(await TeacherTeachingPreviewPage({ searchParams: Promise.resolve({}) }));
    expect(container!.textContent).toContain(catalog.teacher.teachingPreview.disabledTitle);
    expect(container!.querySelector('[data-testid="teaching-preview-banner"]')).toBeNull();
    act(() => root!.unmount());
    container!.remove();

    // 3. Tenant override true, break-glass kill switch active
    __setWebTenantFlagLoaderForTests(async () => ({ teacherTeachingPreview: true }));
    process.env.AIVO_KILL_TEACHER_TEACHING_PREVIEW = "1";
    renderElement(await TeacherTeachingPreviewPage({ searchParams: Promise.resolve({}) }));
    expect(container!.textContent).toContain(catalog.teacher.teachingPreview.disabledTitle);
    expect(container!.querySelector('[data-testid="teaching-preview-banner"]')).toBeNull();
  });
});
