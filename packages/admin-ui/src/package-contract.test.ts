import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Holds @aivo/admin-ui to the rules in src/index.ts and to BRIEF section 4
 * rule 5 (no new runtime dependency without the owner's approval in
 * DECISIONS). It reads the package's own manifest and sources; nothing here is
 * about how a part looks.
 */
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(packageRoot, "src");
const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8")) as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: Record<string, string>;
};

const SOURCE_FILE = /\.(ts|tsx|css)$/;
const TEST_FILE = /\.test\.tsx?$/;

function listSources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSources(full);
    return SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name) ? [full] : [];
  });
}

/** Every module specifier a TypeScript source names: import, export-from, dynamic import, require. */
function specifiersIn(source: string): string[] {
  const found: string[] = [];
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[^'"()]*?\sfrom\s+)?["']([^"']+)["']/g,
    /\bexport\s+(?:type\s+)?[^'"]*?\sfrom\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.push(match[1]);
  }
  return found;
}

/** The package a bare specifier belongs to: `@scope/name/sub` → `@scope/name`, `name/sub` → `name`. */
function packageOf(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

const runtimeDependencies = Object.keys(manifest.dependencies ?? {});
const peerDependencies = Object.keys(manifest.peerDependencies ?? {});

describe("@aivo/admin-ui package contract (D14)", () => {
  it("has no third-party runtime dependency: every one is an Aivo workspace package", () => {
    expect(runtimeDependencies).toContain("@aivo/admin-contracts");
    for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
      expect(name.startsWith("@aivo/"), `${name} is not an Aivo workspace package`).toBe(true);
      expect(range, `${name} must be a workspace link`).toBe("workspace:*");
    }
  });

  it("asks its host for React only", () => {
    expect(peerDependencies.filter((name) => name !== "react" && name !== "react-dom")).toEqual([]);
    expect(peerDependencies).toContain("react");
  });

  it("is consumed from source through one entry point", () => {
    expect(manifest.exports).toEqual({ ".": "./src/index.ts" });
    expect(fs.existsSync(path.join(sourceRoot, "index.ts"))).toBe(true);
  });

  it("imports only itself, React and its declared dependencies", () => {
    const allowedPackages = new Set(["react", "react-dom", ...runtimeDependencies]);
    const problems: string[] = [];
    for (const file of listSources(sourceRoot)) {
      if (file.endsWith(".css")) continue;
      const relative = path.relative(packageRoot, file);
      for (const specifier of specifiersIn(fs.readFileSync(file, "utf8"))) {
        if (specifier.startsWith(".")) {
          const target = path.resolve(path.dirname(file), specifier);
          if (!target.startsWith(sourceRoot + path.sep) && target !== sourceRoot) {
            problems.push(`${relative}: "${specifier}" leaves the package`);
          }
          continue;
        }
        if (specifier.startsWith("@/") || specifier.startsWith("~/")) {
          problems.push(`${relative}: "${specifier}" is an app alias; take what you need as a prop`);
          continue;
        }
        if (!allowedPackages.has(packageOf(specifier))) {
          problems.push(`${relative}: "${specifier}" is not React or a declared dependency`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("the import scan sees each way a module can be named", () => {
    const sample = [
      'import { a } from "react";',
      'import type { B } from "@aivo/admin-contracts/org";',
      'import "./Card.css";',
      'export { c } from "./c";',
      'export * from "next/link";',
      'const d = await import("next-intl");',
      'const e = require("recharts");',
      'import f, { g } from "@/components/x";',
    ].join("\n");
    expect(specifiersIn(sample).sort()).toEqual(
      [
        "react",
        "@aivo/admin-contracts/org",
        "./Card.css",
        "./c",
        "next/link",
        "next-intl",
        "recharts",
        "@/components/x",
      ].sort(),
    );
    expect(packageOf("@aivo/admin-contracts/org")).toBe("@aivo/admin-contracts");
    expect(packageOf("next/link")).toBe("next");
    expect(packageOf("react")).toBe("react");
  });

  it("loads nothing from the network in its CSS", () => {
    const problems: string[] = [];
    for (const file of listSources(sourceRoot)) {
      if (!file.endsWith(".css")) continue;
      const css = fs.readFileSync(file, "utf8");
      if (/@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i.test(css) || /url\(\s*["']?(?:https?:)?\/\//i.test(css)) {
        problems.push(path.relative(packageRoot, file));
      }
    }
    expect(problems).toEqual([]);
  });
});
