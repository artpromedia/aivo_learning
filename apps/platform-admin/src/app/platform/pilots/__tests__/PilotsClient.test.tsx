// @vitest-environment jsdom

import { act } from "react";
import type { ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { scopedClientMessages, loadMessages } from "@/i18n/messages";

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

let search = "";
let messages: ComponentProps<typeof NextIntlClientProvider>["messages"];

vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  usePathname: () => "/platform/pilots",
  useSearchParams: () => new URLSearchParams(search),
}));

vi.mock("@/components/ui/AdminDataGrid", () => ({
  AdminDataGrid: () => <div data-testid="pilot-grid" />,
}));

vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({ run: vi.fn(), node: null }),
}));

import { PilotsClient } from "../PilotsClient";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DETAIL_PATH = "/api/bff/billing/api/billing/admin/pilots";
const OPERATOR = { name: "Test Operator", email: "operator@example.test", initials: "TO" };
const pilotWire = {
  tenantId: "pilot/one",
  districtName: "Northgate USD",
  plan: "enterprise",
  tier: "enterprise",
  seatLimit: 250,
  seatsUsed: 138,
  seatsRemaining: 112,
  parentsOnboarded: 96,
  therapistsOnboarded: 4,
  learnersCreated: 138,
  couponCode: "PILOT-NORTHGATE",
  redemptions: 1,
  expiresAt: "2026-09-01T00:00:00Z",
  status: "active",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let opener: HTMLButtonElement | null = null;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(async () => {
  search = "";
  messages = scopedClientMessages(await loadMessages("en"), ["pilots"]) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  navigation.replace.mockReset();
  navigation.refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  opener?.remove();
  opener = null;
  vi.unstubAllGlobals();
});

async function mount(canManage = false, locale = "en") {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages} onError={error => { throw error; }}>
        <PilotsClient canManage={canManage} operator={OPERATOR} />
      </NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const q = <T extends Element>(selector: string) => document.body.querySelector(selector) as T;

describe("PilotsClient query-addressable drawer", () => {
  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"] as const)("renders the new pilot form and validation with scoped client messages in %s", async locale => {
    const catalog = await loadMessages(locale);
    messages = scopedClientMessages(catalog, ["pilots"]) as ComponentProps<typeof NextIntlClientProvider>["messages"];
    const copy = (catalog.platformB as { pilots: Record<string, string> }).pilots;
    await mount(true, locale);
    await act(async () => q<HTMLButtonElement>("button").click());
    const dialog = q<HTMLElement>('[role="dialog"]');
    expect(dialog.getAttribute("aria-label")).toBe(copy.newPilot);
    expect(dialog.textContent).toContain(copy.newOrganizationPilot);
    expect(dialog.textContent).toContain(copy.provisioningDescription);
    const create = [...dialog.querySelectorAll("button")].find(button => button.textContent === copy.create)!;
    await act(async () => create.click());
    expect(dialog.textContent).toContain(copy.enterADistrictOrganizationName);
    expect(dialog.textContent).not.toContain("platformB.pilots.");
  });
  it("opens a pilot from the exact-record detail endpoint", async () => {
    search = `tab=Expired&pilot=${encodeURIComponent(pilotWire.tenantId)}`;
    fetchMock.mockResolvedValueOnce(json({ pilot: pilotWire }));

    await mount();

    expect(fetchMock.mock.calls[0]![0]).toBe(`${DETAIL_PATH}/${encodeURIComponent(pilotWire.tenantId)}`);
    const dialog = q<HTMLElement>('[role="dialog"]');
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBe("pilot-drawer-title");
    expect(q("#pilot-drawer-title").textContent).toBe("Northgate USD");
    expect(dialog.textContent).toContain("Northgate USD");
    expect(q<HTMLButtonElement>('[aria-label="Close pilot details"]')).not.toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.querySelector('[role="status"]')).toBeNull();
  });

  it("closes on Escape, removes only pilot, preserves the tab, and restores focus", async () => {
    search = `tab=Expired&pilot=${encodeURIComponent(pilotWire.tenantId)}`;
    fetchMock.mockResolvedValueOnce(json({ pilot: pilotWire }));
    opener = document.createElement("button");
    opener.textContent = "Pilot row";
    document.body.appendChild(opener);
    opener.focus();

    await mount();
    const dialog = q<HTMLElement>('[role="dialog"]');
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });

    expect(navigation.replace).toHaveBeenCalledWith("/platform/pilots?tab=Expired", { scroll: false });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("shows a status notice and clears the pilot parameter when detail returns 404", async () => {
    search = "tab=Active&pilot=missing";
    fetchMock.mockResolvedValueOnce(json({ error: "not found" }, 404));

    await mount();

    expect(q('[role="status"]').textContent).toBe(
      "This pilot isn't available to your role or no longer exists.",
    );
    expect(document.querySelector("aside")).toBeNull();
    expect(navigation.replace).toHaveBeenCalledWith("/platform/pilots?tab=Active", { scroll: false });
  });
  // X27 (owner accepted the recommended default on 2026-11-15): a tenant's
  // billing read that billing-svc refuses for want of a reason asks the
  // operator; nothing is sent until they type one, and never a made-up one.
  it("asks for a reason when billing-svc requires one, then repeats the read with exactly that reason", async () => {
    search = `tab=Active&pilot=${encodeURIComponent(pilotWire.tenantId)}`;
    fetchMock.mockResolvedValueOnce(json({ error: "Forbidden", code: "admin_requires_reason" }, 403));
    fetchMock.mockResolvedValueOnce(json({ pilot: pilotWire }));

    await mount();

    const first = fetchMock.mock.calls[0]!;
    expect(first[0]).toBe(`${DETAIL_PATH}/${encodeURIComponent(pilotWire.tenantId)}`);
    expect((first[1]?.headers as Record<string, string>)["x-support-reason"]).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dialog = q<HTMLElement>('[role="dialog"]');
    expect(dialog.getAttribute("aria-labelledby")).toBe("pilot-reason-title");
    const textarea = q<HTMLTextAreaElement>("textarea");
    expect(textarea.value).toBe("");
    const submit = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "View pilot")!;
    expect(submit.disabled).toBe(true);

    const reason = "Ticket 4821 — seat limits";
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, `  ${reason}  `);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(submit.disabled).toBe(false);
    await act(async () => submit.click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const second = fetchMock.mock.calls[1]!;
    expect((second[1]?.headers as Record<string, string>)["x-support-reason"]).toBe(encodeURIComponent(reason));
    expect(q("#pilot-drawer-title").textContent).toBe("Northgate USD");
  });

  it("cancelling the reason sends nothing and clears the pilot parameter", async () => {
    search = "tab=Active&pilot=pilot-two";
    fetchMock.mockResolvedValueOnce(json({ error: "Forbidden", code: "admin_requires_reason" }, 403));

    await mount();
    const dialog = q<HTMLElement>('[role="dialog"]');
    const cancel = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Cancel")!;
    await act(async () => cancel.click());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith("/platform/pilots?tab=Active", { scroll: false });
  });

  it("a 403 that is not a reason requirement stays the unavailable notice, with no prompt", async () => {
    search = "tab=Active&pilot=pilot-three";
    fetchMock.mockResolvedValueOnce(json({ error: "forbidden" }, 403));

    await mount();

    expect(document.querySelector("textarea")).toBeNull();
    expect(q('[role="status"]').textContent).toBe("This pilot isn't available to your role or no longer exists.");
  });
});
