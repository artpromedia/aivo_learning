#!/usr/bin/env node
/**
 * Checked-in runner for the AG1 / EX7 Playwright 3-minute MP4 BFF seek test.
 * Resolves `@playwright/test` from `e2e/node_modules` (or workspace `node_modules`)
 * and locates Chromium/Chrome automatically — no manual NODE_PATH required.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "..");
const repoRoot = path.resolve(webDir, "..", "..");

const candidateNodeModules = [
  path.join(repoRoot, "e2e", "node_modules"),
  path.join(webDir, "node_modules"),
  path.join(repoRoot, "node_modules"),
];

const playwrightDir = candidateNodeModules.find((dir) =>
  existsSync(path.join(dir, "@playwright", "test", "cli.js")),
);
if (!playwrightDir) {
  console.error(
    "[test:e2e:explainer-seek] Could not find @playwright/test in e2e/node_modules or workspace node_modules. Run `npm install --no-package-lock` in e2e/ first.",
  );
  process.exit(1);
}

const playwrightCli = path.join(playwrightDir, "@playwright", "test", "cli.js");
const configPath = path.join(webDir, "playwright.explainer.config.ts");

const chromeCandidates = [
  process.env.PLAYWRIGHT_CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const detectedChrome = chromeCandidates.find((p) => existsSync(p));

const existingNodePath = process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [];
const nodePath = [...new Set([playwrightDir, ...existingNodePath])].join(path.delimiter);

const extraArgs = process.argv.slice(2);
const result = spawnSync(process.execPath, [playwrightCli, "test", "--config", configPath, ...extraArgs], {
  cwd: webDir,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_PATH: nodePath,
    ...(detectedChrome ? { PLAYWRIGHT_CHROME_PATH: detectedChrome } : {}),
  },
});

process.exit(result.status ?? 1);
