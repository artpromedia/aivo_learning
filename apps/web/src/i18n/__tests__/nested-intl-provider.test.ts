/**
 * Design sweep P1: a missing message never prints its key path in production. The fallback
 * lives on IntlClientProvider (./IntlClientProvider.tsx). A nested NextIntlClientProvider
 * set up anywhere else in a product surface drops it, so the screens under it would print key
 * paths again. Internal design-system pages and test helpers are exempt: they are not served to users.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..");
const ALLOWED = new Set(["i18n/IntlClientProvider.tsx"]);
const EXEMPT_PREFIXES = ["app/design-system/", "test/"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules" || name === "__tests__") continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe("only IntlClientProvider renders a next-intl client provider", () => {
  it("no product file renders NextIntlClientProvider directly", () => {
    const offenders = walk(SRC)
      .map((file) => relative(SRC, file).split("\\").join("/"))
      .filter((rel) => !ALLOWED.has(rel) && !EXEMPT_PREFIXES.some((p) => rel.startsWith(p)))
      .filter((rel) => /<NextIntlClientProvider\b/.test(readFileSync(join(SRC, rel), "utf8")));
    expect(offenders).toEqual([]);
  });
});
