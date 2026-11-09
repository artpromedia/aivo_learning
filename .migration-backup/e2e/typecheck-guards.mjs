#!/usr/bin/env node
/**
 * Companion to `npm run typecheck`. tsconfig.json compiles with `module: ESNext`
 * so the two tsx-run ESM launchers (utils/baseline-stack, iep-canonical) may use
 * `import.meta` — but Playwright transpiles everything IT loads to CommonJS
 * (this package has no `"type": "module"`), where `import.meta` is a load-time
 * SyntaxError that surfaces as "No tests found". tsc cannot see that split, so
 * this guard walks the Playwright-executed set and fails, by file, on any
 * `import.meta` there. See fullstack/runtime.ts for the same constraint.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
/** Files Playwright itself loads: specs, configs, global setup, and the helpers they import. */
const PLAYWRIGHT_EXECUTED = ["tests", "utils", "fullstack", "d10-support", "global-setup.ts", "playwright.config.ts"];
/** tsx-run ESM entrypoints, spawned as child processes — never loaded by Playwright. */
const TSX_LAUNCHERS = new Set(["utils/baseline-stack/launcher.ts", "utils/lms-stack/launcher.ts", "utils/ix03-stack/launcher.ts", "fullstack/launcher.ts", "iep-canonical/launcher.ts"]);

function* walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  if (fs.statSync(abs).isFile()) {
    yield rel;
    return;
  }
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const child = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) yield* walk(child);
    else if (/\.(ts|mts|cts|js|mjs)$/.test(entry.name)) yield child;
  }
}

const offenders = [];
const targets = [...PLAYWRIGHT_EXECUTED, ...fs.readdirSync(ROOT).filter((f) => /^playwright\..*\.config\.ts$/.test(f))];
for (const rel of new Set(targets)) {
  for (const file of walk(rel)) {
    if (TSX_LAUNCHERS.has(file)) continue;
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    const lines = src.split("\n");
    lines.forEach((line, i) => {
      if (/\bimport\.meta\b/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) offenders.push(`${file}:${i + 1}`);
    });
  }
}

if (offenders.length > 0) {
  console.error("typecheck-guards: `import.meta` in Playwright-executed files (transpiled to CommonJS at run time):");
  for (const o of offenders) console.error(`  ${o}`);
  process.exit(1);
}
console.log("typecheck-guards: OK — no `import.meta` in Playwright-executed files");
