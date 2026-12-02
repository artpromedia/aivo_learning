#!/usr/bin/env node
/**
 * Guard: native `fetch` must never be STORED bare on an object property,
 * class field, or `this.*` slot.
 *
 * Why this exists (P0 — the 2026-08-21 Clerk exchange outage class, fixed at
 * 9a6c1ba): `deps.fetchImpl = fetch` followed by `deps.fetchImpl(...)` is a
 * method-style call, so native fetch receives the holder object as `this`.
 * Chromium brand-checks the receiver and throws "Illegal invocation"
 * SYNCHRONOUSLY — before any request is dispatched — and a defensive
 * catch-all then misreads a deterministic bug as a transient network error.
 * Node's undici fetch tolerates a foreign receiver, which is exactly why the
 * pattern survives in server code until the day it is bundled for a browser.
 *
 * The fix idiom is a wrapper that keeps the receiver free:
 *   fetchImpl: options.fetchImpl ?? ((...args) => fetch(...args))
 *
 * NOT flagged (safe by construction): a bare local call through a variable —
 * `const f = opts.fetch ?? fetch; f(url)` — passes `this === undefined`,
 * which WebIDL substitutes with the global. Only property/field storage
 * creates the foreign receiver.
 *
 * Escape hatch for a reviewed exception: append `// unbound-fetch-ok` to the
 * line.
 *
 * Usage:
 *   node scripts/ci/check-unbound-fetch.mjs        # exit 1 on any hit
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./listed-files.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const SCAN_ROOTS = ["apps", "packages", "services"];
const SOURCE_RE = /\.(ts|tsx|mts|cts|js|mjs|jsx)$/;
const EXCLUDED_DIR_RE =
  /(^|\/)(node_modules|dist|build|coverage|\.next|\.expo|__tests__|__fixtures__|__mocks__)(\/|$)/;
const EXCLUDED_FILE_RE = /(\.test\.|\.spec\.|\.d\.ts$)/;

/**
 * Hazard shapes, all requiring the stored value to END in bare `fetch`
 * (an arrow wrapper ends in `fetch(...args)` and never matches). Matched
 * over the WHOLE FILE (\s crosses newlines), so a multiline property value
 * cannot hide from the scan:
 *   1. object property:      `fetchImpl: options.fetchImpl ?? fetch,`
 *                            `fetchFn: fetch,` (multiline included)
 *   2. shorthand property:   `{ fetch }` / `{ fetch, ... }` in a literal
 *   3. member assignment:    `this.fetchImpl = ... ?? fetch;` and the
 *                            non-this variant `deps.fetchImpl = fetch;`
 *   4. ctor parameter property / modifier class field (a this-slot):
 *                            `private readonly fetchImpl: FetchFn = fetch,`
 *
 * Deliberately NOT a hazard, and not matched: a plain function-parameter
 * default (`fetchImpl: typeof fetch = fetch`) — the callee invokes it as a
 * bare local (`fetchImpl(...)`), so the receiver stays undefined→global.
 * Rule 4 therefore requires an access modifier or `readonly`, which is what
 * turns a constructor parameter into a stored this-slot. Shorthand matches
 * on import/export and destructuring lines are excluded — those bind a
 * local, they don't store a property. Shorthand detection is brace-adjacent
 * (`{ fetch …` / `… fetch }`): a bare `fetch` passed as a positional CALL
 * argument binds a parameter (safe), and a mid-list shorthand
 * (`{ a, fetch, b }`) is the one known blind spot — the AST check this
 * scanner approximates would close it.
 */
const HAZARDS = [
  /\b\w+\s*:\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*[,}]/g,
  /\{\s*fetch\s*[,}]/g,
  /,\s*fetch\s*\}/g,
  /\b[\w$]+(?:\.[\w$]+)+\s*=\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*;/g,
  /^[ \t]*(?:(?:public|private|protected)\s+(?:readonly\s+)?|readonly\s+)[\w$]+\s*(?::\s*[^=\n]+)?=\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*[,;)]/gm,
];
/** Shorthand exclusions: binding forms, not property storage. */
const SHORTHAND_BINDING_RE = /\b(import|export)\b|(?:const|let|var)\s*\{|\}\s*=/;

// The caller checks each root exists. A directory below it came from a
// listing and may have been removed since (listed-files.mjs).
function* walk(dir, list = fs.readdirSync) {
  for (const entry of list(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(repoRoot, full);
    if (EXCLUDED_DIR_RE.test(rel)) continue;
    if (entry.isDirectory()) yield* walk(full, readListedDir);
    else if (entry.isFile() && SOURCE_RE.test(entry.name) && !EXCLUDED_FILE_RE.test(entry.name)) {
      yield { full, rel };
    }
  }
}

const offenders = [];
for (const root of SCAN_ROOTS) {
  const abs = path.join(repoRoot, root);
  if (!fs.existsSync(abs)) continue;
  for (const { full, rel } of walk(abs)) {
    const raw = readListedFile(full);
    if (raw === null) continue; // listed, then removed: nothing to scan
    // Type positions (`typeof fetch`, `Parameters<typeof fetch>`) are not
    // values; strip them before matching so annotations never flag.
    const text = raw.replace(/typeof\s+fetch\b/g, "typeof __fetch_t");
    const lineStarts = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
    const lineOf = (offset) => {
      let lo = 0;
      let hi = lineStarts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (lineStarts[mid] <= offset) lo = mid;
        else hi = mid - 1;
      }
      return lo; // 0-based line index
    };
    const lines = text.split("\n");
    for (const [ruleIdx, re] of HAZARDS.entries()) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(text)); ) {
        const li = lineOf(m.index);
        const line = lines[li] ?? "";
        if (line.includes("unbound-fetch-ok")) continue;
        const isShorthandRule = ruleIdx === 1 || ruleIdx === 2;
        if (isShorthandRule && SHORTHAND_BINDING_RE.test(line)) continue;
        offenders.push(`${rel}:${li + 1}: ${line.trim()}`);
      }
    }
  }
}

if (offenders.length > 0) {
  console.error(
    "Unbound native fetch stored on a property/field — method-style calls throw" +
      ' "Illegal invocation" in browsers (2026-08-21 outage class).\n' +
      "Wrap it: `options.fetchImpl ?? ((...args) => fetch(...args))`.\n",
  );
  for (const o of offenders) console.error(`  ${o}`);
  process.exit(1);
}
console.log("check-unbound-fetch: no bare stored native fetch found.");
