// The approved pages bind their controls after mounting, rather than through
// JSX onClick props. Keep this contract narrow and fail closed if the mount or
// the corresponding selector/listener changes.
const ROOT = "apps/web/src/components/marketing/approved-family/pages/";
const PAGES = new Set(["Home.jsx", "HowItWorks.jsx", "FamilyExperiences.jsx", "Pricing.jsx", "Educators.jsx"]);

const bindings = [
  {
    pages: PAGES,
    attr: /\bclassName=\{"navbutton"\}/,
    source: ['root.querySelector(".navbutton")', 'listen(menu, "click",'],
  },
  {
    pages: new Set(["Home.jsx"]),
    attr: /\brole=\{"tab"\}/,
    source: [`root.querySelectorAll('[role="tab"]')`, 'listen(tab, "click",'],
  },
  {
    pages: new Set(["FamilyExperiences.jsx"]),
    attr: /\bdata-pilot-view=/,
    source: ['browser.querySelectorAll("[data-pilot-view]")', 'listen(button, "click", () => showView(button.dataset.pilotView))'],
  },
  {
    pages: new Set(["FamilyExperiences.jsx"]),
    attr: /\bdata-chart=/,
    source: ['panel.querySelectorAll("[data-chart]")', 'buttons.forEach((button) =>\n        listen(button, "click", () => {', 'plot.hidden = plot.dataset.plot !== button.dataset.chart'],
  },
  {
    pages: new Set(["HowItWorks.jsx"]),
    attr: /\bdata-delta=/,
    source: ['root.querySelectorAll("[data-model]")', 'listen(card, "click",', 'event.target.closest("[data-delta]")'],
  },
  {
    pages: new Set(["HowItWorks.jsx"]),
    attr: /\bid=\{"show-twelfths"\}/,
    source: ['document.getElementById("show-twelfths")', 'listen(showTwelfths, "click",'],
  },
  {
    pages: new Set(["HowItWorks.jsx"]),
    attr: /\bdata-answer=/,
    source: ['root.querySelectorAll("[data-answer]")', 'listen(choice, "click",'],
  },
];

export function isApprovedMarketingBoundButton(file, attrs, behavior, mount) {
  if (!file.startsWith(ROOT)) return false;
  const page = file.slice(ROOT.length);
  if (!PAGES.has(page)) return false;
  if (!mount.includes('import { bindPage } from "./behaviors"') ||
      !mount.includes("return bindPage(el)") ||
      !mount.includes("ref={root}")) return false;
  return bindings.some((binding) =>
    binding.pages.has(page) && binding.attr.test(attrs) &&
    binding.source.every((part) => behavior.includes(part)),
  );
}
