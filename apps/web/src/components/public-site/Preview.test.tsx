// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TourPage, { generateMetadata } from "@/app/(marketing)/platform/tour/page";
import { loadCatalog } from "@/i18n/catalog";
import { dirForLocale, locales, localePath, type Locale } from "@/i18n/config";
import { pickMarketingClientMessages } from "@/lib/i18n/client-namespaces";
import { appHostUrl } from "@/lib/marketing-links";
import { SITE_URL } from "@/lib/seo";

const tracking = vi.hoisted(() => vi.fn());
vi.mock("@/lib/marketing/analytics", () => ({ track: tracking }));
let enabled = false;
let locale: Locale = "en";
let degraded = false;
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: await loadCatalog(locale), namespace, timeZone: "UTC" }),
}));
vi.mock("@/lib/marketing/family-pricing", () => ({
  getFamilyPricingViewModel: async () => ({
    degraded,
    plans: [{ id: "free", name: "Free", weeklyMinutes: 47, displayPrice: "USD 0", includedTutorCount: 2 }],
  }),
}));
vi.mock("next/link", () => ({ default: "a" }));

async function mount() {
  const catalog = await loadCatalog(locale);
  const messages = pickMarketingClientMessages(catalog) as typeof catalog;
  const view = render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC" onError={error => { throw error; }}>
      {await TourPage()}
    </NextIntlClientProvider>,
  );
  expect(view.container.querySelector("#preview")).toBeTruthy();
  // This version of jsdom exposes the element but not the browser modal API.
  const dialog = view.container.querySelector("dialog")!;
  if (!dialog.showModal) {
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event("close")); };
  }
  return view;
}

beforeEach(() => {
  tracking.mockClear();
  locale = "en";
  enabled = true;
  degraded = false;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("public lesson preview", () => {
  it.each(["en", "ar"] as const)("keeps the current tour metadata with the switch off (%s)", async lang => {
    enabled = false;
    locale = lang;
    const t = createTranslator({ locale, messages: await loadCatalog(locale) });
    expect((await generateMetadata()).title).toEqual({ absolute: t("marketing.gtm.tour.meta.title") });
  });

  it.each(locales)("renders one localized preview and five supports under the marketing provider in %s", async lang => {
    locale = lang;
    const { container } = await mount();
    const preview = container.querySelector("#preview")!;
    expect(preview.getAttribute("dir")).toBe(dirForLocale(lang));
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(preview.querySelectorAll("ol li")).toHaveLength(6);
    expect(preview.querySelector("li:nth-child(4)")?.getAttribute("aria-current")).toBe("step");
    expect(preview.querySelectorAll("[data-choice-row] button")).toHaveLength(4);
    expect(preview.querySelector("[data-choice-row]")?.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    expect(preview.querySelectorAll("[data-stage-coach] button")).toHaveLength(5);
    expect(preview.querySelector("img")?.getAttribute("src")).toBe("/assets/cloud-coach/pointing.svg");
    expect(preview.textContent).not.toMatch(/Nova|undefined|choiceShell\.|learner\.lesson\./);
    expect(container.textContent).toContain("USD 0");
    expect(container.textContent).toContain(new Intl.NumberFormat(lang).format(47));
    expect(container.querySelector('a[href="' + appHostUrl("/signup?plan=free") + '"]')).toBeTruthy();
    expect(container.querySelector('a[href="' + localePath(lang, "/families/pricing") + '"]')).toBeTruthy();
    const meta = await generateMetadata();
    expect(meta.title).toEqual({ absolute: expect.stringContaining("Aivo Learning") });
    expect(meta.alternates?.canonical).toBe(SITE_URL + localePath(lang, "/platform/tour"));
    expect(container.querySelector('script[type="application/ld+json"]')?.textContent).toContain(meta.description);
  });

  it("keeps the preview and Free signup usable without pricing figures", async () => {
    degraded = true;
    const { container } = await mount();
    expect(container.textContent).not.toMatch(/USD|47/);
    expect(container.textContent).toContain("Plan details are temporarily unavailable.");
    expect(container.querySelector('a[href="' + appHostUrl("/signup?plan=free") + '"]')).toBeTruthy();
  });

  it("lets a visitor change and review a choice locally without grading or sending it", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    const { container, getByRole, getByText } = await mount();
    expect(getByText("Preview · Math · Fractions")).toBeTruthy();
    const points = container.querySelectorAll<HTMLButtonElement>("[data-choice-row] button");
    const review = getByRole("button", { name: "Review my choice" });
    fireEvent.click(review);
    expect(document.activeElement).toBe(points[0]);
    fireEvent.click(points[1]);
    fireEvent.click(review);
    expect(getByRole("dialog").textContent).toContain("You chose A.");
    fireEvent.click(getByRole("button", { name: "Go back" }));
    fireEvent.click(points[2]);
    fireEvent.click(review);
    expect(getByRole("dialog").textContent).toContain("You chose B.");
    fireEvent.click(getByRole("button", { name: "Keep my choice" }));
    expect(points[2].getAttribute("aria-pressed")).toBe("true");
    expect(points[1].getAttribute("aria-pressed")).not.toBe("true");
    expect(container.textContent).not.toMatch(/correct|try again|score/i);
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps the choice through all five supports and refuses a network voice", async () => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn(), getVoices: () => [{ lang: "en", localService: false }] });
    const { getByRole, container } = await mount();
    const press = (name: string) => fireEvent.click(getByRole("button", { name }));
    press("B");
    press("Read it to me");
    expect(speak).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Sound unavailable");
    press("Show me again");
    expect(container.textContent).toContain("Fold a strip in half.");
    press("Hint");
    expect(container.textContent).toContain("Start at zero.");
    press("Break");
    expect(getByRole("dialog").textContent).toContain("Take a break");
    press("Go back");
    press("Get my adult");
    expect(getByRole("dialog").textContent).toContain("No message has been sent.");
    press("Go back");
    expect(getByRole("button", { name: "B" }).getAttribute("aria-pressed")).toBe("true");
  });
});

it("resolves existing practice and report links without sending any lesson choices", async () => {
  const { container } = await mount();
  expect(container.querySelector("#compare-fractions h1")).toBeTruthy();
  expect(container.querySelector('a#report[href="/families#observations"]')).toBeTruthy();
  fireEvent.click(container.querySelector<HTMLButtonElement>("[data-choice-row] button")!);
  expect(tracking.mock.calls).toEqual([[{ name: "product_tour_opened" }]]);
});
