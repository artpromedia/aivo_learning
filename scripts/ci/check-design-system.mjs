#!/usr/bin/env node
/**
 * Design-system CI gates.
 *
 * Three regressions this repository has already lived through, each now a
 * build failure rather than a slow drift:
 *
 *   1. A colour hand-written into apps/web/src/app/globals.css or
 *      apps/mobile/src/theme.ts. Both files must read @aivo/design-tokens;
 *      the moment a hex appears in either, web and native have begun to
 *      diverge again (web --canvas-cool #F4F1FA vs mobile bg #F8F7FD was the
 *      last round of that).
 *   2. A static persona identity — ROLE_AVATAR and friends — rendering the
 *      design's sample cast ("SH", "MA", "GL", "DR") to every signed-in user.
 *   3. A raw identifier used as a human label (`learnerId.slice(0, 8)…`).
 *      An id is not a name.
 *
 * Run: node scripts/ci/check-design-system.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const failures = [];

const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

function walk(dir, extensions, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, extensions, out);
    else if (extensions.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

// ── 1. no hand-written colour in the token consumers ────────────────────────
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
for (const file of [
  "apps/web/src/app/globals.css",
  "apps/mobile/src/theme.ts",
  // The control plane joined the token source in packet A1: its Tailwind theme
  // is compiled from the `admin` namespace, so a hex here means the two admin
  // contexts have started to diverge again.
  "apps/platform-admin/tailwind.config.ts",
  "apps/platform-admin/src/app/globals.css",
]) {
  const source = read(file);
  // Mask comments: prose may legitimately quote a value while explaining why
  // it no longer lives here.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const found = code.match(HEX) ?? [];
  if (found.length > 0) {
    failures.push(
      `${file} declares ${found.length} colour literal(s) (${[...new Set(found)].slice(0, 5).join(", ")}). ` +
        `Add them to packages/design-tokens/tokens.json and rebuild instead.`,
    );
  }
}

// ── 2. generated tokens match their source ──────────────────────────────────
try {
  execFileSync(process.execPath, [path.join(root, "packages/design-tokens/scripts/build-tokens.mjs"), "--check"], {
    stdio: "pipe",
  });
} catch {
  failures.push(
    "packages/design-tokens generated output is stale — run `pnpm --filter @aivo/design-tokens build` and commit the result.",
  );
}

// ── 3. no static persona identity ───────────────────────────────────────────
const identityFiles = [
  ...walk(path.join(root, "apps/web/src"), [".ts", ".tsx"]),
  ...walk(path.join(root, "apps/mobile/src"), [".ts", ".tsx"]),
];
const PERSONA = /\bROLE_AVATAR\b(?!_BG)/;
for (const file of identityFiles) {
  const source = fs.readFileSync(file, "utf8");
  if (PERSONA.test(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, ""))) {
    failures.push(
      `${path.relative(root, file)} references ROLE_AVATAR. Shell identity comes from the authenticated user ` +
        `(see @aivo/identity-display and apps/mobile/src/identity.ts).`,
    );
  }
}

// ── 4. no identifier rendered as a person's name ────────────────────────────
const RAW_ID_LABEL = /\b(userId|learnerId|grantedBy|clientId|parentId)\.slice\(\s*0\s*,\s*\d+\s*\)/;
for (const file of identityFiles.filter((f) => f.endsWith(".tsx"))) {
  const source = fs.readFileSync(file, "utf8");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, "");
  if (RAW_ID_LABEL.test(code)) {
    failures.push(
      `${path.relative(root, file)} truncates an identifier for display. Resolve the real name ` +
        `(nameFor / useLearnerNames / listTeamMembers) and fall back to a localized "name unavailable".`,
    );
  }
}

// ── 5. navigation labels never fall below the type-scale floor ──────────────
const navChrome = read("apps/mobile/src/components/navchrome.tsx");
const smallFont = [...navChrome.matchAll(/fontSize:\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
const tooSmall = smallFont.filter((size) => size < 11);
if (tooSmall.length > 0) {
  failures.push(
    `apps/mobile/src/components/navchrome.tsx sets fontSize ${tooSmall.join(", ")} — navigation labels are never ` +
      `smaller than 11sp (the 9px rail labels were unreadable).`,
  );
}

if (failures.length > 0) {
  console.error("✗ design-system checks failed:\n");
  for (const failure of failures) console.error(`  · ${failure}\n`);
  process.exit(1);
}
console.log("✓ design-system checks passed (tokens single-sourced, identity authenticated, no id-as-name labels)");
