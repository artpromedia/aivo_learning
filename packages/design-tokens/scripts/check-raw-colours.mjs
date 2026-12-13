/**
 * Check whole files, so copying a second palette into an adopted component
 * fails even when it predates the comparison commit. Add new migrations to
 * the list. The lead can also pass additional repository-relative paths.
 */
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const adopted = [
  "apps/web/src/app/globals.css",
  "apps/platform-admin/src/app/control-plane.css",
  "apps/platform-admin/src/app/globals.css",
  "apps/platform-admin/src/app/layout.tsx",
  "apps/mobile/src/theme.ts",
  "apps/mobile/src/__tests__/components/workspace-theme.test.tsx",
];

export function check(files, root = fileURLToPath(new URL("../../../", import.meta.url))) {
  const issues = [];
  for (const file of new Set(files)) {
    const path = resolve(root, file);
    const name = relative(root, path).split(sep).join("/");
    if (name.startsWith("../")) throw new Error("Expected a repository path");
    if (name.startsWith("packages/design-tokens/") || !/\.(?:[cm]?[jt]sx?|s?css)$/.test(name)) continue;
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const match of line.matchAll(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi)) {
        issues.push(`${name}:${index + 1}:${match.index + 1} ${match[0]} — use a design token`);
      }
    }
  }
  return issues;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const files = new Set([...adopted, ...process.argv.slice(2)]);
  const issues = check(files);
  if (issues.length) {
    console.error(issues.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`OK: ${files.size} paths checked for raw colours`);
  }
}
