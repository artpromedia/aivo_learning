import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Repository invariant: /pricing and /families/pricing cannot drift because
 * they render the SAME FamilyPricingExperience from the SAME server adapter.
 * This test reads the two route files and the homepage price teaser and
 * asserts they import the shared composition + view model — and that none of
 * them re-declares a commercial constant or reads plan cards from messages.
 */
const root = path.join(process.cwd(), "src");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const ROUTES = ["app/(marketing)/families/pricing/page.tsx"];
const APPROVED_PRICING_ROUTE = "app/(approved-marketing)/pricing/page.tsx";
const HOMEPAGE = "components/marketing/home/PriceTeaserSection.tsx";
const SURFACES = [
  ...ROUTES,
  HOMEPAGE,
  "components/marketing/pricing/FamilyPricingExperience.tsx",
  "components/marketing/pricing/FamilyPlanCards.tsx",
  "components/marketing/pricing/FamilyCommercialSummary.tsx",
  "components/marketing/pricing/HouseholdSavingsCompact.tsx",
  "components/marketing/pricing/MixedPlanExamples.tsx",
  "components/marketing/pricing/FocusAddOnCard.tsx",
  "components/marketing/HouseholdEstimator.tsx",
];

describe("public pricing routes share one implementation", () => {
  for (const route of ROUTES) {
    it(`${route} renders FamilyPricingExperience from getFamilyPricingViewModel`, () => {
      const src = read(route);
      expect(src).toMatch(/import \{ FamilyPricingExperience \} from "@\/components\/marketing\/pricing\/FamilyPricingExperience"/);
      expect(src).toMatch(/import \{ getFamilyPricingViewModel \} from "@\/lib\/marketing\/family-pricing"/);
      expect(src).toMatch(/<FamilyPricingExperience vm=\{vm\}/);
      expect(src).not.toMatch(/t\.raw\("tiers"\)|marketing\.pricing\.tiers|pricing\.sibling|sibling\./);
    });
  }

  it(`${APPROVED_PRICING_ROUTE} renders ApprovedFamilySite and binds structured offers from getFamilyPricingViewModel`, () => {
    const src = read(APPROVED_PRICING_ROUTE);
    expect(src).toMatch(/import ApprovedFamilySite from "@\/components\/marketing\/approved-family\/ApprovedMarketingPage"/);
    expect(src).toMatch(/import \{ getFamilyPricingViewModel \} from "@\/lib\/marketing\/family-pricing"/);
    expect(src).toMatch(/familyPlanSoftwareOffers\(vm, PATH\)/);
    expect(src).toMatch(/<FamilyPricingExperience vm=\{vm\}/);
  });

  it("the homepage price teaser is bound to the same view model", () => {
    const src = read(HOMEPAGE);
    expect(src).toMatch(/getFamilyPricingViewModel/);
    expect(src).toMatch(/vm\.plans/);
    expect(src).toMatch(/selfServeCheckout/);
  });

  it("no pricing surface embeds a price, ladder percentage, trial length, or store URL", () => {
    const forbidden = /\$\s?\d|\b(3999|5999|999|11900|14999|39\.99|59\.99|9\.99|119\.00|149\.99)\b|\b(15|25|35|40)\s?%|\b14-day\b|trialDays:\s*\d|apps\.apple\.com|play\.google\.com/;
    for (const f of SURFACES) {
      const src = read(f)
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)) // comments may mention what is forbidden
        .join("\n");
      expect(forbidden.test(src), `${f} embeds a commercial constant`).toBe(false);
    }
  });

  it("the retired sibling-offer marketing flag is gone (code, not the retirement note)", () => {
    const code = read("lib/marketing/flags.ts")
      .split("\n")
      .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
      .join("\n");
    expect(code).not.toMatch(/pricing\.sibling\.state/);
  });
});
