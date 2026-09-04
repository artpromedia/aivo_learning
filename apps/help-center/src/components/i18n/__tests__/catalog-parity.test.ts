/**
 * Every language.* and admin.* key (plus the new help chrome keys) exists, is non-empty,
 * and keeps identical ICU placeholders in ALL supported-locale catalogs. The locale list is
 * derived from the contract registry — never written out here.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";

const MESSAGES_DIR = join(__dirname, "../../../../messages");

type Tree = Record<string, unknown>;

function load(locale: string): Tree {
  return JSON.parse(readFileSync(join(MESSAGES_DIR, `${locale}.json`), "utf8"));
}

function flatten(node: unknown, prefix: string, out: Map<string, string>): Map<string, string> {
  if (typeof node === "string") out.set(prefix, node);
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Tree)) {
      flatten(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

/** Simple + typed ICU argument names ({query}, {count, plural, …}); branch text is skipped. */
function icuArgs(value: string): string[] {
  return [...value.matchAll(/\{([a-zA-Z0-9_]+)\s*[,}]/g)].map((m) => m[1]).sort();
}

const source = load(DEFAULT_LOCALE);
const sourceFlat = flatten(source, "", new Map());
const trackedKeys = [...sourceFlat.keys()].filter(
  (k) =>
    k.startsWith("language.") ||
    k.startsWith("admin.") ||
    ["help.nav.openMenu", "help.nav.closeMenu", "help.nav.menu", "help.nav.mobileNavAria", "help.common.breadcrumb"].includes(k),
);

describe("catalog parity for the language-switching + admin surface", () => {
  it("the en source actually defines the tracked namespaces", () => {
    expect(trackedKeys.some((k) => k.startsWith("language.switcher."))).toBe(true);
    expect(trackedKeys.some((k) => k.startsWith("language.status."))).toBe(true);
    expect(trackedKeys.some((k) => k.startsWith("admin."))).toBe(true);
  });

  for (const locale of SUPPORTED_LOCALES) {
    it(`${locale}: every tracked key exists, is non-empty, and matches en's ICU placeholders`, () => {
      const flat = flatten(load(locale), "", new Map());
      const missing = trackedKeys.filter((k) => !flat.has(k));
      expect(missing, `missing keys in ${locale}`).toEqual([]);
      const empty = trackedKeys.filter((k) => (flat.get(k) ?? "").trim() === "");
      expect(empty, `empty values in ${locale}`).toEqual([]);
      for (const key of trackedKeys) {
        expect(icuArgs(flat.get(key)!), `${locale} ${key} placeholder mismatch`).toEqual(
          icuArgs(sourceFlat.get(key)!),
        );
      }
    });
  }

  it("non-English catalogs do not carry extra tracked keys en lacks", () => {
    for (const locale of SUPPORTED_LOCALES) {
      if (locale === DEFAULT_LOCALE) continue;
      const flat = flatten(load(locale), "", new Map());
      const extras = [...flat.keys()].filter(
        (k) => (k.startsWith("language.") || k.startsWith("admin.")) && !sourceFlat.has(k),
      );
      expect(extras, `extra keys in ${locale}`).toEqual([]);
    }
  });
});
