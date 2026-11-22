import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isApprovedMarketingBoundButton } from "../approved-marketing-click-bindings.mjs";

const dir = new URL("../../apps/web/src/components/marketing/approved-family/", import.meta.url);
const behavior = fs.readFileSync(new URL("behaviors.js", dir), "utf8");
const mount = fs.readFileSync(new URL("MarketingView.jsx", dir), "utf8");
const root = "apps/web/src/components/marketing/approved-family/pages/";
const cases = [
  ["Home.jsx", 'className={"navbutton"}', 'listen(menu, "click",'],
  ["Home.jsx", 'role={"tab"}', 'listen(tab, "click",'],
  ["FamilyExperiences.jsx", 'data-pilot-view={"cohort"}', 'listen(button, "click", () => showView(button.dataset.pilotView))'],
  ["FamilyExperiences.jsx", 'data-chart={"bars"}', 'buttons.forEach((button) =>\n        listen(button, "click", () => {'],
  ["HowItWorks.jsx", 'data-delta={"1"}', 'event.target.closest("[data-delta]")'],
  ["HowItWorks.jsx", 'id={"show-twelfths"}', 'listen(showTwelfths, "click",'],
  ["HowItWorks.jsx", 'data-answer={"a"}', 'listen(choice, "click",'],
];

test("approved controls are recognized only while their mount and individual binding exist", () => {
  for (const [page, attrs, proof] of cases) {
    assert.equal(isApprovedMarketingBoundButton(root + page, attrs, behavior, mount), true, attrs);
    assert.equal(isApprovedMarketingBoundButton(root + page, attrs, behavior.replace(proof, ""), mount), false, attrs);
    assert.equal(isApprovedMarketingBoundButton(root + page, attrs, behavior, mount.replace("return bindPage(el)", "")), false, attrs);
  }
  assert.equal(isApprovedMarketingBoundButton(root + "Home.jsx", 'data-chart={"bars"}', behavior, mount), false);
  assert.equal(isApprovedMarketingBoundButton(root + "Home.jsx", 'className={"other"}', behavior, mount), false);
  assert.equal(isApprovedMarketingBoundButton("apps/web/src/other.jsx", 'role={"tab"}', behavior, mount), false);
});
