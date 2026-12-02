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
import { readListedDir, readListedFile } from "./listed-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const failures = [];

const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

// Each root must exist. A directory below it came from a listing and may have
// been removed since (listed-files.mjs).
function walk(dir, extensions, out = [], list = fs.readdirSync) {
  for (const entry of list(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, extensions, out, readListedDir);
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
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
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
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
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
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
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
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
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
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, "");
  const violations = [...code.matchAll(EMOJI_ICON_ASSIGNMENT), ...code.matchAll(EMOJI_ICON_SPAN)];
  if (violations.length) {
    failures.push(
      `${relative} contains ${violations.length} emoji UI icon literal(s). Use a decorative Lucide icon with aria-hidden.`,
    );
  }
}

// ── 9. learner surfaces use register-aware, token-based styling ────────────
const learnerSurfaceRoots = [
  "apps/web/src/components/learner/stage",
  "apps/web/src/components/learner/lesson-shell",
  "apps/web/src/app/design-system/learning-patterns",
  "apps/mobile/src/components/stage",
];
const learnerSurfaceFiles = learnerSurfaceRoots.flatMap((relative) => {
  const absolute = path.join(root, relative);
  return fs.existsSync(absolute) ? walk(absolute, [".ts", ".tsx"]) : [];
});
learnerSurfaceFiles.push(
  ...walk(path.join(root, "apps/mobile/src/components"), [".tsx"]).filter((file) =>
    /^lessonShell.*\.tsx$/.test(path.basename(file)),
  ),
);
const learnerFiles = [...new Set(learnerSurfaceFiles)].filter((file) => {
  const relative = path.relative(root, file).replaceAll(path.sep, "/");
  return (
    !/(^|\/)(?:__tests__|tests?)(?:\/|$)/.test(relative) &&
    !/\.(?:test|spec)\.(?:ts|tsx)$/.test(relative) &&
    !relative.endsWith("/packages/learner-ui/src/presentation/safeUnknown.ts")
  );
});
const LEARNER_PALETTE =
  /\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-(?:50|100|200|300|400|500|600|700|800|900|950|white|black))?(?:\/\d+)?\b/g;
const LEARNER_HEX = /#[0-9a-fA-F]{3,8}\b/g;
const LEARNER_FIXED_FONT =
  /\btext-\[\d+(?:\.\d+)?px\]|\bfontSize\s*:\s*["'`]\d+(?:\.\d+)?px["'`]|\bfontSize\s*:\s*\d+(?:\.\d+)?(?=\s*[,}])/g;
const LEARNER_BAND_FALLBACK = /(?:===|!==)\s*["']9-12["']|\?\?\s*["']g35["']/g;
const legacyLearnerWaiverFiles = `
apps/web/src/components/learner/stage/CodeGrid.tsx
apps/web/src/components/learner/stage/InkLayer.tsx
apps/web/src/components/learner/stage/InkPanel.tsx
apps/web/src/components/learner/stage/RhythmPads.tsx
apps/web/src/components/learner/stage/StageScene.tsx
apps/web/src/components/learner/stage/band/AngleTool.tsx
apps/web/src/components/learner/stage/band/BalanceAlgebra.tsx
apps/web/src/components/learner/stage/band/BandSupportRail.tsx
apps/web/src/components/learner/stage/band/CoordinatePlane.tsx
apps/web/src/components/learner/stage/band/EvidenceHighlighter.tsx
apps/web/src/components/learner/stage/band/FractionLine.tsx
apps/web/src/components/learner/stage/band/FunctionGrapher.tsx
apps/web/src/components/learner/stage/worlds.tsx
apps/web/src/components/learner/lesson-shell/AssignmentChangedBanner.tsx
apps/web/src/components/learner/lesson-shell/AssignmentProgress.tsx
apps/web/src/components/learner/lesson-shell/AttemptSyncStatus.tsx
apps/web/src/components/learner/lesson-shell/BreakOfferDialog.tsx
apps/web/src/components/learner/lesson-shell/BreakOverlay.tsx
apps/web/src/components/learner/lesson-shell/ChatDrawer.tsx
apps/web/src/components/learner/lesson-shell/ChoiceGrid.tsx
apps/web/src/components/learner/lesson-shell/CompleteOverlay.tsx
apps/web/src/components/learner/lesson-shell/ContractSidecar.tsx
apps/web/src/components/learner/lesson-shell/DomainSurfaceSlot.tsx
apps/web/src/components/learner/lesson-shell/EndEarlyDialog.tsx
apps/web/src/components/learner/lesson-shell/FeedbackBanner.tsx
apps/web/src/components/learner/lesson-shell/GoalCard.tsx
apps/web/src/components/learner/lesson-shell/HintPanel.tsx
apps/web/src/components/learner/lesson-shell/IntakePanel.tsx
apps/web/src/components/learner/lesson-shell/LessonHeader.tsx
apps/web/src/components/learner/lesson-shell/LessonRoadmap.tsx
apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx
apps/web/src/components/learner/lesson-shell/MadeForYouCard.tsx
apps/web/src/components/learner/lesson-shell/MasteryMeter.tsx
apps/web/src/components/learner/lesson-shell/MovePanel.tsx
apps/web/src/components/learner/lesson-shell/OrderList.tsx
apps/web/src/components/learner/lesson-shell/PreSymbolicLesson.tsx
apps/web/src/components/learner/lesson-shell/RepresentationControls.tsx
apps/web/src/components/learner/lesson-shell/RequiredSupportsStrip.tsx
apps/web/src/components/learner/lesson-shell/ResponseMethodSwitcher.tsx
apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx
apps/web/src/components/learner/lesson-shell/SessionReviewClient.tsx
apps/web/src/components/learner/lesson-shell/SpeakPanel.tsx
apps/web/src/components/learner/lesson-shell/StepVisualView.tsx
apps/web/src/components/learner/lesson-shell/SupportTray.tsx
apps/web/src/components/learner/lesson-shell/TalkBar.tsx
apps/web/src/components/learner/lesson-shell/TeachPanel.tsx
apps/web/src/components/learner/lesson-shell/TeachingPlanChip.tsx
apps/web/src/components/learner/lesson-shell/TutorPromptBubble.tsx
apps/web/src/components/learner/lesson-shell/WelcomeCard.tsx
apps/web/src/components/learner/lesson-shell/WhyLessonChip.tsx
apps/web/src/components/learner/lesson-shell/WhyLessonPanel.tsx
apps/web/src/components/learner/lesson-shell/WhyThisChip.tsx
apps/web/src/components/learner/lesson-shell/explainer/ExpandedExplanation.tsx
apps/web/src/components/learner/lesson-shell/explainer/ExplainerCard.tsx
apps/web/src/components/learner/lesson-shell/explainer/ExplainerPlayer.tsx
apps/web/src/components/learner/lesson-shell/explainer/ExplainerSceneView.tsx
apps/web/src/components/learner/lesson-shell/identity.ts
apps/mobile/src/components/stage/CodeGridNative.tsx
apps/mobile/src/components/stage/InkCanvasNative.tsx
apps/mobile/src/components/stage/RhythmPadsNative.tsx
apps/mobile/src/components/stage/StageSceneNative.tsx
apps/mobile/src/components/stage/band/AngleToolNative.tsx
apps/mobile/src/components/stage/band/BalanceAlgebraNative.tsx
apps/mobile/src/components/stage/band/BandSupportRailNative.tsx
apps/mobile/src/components/stage/band/CoordinatePlaneNative.tsx
apps/mobile/src/components/stage/band/FractionLineNative.tsx
apps/mobile/src/components/stage/band/bandNativeUi.tsx
apps/mobile/src/components/lessonShell.tsx
apps/mobile/src/components/lessonShellW2.tsx
`.trim().split(/\s+/);
const LEARNER_WAIVERS = new Map(
  legacyLearnerWaiverFiles.map((relative) => [
    relative,
    relative.includes("/lesson-shell/domain/")
      ? "Pre-existing domain subject surface; the planned P1 Part D rebuild owns the token and type-scale migration."
      : "Pre-existing learner surface predates the Phase F token/register rule; broad visual redesign is outside this Phase 3 scope.",
  ]),
);
LEARNER_WAIVERS.set(
  "apps/mobile/src/components/stage/band/BandActivityNative.tsx",
  "Pre-existing fallback remains paired with the legacy scene band contract; replacing it is part of the separate stage parity migration.",
);
const learnerRuleCounts = new Map([
  ["hex literals", 0],
  ["raw Tailwind palette classes", 0],
  ["fixed-pixel font sizes", 0],
  ["band mapping anti-patterns", 0],
]);
let learnerWaiverCount = 0;
const usedLearnerWaivers = [];
for (const file of learnerFiles) {
  const relative = path.relative(root, file).replaceAll(path.sep, "/");
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const violations = [
    ["hex literals", code.match(LEARNER_HEX) ?? []],
    ["raw Tailwind palette classes", code.match(LEARNER_PALETTE) ?? []],
    ["fixed-pixel font sizes", code.match(LEARNER_FIXED_FONT) ?? []],
    ["band mapping anti-patterns", code.match(LEARNER_BAND_FALLBACK) ?? []],
  ].filter(([, matches]) => matches.length);
  if (!violations.length) continue;
  const waiver = LEARNER_WAIVERS.get(relative);
  if (waiver) {
    learnerWaiverCount++;
    usedLearnerWaivers.push([relative, waiver]);
    continue;
  }
  for (const [rule, matches] of violations) {
    learnerRuleCounts.set(rule, learnerRuleCounts.get(rule) + matches.length);
    failures.push(`${relative} violates learner-surface rule "${rule}" (${matches.length} occurrence(s)).`);
  }
}

if (failures.length > 0) {
  console.error("✗ design-system checks failed:\n");
  for (const failure of failures) console.error(`  · ${failure}\n`);
  process.exit(1);
}
console.log(
  `✓ learner-surface rules: ${[...learnerRuleCounts.keys()].join(", ")}; ${learnerWaiverCount} file waiver(s)`,
);
for (const [file, reason] of usedLearnerWaivers) console.log(`  waiver: ${file} — ${reason}`);
console.log(
  "✓ design-system checks passed (tokens single-sourced, identity authenticated, type/radius scales enforced, no tutor emoji avatars, no role-home emoji icons)",
);
