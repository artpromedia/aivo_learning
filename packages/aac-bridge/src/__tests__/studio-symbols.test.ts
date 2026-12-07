import { expect, it } from "vitest";
import { coreVocabularyServable } from "../vocabulary/coreWords.js";
import { studioCommunicationSymbols } from "../vocabulary/studioSymbols.js";

it("preserves unsigned safety glosses and composition choices on the Spanish core fallback", () => {
  const symbols = studioCommunicationSymbols([], [], "es-US", {
    unreviewedLocalesEnabled: ["es"],
    grid: "large",
  });
  expect(symbols.find(({ id }) => id === "all_done")).toMatchObject({
    label: "terminé",
    safetyGloss: "all done",
  });
  expect(symbols.find(({ id }) => id === "little")).toMatchObject({
    label: "pequeño",
    compositionLabels: ["pequeño", "pequeña"],
  });
});

it("retains the standard grid and locale review gate by default", () => {
  const symbols = studioCommunicationSymbols([], [], "es-US");
  expect(symbols.some(({ id }) => id === "little")).toBe(false);
  expect(symbols.find(({ id }) => id === "all_done")?.label).toBe(
    coreVocabularyServable("es") ? "terminé" : "all done",
  );
});
