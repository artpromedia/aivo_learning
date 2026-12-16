import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { createTranslator, NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import type english from "../../../../messages/en.json";
import Workspace from "@/app/(auth)/signin/workspace-not-set-up/page";
import NotFound from "@/app/not-found";
import Launch from "@/app/lti/launch/page";
import DeepLink from "@/app/lti/deep-link/page";
import Activity from "@/app/lti/activities/[assignmentId]/page";
import Handoff from "../page";

// Read only the namespaces used here into memory, without bundling ten full
// application catalogues in the test worker.
function statusMessages(locale: SupportedLocale) {
  const file = new URL(`../../../../messages/${locale}.json`, import.meta.url);
  const { auth, common, brand } = JSON.parse(readFileSync(file, "utf8")) as typeof english;
  return { auth, common: { states: common.states }, brand };
}

const messages = statusMessages("en");
let catalog: AbstractIntlMessages = messages;
const state = vi.hoisted(() => ({
  enabled: false,
  locale: "en" as SupportedLocale,
  role: null as string | null,
  notice: false,
  assignment: "",
  lti: true,
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: () => state.enabled }));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => state.role && { role: state.role },
  getSession: async () => state.role && {
    role: state.role,
    tenantId: "school",
    lti: state.assignment ? { assignmentId: state.assignment } : undefined,
  },
}));
vi.mock("@/lib/auth/platform-notice", () => ({ readPlatformSurfaceNotice: async () => state.notice }));
vi.mock("@/lib/auth/role-not-setup-notice", () => ({
  readRoleNotSetUpNotice: async () => state.notice && { rawRole: "SCHOOL_NURSE" },
}));
vi.mock("@/server/services/tenant-flags", () => ({
  isWebTenantFlagEnabled: async () => state.lti,
  resolveWebTenantFlags: async () => ({ lti13: state.lti, classroomSync: false }),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => state.locale,
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: state.locale, messages: catalog, namespace }),
}));
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => null }));
vi.mock("@/components/auth/SignOutForm", () => ({
  SignOutForm: ({ children }: { children: ReactNode }) => <form>{children}</form>,
}));

const assignment = "11111111-1111-1111-1111-111111111111";
const activity = (assignmentId = assignment) => Activity({ params: Promise.resolve({ assignmentId }) });
const deepLink = () => DeepLink({ searchParams: Promise.resolve({}) });

async function render(node: ReactNode) {
  const stream = await renderToReadableStream(
    <NextIntlClientProvider locale={state.locale} timeZone="UTC" messages={catalog}>
      {node}
    </NextIntlClientProvider>,
  );
  const html = await new Response(stream).text();
  expect(html.includes("data-access-frame=")).toBe(state.enabled);
  if (state.enabled && !html.includes('data-testid="workspace-not-set-up"')) {
    expect(html).toContain('href="#main-content"');
    expect(html.match(/<main /g)).toHaveLength(1);
    expect(html.match(/<img /g)).toHaveLength(1);
  }
  return html;
}

describe.each([false, true])("access status with the switch %s", (enabled) => {
  beforeEach(() => {
    catalog = messages;
    Object.assign(state, { enabled, locale: "en", role: null, notice: false, assignment: "", lti: true });
  });

  it("keeps staff sign-in private, including when a parent has a notice", async () => {
    await expect(Handoff()).rejects.toThrow("/signin");
    state.role = "parent";
    state.notice = true;
    await expect(Handoff()).rejects.toThrow("/parent/home");
  });

  it.each(["platform_admin", null])("retains the verified handoff and sign out for %s", async role => {
    state.role = role;
    state.notice = !role;
    const page = await render(await Handoff());
    const url = process.env.NEXT_PUBLIC_PLATFORM_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login";
    expect(page).toContain(`href="${url}"`);
    expect(page).toContain(messages.auth.platformHandoff.signOut);
    expect(page).toContain(enabled ? "Continue to the internal platform" : messages.auth.platformHandoff.title);
  });

  it("requires the setup notice and preserves the support and sign-in links without showing the role", async () => {
    await expect(Workspace()).rejects.toThrow("/signin");
    state.notice = true;
    const page = await render(await Workspace());
    expect(page).toContain('data-testid="workspace-not-set-up"');
    expect(page).toContain('href="/signin"');
    expect(page).toContain('href="mailto:support@aivolearning.com"');
    expect(page).not.toContain("SCHOOL_NURSE");
    expect(page).not.toContain("<form");
    expect(page).toContain(enabled ? "Your workspace is not set up yet" : messages.auth.denied.notSetUpTitle);
  });

  it("shows the fresh refusal without forwarding to an earlier teacher session", async () => {
    state.role = "teacher";
    state.notice = true;
    const page = await render(await Workspace());
    expect(page).toContain('data-testid="workspace-not-set-up"');
    expect(page).toContain('href="/signin"');
    expect(page).not.toContain("SCHOOL_NURSE");
    expect(page).not.toContain("/teacher");
    expect(page).not.toContain("<form");
  });

  it.each([
    ["parent", "/parent/home"],
    ["paraprofessional", "/teacher/students"],
    ["therapist", "/therapist"],
    ["counselor", "/staff/me/caseload"],
    ["case_manager", "/staff/me/caseload"],
    ["learner", "/learner"],
  ])("keeps the home for %s on setup and missing pages", async (role, path) => {
    state.role = role;
    await expect(Workspace()).rejects.toThrow(path);
    const page = await render(await NotFound());
    expect(page).toContain(`href="${path}"`);
    if (enabled && role === "learner") expect(page).toContain('data-access-frame="learner"');
  });

  it("returns a visitor to the public home from a missing page", async () => {
    const page = await render(await NotFound());
    expect(page).toContain('href="/"');
    expect(page).toContain(messages.common.states.notFoundTitle);
  });

  it("keeps the learner destination or redirects to the exact assigned activity", async () => {
    state.role = "learner";
    const page = await render(await Launch());
    expect(page).toContain('href="/learner"');
    expect(page).toContain('data-testid="lti-launch-ready"');
    if (enabled) {
      expect(page).toContain("Aivo Learning");
      expect(page).toContain('data-access-frame="learner"');
      expect(page).not.toContain("Verified LTI");
    }
    state.assignment = assignment;
    await expect(Launch()).rejects.toThrow(`/lti/activities/${assignment}`);
  });

  it.each([
    ["launch", Launch],
    ["deep-link", deepLink],
    ["activity", activity],
  ] as const)("preserves %s refusals for signed-out visitors", async (route, page) => {
    const html = await render(await page());
    expect(html).toContain(`data-testid="lti-${route}-error"`);
    expect(html).toContain('data-error-code="unauthenticated"');
    expect(html).toContain('role="alert"');
    if (enabled) expect(html).toContain("Open Aivo Learning from your course");
  });

  it("distinguishes invalid links, wrong roles, mismatched work and disabled launches", async () => {
    expect(await render(await activity("invalid"))).toContain('data-error-code="assignment_not_found"');
    state.role = "learner";
    expect(await render(await deepLink())).toContain('data-error-code="wrong_role"');
    state.assignment = "other";
    expect(await render(await activity())).toContain('data-error-code="assignment_mismatch"');
    state.assignment = assignment;
    state.lti = false;
    expect(await render(await Launch())).toContain('data-error-code="feature_disabled"');
    expect(await render(await activity())).toContain('data-error-code="feature_disabled"');
    state.assignment = "";
    expect(await render(await activity())).toContain('data-error-code="feature_disabled"');
  });
});

it.each(SUPPORTED_LOCALES)("uses the full product name on staff, setup and course pages in %s", async locale => {
  catalog = statusMessages(locale);
  Object.assign(state, { enabled: true, locale, role: null, notice: true, assignment: "", lti: true });
  const pages = [await Handoff(), await Workspace(), await Launch()];
  state.role = "learner";
  pages.push(await Launch());
  for (const node of pages) {
    const html = await render(node);
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).toContain("Aivo Learning");
    expect(text).not.toMatch(/Aivo(?! Learning)/i);
    if (locale !== "en") {
      expect(text).not.toMatch(/Continue to|Open Aivo Learning|Ask the person who invited you/);
    }
  }
});
