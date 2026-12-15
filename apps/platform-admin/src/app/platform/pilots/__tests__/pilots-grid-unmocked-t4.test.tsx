// @vitest-environment jsdom
/**
 * D18 T4 (SJ-5): unmocked PilotsClient + AdminDataGrid + cursorFetcher + adaptPage test.
 *
 * Unlike `PilotsClient.test.tsx:24` (which mocks `AdminDataGrid`), this test renders
 * the REAL `AdminDataGrid` and real `cursorFetcher("billing/api/billing/admin/pilots", adaptPilot)`
 * against billing-svc's real `{ pilots: [...] }` response envelope.
 *
 * Fails on pre-`37058953` base where `adaptPage` ignored `pilots` and rendered "No pilots yet".
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: nav.refresh }),
  usePathname: () => "/platform/pilots",
  useSearchParams: () => nav.searchParams,
}));

import { PilotsClient } from "../PilotsClient";

const ACTIVE_PILOT = {
  tenantId: "tenant-pilot-active-1",
  districtName: "Oakridge Pilot District",
  plan: "district",
  seatLimit: 50,
  seatsUsed: 18,
  learnersCreated: 14,
  status: "active",
  expiresAt: "2027-03-01T00:00:00.000Z",
};

const EXPIRED_PILOT = {
  tenantId: "tenant-pilot-expired-1",
  districtName: "Riverbend Expired Pilot",
  plan: "district",
  seatLimit: 25,
  seatsUsed: 20,
  learnersCreated: 20,
  status: "expired",
  expiresAt: "2026-09-01T00:00:00.000Z",
};

let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  nav.searchParams = new URLSearchParams();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

async function renderPilots() {
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={en}>
        <PilotsClient
          canManage={true}
          operator={{ name: "Sales Operator", email: "sales@aivo.internal", initials: "SO" }}
        />
      </NextIntlClientProvider>,
    );
  });
  await flush();
}

describe("D18 T4 (SJ-5) — unmocked PilotsClient grid reads { pilots } and filters Active/Expired tabs", () => {
  it("renders rows from billing-svc { pilots } envelope without mocking AdminDataGrid and forwards Active/Expired tabs", async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        requestedUrls.push(url);
        const parsed = new URL(url, "http://admin.local");
        const tab = parsed.searchParams.get("tab");
        const pilots =
          tab === "Active"
            ? [ACTIVE_PILOT]
            : tab === "Expired"
              ? [EXPIRED_PILOT]
              : [ACTIVE_PILOT, EXPIRED_PILOT];
        return new Response(JSON.stringify({ pilots, nextCursor: null }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    await renderPilots();

    // Unmocked AdminDataGrid + cursorFetcher + adaptPage must render both pilots, never empty state.
    expect(requestedUrls.some((u) => u.includes("/api/bff/billing/api/billing/admin/pilots"))).toBe(true);
    expect(container.textContent).toContain("Oakridge Pilot District");
    expect(container.textContent).toContain("Riverbend Expired Pilot");
    expect(container.textContent).not.toContain(en.platformB.pilots.noPilotsYet);

    // Click Active tab -> sends ?tab=Active and renders only Active pilot.
    const activeTab = [...container.querySelectorAll('button[role="tab"], button')].find(
      (b) => b.textContent?.trim() === en.platformB.pilots.active,
    ) as HTMLButtonElement | undefined;
    expect(activeTab).toBeDefined();
    await act(async () => {
      activeTab!.click();
    });
    await flush();

    expect(requestedUrls.some((u) => new URL(u, "http://admin.local").searchParams.get("tab") === "Active")).toBe(true);
    expect(container.textContent).toContain("Oakridge Pilot District");
    expect(container.textContent).not.toContain("Riverbend Expired Pilot");

    // Click Expired tab -> sends ?tab=Expired and renders only Expired pilot.
    const expiredTab = [...container.querySelectorAll('button[role="tab"], button')].find(
      (b) => b.textContent?.trim() === en.platformB.pilots.expired,
    ) as HTMLButtonElement | undefined;
    expect(expiredTab).toBeDefined();
    await act(async () => {
      expiredTab!.click();
    });
    await flush();

    expect(requestedUrls.some((u) => new URL(u, "http://admin.local").searchParams.get("tab") === "Expired")).toBe(true);
    expect(container.textContent).toContain("Riverbend Expired Pilot");
    expect(container.textContent).not.toContain("Oakridge Pilot District");
  });
});
