import { expect, it } from "vitest";
import { generateContextModel, deriveContext } from "../../src/teaching/domains/muse-context.js";
import { generatePortfolioModel, derivePortfolio } from "../../src/teaching/domains/muse-portfolio.js";
import { generateCritiqueModel, deriveCritique } from "../../src/teaching/domains/muse-critique.js";

it("requires dated citations for practice connections, legacy and influence paths", () => {
  const data = generateContextModel({ focus: "artistic_dialogue", scenario: "garden", gradeBand: "912" }, "sources").guided.state.data;
  expect(deriveContext(data).practiceSources).toEqual(["Work A", "Work B"]);
  expect(deriveContext(data).legacyWorks).toEqual(["Work D", "Work E"]);
  data.works[4]!.references[1]!.citation = null;
  expect(deriveContext(data).practiceSources).toEqual(["Work A"]);
  data.works[1]!.year = 2030;
  expect(deriveContext(data).chainComplete).toBe(false);
});

it("keeps ten technique trials, linked investigations and objective checkpoint evidence", () => {
  const make = (focus: string, variant = 0) => generatePortfolioModel({ focus, scenario: "garden", gradeBand: "912" }, "records", variant).guided.state.data;
  expect(derivePortfolio(make("technique_studies")).studyCount).toBe(10);
  const inquiry = make("inquiry_development");
  expect(derivePortfolio(inquiry).inquiryLinked).toBe(true);
  inquiry.inquiry[2]!.respondsTo = null;
  expect(derivePortfolio(inquiry).inquiryLinked).toBe(false);
  expect(derivePortfolio(make("goal_checkpoint")).goalMet).toBe(true);
  expect(derivePortfolio(make("goal_checkpoint", 1)).goalMet).toBe(false);
  expect(derivePortfolio(make("privacy_consent", 1)).canPreview).toBe(false);
});

it("separates taste from criteria and checks reported response rather than a fixed emotion code", () => {
  const data = generateCritiqueModel({ focus: "taste_criterion", scenario: "garden", gradeBand: "68" }, "response").guided.state.data;
  expect(deriveCritique(data).kinds[0]).toBe("taste");
  expect(deriveCritique(data).kinds[2]).toBe("criterion-based judgment");
  const before = data.before.line;
  data.viewerResponse = "urgent";
  expect(data.before.line).toBe(before);
  expect(deriveCritique(data).goalMatches).toBe(false);
});
