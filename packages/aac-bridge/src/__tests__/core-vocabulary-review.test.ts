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

  it("an enabled Spanish board keeps the English word beside unsigned safety words", () => {
    const es = resolveCoreVocabulary("es-US", { unreviewedLocalesEnabled: ["es"] });
    expect(es.locale).toBe("es");
    expect(es.words.find((w) => w.symbolKey === "hurt")?.label).toBe("me duele / hurt");
    expect(es.words.find((w) => w.symbolKey === "want")?.label).toBe("quiero");
  });

  it("English labels are never mixed into an English board", () => {
    const en = resolveCoreVocabulary("en");
    expect(en.words.find((w) => w.symbolKey === "hurt")?.label).toBe("hurt");
  });
});
