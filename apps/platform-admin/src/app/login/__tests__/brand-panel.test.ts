import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("keeps the retired sign-in panel out of the control plane", () => {
  expect(existsSync(resolve(__dirname, "../AuthBrandPanel.tsx"))).toBe(false);
});
