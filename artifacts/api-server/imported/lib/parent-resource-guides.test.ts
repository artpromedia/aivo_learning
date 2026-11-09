import { describe, expect, it } from "vitest";
import {
  ALL_GUIDE_KEYS,
  LIBRARY_GUIDE_KEYS,
  RECOMMENDED_GUIDE_KEYS,
  resolveGuide,
  slugifyGuideTitle,
  withStableKeys,
} from "./parent-resource-guides";

describe("parent resource guide keys", () => {
  it("keys are unique across recommended + library", () => {
    expect(new Set(ALL_GUIDE_KEYS).size).toBe(ALL_GUIDE_KEYS.length);
    expect(ALL_GUIDE_KEYS.length).toBe(RECOMMENDED_GUIDE_KEYS.length + LIBRARY_GUIDE_KEYS.length);
  });

  it("withStableKeys assigns by position and ignores the localized title", () => {
    // Japanese-style titles slugify to "" — the pre-stable-key behavior
    // produced empty/ambiguous hrefs off-English. Position-keyed items must
    // stay routable regardless of script.
    const items = withStableKeys(
      [{ title: "お子さまのIEPを理解する" }, { title: "感覚に配慮した学習スペース" }],
      RECOMMENDED_GUIDE_KEYS,
    );
    expect(items[0].key).toBe(RECOMMENDED_GUIDE_KEYS[0]);
    expect(items[1].key).toBe(RECOMMENDED_GUIDE_KEYS[1]);
  });

  it("withStableKeys falls back to the slugified title beyond the known list", () => {
    const items = withStableKeys([{ title: "Some Future Guide" }], []);
    expect(items[0].key).toBe("some-future-guide");
  });

  it("resolveGuide matches the stable key first, then the legacy title slug", () => {
    const items = withStableKeys(
      [{ title: "Building reading stamina at home" }, { title: "Understanding your child’s IEP" }],
      RECOMMENDED_GUIDE_KEYS,
    );
    expect(resolveGuide("building-reading-stamina-at-home", items)?.title).toMatch(/stamina/);
    // Legacy locale-derived slug (e.g. an old bookmark of a Spanish title)
    // still resolves through the title fallback.
    const es = withStableKeys([{ title: "Creando resistencia lectora en casa" }], RECOMMENDED_GUIDE_KEYS);
    expect(resolveGuide("creando-resistencia-lectora-en-casa", es)?.key).toBe(RECOMMENDED_GUIDE_KEYS[0]);
    expect(resolveGuide("no-such-guide", items)).toBeUndefined();
  });

  it("stable keys equal the slugified ENGLISH titles (URL/saved-state compatibility)", () => {
    // These are the slugs the old title-derived links and saved_resources
    // rows were built from — the stable keys must never drift from them.
    const enTitles = [
      "Building reading stamina at home",
      "Understanding your child’s IEP",
      "Sensory-friendly study spaces",
      "Talking about feelings",
      "Visual schedules that stick",
      "Phonics games for ages 6–8",
      "Preparing for an IEP meeting",
      "Movement breaks that refocus",
      "Reading together, 10 minutes a day",
      "Celebrating small wins",
    ];
    expect(enTitles.map(slugifyGuideTitle)).toEqual([...ALL_GUIDE_KEYS]);
  });
});
