/**
 * BK-F1 boundary: the root entry is client-safe (no Node built-ins, no
 * data), and the server entry resolves to a throwing guard for browser and
 * React Native bundles.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as root from "../index.js";

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));

describe("entry points", () => {
  it("the root entry imports no Node built-ins and no server module", () => {
    const rootFiles = readdirSync(join(pkgDir, "src")).filter((f) => f.endsWith(".ts"));
    for (const file of rootFiles) {
      const source = readFileSync(join(pkgDir, "src", file), "utf8");
      expect(source, file).not.toMatch(/from\s+["']node:/);
      expect(source, file).not.toMatch(/from\s+["']\.\/server/);
    }
    expect(Object.keys(root)).not.toContain("sourceHash");
    expect(Object.keys(root)).not.toContain("createVariantStore");
  });

  it("the server entry maps browser and react-native to the guard, which throws", async () => {
    const server = pkg.exports["./server"];
    expect(server.browser).toBe("./dist/server/client-guard.js");
    expect(server["react-native"]).toBe("./dist/server/client-guard.js");
    expect(Object.keys(server).indexOf("browser")).toBeLessThan(Object.keys(server).indexOf("import"));
    await expect(import("../server/client-guard.js")).rejects.toThrow(/server-only/);
  });

  it("no entry re-exports variant data", () => {
    expect(Object.keys(pkg.exports).sort()).toEqual([".", "./server"]);
  });
});
