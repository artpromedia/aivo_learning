import { describe, expect, it } from "vitest";
import {
  CORE_VOCABULARY_AGENT_REVIEW,
  CORE_VOCABULARY_REVIEW,
  coreVocabularyFindings,
  coreVocabularyServable,
  resolveCoreVocabulary,
} from "../index.js";

describe("core vocabulary review (D13 as amended)", () => {
  it("both shipped sets pass the automated checks", () => {
    expect(coreVocabularyFindings("en")).toEqual([]);
    expect(coreVocabularyFindings("es")).toEqual([]);
  });

  it("a set with no separate agent review is not served without an explicit enable", () => {
    expect(CORE_VOCABULARY_REVIEW.es).not.toBe("reviewed");
    if (!CORE_VOCABULARY_AGENT_REVIEW.es) {
      expect(coreVocabularyServable("es")).toBe(false);
      expect(resolveCoreVocabulary("es").locale).toBe("en");
    }
  });

  it("an enabled Spanish board provides English gloss metadata for every unsigned safety word", () => {
    const es = resolveCoreVocabulary("es-US", { unreviewedLocalesEnabled: ["es"], grid: "large" });
    const words = Object.fromEntries(es.words.map((word) => [word.symbolKey, word]));
    expect(es.locale).toBe("es");
    expect(words.hurt).toMatchObject({ label: "me duele", safetyGloss: "hurt" });
    expect(words.all_done).toMatchObject({ label: "terminé", safetyGloss: "all done" });
    expect(words.want?.label).toBe("quiero");
    expect(words.want?.safetyGloss).toBeUndefined();
    expect(words.stop?.label).toBe("¡Para!");
    expect(words.it?.label).toBe("eso");
    expect(words.that?.label).toBe("eso");
    expect(words.sick).toMatchObject({ label: "me siento mal", safetyGloss: "sick" });
    expect(words.too_loud?.label).toBe("demasiado ruido");
    expect(words.little?.compositionLabels).toEqual(["pequeño", "pequeña"]);
  });

  it("English labels are never mixed into an English board", () => {
    const en = resolveCoreVocabulary("en");
    expect(en.words.find((w) => w.symbolKey === "hurt")?.label).toBe("hurt");
  });
});
