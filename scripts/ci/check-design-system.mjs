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

const webSourceFiles = walk(path.join(root, "apps/web/src"), [".ts", ".tsx"]).filter((file) => {
  const relative = path.relative(path.join(root, "apps/web/src"), file);
  return (
    !/(^|\/)(?:__tests__|tests?)(?:\/|$)/.test(relative) &&
    !/\.(?:test|spec)\.(?:ts|tsx)$/.test(relative)
  );
});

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

// ── 6. web uses the shared type and radius scales ───────────────────────────
const ARBITRARY_TEXT_SIZE = /\btext-\[(\d+(?:\.\d+)?)px\]/g;
const ARBITRARY_RADIUS = /\brounded(?:-(?:t|b|l|r|tl|tr|bl|br|s|e))?-\[\d+(?:\.\d+)?px\]/g;
for (const file of webSourceFiles) {
  const source = fs.readFileSync(file, "utf8");
  const textSizes = [...source.matchAll(ARBITRARY_TEXT_SIZE)]
    .map((match) => Number(match[1]))
    .filter((size) => size <= 60);
  const radii = [...source.matchAll(ARBITRARY_RADIUS)].map((match) => match[0]);
  if (textSizes.length > 0 || radii.length > 0) {
    failures.push(
      `${path.relative(root, file)} uses ${textSizes.length} arbitrary text size(s) ` +
        `and ${radii.length} arbitrary radius value(s). Use the type-scale and radius tokens ` +
        `from packages/design-tokens/tokens.json instead.`,
    );
  }
}

// ── 7. tutor identity is rendered with avatars, not emoji ───────────────────
const TUTOR_EMOJI = /\{[^{}]*\btutor(?:\?\.|\.)emoji\s*\}/g;
const tutorEmojiAllowlist = new Map();
for (const file of webSourceFiles.filter((f) => f.endsWith(".tsx"))) {
  const source = fs.readFileSync(file, "utf8");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, "");
  const violations = [...code.matchAll(TUTOR_EMOJI)];
  if (!violations.length) continue;
  const relative = path.relative(root, file);
  if (!tutorEmojiAllowlist.has(relative)) {
    failures.push(
      `${relative} renders a tutor emoji as an identity. Use TutorAvatar; keep lesson-content emoji separate.`,
    );
  }
}

// ── 8. role UI icons are Lucide, not emoji glyphs ───────────────────────────
const ROLE_HOME_PATH =
  /components\/(?:teacher|therapist|caregiver|parent|learner|home)\//;
const EMOJI_ICON_ASSIGNMENT =
  /\b(?:icon|emoji)\s*[:=]\s*(["'`])[^"'`]*[\p{Extended_Pictographic}\uFE0F][^"'`]*\1/gu;
const EMOJI_ICON_SPAN =
  /<span\b[^>]*aria-hidden(?:\s*=\s*["']?true["']?)?[^>]*>\s*[\p{Extended_Pictographic}\uFE0F]/gu;
const ROLE_HOME_EMOJI_CONTENT_ALLOWLIST = new Set([
  // The learner's pre-symbolic tiles are authored cause/effect lesson stimuli, not interface chrome.
  "apps/web/src/components/learner/lesson-shell/PreSymbolicLesson.tsx",
  // Instrument glyphs are the semantic stimuli in the rhythm exercise, not control icons.
  "apps/web/src/components/learner/stage/RhythmPads.tsx",
]);
for (const file of webSourceFiles.filter((f) => f.endsWith(".tsx"))) {
  const relative = path.relative(root, file).replaceAll(path.sep, "/");
  if (!ROLE_HOME_PATH.test(relative)) continue;
  if (ROLE_HOME_EMOJI_CONTENT_ALLOWLIST.has(relative)) continue;
  const source = fs.readFileSync(file, "utf8");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, "");
  const violations = [...code.matchAll(EMOJI_ICON_ASSIGNMENT), ...code.matchAll(EMOJI_ICON_SPAN)];
  if (violations.length) {
    failures.push(
      `${relative} contains ${violations.length} emoji UI icon literal(s). Use a decorative Lucide icon with aria-hidden.`,
    );
  }
}

if (failures.length > 0) {
  console.error("✗ design-system checks failed:\n");
  for (const failure of failures) console.error(`  · ${failure}\n`);
  process.exit(1);
}
console.log(
  "✓ design-system checks passed (tokens single-sourced, identity authenticated, type/radius scales enforced, no tutor emoji avatars, no role-home emoji icons)",
);
