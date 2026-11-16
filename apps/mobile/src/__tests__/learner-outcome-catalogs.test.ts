import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function leaves(value: unknown, prefix = ""): Record<string, string> {
  if (typeof value === "string") return { [prefix]: value };
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => Object.entries(leaves(child, prefix ? `${prefix}.${key}` : key))));
}
for (const locale of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
  test(`${locale} mobile catalogs include every shared learner outcome and adult evidence key`, () => {
    const web = JSON.parse(readFileSync(new URL(`../../../web/messages/${locale}.json`, import.meta.url), "utf8"));
    const mobile = JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));
    for (const namespace of ["learnerOutcome", "adultEvidence"]) {
      assert.deepEqual(leaves(mobile[namespace]), leaves(web[namespace]));
      for (const value of Object.values(leaves(mobile[namespace]))) assert.ok(value.trim());
    }
  });
}
