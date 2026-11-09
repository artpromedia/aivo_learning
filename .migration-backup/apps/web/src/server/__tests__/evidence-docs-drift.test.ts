/**
 * The committed data dictionary and privacy inventory must be exactly what the
 * generators render — a hand-edited or stale doc fails the build. Regenerate
 * with the generator (see docs headers), never by hand.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderDataDictionary, renderPrivacyInventory } from "@aivo/learning-analytics";

const repoRoot = path.resolve(__dirname, "..", "..", "..", "..", "..");

describe("generated evidence docs are not stale", () => {
  it("data dictionary equals renderDataDictionary()", () => {
    const p = path.join(repoRoot, "docs", "privacy", "learning-analytics-data-dictionary.md");
    expect(fs.readFileSync(p, "utf8")).toBe(`${renderDataDictionary()}\n`);
  });

  it("privacy inventory equals renderPrivacyInventory()", () => {
    const p = path.join(repoRoot, "docs", "privacy", "learning-analytics-privacy-inventory.md");
    expect(fs.readFileSync(p, "utf8")).toBe(`${renderPrivacyInventory()}\n`);
  });
});
