import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUTH_CLIENT_NAMESPACES, AUTH_PATH_PREFIXES } from "../client-namespaces";

const appRoot = path.join(process.cwd(), "src", "app", "(auth)");
const authRoot = path.join(process.cwd(), "src", "components", "auth");
const sharedRoots = [
  path.join(process.cwd(), "src", "components", "i18n"),
  path.join(process.cwd(), "src", "components", "brand"),
  path.join(process.cwd(), "src", "components", "primitives"),
  path.join(process.cwd(), "src", "hooks"),
];
const requiredSharedFiles = [
  path.join(process.cwd(), "src", "components", "marketing", "ConsentBanner.tsx"),
  path.join(process.cwd(), "src", "components", "brand", "AivoLogo.tsx"),
  path.join(process.cwd(), "src", "components", "primitives", "Toast.tsx"),
];

function routePrefixes(dir: string): string[] {
  const result = new Set<string>();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith("(") && entry.name !== "__tests__") {
      result.add(`/${entry.name}`);
    }
  }
  return [...result].sort();
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(full);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe("auth client message payload", () => {
  it("covers every top-level auth route segment", () => {
    expect([...AUTH_PATH_PREFIXES].sort()).toEqual(routePrefixes(appRoot));
  });

  it("allows every static namespace used by auth client components", () => {
    const allowed = new Set<string>(AUTH_CLIENT_NAMESPACES);
    const sharedFiles = sharedRoots.flatMap(sourceFiles);
    const shared = new Set([...sharedFiles, ...requiredSharedFiles]);
    const files = [...sourceFiles(authRoot), ...sourceFiles(appRoot), ...shared];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      if (!shared.has(file) && !/^\s*["']use client["']\s*;?/m.test(source)) continue;
      for (const match of source.matchAll(/useTranslations(?:<[^>]+>)?\(\s*["']([^"']+)["']/g)) {
        expect(allowed.has(match[1].split(".")[0]), `${path.relative(process.cwd(), file)} uses ${match[1]}`).toBe(true);
      }
    }
  });
});
