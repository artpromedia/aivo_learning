import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MARKETING_CLIENT_NAMESPACES, MARKETING_PATH_PREFIXES } from "../client-namespaces";

const appRoot = path.join(process.cwd(), "src", "app", "(marketing)");
const approvedAppRoot = path.join(process.cwd(), "src", "app", "(approved-marketing)");
const clientRoot = path.join(process.cwd(), "src", "components", "marketing");
const sharedClientFiles = [
  path.join(process.cwd(), "src", "components", "i18n", "LanguageSwitcher.tsx"),
  path.join(process.cwd(), "src", "components", "brand", "AivoLogo.tsx"),
  path.join(process.cwd(), "src", "hooks", "useLocalePreferences.tsx"),
  path.join(process.cwd(), "src", "components", "primitives", "Toast.tsx"),
];

function routePrefixes(dirs: string[]): string[] {
  const result = new Set<string>(["/"]);
  const visit = (root: string, groupOnly = false) => {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "__tests__" || entry.name.startsWith("@")) continue;
      if (entry.name.startsWith("(")) {
        visit(path.join(root, entry.name), true);
        continue;
      }
      result.add(groupOnly ? `/${entry.name}` : `/${entry.name}`);
    }
  };
  dirs.forEach((dir) => visit(dir));
  return [...result].sort();
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(full);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe("marketing client message payload", () => {
  it("covers every top-level marketing route segment and the exact root", () => {
    expect([...MARKETING_PATH_PREFIXES].sort()).toEqual(routePrefixes([appRoot, approvedAppRoot]));
  });

  it("allows every static namespace used by marketing client components", () => {
    const allowed = new Set<string>(MARKETING_CLIENT_NAMESPACES);
    const files = [...sourceFiles(clientRoot), ...sourceFiles(appRoot), ...sourceFiles(approvedAppRoot), ...sharedClientFiles];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      if (!sharedClientFiles.includes(file) && !/^\s*["']use client["']\s*;?/m.test(source)) continue;
      for (const match of source.matchAll(/useTranslations(?:<[^>]+>)?\(\s*["']([^"']+)["']/g)) {
        expect(allowed.has(match[1].split(".")[0]), `${path.relative(process.cwd(), file)} uses ${match[1]}`).toBe(true);
      }
    }
  });
});
