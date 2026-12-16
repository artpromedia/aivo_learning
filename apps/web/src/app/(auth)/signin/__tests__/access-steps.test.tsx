// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { loadCatalog } from "@/i18n/catalog";
import { defaultAuthCapabilities } from "@/lib/auth/capabilities";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import ContextPage from "@/app/(auth)/context/page";
import Layout from "../../layout";
import ReviewPage from "../review/page";
import RecoveryPage from "../recovery/page";
import VerifyPage from "../verify/page";

const io = vi.hoisted(() => ({
  gate: vi.fn(),
  v2: vi.fn(),
  provider: vi.fn(),
  current: vi.fn(),
  session: vi.fn(),
  token: vi.fn(),
  exchange: vi.fn(),
  translate: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  fetch: vi.fn(),
  attempt: vi.fn(),
  activate: vi.fn(),
  prepare: vi.fn(),
  write: vi.fn(),
  clear: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (p: string) => {
    throw Error(p);
  },
  useRouter: () => ({ push: io.push }),
  usePathname: () => "/signin",
}));
vi.mock("next-intl/server", () => ({ getTranslations: io.translate }));
vi.mock("@/lib/auth/provider-mode", () => ({
  clerkWebEnabled: io.provider,
  serverAuthCapabilities: () => defaultAuthCapabilities(),
}));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: io.v2 }));
vi.mock("@/lib/one-product/area-flags", () => ({
  oneProductAccessEnabled: io.gate,
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: io.session,
  getCurrentUser: io.current,
}));
vi.mock("@/lib/auth/clerk-session", () => ({
  exchangeClerkToken: io.exchange,
  roleFromExchange: (value: string) => value.toLowerCase(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: "adult", getToken: io.token }),
}));
vi.mock("@clerk/nextjs", () => ({ useClerk: () => ({ signOut: vi.fn() }) }));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    setActive: io.activate,
    signIn: {
      status: "needs_second_factor",
      supportedSecondFactors: [{ strategy: "totp" }, { strategy: "phone_code" }, { strategy: "backup_code" }],
      attemptSecondFactor: io.attempt,
      prepareSecondFactor: io.prepare,
    },
  }),
}));
vi.mock("@/lib/auth/document-navigation", () => ({
  documentNavigation: { replace: io.replace },
}));
vi.mock("@/lib/auth/context-memory", () => ({
  writeContextMemory: io.write,
  clearContextMemory: io.clear,
}));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));
vi.mock("@/lib/api/pending-learner-create", () => ({
  clearSessionPendingLearnerCreate: vi.fn(),
}));
vi.mock("@/hooks/useLocalePreferences", () => ({
  useLocalePreferences: () => ({ options: [] }),
  useLocaleErrorMessage: () => vi.fn(),
}));
vi.mock("@/components/i18n/FamilyCascadeDialog", () => ({
  FamilyCascadeDialog: () => null,
}));
vi.mock("@/components/auth/AuthAppPrompt", () => ({
  AuthAppPrompt: () => null,
}));
vi.mock("@/components/auth/clerk/ExchangeRunner", () => ({
  ExchangeRunner: () => null,
}));

const contexts = {
  user: { id: "adult", tenantId: "family", role: "PARENT" },
  availableRoles: ["PARENT", "TEACHER"],
  contexts: {
    workspaces: [
      {
        tenantId: "family",
        tenantName: "Family workspace",
        current: true,
        role: "PARENT",
      },
      { tenantId: "school", tenantName: "School workspace", role: "TEACHER" },
    ],
    learners: [{ id: "learner-id", name: "Learner A" }],
    schools: [],
  },
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.invalid");
  vi.stubGlobal("fetch", io.fetch);
  io.provider.mockReturnValue(true);
  io.v2.mockReturnValue(true);
  io.gate.mockReturnValue(true);
  io.current.mockResolvedValue(null);
  io.session.mockResolvedValue({ provider: "clerk", role: "parent" });
  io.token.mockResolvedValue("local-test");
  io.exchange.mockResolvedValue({ ok: true, data: contexts });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const pages = {
  recovery: RecoveryPage,
  verify: () => VerifyPage({ searchParams: Promise.resolve({}) }),
  review: ReviewPage,
  context: () =>
    ContextPage({
      searchParams: Promise.resolve({ continue: "/parent/progress" }),
    }),
};
type Step = keyof typeof pages;
const steps = Object.keys(pages) as Step[];
async function show(step: Step, enabled: boolean, locale: SupportedLocale = "en", invitation = false) {
  io.gate.mockReturnValue(enabled);
  const messages = await loadCatalog(locale);
  io.translate.mockImplementation(async (namespace: string) => createTranslator({ locale, messages, namespace }));
  const page = invitation
    ? await VerifyPage({
        searchParams: Promise.resolve({ flow: "invitation" }),
      })
    : await pages[step]();
  expect(page.type).toBe(enabled || step === "context" ? AuthScreenShell : InnerAuthScreenShell);
  const content =
    page.type === AuthScreenShell ? await AuthScreenShell(page.props) : await InnerAuthScreenShell(page.props);
  return render(
    <NextIntlClientProvider
      messages={messages}
      locale={locale}
      timeZone="UTC"
      onError={(e) => {
        throw e;
      }}
    >
      <Layout>{content}</Layout>
    </NextIntlClientProvider>,
  );
}

describe("secondary access steps", () => {
  it.each(["recovery", "review", "verify"] as const)("retains the provider gate before %s", async (step) => {
    io.provider.mockReturnValue(false);
    await expect(Promise.resolve().then(() => pages[step]())).rejects.toThrow("/signin");
    expect(io.gate).not.toHaveBeenCalled();
  });
  it.each(["recovery", "verify"] as const)("forwards a signed-in adult before %s", async (step) => {
    io.current.mockResolvedValue({ role: "parent" });
    await expect(pages[step]()).rejects.toThrow("/parent/home");
    expect(io.gate).not.toHaveBeenCalled();
  });
  it("does not read the gate before the workspace session and fresh exchange checks", async () => {
    io.session.mockResolvedValueOnce(null);
    await expect(ContextPage()).rejects.toThrow("/signin");
    io.session.mockResolvedValueOnce({ provider: "legacy", role: "parent" });
    await expect(ContextPage()).rejects.toThrow("/parent/home");
    expect(io.exchange).not.toHaveBeenCalled();
    io.exchange.mockResolvedValueOnce({ ok: false });
    await expect(ContextPage()).rejects.toThrow("/parent/home");
    io.exchange.mockResolvedValueOnce({
      ok: true,
      data: { ...contexts, availableRoles: ["PARENT"], contexts: {} },
    });
    await expect(ContextPage()).rejects.toThrow("/parent/home");
    expect(io.gate).not.toHaveBeenCalled();
  });
  for (const enabled of [false, true]) {
    it.each(steps)("keeps a single reentry check and the correct frame on %s, enabled=" + enabled, async (step) => {
      const { container } = await show(step, enabled);
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getAllByTestId("auth-language-control")).toHaveLength(1);
      expect(container.querySelectorAll('[data-access-frame="adult"]')).toHaveLength(enabled ? 1 : 0);
      expect(container.querySelectorAll("aside")).toHaveLength(enabled ? 0 : 1);
      expect(io.fetch).not.toHaveBeenCalled();
      io.fetch.mockResolvedValueOnce(Response.json({ authenticated: true, next: "/parent/home" }));
      const restored = new Event("pageshow");
      Object.defineProperty(restored, "persisted", { value: true });
      window.dispatchEvent(restored);
      await waitFor(() => expect(io.replace).toHaveBeenCalledWith("/parent/home"));
      expect(io.fetch).toHaveBeenCalledTimes(1);
      expect(io.fetch).toHaveBeenCalledWith("/api/auth/session/status", {
        credentials: "same-origin",
        cache: "no-store",
      });
    });
    it("keeps the email recovery and review destinations, enabled=" + enabled, async () => {
      await show("recovery", enabled);
      expect([...document.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toContain(
        "/signin?adult=1&recovery=1",
      );
      expect(document.querySelector('a[href="/signin/phone"]')).toBeNull();
      expect(screen.getByTestId("auth-recovery-start-review").getAttribute("href")).toBe("/signin/review");
    });
    it("keeps the invitation challenge and verified handoff, enabled=" + enabled, async () => {
      io.current.mockResolvedValue({ role: "parent" });
      io.attempt.mockResolvedValue({
        status: "complete",
        createdSessionId: "invitation-session",
      });
      await show("verify", enabled, "ar", true);
      expect(io.current).not.toHaveBeenCalled();
      expect(io.prepare).not.toHaveBeenCalled();
      const code = document.querySelector('input[autocomplete="one-time-code"]')!;
      expect(code.getAttribute("dir")).toBe("ltr");
      fireEvent.change(code, { target: { value: "١٢٣٤٥٦" } });
      await waitFor(() => expect(document.querySelector('a[href="/invite/access"]')).toBeTruthy());
      expect(io.attempt).toHaveBeenCalledWith({
        strategy: "totp",
        code: "123456",
      });
      expect(io.activate).toHaveBeenCalledWith({
        session: "invitation-session",
      });
    });
    it("requests only generic identity review by explicit action, enabled=" + enabled, async () => {
      await show("review", enabled);
      expect(io.fetch).not.toHaveBeenCalled();
      io.fetch.mockResolvedValueOnce(Response.json({ reference: "IR-TEST-ONLY" }));
      fireEvent.click(screen.getByTestId("auth-identity-review-request"));
      expect(await screen.findByText(/IR-TEST-ONLY/)).toBeTruthy();
      expect(io.fetch).toHaveBeenCalledWith(
        "/api/auth/clerk/review",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ surface: "review_route" }),
        }),
      );
    });
    it("uses authorized workspace membership for destination and learner handoff, enabled=" + enabled, async () => {
      await show("context", enabled);
      expect(io.exchange).toHaveBeenCalledWith("https://identity.example.invalid", "local-test");
      fireEvent.click(screen.getByText("Family workspace"));
      expect(io.replace).toHaveBeenCalledWith("/parent/progress");
      io.fetch.mockResolvedValueOnce(Response.json({ data: { role: "teacher" } }));
      fireEvent.click(screen.getByText("School workspace"));
      await waitFor(() => expect(io.replace).toHaveBeenCalledWith("/teacher"));
      expect(io.fetch).toHaveBeenCalledWith(
        "/api/auth/switch-workspace",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ tenantId: "school" }),
        }),
      );
      fireEvent.click(screen.getByText("Learner A"));
      expect(io.write).toHaveBeenCalledWith("adult", {
        learnerId: "learner-id",
        tenantId: "family",
      });
      expect(io.push).toHaveBeenCalledWith("/signin/learner");
    });
  }
  it("keeps the access pending state free of choices", async () => {
    io.exchange.mockResolvedValueOnce({
      ok: true,
      data: { ...contexts, availableRoles: [] },
    });
    await show("context", true);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your access is pending");
    expect(document.body.textContent).not.toContain("Learner A");
    expect(document.body.textContent).not.toContain("Family workspace");
  });
  it("keeps generic review neutral until a request succeeds", async () => {
    await show("review", true);
    expect(document.body.textContent).not.toContain("Identity confirmed");
    expect(document.body.textContent).not.toContain("signed in securely");
  });
  it("does not assume multiple roles when only the learner choices differ", async () => {
    io.exchange.mockResolvedValueOnce({
      ok: true,
      data: {
        ...contexts,
        availableRoles: ["PARENT"],
        contexts: {
          ...contexts.contexts,
          workspaces: [contexts.contexts.workspaces[0]],
          learners: [...contexts.contexts.learners, { id: "other", name: "Learner B" }],
        },
      },
    });
    await show("context", true);
    expect(document.body.textContent).not.toContain("more than one role");
    expect(screen.getByText("Learner B")).toBeTruthy();
  });
  it.each(SUPPORTED_LOCALES)(
    "renders all four enabled tasks in %s with a single logo and an accessible title",
    async (locale) => {
      for (const step of steps) {
        const { container, unmount } = await show(step, true, locale);
        expect(container.querySelectorAll('img[src*="aivo-logo-"]')).toHaveLength(1);
        expect(screen.getByRole("heading", { level: 1 })).toBe(document.activeElement);
        expect(container.querySelector("[data-access-step]")?.getAttribute("data-access-step")).toBe(step);
        expect(container.querySelector('a[href="/trust/privacy-child-data"]')).toBeTruthy();
        unmount();
      }
    },
  );
});
