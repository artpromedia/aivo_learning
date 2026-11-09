import { readFileSync } from "node:fs";
import { createTranslator, type AbstractIntlMessages } from "next-intl";
import { describe, expect, it } from "vitest";

const locales = ["en", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh", "ar"];
function catalog(locale: string, mobile = false) {
  const directory = mobile ? "../../../../../../../mobile/src/messages/" : "../../../../../../messages/";
  return JSON.parse(readFileSync(new URL(directory + locale + ".json", import.meta.url), "utf8")).domain.wholeLearner;
}
function leaves(object: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.fromEntries(Object.entries(object).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value]] : Object.entries(leaves(value as Record<string, unknown>, prefix + key + "."))));
}
const english = leaves(catalog("en"));
const argumentsIn = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

describe("P8 translations", () => {
  it.each(locales)("%s has complete matching web/mobile keys and valid ICU arguments", locale => {
    const messages = catalog(locale);
    const translated = leaves(messages);
    expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort());
    expect(catalog(locale, true)).toEqual(messages);
    const errors: unknown[] = [];
    const t = createTranslator({ locale, messages: messages as AbstractIntlMessages, onError: error => errors.push(error) });
    for (const [key, value] of Object.entries(translated)) {
      expect(argumentsIn(value), key).toEqual(argumentsIn(english[key]!));
      expect(value.trim(), key).not.toBe("");
      if (locale !== "en") expect(value, key).not.toBe(english[key]);
      expect(t(key, Object.fromEntries(argumentsIn(value).map(name => [name!, 2])))).toBe(value.replace(/\{\w+\}/g, "2"));
    }
    expect(errors).toEqual([]);
  });
});
