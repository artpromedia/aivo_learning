// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("includes the adult patterns inside the existing private gallery", () => {
  const page = readFileSync(resolve(__dirname, "../DesignSystemView.tsx"), "utf8");
  expect(page.includes("<AdultPatternsGallery locale={locale}")).toBe(true);
  const entry = readFileSync(resolve(__dirname, "../page.tsx"), "utf8");
  expect(entry).toContain("if (!designSystemVisible()) notFound()");
});
