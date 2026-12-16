// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as projection from "@aivo/case-study-kit/publicProjection";
import * as reads from "@/lib/marketing/public-site-reads";
import FamilyExperiencesPage, { generateMetadata } from "@/app/(approved-marketing)/family-experiences/page";
import messages from "@/components/gate3/pilotMessages.json";

const choice = vi.hoisted(() => ({ enabled: true, locale: "en" }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => choice.enabled }));
vi.mock("next-intl/server", () => ({ getLocale: async () => choice.locale }));
vi.mock("@/lib/seo", () => ({ localizedAlternates: () => ({}), marketingOpenGraph: ({ path }: { path: string }) => ({ url: path }) }));
vi.mock("@/components/marketing/MarketingPageView", () => ({
  MarketingPageView: ({ route }: { route: string }) => <span data-page-view={route} />,
}));
// Test the page body separately from the shared frame and its main landmark.
vi.mock("./PublicSite", () => ({ PublicSite: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/gate3/Shell", () => ({
  default: ({ children }: { children: ReactNode }) => <main data-legacy="">{children}</main>,
}));

async function renderPage() {
  const html = renderToStaticMarkup(await FamilyExperiencesPage());
  projection.assertNoPrivateEvidenceLeak(html);
  const doc = new DOMParser().parseFromString(html, "text/html");
  expect(doc.querySelectorAll('[data-page-view="/family-experiences"]')).toHaveLength(1);
  return doc;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
  choice.enabled = true;
  choice.locale = "en";
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("family experiences under the public site switch", () => {
  it("keeps the original pilot, quotes, metadata and landmarks when off", async () => {
    choice.enabled = false;
    const pilot = vi.spyOn(reads, "readPublicPilotSummary");
    const publication = vi.spyOn(reads, "readPublicFamilyExperiences");
    const doc = await renderPage();
    expect(doc.querySelector("main[data-legacy] #pilot-averages")).toBeTruthy();
    expect(doc.querySelector("main[data-legacy] #parent-accounts")).toBeTruthy();
    expect((await generateMetadata()).description).toContain("12-week pilot with 47 learners");
    expect(pilot).not.toHaveBeenCalled();
    expect(publication).not.toHaveBeenCalled();
  });

  it.each(Object.entries(messages))("localizes headings and metadata in %s, isolating the approved wording", async (locale, t) => {
    choice.locale = locale;
    const doc = await renderPage();
    expect(doc.querySelector("main")).toBeNull();
    expect(doc.querySelector("h1")?.textContent).toBe(t.title);
    expect(doc.querySelector("#pilot-summary")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    expect(doc.querySelector("#pilot-summary h2")?.textContent).toBe(t.measured);
    expect(doc.querySelector("#pilot-summary [lang=en][dir=ltr]")?.textContent).toContain(messages.en.scope);
    expect(doc.querySelector("#parent-accounts h2")?.textContent).toBeTruthy();
    expect(doc.querySelector("#parent-accounts blockquote")).toBeNull();
    expect((await generateMetadata()).openGraph?.url).toBe((locale === "en" ? "" : "/" + locale) + "/family-experiences");
    expect((await generateMetadata()).title).toEqual({ absolute: t.title + " | Aivo Learning" });
  });

  it("uses only registry values for measurements and keeps the projected examples separate", async () => {
    const pilot = reads.readPublicPilotSummary();
    if (pilot.status !== "available" || !pilot.figures) throw new Error("Missing pilot fixture");
    const publication = vi.spyOn(reads, "readPublicFamilyExperiences");
    const observed = pilot.figures.series.observed.map((row, i) => i === 2 ? [21.5, 51.3] : row);
    vi.spyOn(reads, "readPublicPilotSummary").mockReturnValue({
      ...pilot, figures: { ...pilot.figures, series: { ...pilot.figures.series, observed } },
    });
    const doc = await renderPage();
    const section = doc.querySelector("#pilot-summary")!;
    expect(section.textContent).toContain(pilot.text);
    expect(section.textContent).toContain(pilot.disclosure);
    expect(section.textContent).toContain(pilot.figures.source);
    expect(section.querySelectorAll("#pilot-averages tbody tr")).toHaveLength(4);
    expect(section.querySelectorAll("#pilot-weeks tbody tr")).toHaveLength(4);
    expect(section.textContent).toContain("21.5");
    expect(section.textContent).not.toContain("50.6");
    expect(section.textContent).not.toContain(messages.en.example);
    expect(publication).toHaveBeenCalledWith("marketing_web");
    expect(doc.querySelectorAll("#modeled-reports details")).toHaveLength(6);
    expect(doc.querySelector("#modeled-reports")?.textContent).toContain(messages.en.explain);
    expect(doc.querySelector("#modeled-reports")?.textContent).toContain(messages.en.example);
  });

  it("labels simulated area bars and gives their exact values in each table", async () => {
    const doc = await renderPage();
    const tables = doc.querySelectorAll("#modeled-reports table");
    const areas = Array.from(tables).filter(table => table.querySelector("caption")?.textContent?.includes("Simulated"));
    expect(areas).toHaveLength(7);
    for (const table of areas) {
      const values = table.querySelectorAll("td");
      expect(values).toHaveLength(10);
      for (const value of values) {
        const bar = value.querySelector("svg[aria-hidden=true] rect");
        expect(Number(bar?.getAttribute("width"))).toBe(Number(value.textContent));
      }
    }
  });

  it("keeps observed data and withholds examples and accounts if validation fails", async () => {
    vi.spyOn(reads, "readPublicFamilyExperiences").mockImplementation(() => { throw new Error("unsafe publication"); });
    const doc = await renderPage();
    expect(doc.querySelector("#pilot-averages")).toBeTruthy();
    expect(doc.querySelector("#modeled-reports")).toBeNull();
    expect(doc.querySelector("#parent-accounts")?.textContent).toContain("unavailable");
    expect(doc.querySelector("blockquote")).toBeNull();
  });

  it("keeps the verified pilot visible when a review reminder alone has passed", async () => {
    vi.setSystemTime(new Date("2027-03-16T00:00:00Z"));
    const doc = await renderPage();
    expect(doc.querySelector("#pilot-summary")?.textContent).toContain(messages.en.scope);
  });

  it.each(["missing", "not_renderable", "past_review"] as const)("never substitutes claims when the read refuses: %s", async (reason) => {
    vi.spyOn(reads, "readPublicPilotSummary").mockReturnValue({ status: "unavailable", claimId: "pilot-summary", reason });
    const doc = await renderPage();
    expect(doc.querySelector("#pilot-summary")?.textContent).toContain("unavailable");
    expect(doc.querySelector("#pilot-averages")).toBeNull();
    expect(doc.querySelector("#pilot-weeks")).toBeNull();
    expect(doc.querySelector("#modeled-reports")).toBeNull();
    expect(doc.body.textContent).not.toContain(messages.en.scope);
    expect((await generateMetadata()).description).not.toMatch(/47|12/);
  });

  it("refuses to present observations without their disclosure", async () => {
    const pilot = reads.readPublicPilotSummary();
    if (pilot.status !== "available") throw new Error("Missing pilot fixture");
    vi.spyOn(reads, "readPublicPilotSummary").mockReturnValue({ ...pilot, disclosure: null });
    const doc = await renderPage();
    expect(doc.querySelector("#pilot-summary table")).toBeNull();
    expect(doc.body.textContent).not.toContain(messages.en.scope);
  });

  it("requires both the marketing publication and the current withdrawal projection", async () => {
    const base = reads.readPublicFamilyExperiences();
    const account = { id: "PT-01", theme: "Study", displayText: "A permitted account.", attribution: "Parent" };
    const published = vi.spyOn(reads, "readPublicFamilyExperiences");
    const projectionBase = projection.getPublicFamilyExperiencesProjection({ channel: "web_testimonials" });
    vi.spyOn(projection, "getPublicFamilyExperiencesProjection").mockReturnValue({
      ...projectionBase,
      testimonials: [{ ...account, quote: account.displayText, source: "PILOT_PARENT_TESTIMONIAL", materialConnectionDisclosure: null }],
    });
    expect((await renderPage()).querySelector("blockquote")).toBeNull();
    published.mockReturnValue({ ...base, parentAccounts: [account], parentAccountsStatus: { ...base.parentAccountsStatus, state: "partial", publishable: 1 } });
    expect((await renderPage()).querySelector("blockquote")?.textContent).toBe(account.displayText);
    vi.mocked(projection.getPublicFamilyExperiencesProjection).mockReturnValue(projectionBase);
    expect((await renderPage()).querySelector("blockquote")).toBeNull();
  });
});
