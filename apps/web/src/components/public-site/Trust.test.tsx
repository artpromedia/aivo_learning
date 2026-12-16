// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getClaim } from "@aivo/public-claims-registry";
import TrustPage, { generateMetadata } from "@/app/(marketing)/trust/page";
import { Trust } from "@/components/gate3/PublicPages";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { localePath, locales } from "@/i18n/config";
import * as reads from "@/lib/marketing/public-site-reads";

const context = vi.hoisted(() => ({ enabled: true, locale: "en" }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => context.enabled }));
vi.mock("next-intl/server", () => ({ getLocale: async () => context.locale }));
vi.mock("@/components/marketing/ConsentBanner", () => ({ ReopenConsentButton: () => null }));

async function renderPage() {
  const page = document.createElement("main");
  page.innerHTML = renderToStaticMarkup(await TrustPage());
  return page;
}

describe("public Trust Center", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
    context.enabled = true;
    context.locale = "en";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keeps the existing page and legal metadata intact with the switch off", async () => {
    context.enabled = false;
    const read = vi.spyOn(reads, "readGovernedPublicClaim");
    expect(renderToStaticMarkup(await TrustPage())).toBe(renderToStaticMarkup(<Trust page="home" />));
    expect(await generateMetadata()).toEqual(await legalPageMetadata("trust"));
    expect(read).not.toHaveBeenCalled();
  });

  it("keeps the current publication hold even with the switch on", async () => {
    const read = vi.spyOn(reads, "readGovernedPublicClaim");
    const published = LEGAL_PUBLICATION.trust.status;
    try {
      LEGAL_PUBLICATION.trust.status = "draft";
      const page = await renderPage();
      expect(page.textContent).toContain("compliance@aivolearning.com");
      expect(page.querySelector("#pilot-summary")).toBeNull();
      expect(read).not.toHaveBeenCalled();
    } finally {
      LEGAL_PUBLICATION.trust.status = published;
    }
  });

  it.each(locales)("keeps the pilot, legal links and verbatim governed copy in %s", async (locale) => {
    context.locale = locale;
    const page = await renderPage();
    const heading = page.querySelector("h1");
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(heading?.closest("[lang]")?.getAttribute("lang")).toBe(locale);
    expect(heading?.closest("[dir]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    if (locale === "en") expect(heading?.textContent).toBe("How does a lesson adapt?");
    else expect(heading?.textContent).not.toBe("How does a lesson adapt?");
    for (const id of ["model-disclosure", "no-emotion-inference"]) {
      const record = getClaim(id)!;
      const claim = page.querySelector(`[data-claim-id="${id}"]`);
      expect(claim?.getAttribute("lang")).toBe("en");
      expect(claim?.getAttribute("dir")).toBe("ltr");
      expect(claim?.textContent).toContain(record.publicText);
      if (record.disclosure) expect(claim?.textContent).toContain(record.disclosure);
    }
    expect(page.querySelector("#pilot-summary")?.getAttribute("lang")).toBe(locale);
    const pilot = getClaim("pilot-summary")!;
    expect(page.querySelector("#pilot-summary")?.textContent).toContain(pilot.publicText);
    expect(page.querySelector("#pilot-summary")?.textContent).toContain(pilot.disclosure);
    const links = Array.from(page.querySelectorAll("a"), a => a.getAttribute("href"));
    const legacy = document.createElement("main");
    legacy.innerHTML = renderToStaticMarkup(<Trust page="home" />);
    for (const link of legacy.querySelectorAll("a")) {
      // The rebuilt tour keeps the same page and anchors its lesson at #preview.
      const path = link.getAttribute("href")!.replace("/platform/tour#lesson", "/platform/tour#preview");
      expect(links).toContain(path.startsWith("/") ? localePath(locale, path) : path);
    }
    expect(links).toContain("#pilot-summary");
    for (const el of legacy.querySelectorAll("[id]")) expect(page.querySelector(`#${el.id}`)).toBeTruthy();
    const metadata = await generateMetadata();
    expect(metadata.title).toEqual({ absolute: page.querySelector("#assurance")?.textContent + " · Aivo Learning" });
    expect(metadata.openGraph?.title).toBe(page.querySelector("#assurance")?.textContent);
    expect(metadata.alternates).toEqual((await legalPageMetadata("trust")).alternates);
  });

  it("drops unavailable claims and their questions while keeping the legal directory", async () => {
    vi.spyOn(reads, "readGovernedPublicClaim").mockImplementation((claimId) => ({
      status: "unavailable", reason: "not_renderable", claimId,
    }));
    vi.spyOn(reads, "readPublicPilotSummary").mockReturnValue({
      status: "unavailable", reason: "not_renderable", claimId: "pilot-summary",
    });
    const page = await renderPage();
    expect(page.querySelector("#pilot-summary table")).toBeNull();
    expect(page.querySelector("#pilot-summary")?.textContent).not.toContain(getClaim("pilot-summary")!.publicText);
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1")?.textContent).toBe("Trust Center");
    expect(page.querySelector("[data-claim-id]")).toBeNull();
    expect(page.textContent).not.toContain(getClaim("model-disclosure")!.publicText);
    expect(page.textContent).not.toContain("Which signals count?");
    expect(page.querySelector('a[href="/trust/security"]')).toBeTruthy();
  });
});
