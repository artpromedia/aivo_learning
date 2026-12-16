// @vitest-environment jsdom
import { StrictMode, type ReactElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import Callback from "../callback/[provider]/page";
import EmailCode from "../email/verify/page";
import SignOut from "../../signout/page";
import VerifyEmail from "../../verify-email/page";

const io = vi.hoisted(() => ({
  enabled: vi.fn(),
  guard: vi.fn(),
  translate: vi.fn(),
  fetch: vi.fn(),
  callback: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: io.enabled }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/lib/auth/provider-mode", () => ({ clerkWebEnabled: () => true }));
vi.mock("@/lib/auth/route-guard", () => ({ redirectForwardIfSignedIn: io.guard }));
vi.mock("next-intl/server", () => ({ getTranslations: io.translate }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ handleRedirectCallback: io.callback, signOut: io.signOut }),
}));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { status: "needs_first_factor", identifier: "sample@example.invalid" },
  }),
  useSignUp: () => ({ isLoaded: true }),
}));
vi.mock("@/components/auth/clerk/ExchangeRunner", () => ({ ExchangeRunner: () => null }));
vi.mock("@/lib/prelearner/draftStorage", () => ({ purgeBrowserPreparationDrafts: async () => {} }));
vi.mock("@/lib/api/effective-availability", () => ({ clearAvailabilityCache: vi.fn() }));
vi.mock("@/lib/api/pending-learner-create", () => ({ clearSessionPendingLearnerCreate: vi.fn() }));
vi.mock("@/lib/lesson-shell/clientStoreScope", () => ({ purgeLessonShellClientStores: vi.fn() }));

const providerReturn = () => Callback({ params: Promise.resolve({ provider: "oauth" }) });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", io.fetch);
  io.callback.mockImplementation(() => new Promise(() => {}));
  io.signOut.mockImplementation(() => new Promise(() => {}));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function mount(page: ReactElement<{ children: React.ReactNode; oneProduct?: boolean }>, enabled: boolean) {
  const messages = await loadCatalog("en");
  io.translate.mockImplementation(async (namespace: string) =>
    createTranslator({ locale: "en", messages, namespace }),
  );
  const view =
    page.type === AuthScreenShell
      ? await AuthScreenShell(page.props)
      : page.type === InnerAuthScreenShell
        ? await InnerAuthScreenShell(page.props)
        : page;
  const { container } = render(
    <StrictMode>
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        {view}
      </NextIntlClientProvider>
    </StrictMode>,
  );
  expect(Boolean(container.querySelector("[data-access-frame]"))).toBe(enabled);
  expect(screen.getByRole("main").id).toBe("main-content");
  if (enabled) expect(container.querySelectorAll("img")).toHaveLength(0); // The logo belongs to the outer layout.
}

it.each([providerReturn, EmailCode])("honours the signed-in return before reading presentation", async (page) => {
  io.guard.mockRejectedValueOnce(new Error("already signed in"));
  await expect(page()).rejects.toThrow("already signed in");
  expect(io.enabled).not.toHaveBeenCalled();
});

describe.each([false, true])("return from verification and sign-out (access %s)", (enabled) => {
  beforeEach(() => {
    io.enabled.mockReturnValue(enabled);
  });
  it("finishes the provider handoff exactly once with the email verification route", async () => {
    await mount(await providerReturn(), enabled);
    expect(io.callback).toHaveBeenCalledTimes(1);
    expect(io.callback).toHaveBeenCalledWith(
      expect.objectContaining({ verifyEmailAddressUrl: "/signin/email/verify?from=oauth" }),
    );
    expect(screen.getByTestId("clerk-captcha")).toBeTruthy();
  });
  it("keeps email verification on a single code field", async () => {
    await mount(await EmailCode(), enabled);
    expect(document.querySelectorAll('input[autocomplete="one-time-code"]')).toHaveLength(1);
  });
  it("redeems a link once and keeps the original follow-up sign-in", async () => {
    io.fetch.mockResolvedValue(Response.json({ ok: true }));
    io.translate.mockResolvedValue(() => "");
    await mount(
      await VerifyEmail({ searchParams: Promise.resolve({ token: "sample", returnTo: "/parent" }) }),
      enabled,
    );
    const signIn = await screen.findByRole("link", { name: /sign in/i });
    expect(signIn.getAttribute("href")).toContain(encodeURIComponent("/parent"));
    expect(io.fetch).toHaveBeenCalledTimes(1);
    expect(io.fetch).toHaveBeenCalledWith(
      "/api/auth/verify-email",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "sample" }) }),
    );
  });
  it("finishes provider sign-out once before returning to the learner picker", async () => {
    const page = await SignOut({ searchParams: Promise.resolve({ learner: "1" }) });
    expect(page.props.children.props.signInHref).toBe("/signin/learner");
    await mount(page, enabled);
    expect(io.signOut).toHaveBeenCalledTimes(1);
  });
});
