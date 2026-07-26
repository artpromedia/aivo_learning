#!/usr/bin/env node
/**
 * Design-system checks for apps/mobile.
 *
 * Two rules, at two different enforcement levels — deliberately, because they
 * are in very different states and pretending otherwise would either block
 * every build or quietly bless a real gap.
 *
 * 1. TYPEFACE PER AUDIENCE — BLOCKING, and currently clean.
 *    On native the token names invert the web's: `FONT.body` is the LEARNER
 *    face (Quicksand) and `FONT.adult*` is the adult face (Nunito). Nine adult
 *    surfaces — billing, care team, caregiver home, invitation acceptance,
 *    password change, the Main Brain watch — were setting body copy in the
 *    children's rounded typeface while the rest of the same app used Nunito.
 *    The heuristic is the one the codebase already encodes: a style that uses
 *    the slate palette is an adult surface, so it must not use the learner
 *    face.
 *
 * 2. RAW COLOUR LITERALS — REPORTED, not blocking (pass --strict to enforce).
 *    `packages/design-tokens/tokens.json` is the one source for both
 *    platforms, and a hex typed into a StyleSheet is a value the web will
 *    never get and a theme change will never reach. There are still several
 *    hundred in the app. Converting them is a real migration — each needs a
 *    named semantic token and a visual check on the screen that uses it — so
 *    this reports the count and the sites instead of failing the build on work
 *    that has not been done. It is tracked in
 *    docs/mobile-app/05-design-system.md; making it blocking is the last step
 *    of that migration, not a way to start it.
 *
 * Usage:  node scripts/audit-design-tokens.mjs [--json] [--strict]
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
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
  const rel = relative(ROOT, file);
  const lines = readFileSync(file, "utf8").split("\n");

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
}

const strict = process.argv.includes("--strict");
const rawColour = findings.filter((f) => f.rule === "raw-colour");
const typeface = findings.filter((f) => f.rule === "learner-face-on-adult-surface");
const blocking = strict ? findings : typeface;

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ findings, summary: { rawColour: rawColour.length, typeface: typeface.length } }, null, 2));
} else {
  if (typeface.length) {
    console.error(`✗ ${typeface.length} adult surface(s) using the learner typeface:\n`);
    for (const f of typeface) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    console.error("\nAdult surfaces use FONT.adult* (Nunito); FONT.body* is the learner face (Quicksand).");
  } else {
    console.log("✓ every adult surface uses the adult typeface");
  }

  if (rawColour.length) {
    const files = new Set(rawColour.map((f) => f.file)).size;
    const level = strict ? "✗" : "!";
    console.error(`\n${level} ${rawColour.length} raw colour literal(s) across ${files} file(s) — not yet migrated to @aivo/design-tokens.`);
    if (strict) for (const f of rawColour) console.error(`  ${f.file}:${f.line}  ${f.detail}`);
    else console.error("  Run with --strict to list them. Tracked in docs/mobile-app/05-design-system.md.");
  } else {
    console.log("✓ no raw colour literals");
  }
}

process.exit(blocking.length ? 1 : 0);
