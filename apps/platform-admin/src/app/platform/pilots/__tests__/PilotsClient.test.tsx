// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

let search = "";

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

vi.mock("@aivo/overlay-kit", () => ({
  DialogTrap: () => null,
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
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  search = "";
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
  vi.unstubAllGlobals();
});

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<PilotsClient canManage={false} operator={OPERATOR} />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const q = <T extends Element>(selector: string) => document.body.querySelector(selector) as T;
const click = async (element: Element) =>
  act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });

describe("PilotsClient query-addressable drawer", () => {
  it("opens a pilot from the exact-record detail endpoint", async () => {
    search = `tab=Expired&pilot=${encodeURIComponent(pilotWire.tenantId)}`;
    fetchMock.mockResolvedValueOnce(json({ pilot: pilotWire }));

    await mount();

    expect(fetchMock.mock.calls[0]![0]).toBe(`${DETAIL_PATH}/${encodeURIComponent(pilotWire.tenantId)}`);
    expect(q("aside").textContent).toContain("Northgate USD");
    expect(document.querySelector('[role="status"]')).toBeNull();
  });

  it("removes only pilot when closing and preserves the selected tab", async () => {
    search = `tab=Expired&pilot=${encodeURIComponent(pilotWire.tenantId)}`;
    fetchMock.mockResolvedValueOnce(json({ pilot: pilotWire }));

    await mount();
    expect(document.querySelector("aside")).not.toBeNull();

    await click(q(".fixed.inset-0"));

    expect(navigation.replace).toHaveBeenCalledWith("/platform/pilots?tab=Expired", { scroll: false });
    expect(document.querySelector("aside")).toBeNull();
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
});
