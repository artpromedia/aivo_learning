// @vitest-environment jsdom
/**
 * CampaignCta — the campaign landing page's primary action, mounted for real
 * (createRoot) against a stubbed landing URL:
 *   • after hydration the href is the app-host Free signup plus ONLY the
 *     allowlisted, well-formed UTMs from location.search — junk values and
 *     unknown params are dropped, and plan=free is never overridden;
 *   • without UTMs the href is the bare Free signup;
 *   • a click tracks `family_signup_started` with the placement label only
 *     and never preventDefaults the navigation.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { CampaignCta, campaignSignupHref } from "./CampaignCta";
import { track } from "@/lib/marketing/analytics";
import { appHostUrl } from "@/lib/marketing-links";

const BASE = appHostUrl("/signup?plan=free");
const CAMPAIGN = "AIVO_US_FAMILIES_FREE_TEST_01";

/** Put the landing URL's query string where the island reads it. */
const land = (search: string) => window.history.replaceState({}, "", `/start${search}`);

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  vi.mocked(track).mockClear();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  land("");
});
function render(el: React.ReactElement): HTMLAnchorElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
  const anchor = container.querySelector("a");
  if (!anchor) throw new Error("CampaignCta rendered no anchor");
  return anchor;
}

describe("CampaignCta", () => {
  it("appends only allowlisted, well-formed UTMs after plan=free; junk and unknown params are dropped", () => {
    land(
      `?utm_source=meta&utm_medium=paid_social&utm_campaign=${CAMPAIGN}` +
        `&utm_content=${encodeURIComponent("<script>alert(1)</script>")}` +
        `&utm_term=${"a".repeat(65)}` +
        `&gclid=abc123&plan=premium&learner=42`,
    );
    const anchor = render(<CampaignCta from="start_hero">Start on AIVO Free</CampaignCta>);

    expect(anchor.getAttribute("href")).toBe(`${BASE}&utm_source=meta&utm_medium=paid_social&utm_campaign=${CAMPAIGN}`);
    const url = new URL(anchor.getAttribute("href")!);
    expect(url.searchParams.get("plan")).toBe("free");
    expect(url.searchParams.has("utm_content")).toBe(false);
    expect(url.searchParams.has("utm_term")).toBe(false);
    expect(url.searchParams.has("gclid")).toBe(false);
    expect(url.searchParams.has("learner")).toBe(false);
    expect(anchor.getAttribute("href")).not.toContain("script");
  });

  it("without UTMs the href is the bare Free signup", () => {
    land("");
    const anchor = render(<CampaignCta from="start_topbar">Start free</CampaignCta>);
    expect(anchor.getAttribute("href")).toBe(BASE);
    expect(anchor.textContent).toBe("Start free");
  });

  it("campaignSignupHref keeps plan=free and validates every value against the opaque-id shape", () => {
    expect(campaignSignupHref("")).toBe(BASE);
    expect(campaignSignupHref("?utm_source=meta")).toBe(`${BASE}&utm_source=meta`);
    expect(campaignSignupHref("?utm_source=a%20b")).toBe(BASE); // whitespace
    expect(campaignSignupHref("?utm_source=")).toBe(BASE); // empty
    expect(campaignSignupHref("?utm_source=ok.ok-ok_ok&utm_medium=%3Cb%3E")).toBe(`${BASE}&utm_source=ok.ok-ok_ok`);
    expect(campaignSignupHref("?plan=premium&returnTo=%2Fx")).toBe(BASE);
  });

  it("a click tracks family_signup_started with the placement label only and never preventDefaults", () => {
    land(`?utm_campaign=${CAMPAIGN}`);
    const anchor = render(<CampaignCta from="start_band">Start on AIVO Free</CampaignCta>);

    // Observe whether the island cancelled the navigation, then cancel it
    // ourselves so jsdom does not attempt to navigate.
    let prevented: boolean | null = null;
    const observe = (e: MouseEvent) => {
      prevented = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener("click", observe);
    try {
      act(() => anchor.click());
    } finally {
      document.removeEventListener("click", observe);
    }

    expect(prevented).toBe(false);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: "family_signup_started", from: "start_band" });
    // nothing from the URL, the label or the page rides along
    const payload = vi.mocked(track).mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(["from", "name"]);
    expect(anchor.getAttribute("href")).toBe(`${BASE}&utm_campaign=${CAMPAIGN}`);
  });
});
