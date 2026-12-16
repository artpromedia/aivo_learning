// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { loadCatalog } from "@/i18n/catalog";
import Page from "@/app/(auth)/signin/learner/page";
const io = vi.hoisted(() => ({
  user: vi.fn(),
  flag: vi.fn(),
  v2: vi.fn(),
  read: vi.fn(),
  sign: vi.fn(),
  translations: vi.fn(),
  bookmark: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (dest: string) => {
    throw new Error(dest);
  },
  unstable_rethrow: vi.fn(),
}));
vi.mock("next-intl/server", () => ({ getTranslations: io.translations }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: io.user }));
vi.mock("@/lib/auth/roles", () => ({
  roleHome: (role: string) => "/" + role + "/home",
}));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: io.v2 }));
vi.mock("@/lib/auth/actions", () => ({
  signOutAction: vi.fn(),
  signInLearner: io.sign,
  signInLearnerWithBadge: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({
  oneProductAccessEnabled: io.flag,
}));
vi.mock("@/server/db/client", () => ({ getDb: vi.fn() }));
vi.mock("@/server/auth/device-learner-profiles", () => ({
  resolveDeviceProfiles: io.read,
}));
vi.mock("@/lib/learner-analytics", () => ({
  configureLearnerAnalytics: vi.fn(),
  trackLearnerEvent: vi.fn(),
}));
vi.mock("@/components/auth/learnerPinHandoff", () => ({
  takePinSelection: vi.fn(),
  rememberPinSelection: io.bookmark,
}));
vi.mock("@/components/auth/clerk/AuthRouteReentryGuard", () => ({
  AuthRouteReentryGuard: () => null,
}));
vi.mock("@/components/brand/AivoLogo", () => ({ AivoLogo: () => null }));
const profiles = [
  {
    id: "saved-one",
    name: "Ari",
    pictureKey: "turtle",
    avatarColor: "hidden-field",
  },
  { id: "saved-two", name: "Noor", pictureKey: "dog" },
];
type Locale = Parameters<typeof loadCatalog>[0];
async function show(locale: Locale = "en", page = Page) {
  const messages = await loadCatalog(locale);
  io.translations.mockImplementation(async (namespace: string) =>
    createTranslator({ messages, locale, namespace }),
  );
  const view = await page();
  return render(
    <NextIntlClientProvider
      messages={messages}
      locale={locale}
      timeZone="UTC"
      onError={(e) => {
        throw e;
      }}
    >
      {view}
    </NextIntlClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  io.user.mockResolvedValue(null);
  io.flag.mockReturnValue(true);
  io.v2.mockReturnValue(true);
  io.read.mockResolvedValue({ profiles });
});
afterEach(cleanup);
describe("learner access composition", () => {
  it("redirects an admitted learner before checking flags or reading device profiles", async () => {
    io.user.mockResolvedValue({ role: "learner" });
    await expect(Page()).rejects.toThrow("/learner/home");
    expect(io.flag).not.toHaveBeenCalled();
    expect(io.read).not.toHaveBeenCalled();
  });
  it("retains the adult sign-out handoff without loading names", async () => {
    io.user.mockResolvedValue({ role: "parent" });
    await show();
    expect(document.querySelector('input[name="learnerHandoff"]')?.getAttribute("value")).toBe("1");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/parent/home");
    expect(io.read).not.toHaveBeenCalled();
  });
  it("keeps the original V2 picker and PIN with the area off", async () => {
    io.flag.mockReturnValue(false);
    await show();
    expect(document.querySelector("[data-learner-access]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    expect(document.querySelector('input[name="pin"]')?.getAttribute("maxlength")).toBe("6");
  });
  it.each(["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"] as const)(
    "uses the same device picture in the picker and PIN for %s",
    async (locale) => {
      await show(locale);
      expect(screen.getAllByRole("main")).toHaveLength(1);
      const group = screen.getByRole("radiogroup");
      expect(group.querySelector(".lucide-turtle")).toBeTruthy();
      expect(document.body.innerHTML).not.toContain("hidden-field");
      fireEvent.keyDown(group, { key: "End" });
      const second = screen.getAllByRole("radio")[1];
      expect(second.getAttribute("aria-checked")).toBe("true");
      expect(document.activeElement).toBe(second);
      fireEvent.click(document.querySelector<HTMLButtonElement>("[data-learner-continue]")!);
      expect(screen.getByText("Noor").parentElement?.querySelector(".lucide-dog")).toBeTruthy();
      expect(within(screen.getByRole("group")).getAllByRole("button")).toHaveLength(12);
      expect(screen.getByRole("group").getAttribute("dir")).toBe("ltr");
      expect(io.read).toHaveBeenCalledTimes(1);
      expect(io.sign).not.toHaveBeenCalled();
    },
  );
  it("retains direct activation, PIN masking and the guardian handoff", async () => {
    await show();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    const pin = document.querySelector<HTMLInputElement>('input[name="pin"]')!;
    expect(pin.type).toBe("password");
    expect(pin.maxLength).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    expect(pin.value).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "I forgot my PIN" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toContain("Ari");
    expect(io.bookmark).not.toHaveBeenCalled();
    expect(document.querySelector("input[name=pin]")).toBeNull();
  });
  it("never invents a saved learner for an empty device", async () => {
    io.read.mockResolvedValue({ profiles: [] });
    await show();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(document.querySelector("[data-learner-continue]")).toBeNull();
    fireEvent.click(screen.getByTestId("existing-learner-pin-toggle"));
    expect(document.activeElement?.getAttribute("name")).toBe("learnerId");
    expect(screen.queryByText("I forgot my PIN")).toBeNull();
  });
  it("keeps service errors distinct from bad PINs", async () => {
    io.sign.mockResolvedValue({ ok: false, error: "unavailable" });
    await show();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    fireEvent.change(document.querySelector("input[name=pin]")!, {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not about your PIN"));
    expect(io.sign).toHaveBeenCalledTimes(1);
  });
});
