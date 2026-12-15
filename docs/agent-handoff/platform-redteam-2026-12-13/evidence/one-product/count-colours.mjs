// Counts raw hex colour literals (same regex as packages/design-tokens/scripts/check-raw-colours.mjs)
// and inline style colour props per surface. Usage: node count-colours.mjs <repoRoot>
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
const root = process.argv[2];
const HEX = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi;
// inline style objects that set a colour-like property to a literal (hex, rgb, hsl or named) inside style={{ }}
const INLINE = /style=\{\{[^}]*\b(?:color|background|backgroundColor|borderColor|fill|stroke|outlineColor)\s*:\s*["'`](?:#|rgb|hsl|[a-z]+["'`])/gi;
const EXT = /\.(?:[cm]?[jt]sx?|s?css)$/;
const isTest = (p) => /(__tests__|\.test\.|\.spec\.|test-utils|\/e2e\/|\.stories\.)/.test(p);
function* walk(p) {
  if (!existsSync(p)) return;
  const st = statSync(p);
  if (st.isFile()) { if (EXT.test(p)) yield p; return; }
  for (const n of readdirSync(p)) {
    if (n === "node_modules" || n === ".next" || n === "dist" || n === "build") continue;
    yield* walk(join(p, n));
  }
}
const surfaces = JSON.parse(readFileSync(process.argv[3], "utf8"));
const rows = [];
for (const [name, paths] of Object.entries(surfaces)) {
  let files = 0, hexFiles = 0, hex = 0, inline = 0, testHex = 0;
  const seen = new Set();
  for (const rel of paths) for (const f of walk(join(root, rel))) {
    if (seen.has(f)) continue; seen.add(f);
    const r = relative(root, f);
    const src = readFileSync(f, "utf8");
    const n = (src.match(HEX) || []).length;
    if (isTest(r)) { testHex += n; continue; }
    files++;
    if (n) { hexFiles++; hex += n; }
    inline += (src.match(INLINE) || []).length;
  }
  rows.push({ name, files, hexFiles, hex, inline, testHex });
}
console.log("surface\tsourceFiles\tfilesWithHex\thexLiterals\tinlineStyleColour\thexInTests");
for (const r of rows) console.log(`${r.name}\t${r.files}\t${r.hexFiles}\t${r.hex}\t${r.inline}\t${r.testHex}`);
