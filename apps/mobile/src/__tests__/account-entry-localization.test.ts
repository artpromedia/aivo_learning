import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SUPPORTED_LOCALES, type SupportedLocale } from "../../../../packages/i18n-contract/src/index.ts";
import { formatMessage } from "../i18n-format.ts";

const catalogs = JSON.parse(readFileSync(new URL("../messages/account-entry/catalog.json", import.meta.url), "utf8")) as Record<SupportedLocale, Record<string, string>>;
const argumentsIn = (text: string) => [...text.matchAll(/\{(\w+)(?=\s*[,}])/g)].map(match => match[1]).sort();

test("every supported locale owns all native account-entry messages and renders their arguments", () => {
  assert.deepEqual(Object.keys(catalogs).sort(), [...SUPPORTED_LOCALES].sort());
  const keys = Object.keys(catalogs.en).sort();
  for (const locale of SUPPORTED_LOCALES) {
    const catalog = catalogs[locale];
    assert.deepEqual(Object.keys(catalog).sort(), keys, locale);
    for (const key of keys) {
      const source = catalog[key];
      assert.ok(source.trim(), locale + "." + key);
      const args = argumentsIn(catalogs.en[key]);
      assert.deepEqual(argumentsIn(source), args, locale + "." + key);
      const values = Object.fromEntries(args.map(arg => [arg, arg === "minutes" ? 7 : "sample_" + arg]));
      const rendered = formatMessage(source, locale, values);
      assert.doesNotMatch(rendered, /[{}]/);
      for (const value of Object.values(values)) {
        const expected = typeof value === "number" ? new Intl.NumberFormat(locale).format(value) : value;
        assert.ok(rendered.includes(expected), locale + "." + key);
      }
    }
    if (locale !== "en") assert.notEqual(catalog.neutralCode, catalogs.en.neutralCode);
  }
});
