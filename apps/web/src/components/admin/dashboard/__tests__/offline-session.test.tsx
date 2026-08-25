// @vitest-environment jsdom
/**
 * Design-ladder states 15/16: the device-offline banner and the
 * session-expiry dialog.
 *   - offline replaces the incident voice with the slate banner (no retry),
 *     announces once, and reconnecting announces + auto-refreshes;
 *   - an expired session freezes the page under a focus-trapped modal whose
 *     CTA returns to the current URL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import type { IncidentBannerView } from "@/lib/admin-dashboard/types";
import { AdminDataStatusIsland } from "../AdminDataStatusIsland";
import { AdminRefreshScope } from "../AdminRefreshScope";
import { AdminSessionGuard } from "../AdminSessionGuard";

const INCIDENT: IncidentBannerView = {
  signature: "cafe0001",
  customerCategory: "delayed",
  affectedCount: 10,
  showingStale: false,
  fullyUnavailable: true,
  retryable: true,
  supportReference: "AIVO-2481ABCD",
  detectedAt: "2026-08-24T12:00:00.000Z",
  affectedAreas: [{ category: { key: "admin.dashboard.category.enrollment" }, status: "unavailable" }],
};

let container: HTMLDivElement;
let root: Root;

function wrap(node: React.ReactNode) {
  return (
    <NextIntlClientProvider locale="en" timeZone="UTC" now={new Date("2026-08-24T12:00:00.000Z")} messages={enMessages as never}>
      <AdminRefreshScope>{node}</AdminRefreshScope>
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  refreshMock.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { value, configurable: true });
  act(() => {
    window.dispatchEvent(new Event(value ? "online" : "offline"));
  });
}

describe("offline banner", () => {
  it("replaces the incident banner, offers no retry, announces, and auto-refreshes on reconnect", async () => {
    await act(async () =>
      root.render(
        wrap(
          <AdminDataStatusIsland
            incidents={[INCIDENT]}
            pageHealth="degraded"
            sectionsReporting={1}
            sectionsCountable={12}
            showIepCurrentNote={false}
          />,
        ),
      ),
    );
    expect(container.textContent).toContain("District data is temporarily unavailable");

    setOnline(false);
    expect(container.textContent).toContain("You're offline");
    expect(container.textContent).toContain("Showing the last data loaded on this device");
    expect(container.textContent).not.toContain("District data is temporarily unavailable");
    expect([...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Retry"))).toBe(false);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain("You are offline.");

    setOnline(true);
    expect(live?.textContent).toContain("Back online. Refreshing figures.");
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("District data is temporarily unavailable");
  });
});

describe("session-expiry dialog", () => {
  it("freezes the page under a focus-trapped modal whose CTA returns to this URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ authenticated: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    window.history.replaceState(null, "", "/admin?period=7d");

    await act(async () => root.render(wrap(<AdminSessionGuard />)));
    // The guard checks on the visibility hook; drive one immediately.
    await act(async () => {
      window.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.textContent).toContain("Your session ended");
    expect(dialog?.textContent).toContain("Nothing was lost.");

    const cta = dialog?.querySelector("a");
    expect(cta?.getAttribute("href")).toBe(`/signin?returnTo=${encodeURIComponent("/admin?period=7d")}`);

    // Everything OUTSIDE the overlay is inert; the overlay itself is not.
    const overlay = document.querySelector('[data-testid="session-expired-overlay"]');
    expect(overlay?.hasAttribute("inert")).toBe(false);
    expect(container.hasAttribute("inert")).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("stays silent while the session is alive", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ authenticated: true, next: "/admin" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    await act(async () => root.render(wrap(<AdminSessionGuard />)));
    await act(async () => {
      window.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
