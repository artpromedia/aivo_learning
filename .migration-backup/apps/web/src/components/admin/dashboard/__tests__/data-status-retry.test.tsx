// @vitest-environment jsdom
/**
 * Retry behavior (WS-G): a REAL retry interaction — router.refresh inside
 * a transition — with shared pending state, cooldown, and polite live
 * announcements. Success clears the incident and shows the transient
 * restored banner; failure keeps the existing state without duplicate
 * alerts.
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
import { AdminRefreshButton } from "../AdminRefreshButton";
import { AdminRefreshScope } from "../AdminRefreshScope";

const INCIDENT: IncidentBannerView = {
  signature: "abc12345",
  customerCategory: "delayed",
  affectedCount: 10,
  showingStale: true,
  fullyUnavailable: false,
  retryable: true,
  supportReference: "AIVO-2481ABCD",
  lastSuccessfulAt: "2026-08-23T18:15:00.000Z",
  detectedAt: "2026-08-24T12:00:00.000Z",
  affectedAreas: [
    { category: { key: "admin.dashboard.category.enrollment" }, status: "stale", lastSuccessfulAt: "2026-08-23T18:15:00.000Z" },
  ],
};

let container: HTMLDivElement;
let root: Root;

function ui(incidents: IncidentBannerView[]) {
  return (
    <NextIntlClientProvider locale="en" timeZone="UTC" now={new Date("2026-08-24T12:00:00.000Z")} messages={enMessages as never}>
      <AdminRefreshScope>
        <AdminDataStatusIsland
          incidents={incidents}
          pageHealth={incidents.length > 0 ? "stale_data" : "current"}
          sectionsReporting={incidents.length > 0 ? 2 : 12}
          sectionsCountable={12}
          showIepCurrentNote={incidents.length > 0}
        />
        <AdminRefreshButton />
      </AdminRefreshScope>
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
});

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function findButton(text: string): HTMLButtonElement {
  const buttons = [...container.querySelectorAll("button")];
  const match = buttons.find((b) => b.textContent?.includes(text));
  if (!match) throw new Error(`no button containing "${text}" — have: ${buttons.map((b) => b.textContent).join("|")}`);
  return match;
}

describe("incident retry", () => {
  it("performs a real refresh, then holds a cooldown that blocks click storms", async () => {
    await act(async () => root.render(ui([INCIDENT])));
    // All-stale incident renders the "running behind" banner with its stamp.
    expect(container.textContent).toContain("Today's data is running behind");
    expect(container.textContent).toContain("Support reference AIVO-2481ABCD");

    const retry = findButton("Retry now");
    click(retry);
    expect(refreshMock).toHaveBeenCalledTimes(1);

    // Cooldown armed: the control is disabled and re-labeled; further
    // clicks cannot start another refresh.
    const cooling = findButton("Try again shortly");
    expect(cooling.disabled).toBe(true);
    click(cooling);
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("on success (incidents cleared) shows the transient restored banner and announces it", async () => {
    await act(async () => root.render(ui([INCIDENT])));
    click(findButton("Retry now"));
    // The refreshed server payload comes back healthy.
    await act(async () => root.render(ui([])));
    expect(container.textContent).toContain("Connection restored");
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain("Connection restored. All figures are current.");
    // Dismiss removes the banner (the live region keeps its last message).
    click(findButton("Dismiss"));
    expect(container.querySelector("h2")).toBeNull();
    expect(container.textContent).not.toContain("Thanks for your patience.");
  });

  it("on failure keeps the incident, announces once, and does NOT add duplicate banners", async () => {
    await act(async () => root.render(ui([INCIDENT])));
    click(findButton("Retry now"));
    // The refresh settles with the same incident still present.
    await act(async () => root.render(ui([INCIDENT])));
    const banners = container.textContent?.split("Still unavailable — we're on it").length;
    expect(banners).toBe(2); // exactly one occurrence of the retry-fail title
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain("Still unavailable.");
    // Cooldown: the retry control is disabled after the failed attempt.
    const retryAgain = findButton("Try again shortly");
    expect(retryAgain.disabled).toBe(true);
  });

  it("does NOT re-announce an unchanged incident on ordinary re-renders", async () => {
    await act(async () => root.render(ui([INCIDENT])));
    const live = container.querySelector('[aria-live="polite"]');
    const first = live?.textContent;
    expect(first).toBeTruthy();
    // A server re-render with the SAME signature must not re-trigger.
    await act(async () => root.render(ui([{ ...INCIDENT }])));
    expect(live?.textContent).toBe(first);
  });

  it("details drawer is an accessible disclosure with friendly areas only", async () => {
    await act(async () => root.render(ui([INCIDENT])));
    const details = findButton("View details");
    expect(details.getAttribute("aria-expanded")).toBe("false");
    click(details);
    expect(findButton("Hide details").getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Affected areas");
    expect(container.textContent).toContain("Enrollment records");
    expect(container.textContent).toContain("Sections reporting: 2 of 12.");
    expect(container.textContent).toContain("The IEP reviews figure is current");
    expect(container.innerHTML).not.toContain("admin-svc");
    expect(container.innerHTML).not.toContain("service:");
  });

  it("a non-retryable incident offers no retry control", async () => {
    await act(async () => root.render(ui([{ ...INCIDENT, retryable: false, showingStale: false, fullyUnavailable: true }])));
    expect([...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Retry"))).toBe(false);
    expect(container.textContent).toContain("Support reference");
  });
});
