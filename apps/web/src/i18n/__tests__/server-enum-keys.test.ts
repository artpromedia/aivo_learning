import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { extractIcuTokens } from "../../../scripts/i18n/icu";
import { messageKeyFor, REGISTERED_DYNAMIC_PREFIXES, SERVER_ENUM_KEY_SETS } from "../server-enum-keys";
import { scanDynamicKeys, unregisteredDynamicKeys } from "../dynamic-key-scan";

/**
 * Design sweep P1: production printed `learningExperience.projects.
 * responseModes.writing` because the server sent values the catalog had no
 * message for. Every registered server value set must resolve, in every
 * locale's OWN catalog (not the English-merged one), with the same ICU
 * arguments as English.
 */
const webRoot = process.cwd();
const repoRoot = path.resolve(webRoot, "..", "..");
const readCatalog = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(webRoot, "messages", `${locale}.json`), "utf8")) as Record<string, unknown>;

function lookup(catalog: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>(
    (node, part) => (node && typeof node === "object" && !Array.isArray(node) ? (node as Record<string, unknown>)[part] : undefined),
    catalog,
  );
}

const tokens = (message: string) => [...extractIcuTokens(message)].sort();

describe("server value sets have a message in every locale", () => {
  const english = readCatalog("en");
  for (const locale of SUPPORTED_LOCALES) {
    const catalog = readCatalog(locale);
    for (const set of SERVER_ENUM_KEY_SETS.filter((entry) => entry.platforms.includes("web"))) {
      it(`${locale}: ${set.prefix}`, () => {
        const missing = set.values
          .map((value) => messageKeyFor(set, value))
          .filter((key) => {
            const message = lookup(catalog, key);
            return typeof message !== "string" || message.trim() === "";
          });
        expect(missing, `keys with no ${locale} message`).toEqual([]);
        const argumentDrift = set.values
          .map((value) => messageKeyFor(set, value))
          .filter((key) => JSON.stringify(tokens(lookup(catalog, key) as string)) !== JSON.stringify(tokens(lookup(english, key) as string)));
        expect(argumentDrift, `keys whose ${locale} ICU arguments differ from English`).toEqual([]);
      });
    }
  }
});

describe("dynamic message keys on learner screens are registered, guarded or explained", () => {
  const baselinePath = path.join(webRoot, "src/i18n/__tests__/dynamic-message-keys.baseline.json");
  const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as Record<string, number>;
  const current = unregisteredDynamicKeys(scanDynamicKeys(repoRoot), REGISTERED_DYNAMIC_PREFIXES);

  it("adds no new unregistered dynamic key", () => {
    const added = Object.entries(current)
      .filter(([id, count]) => count > (baseline[id] ?? 0))
      .map(([id, count]) => `${id} (${count}, recorded ${baseline[id] ?? 0})`);
    expect(
      added,
      "Register the value set in src/i18n/server-enum-keys.ts, guard the call with t.has(), " +
        "or write `i18n-dynamic: <reason>` on the line above",
    ).toEqual([]);
  });

  it("keeps the baseline exact, so it can only shrink", () => {
    const stale = Object.entries(baseline)
      .filter(([id, count]) => (current[id] ?? 0) < count)
      .map(([id, count]) => `${id} (recorded ${count}, now ${current[id] ?? 0})`);
    expect(stale, "lower these entries in dynamic-message-keys.baseline.json").toEqual([]);
  });

  it("sees the registered prefixes the screens use", () => {
    const prefixes = new Set(scanDynamicKeys(repoRoot).map((use) => use.prefix));
    expect(prefixes.has("learningExperience.projects.photoStates")).toBe(true);
    expect(prefixes.has("learningExperience.coLearning.option")).toBe(true);
  });
});
