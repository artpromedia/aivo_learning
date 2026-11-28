import { describe, expect, it } from "vitest";
import { ELA_PRODUCTION_ITEMS } from "../seed-ela.js";
import { classifyReadingLoad } from "../reading-load.js";

describe("item-bank reading load tagging (LJ WS2)", () => {
  it("tags every ELA reading item variant as light or heavy reading", () => {
    expect(ELA_PRODUCTION_ITEMS.length).toBeGreaterThan(0);
    let lightCount = 0;
    let heavyCount = 0;
    for (const item of ELA_PRODUCTION_ITEMS) {
      for (const variant of item.variants) {
        expect(variant.readingLoad === "light" || variant.readingLoad === "heavy").toBe(true);
        expect(variant.body.readingLoad).toBe(variant.readingLoad);
        if (variant.readingLoad === "light") lightCount += 1;
        else heavyCount += 1;
      }
    }
    expect(lightCount).toBeGreaterThan(0);
    expect(heavyCount).toBeGreaterThan(0);
  });

  it("classifies short decoding prompts as light and multi-sentence passages as heavy", () => {
    expect(classifyReadingLoad({ stem: "Which letter makes the /m/ sound?" })).toBe("light");
    expect(
      classifyReadingLoad({
        stem: "Read the excerpt carefully. The bridge had stood for a hundred years above the narrow river. Every spring the water rose higher than the town expected. What caused the engineers to reinforce the piers?",
      }),
    ).toBe("heavy");
  });
});
