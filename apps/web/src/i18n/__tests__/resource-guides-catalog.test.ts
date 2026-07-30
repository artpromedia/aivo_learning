/**
 * Parent resource-guide catalog integrity — every locale ships the full,
 * correctly-shaped guide library.
 *
 * The Resources surface stopped being a stub when the ten guides gained
 * written articles (`parent.resources.articles.<key>`). This test pins the
 * contract for all locales:
 *   - the recommended/list arrays stay index-aligned with the stable keys
 *     (routing depends on position — see lib/parent-resource-guides.ts)
 *   - every guide has a complete article: intro, exactly 5 non-empty
 *     sections, and a takeaway
 *   - categories stay within the filter chips the view renders
 *   - the printable checklist survives translation (☐ parity)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_GUIDE_KEYS,
  LIBRARY_GUIDE_KEYS,
  RECOMMENDED_GUIDE_KEYS,
  slugifyGuideTitle,
} from "../../lib/parent-resource-guides";

const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const VALID_CATS = new Set(["learningTips", "iepSupport", "homeStrategies", "communication", "downloads"]);

type Item = { title: string; desc: string; cat: string };
type Article = { intro: string; sections: { heading: string; body: string }[]; takeaway: string };
type ResourcesNs = {
  articleTakeaway: string;
  printGuide: string;
  recommended: Item[];
  list: Item[];
  articles: Record<string, Article>;
};

function loadResources(locale: string): ResourcesNs {
  const file = path.join(__dirname, "..", "..", "..", "messages", `${locale}.json`);
  return JSON.parse(readFileSync(file, "utf8")).parent.resources as ResourcesNs;
}

const en = loadResources("en");

describe.each(LOCALES)("parent.resources catalog (%s)", (locale) => {
  const ns = loadResources(locale);

  it("keeps the catalog arrays index-aligned with the stable guide keys", () => {
    expect(ns.recommended).toHaveLength(RECOMMENDED_GUIDE_KEYS.length);
    expect(ns.list).toHaveLength(LIBRARY_GUIDE_KEYS.length);
    for (const item of [...ns.recommended, ...ns.list]) {
      expect(item.title?.trim()).toBeTruthy();
      expect(item.desc?.trim()).toBeTruthy();
      expect(VALID_CATS.has(item.cat)).toBe(true);
    }
    // Category per position must agree with English — a reordered locale
    // array would silently attach the wrong article to every guide.
    [...ns.recommended, ...ns.list].forEach((item, i) => {
      expect(item.cat).toBe([...en.recommended, ...en.list][i].cat);
    });
  });

  it("ships a complete written article for every guide", () => {
    expect(Object.keys(ns.articles).sort()).toEqual([...ALL_GUIDE_KEYS].sort());
    for (const key of ALL_GUIDE_KEYS) {
      const a = ns.articles[key];
      expect(a.intro?.trim(), `${key}.intro`).toBeTruthy();
      expect(a.takeaway?.trim(), `${key}.takeaway`).toBeTruthy();
      expect(a.sections, `${key}.sections`).toHaveLength(5);
      for (const s of a.sections) {
        expect(s.heading?.trim(), `${key} section heading`).toBeTruthy();
        expect(s.body?.trim(), `${key} section body`).toBeTruthy();
      }
    }
    expect(ns.articleTakeaway?.trim()).toBeTruthy();
    expect(ns.printGuide?.trim()).toBeTruthy();
  });

  it("keeps the printable checklist checkboxes through translation", () => {
    const enBoxes = (en.articles["reading-together-10-minutes-a-day"].sections[4].body.match(/☐/g) ?? []).length;
    const locBoxes = (ns.articles["reading-together-10-minutes-a-day"].sections[4].body.match(/☐/g) ?? []).length;
    expect(enBoxes).toBeGreaterThan(0);
    expect(locBoxes).toBe(enBoxes);
  });
});

it("the stable keys equal the slugified English titles (legacy URL + saved-state compatibility)", () => {
  expect([...en.recommended, ...en.list].map((r) => slugifyGuideTitle(r.title))).toEqual([...ALL_GUIDE_KEYS]);
});
