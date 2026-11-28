import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { locales } from "./config";
import { loadMessages } from "./request";

function accessCatalog(locale: string): Record<string, string> {
  const path = join(__dirname, "../../messages/access", `${locale}.json`);
  return JSON.parse(readFileSync(path, "utf8"));
}

const english = accessCatalog("en");
const variables = (message: string) => message.match(/\{\w+\}/g)?.sort() ?? [];

describe("account access translations", () => {
  it.each(locales)("loads every access message in %s with intact interpolation", async (locale) => {
    const translated = accessCatalog(locale);
    expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort());
    for (const [key, source] of Object.entries(english)) {
      expect(translated[key].trim(), key).not.toBe("");
      expect(variables(translated[key]), key).toEqual(variables(source));
    }
    const messages = await loadMessages(locale);
    expect(messages.auth).toHaveProperty("access", translated);
    expect(messages.auth).toHaveProperty("shell");
  });
});
