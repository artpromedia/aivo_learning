// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import WelcomePage from "@/app/(auth)/welcome/page";
import { AccessFrame } from "../AccessFrame";
import { InnerAuthScreenShell } from "../InnerAuthShell";
import { GUARDIAN_ATTESTATION_DOCUMENT_VERSION, TERMS_DOCUMENT_VERSION } from "./WelcomeScreen";

const api = vi.hoisted(() => ({
  read: vi.fn(),
  session: vi.fn(),
  enabled: vi.fn(),
  record: vi.fn(),
  leave: vi.fn(),
}));
vi.mock("@/lib/auth/provider-mode", () => ({ clerkWebEnabled: api.enabled }));
vi.mock("@/lib/auth/session", () => ({ getSession: api.session }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: api.read }));
vi.mock("@/lib/auth/document-navigation", () => ({ documentNavigation: { replace: api.leave } }));
vi.mock("@/lib/api", () => ({ recordOnboardingConfirmations: api.record }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Error(url);
  },
}));

beforeEach(() => {
  api.read.mockReturnValue(true);
  api.enabled.mockReturnValue(true);
  api.session.mockResolvedValue({ role: "parent", email: "parent@example.invalid" });
  api.record.mockResolvedValue({ status: "success" });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sessionStorage.clear();
});

const load = () => WelcomePage({ searchParams: Promise.resolve({ plan: "pro" }) });

it("keeps the provider, session and role guards before the access choice", async () => {
  api.enabled.mockReturnValueOnce(false);
  await expect(load()).rejects.toThrow("/signin");
  expect(api.session).not.toHaveBeenCalled();
  api.session.mockResolvedValueOnce(null);
  await expect(load()).rejects.toThrow("/signin");
  api.session.mockResolvedValueOnce({ role: "teacher" });
  await expect(load()).rejects.toThrow("/teacher");
  expect(api.read).not.toHaveBeenCalled();
});

it.each([false, true])(
  "selects the frame without changing confirmation records or plan handoff (%s)",
  async (on) => {
    api.read.mockReturnValue(on);
    const page = await load();
    expect(page.type).toBe(on ? AccessFrame : InnerAuthScreenShell);
    const { auth } = JSON.parse(readFileSync(resolve(__dirname, "../../../../messages/en.json"), "utf8"));
    render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ auth }}>
        {on ? page : page.props.children}
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("heading").textContent).toBe(
      on ? auth.bootstrap.confirmationTitle : auth.bootstrap.title,
    );
    const boxes = screen.getAllByRole("checkbox");
    const submit = screen.getByRole("button", { name: auth.bootstrap.cta });
    fireEvent.click(boxes[0]!);
    fireEvent.click(submit);
    expect(api.record).not.toHaveBeenCalled();
    fireEvent.click(boxes[1]!);
    fireEvent.click(submit);
    await waitFor(() => expect(api.leave).toHaveBeenCalledWith("/onboarding/learner/new?plan=pro"));
    expect(api.record.mock.calls).toEqual([
      [[{ kind: "terms", documentVersion: TERMS_DOCUMENT_VERSION }]],
      [[{ kind: "guardian_attestation", documentVersion: GUARDIAN_ATTESTATION_DOCUMENT_VERSION }]],
    ]);
  },
);

it.each(SUPPORTED_LOCALES)(
  "keeps the two legal links outside the checkboxes and the same consent in %s",
  async (locale) => {
    const { auth } = JSON.parse(readFileSync(resolve(__dirname, "../../../../messages", locale + ".json"), "utf8"));
    const page = await load();
    expect(page.type).toBe(AccessFrame);
    render(
      <NextIntlClientProvider locale={locale} timeZone="UTC" messages={{ auth }}>
        {page}
      </NextIntlClientProvider>,
    );
    const labels = screen.getAllByRole("checkbox").map((box) => box.closest("label")?.textContent);
    expect(labels).toEqual([
      auth.bootstrap.terms.replace(/<\/?(?:terms|privacy)Link>/g, ""),
      auth.bootstrap.guardianAttest,
    ]);
    expect(screen.getByText(auth.bootstrap.childDataNote.replace("Aivo", "Aivo Learning"))).toBeTruthy();
    expect(document.body.textContent).not.toContain("parent@example.invalid");
    const links = screen.getAllByRole("link") as HTMLAnchorElement[];
    expect(links.map((link) => link.pathname)).toEqual(["/legal/terms", "/legal/privacy"]);
    for (const link of links) {
      expect(link.closest("label")).toBeNull();
      expect(link.target).toBe("_blank");
      expect(link.relList.contains("noopener")).toBe(true);
      expect(link.textContent).toContain(auth.bootstrap.newTab);
    }
  },
);
