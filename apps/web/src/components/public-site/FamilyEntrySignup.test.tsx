// @vitest-environment jsdom
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { track } from "@/lib/marketing/analytics";
import { appHostUrl } from "@/lib/marketing-links";
import { FamilyEntrySignup } from "./FamilyEntrySignup";

vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

it.each(["start_hero", "start_band", "get_started"] as const)(
  "preserves the server handoff, campaign allowlist and unblocked %s click",
  from => {
    const campaign = from !== "get_started";
    const url = appHostUrl(campaign ? "/signup?plan=free" : "/signup");
    window.history.replaceState({}, "", "/?plan=pro&utm_source=ads&utm_term=not+opaque&utm_content=hola.2&email=test");
    const node = from === "get_started"
      ? <FamilyEntrySignup className="primary" from={from} href={url}>Continue</FamilyEntrySignup>
      : <FamilyEntrySignup className="primary" from={from}>Continue</FamilyEntrySignup>;
    expect(renderToStaticMarkup(node)).toContain(`href="${url}"`);
    const link = render(node).getByRole("link", { name: "Continue" });
    expect(link.getAttribute("href")).toBe(campaign ? url + "&utm_source=ads&utm_content=hola.2" : url);
    expect(track).not.toHaveBeenCalled();
    let prevented: boolean | undefined;
    // Observe after React's handler. Cancel only the test browser's default navigation.
    document.addEventListener("click", event => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    }, { once: true });
    link.click();
    expect(prevented).toBe(false);
    expect(link.className).toBe("primary");
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: "family_signup_started", from });
  },
);

it("uses the app host supplied by the get-started server page even when the client build differs", () => {
  const href = "https://app.example.test/signup";
  const { getByRole } = render(
    <FamilyEntrySignup className="primary" from="get_started" href={href}>Continue</FamilyEntrySignup>,
  );
  expect(getByRole("link").getAttribute("href")).toBe(href);
});
