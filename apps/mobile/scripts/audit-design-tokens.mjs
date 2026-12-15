#!/usr/bin/env node
/**
 * Design-system checks for apps/mobile.
 *
 * Two rules, at two different enforcement levels — deliberately, because they
 * are in very different states and pretending otherwise would either block
 * every build or quietly bless a real gap.
 *
 * 1. TYPEFACE PER AUDIENCE — BLOCKING, and currently clean.
 *    Adult surfaces use the adult font tokens (`FONT.adult*`); learner
 *    surfaces use `FONT.body*` / `FONT.heading*`. A style that uses the slate
 *    adult palette must not reference the learner body token.
 *
 * 2. RAW COLOUR LITERALS — BLOCKING, and currently clean.
 *    `packages/design-tokens/tokens.json` is the one source for both
 *    platforms, and a hex typed into a StyleSheet is a value the web will
 *    never get and a theme change will never reach.
 *
 *    Exempt: theme.ts / tierTheme.ts, which re-export the generated tokens,
 *    and pure white/black, which are compositing values rather than brand
 *    colours.
 *
 * 3. REGISTERED TOKEN FONT FAMILIES — BLOCKING (CX2-1 / MT-11).
 *    Every font family named in `NATIVE_TOKENS.font` and `NATIVE_TOKENS.fontWarm`
 *    must exist on disk under `apps/mobile/assets/`, be listed in `app.json`
 *    under the `expo-font` plugin, and be registered via `loadFonts(...)` in
 *    `App.tsx`. A font family named in tokens without native registration
 *    silently falls back to the OS default typeface.
 *
 * Usage:  node scripts/audit-design-tokens.mjs [--json]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO_ROOT = resolve(ROOT, "..", "..");
const SRC = join(ROOT, "src");

/**
 * Colour literals are legitimate in a few places, all of them documented:
 *   • theme.ts re-exports the generated tokens (it has none of its own);
 *   • pure-white/black overlays and scrims, which are compositing values
 *     rather than brand colours;
 *   • SVG gradient stop ids and `transparent`.
 * Everything else must come from the token package.
 */
const HEX = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6,8})\b/g;
const ALLOWED_HEX = new Set(["#fff", "#ffffff", "#FFF", "#FFFFFF", "#000", "#000000"]);
const HEX_EXEMPT_FILES = new Set(["src/theme.ts", "src/tierTheme.ts"]);

const LEARNER_FACE = /FONT\.(body|bodyBold|bodyMd)\b/;
const ADULT_PALETTE = /C\.slate/;

const LEARNER_TARGET_FILE =
  /^src\/(?:screens\/(?:Learner|Play\.tsx|Tutors\.tsx|ReviewCheck\.tsx|EntryCheck\.tsx|HomeworkSession\.tsx)|components\/(?:LearnerBits\.tsx|LessonChat\.tsx|lessonShell|SwitchScan\.tsx|stage\/|kindergarten\/|today\/|learner-stage\/))/;
const MIN_HIT_TARGET = 44;

function extractSmallStyleRules(source) {
  const small = new Map();
  // Match single-line or multi-line StyleSheet entry keys and check explicit
  // numeric width / height / minHeight below MIN_HIT_TARGET.
  const sheetRe = /StyleSheet\.create\(\{([\s\S]*?)\n\}\);/g;
  let sheetMatch;
  while ((sheetMatch = sheetRe.exec(source))) {
    const body = sheetMatch[1];
    const entryRe = /^\s{2}([A-Za-z_$][\w$]*)\s*:\s*\{([^}]*)\}/gm;
    let m;
    while ((m = entryRe.exec(body))) {
      const [, name, props] = m;
      const bad = findSmallDim(props);
      if (bad) small.set(name, bad);
    }
  }
  return small;
}

function findSmallDim(text) {
  const dimRe = /\b(width|height|minHeight)\s*:\s*(\d+(?:\.\d+)?)\b/g;
  let m;
  while ((m = dimRe.exec(text))) {
    const val = Number(m[2]);
    if (val > 0 && val < MIN_HIT_TARGET) {
      return `${m[1]}: ${val}`;
    }
  }
  return null;
}

function checkLearnerPressables(rel, source, findings) {
  if (!LEARNER_TARGET_FILE.test(rel)) return;
  const smallStyles = extractSmallStyleRules(source);
  const tagRe = /<Pressable\b([\s\S]*?)>/g;
  let m;
  while ((m = tagRe.exec(source))) {
    const attrs = m[1];
    if (/\bhitSlop\b/.test(attrs)) continue;
    const line = source.slice(0, m.index).split("\n").length;
    const inlineSmall = findSmallDim(attrs);
    if (inlineSmall) {
      findings.push({
        file: rel,
        line,
        rule: "small-learner-pressable",
        detail: `${inlineSmall} without hitSlop`,
      });
      continue;
    }
    const styleRefs = attrs.match(/\b[a-zA-Z_$][\w$]*\.([a-zA-Z_$][\w$]*)\b/g) ?? [];
    for (const ref of styleRefs) {
      const key = ref.split(".")[1];
      if (smallStyles.has(key)) {
        findings.push({
          file: rel,
          line,
          rule: "small-learner-pressable",
          detail: `${ref} (${smallStyles.get(key)}) without hitSlop`,
        });
        break;
      }
    }
  }
}

function checkTokenFontRegistration(findings) {
  const tokensPath = join(REPO_ROOT, "packages/design-tokens/src/generated/tokens.ts");
  if (!existsSync(tokensPath)) return;
  const tokensSource = readFileSync(tokensPath, "utf8");
  const families = new Set();
  for (const blockName of ["font", "fontWarm"]) {
    const blockMatch = tokensSource.match(new RegExp(`\\b${blockName}:\\s*\\{([\\s\\S]*?)\\n\\s*\\},`));
    if (!blockMatch) continue;
    const valRe = /:\s*"([A-Za-z0-9_.-]+)"/g;
    let vm;
    while ((vm = valRe.exec(blockMatch[1]))) {
      families.add(vm[1]);
    }
  }
  if (families.size === 0) return;

  const appTsx = readFileSync(join(ROOT, "App.tsx"), "utf8");
  const appJson = JSON.parse(readFileSync(join(ROOT, "app.json"), "utf8"));
  const fontPlugin = (appJson.expo?.plugins ?? []).find((p) => Array.isArray(p) && p[0] === "expo-font");
  const embeddedPaths = Array.isArray(fontPlugin?.[1]?.fonts) ? fontPlugin[1].fonts : [];
  const embeddedByStem = new Map(embeddedPaths.map((p) => [basename(p).replace(/\.(ttf|otf)$/i, ""), p]));

  for (const family of families) {
    const registeredInApp = new RegExp(`\\b${family}\\b\\s*(?::|,|\\})`).test(appTsx);
    if (!registeredInApp) {
      findings.push({
        file: "App.tsx",
        line: 1,
        rule: "unregistered-font-family",
        detail: `${family} is named in NATIVE_TOKENS but not registered via loadFonts in App.tsx`,
      });
    }
    const embeddedRel = embeddedByStem.get(family);
    if (!embeddedRel) {
      findings.push({
        file: "app.json",
        line: 1,
        rule: "unregistered-font-family",
        detail: `${family} is named in NATIVE_TOKENS but not embedded in app.json expo-font.fonts`,
      });
    } else if (!existsSync(resolve(ROOT, embeddedRel))) {
      findings.push({
        file: "app.json",
        line: 1,
        rule: "unregistered-font-family",
        detail: `${family} points to missing font asset ${embeddedRel}`,
      });
    }
  }
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      yield* walk(full);
    } else if (/\.tsx?$/.test(name)) {
      yield full;
    }
  }
}

const findings = [];
for (const file of walk(SRC)) {
  // POSIX separators so HEX_EXEMPT_FILES matches on Windows too.
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n");

  lines.forEach((line, i) => {
    if (!HEX_EXEMPT_FILES.has(rel)) {
      for (const hex of line.match(HEX) ?? []) {
        if (ALLOWED_HEX.has(hex)) continue;
        findings.push({ file: rel, line: i + 1, rule: "raw-colour", detail: hex });
      }
    }
    if (ADULT_PALETTE.test(line) && LEARNER_FACE.test(line)) {
      findings.push({
        file: rel, line: i + 1, rule: "learner-face-on-adult-surface",
        detail: line.match(LEARNER_FACE)[0],
      });
    }
  });

  checkLearnerPressables(rel, source, findings);
}

checkTokenFontRegistration(findings);

const rawColour = findings.filter((f) => f.rule === "raw-colour");
const typeface = findings.filter((f) => f.rule === "learner-face-on-adult-surface");
const smallPressables = findings.filter((f) => f.rule === "small-learner-pressable");
const unregisteredFonts = findings.filter((f) => f.rule === "unregistered-font-family");

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({
    findings,
    summary: {
      rawColour: rawColour.length,
      typeface: typeface.length,
      smallPressables: smallPressables.length,
      unregisteredFonts: unregisteredFonts.length,
    },
  }, null, 2));
} else {
  if (typeface.length) {
    console.error(`✗ ${typeface.length} adult surface(s) using the learner typeface:\n`);
    for (const f of typeface) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    console.error("\nAdult surfaces must use FONT.adult*; FONT.body* is reserved for learner surfaces.");
  } else {
    console.log("✓ every adult surface uses the adult typeface");
  }

  if (rawColour.length) {
    const files = new Set(rawColour.map((f) => f.file)).size;
    console.error(`\n✗ ${rawColour.length} raw colour literal(s) across ${files} file(s):\n`);
    for (const f of rawColour) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    console.error("\nAdd it to packages/design-tokens/tokens.json (native.color for a semantic role,");
    console.error("native.illustration when the colour IS the artwork), then");
    console.error("`pnpm --filter @aivo/design-tokens build` and use C.<token> / ART.<token>.");
  } else {
    console.log("✓ no raw colour literals");
  }

  if (smallPressables.length) {
    console.error(`\n✗ ${smallPressables.length} learner Pressable(s) under ${MIN_HIT_TARGET}pt without hitSlop:\n`);
    for (const f of smallPressables) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    console.error(`\nUse minTarget(a11y) / TARGET.min (>= ${MIN_HIT_TARGET}pt) or add hitSlop to meet the floor.`);
  } else {
    console.log(`✓ learner Pressables meet the ${MIN_HIT_TARGET}pt hit-target floor`);
  }

  if (unregisteredFonts.length) {
    console.error(`\n✗ ${unregisteredFonts.length} unregistered NATIVE_TOKENS font family finding(s):\n`);
    for (const f of unregisteredFonts) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    console.error("\nBundle the TTF in apps/mobile/assets/fonts/, list it in app.json expo-font.fonts, and register it via loadFonts in App.tsx.");
  } else {
    console.log("✓ every NATIVE_TOKENS font family is bundled and registered");
  }
}

process.exit(findings.length ? 1 : 0);
