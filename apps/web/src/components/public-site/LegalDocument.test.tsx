// @vitest-environment jsdom
import { renderToReadableStream } from "react-dom/server";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { LegalPage } from "@/components/marketing/LegalPage";
import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import Privacy from "@/app/(marketing)/privacy/page";
import Terms from "@/app/(marketing)/terms/page";
import Cookie from "@/app/(marketing)/cookie/page";
import Coppa from "@/app/(marketing)/coppa/page";
import Ferpa from "@/app/(marketing)/ferpa/page";
import DeleteAccount from "@/app/(marketing)/delete-account/page";
import Accessibility from "@/app/(marketing)/accessibility/page";
import Security from "@/app/(marketing)/security/page";

let locale: "en" | "ar" = "en";
let enabled = false;
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) => createTranslator({
    locale, messages: await loadCatalog(locale), namespace, timeZone: "UTC",
    onError: error => { throw error; },
  }),
}));
vi.mock("next/link", () => ({ default: "a" }));

async function render(page: React.ReactNode) {
  const html = await new Response(await renderToReadableStream(page)).text();
  return new DOMParser().parseFromString(html, "text/html").body;
}
afterEach(() => { enabled = false; locale = "en"; });

// Ordered fragment snapshots from the original documents. Do not snapshot policy wording.
const documents = [
  ["privacy", Privacy, false,
    "1 2 3 4 5 5-1-data-inventory-what-why-how-long-who 5-2-information-you-provide 5-3-information-collected-automatically 5-4-information-from-schools-and-integrated-services 5-5-assistive-input-signals-and-biometric-privacy-laws 5-6-sensitive-information 6 7 8 9 10 11 12 13 14 15 16 16-1-account-settings-and-controls 17 17-1-california-ccpa-cpra-and-sopipa 17-2-other-u-s-states 18 19 20 21 22 23 24 25 26 annex-a annex-b annex-c annex-d annex-e"],
  ["terms", Terms, false,
    "1 2 3 4 4-1-roles-and-permissions 4-2-account-security 4-3-supervisor-responsibilities 5 6 6-1-plans-and-pricing 6-2-billing-cycle-and-authorization 6-3-taxes 6-4-payment-failures-and-recovery 6-5-chargebacks 6-6-cancellation 6-7-refunds 6-8-price-changes 6-9-automatic-renewal-disclosures 6-10-promotions-and-referrals 6-11-add-ons-and-feature-availability 7 8 9 10 11 11-1-ownership 11-2-license-to-operate-the-services 11-3-your-responsibilities-and-warranties 11-4-de-identified-and-aggregated-data 11-5-backups-and-retention 12 12-1-beta-features 13 13-1-aivo-s-rights 13-2-feedback 13-3-copyright-complaints-dmca 14 15 16 17 18 18-1-informal-resolution 18-2-agreement-to-arbitrate 18-3-arbitration-procedure-and-fees 18-4-class-action-and-jury-trial-waiver 18-5-exceptions 18-6-30-day-opt-out 18-7-severability-and-survival 19 20 20-1-by-you 20-2-by-aivo 20-3-effect-of-termination 21 22 23 24 annex-a annex-b annex-c annex-d"],
  ["cookie", Cookie, true,
    "1 2 3 4 5 6 7 8 9"],
  ["coppa", Coppa, true,
    "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 annex-a annex-b annex-c annex-d"],
  ["ferpa", Ferpa, true,
    "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 annex-a annex-b annex-c annex-d"],
  ["delete-account", DeleteAccount, true,
    "1 2 3 12 4 5"],
  ["accessibility", Accessibility, true,
    "target built-in tested limitations feedback procurement"],
  ["security", Security, false,
    "in-place in-progress ai-safeguards reporting status"],
] as const;

describe.each(documents)("%s", (pageKey, route, surface, ids) => {
  const publication = LEGAL_PUBLICATION[pageKey];
  const original = () => surface
    ? <MarketingSurface variant="legal"><LegalPage pageKey={pageKey} /></MarketingSurface>
    : <LegalDocumentPage pageKey={pageKey} />;

  it.each(["en", "ar"] as const)("keeps the exact original output when off in %s", async language => {
    locale = language;
    const page = await render(await route());
    expect(page.innerHTML).toBe((await render(original())).innerHTML);
    expect([...page.querySelectorAll("article :is(h2, h3, h4)")].map(h => h.id)).toEqual(ids.split(" "));
  });

  it.each(["en", "ar"] as const)("preserves the policy, headings and anchors in %s", async language => {
    locale = language;
    const previous = await render(original());
    enabled = true;
    const page = await render(await route());
    expect(page.querySelector("[data-marketing-surface],[data-gate3]")).toBeNull();
    for (const node of page.querySelectorAll("[class]")) {
      expect(node.getAttribute("class")).not.toMatch(/#[a-f0-9]{3,8}|focus(-visible)?\]?:!?(ring|outline)-(primary|action|violet|purple|brand)/i);
    }
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    const headings = (root: HTMLElement) => [...root.querySelectorAll("h1,h2,h3,h4")].map(h => [h.tagName, h.id, h.textContent]);
    expect(headings(page)).toEqual(headings(previous));
    expect([...page.querySelectorAll("article :is(h2,h3,h4)")].map(h => h.id)).toEqual(ids.split(" "));
    expect(page.querySelector("article")?.textContent).toBe(previous.querySelector("article")!.textContent);
    expect(page.querySelector("article")?.dataset.claimIds).toEqual(previous.querySelector("article")!.dataset.claimIds);
    expect(page.querySelector("article")?.lang).toBe("en");
    expect(page.querySelector("article")?.dir).toBe("ltr");
    expect(page.querySelector("header")?.textContent).toContain(publication.lastUpdated);
    expect(page.querySelector("#changes")?.textContent).toBe(previous.querySelector("#changes")?.textContent);
    const links = (node: HTMLElement) => new Set([...node.querySelectorAll("a")].map(a => a.getAttribute("href")));
    expect(links(page)).toEqual(links(previous));
    for (const h of page.querySelectorAll("article h2")) {
      expect(page.querySelector(`header nav a[href="#${h.id}"]`)?.textContent).toBe(h.textContent);
    }
    if (pageKey === "privacy") {
      const t = createTranslator({ messages: await loadCatalog(locale), locale, namespace: "legalX.privacy" });
      for (const key of ["accessTitle", "accessBody", "accessNote", "questionsTitle"]) expect(page.textContent).toContain(t(key));
      for (let i = 1; i <= 6; i++) {
        expect(page.textContent).toContain(t("q" + i + "t"));
        expect(page.textContent).toContain(t("q" + i + "b", { email: "compliance@aivolearning.com" }));
      }
    }
  });

  it("shows no document, contents or change history for a publication hold", async () => {
    const status = publication.status;
    try {
      enabled = true;
      publication.status = "draft";
      const page = await render(await route());
      expect(page.querySelector("article, #changes, details, [data-claim-ids]")).toBeNull();
      expect(page.querySelector("[data-legal-withheld-reason]")).toBeTruthy();
      expect(page.querySelector("[data-marketing-surface], [data-gate3]")).toBeNull();
    } finally {
      publication.status = status;
    }
  });
});
