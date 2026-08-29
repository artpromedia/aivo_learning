import { describe, it, expect } from "vitest";
import { publicLocaleOptions } from "@aivo/i18n-contract";
import { fold, filterOptions } from "./fold.js";

describe("diacritic-insensitive search fold", () => {
  it("matches without diacritics", () => {
    expect(fold("Español")).toBe("espanol");
    expect(fold("Français")).toBe("francais");
    expect(fold("Português")).toBe("portugues");
  });

  it("strips Arabic tashkeel so vocalized queries still match", () => {
    expect(fold("العَرَبِيَّة")).toBe(fold("العربية"));
  });
});

describe("filterOptions", () => {
  const options = publicLocaleOptions("en");

  it("returns everything for an empty query", () => {
    expect(filterOptions(options, "")).toHaveLength(options.length);
  });

  it("finds Español from 'espanol' (native name, folded)", () => {
    expect(filterOptions(options, "espanol").map((o) => o.tag)).toContain("es");
  });

  it("finds German from the reader-language display name", () => {
    expect(filterOptions(options, "german").map((o) => o.tag)).toContain("de");
  });

  it("finds a locale by its BCP-47 tag", () => {
    expect(filterOptions(options, "zh").map((o) => o.tag)).toContain("zh");
  });

  it("finds Arabic by its endonym", () => {
    expect(filterOptions(options, "العربية").map((o) => o.tag)).toContain("ar");
  });
});
